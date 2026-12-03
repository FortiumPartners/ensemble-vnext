/**
 * Tests for the persistent command run log (lib/command-log.js + command-log.js).
 * Redaction cases are ported from Sunstone Partners' payload.test.ts
 * (Apache-2.0, Sunstone-Partners/ensemble commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac).
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const log = require('./lib/command-log');

const ENTRY = path.join(__dirname, 'command-log.js');
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const M = log.REDACTION_MARKER;

let root;
let savedEnv;

beforeEach(() => {
  savedEnv = { ...process.env };
  delete process.env.CLAUDE_PROJECT_DIR;
  delete process.env.CLAUDE_SESSION_ID;
  delete process.env.ENSEMBLE_COMMAND_LOG_MAX_BYTES;
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cmdlog-'));
  fs.mkdirSync(path.join(root, '.trd-state'));
});

afterEach(() => {
  process.env = savedEnv;
  fs.rmSync(root, { recursive: true, force: true });
});

const logPath = () => path.join(root, '.trd-state', '_command-log.jsonl');
const pointerPath = (s) => path.join(root, '.trd-state', '_command-log-open', `${s}.json`);
const lines = () =>
  fs.existsSync(logPath())
    ? fs.readFileSync(logPath(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];

function cli(mode, payload, env = {}) {
  const args = mode ? [ENTRY, mode] : [ENTRY];
  return spawnSync('node', args, {
    input: JSON.stringify(payload),
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

describe('start / end', () => {
  it('writes exactly two lines with one run id and an integer duration', () => {
    let t = 1_700_000_000_000;
    const runId = log.startRun(
      { root, sessionId: 's1', command: '/ensemble-vnext:plan', args: 'fix it', cwd: root },
      { now: () => t }
    );
    t += 1500;
    expect(log.endRun({ root, sessionId: 's1', status: 'complete', summary: 'done' }, { now: () => t })).toBe(true);

    const [start, end] = lines();
    expect(lines()).toHaveLength(2);
    expect(runId).toMatch(UUID_V4);
    expect(start.run_id).toBe(runId);
    expect(end.run_id).toBe(runId);
    expect(Object.keys(start)).toEqual(['event', 'run_id', 'command', 'arguments', 'session_id', 'cwd', 'ts']);
    expect(Object.keys(end)).toEqual(['event', 'run_id', 'command', 'session_id', 'status', 'ts', 'duration_ms', 'summary']);
    expect(start.command).toBe('plan');
    expect(end.command).toBe('plan');
    expect(end.status).toBe('complete');
    expect(Number.isInteger(end.duration_ms)).toBe(true);
    expect(end.duration_ms).toBeGreaterThanOrEqual(1500);
    expect(start.ts).toBe(new Date(1_700_000_000_000).toISOString());
    expect(fs.existsSync(pointerPath('s1'))).toBe(false);
  });

  it('records stuck', () => {
    log.startRun({ root, sessionId: 's1', command: 'plan' });
    log.endRun({ root, sessionId: 's1', status: 'stuck' });
    expect(lines()[1].status).toBe('stuck');
    expect(lines()[1]).not.toHaveProperty('summary');
  });

  it('redacts and truncates the summary to 200 chars', () => {
    log.startRun({ root, sessionId: 's1', command: 'plan' });
    log.endRun({ root, sessionId: 's1', status: 'complete', summary: 'password=hunter2 ' + 'x'.repeat(500) });
    const { summary } = lines()[1];
    expect(summary).toHaveLength(200);
    expect(summary).toContain(`password=${M}`);
    expect(summary).not.toContain('hunter2');
  });

  it('end with no open run writes nothing', () => {
    expect(log.endRun({ root, sessionId: 's1', status: 'complete' })).toBe(false);
    expect(lines()).toEqual([]);
  });

  it('a second start cancels the first with next-command, then writes its own start', () => {
    const first = log.startRun({ root, sessionId: 's1', command: 'plan' });
    log.startRun({ root, sessionId: 's1', command: '/implement-trd' });
    const l = lines();
    expect(l.map((x) => x.event)).toEqual(['start', 'end', 'start']);
    expect(l[1]).toMatchObject({ run_id: first, command: 'plan', status: 'cancelled', reason: 'next-command', next_command: 'implement-trd' });
    expect(l[2].run_id).not.toBe(first);
  });

  it('redacts secrets in arguments', () => {
    log.startRun({ root, sessionId: 's1', command: 'plan', args: 'go --token abc123 $GITHUB_TOKEN' });
    expect(lines()[0].arguments).toBe(`go --token ${M} ${M}`);
  });

  it.each(['unknown', '../x', 'a/b', ''])('session id %j logs nothing', (id) => {
    expect(log.startRun({ root, sessionId: id, command: 'plan' })).toBeNull();
    expect(lines()).toEqual([]);
    expect(fs.existsSync(path.join(root, '.trd-state', '_command-log-open'))).toBe(false);
  });
});

describe('entry script', () => {
  it('start, end (summary on stdin), via CLI with no stdout', () => {
    const a = cli('start', { cwd: root, session_id: 's9', command: 'plan', arguments: 'x' });
    expect(a.status).toBe(0);
    expect(a.stdout).toBe('');
    const b = cli('end', { status: 'complete', summary: 'ok' }, { CLAUDE_SESSION_ID: 's9' });
    expect(b.status).toBe(0);
    expect(b.stdout).toBe('');
    const l = lines();
    expect(l).toHaveLength(2);
    expect(l[1].summary).toBe('ok');
  });

  it('a SessionEnd payload cancels with session-end and removes the pointer', () => {
    cli('start', { cwd: root, session_id: 's9', command: 'plan' });
    expect(fs.existsSync(pointerPath('s9'))).toBe(true);
    const r = cli(null, { hook_event_name: 'SessionEnd', session_id: 's9', cwd: root });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    const end = lines()[1];
    expect(end).toMatchObject({ status: 'cancelled', reason: 'session-end', command: 'plan' });
    expect(end).not.toHaveProperty('next_command');
    expect(fs.existsSync(pointerPath('s9'))).toBe(false);
  });

  it('a non-SessionEnd hook payload does nothing', () => {
    cli('start', { cwd: root, session_id: 's9', command: 'plan' });
    cli(null, { hook_event_name: 'Stop', session_id: 's9', cwd: root });
    expect(lines()).toHaveLength(1);
  });

  it('exits 0 with empty stdout on garbage stdin', () => {
    const r = spawnSync('node', [ENTRY, 'start'], { input: 'not json', cwd: root, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('exits 0 with empty stdout when .trd-state is unwritable', () => {
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true });
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.trd-state'), 'a file, not a directory');
    const r = cli('start', { cwd: root, session_id: 's9', command: 'plan' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });
});

describe('rotation', () => {
  it('renames an over-cap log to _command-log.1.jsonl and starts a fresh file', () => {
    process.env.ENSEMBLE_COMMAND_LOG_MAX_BYTES = '300';
    fs.writeFileSync(logPath(), 'x'.repeat(290) + '\n');
    log.startRun({ root, sessionId: 's1', command: 'plan' });
    const rotated = path.join(root, '.trd-state', '_command-log.1.jsonl');
    expect(fs.readFileSync(rotated, 'utf8')).toBe('x'.repeat(290) + '\n');
    expect(lines()).toHaveLength(1);
    expect(lines()[0].event).toBe('start');
  });

  it('does not rotate a log under the cap', () => {
    log.startRun({ root, sessionId: 's1', command: 'plan' });
    log.endRun({ root, sessionId: 's1', status: 'complete' });
    expect(fs.existsSync(path.join(root, '.trd-state', '_command-log.1.jsonl'))).toBe(false);
    expect(lines()).toHaveLength(2);
  });
});

describe('redactText (ported from Sunstone)', () => {
  const GITHUB_TOKEN = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
  const HEX_32 = '0123456789abcdef0123456789abcdef';
  const HEX_64 = '0123456789abcdef'.repeat(4);
  const CASES = [
    ['password=value', 'login password=hunter2 now', `login password=${M} now`],
    ['TOKEN=value', 'TOKEN=abc123', `TOKEN=${M}`],
    ['*_TOKEN', 'GITHUB_TOKEN=xyz run', `GITHUB_TOKEN=${M} run`],
    ['quoted', 'SECRET="two words" go', `SECRET=${M} go`],
    ['--flag=value', '--api-key=abc123 --verbose', `--api-key=${M} --verbose`],
    ['--flag value', 'run --token abc123 --verbose', `run --token ${M} --verbose`],
    ['$NAME', 'curl -u $GITHUB_TOKEN', `curl -u ${M}`],
    ['${NAME}', 'echo ${AWS_SESSION_TOKEN} done', `echo ${M} done`],
    ['ghp_ token', `gh ${GITHUB_TOKEN}`, `gh ${M}`],
    ['bearer', 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123456789', `Authorization: Bearer ${M}`],
    ['aws key id', 'id AKIAIOSFODNN7EXAMPLE end', `id ${M} end`],
    ['32 hex', `hash ${HEX_32}`, `hash ${M}`],
    ['64 hex', `hash ${HEX_64}`, `hash ${M}`],
    ['url credentials', 'git clone https://alice:s3cr3t@example.com/repo.git', `git clone https://alice:${M}@example.com/repo.git`],
    ['private key', 'x -----BEGIN PRIVATE KEY-----\nMIIabc', `x ${M}`],
  ];
  it.each(CASES)('%s', (_l, input, expected) => {
    expect(log.redactText(input)).toBe(expected);
  });

  it.each([
    'FOO=bar', '--mode=fast', 'PATH=/usr/bin:/bin', 'echo $HOME', '$USER',
    'password reset flow', 'max_tokens: 5',
    'commit 0123456789abcdef0123456789abcdef01234567',
  ])('leaves %j intact', (text) => {
    expect(log.redactText(text)).toBe(text);
  });

  it('is idempotent', () => {
    const once = log.redactText('password=hunter2 --token abc');
    expect(log.redactText(once)).toBe(once);
  });
});

describe('gitignore', () => {
  const repoRoot = path.resolve(__dirname, '../../..');
  const LINES = ['.trd-state/_command-log*.jsonl', '.trd-state/_command-log-open/'];
  const linesOf = (file) =>
    fs.readFileSync(file, 'utf8').split('\n').map((l) => l.trim());

  it('repo-root .gitignore carries both run-log lines', () => {
    const lines = linesOf(path.join(repoRoot, '.gitignore'));
    for (const l of LINES) expect(lines).toContain(l);
  });

  it('the scaffold template carries both run-log lines', () => {
    const lines = linesOf(path.join(repoRoot, 'packages/core/templates/gitignore-framework.txt'));
    for (const l of LINES) expect(lines).toContain(l);
  });

  // `.trd-state/*` already ignores these paths, so a bare check-ignore proves
  // nothing; -v names the matching pattern, which must be one of the run-log lines.
  it.each([
    ['.trd-state/_command-log.jsonl', LINES[0]],
    ['.trd-state/_command-log.1.jsonl', LINES[0]],
    ['.trd-state/_command-log-open/x.json', LINES[1]],
  ])('git ignores %s via its run-log line', (p, pattern) => {
    const env = { ...process.env };
    for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
    const r = spawnSync('git', ['check-ignore', '-v', p], { cwd: repoRoot, env, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout.split('\t')[0]).toMatch(new RegExp(`^\\.gitignore:\\d+:${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
});
