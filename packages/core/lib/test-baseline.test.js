'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const tb = require('./test-baseline');

const SCRIPT = path.join(__dirname, 'test-baseline.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tb-'));

describe('compare: baseline failures are not red, new failures are', () => {
  test('a failure already on the base is reported as baseline and the gate is not red', () => {
    const d = tmp();
    tb.recordBaseline(d, { suite: 'unit', base: 'abc', command: 'npm test', failures: ['a > fails', 'b > fails'] });
    const r = tb.compare(d, 'unit', ['a > fails']);
    expect(r).toEqual({ red: false, newFailures: [], baselineFailures: ['a > fails'], baselineKnown: true });
  });
  test('a failure not in the baseline is new and red, even beside baseline ones', () => {
    const d = tmp();
    tb.recordBaseline(d, { suite: 'unit', base: 'abc', command: 'npm test', failures: ['a > fails'] });
    const r = tb.compare(d, 'unit', ['a > fails', 'c > new']);
    expect(r.red).toBe(true);
    expect(r.newFailures).toEqual(['c > new']);
    expect(r.baselineFailures).toEqual(['a > fails']);
  });
  test('no baseline captured: every failure is new, nothing is excused', () => {
    const r = tb.compare(tmp(), 'unit', ['a']);
    expect(r).toMatchObject({ red: true, newFailures: ['a'], baselineKnown: false });
  });
  test('a baseline for another suite does not excuse this one', () => {
    const d = tmp();
    tb.recordBaseline(d, { suite: 'e2e', base: 'abc', command: 'x', failures: ['a'] });
    expect(tb.compare(d, 'unit', ['a']).red).toBe(true);
  });
  test('no failures is green', () => {
    expect(tb.compare(tmp(), 'unit', []).red).toBe(false);
  });
});

describe('reuse: a suite that already ran on this tree is not run again', () => {
  test('same tree is reused', () => {
    const d = tmp();
    tb.recordRun(d, { suite: 'unit', command: 'npm test', status: 'pass', durationSeconds: 90, tree: 'sha1+aa' });
    const r = tb.reuse(d, 'unit', 'sha1+aa');
    expect(r.reuse).toBe(true);
    expect(r.reason).toMatch(/not run again/);
  });
  test('an edit changes the tree and the suite runs again', () => {
    const d = tmp();
    tb.recordRun(d, { suite: 'unit', command: 'x', status: 'pass', tree: 'sha1+aa' });
    expect(tb.reuse(d, 'unit', 'sha1+bb').reuse).toBe(false);
  });
  test('never ran, or an unknown tree, is never reused', () => {
    const d = tmp();
    expect(tb.reuse(d, 'unit', 'sha1+aa').reuse).toBe(false);
    tb.recordRun(d, { suite: 'unit', command: 'x', status: 'pass', tree: null });
    expect(tb.reuse(d, 'unit', null).reuse).toBe(false);
  });
});

describe('background: suites that can outlast the 600 s Bash limit', () => {
  test('from the last recorded duration', () => {
    const d = tmp();
    tb.recordRun(d, { suite: 'unit', command: 'x', status: 'pass', durationSeconds: 100, tree: 't', scope: 'full' });
    tb.recordRun(d, { suite: 'e2e', command: 'x', status: 'pass', durationSeconds: 1900, tree: 't', scope: 'full' });
    expect(tb.background(d, 'unit', 'unit').background).toBe(false);
    const e = tb.background(d, 'e2e', 'e2e');
    expect(e.background).toBe(true);
    expect(e.timeoutSeconds).toBeGreaterThan(1900);
  });
  test('the timeout is above the Bash limit even for a suite just over the threshold', () => {
    const d = tmp();
    tb.recordRun(d, { suite: 'it', command: 'x', status: 'pass', durationSeconds: 430, tree: 't', scope: 'full' });
    expect(tb.background(d, 'it', 'integration').timeoutSeconds).toBeGreaterThan(600);
  });
  test('with no recorded duration, integration and e2e run in the background and unit does not', () => {
    const d = tmp();
    expect(tb.background(d, 'integration', 'integration').background).toBe(true);
    expect(tb.background(d, 'e2e', 'e2e').background).toBe(true);
    expect(tb.background(d, 'unit', 'unit').background).toBe(false);
  });
  test("the baseline's duration counts when the suite has not run yet", () => {
    const d = tmp();
    tb.recordBaseline(d, { suite: 'unit', base: 'b', command: 'x', durationSeconds: 800, failures: [] });
    expect(tb.background(d, 'unit', 'unit').background).toBe(true);
  });
});

/** A repository with one commit of a.txt, and a git runner for it. */
function repo() {
  const d = tmp();
  const git = (...a) => spawnSync('git', a, { cwd: d, encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
  fs.writeFileSync(path.join(d, 'a.txt'), '1');
  git('add', '.'); git('commit', '-qm', 'one');
  return { d, git, put: (f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); } };
}

const run = (d, extra) => tb.recordRun(d, { suite: 'it', command: 'x', status: 'pass', tree: 't', ...extra });

describe('scope: the last full run is kept apart from related runs', () => {
  test('a related run does not overwrite the last full run', () => {
    const d = tmp();
    run(d, { scope: 'full', tree: 'f', durationSeconds: 900 });
    run(d, { tree: 'r', durationSeconds: 5 });
    const r = tb.load(d).runs.it;
    expect(r).toMatchObject({ tree: 'r', scope: 'related' });
    expect(r.full).toMatchObject({ tree: 'f', scope: 'full', durationSeconds: 900 });
  });
  test('a record with no scope reads as not full', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'test-battery.json'), JSON.stringify({ runs: { it: { tree: 't', status: 'pass' } } }));
    expect(tb.last(d, 'it', d).lastFull).toBeNull();
  });
  test('background sizes from the last full run, not a later short related run', () => {
    const d = tmp();
    run(d, { scope: 'full', durationSeconds: 900 });
    run(d, { durationSeconds: 5 });
    expect(tb.background(d, 'it', 'unit')).toMatchObject({ background: true, timeoutSeconds: 1350 });
  });
  test('a long related run after a full one does not shorten the timeout', () => {
    const d = tmp();
    run(d, { scope: 'full', durationSeconds: 900 });
    run(d, { durationSeconds: 500 });
    expect(tb.background(d, 'it', 'unit').timeoutSeconds).toBe(1350);
  });
  test('with no full run, a short related run does not move a long suite to the foreground', () => {
    const d = tmp();
    run(d, { durationSeconds: 5 });
    expect(tb.background(d, 'it', 'integration').background).toBe(true);
    tb.recordBaseline(d, { suite: 'it', base: 'b', command: 'x', durationSeconds: 800, failures: [] });
    expect(tb.background(d, 'it', 'integration').timeoutSeconds).toBe(1200);
  });
  test('with no full run, a related run that was itself long still counts', () => {
    const d = tmp();
    run(d, { durationSeconds: 500 });
    expect(tb.background(d, 'it', 'unit')).toMatchObject({ background: true, timeoutSeconds: 750 });
  });
  test('a record from before scopes existed still sizes the run', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'test-battery.json'), JSON.stringify({ runs: { it: { durationSeconds: 100 } } }));
    expect(tb.background(d, 'it', 'integration').background).toBe(false);
  });
});

describe('record-baseline append', () => {
  test('adds failures and keeps the list, command and duration', () => {
    const d = tmp();
    tb.recordBaseline(d, { suite: 'unit', base: 'b', command: 'npm test', durationSeconds: 9, failures: ['a'] });
    const e = tb.recordBaseline(d, { suite: 'unit', failures: ['c', 'a'], append: true });
    expect(e).toEqual({ command: 'npm test', durationSeconds: 9, failures: ['a', 'c'] });
  });
  test('creates the suite entry when there is none', () => {
    const d = tmp();
    expect(tb.recordBaseline(d, { suite: 'unit', failures: ['a'], append: true }).failures).toEqual(['a']);
  });
});

describe('tree identity and changes since a recorded tree', () => {
  test('committing identical content keeps the identity', () => {
    const { d, git, put } = repo();
    put('a.txt', '2');
    put('new.txt', 'n');
    const before = tb.treeId(d);
    git('add', '.'); git('commit', '-qm', 'two');
    expect(tb.treeId(d)).toBe(before);
  });
  test('an edit to an untracked file changes it', () => {
    const { d, put } = repo();
    put('new.txt', '1');
    const before = tb.treeId(d);
    put('new.txt', '2');
    expect(tb.treeId(d)).not.toBe(before);
  });
  test('a same-size edit in the same second as the last index write still changes it', () => {
    const { d, git, put } = repo();
    // Leave git only the size and the whole-second modification time to go on.
    git('config', 'core.trustctime', 'false');
    git('config', 'core.checkStat', 'minimal');
    const at = 1700000000;
    const stamp = (f) => fs.utimesSync(path.join(d, f), at, at);
    put('a.txt', '1'); stamp('a.txt');
    git('add', 'a.txt');
    git('update-index', '--refresh');
    stamp('.git/index');
    const before = tb.treeId(d);
    put('a.txt', '2'); stamp('a.txt');
    expect(tb.treeId(d)).not.toBe(before);
  });
  test('a submodule with uncommitted edits makes the tree unknown, not the same', () => {
    const lib = repo();
    const app = repo();
    app.git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib.d, 'lib');
    app.git('commit', '-qm', 'submodule');
    expect(tb.treeId(app.d)).toMatch(/^[0-9a-f]{40,}$/);
    app.put('lib/a.txt', 'edited');
    expect(tb.treeId(app.d)).toBeNull();
  });
  test('.trd-state is left out when ignored and never tracked', () => {
    const { d, git, put } = repo();
    put('.gitignore', '.trd-state/\n');
    git('add', '.'); git('commit', '-qm', 'ignore');
    const before = tb.treeId(d);
    expect(before).toMatch(/^[0-9a-f]{40,}$/);
    put('.trd-state/f/x.json', '1');
    expect(tb.treeId(d)).toBe(before);
  });
  test('.trd-state is left out, tracked or not, ignored or not', () => {
    const { d, git, put } = repo();
    const before = tb.treeId(d);
    put('.trd-state/f/x.json', '1');
    expect(tb.treeId(d)).toBe(before);
    git('add', '.'); git('commit', '-qm', 'state');
    put('.trd-state/f/x.json', '2');
    expect(tb.treeId(d)).toBe(before);
    put('.gitignore', '.trd-state/\n');
    const ignored = tb.treeId(d);
    expect(ignored).toMatch(/^[0-9a-f]{40,}$/);
    put('.trd-state/f/x.json', '3');
    expect(tb.treeId(d)).toBe(ignored);
  });
  test('the real index and the stash stack are not touched', () => {
    const { d, git, put } = repo();
    put('a.txt', '2');
    put('new.txt', 'n');
    const status = git('status', '--porcelain').stdout;
    tb.treeId(d);
    expect(git('status', '--porcelain').stdout).toBe(status);
    expect(git('stash', 'list').stdout).toBe('');
  });
  test('last lists committed, uncommitted and untracked changes since each tree', () => {
    const { d, git, put } = repo();
    const state = tmp();
    run(state, { scope: 'full', tree: tb.treeId(d) });
    put('a.txt', '2');
    put('mid.txt', 'm');
    git('add', '.'); git('commit', '-qm', 'two');
    run(state, { tree: tb.treeId(d) });
    put('a.txt', '3');
    put('sub/new file.txt', 'n');
    const r = tb.last(state, 'it', d);
    expect(r.changedSinceRun).toEqual(['a.txt', 'sub/new file.txt']);
    expect(r.changedSinceFull).toEqual(['a.txt', 'mid.txt', 'sub/new file.txt']);
    expect(r.lastRun.scope).toBe('related');
    expect(r.lastRun.full).toBeUndefined();
    expect(r.lastFull.scope).toBe('full');
  });
  test('nothing changed is an empty list; unknown is null', () => {
    const { d } = repo();
    const state = tmp();
    run(state, { scope: 'full', tree: tb.treeId(d) });
    expect(tb.last(state, 'it', d).changedSinceFull).toEqual([]);
    run(state, { scope: 'full', tree: '0'.repeat(40) });
    expect(tb.last(state, 'it', d)).toMatchObject({ changedSinceRun: null, changedSinceFull: null });
    run(state, { tree: null });
    expect(tb.last(state, 'it', d).changedSinceRun).toBeNull();
    expect(tb.last(state, 'never', d)).toMatchObject({ lastRun: null, lastFull: null, changedSinceRun: null, changedSinceFull: null });
  });
  test('--scope, --append and last through the CLI', () => {
    const { d, put } = repo();
    const state = tmp();
    const cli = (...a) => JSON.parse(spawnSync('node', [SCRIPT, ...a], { encoding: 'utf8', cwd: d }).stdout.trim());
    const rec = (...a) => cli('record-run', '--state-dir', state, '--suite', 'it', '--command', 'x', '--status', 'pass', ...a);
    expect(rec('--scope', 'full').scope).toBe('full');
    expect(rec().scope).toBe('related');
    expect(rec('--scope', 'ful').ok).toBe(false);
    put('b.txt', 'b');
    expect(cli('last', '--state-dir', state, '--suite', 'it')).toMatchObject({ ok: true, changedSinceFull: ['b.txt'], lastFull: { scope: 'full' } });
    const f = path.join(state, 'f.txt');
    fs.writeFileSync(f, 'a\n');
    cli('record-baseline', '--state-dir', state, '--suite', 'it', '--base', 'b', '--command', 'x', '--failures-file', f);
    fs.writeFileSync(f, 'z\n');
    expect(cli('record-baseline', '--state-dir', state, '--suite', 'it', '--append', '--failures-file', f).failures).toEqual(['a', 'z']);
  });
});

describe('treeId and the CLI', () => {
  test('treeId changes with an edit and not otherwise', () => {
    const d = tmp();
    const git = (...a) => spawnSync('git', a, { cwd: d, encoding: 'utf8' });
    git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
    fs.writeFileSync(path.join(d, 'a.txt'), '1');
    git('add', '.'); git('commit', '-qm', 'one');
    const t1 = tb.treeId(d);
    expect(tb.treeId(d)).toBe(t1);
    fs.writeFileSync(path.join(d, 'a.txt'), '2');
    expect(tb.treeId(d)).not.toBe(t1);
    expect(tb.treeId(os.tmpdir())).toBeNull();
  });

  test('record-run then reuse and compare through the CLI, one JSON line each', () => {
    const d = tmp();
    // A repo of its own: other suites write untracked files in this checkout, which changes its tree id.
    const cwd = repo().d;
    const cli = (...a) => JSON.parse(spawnSync('node', [SCRIPT, ...a], { encoding: 'utf8', cwd }).stdout.trim());
    const f = path.join(d, 'f.txt');
    fs.writeFileSync(f, 'x > one\nx > two\n');
    expect(cli('record-baseline', '--state-dir', d, '--suite', 'unit', '--base', 'abc', '--command', 'npm test', '--failures-file', f).failures).toEqual(['x > one', 'x > two']);
    fs.writeFileSync(f, 'x > one\n');
    expect(cli('compare', '--state-dir', d, '--suite', 'unit', '--failures-file', f)).toMatchObject({ ok: true, red: false, baselineFailures: ['x > one'] });
    expect(cli('record-run', '--state-dir', d, '--suite', 'unit', '--command', 'npm test', '--status', 'pass', '--duration', '12').status).toBe('pass');
    expect(cli('reuse', '--state-dir', d, '--suite', 'unit')).toMatchObject({ ok: true, reuse: true });
  });

  test('bad usage is ok:false and exits 0', () => {
    const r = spawnSync('node', [SCRIPT, 'bogus'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).ok).toBe(false);
    expect(JSON.parse(spawnSync('node', [SCRIPT, 'reuse'], { encoding: 'utf8' }).stdout).ok).toBe(false);
  });

  test('a corrupt record file reads as empty, never throws', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'test-battery.json'), '{nope');
    expect(tb.compare(d, 'unit', ['a']).red).toBe(true);
  });
});
