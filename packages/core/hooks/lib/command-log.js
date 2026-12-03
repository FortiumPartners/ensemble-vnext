/**
 * command-log.js - persistent, append-only log of framework command runs.
 *
 * Writes one compact JSON line per event to <root>/.trd-state/_command-log.jsonl:
 * a `start` line when a framework slash command opens, and an `end` line when
 * it completes, gets stuck, or is cancelled (by the next command in the same
 * session, or by SessionEnd). Pairing uses an open-run pointer file,
 * <root>/.trd-state/_command-log-open/<session>.json, not a log scan.
 *
 * Never throws and never writes to stdout: every public function swallows
 * errors, because a logging failure must not break a command or a session.
 *
 * Redaction (redactText and its tables) is a port to JavaScript of
 * Sunstone Partners' lifecycle-hook payload redaction:
 *   Source:  Sunstone-Partners/ensemble,
 *            packages/agent-core/src/lifecycle-hooks/payload.ts (lines 20-162)
 *   Commit:  c9a147fedb5b1ec25a51e6e3b29930bc99f701ac
 *   License: Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0)
 *   Copyright Sunstone Partners. Ported to JavaScript; behaviour and tables kept.
 *
 * On a close, traceClosedRun starts the span-trace writer (packages/core/lib/run-trace-writer.js,
 * which carries its own Sunstone attribution) when ensemble.sunstoneMetrics is on.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const SUMMARY_MAX = 200;
const SESSION_RE = /^[A-Za-z0-9_.-]+$/;

// ---------------------------------------------------------------------------
// Redaction (ported from Sunstone; see header)
// ---------------------------------------------------------------------------

/** The fixed replacement for a redacted value. */
const REDACTION_MARKER = '[REDACTED]';

/** A quoted or bare value following `=` (an unterminated quote runs to the end). */
const VALUE = String.raw`"[^"]*(?:"|$)|'[^']*(?:'|$)|\S+`;

/** Words that mark a name as holding a secret when it is followed by `=`. */
const SECRET_WORDS = String.raw`api[_-]?key|apikey|token|secret|password|passwd`;

/**
 * Secret shapes, applied in order. Hex runs of 32+ are redacted except exactly
 * 40 (a git commit id people legitimately pass). `key=value` needs a literal
 * `=`, so prose such as "password reset flow" is left alone.
 */
const SECRET_PATTERNS = Object.freeze([
  {
    name: 'private-key-block',
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  },
  { name: 'bearer-token', pattern: /(?<=\bBearer\s+)[A-Za-z0-9._~+/-]{20,}=*/gi },
  {
    name: 'secret-key-value',
    pattern: new RegExp(String.raw`(?<=(?:${SECRET_WORDS})["']?\s*=\s*)(?:${VALUE})`, 'gi'),
  },
  {
    name: 'secret-flag-value',
    pattern: new RegExp(String.raw`(?<=--[\w-]*(?:${SECRET_WORDS})\s+)(?!-)(?:${VALUE})`, 'gi'),
  },
  {
    name: 'url-credentials',
    pattern: /(?<=\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/gi,
  },
  { name: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g },
  {
    name: 'aws-access-key-id',
    pattern: /\b(?:AKIA|ASIA|AGPA|AIDA|AROA|ANPA|ANVA|AIPA)[A-Z0-9]{16}\b/g,
  },
  {
    name: 'github-token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/g,
  },
  { name: 'slack-token', pattern: /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'npm-token', pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { name: 'google-api-key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'api-secret-key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/g },
  {
    name: 'long-hex',
    pattern: /(?<![0-9A-Za-z])(?:[0-9a-fA-F]{32,39}|[0-9a-fA-F]{41,})(?![0-9A-Za-z])/g,
  },
  {
    name: 'long-base64',
    pattern:
      /(?<![A-Za-z0-9+/_.-])(?=[A-Za-z0-9+/]*\d)(?=[A-Za-z0-9+/]*[a-z])(?=[A-Za-z0-9+/]*[A-Z])[A-Za-z0-9+/]{40,}={0,2}(?![A-Za-z0-9+/_-])/g,
  },
]);

/**
 * Variable names whose value is a secret (case-insensitive, `-` read as `_`;
 * `*` matches any run of letters, digits and underscores).
 */
const SENSITIVE_VARIABLE_NAMES = Object.freeze([
  'TOKEN', 'SECRET', 'PASSWORD', 'PASSWD', 'API_KEY', 'APIKEY', 'CREDENTIALS',
  '*_TOKEN', '*_SECRET', '*_PASSWORD', '*_PASSWD', '*_API_KEY', '*_APIKEY',
  '*_ACCESS_KEY', '*_SECRET_KEY', '*_PRIVATE_KEY', '*_CREDENTIALS',
  'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
]);

const SENSITIVE_NAME_REGEXES = SENSITIVE_VARIABLE_NAMES.map(
  (glob) => new RegExp(`^${glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[A-Z0-9_]*')}$`)
);

function isSensitiveName(name) {
  const normalized = name.toUpperCase().replace(/-/g, '_');
  return SENSITIVE_NAME_REGEXES.some((re) => re.test(normalized));
}

/** `NAME=value` (optionally `--NAME=value`): group 1 prefix, 2 name, 3 `=`, 4 value. */
const ASSIGNMENT = new RegExp(String.raw`(?<![\w-])((?:--)?)([A-Za-z_][\w-]*)(=)(${VALUE})`, 'g');

/** `$NAME` or `${NAME}`. */
const VARIABLE_REFERENCE = /\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g;

/** Replace every secret value in `text` with REDACTION_MARKER. Idempotent. */
function redactText(text) {
  let out = String(text).replace(ASSIGNMENT, (match, prefix, name, eq) =>
    isSensitiveName(name) ? `${prefix}${name}${eq}${REDACTION_MARKER}` : match
  );
  out = out.replace(VARIABLE_REFERENCE, (match, braced, bare) =>
    isSensitiveName(braced || bare) ? REDACTION_MARKER : match
  );
  for (const { pattern } of SECRET_PATTERNS) {
    out = out.replace(pattern, REDACTION_MARKER);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------

/** True for a usable session id: matches the shared rule and is not "unknown". */
function validSession(id) {
  return typeof id === 'string' && id !== 'unknown' && SESSION_RE.test(id);
}

/** `/ensemble-vnext:plan` -> `plan`. */
function bareCommand(name) {
  return String(name || '').trim().replace(/^\//, '').replace(/^[^:\s]*:/, '');
}

function maxBytes() {
  const n = parseInt(process.env.ENSEMBLE_COMMAND_LOG_MAX_BYTES, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_BYTES;
}

function paths(root, session) {
  const state = path.join(root, '.trd-state');
  return {
    state,
    log: path.join(state, '_command-log.jsonl'),
    rotated: path.join(state, '_command-log.1.jsonl'),
    pointer: path.join(state, '_command-log-open', `${session}.json`),
  };
}

/** Append one line, rotating first when the cap would be exceeded. */
function appendLine(root, session, obj) {
  const p = paths(root, session);
  const line = JSON.stringify(obj) + '\n';
  fs.mkdirSync(p.state, { recursive: true });
  let size = 0;
  try {
    size = fs.statSync(p.log).size;
  } catch {
    size = 0;
  }
  if (size > 0 && size + Buffer.byteLength(line) > maxBytes()) {
    fs.renameSync(p.log, p.rotated);
  }
  fs.appendFileSync(p.log, line);
}

function readPointer(root, session) {
  try {
    const ptr = JSON.parse(fs.readFileSync(paths(root, session).pointer, 'utf8'));
    return ptr && typeof ptr.run_id === 'string' ? ptr : null;
  } catch {
    return null;
  }
}

function removePointer(root, session) {
  try {
    fs.unlinkSync(paths(root, session).pointer);
  } catch {
    // already gone
  }
}

function writeEnd(root, session, ptr, status, now, extra, summary) {
  const line = {
    event: 'end',
    run_id: ptr.run_id,
    command: ptr.command,
    session_id: session,
    status,
    ts: new Date(now).toISOString(),
    duration_ms: Math.max(0, Math.round(now - ptr.started_at)),
  };
  if (typeof summary === 'string' && summary) {
    line.summary = redactText(summary).slice(0, SUMMARY_MAX);
  }
  Object.assign(line, extra);
  appendLine(root, session, line);
  removePointer(root, session);
  // A pointer with no usable started_at must not throw here: the end line is already written, and
  // in startRun a throw would also drop the new run's start line. The writer skips such a run.
  const started = new Date(typeof ptr.started_at === 'number' ? ptr.started_at : NaN);
  return {
    run_id: ptr.run_id,
    command: ptr.command,
    session_id: session,
    started_at: Number.isNaN(started.getTime()) ? null : started.toISOString(),
    ended_at: line.ts,
    outcome: status,
  };
}

/**
 * Start the span-trace writer for a closed run, only when ensemble.sunstoneMetrics is on. The
 * writer runs detached with no stdio, so no hook budget (the router's and SessionEnd's, each 60 s) ever
 * waits on it. Never throws; called only after the run's end line is written and its
 * pointer removed.
 * @param {string} root
 * @param {object} run the closed run returned by writeEnd (plus transcript_path when known)
 * @param {{launchTrace?:(root:string, run:object)=>void}} [opts] injectable launcher (tests)
 */
function traceClosedRun(root, run, opts = {}) {
  try {
    if (!run) return;
    if (!require('../../lib/sunstone-mode').sunstoneEnabled(root)) return;
    if (typeof opts.launchTrace === 'function') {
      opts.launchTrace(root, run);
      return;
    }
    const writer = require.resolve('../../lib/run-trace-writer');
    spawn(process.execPath, [writer, JSON.stringify({ ...run, root })], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } catch {
    // a missing writer or a failed launch must not break the run log
  }
}

/**
 * Record a command start. An open run in the same session is first closed as
 * cancelled/next-command.
 * @param {{root:string, sessionId:string, command:string, args?:string, cwd?:string}} p
 * @param {{now?:()=>number}} [opts] injectable clock (epoch ms)
 * @returns {string|null} run id, or null when nothing was logged
 */
function startRun(p, opts = {}) {
  try {
    if (!validSession(p.sessionId) || !p.root) return null;
    const now = (opts.now || Date.now)();
    const command = bareCommand(p.command);
    if (!command) return null;
    const old = readPointer(p.root, p.sessionId);
    const cancelled = old
      ? writeEnd(p.root, p.sessionId, old, 'cancelled', now, { reason: 'next-command', next_command: command })
      : null;
    const runId = crypto.randomUUID();
    appendLine(p.root, p.sessionId, {
      event: 'start',
      run_id: runId,
      command,
      arguments: redactText(p.args || ''),
      session_id: p.sessionId,
      cwd: p.cwd || p.root,
      ts: new Date(now).toISOString(),
    });
    const ptrPath = paths(p.root, p.sessionId).pointer;
    fs.mkdirSync(path.dirname(ptrPath), { recursive: true });
    fs.writeFileSync(ptrPath, JSON.stringify({ run_id: runId, command, started_at: now }));
    // Only now, with the new run's start line and pointer on disk, launch the old run's trace.
    traceClosedRun(p.root, cancelled, opts);
    return runId;
  } catch {
    return null;
  }
}

/**
 * Record a command end (complete or stuck). Writes nothing without an open run.
 * @param {{root:string, sessionId:string, status:string, summary?:string}} p
 * @param {{now?:()=>number}} [opts]
 * @returns {boolean} whether a line was written
 */
function endRun(p, opts = {}) {
  try {
    if (!validSession(p.sessionId) || !p.root) return false;
    const ptr = readPointer(p.root, p.sessionId);
    if (!ptr) return false;
    const status = String(p.status || '').trim().toLowerCase() === 'stuck' ? 'stuck' : 'complete';
    const run = writeEnd(p.root, p.sessionId, ptr, status, (opts.now || Date.now)(), {}, p.summary);
    traceClosedRun(p.root, run, opts);
    return true;
  } catch {
    return false;
  }
}

/**
 * Cancel the open run of a session because the session ended.
 * @param {{root:string, sessionId:string, transcriptPath?:string}} p
 */
function cancelOpenRun(p, opts = {}) {
  try {
    if (!validSession(p.sessionId) || !p.root) return false;
    const ptr = readPointer(p.root, p.sessionId);
    if (!ptr) return false;
    const run = writeEnd(p.root, p.sessionId, ptr, 'cancelled', (opts.now || Date.now)(), { reason: 'session-end' });
    if (typeof p.transcriptPath === 'string' && p.transcriptPath) run.transcript_path = p.transcriptPath;
    traceClosedRun(p.root, run, opts);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  REDACTION_MARKER,
  SECRET_PATTERNS,
  SENSITIVE_VARIABLE_NAMES,
  redactText,
  validSession,
  bareCommand,
  startRun,
  endRun,
  cancelOpenRun,
};
