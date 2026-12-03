#!/usr/bin/env node
/**
 * beads.js: the optional `br` (beads_rust) mirror of a TRD. The one reader of `ensemble.beads`,
 * the one spawner of `br`, the failure log, the bead-id map, and the CLI.
 *
 * With `ensemble.beads` anything but a literal `true` in `<root>/.claude/settings.json`, every
 * verb prints `{"enabled":false}` and spawns nothing. Every verb exits 0 (a mirror failure is
 * information, never a stop); a usage error exits 2.
 *
 *   node .claude/lib/beads.js enabled [--text] [--root R]
 *   node .claude/lib/beads.js scaffold --trd <trd> --state-dir <dir> [--root R]
 *   node .claude/lib/beads.js failures --since <ISO> [--root R]
 *
 * Files under `.trd-state/<feature>/`: `beads.json` (the id map, D11) and `beads-log.jsonl`
 * (one line per failed `br` call, D10). With no resolvable feature the log is the shared
 * `.trd-state/_beads-log.jsonl` and no map is written.
 *
 * Cheap to load: only `fs`, `path`, `child_process` and the ledger's feature-directory rule
 * (itself `fs` and `path`) at the top, because the SubagentStop hook requires this file. The
 * parser, the planner and the state reader are required inside the verbs that need them.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { featureDir, MAX_LINE_BYTES } = require('../hooks/lib/dispatch-ledger');

const BR_VERSION = '0.6.0';
const INSTALL_COMMAND = `cargo install beads_rust --version ${BR_VERSION} --locked`;
const BR_TIMEOUT_MS = 30000;
/** A log line is appended by many hook processes at once, so it stays under the ledger's bound. */
const MAX_LOG_LINE_BYTES = MAX_LINE_BYTES;
const TITLE_PREFIX_RE = /^\s*(\[trd:[^\]]+\])/;

// ---------------------------------------------------------------------------
// The switch (D3)
// ---------------------------------------------------------------------------

function readBeadsSetting(root) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8'));
    return data && data.ensemble ? data.ensemble.beads : undefined;
  } catch {
    return undefined;
  }
}

/** True only for a literal `true`. Never reads `sunstoneMetrics`. */
function beadsEnabled(root) {
  return readBeadsSetting(root) === true;
}

// ---------------------------------------------------------------------------
// Failure log (D10)
// ---------------------------------------------------------------------------

/** The feature's `beads-log.jsonl`, or the shared `_beads-log.jsonl` when no feature resolves. */
function logFile(root) {
  const dir = featureDir(root);
  return dir ? path.join(dir, 'beads-log.jsonl') : path.join(root, '.trd-state', '_beads-log.jsonl');
}

/** Append one `{ts, verb, task, argv0, args, exit, error}` line. Never throws. */
function logFailure(file, { verb, task, args, exit, error }) {
  try {
    const clip = (s, n) => (String(s).length > n ? `${String(s).slice(0, n)}…` : String(s));
    const build = (argLimit, errLimit) => JSON.stringify({
      ts: new Date().toISOString(),
      verb: verb || null,
      task: task || null,
      argv0: 'br',
      args: (args || []).map((a) => clip(a, argLimit)),
      exit: exit === undefined ? null : exit,
      error: clip(error || '', errLimit),
    });
    let line = build(80, 300);
    if (Buffer.byteLength(line) >= MAX_LOG_LINE_BYTES) line = build(20, 100);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, line + '\n');
  } catch { /* a log that cannot be written must not break the build */ }
}

// ---------------------------------------------------------------------------
// The `br` runner (D10)
// ---------------------------------------------------------------------------

/**
 * A runner whose calls log their own failures. `run(args, meta)` never throws and returns
 * `{ok, exit, stdout, stderr, error, json}`. `meta`: `{verb, task, timeoutMs, tolerate, log}`;
 * `tolerate` is a RegExp: a failure whose text matches it counts as done and is not logged
 * (an edge that already exists).
 */
function createRunner(root, file) {
  let failures = 0;
  function run(args, meta = {}) {
    const r = spawnSync('br', args, {
      cwd: root, encoding: 'utf8', env: process.env, timeout: meta.timeoutMs || BR_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024,
    });
    const exit = r.status === null || r.status === undefined ? null : r.status;
    const text = r.error ? (r.error.code || r.error.message) : String(r.stderr || r.stdout || '').trim();
    const result = {
      ok: !r.error && exit === 0, exit, stdout: r.stdout || '', stderr: r.stderr || '',
      error: r.error ? `${r.error.code || ''} ${r.error.message}`.trim() : (exit === 0 ? null : text), json: null,
    };
    if (result.ok) {
      try { result.json = JSON.parse(result.stdout); } catch { /* not every verb prints JSON */ }
      return result;
    }
    if (meta.tolerate && meta.tolerate.test(`${result.error} ${result.stdout}`)) {
      return { ...result, ok: true, alreadyDone: true };
    }
    if (meta.log !== false) {
      failures += 1;
      logFailure(file, { verb: meta.verb, task: meta.task, args, exit, error: result.error });
    }
    return result;
  }
  return { run, failures: () => failures };
}

/** `null` when `br` is the pinned version, else the one-line version error (D9). */
function versionError(root) {
  const r = spawnSync('br', ['--version'], { cwd: root, encoding: 'utf8', env: process.env, timeout: 10000 });
  const stem = 'beads mode is on but br';
  if (r.error || r.status !== 0) {
    const why = r.error && r.error.code !== 'ENOENT' ? `could not be run (${r.error.code || r.error.message})` : 'is not installed';
    return `${stem} ${why}; install it with: ${INSTALL_COMMAND}`;
  }
  const first = String(r.stdout).trim().split('\n')[0].trim();
  if (first === `br ${BR_VERSION}`) return null;
  return `${stem} is ${first.replace(/^br\s+/, '') || 'an unknown version'}, not ${BR_VERSION}; install it with: ${INSTALL_COMMAND}`;
}

// ---------------------------------------------------------------------------
// The id map (D11)
// ---------------------------------------------------------------------------

/** The parsed `beads.json` in a feature directory, or null (absent, malformed, other version). */
function readMap(dir) {
  try {
    const map = JSON.parse(fs.readFileSync(path.join(dir, 'beads.json'), 'utf8'));
    return map && map.version === 1 ? map : null;
  } catch {
    return null;
  }
}

/** Atomic write, the per-writer temp name `implement-state.save()` uses. */
function writeMap(dir, map) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'beads.json');
  const tmp = `${file}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(map, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------------------
// scaffold (D8, D16)
// ---------------------------------------------------------------------------

const toPosix = (p) => p.split(path.sep).join('/');
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

function sameDir(a, b) {
  if (path.resolve(a) === path.resolve(b)) return true;
  try { return fs.realpathSync(a) === fs.realpathSync(b); } catch { return false; }
}

/** Bead entries from `br list --json`: an array, or an object holding one. null if unrecognised. */
function listEntries(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    for (const key of ['issues', 'items', 'beads']) if (Array.isArray(json[key])) return json[key];
  }
  return null;
}

const beadId = (json) => (json && (json.id || (json.issue && json.issue.id))) || null;

/** The task-bead ids to close, blockers first (waves), tasks the graph left out last. */
function closeOrder(parsedTasks, ids) {
  const { buildGraph } = require('./task-graph');
  const ordered = [];
  for (const wave of buildGraph(parsedTasks, {}).waves) ordered.push(...wave);
  for (const t of parsedTasks) if (!ordered.includes(t.id)) ordered.push(t.id);
  return ordered.filter((id) => ids.has(id));
}

const timeOf = (t) => {
  const ms = Date.parse((t && (t.completed_at || t.dispatched_at)) || '');
  return Number.isNaN(ms) ? -Infinity : ms;
};

/**
 * D16: close what `implement.json` says is done. Task beads first, blockers first; then each
 * phase whose tasks are all `success` and that a checkpoint covers (the earliest checkpoint
 * stamped after the phase's last task finished; a record's own `phase` is not used because one
 * checkpoint stands for a whole phase group) gets that checkpoint's gate comment and a close.
 * These closes are late by construction and are returned, not logged: the log is for failures.
 */
function catchUp({ run, parsed, plan, state, beadsByPrefix }) {
  const late = [];
  const tasks = (state && state.tasks) || {};
  const done = (id) => tasks[id] && tasks[id].status === 'success';
  const close = (entry, verb, task) => {
    const r = run(['close', entry.id, '--json'], { verb, task });
    if (r.ok) { entry.status = 'closed'; late.push(entry.id); }
    return r.ok;
  };

  const byTask = new Map();
  for (const t of plan.tasks) {
    const bead = beadsByPrefix.get(t.titlePrefix);
    if (bead && done(t.id) && bead.status !== 'closed') byTask.set(t.id, bead);
  }
  for (const id of closeOrder(parsed.tasks || [], new Set(byTask.keys()))) close(byTask.get(id), 'close', id);

  const checkpoints = Array.isArray(state.checkpoints) ? state.checkpoints : [];
  for (const story of [...plan.stories].sort((a, b) => a.phaseN - b.phaseN)) {
    const bead = beadsByPrefix.get(story.titlePrefix);
    const phaseTasks = (parsed.tasks || []).filter((t) => t.phase === story.phaseN);
    if (!bead || bead.status === 'closed' || phaseTasks.length === 0) continue;
    if (!phaseTasks.every((t) => done(t.id))) continue;
    if (!plan.tasks.filter((t) => t.phaseN === story.phaseN).every((t) => (beadsByPrefix.get(t.titlePrefix) || {}).status === 'closed')) continue;
    const finished = Math.max(...phaseTasks.map((t) => timeOf(tasks[t.id])));
    const cp = checkpoints
      .filter((c) => Date.parse(c.timestamp) > finished)
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))[0];
    if (!cp) continue;
    const { gateLine } = require('./sunstone-reqs');
    const line = gateLine({ passed: true, coverage: cp.coverage, strategy: state.strategy, missing: '' });
    // A phase whose comment was lost stays open, so the next scaffold writes it.
    if (!run(['comments', 'add', bead.id, line, '--json'], { verb: 'comment', task: `phase:${story.phaseN}` }).ok) continue;
    close(bead, 'close', `phase:${story.phaseN}`);
  }
  return late;
}

function scaffold({ root, trd, stateDir }) {
  const startedAt = new Date().toISOString();
  const dir = featureDir(root);
  if (!dir || !sameDir(dir, path.resolve(root, stateDir))) {
    logFailure(logFile(root), {
      verb: 'scaffold', task: null, args: [], exit: null,
      error: 'beads mirror skipped: .trd-state/current.json names no feature (or not the feature given as --state-dir)',
    });
    return { enabled: true, ok: false, noFeature: true, startedAt };
  }
  const file = path.join(dir, 'beads-log.jsonl');

  const absTrd = path.resolve(root, trd);
  let markdown;
  try { markdown = fs.readFileSync(absTrd, 'utf8'); } catch (e) {
    return { enabled: true, ok: false, error: `cannot read the TRD ${trd}: ${e.code || e.message}`, startedAt };
  }

  const vErr = versionError(root);
  if (vErr) return { enabled: true, versionError: vErr, startedAt };

  const { parseTrd } = require('./trd-parser');
  const { buildPlan, operations } = require('./beads-plan');
  const { sourcePrdRef } = require('./sunstone-reqs');
  const trdPath = toPosix(path.relative(root, absTrd));
  let prdPath = null;
  const ref = sourcePrdRef(markdown);
  if (ref) {
    const hit = [path.resolve(root, ref), path.resolve(path.dirname(absTrd), ref)].find(isFile);
    if (hit) prdPath = toPosix(path.relative(root, hit));
  }
  const parsed = parseTrd(markdown, { path: trdPath });
  const { slug, plan } = buildPlan({ parsed, markdown, trdPath, prdPath });

  const runner = createRunner(root, file);
  const { run } = runner;
  const result = (extra) => ({
    enabled: true, ok: true, slug, initialised, startedAt,
    created, lateCloses: [], warnings: plan.warnings, ...extra, failures: runner.failures(),
  });
  const created = { epic: 0, phases: 0, tasks: 0 };
  let initialised = false;

  if (!fs.existsSync(path.join(root, '.beads'))) {
    if (!run(['init'], { verb: 'init' }).ok) return result({ ok: false });
    initialised = true;
  }

  const listed = run(['list', '--all', '--limit', '0', '--json'], { verb: 'list' });
  const entries = listed.ok ? listEntries(listed.json) : null;
  if (!entries) {
    if (listed.ok) logFailure(file, { verb: 'list', args: ['list'], exit: 0, error: 'unrecognised list output' });
    return result({ ok: false });
  }
  const beadsByPrefix = new Map();
  for (const b of entries) {
    const m = TITLE_PREFIX_RE.exec(String(b.title || ''));
    if (m && b.id) beadsByPrefix.set(m[1], { id: b.id, status: b.status, labels: Array.isArray(b.labels) ? b.labels : [] });
  }

  const ops = operations(plan, beadsByPrefix);
  const taskOf = new Map(plan.tasks.map((t) => [t.titlePrefix, t.id]));
  for (const e of ops.creates) {
    const r = run(['create', '--title', e.title, '--type', e.type, '-d', e.description, '--json'],
      { verb: 'create', task: taskOf.get(e.titlePrefix) || e.titlePrefix });
    const id = r.ok ? beadId(r.json) : null;
    if (r.ok && !id) logFailure(file, { verb: 'create', task: taskOf.get(e.titlePrefix), args: ['create'], exit: 0, error: 'create printed no id' });
    if (!id) continue;
    beadsByPrefix.set(e.titlePrefix, { id, status: 'open', labels: [] });
    if (e.type === 'epic') created.epic += 1;
    else if (e.type === 'feature') created.phases += 1;
    else created.tasks += 1;
  }

  for (const e of ops.edges) {
    const blocked = beadsByPrefix.get(e.blockedPrefix);
    const blocker = beadsByPrefix.get(e.blockerPrefix);
    if (!blocked || !blocker) continue; // its create failed and is already logged
    run(['dep', 'add', blocked.id, blocker.id, '--type', 'blocks', '--json'],
      { verb: 'dep', task: taskOf.get(e.blockedPrefix) || e.blockedPrefix, tolerate: /already\s+exists?/i });
  }

  for (const prefix of ops.labelPrefixes) {
    const bead = beadsByPrefix.get(prefix);
    if (bead && run(['label', 'add', bead.id, '-l', slug, '--json'], { verb: 'label', task: taskOf.get(prefix) || prefix }).ok) bead.labels.push(slug);
  }

  let state = null;
  try { state = require('./implement-state').load(path.join(dir, 'implement.json'), { local: true }); } catch { /* no state, no catch-up */ }
  const lateCloses = state ? catchUp({ run, parsed, plan, state, beadsByPrefix }) : [];

  run(['sync', '--flush-only', '--json'], { verb: 'sync' });

  const idOf = (prefix) => (beadsByPrefix.get(prefix) || {}).id;
  const map = { version: 1, slug, epic: idOf(plan.epic.titlePrefix) || null, phases: {}, tasks: {} };
  for (const s of plan.stories) if (idOf(s.titlePrefix)) map.phases[s.phaseN] = idOf(s.titlePrefix);
  for (const t of plan.tasks) if (idOf(t.titlePrefix)) map.tasks[t.id] = idOf(t.titlePrefix);
  try { writeMap(dir, map); } catch (e) {
    logFailure(file, { verb: 'write-map', args: [], error: e.message });
  }
  return result({ lateCloses });
}

// ---------------------------------------------------------------------------
// failures
// ---------------------------------------------------------------------------

function failures({ root, since }) {
  const file = logFile(root);
  const floor = Date.parse(since);
  let lines = [];
  try {
    lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter((l) => l && Date.parse(l.ts) >= floor);
  } catch { /* no log, no failures */ }
  return { enabled: true, count: lines.length, lines, log: path.relative(root, file) };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = [
  'usage: beads.js enabled [--text] [--root R]',
  '       beads.js scaffold --trd <trd> --state-dir <dir> [--root R]',
  '       beads.js failures --since <ISO> [--root R]',
].join('\n');

function parseFlags(argv, valueFlags) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const name = a.slice(2);
    if (valueFlags.includes(name)) {
      if (i + 1 >= argv.length) throw new Error(`--${name} needs a value`);
      flags[name] = argv[++i];
    } else flags[name] = true;
  }
  return flags;
}

function main(argv, out = (s) => process.stdout.write(`${s}\n`)) {
  const [verb, ...rest] = argv;
  const spec = { enabled: ['root'], scaffold: ['root', 'trd', 'state-dir'], failures: ['root', 'since'] }[verb];
  const need = { scaffold: ['trd', 'state-dir'], failures: ['since'] }[verb] || [];
  let flags;
  try {
    if (!spec) throw new Error(verb ? `unknown verb ${verb}` : 'no verb');
    flags = parseFlags(rest, spec);
    for (const n of need) if (typeof flags[n] !== 'string') throw new Error(`--${n} is required`);
  } catch (e) {
    process.stderr.write(`beads.js: ${e.message}\n${USAGE}\n`);
    return 2;
  }
  const root = path.resolve(flags.root || process.cwd());
  if (!beadsEnabled(root)) {
    out(JSON.stringify({ enabled: false }));
    if (verb === 'enabled' && flags.text) {
      const v = readBeadsSetting(root);
      out(`beads: off (${v === undefined ? 'ensemble.beads is not set to true in .claude/settings.json' : `value is ${JSON.stringify(v)}, not true`})`);
    }
    return 0;
  }
  if (verb === 'enabled') {
    out(JSON.stringify({ enabled: true }));
    if (flags.text) out('beads: on (ensemble.beads is true)');
  } else if (verb === 'scaffold') {
    out(JSON.stringify(scaffold({ root, trd: flags.trd, stateDir: flags['state-dir'] })));
  } else {
    out(JSON.stringify(failures({ root, since: flags.since })));
  }
  return 0;
}

module.exports = {
  BR_VERSION, INSTALL_COMMAND, MAX_LOG_LINE_BYTES,
  beadsEnabled, logFile, logFailure, createRunner, versionError, readMap, writeMap, scaffold, failures, main,
};

if (require.main === module) process.exitCode = main(process.argv.slice(2));
