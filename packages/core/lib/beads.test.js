/**
 * Tests for beads.js: the switch, the `br` runner and its failure log, the version gate, the id
 * map, and the `enabled`, `scaffold` and `failures` verbs.
 *
 * `br` is not installed here and these tests never need it: a stub executable named `br` sits
 * first on PATH, records each argv as a line of `argv.jsonl`, and answers from a small store kept
 * in `store.json` (each call is a new process). The stub models what the TRD says `br` 0.6.0
 * does (D8): `list --all --limit 0 --json` prints an array of `{id, title, status, labels}`,
 * `create ... --json` prints `{id, ...}`, `dep add <blocked> <blocker>` refuses a repeat, and
 * `close` refuses a bead whose blocker is still open. Whether the real list output carries
 * `labels` and `status` is an assumption nobody has run against a real `br`.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const beads = require('./beads');

const BEADS_JS = path.join(__dirname, 'beads.js');
const FIXTURE = path.join(__dirname, '..', '..', '..', 'test', 'fixtures', 'beads', 'two-phase-four-task.md');
const TRD = 'docs/TRD/two-phase-four-task.md';
const FEATURE = 'two-phase-four-task';
const STATE_DIR = `.trd-state/${FEATURE}`;
const SLUG = 'two-phase-four-task';

const { STUB } = require('../../../test/helpers/br-stub');

let root;
let binDir;
let stubDir;

function write(rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function makeProject({ settings = { ensemble: { beads: true } }, current = { trd: TRD } } = {}) {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ensemble-beads-test-'));
  binDir = path.join(root, '..', path.basename(root) + '-bin');
  stubDir = path.join(root, '..', path.basename(root) + '-stub');
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(stubDir, { recursive: true });
  fs.writeFileSync(path.join(binDir, 'br'), STUB, { mode: 0o755 });
  if (settings) write('.claude/settings.json', JSON.stringify(settings));
  write(TRD, fs.readFileSync(FIXTURE, 'utf8'));
  write('docs/PRD/two-phase-four-task.md', '# PRD\n');
  if (current) write('.trd-state/current.json', JSON.stringify(current));
}

/** Run `beads.js <args>` as a process, with the stub first on PATH (or no br at all). */
function cli(args, { env = {}, brOnPath = true } = {}) {
  const r = spawnSync(process.execPath, [BEADS_JS, ...args, '--root', root], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: brOnPath ? `${binDir}${path.delimiter}${process.env.PATH}` : path.join(root, 'nowhere'),
      BR_STUB_DIR: stubDir,
      ...env,
    },
  });
  expect(r.status).toBe(0);
  const lines = r.stdout.trim().split('\n');
  return JSON.parse(lines[0]);
}

const scaffold = (opts) => cli(['scaffold', '--trd', TRD, '--state-dir', STATE_DIR], opts);

function calls() {
  const f = path.join(stubDir, 'argv.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}
const callsOf = (verb) => calls().filter((a) => a[0] === verb);
const store = () => JSON.parse(fs.readFileSync(path.join(stubDir, 'store.json'), 'utf8'));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const logLines = (rel) => {
  const f = path.join(root, rel);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

afterEach(() => {
  for (const d of [root, binDir, stubDir]) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});

describe('beadsEnabled (the switch)', () => {
  test.each([
    ['absent', { ensemble: {} }, false],
    ['false', { ensemble: { beads: false } }, false],
    ['the string "true"', { ensemble: { beads: 'true' } }, false],
    ['true', { ensemble: { beads: true } }, true],
    ['sunstoneMetrics alone', { ensemble: { sunstoneMetrics: true } }, false],
    ['beads without sunstoneMetrics', { ensemble: { beads: true } }, true],
  ])('%s', (_name, settings, expected) => {
    makeProject({ settings });
    expect(beads.beadsEnabled(root)).toBe(expected);
  });

  test('false with no settings file or a malformed one', () => {
    makeProject({ settings: null });
    expect(beads.beadsEnabled(root)).toBe(false);
    write('.claude/settings.json', '{nope');
    expect(beads.beadsEnabled(root)).toBe(false);
  });
});

describe('mode off: every verb prints {"enabled":false} and spawns nothing', () => {
  test.each([
    ['no beads key', { ensemble: {} }],
    ['beads false', { ensemble: { beads: false } }],
    ['sunstoneMetrics true, beads absent', { ensemble: { sunstoneMetrics: true } }],
  ])('%s', (_name, settings) => {
    makeProject({ settings });
    expect(cli(['enabled'])).toEqual({ enabled: false });
    expect(scaffold()).toEqual({ enabled: false });
    expect(cli(['failures', '--since', '2020-01-01T00:00:00.000Z'])).toEqual({ enabled: false });
    expect(cli(['claim', '--task', 'FX-B001'])).toEqual({ enabled: false });
    expect(cli(['settle', '--phase', '1', '--state', `${STATE_DIR}/implement.json`])).toEqual({ enabled: false });
    expect(cli(['phase', '--phase', '1', '--result', 'PASS'])).toEqual({ enabled: false });
    expect(cli(['close-epic'])).toEqual({ enabled: false });
    expect(calls()).toEqual([]);
  });

  test('beads true with sunstoneMetrics absent mirrors', () => {
    makeProject();
    expect(cli(['enabled'])).toEqual({ enabled: true });
    expect(scaffold().ok).toBe(true);
  });

  test('enabled --text adds a human line after the JSON', () => {
    makeProject();
    const r = spawnSync(process.execPath, [BEADS_JS, 'enabled', '--text', '--root', root], { encoding: 'utf8' });
    const lines = r.stdout.trim().split('\n');
    expect(JSON.parse(lines[0])).toEqual({ enabled: true });
    expect(lines[1]).toMatch(/^beads: on/);
  });

  test('a usage error exits 2', () => {
    makeProject();
    const r = spawnSync(process.execPath, [BEADS_JS, 'scaffold', '--root', root], { encoding: 'utf8' });
    expect(r.status).toBe(2);
  });
});

describe('scaffold', () => {
  test('one list, 7 creates, the plan edges, 7 label adds, ends with sync', () => {
    makeProject();
    const out = scaffold();
    expect(out).toMatchObject({
      enabled: true, ok: true, slug: SLUG, initialised: true,
      created: { epic: 1, phases: 2, tasks: 4 }, lateCloses: [], failures: 0,
    });
    expect(out.startedAt).toMatch(/^\d{4}-\d\d-\d\dT/);

    const all = calls();
    expect(all[0]).toEqual(['--version']);
    expect(all[1]).toEqual(['init']);
    expect(callsOf('list')).toEqual([['list', '--all', '--limit', '0', '--json']]);
    expect(callsOf('create')).toHaveLength(7);
    for (const c of callsOf('create')) {
      expect(c).toEqual(expect.arrayContaining(['--title', '--type', '-d', '--json']));
      expect(c).not.toContain('--priority');
    }
    // epic, then phases, then tasks
    expect(callsOf('create').map((c) => c[2])).toEqual([
      expect.stringMatching(/^\[trd:two-phase-four-task\] Implement TRD/),
      expect.stringContaining(':phase:1]'),
      expect.stringContaining(':phase:2]'),
      expect.stringContaining(':task:FX-B001]'),
      expect.stringContaining(':task:FX-B002]'),
      expect.stringContaining(':task:FX-B003]'),
      expect.stringContaining(':task:FX-B004]'),
    ]);
    // 2 story-blocks-epic + 4 task-blocks-story + 2 task-depends
    const deps = all.filter((a) => a[0] === 'dep');
    expect(deps).toHaveLength(8);
    for (const d of deps) expect(d.slice(0, 2)).toEqual(['dep', 'add']), expect(d).toEqual(expect.arrayContaining(['--type', 'blocks', '--json']));
    expect(callsOf('label')).toHaveLength(7);
    for (const l of callsOf('label')) expect(l).toEqual(['label', 'add', expect.stringMatching(/^bd-\d$/), '-l', SLUG, '--json']);
    expect(all[all.length - 1]).toEqual(['sync', '--flush-only', '--json']);
    // creates precede edges precede labels
    const verbs = all.map((a) => a[0]);
    expect(verbs.lastIndexOf('create')).toBeLessThan(verbs.indexOf('dep'));
    expect(verbs.lastIndexOf('dep')).toBeLessThan(verbs.indexOf('label'));
  });

  test('a dependant edge is "blocked, then blocker": the task depends on its blocker', () => {
    makeProject();
    scaffold();
    const s = store();
    const id = (t) => s.beads.find((b) => b.title.includes(`:task:${t}]`)).id;
    expect(s.edges).toContainEqual([id('FX-B002'), id('FX-B001')]);
  });

  test('a second scaffold creates nothing and adds no label', () => {
    makeProject();
    scaffold();
    fs.rmSync(path.join(stubDir, 'argv.jsonl'));
    const out = scaffold();
    expect(out).toMatchObject({ ok: true, initialised: false, created: { epic: 0, phases: 0, tasks: 0 }, failures: 0 });
    expect(callsOf('create')).toEqual([]);
    expect(callsOf('label')).toEqual([]);
    expect(callsOf('list')).toHaveLength(1);
    // the edges are re-sent and refused as already existing: done, not a failure
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`)).toEqual([]);
  });

  test('beads.json maps every created id and is rebuilt on a second run', () => {
    makeProject();
    scaffold();
    const s = store();
    const idOf = (needle) => s.beads.find((b) => b.title.includes(needle)).id;
    const expected = {
      version: 1,
      slug: SLUG,
      epic: idOf('Implement TRD'),
      phases: { 1: idOf(':phase:1]'), 2: idOf(':phase:2]') },
      tasks: { 'FX-B001': idOf('FX-B001'), 'FX-B002': idOf('FX-B002'), 'FX-B003': idOf('FX-B003'), 'FX-B004': idOf('FX-B004') },
    };
    expect(readJson(`${STATE_DIR}/beads.json`)).toEqual(expected);
    fs.rmSync(path.join(root, STATE_DIR, 'beads.json'));
    scaffold();
    expect(readJson(`${STATE_DIR}/beads.json`)).toEqual(expected);
    expect(fs.readdirSync(path.join(root, STATE_DIR)).filter((f) => f.includes('.tmp.'))).toEqual([]);
  });

  test('a bead that exists without the label gets one', () => {
    makeProject();
    scaffold();
    const s = store();
    s.beads[3].labels = [];
    fs.writeFileSync(path.join(stubDir, 'store.json'), JSON.stringify(s));
    fs.rmSync(path.join(stubDir, 'argv.jsonl'));
    scaffold();
    expect(callsOf('label')).toEqual([['label', 'add', s.beads[3].id, '-l', SLUG, '--json']]);
  });

  test('a failing create is logged once, the rest finish, and the verb exits 0', () => {
    makeProject();
    const out = scaffold({ env: { BR_STUB_FAIL_CREATE: 'FX-B003' } });
    expect(out).toMatchObject({ ok: true, created: { epic: 1, phases: 2, tasks: 3 }, failures: 1 });
    expect(callsOf('create')).toHaveLength(7);
    const lines = logLines(`${STATE_DIR}/beads-log.jsonl`);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ verb: 'create', task: 'FX-B003', argv0: 'br', exit: 1 });
    expect(lines[0].error).toMatch(/simulated create failure/);
    expect(JSON.stringify(lines[0]).length).toBeLessThan(beads.MAX_LOG_LINE_BYTES);
    const map = readJson(`${STATE_DIR}/beads.json`);
    expect(Object.keys(map.tasks).sort()).toEqual(['FX-B001', 'FX-B002', 'FX-B004']);
    // the missing bead is created by the next scaffold
    const again = scaffold();
    expect(again.created).toEqual({ epic: 0, phases: 0, tasks: 1 });
    expect(Object.keys(readJson(`${STATE_DIR}/beads.json`).tasks)).toHaveLength(4);
  });

  test('a long create line stays under the log-line bound', () => {
    makeProject();
    const huge = 'x'.repeat(5000);
    beads.logFailure(path.join(root, STATE_DIR, 'beads-log.jsonl'), {
      verb: 'create', task: 'T', args: ['create', '-d', huge, huge], exit: 1, error: huge,
    });
    const raw = fs.readFileSync(path.join(root, STATE_DIR, 'beads-log.jsonl'), 'utf8');
    expect(Buffer.byteLength(raw)).toBeLessThan(beads.MAX_LOG_LINE_BYTES);
    expect(JSON.parse(raw).verb).toBe('create');
  });

  test.each([
    ['a different version', { env: { BR_STUB_VERSION: '0.7.6' } }, /br is 0\.7\.6, not 0\.6\.0/],
    ['no br on PATH', { brOnPath: false }, /br is not installed/],
  ])('%s gives versionError and no other spawn', (_name, opts, message) => {
    makeProject();
    const out = scaffold(opts);
    expect(out.enabled).toBe(true);
    expect(out.versionError).toMatch(message);
    expect(out.versionError).toContain('cargo install beads_rust --version 0.6.0 --locked');
    expect(out.versionError).toMatch(/^beads mode is on but br /);
    expect(out.startedAt).toMatch(/^\d{4}-/);
    expect(calls().filter((a) => a[0] !== '--version')).toEqual([]);
    expect(fs.existsSync(path.join(root, STATE_DIR, 'beads.json'))).toBe(false);
  });

  test.each([
    ['current.json absent', null],
    ['current.json all null', { prd: null, trd: null, status: null, branch: null }],
  ])('%s: noFeature, no spawn, one line in the shared log', (_name, current) => {
    makeProject({ current });
    const out = scaffold();
    expect(out).toMatchObject({ enabled: true, ok: false, noFeature: true });
    expect(out.startedAt).toMatch(/^\d{4}-/);
    expect(calls()).toEqual([]);
    const lines = logLines('.trd-state/_beads-log.jsonl');
    expect(lines).toHaveLength(1);
    expect(lines[0].error).toMatch(/current\.json/);
    expect(fs.existsSync(path.join(root, STATE_DIR))).toBe(false);
  });

  test('a --state-dir that is not the feature current.json names is also noFeature', () => {
    makeProject({ current: { trd: 'docs/TRD/some-other-feature.md' } });
    expect(scaffold()).toMatchObject({ noFeature: true });
    expect(calls()).toEqual([]);
  });

  test('every output that is not mode-off carries startedAt', () => {
    makeProject();
    expect(scaffold().startedAt).toBeDefined();
  });

  test('a missing TRD is reported and spawns nothing', () => {
    makeProject();
    const out = cli(['scaffold', '--trd', 'docs/TRD/missing.md', '--state-dir', STATE_DIR]);
    expect(out).toMatchObject({ enabled: true, ok: false });
    expect(out.error).toMatch(/missing\.md/);
    expect(calls()).toEqual([]);
  });
});

describe('scaffold catch-up (D16)', () => {
  const state = (over) => JSON.stringify({
    strategy: 'tdd',
    tasks: {
      'FX-B001': { status: 'success', phase: 1, dispatched_at: '2026-01-01T00:00:00.000Z', completed_at: '2026-01-01T00:01:00.000Z' },
      'FX-B002': { status: 'success', phase: 1, dispatched_at: '2026-01-01T00:02:00.000Z', completed_at: null },
      'FX-B003': { status: 'pending', phase: 2 },
      ...(over && over.tasks),
    },
    checkpoints: [{ phase: 1, commit: 'abc', coverage: { unit: 87.5, integration: null }, timestamp: '2026-01-01T00:10:00.000Z' }],
    ...(over && over.rest),
  });

  const idOf = (needle) => store().beads.find((b) => b.title.includes(needle)).id;
  const statusOf = (id) => store().beads.find((b) => b.id === id).status;

  test('closes recorded-success tasks blockers first, then comments and closes the checkpointed phase', () => {
    makeProject();
    write(`${STATE_DIR}/implement.json`, state());
    const out = scaffold();
    const t1 = idOf('FX-B001');
    const t2 = idOf('FX-B002');
    const p1 = idOf(':phase:1]');
    expect(out.lateCloses).toEqual([t1, t2, p1]);
    expect(out.failures).toBe(0);

    const seq = calls().filter((a) => ['close', 'comments'].includes(a[0]));
    expect(seq).toEqual([
      ['close', t1, '--json'],
      ['close', t2, '--json'],
      ['comments', 'add', p1, 'Quality gate result: PASS | unit: 87.5% | integration:  | strategy: tdd', '--json'],
      ['close', p1, '--json'],
    ]);
    expect(statusOf(p1)).toBe('closed');
    expect(statusOf(idOf('FX-B003'))).toBe('open');
    expect(statusOf(idOf(':phase:2]'))).toBe('open');
    // the sync is still last
    expect(calls().pop()).toEqual(['sync', '--flush-only', '--json']);
  });

  test('a second run closes nothing more', () => {
    makeProject();
    write(`${STATE_DIR}/implement.json`, state());
    scaffold();
    fs.rmSync(path.join(stubDir, 'argv.jsonl'));
    const out = scaffold();
    expect(out.lateCloses).toEqual([]);
    expect(callsOf('close')).toEqual([]);
    expect(callsOf('comments')).toEqual([]);
  });

  test('a phase with all tasks done but no checkpoint after them is not closed', () => {
    makeProject();
    write(`${STATE_DIR}/implement.json`, state({ rest: { checkpoints: [{ phase: 1, coverage: {}, timestamp: '2026-01-01T00:00:30.000Z' }] } }));
    const out = scaffold();
    expect(out.lateCloses).toEqual([idOf('FX-B001'), idOf('FX-B002')]);
    expect(callsOf('comments')).toEqual([]);
    expect(statusOf(idOf(':phase:1]'))).toBe('open');
  });

  test('a null completed_at falls back to dispatched_at for the checkpoint comparison', () => {
    makeProject();
    // FX-B002 has completed_at null and dispatched_at 00:02; a checkpoint at 00:01:30 is before it.
    write(`${STATE_DIR}/implement.json`, state({ rest: { checkpoints: [{ phase: 1, coverage: {}, timestamp: '2026-01-01T00:01:30.000Z' }] } }));
    scaffold();
    expect(callsOf('comments')).toEqual([]);
  });

  test('a phase whose tasks carry no times takes the earliest checkpoint at or above its number', () => {
    makeProject();
    write(`${STATE_DIR}/implement.json`, state({
      tasks: { 'FX-B003': { status: 'success', phase: 2 }, 'FX-B004': { status: 'success', phase: 2 } },
      rest: { checkpoints: [
        { phase: 1, coverage: { unit: 87.5, integration: null }, timestamp: '2026-01-01T00:10:00.000Z' },
        { phase: 2, coverage: { unit: 92, integration: null }, timestamp: '2026-01-01T00:20:00.000Z' },
      ] },
    }));
    scaffold();
    const p2 = idOf(':phase:2]');
    expect(callsOf('comments')).toContainEqual(['comments', 'add', p2, 'Quality gate result: PASS | unit: 92% | integration:  | strategy: tdd', '--json']);
  });

  test('one checkpoint recorded with phase 2 covers phases 1 and 2 of a group', () => {
    makeProject();
    write(`${STATE_DIR}/implement.json`, state({
      tasks: {
        'FX-B003': { status: 'success', phase: 2, dispatched_at: '2026-01-01T00:03:00.000Z', completed_at: '2026-01-01T00:04:00.000Z' },
        'FX-B004': { status: 'success', phase: 2, dispatched_at: '2026-01-01T00:03:00.000Z', completed_at: '2026-01-01T00:05:00.000Z' },
      },
      rest: { checkpoints: [{ phase: 2, commit: 'def', coverage: { unit: 90, integration: 60 }, timestamp: '2026-01-01T00:10:00.000Z' }] },
    }));
    const out = scaffold();
    const p1 = idOf(':phase:1]');
    const p2 = idOf(':phase:2]');
    const line = 'Quality gate result: PASS | unit: 90% | integration: 60% | strategy: tdd';
    expect(callsOf('comments')).toEqual([
      ['comments', 'add', p1, line, '--json'],
      ['comments', 'add', p2, line, '--json'],
    ]);
    expect(statusOf(p1)).toBe('closed');
    expect(statusOf(p2)).toBe('closed');
    expect(out.lateCloses).toEqual(expect.arrayContaining([p1, p2]));
    expect(out.failures).toBe(0);
    // every task bead closed before any phase bead
    const order = calls().filter((a) => a[0] === 'close').map((a) => a[1]);
    expect(order.indexOf(p1)).toBeGreaterThan(Math.max(...['FX-B001', 'FX-B002'].map((t) => order.indexOf(idOf(t)))));
    expect(order.indexOf(p2)).toBeGreaterThan(Math.max(...['FX-B003', 'FX-B004'].map((t) => order.indexOf(idOf(t)))));
  });

  test('a task not recorded as success is never closed; a missing implement.json is no catch-up', () => {
    makeProject();
    scaffold();
    expect(callsOf('close')).toEqual([]);
    write(`${STATE_DIR}/implement.json`, '{not json');
    scaffold();
    expect(callsOf('close')).toEqual([]);
  });

  test('a close that br refuses is logged and the phase is left open', () => {
    makeProject();
    // FX-B002 is recorded success but FX-B001 is not, so br refuses to close FX-B002.
    write(`${STATE_DIR}/implement.json`, state({ tasks: { 'FX-B001': { status: 'failed', phase: 1 } } }));
    const out = scaffold();
    expect(out.failures).toBe(1);
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`)[0]).toMatchObject({ verb: 'close', task: 'FX-B002' });
    expect(callsOf('comments')).toEqual([]);
    expect(out.lateCloses).toEqual([]);
  });
});

describe('failures', () => {
  test('counts the log lines since a moment', () => {
    makeProject();
    const before = new Date(Date.now() - 1000).toISOString();
    scaffold({ env: { BR_STUB_FAIL_CREATE: 'FX-B003' } });
    const out = cli(['failures', '--since', before]);
    expect(out).toMatchObject({ enabled: true, count: 1 });
    expect(out.lines).toHaveLength(1);
    expect(out.log).toMatch(/beads-log\.jsonl$/);
    expect(cli(['failures', '--since', new Date(Date.now() + 60000).toISOString()]).count).toBe(0);
  });

  test('with no feature it reads the shared log', () => {
    makeProject({ current: null });
    scaffold();
    const out = cli(['failures', '--since', '2020-01-01T00:00:00.000Z']);
    expect(out.count).toBe(1);
    expect(out.log).toMatch(/_beads-log\.jsonl$/);
  });

  test('a missing --since is a usage error', () => {
    makeProject();
    const r = spawnSync(process.execPath, [BEADS_JS, 'failures', '--root', root], { encoding: 'utf8' });
    expect(r.status).toBe(2);
  });

  test('an unparseable --since is a usage error, not a silent zero', () => {
    makeProject();
    const r = spawnSync(process.execPath, [BEADS_JS, 'failures', '--since', 'yesterday', '--root', root], { encoding: 'utf8' });
    expect(r.status).toBe(2);
  });

  test('--state-dir reads that feature\'s log after current.json was cleared by a close', () => {
    makeProject();
    const before = new Date(Date.now() - 1000).toISOString();
    scaffold({ env: { BR_STUB_FAIL_CREATE: 'FX-B003' } });
    write('.trd-state/current.json', JSON.stringify({ prd: null, trd: null, status: null, branch: null }));
    expect(cli(['failures', '--since', before]).count).toBe(0);
    const out = cli(['failures', '--since', before, '--state-dir', STATE_DIR]);
    expect(out.count).toBe(1);
    expect(out.log).toBe(path.join(STATE_DIR, 'beads-log.jsonl'));
  });
});

describe('runner', () => {
  test('never throws, logs a spawn error and returns the failure', () => {
    makeProject();
    const log = path.join(root, STATE_DIR, 'beads-log.jsonl');
    const saved = process.env.PATH;
    process.env.PATH = path.join(root, 'nowhere');
    try {
      const runner = beads.createRunner(root, log);
      const r = runner.run(['close', 'bd-1', '--json'], { verb: 'close', task: 'FX-B001' });
      expect(r.ok).toBe(false);
      expect(runner.failures()).toBe(1);
    } finally {
      process.env.PATH = saved;
    }
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`)[0]).toMatchObject({ verb: 'close', task: 'FX-B001', argv0: 'br' });
  });

  test('a timeout is a failure too', () => {
    makeProject();
    fs.writeFileSync(path.join(binDir, 'br'), '#!/bin/sh\nsleep 5\n', { mode: 0o755 });
    const saved = process.env.PATH;
    process.env.PATH = `${binDir}${path.delimiter}${saved}`;
    try {
      const runner = beads.createRunner(root, path.join(root, STATE_DIR, 'beads-log.jsonl'));
      const r = runner.run(['sync'], { verb: 'sync', timeoutMs: 100 });
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/ETIMEDOUT|timed out|SIGTERM/i);
    } finally {
      process.env.PATH = saved;
    }
  });
});

describe('id map and feature directory', () => {
  test('readMap returns null for an absent, malformed or wrong-version map', () => {
    makeProject();
    const dir = path.join(root, STATE_DIR);
    fs.mkdirSync(dir, { recursive: true });
    expect(beads.readMap(dir)).toBeNull();
    fs.writeFileSync(path.join(dir, 'beads.json'), '{nope');
    expect(beads.readMap(dir)).toBeNull();
    fs.writeFileSync(path.join(dir, 'beads.json'), JSON.stringify({ version: 9 }));
    expect(beads.readMap(dir)).toBeNull();
    const map = { version: 1, slug: 's', epic: 'bd-1', phases: { 1: 'bd-2' }, tasks: { A: 'bd-3' } };
    beads.writeMap(dir, map);
    expect(beads.readMap(dir)).toEqual(map);
  });

  test('logFile is the feature log, or the shared one when no feature resolves', () => {
    makeProject();
    expect(beads.logFile(root)).toBe(path.join(root, STATE_DIR, 'beads-log.jsonl'));
    write('.trd-state/current.json', JSON.stringify({ trd: null }));
    expect(beads.logFile(root)).toBe(path.join(root, '.trd-state', '_beads-log.jsonl'));
  });
});

describe('lifecycle verbs (D13-D15, D17)', () => {
  const STATE_FILE = `${STATE_DIR}/implement.json`;
  const NOW = '2026-01-01T00:00:00.000Z';
  const ids = {};
  const setStatus = (id, status) => {
    const st = store();
    st.beads.find((b) => b.id === id).status = status;
    fs.writeFileSync(path.join(stubDir, 'store.json'), JSON.stringify(st));
  };
  const statusOf = (id) => store().beads.find((b) => b.id === id).status;
  const argvFor = () => calls().slice(calls().findIndex((a) => a[0] === 'sync'));

  function scaffolded() {
    makeProject();
    expect(scaffold().ok).toBe(true);
    const map = readJson(`${STATE_DIR}/beads.json`);
    Object.assign(ids, { epic: map.epic, p1: map.phases[1], p2: map.phases[2], ...map.tasks });
    fs.writeFileSync(path.join(stubDir, 'argv.jsonl'), '');
    return map;
  }
  const state = (tasks) => write(STATE_FILE, JSON.stringify({ strategy: 'tdd', tasks, checkpoints: [] }));
  const lastCalls = () => calls().filter((a) => a[0] !== 'list');

  test('claim sets the task bead in_progress', () => {
    scaffolded();
    const out = cli(['claim', '--task', 'FX-B001']);
    expect(out).toMatchObject({ enabled: true, ok: true, id: ids['FX-B001'] });
    expect(calls()).toEqual([['update', ids['FX-B001'], '--status', 'in_progress', '--json']]);
    expect(statusOf(ids['FX-B001'])).toBe('in_progress');
  });

  test('claim --state-dir acts on that feature, whatever current.json names', () => {
    scaffolded();
    write('.trd-state/current.json', JSON.stringify({ trd: 'docs/TRD/other.md' }));
    const out = cli(['claim', '--task', 'FX-B001', '--state-dir', STATE_DIR]);
    expect(out).toMatchObject({ enabled: true, ok: true, id: ids['FX-B001'] });
    expect(calls()).toEqual([['update', ids['FX-B001'], '--status', 'in_progress', '--json']]);
  });

  test('settle and phase take --state-dir; one outside .trd-state is refused', () => {
    scaffolded();
    write('.trd-state/current.json', JSON.stringify({ trd: 'docs/TRD/other.md' }));
    state({ 'FX-B001': { status: 'success', phase: 1 } });
    expect(cli(['settle', '--phase', '1', '--state', STATE_FILE, '--state-dir', STATE_DIR]).ok).toBe(true);
    expect(cli(['phase', '--phase', '1', '--result', 'PASS', '--state-dir', STATE_DIR]).commented).toHaveLength(1);
    expect(cli(['claim', '--task', 'FX-B001', '--state-dir', '../elsewhere']).ok).toBe(false);
  });

  test('claim of a task the map does not know spawns nothing', () => {
    scaffolded();
    expect(cli(['claim', '--task', 'NOPE']).ok).toBe(false);
    expect(calls()).toEqual([]);
  });

  test('claim refused by br is logged and still exits 0', () => {
    scaffolded();
    const out = cli(['claim', '--task', 'FX-B001'], { env: { PATH: path.join(root, 'nowhere') } });
    expect(out.ok).toBe(false);
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`).some((l) => l.verb === 'claim')).toBe(true);
  });

  test('settle reopens a task recorded failed and late-closes a success task still open', () => {
    scaffolded();
    setStatus(ids['FX-B001'], 'closed'); // the hook closed it, the task then failed
    state({
      'FX-B001': { status: 'failed', phase: 1 },
      'FX-B004': { status: 'success', phase: 2 },
    });
    const out = cli(['settle', '--phase', '1,2', '--state', STATE_FILE]);
    expect(out).toMatchObject({ enabled: true, ok: true, reopened: [ids['FX-B001']], lateCloses: [ids['FX-B004']] });
    expect(calls().filter((a) => ['update', 'close'].includes(a[0]))).toEqual([
      ['update', ids['FX-B001'], '--status', 'open', '--json'],
      ['close', ids['FX-B004'], '--json'],
    ]);
    expect(statusOf(ids['FX-B001'])).toBe('open');
    expect(statusOf(ids['FX-B004'])).toBe('closed');
    expect(calls().pop()).toEqual(['sync', '--flush-only', '--json']);
  });

  test('settle leaves a closed success task and a pending task alone', () => {
    scaffolded();
    setStatus(ids['FX-B001'], 'closed');
    state({ 'FX-B001': { status: 'success', phase: 1 }, 'FX-B002': { status: 'pending', phase: 1 } });
    const out = cli(['settle', '--phase', '1', '--state', STATE_FILE]);
    expect(out).toMatchObject({ ok: true, reopened: [], lateCloses: [] });
    expect(lastCalls()).toEqual([]);
  });

  test('settle --phase 1,2 acts on both phases and closes blockers first', () => {
    scaffolded();
    state({
      'FX-B004': { status: 'success', phase: 2 },
      'FX-B003': { status: 'success', phase: 2 },
      'FX-B002': { status: 'success', phase: 1 },
      'FX-B001': { status: 'success', phase: 1 },
    });
    const out = cli(['settle', '--phase', '1,2', '--state', STATE_FILE]);
    expect(out.ok).toBe(true);
    expect(out.lateCloses.sort()).toEqual([ids['FX-B001'], ids['FX-B002'], ids['FX-B003'], ids['FX-B004']].sort());
    expect(out.failures).toBe(0);
    expect(logLines(`${STATE_DIR}/beads-log.jsonl`)).toEqual([]);
    // br refused the early attempts on a bead with an open blocker; the settled order is blockers first.
    expect(out.lateCloses.indexOf(ids['FX-B001'])).toBeLessThan(out.lateCloses.indexOf(ids['FX-B002']));
    expect(out.lateCloses.indexOf(ids['FX-B002'])).toBeLessThan(out.lateCloses.indexOf(ids['FX-B003']));
    for (const k of ['FX-B001', 'FX-B002', 'FX-B003', 'FX-B004']) expect(statusOf(ids[k])).toBe('closed');
  });

  test('settle only acts on the phases it is given', () => {
    scaffolded();
    state({ 'FX-B001': { status: 'success', phase: 1 }, 'FX-B004': { status: 'success', phase: 2 } });
    expect(cli(['settle', '--phase', '2', '--state', STATE_FILE]).lateCloses).toEqual([ids['FX-B004']]);
  });

  test('settle with an unreadable state or no map spawns nothing', () => {
    scaffolded();
    write(STATE_FILE, '{nope');
    expect(cli(['settle', '--phase', '1', '--state', STATE_FILE])).toMatchObject({ enabled: true, ok: false });
    expect(calls()).toEqual([]);
    fs.rmSync(path.join(root, STATE_DIR, 'beads.json'));
    state({});
    expect(cli(['settle', '--phase', '1', '--state', STATE_FILE])).toMatchObject({ ok: false });
    expect(calls()).toEqual([]);
  });

  test('phase PASS comments the gate line then closes, then syncs once', () => {
    scaffolded();
    for (const k of ['FX-B001', 'FX-B002']) setStatus(ids[k], 'closed');
    const out = cli(['phase', '--phase', '1', '--result', 'PASS', '--coverage', '{"unit":87.5,"integration":null}', '--strategy', 'tdd']);
    const line = 'Quality gate result: PASS | unit: 87.5% | integration:  | strategy: tdd';
    expect(out).toMatchObject({ enabled: true, ok: true, line, closed: [ids.p1] });
    expect(calls()).toEqual([
      ['comments', 'add', ids.p1, line, '--json'],
      ['close', ids.p1, '--json'],
      ['sync', '--flush-only', '--json'],
    ]);
  });

  test('phase FAIL comments and does not close', () => {
    scaffolded();
    const out = cli(['phase', '--phase', '1', '--result', 'FAIL', '--coverage', '{"unit":null,"integration":null}', '--strategy', 'tdd']);
    expect(out.closed).toEqual([]);
    expect(calls().map((a) => a[0])).toEqual(['comments', 'sync']);
    expect(calls()[0][3]).toBe('Quality gate result: FAIL | unit:  | integration:  | strategy: tdd');
  });

  test('phase --phase 1,2 gives both beads the same line and closes them in ascending order', () => {
    scaffolded();
    for (const k of ['FX-B001', 'FX-B002', 'FX-B003', 'FX-B004']) setStatus(ids[k], 'closed');
    const out = cli(['phase', '--phase', '2,1', '--result', 'PASS', '--coverage', '{"unit":70,"integration":55}', '--strategy', 'tdd']);
    expect(out.closed).toEqual([ids.p1, ids.p2]);
    const seq = calls().map((a) => [a[0], a[1] === 'add' ? a[2] : a[1]]);
    expect(seq).toEqual([
      ['comments', ids.p1], ['comments', ids.p2], ['close', ids.p1], ['close', ids.p2], ['sync', '--flush-only'],
    ]);
    expect(calls()[0][3]).toBe(calls()[1][3]);
  });

  test('phase leaves the strategy blank when none is given, and a bad coverage string reads as nulls', () => {
    scaffolded();
    const out = cli(['phase', '--phase', '1', '--result', 'FAIL', '--coverage', '{not json']);
    expect(out.line).toBe('Quality gate result: FAIL | unit:  | integration:  | strategy: ');
  });

  test('phase does not close a bead whose comment failed', () => {
    scaffolded();
    const out = cli(['phase', '--phase', '1', '--result', 'PASS'], { env: { PATH: path.join(root, 'nowhere') } });
    expect(out.closed).toEqual([]);
  });

  test('close-epic closes the epic then syncs', () => {
    scaffolded();
    for (const k of ['p1', 'p2']) setStatus(ids[k], 'closed');
    const out = cli(['close-epic']);
    expect(out).toMatchObject({ enabled: true, ok: true, id: ids.epic });
    expect(calls()).toEqual([['close', ids.epic, '--json'], ['sync', '--flush-only', '--json']]);
  });

  test('close-epic --state-dir closes the epic after the close cleared current.json', () => {
    scaffolded();
    for (const k of ['p1', 'p2']) setStatus(ids[k], 'closed');
    write('.trd-state/current.json', JSON.stringify({ prd: null, trd: null, status: null, branch: null }));
    const out = cli(['close-epic', '--state-dir', STATE_DIR]);
    expect(out).toMatchObject({ enabled: true, ok: true, id: ids.epic });
    expect(calls()).toEqual([['close', ids.epic, '--json'], ['sync', '--flush-only', '--json']]);
  });

  test.each([['../elsewhere'], ['.trd-state'], ['.trd-state/_shared'], ['/tmp/x']])(
    'close-epic --state-dir %s outside .trd-state/<feature> spawns nothing', (dir) => {
      scaffolded();
      expect(cli(['close-epic', '--state-dir', dir])).toMatchObject({ ok: false, noFeature: true });
      expect(calls()).toEqual([]);
    });

  test('a beads.json without tasks or phases objects reads as no map, and the verbs still exit 0', () => {
    scaffolded();
    write(`${STATE_DIR}/beads.json`, JSON.stringify({ version: 1, slug: SLUG, epic: ids.epic }));
    expect(cli(['claim', '--task', 'FX-B001'])).toMatchObject({ ok: false, noMap: true });
    expect(cli(['phase', '--phase', '1', '--result', 'PASS'])).toMatchObject({ ok: false, noMap: true });
    expect(calls()).toEqual([]);
  });

  test('with no feature the lifecycle verbs spawn nothing and log to the shared file', () => {
    makeProject({ current: null });
    for (const argv of [['close-epic'], ['claim', '--task', 'A'], ['phase', '--phase', '1', '--result', 'PASS'], ['settle', '--phase', '1', '--state', STATE_FILE]]) {
      expect(cli(argv)).toMatchObject({ enabled: true, ok: false, noFeature: true });
    }
    expect(calls()).toEqual([]);
    expect(logLines('.trd-state/_beads-log.jsonl').length).toBe(4);
  });

  test.each([
    [['claim']], [['settle', '--phase', '1']], [['settle', '--state', 'x']], [['phase', '--phase', '1']],
    [['phase', '--phase', '1', '--result', 'MAYBE']], [['phase', '--phase', 'x', '--result', 'PASS']],
    [['settle', '--phase', '1,,2', '--state', 'x']],
  ])('usage error %j exits 2', (argv) => {
    makeProject();
    expect(spawnSync(process.execPath, [BEADS_JS, ...argv, '--root', root], { encoding: 'utf8' }).status).toBe(2);
  });

  test('no argv of any lifecycle verb carries a status other than open, in_progress or closed', () => {
    scaffolded();
    setStatus(ids['FX-B001'], 'closed');
    state({ 'FX-B001': { status: 'failed', phase: 1 }, 'FX-B002': { status: 'success', phase: 1 } });
    cli(['claim', '--task', 'FX-B003']);
    cli(['settle', '--phase', '1', '--state', STATE_FILE]);
    cli(['phase', '--phase', '1', '--result', 'PASS']);
    cli(['close-epic']);
    for (const a of calls()) {
      const i = a.indexOf('--status');
      if (i >= 0) expect(['open', 'in_progress', 'closed']).toContain(a[i + 1]);
    }
  });
});

describe('vendored copy', () => {
  const claudeCopy = path.join(__dirname, '..', '..', '..', '.claude', 'lib', 'beads.js');
  const fullLink = path.join(__dirname, '..', '..', 'full', 'lib', 'beads.js');

  test('.claude/lib/beads.js is identical to its source', () => {
    expect(fs.readFileSync(claudeCopy, 'utf8')).toBe(fs.readFileSync(path.join(__dirname, 'beads.js'), 'utf8'));
  });

  test('packages/full/lib/beads.js is a symlink to the source', () => {
    expect(fs.lstatSync(fullLink).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(fullLink)).toBe('../../core/lib/beads.js');
  });
});
