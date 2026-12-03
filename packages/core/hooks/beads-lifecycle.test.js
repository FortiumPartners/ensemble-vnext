/**
 * Tests for beads-lifecycle.js (D12): the SubagentStop hook that closes a task's bead.
 *
 * `br` is the shared stub from test/helpers/br-stub.js. The map the hook reads is the one a real
 * `beads.js scaffold` run wrote, so the seam from the scaffold's id map to the hook is exercised.
 * Each SubagentStop payload points at an `agent-<id>.jsonl` whose `.meta.json` carries the label.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const hook = require('./beads-lifecycle');
const { STUB } = require('../../../test/helpers/br-stub');

const HOOK_JS = path.join(__dirname, 'beads-lifecycle.js');
const BEADS_JS = path.join(__dirname, '..', 'lib', 'beads.js');
const FIXTURE = path.join(__dirname, '..', '..', '..', 'test', 'fixtures', 'beads', 'two-phase-four-task.md');
const TRD = 'docs/TRD/two-phase-four-task.md';
const STATE_DIR = '.trd-state/two-phase-four-task';

let root;
let binDir;
let stubDir;
let metaDir;
let savedPath;

function write(rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** A project with `br` stubbed first on PATH and the TRD scaffolded, unless told otherwise. */
function makeProject({ settings = { ensemble: { beads: true } }, scaffold = true } = {}) {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ensemble-beads-hook-'));
  binDir = `${root}-bin`;
  stubDir = `${root}-stub`;
  metaDir = `${root}-meta`;
  for (const d of [binDir, stubDir, metaDir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(binDir, 'br'), STUB, { mode: 0o755 });
  write('.claude/settings.json', JSON.stringify(settings));
  write(TRD, fs.readFileSync(FIXTURE, 'utf8'));
  write('docs/PRD/two-phase-four-task.md', '# PRD\n');
  write('.trd-state/current.json', JSON.stringify({ trd: TRD }));
  savedPath = process.env.PATH;
  process.env.PATH = `${binDir}${path.delimiter}${savedPath}`;
  process.env.BR_STUB_DIR = stubDir;
  if (scaffold) {
    const r = spawnSync(process.execPath, [BEADS_JS, 'scaffold', '--trd', TRD, '--state-dir', STATE_DIR, '--root', root], { encoding: 'utf8', env: process.env });
    expect(JSON.parse(r.stdout.split('\n')[0]).ok).toBe(true);
    fs.writeFileSync(path.join(stubDir, 'argv.jsonl'), '');
  }
  runningTasks();
}

/** The run's implement.json: every task of the fixture `in_progress`, as at dispatch (Step 4.1). */
function runningTasks(dir = STATE_DIR, status = 'in_progress') {
  const tasks = {};
  for (const t of ['FX-B001', 'FX-B002', 'FX-B003', 'FX-B004', 'constructor', 'NOPE']) tasks[t] = { status };
  write(`${dir}/implement.json`, JSON.stringify({ tasks }));
}

/** A SubagentStop payload whose agent transcript has a sibling `.meta.json` with `label`. */
function stopPayload(label, id = 'a1') {
  const transcript = path.join(metaDir, `agent-${id}.jsonl`);
  fs.writeFileSync(transcript, '');
  if (label !== null) fs.writeFileSync(path.join(metaDir, `agent-${id}.meta.json`), JSON.stringify({ description: label }));
  return {
    hook_event_name: 'SubagentStop', agent_id: id, agent_type: 'backend-implementer', cwd: root,
    agent_transcript_path: transcript, last_assistant_message: 'DONE',
  };
}

const calls = () => fs.readFileSync(path.join(stubDir, 'argv.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const store = () => JSON.parse(fs.readFileSync(path.join(stubDir, 'store.json'), 'utf8'));
const idOf = (task) => JSON.parse(fs.readFileSync(path.join(root, STATE_DIR, 'beads.json'), 'utf8')).tasks[task];
const logLines = (rel) => {
  const f = path.join(root, rel);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

beforeEach(() => { delete process.env.CLAUDE_PROJECT_DIR; });
afterEach(() => {
  process.env.PATH = savedPath;
  delete process.env.BR_STUB_DIR;
  for (const d of [root, binDir, stubDir, metaDir]) fs.rmSync(d, { recursive: true, force: true });
});

describe('task labels close their own bead', () => {
  test('two stops at different moments each close and sync only their own bead', () => {
    makeProject();
    const a = hook.main(stopPayload('task:FX-B001', 'agA'));
    expect(calls()).toEqual([['close', idOf('FX-B001'), '--json'], ['sync', '--flush-only', '--json']]);
    expect(a).toEqual({ task: 'FX-B001', id: idOf('FX-B001'), closed: true });

    hook.main(stopPayload('task:FX-B004', 'agB'));
    expect(calls().slice(2)).toEqual([['close', idOf('FX-B004'), '--json'], ['sync', '--flush-only', '--json']]);
    const status = (id) => store().beads.find((b) => b.id === id).status;
    expect(status(idOf('FX-B001'))).toBe('closed');
    expect(status(idOf('FX-B004'))).toBe('closed');
    expect(status(idOf('FX-B002'))).toBe('open');
  });

  test('a close br refuses is logged and sync is skipped', () => {
    makeProject();
    hook.main(stopPayload('task:FX-B002')); // its blocker FX-B001 is still open
    expect(calls().map((a) => a[0])).toEqual(['close']);
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`)[0]).toMatchObject({ verb: 'close', task: 'FX-B002' });
  });
});

describe('payloads that spawn nothing', () => {
  test.each([
    ['a gate label', 'gate:verify-app'],
    ['no label', null],
    ['a label that is not task:', 'review:x'],
    ['a task the map does not know', 'task:NOPE'],
    ['a task named like an object property', 'task:constructor'],
  ])('%s', (_name, label) => {
    makeProject();
    expect(hook.main(stopPayload(label))).toBeNull();
    expect(calls()).toEqual([]);
  });

  test('no transcript path', () => {
    makeProject();
    expect(hook.main({ hook_event_name: 'SubagentStop', cwd: root })).toBeNull();
    expect(calls()).toEqual([]);
  });

  test.each([
    ['beads false', { ensemble: { beads: false } }],
    ['the key absent', { ensemble: {} }],
    ['sunstoneMetrics alone', { ensemble: { sunstoneMetrics: true } }],
  ])('mode off (%s)', (_name, settings) => {
    makeProject({ scaffold: false, settings });
    write(`${STATE_DIR}/beads.json`, JSON.stringify({ version: 1, slug: 's', epic: 'bd-1', phases: {}, tasks: { 'FX-B001': 'bd-2' } }));
    fs.writeFileSync(path.join(stubDir, 'argv.jsonl'), '');
    expect(hook.main(stopPayload('task:FX-B001'))).toBeNull();
    expect(calls()).toEqual([]);
  });

  test('no beads.json: nothing is spawned', () => {
    makeProject({ scaffold: false });
    fs.writeFileSync(path.join(stubDir, 'argv.jsonl'), '');
    expect(hook.main(stopPayload('task:FX-B001'))).toBeNull();
    expect(calls()).toEqual([]);
  });

  test('closes the run\'s own bead when current.json names another feature', () => {
    makeProject();
    write('.trd-state/current.json', JSON.stringify({ trd: 'docs/TRD/other.md' }));
    const otherMap = JSON.parse(fs.readFileSync(path.join(root, STATE_DIR, 'beads.json'), 'utf8'));
    write('.trd-state/other/beads.json', JSON.stringify({ ...otherMap, tasks: { 'FX-B001': 'OTHER-BEAD' } }));
    const out = hook.main(stopPayload('task:FX-B001'));
    expect(out).toEqual({ task: 'FX-B001', id: idOf('FX-B001'), closed: true });
    expect(calls()[0]).toEqual(['close', idOf('FX-B001'), '--json']);
  });

  test('several features with the task in_progress and mapped: nothing is closed, one line is logged', () => {
    makeProject();
    write('.trd-state/second/beads.json', fs.readFileSync(path.join(root, STATE_DIR, 'beads.json'), 'utf8'));
    runningTasks('.trd-state/second');
    expect(hook.main(stopPayload('task:FX-B001'))).toBeNull();
    expect(calls()).toEqual([]);
    const lines = logLines('.trd-state/_beads-log.jsonl');
    expect(lines).toHaveLength(1);
    expect(lines[0].error).toMatch(/several/);
  });

  test('no resolvable feature: nothing is spawned and one line goes to the shared log', () => {
    makeProject();
    runningTasks(STATE_DIR, 'success');
    expect(hook.main(stopPayload('task:FX-B001'))).toBeNull();
    expect(calls()).toEqual([]);
    expect(logLines('.trd-state/_beads-log.jsonl')).toHaveLength(1);
  });
});

describe('as a process', () => {
  const run = (payload, env = {}) => spawnSync(process.execPath, [HOOK_JS], {
    input: payload === undefined ? '' : JSON.stringify(payload), encoding: 'utf8', env: { ...process.env, ...env },
  });

  test('prints {"continue": true} and exits 0, closing the bead', () => {
    makeProject();
    const r = run(stopPayload('task:FX-B001'));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ continue: true });
    expect(calls()[0]).toEqual(['close', idOf('FX-B001'), '--json']);
  });

  test('mode off still prints {"continue": true}', () => {
    makeProject({ scaffold: false, settings: { ensemble: { beads: false } } });
    const r = run(stopPayload('task:FX-B001'));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ continue: true });
  });

  test('empty or malformed stdin and a missing br are survived', () => {
    makeProject();
    expect(JSON.parse(run(undefined).stdout)).toEqual({ continue: true });
    const bad = spawnSync(process.execPath, [HOOK_JS], { input: '{nope', encoding: 'utf8' });
    expect(bad.status).toBe(0);
    expect(JSON.parse(bad.stdout)).toEqual({ continue: true });
    const r = run(stopPayload('task:FX-B001'), { PATH: path.join(root, 'nowhere') });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ continue: true });
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`).some((l) => l.verb === 'close')).toBe(true);
  });
});

describe('vendored copies', () => {
  const claudeCopy = path.join(__dirname, '..', '..', '..', '.claude', 'hooks', 'beads-lifecycle.js');
  const fullLink = path.join(__dirname, '..', '..', 'full', 'hooks', 'beads-lifecycle.js');

  test('.claude/hooks/beads-lifecycle.js is identical to its source', () => {
    expect(fs.readFileSync(claudeCopy, 'utf8')).toBe(fs.readFileSync(HOOK_JS, 'utf8'));
  });

  test('packages/full/hooks/beads-lifecycle.js is a symlink to the source', () => {
    expect(fs.readlinkSync(fullLink)).toBe('../../core/hooks/beads-lifecycle.js');
  });
});
