'use strict';
// SPLIT-B005 (docs/TRD/split-implement-trd-core-and-steps.md, D12): the two failures
// reading the core cannot catch. (a) a step file missing from, or differing between,
// packages/core/contracts and .claude/contracts; (b) a citation of a section of
// /implement-trd, from anywhere under packages/core, that no longer lands.
// Each check takes a root so its failure can be shown on a temporary copy.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles } = require('../../../test/helpers/command-text');

const REPO = path.resolve(__dirname, '../../..');
const COMMAND = 'implement-trd';
const read = (p) => fs.readFileSync(p, 'utf8');

/** (a) Every indexed file exists in both trees and is byte-identical. */
function mirrorProblems(root) {
  let source;
  let mirror;
  try {
    source = commandFiles(COMMAND, { root });
    mirror = commandFiles(COMMAND, { root, tree: 'claude' });
  } catch (err) {
    return [err.message];
  }
  const names = (files) => files.map((f) => path.basename(f)).join();
  if (names(source) !== names(mirror)) return ['the two trees index different files'];
  return source
    .map((file, i) => [file, mirror[i]])
    .slice(1) // the core is commands/, paired by runtime-integrity
    .filter(([a, b]) => !fs.readFileSync(a).equals(fs.readFileSync(b)))
    .map(([a]) => `${path.basename(a)} differs between the two trees`);
}

// `implement-trd §8.1a`, with an optional ".md" and closing backtick (a leading "/" or
// backtick needs no matching). \s+ also catches a citation wrapped across two lines.
const CITATION = /implement-trd(?:\.md)?`?\s+§(\d+(?:\.\d+)?[a-z]?)/g;

function markdownAndJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : markdownAndJs(full);
    return /\.(md|js)$/.test(entry.name) ? [full] : [];
  });
}

/** Every citation under packages/core, as { file, number }. */
function citations(root) {
  return markdownAndJs(path.join(root, 'packages', 'core')).flatMap((file) =>
    [...read(file).matchAll(CITATION)].map((m) => ({
      file: path.relative(root, file),
      number: m[1],
    }))
  );
}

/** (b) Each cited number is listed in the core's index and is a heading somewhere. */
function citationProblems(root) {
  const files = commandFiles(COMMAND, { root });
  const index = read(files[0]).split(/^## Step files$/m)[1].split(/^## /m)[0];
  const text = files.map(read).join('\n');

  const resolves = (number) => {
    const escaped = number.replace('.', '\\.');
    // A bare §8 is the step itself. The lookahead keeps §3.6 from matching §3.6a
    // and Step 1 from matching Step 10.
    const isStep = /^\d+$/.test(number);
    const listed = isStep ? `Step ${escaped}` : `§${escaped}`;
    const heading = isStep ? `^## Step ${escaped}:` : `^### ${escaped} `;
    return (
      new RegExp(`${listed}(?![0-9a-z]|\\.[0-9])`).test(index) &&
      new RegExp(heading, 'm').test(text)
    );
  };

  return citations(root)
    .filter(({ number }) => !resolves(number))
    .map(({ file, number }) => `${file} cites §${number}, which does not resolve`);
}

/** A temporary root holding the command and its step files in both trees. */
function copyOfSplitCommand() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'implement-trd-split-'));
  for (const tree of ['packages', 'claude']) {
    for (const file of commandFiles(COMMAND, { tree })) {
      const target = path.join(root, path.relative(REPO, file));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(file, target);
    }
  }
  return root;
}

const copies = [];
const scratch = () => {
  const root = copyOfSplitCommand();
  copies.push(root);
  return root;
};
afterAll(() => copies.forEach((root) => fs.rmSync(root, { recursive: true, force: true })));

describe('implement-trd step files are in both trees', () => {
  test('every indexed file exists in both trees and is byte-identical', () => {
    expect(commandFiles(COMMAND).length).toBeGreaterThan(1);
    expect(mirrorProblems(REPO)).toEqual([]);
  });

  test.each(['packages/core', '.claude'])('fails when a file is deleted from %s', (tree) => {
    const root = scratch();
    const name = path.basename(commandFiles(COMMAND, { root })[1]);
    fs.rmSync(path.join(root, tree, 'contracts', name));
    expect(mirrorProblems(root).join()).toContain(name);
  });

  test('fails when the two copies differ', () => {
    const root = scratch();
    const file = commandFiles(COMMAND, { root, tree: 'claude' })[1];
    fs.appendFileSync(file, 'drift\n');
    expect(mirrorProblems(root)).toEqual([`${path.basename(file)} differs between the two trees`]);
  });
});

describe('citations of implement-trd sections resolve', () => {
  // Built by concatenation: a literal one would be picked up by the real-tree scan.
  const cite = (form, number) => `See ${form}${number} and follow it.\n`;
  const fixture = (root, text) =>
    fs.writeFileSync(path.join(root, 'packages/core/commands/fixture.md'), text);

  test('every citation under packages/core resolves', () => {
    expect(citations(REPO).length).toBeGreaterThan(0);
    expect(citationProblems(REPO)).toEqual([]);
  });

  test.each(['implement-trd §', 'implement-trd.md §', '/implement-trd §', '`/implement-trd` §', '`implement-trd` §'])(
    'the form "%s" is read and a real section resolves',
    (form) => {
      const root = scratch();
      fixture(root, cite(form, '3.6a'));
      expect(citations(root).map((c) => c.number)).toContain('3.6a');
      expect(citationProblems(root)).toEqual([]);
    }
  );

  test.each(['9.9', '11', '3.6b'])('fails on a citation of a missing section %s', (number) => {
    const root = scratch();
    fixture(root, cite('implement-trd §', number));
    expect(citationProblems(root)).toEqual([
      `packages/core/commands/fixture.md cites §${number}, which does not resolve`,
    ]);
  });
});
