#!/usr/bin/env node

/**
 * command-log.js - entry for the persistent command run log (see lib/command-log.js) and, when
 * `ensemble.sunstoneMetrics` is true, for Sunstone-form command lifecycle delivery (see
 * lib/sunstone-lifecycle.js). The run log's transitions come first and are unchanged; the
 * lifecycle calls follow them and are driven by what they returned.
 *
 *   command-log.js start   stdin JSON {cwd, session_id, command, arguments, deadline_ms?}
 *   command-log.js end     stdin JSON {status, summary}; session from CLAUDE_SESSION_ID,
 *                          root from CLAUDE_PROJECT_DIR else the process cwd. Runs no handler:
 *                          it only records the pending end that Stop delivers
 *   command-log.js         stdin = a Claude Code hook payload; Stop delivers a recorded end,
 *                          SessionEnd delivers one and cancels the session's open run (reason
 *                          session-end), passing transcript_path on so the run trace can read it
 *
 * Stdout carries a reply JSON ({systemMessage?, decision?, reason?}) only when there is
 * something to say, and is otherwise empty. Always exits 0; every error is swallowed.
 * Arguments and summary arrive on stdin, never argv, so they stay off command lines.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { resolveProjectRoot } = require('./lib/resolve-project-root');
const log = require('./lib/command-log');

function parse(raw) {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** Epoch ms the router gave `start` to finish by; anything else is left to the library's default. */
function startDeadline(data) {
  return typeof data.deadline_ms === 'number' && Number.isFinite(data.deadline_ms) ? data.deadline_ms : undefined;
}

/** Whether the project turned Sunstone-form delivery on. Required lazily: a vendored project may lack the file. */
function lifecycleOn(root) {
  try {
    return require('../lib/sunstone-mode').sunstoneEnabled(root) === true;
  } catch {
    return false;
  }
}

/** The lifecycle library, or null when this project's runtime predates it. */
function loadLifecycle() {
  try {
    return require('./lib/sunstone-lifecycle');
  } catch {
    return null;
  }
}

const RUNTIME_PREDATES_NOTE =
  "Ensemble lifecycle hooks are on (ensemble.sunstoneMetrics) but this project's runtime predates them; run /rebase-project.";
const SESSION_ENDED_REASON = 'No completion signal was received before the session ended.';

function messageReply(lines) {
  return lines.length ? { systemMessage: lines.join('\n') } : undefined;
}

async function runStart(data) {
  // The router passes the root it already used for the state file and for
  // finding this script; prefer it over CLAUDE_PROJECT_DIR so the pointer
  // lands where the end side (a cwd walk) and the state file look.
  const root =
    typeof data.cwd === 'string' && data.cwd
      ? path.resolve(data.cwd)
      : resolveProjectRoot({ cwd: process.cwd() });
  const runId = log.startRun({ root, sessionId: data.session_id, command: data.command, args: data.arguments, cwd: data.cwd });
  if (!runId || !lifecycleOn(root)) return undefined;
  const lc = loadLifecycle();
  if (!lc) return { systemMessage: RUNTIME_PREDATES_NOTE };
  const result = await lc.lifecycleStart({
    root,
    sessionId: data.session_id,
    runId,
    command: data.command,
    args: data.arguments,
    cwd: data.cwd,
    deadline: startDeadline(data),
  });
  if (result.block) {
    // The library has already delivered the failed end; only the run log is left open.
    const first = String(result.block.reason).split('\n')[0];
    log.endRun({ root, sessionId: data.session_id, status: 'stuck', summary: first });
    return { decision: 'block', reason: result.block.reason };
  }
  return messageReply(result.messages);
}

function runEnd(data) {
  const root = resolveProjectRoot({ cwd: process.cwd() });
  const sessionId = process.env.CLAUDE_SESSION_ID;
  const closed = log.endRun({ root, sessionId, status: data.status, summary: data.summary });
  if (!closed || !lifecycleOn(root)) return undefined;
  const lc = loadLifecycle();
  if (!lc) return undefined;
  const stuck = String(data.status || '').trim().toLowerCase() === 'stuck';
  lc.recordPendingEnd({
    root,
    sessionId,
    outcome: stuck ? 'failed' : 'succeeded',
    reason: stuck ? data.summary : undefined,
  });
  return undefined;
}

async function runStop(data) {
  const root = resolveProjectRoot(data);
  if (!lifecycleOn(root)) return undefined;
  if (!log.validSession(data.session_id)) return undefined;
  const marker = path.join(root, '.trd-state', '_lifecycle-pending', `${data.session_id}.json`);
  if (!fs.existsSync(marker)) return undefined;
  const lc = loadLifecycle();
  if (!lc) return undefined;
  const lines = await lc.deliverPendingEnd({ root, sessionId: data.session_id, deadline: Date.now() + lc.HANDLER_BUDGET_MS });
  return messageReply(lines);
}

async function runSessionEnd(data) {
  const root = resolveProjectRoot(data);
  const on = lifecycleOn(root);
  const lc = on ? loadLifecycle() : null;
  const deadline = lc ? Date.now() + lc.HANDLER_BUDGET_MS : undefined;
  const lines = [];
  if (lc) lines.push(...(await lc.deliverPendingEnd({ root, sessionId: data.session_id, deadline })));
  log.cancelOpenRun({ root, sessionId: data.session_id, transcriptPath: data.transcript_path });
  // Not gated on the run log having an open run: an in-flight file can outlive the run log's
  // pointer (its end was recorded but the marker is missing or unreadable), and lifecycleEnd is
  // a no-op when there is no in-flight file, so this ends every run still open at session end.
  if (lc) {
    lines.push(
      ...(await lc.lifecycleEnd({ root, sessionId: data.session_id, outcome: 'cancelled', reason: SESSION_ENDED_REASON, deadline }))
    );
  }
  return messageReply(lines);
}

/**
 * Run one mode against a parsed stdin payload. Exported for tests.
 * @returns {Promise<object|undefined>} the reply to print as JSON, if any
 */
async function main(mode, data) {
  if (mode === 'start') return runStart(data);
  if (mode === 'end') return runEnd(data);
  if (data.hook_event_name === 'Stop') return runStop(data);
  if (data.hook_event_name === 'SessionEnd') return runSessionEnd(data);
  return undefined;
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', async () => {
    let reply;
    try {
      reply = await main(process.argv[2], parse(raw));
    } catch {
      // never fail a session
    }
    // Exit in the write callback: exiting straight after a pipe write can truncate it.
    if (reply && Object.keys(reply).length) process.stdout.write(JSON.stringify(reply), () => process.exit(0));
    else process.exit(0);
  });
  process.stdin.on('error', () => process.exit(0));
}

module.exports = { main };
