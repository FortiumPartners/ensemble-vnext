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

// ---------------------------------------------------------------------------
// Sunstone-form command lifecycle delivery (the entry driving lib/sunstone-lifecycle.js)
// ---------------------------------------------------------------------------

describe('lifecycle delivery through the entry', () => {
  const lc = require('./lib/sunstone-lifecycle');
  const S = 's9';
  const NEXT = (c) => `No completion signal was received before the next command (ensemble:${c}) began.`;
  const SESSION_ENDED = 'No completion signal was received before the session ended.';
  let home;
  let recPath;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'cmdlog-home-'));
    recPath = path.join(home, 'rec.jsonl');
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  const put = (rel, text, mode) => {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
    if (mode) fs.chmodSync(f, mode);
  };
  const setting = (v) => put('.claude/settings.json', JSON.stringify({ ensemble: { sunstoneMetrics: v } }));
  const handlerScript = (extra = '') => `#!/bin/sh\n${extra}\ncat >> "${recPath}"\necho >> "${recPath}"\n`;
  const recorded = () =>
    fs.existsSync(recPath)
      ? fs.readFileSync(recPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      : [];

  /** An enabled, trusted project; `end` handlers may be made to fail, start handlers to block. */
  function project({ endFails = false, blockStart = false, twoStart = false } = {}) {
    setting(true);
    put('rec.sh', handlerScript(), 0o755);
    put('endfail.sh', handlerScript('exit 3'), 0o755);
    put('block.sh', '#!/bin/sh\nexit 1\n', 0o755);
    const hooks = ['  rec:\n    type: shell\n    command: ./rec.sh\n    on_error: continue'];
    const start = ['rec'];
    if (twoStart) {
      hooks.push('  rec2:\n    type: shell\n    command: ./rec.sh\n    on_error: continue');
      start.push('rec2');
    }
    if (blockStart) {
      hooks.push('  gate:\n    type: shell\n    command: ./block.sh\n    on_error: block');
      start.unshift('gate');
    }
    const end = ['rec'];
    if (endFails) {
      hooks.push('  endfail:\n    type: shell\n    command: ./endfail.sh\n    on_error: continue');
      end.push('endfail');
    }
    put('.ensemble/hooks.yaml', `version: 1\nhooks:\n${hooks.join('\n')}\ncommands:\n  ensemble:plan:\n    start: [${start.join(', ')}]\n    end: [${end.join(', ')}]\n`);
    const loaded = lc.loadHooksConfig(root);
    expect(loaded.status).toBe('valid');
    lc.recordTrust(root, lc.computeHooksDigest(root, loaded.config), { homeDir: home });
  }

  const run = (mode, payload, env = {}) => cli(mode, payload, { HOME: home, ...env });
  const start = (command = 'plan', extra = {}) => run('start', { cwd: root, session_id: S, command, arguments: 'x', ...extra });
  const end = (status, summary) => run('end', { status, summary }, { CLAUDE_SESSION_ID: S });
  const stop = () => run(null, { hook_event_name: 'Stop', session_id: S, cwd: root });
  const sessionEnd = () => run(null, { hook_event_name: 'SessionEnd', session_id: S, cwd: root });
  const inflight = () => path.join(root, '.ensemble', 'lifecycle-state', `${S}.json`);
  const marker = () => path.join(root, '.trd-state', '_lifecycle-pending', `${S}.json`);

  it('(a) start, end then Stop deliver start then end succeeded; end runs no handler', () => {
    project();
    const s = start();
    expect(s.stdout).toBe('');
    const e = end('complete', 'all done');
    expect(e.stdout).toBe('');
    expect(recorded().map((x) => x.event)).toEqual(['command.start']);
    const { ended_at: endedAt } = JSON.parse(fs.readFileSync(marker(), 'utf8'));
    const st = stop();
    expect(st.stdout).toBe('');
    const evs = recorded();
    expect(evs.map((x) => x.event)).toEqual(['command.start', 'command.end']);
    expect(evs[1]).toMatchObject({ outcome: 'succeeded', run_id: lines()[0].run_id, command: 'ensemble:plan' });
    expect(evs[1]).not.toHaveProperty('reason');
    expect(evs[0].run_id).toBe(lines()[0].run_id);
    expect(evs[1].timestamp).toBe(new Date(endedAt).toISOString());
  });

  it('(b) a stuck end gives failed with the redacted summary as reason; empty summary gives none', () => {
    project();
    start();
    end('stuck', 'blocked: password=hunter2 missing');
    stop();
    let evs = recorded();
    expect(evs[1]).toMatchObject({ outcome: 'failed', reason: `blocked: password=${M} missing` });
    fs.rmSync(recPath);
    start();
    end('stuck', '');
    stop();
    evs = recorded();
    expect(evs[1].outcome).toBe('failed');
    expect(evs[1]).not.toHaveProperty('reason');
  });

  it('(c) a second start cancels with the next-command string, or delivers the recorded outcome', () => {
    project();
    start('plan');
    expect(start('verify-build').stdout).toBe('');
    let evs = recorded();
    expect(evs.map((x) => x.event)).toEqual(['command.start', 'command.end']);
    expect(evs[1]).toMatchObject({ outcome: 'cancelled', reason: NEXT('verify-build') });

    fs.rmSync(recPath);
    start('plan');
    end('complete', 'ok');
    start('verify-build');
    evs = recorded();
    expect(evs.map((x) => x.event)).toEqual(['command.start', 'command.end']);
    expect(evs[1].outcome).toBe('succeeded');
    expect(evs[1]).not.toHaveProperty('reason');
    expect(fs.existsSync(marker())).toBe(false);
  });

  it('(d) SessionEnd delivers cancelled, or the recorded outcome; messages only on a failed handler', () => {
    project();
    start();
    const r = sessionEnd();
    expect(r.stdout).toBe('');
    let evs = recorded();
    expect(evs[1]).toMatchObject({ outcome: 'cancelled', reason: SESSION_ENDED });
    expect(lines().pop()).toMatchObject({ status: 'cancelled', reason: 'session-end' });

    fs.rmSync(recPath);
    start();
    end('stuck', 'boom');
    expect(sessionEnd().stdout).toBe('');
    evs = recorded();
    expect(evs[1]).toMatchObject({ outcome: 'failed', reason: 'boom' });
    expect(fs.existsSync(marker())).toBe(false);
    expect(fs.existsSync(inflight())).toBe(false);

    fs.rmSync(recPath);
    project({ endFails: true });
    start();
    const bad = sessionEnd();
    const reply = JSON.parse(bad.stdout);
    expect(Object.keys(reply)).toEqual(['systemMessage']);
    expect(reply.systemMessage).toBe('Ensemble lifecycle hook "endfail" failed at end of ensemble:plan: exited with code 3');
  });

  it('(e) a failing end handler makes Stop print its line; end prints nothing; state is removed', () => {
    project({ endFails: true });
    start();
    expect(end('complete', 'ok').stdout).toBe('');
    const st = stop();
    expect(JSON.parse(st.stdout)).toEqual({
      systemMessage: 'Ensemble lifecycle hook "endfail" failed at end of ensemble:plan: exited with code 3',
    });
    expect(fs.existsSync(marker())).toBe(false);
    expect(fs.existsSync(inflight())).toBe(false);

    fs.rmSync(recPath);
    const idle = stop();
    expect(idle.stdout).toBe('');
    expect(recorded()).toEqual([]);
  });

  it('(f) a blocking start handler blocks, closes the run log as stuck and leaves no state', () => {
    project({ blockStart: true });
    const r = start();
    const reply = JSON.parse(r.stdout);
    expect(reply.decision).toBe('block');
    expect(reply.reason.split('\n')[0]).toBe('Ensemble lifecycle hook "gate" blocked ensemble:plan.');
    const l = lines();
    expect(l.map((x) => x.event)).toEqual(['start', 'end']);
    expect(l[1]).toMatchObject({ status: 'stuck', summary: reply.reason.split('\n')[0] });
    expect(fs.existsSync(inflight())).toBe(false);
    expect(fs.existsSync(marker())).toBe(false);
    const evs = recorded();
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ event: 'command.end', outcome: 'failed' });
  });

  describe('(g) with the setting absent or false', () => {
    const mask = (ls) => ls.map((l) => ({ ...l, run_id: 'R', ts: 'T', ...('duration_ms' in l ? { duration_ms: 0 } : {}) }));
    it.each([['absent', null], ['false', false]])('%s: nothing delivered or written, run log as before', (_n, v) => {
      if (v !== null) setting(v);
      put('rec.sh', handlerScript(), 0o755);
      put('.ensemble/hooks.yaml', 'version: 1\nhooks:\n  rec:\n    type: shell\n    command: ./rec.sh\n    on_error: continue\ncommands:\n  ensemble:plan:\n    start: [rec]\n    end: [rec]\n');
      fs.rmSync(path.join(root, '.ensemble', 'lifecycle-state'), { recursive: true, force: true });
      const outs = [start(), end('complete', 'ok'), stop(), start(), sessionEnd()];
      for (const o of outs) {
        expect(o.status).toBe(0);
        expect(o.stdout).toBe('');
      }
      expect(recorded()).toEqual([]);
      expect(fs.existsSync(path.join(root, '.ensemble', 'lifecycle-state'))).toBe(false);
      expect(fs.existsSync(path.join(root, '.trd-state', '_lifecycle-pending'))).toBe(false);
      // The run log is exactly what the code before this change wrote: same events, fields and values.
      const l = lines();
      expect(l.map((x) => Object.keys(x))).toEqual([
        ['event', 'run_id', 'command', 'arguments', 'session_id', 'cwd', 'ts'],
        ['event', 'run_id', 'command', 'session_id', 'status', 'ts', 'duration_ms', 'summary'],
        ['event', 'run_id', 'command', 'arguments', 'session_id', 'cwd', 'ts'],
        ['event', 'run_id', 'command', 'session_id', 'status', 'ts', 'duration_ms', 'reason'],
      ]);
      expect(mask(l)).toEqual([
        { event: 'start', run_id: 'R', command: 'plan', arguments: 'x', session_id: S, cwd: root, ts: 'T' },
        { event: 'end', run_id: 'R', command: 'plan', session_id: S, status: 'complete', ts: 'T', duration_ms: 0, summary: 'ok' },
        { event: 'start', run_id: 'R', command: 'plan', arguments: 'x', session_id: S, cwd: root, ts: 'T' },
        { event: 'end', run_id: 'R', command: 'plan', session_id: S, status: 'cancelled', ts: 'T', duration_ms: 0, reason: 'session-end' },
      ]);
    });
  });

  it('(h) an invalid session id delivers nothing', () => {
    project();
    const r = run('start', { cwd: root, session_id: '../x', command: 'plan' });
    expect(r.stdout).toBe('');
    const sid = (id) => run(null, { hook_event_name: 'SessionEnd', session_id: id, cwd: root });
    expect(sid('unknown').stdout).toBe('');
    expect(run(null, { hook_event_name: 'Stop', session_id: 'a/b', cwd: root }).stdout).toBe('');
    expect(recorded()).toEqual([]);
    expect(fs.existsSync(path.join(root, '.ensemble', 'lifecycle-state'))).toBe(false);
  });

  it('(i) a runtime without the library: start prints the /rebase-project line, the rest stay silent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmdlog-copy-'));
    try {
      fs.mkdirSync(path.join(dir, 'hooks', 'lib'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'lib'));
      fs.copyFileSync(ENTRY, path.join(dir, 'hooks', 'command-log.js'));
      for (const f of ['command-log.js', 'resolve-project-root.js']) {
        fs.copyFileSync(path.join(__dirname, 'lib', f), path.join(dir, 'hooks', 'lib', f));
      }
      fs.copyFileSync(path.join(__dirname, '..', 'lib', 'sunstone-mode.js'), path.join(dir, 'lib', 'sunstone-mode.js'));
      setting(true);
      const copy = path.join(dir, 'hooks', 'command-log.js');
      const go = (mode, payload, env = {}) =>
        spawnSync('node', mode ? [copy, mode] : [copy], { input: JSON.stringify(payload), cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, ...env } });
      const s = go('start', { cwd: root, session_id: S, command: 'plan' });
      expect(s.stdout).toBe(
        '{"systemMessage":"Ensemble lifecycle hooks are on (ensemble.sunstoneMetrics) but this project\'s runtime predates them; run /rebase-project."}'
      );
      expect(lines().map((x) => x.event)).toEqual(['start']);
      expect(go('end', { status: 'complete' }, { CLAUDE_SESSION_ID: S }).stdout).toBe('');
      expect(go(null, { hook_event_name: 'Stop', session_id: S, cwd: root }).stdout).toBe('');
      go('start', { cwd: root, session_id: S, command: 'plan' });
      expect(go(null, { hook_event_name: 'SessionEnd', session_id: S, cwd: root }).stdout).toBe('');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('(j) a start whose deadline has passed starts no handler and reports each not-started one', () => {
    project({ twoStart: true });
    const r = start('plan', { deadline_ms: Date.now() - 1000 });
    expect(recorded()).toEqual([]);
    const reply = JSON.parse(r.stdout);
    expect(reply.systemMessage.split('\n')).toEqual([
      `Ensemble lifecycle hook "rec" failed at start of ensemble:plan: not started, the hook's time budget was spent`,
      `Ensemble lifecycle hook "rec2" failed at start of ensemble:plan: not started, the hook's time budget was spent`,
    ]);
  });
});

describe('vendoring', () => {
  it('the vendored entry is byte-identical to the package copy and keeps its exec bit', () => {
    const vendored = path.resolve(__dirname, '..', '..', '..', '.claude', 'hooks', 'command-log.js');
    expect(fs.readFileSync(vendored)).toEqual(fs.readFileSync(ENTRY));
    expect(fs.statSync(vendored).mode & 0o111).not.toBe(0);
  });
});

describe('span trace launch (ensemble.sunstoneMetrics)', () => {
  const setting = (on) => {
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(
      path.join(root, '.claude', 'settings.json'),
      JSON.stringify({ ensemble: { sunstoneMetrics: on } })
    );
  };
  const T0 = 1_700_000_000_000;
  const clock = (t) => ({ now: () => t.v });

  it('endRun launches once per closed run, complete and then stuck, with that run\'s facts', () => {
    setting(true);
    const calls = [];
    const t = { v: T0 };
    const opts = { ...clock(t), launchTrace: (r, run) => calls.push({ r, run }) };
    const a = log.startRun({ root, sessionId: 's1', command: 'plan' }, opts);
    t.v += 2000;
    log.endRun({ root, sessionId: 's1', status: 'complete' }, opts);
    const b = log.startRun({ root, sessionId: 's1', command: 'amend' }, opts);
    t.v += 3000;
    log.endRun({ root, sessionId: 's1', status: 'stuck' }, opts);
    expect(calls).toHaveLength(2);
    expect(calls[0].r).toBe(root);
    expect(calls[0].run).toMatchObject({
      run_id: a, command: 'plan', session_id: 's1', outcome: 'complete',
      started_at: new Date(T0).toISOString(), ended_at: new Date(T0 + 2000).toISOString(),
    });
    expect(calls[1].run).toMatchObject({ run_id: b, command: 'amend', outcome: 'stuck' });
    expect(fs.existsSync(pointerPath('s1'))).toBe(false);
  });

  it('cancelOpenRun launches once and passes the transcript path on', () => {
    setting(true);
    const calls = [];
    const t = { v: T0 };
    const opts = { ...clock(t), launchTrace: (r, run) => calls.push(run) };
    const id = log.startRun({ root, sessionId: 's1', command: 'plan' }, opts);
    t.v += 500;
    log.cancelOpenRun({ root, sessionId: 's1', transcriptPath: '/x/s1.jsonl' }, opts);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ run_id: id, outcome: 'cancelled', transcript_path: '/x/s1.jsonl' });
  });

  it('a startRun that cancels a prior run launches its trace after the new start line and pointer exist', () => {
    setting(true);
    const calls = [];
    const seen = [];
    const t = { v: T0 };
    const opts = {
      ...clock(t),
      launchTrace: (r, run) => {
        calls.push(run);
        seen.push({ lines: lines().map((x) => x.event), pointer: fs.existsSync(pointerPath('s1')) });
      },
    };
    const first = log.startRun({ root, sessionId: 's1', command: 'plan' }, opts);
    t.v += 1000;
    const second = log.startRun({ root, sessionId: 's1', command: 'amend' }, opts);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ run_id: first, command: 'plan', outcome: 'cancelled' });
    expect(seen[0]).toEqual({ lines: ['start', 'end', 'start'], pointer: true });
    expect(JSON.parse(fs.readFileSync(pointerPath('s1'), 'utf8')).run_id).toBe(second);
  });

  it('never launches and creates no .ensemble/ with the setting off or absent', () => {
    const launch = jest.fn();
    for (const on of [false, undefined]) {
      if (on === false) setting(false);
      else fs.rmSync(path.join(root, '.claude', 'settings.json'), { force: true });
      log.startRun({ root, sessionId: 's1', command: 'plan' }, { launchTrace: launch });
      log.startRun({ root, sessionId: 's1', command: 'amend' }, { launchTrace: launch });
      log.endRun({ root, sessionId: 's1', status: 'complete' }, { launchTrace: launch });
      log.startRun({ root, sessionId: 's1', command: 'plan' }, { launchTrace: launch });
      log.cancelOpenRun({ root, sessionId: 's1' }, { launchTrace: launch });
    }
    expect(launch).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(root, '.ensemble'))).toBe(false);
  });

  it('a launcher that throws still leaves the end line written and the pointer removed', () => {
    setting(true);
    const opts = { launchTrace: () => { throw new Error('boom'); } };
    log.startRun({ root, sessionId: 's1', command: 'plan' }, opts);
    expect(log.endRun({ root, sessionId: 's1', status: 'complete' }, opts)).toBe(true);
    expect(lines().map((x) => x.event)).toEqual(['start', 'end']);
    expect(fs.existsSync(pointerPath('s1'))).toBe(false);
  });

  it('a pointer with no usable started_at still ends the old run and starts the new one', () => {
    setting(true);
    const calls = [];
    const opts = { launchTrace: (r, run) => calls.push(run) };
    fs.mkdirSync(path.dirname(pointerPath('s1')), { recursive: true });
    fs.writeFileSync(pointerPath('s1'), JSON.stringify({ run_id: 'old-run', command: 'plan' }));
    const id = log.startRun({ root, sessionId: 's1', command: 'amend' }, opts);
    expect(id).toMatch(UUID_V4);
    expect(lines().map((x) => x.event)).toEqual(['end', 'start']);
    expect(calls[0]).toMatchObject({ run_id: 'old-run', started_at: null });
    fs.writeFileSync(pointerPath('s1'), JSON.stringify({ run_id: 'bad', command: 'plan', started_at: 'x' }));
    expect(log.endRun({ root, sessionId: 's1', status: 'complete' }, opts)).toBe(true);
  });

  it('the default launcher leaves the trace on disk (SessionEnd via the CLI)', async () => {
    setting(true);
    // keep the writer's session-file search inside the temp project, not the real ~/.claude
    const env = { CLAUDE_CONFIG_DIR: path.join(root, 'claude-config') };
    cli('start', { cwd: root, session_id: 's9', command: 'plan' }, env);
    const r = cli(null, { hook_event_name: 'SessionEnd', session_id: 's9', cwd: root, transcript_path: path.join(root, 'none.jsonl') }, env);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    const runId = lines()[0].run_id;
    const trace = path.join(root, '.ensemble', 'state', 'toolchain', `trace-${runId}.jsonl`);
    const deadline = Date.now() + 5000;
    while (!fs.existsSync(trace) && Date.now() < deadline) {
      await new Promise((res) => setTimeout(res, 50));
    }
    expect(fs.existsSync(trace)).toBe(true);
    expect(fs.readFileSync(trace, 'utf8')).toContain('"span_start"');
  });
});
