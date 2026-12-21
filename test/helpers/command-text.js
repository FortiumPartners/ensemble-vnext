'use strict';
/**
 * A command's full text, core plus step files (test-only helper).
 *
 * A split command keeps a core in commands/<name>.md whose "## Step files" table
 * names the contracts/ files holding the rest. Prose tests read through this so
 * they see the same text whether or not the command has been split:
 *
 *   const { commandText, commandFiles } = require('../../../test/helpers/command-text');
 *   commandText('implement-trd');                    // packages/core copy
 *   commandText('implement-trd', { tree: 'claude' }); // .claude copy
 *
 * commandText(name, {root, tree}) -> core up to the end of its "## Step files"
 *   section, then each indexed step file in index order, then the rest of the
 *   core. With no such section, the core unchanged.
 * commandFiles(name, {root, tree}) -> [corePath, ...stepPaths in index order]
 *
 * Only files the index names are read, and only its `File` column is parsed; the
 * other columns are prose for the session. A missing indexed file throws.
 */

const fs = require('fs');
const path = require('path');
const {
  maskFencedLines,
  findSection,
  findTables,
} = require('../../packages/core/lib/trd-parser');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const TREES = { packages: path.join('packages', 'core'), claude: '.claude' };
const INDEX_HEADING = 'Step files';

/** The "## Step files" section, or null. findSection matches loosely, so narrow it. */
function findIndexSection(lines) {
  let section = findSection(lines, INDEX_HEADING);
  while (section && !(section.level === 2 && section.text === INDEX_HEADING)) {
    section = findSection(lines, INDEX_HEADING, { fromIndex: section.headingIndex + 1 });
  }
  return section;
}

/** Read the core and locate its index: the step paths, and where to splice them in. */
function load(name, { root = REPO_ROOT, tree = 'packages' } = {}) {
  if (!Object.prototype.hasOwnProperty.call(TREES, tree)) {
    throw new Error(`unknown tree "${tree}": expected ${Object.keys(TREES).join(' or ')}`);
  }
  const base = path.join(root, TREES[tree]);
  const corePath = path.join(base, 'commands', `${name}.md`);
  const core = fs.readFileSync(corePath, 'utf8');

  const rawLines = core.split('\n');
  // Masked so a heading or table quoted inside a code fence is never taken for the index.
  const lines = maskFencedLines(rawLines.map((l) => l.replace(/\r$/, '')));
  const section = findIndexSection(lines);
  if (!section) return { corePath, core, stepPaths: [], splitAt: core.length };

  const [table] = findTables(lines, section.start, section.end);
  const column = table ? table.headerCells.indexOf('File') : -1;
  if (column === -1) {
    throw new Error(`${corePath}: "## ${INDEX_HEADING}" has no table with a File column`);
  }
  // The cell names the shipped path (.claude/contracts/<file>) whichever tree is
  // being read, so only the basename is kept and resolved under this tree.
  const stepPaths = table.dataRows.map(({ cells }) =>
    path.join(base, 'contracts', path.basename((cells[column] || '').replace(/`/g, '').trim()))
  );

  // A character offset into the untouched text: nothing is trimmed or re-joined,
  // because prose tests slice on exact strings.
  const splitAt = Math.min(core.length, rawLines.slice(0, section.end).join('\n').length + 1);
  return { corePath, core, stepPaths, splitAt };
}

function commandText(name, options) {
  const { corePath, core, stepPaths, splitAt } = load(name, options);
  const steps = stepPaths.map((stepPath) => {
    try {
      return fs.readFileSync(stepPath, 'utf8');
    } catch (err) {
      throw new Error(`${corePath}: cannot read indexed step file ${stepPath} (${err.code})`);
    }
  });
  return core.slice(0, splitAt) + steps.join('') + core.slice(splitAt);
}

function commandFiles(name, options) {
  const { corePath, stepPaths } = load(name, options);
  const missing = stepPaths.find((stepPath) => !fs.existsSync(stepPath));
  if (missing) throw new Error(`${corePath}: indexed step file is missing: ${missing}`);
  return [corePath, ...stepPaths];
}

module.exports = { commandText, commandFiles };
