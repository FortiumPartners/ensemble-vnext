'use strict';

/**
 * claude-md-size.js -- warns when a project's CLAUDE.md is over 40 KB.
 *
 * Claude Code loads CLAUDE.md into every session, so its size is a cost on every turn.
 * This library owns the limit and the wording; callers (scaffold-project.sh) carry the string.
 * It only reports: it never edits CLAUDE.md and never fails.
 *
 * "40 KB" is 40960 bytes (file size); the warning fires strictly above it.
 *
 * Library: claudeMdWarning(projectDir) -> warning string, or '' (also on any read error).
 * CLI:     node claude-md-size.js [project-dir]   (default: cwd)
 *          prints the warning and a newline, or nothing; always exits 0.
 *
 * Dependency-free: copied into consuming projects' `.claude/lib/`.
 */

const fs = require('fs');
const path = require('path');

const LIMIT_BYTES = 40960;

/** @returns {string} the warning when <projectDir>/CLAUDE.md is a regular file over the limit, else ''. */
function claudeMdWarning(projectDir) {
  try {
    const st = fs.statSync(path.join(projectDir || '.', 'CLAUDE.md'));
    if (!st.isFile() || st.size <= LIMIT_BYTES) return '';
    return `CLAUDE.md is ${st.size} bytes, over 40 KB (${LIMIT_BYTES} bytes). Claude Code loads it into every session; run /cleanup-project to prune it.`;
  } catch (e) {
    return '';
  }
}

module.exports = { LIMIT_BYTES, claudeMdWarning };

if (require.main === module) {
  const w = claudeMdWarning(process.argv[2] || process.cwd());
  if (w) process.stdout.write(w + '\n');
  process.exit(0);
}
