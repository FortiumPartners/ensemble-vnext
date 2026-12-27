#!/usr/bin/env node
'use strict';

/**
 * implement-start.js -- the first action of `/implement-trd` Step 1.
 *
 * Writes `.trd-state/<feature>/implement.json` (every parsed task `pending`) and prints the
 * run's step list, so a run that skips the pipeline still leaves a file on disk and a list in
 * its own transcript. Before this existed nothing wrote that file until Step 3.6 / 4.1, and a
 * headless run that never reached them left no trace at all.
 *
 *   node .claude/lib/implement-start.js --trd docs/TRD/<feature>.md [--reset]
 *
 * Prints ONE JSON object: { feature, stateFile, created, rebuilt, closed, outcome, reason,
 * error, steps }. Always exits 0 -- a bad TRD is reported in `error` and Step 3 decides what it
 * means. With no `--trd` it prints the steps and writes nothing.
 *
 * Order matters: `record-ref.js ensure` runs BEFORE anything is created, because a state folder
 * that already holds a file counts as "has records" and a fresh worktree would never restore the
 * feature's records from the ref.
 *
 * Writes nothing when: `ensure` returned mismatch / failed / refused (records may exist
 * elsewhere), `closed.json` exists, or `implement.json` shows work (a task not `pending`, a
 * checkpoint, or a non-TRD `kind`). A file with every task `pending` and no checkpoint is a start
 * file: it is rebuilt from the current TRD and branch, keeping `functional_verification`.
 * Called again after Step 1.3's branch switch so the branch is right, and with `--reset` after
 * `--reset-state`: deleting the file can leave a folder with no records, so `ensure` would bring
 * the old `implement.json` back from the ref. `--reset` replaces it (never a `/task` run's file).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { save } = require('./implement-state');
const { parseTrd } = require('./trd-parser');
const recordRef = require('./record-ref');

const STATE_VERSION = '4.0.0';

/** The run's steps, in order. Printed so the transcript carries the plan the run must follow. */
const STEPS = [
  'Step 1: preflight (constitution floors, TRD selection, closed-feature guard, branch, strategy, lock)',
  'Step 2: resume / reset / reconcile handling',
  'Step 3: parse the TRD, build the task graph, mirror to beads when on, start the verification derive',
  'Step 4: phase loop, one Workflow(implement-phase) call per phase group; never a per-task agent',
  'Step 5: phase checkpoint and commit',
  'Step 7: §7.1a full-suite run, end-of-run Skill(code-review), then Skill(audit-build --chained --defer-close)',
  'Step 8: Workflow(verify-functional), unless --no-verify or a listed exit records not-run',
  'Step 9: readout, close when audit and verification allow',
];

function gitBranch(cwd) {
  const r = spawnSync('git', ['branch', '--show-current'], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() || null : null;
}

function readJson(file) {
  try {
    return { value: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    return e && e.code === 'ENOENT' ? { missing: true } : { error: e && e.message };
  }
}

/** True when the state shows the run has started work, so it must not be touched. */
function showsWork(state) {
  if (typeof state !== 'object' || Array.isArray(state)) return true; // not a state we know
  if (state.kind) return true; // a /task run's file, not a TRD run's
  if (Array.isArray(state.checkpoints) && state.checkpoints.length > 0) return true;
  if (state.tasks && typeof state.tasks !== 'object') return true;
  const tasks = Object.values(state.tasks || {});
  return tasks.some((t) => !t || t.status !== 'pending');
}

/**
 * @param {{trd?: string, cwd?: string, reset?: boolean}} opts
 * @returns {Object} the object the CLI prints
 */
function start({ trd, cwd = process.cwd(), reset = false } = {}) {
  const out = { steps: STEPS };
  if (!trd) return out;
  let root = path.resolve(cwd);
  let trdPath = path.resolve(root, trd);
  const inside = () => trdPath.startsWith(root + path.sep);
  if (!inside()) {
    // The same folder reached through a symlink (macOS `/tmp` is `/private/tmp`).
    try {
      [root, trdPath] = [fs.realpathSync(root), fs.realpathSync(trdPath)];
    } catch { /* absent: refused below */ }
  }
  if (!inside()) {
    return { ...out, error: 'TRD path is outside the project root: ' + trd };
  }
  const feature = path.basename(trdPath).replace(/\.[^.]*$/, '');
  if (!recordRef.isSafeSlug(feature)) return { ...out, error: 'not a usable feature name: ' + feature };
  const stateDirRel = path.posix.join('.trd-state', feature);
  const stateDir = path.join(root, '.trd-state', feature);
  const stateFile = path.join(stateDir, 'implement.json');
  out.feature = feature;
  out.stateFile = path.posix.join(stateDirRel, 'implement.json');
  out.created = false;

  const branch = gitBranch(root);
  const ref = recordRef.ensure({ stateDir: stateDirRel, cwd: root, branch: branch || undefined });
  out.outcome = ref.outcome;
  if (ref.reason) out.reason = ref.reason;
  if (['mismatch', 'failed', 'refused'].includes(ref.outcome)) return out;

  if (fs.existsSync(path.join(stateDir, 'closed.json'))) return { ...out, closed: true };

  let markdown;
  try {
    markdown = fs.readFileSync(trdPath, 'utf8');
  } catch (e) {
    return { ...out, error: 'cannot read the TRD: ' + (e && e.message) };
  }
  let parsed;
  try {
    parsed = parseTrd(markdown, { path: trd });
  } catch (e) {
    return { ...out, error: 'cannot parse the TRD: ' + (e && e.message) };
  }
  if (!parsed.tasks || parsed.tasks.length === 0) return { ...out, error: 'the TRD has no parsable tasks' };

  const existing = readJson(stateFile);
  if (existing.error) return { ...out, error: 'implement.json is unreadable, left as it is: ' + existing.error };
  const prior = existing.value || null;
  if (prior && showsWork(prior) && !(reset && !prior.kind)) return out;
  const kept = prior && !reset ? prior : {};

  const tasks = {};
  for (const t of parsed.tasks) {
    tasks[t.id] = {
      status: 'pending',
      cycle_position: 'implement',
      current_problem: null,
      retry_count: 0,
      files_changed: [],
      commit: null,
      started_at: null,
      completed_at: null,
      ...(kept.tasks && kept.tasks[t.id]), // a reopened task keeps its retry count and problem
      description: t.description,
      phase: t.phase,
    };
  }
  const state = {
    ...kept, // `audit`, `functional_verification` and any other recorded field
    version: STATE_VERSION,
    // Root-relative whatever form the argument took; readers compare it with docs/TRD paths.
    trd_file: path.relative(root, trdPath).split(path.sep).join('/'),
    trd_hash: crypto.createHash('sha256').update(markdown).digest('hex'),
    branch,
    strategy: null,
    phase_cursor: 1,
    tasks,
    checkpoints: [],
  };
  try {
    if (reset) fs.rmSync(stateFile, { force: true }); // else save() merges the old runs back
    save(stateFile, state);
  } catch (e) {
    return { ...out, error: 'cannot write implement.json: ' + (e && e.message) };
  }
  return { ...out, created: true, ...(prior ? { rebuilt: Boolean(prior.tasks) } : {}) };
}

module.exports = { start, STEPS };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--trd');
  let result;
  try {
    result = start({ trd: i >= 0 ? argv[i + 1] : undefined, reset: argv.includes('--reset') });
  } catch (e) {
    result = { steps: STEPS, error: e && e.message };
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
