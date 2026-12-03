#!/usr/bin/env node

/**
 * beads-lifecycle.js - closes a task's bead at the moment its agent returns (D12).
 *
 * Registered on SubagentStop. With `ensemble.beads` anything but a literal `true` it exits at
 * once. Otherwise it reads the agent's workflow label from the sibling `.meta.json` (the
 * `labelFromMeta` the dispatch ledger uses), and for a `task:<ID>` label whose id is in
 * the `beads.json` of the one `.trd-state/<feature>` whose `implement.json` has it `in_progress` (zero or several: nothing is closed, one line is logged) runs `br close <id> --json` and then
 * `br sync --flush-only --json`. Any other label, an unknown task or no label does nothing.
 *
 * The hook cannot see whether the task succeeded, so it closes every task agent's bead;
 * `beads.js settle` reopens the ones `implement.json` records as not done.
 *
 * Needs `br` (install: cargo install beads_rust --version 0.6.0 --locked) and the mode turned on
 * with `ensemble.beads: true`. A `br` failure is appended to the beads log, never raised.
 *
 * Never blocks, never fails a session: always exits 0 and prints {"continue": true}. The two
 * spawns each carry their own timeout and together stay under the manifest's 5 s, so a slow
 * `br` loses its own call rather than the hook being killed in the middle of one.
 */

'use strict';

const path = require('path');
const { resolveProjectRoot } = require('./lib/resolve-project-root');
const { labelFromMeta } = require('./lib/dispatch-ledger');
const beads = require('../lib/beads');

const CLOSE_TIMEOUT_MS = 2500;
const SYNC_TIMEOUT_MS = 1500;
const TASK_LABEL = /^task:(.+)$/;

function emit() {
  process.stdout.write(JSON.stringify({ continue: true }) + '\n');
}

/**
 * Hook entry point. Returns `{task, id, closed}` when it tried a close, else null (for tests).
 * The mode is read at call time, not import time.
 */
function main(payload) {
  const hookData = payload || {};
  const root = resolveProjectRoot(hookData);
  if (!root || !beads.beadsEnabled(root)) return null;

  const m = TASK_LABEL.exec(labelFromMeta(hookData.agent_transcript_path) || '');
  if (!m) return null;
  const task = m[1].trim();

  // The run the task belongs to, not whatever current.json names now: the one feature whose
  // implement.json has the task in_progress and whose beads.json maps it.
  const { dir, reason } = beads.findRunFeatureDir(root, task);
  if (!dir) {
    beads.logFailure(path.join(root, '.trd-state', '_beads-log.jsonl'), { verb: 'close', task, args: [], exit: null, error: reason });
    return null;
  }
  const map = beads.readMap(dir);
  const id = map && Object.prototype.hasOwnProperty.call(map.tasks, task) ? map.tasks[task] : null;
  if (!id) return null;

  const { run } = beads.createRunner(root, path.join(dir, 'beads-log.jsonl'));
  const closed = run(['close', id, '--json'], { verb: 'close', task, timeoutMs: CLOSE_TIMEOUT_MS }).ok;
  if (closed) run(['sync', '--flush-only', '--json'], { verb: 'sync', task, timeoutMs: SYNC_TIMEOUT_MS });
  return { task, id, closed };
}

if (require.main === module) {
  let inputData = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { inputData += chunk; });
  process.stdin.on('end', () => {
    try {
      main(inputData.trim() ? JSON.parse(inputData) : {});
    } catch { /* a mirror must never fail a session */ }
    emit();
  });
  process.stdin.on('error', emit);
}

module.exports = { main };
