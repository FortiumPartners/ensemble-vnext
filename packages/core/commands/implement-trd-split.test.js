'use strict';
// SPLIT-B005 (docs/TRD/split-implement-trd-core-and-steps.md, D12): the two failures
// reading the core cannot catch. (a) a step file missing from, or differing between,
// packages/core/contracts and .claude/contracts; (b) a citation of a section of
// /implement-trd, from anywhere under packages/core, that no longer lands.
// Each check takes a root so its failure can be shown on a temporary copy.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles, commandText } = require('../../../test/helpers/command-text');
const { maskFencedLines } = require('../lib/trd-parser');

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

// `implement-trd §8.1a` or `implement-trd Step 8.2`, with an optional ".md", closing
// backtick and possessive (a leading "/" or backtick needs no matching). \s+ also catches a
// citation wrapped across two lines.
const CITATION = /implement-trd(?:\.md)?`?(?:'s)?\s+(?:§|Step )(\d+(?:\.\d+)?[a-z]?)/g;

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

/** The core's step index, one { sections, file } per table row. */
function indexRows(root) {
  const [core] = commandFiles(COMMAND, { root });
  return read(core)
    .split('\n')
    .map((line) => line.match(/^\|([^|]*)\|\s*`\.claude\/contracts\/([\w-]+\.md)`\s*\|/))
    .filter(Boolean)
    .map(([, sections, file]) => ({ sections, file }));
}

/** A step file's text with fenced blocks masked, so a quoted heading does not count. */
const stepText = (root, name) =>
  maskFencedLines(read(path.join(root, 'packages/core/contracts', name)).split('\n')).join('\n');

/**
 * (b) Each cited number is listed in the Sections cell of an index row, and is a heading in
 * that row's file: a session sent to a section opens the file of the row that lists it.
 */
function citationProblems(root) {
  const rows = indexRows(root);

  const resolves = (number) => {
    const escaped = number.replace('.', '\\.');
    // A bare §8 is the step itself. The lookahead keeps §3.6 from matching §3.6a
    // and Step 1 from matching Step 10.
    const isStep = /^\d+$/.test(number);
    const listed = new RegExp(
      isStep ? `^\\s*Step ${escaped}(?![0-9])` : `§${escaped}(?![0-9a-z]|\\.[0-9])`
    );
    const heading = new RegExp(isStep ? `^## Step ${escaped}:` : `^### ${escaped} `, 'm');
    return rows
      .filter(({ sections }) => listed.test(sections))
      .some(({ file }) => heading.test(stepText(root, file)));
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

  test.each([
    'implement-trd §', 'implement-trd.md §', '/implement-trd §', '`/implement-trd` §',
    '`implement-trd` §', 'implement-trd Step ', "`/implement-trd`'s §",
  ])(
    'the form "%s" is read and a real section resolves',
    (form) => {
      const root = scratch();
      fixture(root, cite(form, '3.6a'));
      expect(citations(root).map((c) => c.number)).toContain('3.6a');
      expect(citationProblems(root)).toEqual([]);
    }
  );

  test('fails when a cited number is dropped from the Sections column but still named in prose', () => {
    const root = scratch();
    const [core] = commandFiles(COMMAND, { root });
    const before = read(core);
    const after = before.replace('§8.1, §8.1a, §8.1b', '§8.1, §8.1b');
    expect(after).not.toBe(before);
    expect(after).toContain('§8.1a'); // rule 2 still names it
    fs.writeFileSync(core, after);
    fixture(root, cite('implement-trd §', '8.1a'));
    expect(citationProblems(root)).toContain(
      'packages/core/commands/fixture.md cites §8.1a, which does not resolve'
    );
  });

  test.each(['9.9', '11', '3.6b'])('fails on a citation of a missing section %s', (number) => {
    const root = scratch();
    fixture(root, cite('implement-trd §', number));
    expect(citationProblems(root)).toEqual([
      `packages/core/commands/fixture.md cites §${number}, which does not resolve`,
    ]);
  });
});

describe('the step index matches the step files', () => {
  const rows = indexRows(REPO);
  const numbers = (text, re) => [...text.matchAll(re)].map((m) => m[1]).sort();

  test('has a row for every step file', () => {
    expect(rows.map((r) => r.file)).toEqual(
      commandFiles(COMMAND).slice(1).map((f) => path.basename(f))
    );
  });

  test.each(['packages/core', '.claude'])('no step file in %s/contracts is left out of it', (tree) => {
    const onDisk = fs
      .readdirSync(path.join(REPO, tree, 'contracts'))
      .filter((f) => f.startsWith(`${COMMAND}-`) && f.endsWith('.md'));
    expect(onDisk.sort()).toEqual(rows.map((r) => r.file).sort());
  });

  test.each(rows.map((r) => [r.file, r.sections]))(
    '%s holds exactly the numbered sections its row lists',
    (file, sections) => {
      expect(numbers(stepText(REPO, file), /^### (\d+\.\d+[a-z]?) /gm)).toEqual(
        numbers(sections, /§(\d+\.\d+[a-z]?)/g)
      );
    }
  );
});

test('no step file relies on $ARGUMENTS, which is substituted only in the command file', () => {
  const carrying = commandFiles(COMMAND).slice(1).filter((f) => read(f).includes('$ARGUMENTS'));
  expect(carrying.map((f) => path.basename(f))).toEqual([]);
});

// The reading rules live only in the core's prose (O8, O9): the wording is the behaviour.
describe('the core tells the session how to read the step files', () => {
  const core = read(commandFiles(COMMAND)[0]).replace(/\s+/g, ' ');

  test.each([
    ['Read tool only, one at a time, at its step',
      'Open a step file only with the Read tool, never `cat` or another shell command, one file at a time, and only when its step first starts in this run: never ahead of that step or its Read when.'],
    ['no acting from memory', 'Do not act on a step from memory of its file.'],
    ['re-read only after a compaction', 'A file already read is read again only after a compaction'],
    ['a cited section opens whatever Read when says', "opens the file of the row that lists the cited number, whatever that row's Read when says."],
    ['missing file under --chained', '[STATUS: /implement-trd] RETURN → STUCK: cannot read <file>'],
    ['missing file otherwise', '═══ COMMAND STUCK: /implement-trd ═══` with a `Reason:` naming the file'],
    ['session log first', 're-read `.trd-state/<feature>/session-log.md`'],
    ['current step comes from implement.json', 'Read `.trd-state/<feature>/implement.json`; the first line that matches decides.'],
    ['no state file', '1. No `implement.json`: Step 1.'],
    ['interrupted verification', '`outcome` of `null`: Step 8, at §8.2.'],
    ['start file', "3. Every task `pending` and no checkpoint (Step 1.0's start file): Step 1."],
    ['unfinished tasks', 'neither `success` nor `deferred`: Step 3 from §3.1, then Step 4 at `phase_cursor`.'],
    ['review or audit unproven', '5. Step 7 not proven done in this run: Step 7.'],
    ['verification unfinished', 'is missing or has `outcome: null`: Step 8.'],
    ['otherwise', '7. Otherwise: Step 9.'],
  ])('%s', (_name, sentence) => {
    expect(core).toContain(sentence);
  });

  const READ_WHEN = {
    '1-preflight': /^always$/,
    '2-resume-flags': /^only with --reset-state, --reconcile, --resume or --continue$/,
    '2-state-check': /^always$/,
    '3-parse': /^always$/,
    '3-beads': /^only with ensemble\.beads on /,
    '3-delegation': /^always$/,
    '3-derive': /^unless --chained\. Under --no-verify, read it /,
    '3-environment': /^unless --chained \(--no-verify does not skip §3\.6a/,
    '3-chained': /^only with --chained /,
    '4-phase-loop': /^always$/,
    '5-checkpoint': /^always, when Step 4 starts$/,
    '6-state': /^always \(read at §2\.3/,
    '7-review-audit': /^always$/,
    '8-verify-intro': /^always$/,
    '8-verify': /^unless --no-verify or --chained$/,
    '9-completion': /^always$/,
    '10-stuck-errors': /^always: when Step 4 starts, or at the first failure or STUCK condition/,
  };
  const readWhen = read(commandFiles(COMMAND)[0])
    .split('\n')
    .map((l) => l.match(/`\.claude\/contracts\/implement-trd-([\w-]+)\.md`\s*\|\s*(.*?)\s*\|$/))
    .filter(Boolean)
    .map(([, name, when]) => [name, when]);

  test('every step file has an expected Read when', () => {
    expect(readWhen.map(([name]) => name)).toEqual(Object.keys(READ_WHEN));
  });

  test.each(readWhen)('%s is read when the flags and settings call for it', (name, when) => {
    expect(when).toMatch(READ_WHEN[name]);
  });

  test('Step 8 re-reads §3.6, which §8.1 needs to re-derive a missing definition', () => {
    const row = core.match(/\| Step 8 \|([^|]*)\|/);
    expect(row).not.toBeNull();
    expect(row[1]).toContain('`3-derive`');
  });
});

describe('retired passages left the command for the rules history (O10)', () => {
  const command = commandText(COMMAND);
  const history = read(path.join(REPO, 'docs/rules-history/implement-trd.md'));

  test.each([
    '7.1 Feature-scale hardening pass',
    '**`reviewPrompt` — REMOVED',
    'kept for the reasoning',
    'On the retired session-coordination map',
  ])('%s', (passage) => {
    expect(command).not.toContain(passage);
    expect(history).toContain(passage);
  });
});
