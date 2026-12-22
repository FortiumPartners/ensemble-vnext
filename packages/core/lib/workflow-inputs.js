'use strict';

/**
 * workflow-inputs.js — says whether an installed workflow takes its contracts by path, before a
 * command dispatches it.
 *
 * WHY: a project can hold a new command beside an old workflow. The old workflow does not
 * validate its inputs, so it would run with empty contract text instead of failing; the refusal
 * has to sit on the command side.
 *
 * CONTRACT
 *   - A current workflow declares one `const ROLE_FILES = {...}`. Every quoted string between its
 *     braces is a file name that must exist in <root>/.claude/contracts/.
 *   - A ROLE_FILES that lists no file is stale too: a workflow that names nothing to read has no contract.
 *   - The workflow is read as text, never executed.
 *   - Nothing is read outside <root>/.claude/workflows/ and <root>/.claude/contracts/: a workflow
 *     name or listed entry that is not a plain name is reported, never joined to a path.
 *
 * CLI
 *   node workflow-inputs.js check <workflow>... [--root <dir>]
 *       exit 0 -> every named workflow is current, nothing printed
 *       exit 1 -> one line per stale workflow
 *       exit 2 -> usage error
 */

const fs = require('fs');
const path = require('path');

const WORKFLOW_NAME = /^[a-z0-9-]+$/;
const FILE_NAME = /^[a-z0-9-]+\.md$/;
const MARKER = /const ROLE_FILES = \{/;
// Comments and strings are matched whole, so a brace or quote inside one is not counted.
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'([^'\n]*)'|"([^"\n]*)"|[{}]/g;

/** The quoted strings inside ROLE_FILES, or null when the text declares no complete marker. */
function markerEntries(source) {
  const start = MARKER.exec(source);
  if (!start) return null;
  const entries = [];
  let depth = 1;
  for (const m of source.slice(start.index + start[0].length).matchAll(TOKEN)) {
    if (m[0] === '{') depth += 1;
    else if (m[0] === '}') depth -= 1;
    else if (m[1] !== undefined || m[2] !== undefined) entries.push(m[1] ?? m[2]);
    if (depth === 0) return entries;
  }
  return null;
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function staleReason(name, root) {
  let source;
  try {
    source = fs.readFileSync(path.join(root, '.claude/workflows', `${name}.js`), 'utf8');
  } catch {
    return `.claude/workflows/${name}.js not found`;
  }
  const entries = markerEntries(source);
  if (!entries) return 'no ROLE_FILES marker';
  if (!entries.length) return 'ROLE_FILES lists no file';
  for (const entry of entries) {
    if (!FILE_NAME.test(entry)) return `ROLE_FILES lists '${entry}', not a plain file name`;
    if (!isFile(path.join(root, '.claude/contracts', entry))) return `${entry} missing from .claude/contracts/`;
  }
  return null;
}

/** One line per stale workflow; empty when all are current. Names must already be validated. */
function check(names, { root = process.cwd() } = {}) {
  return names.flatMap((name) => {
    const reason = staleReason(name, root);
    return reason
      ? [`${name}: ${reason} -- the installed workflow predates contracts by path; run /rebase-project`]
      : [];
  });
}

const USAGE = 'usage: workflow-inputs.js check <workflow>... [--root <dir>]\n';

function main(argv) {
  const [cmd, ...rest] = argv;
  let root;
  const at = rest.indexOf('--root');
  if (at !== -1) [, root] = rest.splice(at, 2);
  const badRoot = at !== -1 && !root;
  if (cmd !== 'check' || badRoot || !rest.length || !rest.every((n) => WORKFLOW_NAME.test(n))) {
    process.stderr.write(USAGE);
    return 2;
  }
  const lines = check(rest, { root });
  for (const line of lines) process.stdout.write(line + '\n');
  return lines.length ? 1 : 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { markerEntries, check, main };
