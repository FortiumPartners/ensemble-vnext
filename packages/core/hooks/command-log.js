#!/usr/bin/env node

/**
 * command-log.js - entry for the persistent command run log (see lib/command-log.js).
 *
 *   command-log.js start   stdin JSON {cwd, session_id, command, arguments}
 *   command-log.js end     stdin JSON {status, summary}; session from CLAUDE_SESSION_ID,
 *                          root from CLAUDE_PROJECT_DIR else the process cwd
 *   command-log.js         stdin = a Claude Code hook payload; SessionEnd cancels the
 *                          session's open run (reason session-end)
 *
 * Prints nothing on stdout and always exits 0; every error is swallowed.
 * Arguments and summary arrive on stdin, never argv, so they stay off command lines.
 */

'use strict';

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

/** Run one mode against a parsed stdin payload. Exported for tests. */
function main(mode, data) {
  if (mode === 'start') {
    // The router passes the root it already used for the state file and for
    // finding this script; prefer it over CLAUDE_PROJECT_DIR so the pointer
    // lands where the end side (a cwd walk) and the state file look.
    const root =
      typeof data.cwd === 'string' && data.cwd
        ? path.resolve(data.cwd)
        : resolveProjectRoot({ cwd: process.cwd() });
    log.startRun({ root, sessionId: data.session_id, command: data.command, args: data.arguments, cwd: data.cwd });
  } else if (mode === 'end') {
    const root = resolveProjectRoot({ cwd: process.cwd() });
    log.endRun({ root, sessionId: process.env.CLAUDE_SESSION_ID, status: data.status, summary: data.summary });
  } else if (data.hook_event_name === 'SessionEnd') {
    const root = resolveProjectRoot(data);
    log.cancelOpenRun({ root, sessionId: data.session_id, transcriptPath: data.transcript_path });
  }
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      main(process.argv[2], parse(raw));
    } catch {
      // never fail a session
    }
    process.exit(0);
  });
  process.stdin.on('error', () => process.exit(0));
}

module.exports = { main };
