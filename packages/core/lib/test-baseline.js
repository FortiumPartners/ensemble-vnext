'use strict';

/**
 * test-baseline.js -- what the phase-gate battery already knows, so it is not found out again.
 *
 * ONE FILE per feature, `.trd-state/<feature>/test-battery.json` (a run record: it travels on the
 * records ref with the command's own writes, never in a commit of its own):
 *
 *   baseline  the tests that already fail on the base branch, captured ONCE per feature on the
 *             merge base (a temporary git worktree), per suite: { base, capturedAt, suites: {
 *             <suite>: { command, durationSeconds, failures: [<test id>, ...] } } }
 *   runs      the last run of each suite at this feature: { <suite>: { tree, scope, status, command,
 *             durationSeconds, failures, at, full? } }. `tree` identifies the exact working tree the
 *             suite ran on, so a suite that already ran on THIS tree is not run again. `scope` is
 *             `full` (the whole suite) or `related` (only the tests the changes reach); a record
 *             without it reads as not full. `full` is the last full run, kept when a related run
 *             is recorded after it.
 *
 * WHAT IT DECIDES (three things, each a pure function below, each with the CLI beside it):
 *   reuse       a suite recorded on the same tree id is not run again (the readout says so);
 *   compare     a failing test that is in the baseline is "already failing on the base" and is
 *               not red; a failing test that is not in it is new and is red;
 *   background  a suite expected to outlast the Bash limit (600 s) runs with run_in_background.
 *
 * TREE ID: the git tree object of the working tree (tracked and untracked files, ignored ones
 * and `.trd-state/` left out), built in a temporary index so the real index is not touched.
 * The same content has the same id whether or not it is committed. A tree id that cannot be
 * read (not a git repository, or a submodule with uncommitted changes) is `null` and `reuse`
 * then says no: an unknown tree is never reused.
 *
 * CLI (prints ONE JSON line, exits 0; a usage or read problem is {ok:false,error}):
 *   node test-baseline.js tree
 *   node test-baseline.js record-baseline --state-dir D --suite S --base SHA --command C [--duration N] [--failures-file F]
 *   node test-baseline.js record-baseline --state-dir D --suite S --append --failures-file F
 *                                         (adds failures to the suite's list, keeps the rest)
 *   node test-baseline.js record-run      --state-dir D --suite S --command C --status pass|fail [--scope full|related]
 *                                         [--duration N] [--failures-file F]          (scope defaults to related)
 *   node test-baseline.js last            --state-dir D --suite S
 *                                         (the last run, the last full run, and the files changed
 *                                         since each one's tree; null when that cannot be told)
 *   node test-baseline.js reuse           --state-dir D --suite S
 *   node test-baseline.js compare         --state-dir D --suite S --failures-file F
 *   node test-baseline.js background      --state-dir D --suite S --kind unit|integration|e2e
 * `--failures-file` holds one failing test id per line (or a JSON array of ids).
 *
 * Every git call is `spawnSync` with an argument array (no shell). Dependency-free: copied into
 * consuming projects' `.claude/lib/`.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const FILE = 'test-battery.json';
/** The Bash tool's hard limit is 600 s; a suite expected past this runs in the background. */
const BASH_LIMIT_SECONDS = 600;
/** Leave headroom: a suite last seen above this is treated as one that can outlast the limit. */
const BACKGROUND_AT_SECONDS = 420;
const LONG_KINDS = new Set(['integration', 'e2e']);

const emptyDoc = () => ({ version: 1, baseline: null, runs: {} });

function filePath(stateDir) {
  return path.join(stateDir, FILE);
}

/** @returns {object} the stored document, or an empty one when the file is missing or unreadable. */
function load(stateDir) {
  try {
    const d = JSON.parse(fs.readFileSync(filePath(stateDir), 'utf8'));
    if (d && typeof d === 'object' && !Array.isArray(d)) return { ...emptyDoc(), ...d, runs: d.runs && typeof d.runs === 'object' ? d.runs : {} };
  } catch (e) { /* missing or corrupt: start empty, never block a gate on a record */ }
  return emptyDoc();
}

function save(stateDir, doc) {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(filePath(stateDir), `${JSON.stringify(doc, null, 2)}\n`);
}

const ids = (list) => [...new Set((Array.isArray(list) ? list : []).map((x) => String(x).trim()).filter(Boolean))].sort();

const gitAt = (cwd, env) => (...args) => spawnSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** The identity of the working tree right now (a git tree object), or null when git cannot say. */
function treeId(cwd) {
  let tmpDir;
  try {
    const found = gitAt(cwd)('rev-parse', '--git-path', 'index');
    if (found.status !== 0) return null;
    const realIndex = path.resolve(cwd || process.cwd(), found.stdout.trim());
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-index-'));
    const index = path.join(tmpDir, 'index');
    if (fs.existsSync(realIndex)) {
      // Starting from the real index saves rehashing every file. Its time is kept, rounded down:
      // a newer one would make git trust a file edited within the same second.
      const { atime, mtimeMs } = fs.statSync(realIndex);
      fs.copyFileSync(realIndex, index);
      fs.utimesSync(index, atime, Math.floor(mtimeMs / 1000));
    }
    const git = gitAt(cwd, { ...process.env, GIT_INDEX_FILE: index });
    if (git('add', '-A', '--', ':/', ':(top,exclude,glob)**/.trd-state/**').status !== 0) return null;
    // Files under .trd-state that are already tracked came in with the copied index.
    if (git('rm', '-r', '-f', '-q', '--cached', '--ignore-unmatch', '--', ':(top,glob)**/.trd-state/**').status !== 0) return null;
    // The tree holds only a submodule's commit, not its uncommitted edits, so a dirty submodule
    // makes the tree unknown rather than equal to the clean one.
    const unstaged = git('diff-files', '--raw', '--ignore-submodules=none');
    if (unstaged.status !== 0 || /^:160000 /m.test(unstaged.stdout)) return null;
    const tree = git('write-tree');
    return tree.status === 0 ? tree.stdout.trim() : null;
  } catch (e) {
    return null;
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/** Files differing between two tree objects, or null when either is unknown or gone (empty means nothing changed). */
function changedBetween(from, to, cwd) {
  if (!from || !to) return null;
  const r = gitAt(cwd)('diff-tree', '-r', '-z', '--name-only', from, to);
  return r.status === 0 ? r.stdout.split('\0').filter(Boolean) : null;
}

function recordBaseline(stateDir, { suite, base, command, durationSeconds, failures, append }) {
  const doc = load(stateDir);
  if (!doc.baseline) doc.baseline = { base: String(base || ''), capturedAt: new Date().toISOString(), suites: {} };
  const known = append ? doc.baseline.suites[suite] : undefined;
  doc.baseline.suites[suite] = known
    ? { ...known, failures: ids([...known.failures, ...ids(failures)]) }
    : { command: String(command || ''), durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null, failures: ids(failures) };
  save(stateDir, doc);
  return doc.baseline.suites[suite];
}

function recordRun(stateDir, { suite, command, status, durationSeconds, failures, tree, scope }) {
  const doc = load(stateDir);
  const lastFull = doc.runs[suite] && doc.runs[suite].full;
  const run = {
    tree: tree === undefined ? treeId() : tree,
    scope: scope === 'full' ? 'full' : 'related',
    status: status === 'pass' ? 'pass' : 'fail',
    command: String(command || ''),
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    failures: ids(failures),
    at: new Date().toISOString(),
  };
  const full = run.scope === 'full' ? { ...run } : lastFull;
  doc.runs[suite] = full ? { ...run, full } : run;
  save(stateDir, doc);
  return run;
}

/**
 * The last run and the last full run of a suite, with the files changed since each one's tree
 * (committed, uncommitted and untracked).
 * @returns {{lastRun: object|null, lastFull: object|null, changedSinceRun: string[]|null, changedSinceFull: string[]|null}}
 */
function last(stateDir, suite, cwd) {
  const { full, ...run } = load(stateDir).runs[suite] || {};
  const lastRun = Object.keys(run).length ? run : null;
  const now = treeId(cwd);
  return {
    lastRun,
    lastFull: full || null,
    changedSinceRun: changedBetween(lastRun && lastRun.tree, now, cwd),
    changedSinceFull: changedBetween(full && full.tree, now, cwd),
  };
}

/**
 * Was this suite already run on this exact tree? Reused only when it ran, on the same known tree.
 * @returns {{reuse: boolean, reason: string, run?: object}}
 */
function reuse(stateDir, suite, currentTree) {
  const run = load(stateDir).runs[suite];
  const now = currentTree === undefined ? treeId() : currentTree;
  if (!run) return { reuse: false, reason: `${suite} has not run at this feature` };
  if (!now || !run.tree) return { reuse: false, reason: 'the tree could not be identified, so no result is reused' };
  if (run.tree !== now) return { reuse: false, reason: `${suite} last ran on ${run.tree}, the tree is now ${now}` };
  return { reuse: true, reason: `${suite} already ran on this tree (${run.status}), not run again`, run };
}

/**
 * Sort one run's failing tests against the base branch's. A failure in the baseline is "already
 * failing on the base" and does not make the gate red; any other failure is new and does.
 * With no baseline captured for the suite, every failure is new: nothing is excused unrecorded.
 * @returns {{red: boolean, newFailures: string[], baselineFailures: string[], baselineKnown: boolean}}
 */
function compare(stateDir, suite, failures) {
  const doc = load(stateDir);
  const entry = doc.baseline && doc.baseline.suites && doc.baseline.suites[suite];
  const known = new Set(entry ? entry.failures : []);
  const all = ids(failures);
  const baselineFailures = all.filter((f) => known.has(f));
  const newFailures = all.filter((f) => !known.has(f));
  return { red: newFailures.length > 0, newFailures, baselineFailures, baselineKnown: Boolean(entry) };
}

/**
 * Run this suite in the background? From the last full run's duration; without one, the last
 * run's, else the baseline's; with none recorded, integration and e2e always, unit never. A short
 * related run says nothing about the whole suite, so it is not counted.
 * @returns {{background: boolean, reason: string, timeoutSeconds: number|null}}
 */
function background(stateDir, suite, kind) {
  const doc = load(stateDir);
  const run = doc.runs[suite] || {};
  const runCounts = run.scope !== 'related' || run.durationSeconds >= BACKGROUND_AT_SECONDS;
  const seconds = (run.full && run.full.durationSeconds)
    || (runCounts && run.durationSeconds)
    || (doc.baseline && doc.baseline.suites[suite] && doc.baseline.suites[suite].durationSeconds)
    || null;
  if (seconds !== null) {
    const bg = seconds >= BACKGROUND_AT_SECONDS;
    return {
      background: bg,
      reason: `${suite} last took ${seconds} s (${bg ? 'at or above' : 'below'} ${BACKGROUND_AT_SECONDS} s)`,
      // A timeout above its runtime: half again the last time, never below the Bash limit.
      timeoutSeconds: bg ? Math.max(Math.ceil(seconds * 1.5), BASH_LIMIT_SECONDS + 60) : null,
    };
  }
  const long = LONG_KINDS.has(String(kind));
  return {
    background: long,
    reason: `${suite} has no recorded duration; ${long ? `${kind} suites run in the background` : 'it runs in the foreground'}`,
    timeoutSeconds: long ? 3600 : null,
  };
}

function flag(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
}

function readFailures(file) {
  if (file === undefined) return [];
  const raw = fs.readFileSync(file, 'utf8').trim();
  if (!raw) return [];
  if (raw.startsWith('[')) return JSON.parse(raw);
  return raw.split(/\r?\n/);
}

function main(argv) {
  const emit = (o) => { process.stdout.write(`${JSON.stringify(o)}\n`); return 0; };
  const usage = 'usage: test-baseline.js tree | record-baseline | record-run | last | reuse | compare | background (see the file header)';
  const cmd = argv[0];
  try {
    const stateDir = flag(argv, '--state-dir');
    const suite = flag(argv, '--suite');
    const dur = flag(argv, '--duration');
    const durationSeconds = dur === undefined ? undefined : Number(dur);
    const need = (v, n) => { if (v === undefined) throw new Error(`${n} is required`); return v; };
    if (cmd === 'tree') return emit({ ok: true, tree: treeId() });
    if (cmd === 'record-baseline') {
      return emit({ ok: true, ...recordBaseline(need(stateDir, '--state-dir'), { suite: need(suite, '--suite'), base: flag(argv, '--base'), command: flag(argv, '--command'), durationSeconds, failures: readFailures(flag(argv, '--failures-file')), append: argv.includes('--append') }) });
    }
    if (cmd === 'record-run') {
      const scope = flag(argv, '--scope');
      if (scope !== undefined && scope !== 'full' && scope !== 'related') throw new Error('--scope is full or related');
      return emit({ ok: true, ...recordRun(need(stateDir, '--state-dir'), { suite: need(suite, '--suite'), command: flag(argv, '--command'), status: flag(argv, '--status'), scope, durationSeconds, failures: readFailures(flag(argv, '--failures-file')) }) });
    }
    if (cmd === 'last') return emit({ ok: true, ...last(need(stateDir, '--state-dir'), need(suite, '--suite')) });
    if (cmd === 'reuse') return emit({ ok: true, ...reuse(need(stateDir, '--state-dir'), need(suite, '--suite')) });
    if (cmd === 'compare') return emit({ ok: true, ...compare(need(stateDir, '--state-dir'), need(suite, '--suite'), readFailures(need(flag(argv, '--failures-file'), '--failures-file'))) });
    if (cmd === 'background') return emit({ ok: true, ...background(need(stateDir, '--state-dir'), need(suite, '--suite'), flag(argv, '--kind')) });
    return emit({ ok: false, error: usage });
  } catch (e) {
    return emit({ ok: false, error: `test-baseline failed: ${e.message}` });
  }
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { treeId, load, recordBaseline, recordRun, last, reuse, compare, background, main, BASH_LIMIT_SECONDS, BACKGROUND_AT_SECONDS };
