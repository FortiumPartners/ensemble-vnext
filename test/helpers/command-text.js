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
 * A split contract works the same way: contracts/<name>.md keeps the shared rules
 * and its "## Role files" table (File, Read by) names the other files.
 *
 *   contractText('functional-verification');                    // packages/core
 *   contractFiles('functional-verification', { tree: 'claude' });
 *
 * contractText(name, {root, tree}) -> the whole core, then each indexed role file
 *   in table order (nothing is spliced mid-core). No such section: the core
 *   unchanged.
 * contractFiles(name, {root, tree}) -> [corePath, ...rolePaths in table order]
 *
 * stepIndex(name, {root, tree}) -> a command's index rows as [{sections, file, readWhen}]
 *   in index order (file is the basename); [] with no index. Throws, naming the core,
 *   when the table lacks a Sections or Read when column.
 *
 * Only files the index names are read. The text and file lists parse only the `File`
 * column; only stepIndex also requires Sections and Read when, which are prose for the
 * session. A missing indexed file throws.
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
// Where each kind of split file keeps its core, and the heading of its index.
const COMMAND = { dir: 'commands', heading: 'Step files' };
const CONTRACT = { dir: 'contracts', heading: 'Role files' };

/** The "## <heading>" section, or null. findSection matches loosely, so narrow it. */
function findIndexSection(lines, heading) {
  let section = findSection(lines, heading);
  while (section && !(section.level === 2 && section.text === heading)) {
    section = findSection(lines, heading, { fromIndex: section.headingIndex + 1 });
  }
  return section;
}

/** Read the core and locate its index: the part paths, and where the index section ends. */
function load({ dir, heading }, name, { root = REPO_ROOT, tree = 'packages' } = {}) {
  if (!Object.prototype.hasOwnProperty.call(TREES, tree)) {
    throw new Error(`unknown tree "${tree}": expected ${Object.keys(TREES).join(' or ')}`);
  }
  const base = path.join(root, TREES[tree]);
  const corePath = path.join(base, dir, `${name}.md`);
  const core = fs.readFileSync(corePath, 'utf8');

  const rawLines = core.split('\n');
  // Masked so a heading or table quoted inside a code fence is never taken for the index.
  const lines = maskFencedLines(rawLines.map((l) => l.replace(/\r$/, '')));
  const section = findIndexSection(lines, heading);
  if (!section) return { corePath, core, partPaths: [], splitAt: core.length, table: null, column: -1 };

  const [table] = findTables(lines, section.start, section.end);
  const column = table ? table.headerCells.indexOf('File') : -1;
  if (column === -1) {
    throw new Error(`${corePath}: "## ${heading}" has no table with a File column`);
  }
  // The cell names the shipped path (.claude/contracts/<file>) whichever tree is
  // being read, so only the basename is kept and resolved under this tree.
  const partPaths = table.dataRows.map(({ cells }) =>
    path.join(base, 'contracts', path.basename((cells[column] || '').replace(/`/g, '').trim()))
  );

  // A character offset into the untouched text: nothing is trimmed or re-joined,
  // because prose tests slice on exact strings.
  const splitAt = Math.min(core.length, rawLines.slice(0, section.end).join('\n').length + 1);
  return { corePath, core, partPaths, splitAt, table, column };
}

/** The indexed files' text, in index order. */
function readParts(corePath, partPaths) {
  return partPaths
    .map((partPath) => {
      try {
        return fs.readFileSync(partPath, 'utf8');
      } catch (err) {
        throw new Error(`${corePath}: cannot read indexed file ${partPath} (${err.code})`);
      }
    })
    .join('');
}

/** [corePath, ...partPaths], after checking every indexed file exists. */
function listFiles(corePath, partPaths) {
  const missing = partPaths.find((partPath) => !fs.existsSync(partPath));
  if (missing) throw new Error(`${corePath}: indexed file is missing: ${missing}`);
  return [corePath, ...partPaths];
}

function commandText(name, options) {
  const { corePath, core, partPaths, splitAt } = load(COMMAND, name, options);
  return core.slice(0, splitAt) + readParts(corePath, partPaths) + core.slice(splitAt);
}

function commandFiles(name, options) {
  const { corePath, partPaths } = load(COMMAND, name, options);
  return listFiles(corePath, partPaths);
}

function contractText(name, options) {
  const { corePath, core, partPaths } = load(CONTRACT, name, options);
  return core + readParts(corePath, partPaths);
}

function contractFiles(name, options) {
  const { corePath, partPaths } = load(CONTRACT, name, options);
  return listFiles(corePath, partPaths);
}

/** A command's index rows, parsed from the table `load` already found. */
function stepIndex(name, options) {
  const { corePath, table, column } = load(COMMAND, name, options);
  if (!table) return [];
  const sectionsColumn = table.headerCells.indexOf('Sections');
  const readWhenColumn = table.headerCells.indexOf('Read when');
  if (sectionsColumn === -1 || readWhenColumn === -1) {
    throw new Error(
      `${corePath}: "## ${COMMAND.heading}" table needs Sections, File and Read when columns`
    );
  }
  const text = (cells, i) => (cells[i] || '').trim();
  return table.dataRows.map(({ cells }) => ({
    sections: text(cells, sectionsColumn),
    file: path.basename(text(cells, column).replace(/`/g, '')),
    readWhen: text(cells, readWhenColumn),
  }));
}

module.exports = { commandText, commandFiles, contractText, contractFiles, stepIndex };