'use strict';
// SVA-B005 (docs/TRD/split-verify-build-and-audit-build.md, D12 c, 3.7): what the split of
// /verify-build must keep true beyond what reading its core can catch. The two checks every
// split command shares (both trees byte-identical, the index equals the files on disk) live
// in implement-trd-split.test.js; the rest is this command's own. Each check takes a root so
// its failure can be shown on a temporary copy or an in-test fixture.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles, commandText, stepIndex } = require('../../../test/helpers/command-text');
const { maskFencedLines } = require('../lib/trd-parser');

const REPO = path.resolve(__dirname, '../../..');
const NAME = 'verify-build';
const read = (p) => fs.readFileSync(p, 'utf8');
const squash = (text) => text.replace(/\s+/g, ' ');

/** A step file's text with fenced blocks masked, so a quoted heading does not count. */
const stepText = (root, file) =>
  maskFencedLines(read(path.join(root, 'packages/core/contracts', file)).split('\n')).join('\n');

// ---------------------------------------------------------------- scratch copies

/** A temporary root holding the command and its step files in both trees. */
function copyOfSplitCommand() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${NAME}-split-`));
  for (const tree of ['packages', 'claude']) {
    for (const file of commandFiles(NAME, { tree })) {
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

/** Replace `before` with `after` once in a scratch root's core; the edit must have changed it. */
function editCore(root, before, after) {
  const core = path.join(root, 'packages/core/commands', `${NAME}.md`);
  const text = read(core);
  expect(text).toContain(before);
  fs.writeFileSync(core, text.replace(before, () => after));
}

// ---------------------------------------------------------------- (2) Read when

const READ_WHEN = {
  '1-resolve': /^always, when Step 1 starts$/,
  '2-preflight-inputs': /^always$/,
  '3-derive': /^only when step 3 finds no success definition at the run's definition path, or the input is a sweep file/,
  '3-checks-lanes': /^always$/,
  '4-dispatch': /^always$/,
  '5-report': /^always$/,
  'readout': /^at the end of the run, unless `--chained` is honoured$/,
  'chained': /^only when `--chained` is honoured /,
  'criteria': /^only with `--criteria` on a TRD; /,
  'fix-flags': /^always, before Step 1 /,
  'no-fix': /^only when `--no-fix` is passed; /,
  'fix-loop': /^only when the fix loop runs: a plan in force /,
};

/** The rows whose file or Read when differs from READ_WHEN, in order. */
function readWhenProblems(root) {
  const rows = stepIndex(NAME, { root });
  const files = rows.map((r) => r.file.slice(NAME.length + 1, -'.md'.length));
  if (files.join() !== Object.keys(READ_WHEN).join()) return [`rows are ${files.join()}`];
  return rows
    .filter((r, i) => !READ_WHEN[files[i]].test(r.readWhen))
    .map((r) => `${r.file}: Read when is ${r.readWhen}`);
}

// ---------------------------------------------------------------- (3) headings, (9) numbered names

/** The names a row's Sections cell offers: cut at commas, then at the first ": ". */
function entries(cell) {
  return cell
    .split(',')
    .flatMap((part) => {
      const text = part.replace(/`/g, '').trim();
      const at = text.indexOf(': ');
      return at === -1 ? [text] : [text.slice(0, at).trim(), text.slice(at + 2).trim()];
    })
    .filter(Boolean);
}

/** Every ## or ### heading of a step file that its row's Sections cell does not name. */
function headingProblems(root) {
  return stepIndex(NAME, { root }).flatMap(({ file, sections }) => {
    const named = entries(sections);
    return stepText(root, file)
      .split('\n')
      .filter((line) => /^#{2,3} /.test(line))
      .map((line) => line.replace(/^#+\s+/, '').replace(/`/g, ''))
      .filter((title) => {
        const number = title.match(/^(\d+[a-z]?)\./);
        return !named.some(
          (entry) => title.includes(entry) || (number && entry.toLowerCase() === `step ${number[1]}`)
        );
      })
      .map((title) => `${file}: "${title}" is not named in its row`);
  });
}

/** A step number in a Sections cell: "Step 3b", "step 4"; never "steps 1 to 4" or "Step 10". */
const listsStep = (sections, id) =>
  new RegExp(`(^|[^A-Za-z0-9])step ${id}(?![0-9a-z])`, 'i').test(sections);

/** A file named <name>-<n>-... must list Step <n> (or Step <n>b) in its row (D2). */
function numberedNameProblems(root) {
  return stepIndex(NAME, { root }).flatMap(({ file, sections }) => {
    const number = file.match(new RegExp(`^${NAME}-(\\d+)-`));
    return number && !listsStep(sections, `${number[1]}[a-z]?`)
      ? [`${file} carries ${number[1]} but its row lists no Step ${number[1]}`]
      : [];
  });
}

// ---------------------------------------------------------------- (3b) rows name only what the file holds

/**
 * The reverse of headingProblems: every name a row's Sections cell offers is in its file.
 * A name before ": " groups names that sit in other files (a parent heading), so it is looked
 * for in the whole command; "its steps 1 to 4" describes a file and is not a name; "a; b"
 * is two names (one heading that holds a comma is cut there). A "Step 3b" is a numbered
 * heading or a bold "3b." line.
 */
function phantomEntryProblems(root) {
  const flat = (text) => text.replace(/`/g, '').toLowerCase();
  const whole = flat(commandText(NAME, { root }));
  return stepIndex(NAME, { root }).flatMap(({ file, sections }) => {
    const text = flat(read(path.join(root, 'packages/core/contracts', file)));
    const missing = [];
    for (const part of sections.split(',')) {
      const at = part.indexOf(': ');
      const groups = at === -1 ? [] : [part.slice(0, at)];
      const names = (at === -1 ? part : part.slice(at + 2)).split(/;\s*/);
      const check = (name, where) => {
        const wanted = flat(name).trim();
        const step = wanted.match(/^step (\d+[a-z]?)$/);
        const found =
          !wanted ||
          wanted.startsWith('its ') ||
          where.includes(wanted) ||
          (step && new RegExp(`(^|\\n)[#*\\s]*${step[1]}\\.`).test(where));
        if (!found) missing.push(`${file}: its row names "${name.replace(/`/g, '').trim()}", which the file does not hold`);
      };
      groups.forEach((name) => check(name, whole));
      names.forEach((name) => check(name, text));
    }
    return missing;
  });
}

// ---------------------------------------------------------------- (4) what the core keeps

function sectionRange(text, heading) {
  const raw = text.split('\n');
  const masked = maskFencedLines(raw);
  const start = masked.indexOf(heading);
  if (start === -1) return null;
  const end = masked.findIndex((line, i) => i > start && line.startsWith('## '));
  const offset = (n) => raw.slice(0, n).join('\n').length + (n ? 1 : 0);
  return [offset(start), offset(end === -1 ? raw.length : end)];
}

// Each entry is [the heading it sits under, text that must be there].
const CORE_KEEPS = {
  'the argument parsing': [
    '## User Input',
    [
      '```text\n$ARGUMENTS\n```',
      '`--publish` is a standalone flag token: strip it before reading the path.',
      '`--chained` is **for callers only**',
      '`--criteria <ids>` (also for callers; D13)',
    ],
  ],
  'Output discipline': [
    '## Output discipline (see `.claude/rules/command-status.md`)',
    [
      '**Under `--chained` (a sweep file, or a TRD with `--criteria`) none of the rest of this section',
      '═══ COMMAND COMPLETE: /verify-build ═══',
      '═══ COMMAND STUCK: /verify-build ═══',
      '.claude/hooks/notify-complete.sh "verify-build" "complete"',
    ],
  ],
  'the Artifact link section': [
    '### Artifact link (see `command-completion.md`)',
    [
      'node .claude/lib/artifacts.js publish --kind verification-report',
      '**Then write the records to the ref, once**',
      'Emit the link ABOVE the banner.',
    ],
  ],
  'Autonomous-execution discipline': [
    '## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)',
    [
      'Runs autonomously from invocation to the banner.',
      '**Under `--chained` and under the fix loop it asks the owner no questions from start to',
    ],
  ],
};

/** The names of the CORE_KEEPS entries the core file, read alone, no longer holds. */
function coreProblems(root) {
  const core = read(commandFiles(NAME, { root })[0]);
  return Object.entries(CORE_KEEPS)
    .filter(([, [heading, texts]]) => {
      const range = sectionRange(core, heading);
      const section = range ? core.slice(...range) : '';
      return !texts.every((text) => section.includes(text));
    })
    .map(([name]) => name);
}

// ---------------------------------------------------------------- (7) reference pages

/** Step files a docs/reference page names that the index does not list. */
function unindexedReferences(root) {
  const dir = path.join(root, 'docs/reference');
  if (!fs.existsSync(dir)) return [];
  const indexed = stepIndex(NAME, { root }).map((r) => r.file);
  const named = new RegExp(`contracts/(${NAME}-[\\w-]+\\.md)`, 'g');
  return fs
    .readdirSync(dir)
    .flatMap((f) => [...read(path.join(dir, f)).matchAll(named)].map((m) => [f, m[1]]))
    .filter(([, file]) => !indexed.includes(file))
    .map(([page, file]) => `${page} names ${file}, which the index does not list`);
}

// ---------------------------------------------------------------- (8) citations

function filesUnder(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : filesUnder(full);
    return /\.(md|js|sh)$/.test(entry.name) ? [full] : [];
  });
}

// `<name> §4`, `/<name>` step 3b`, `<name>.md Step 4`, with an optional closing backtick and
// possessive. \s+ also catches a citation wrapped across two lines; "1a.1" is read as "1a".
const CITATION = new RegExp(`${NAME}(?:\\.md)?\`?(?:'s)?\\s+(?:§|[Ss]tep\\s)(\\d+[a-z]?)`, 'g');

/** Every citation of this command under packages/core and test/smoke, as { file, id }. */
function citations(root) {
  return [path.join(root, 'packages', 'core'), path.join(root, 'test', 'smoke')]
    .flatMap(filesUnder)
    .flatMap((file) =>
      [...read(file).matchAll(CITATION)].map((m) => ({ file: path.relative(root, file), id: m[1] }))
    );
}

/**
 * A cited step resolves when a row's Sections cell lists it.
 * More than one row may list it: the fix loop's own steps 0 to 6 sit beside Steps 1 to 5, and a
 * bare step 6 means the fix loop's.
 */
function citationProblems(root) {
  const rows = stepIndex(NAME, { root });
  return citations(root)
    .filter(({ id }) => {
      const listing = rows.filter(({ sections }) => listsStep(sections, id)).length;
      return listing === 0;
    })
    .map(({ file, id }) => `${file} cites step ${id}, which does not resolve`);
}

// ================================================================ the tests

describe(`${NAME}: the core tells the session how to read the step files`, () => {
  const core = squash(read(commandFiles(NAME)[0]));

  test.each([
  [
    'Read tool only, one at a time, at its step',
    'Open a step file only with the Read tool, never `cat` or another shell command, one file at a time, and only when its step first starts in this run: never ahead of that step or its Read when.',
  ],
  [
    'no acting from memory',
    'Do not act on a step from memory of its file.',
  ],
  [
    're-read only after a compaction',
    'A file already read is read again only after a compaction (rule 3).',
  ],
  [
    'Read when is this run only',
    '**Read when** governs only this command\'s own run, with its own flags and settings.',
  ],
  [
    'a cited section opens whatever Read when says',
    'opens the file of the row that lists that section or number, whatever that row\'s Read when says.',
  ],
  [
    'rule 3',
    '3. After a compaction, follow **Re-reading after a compaction**, below, before acting.',
  ],
  [
    'missing file is STUCK',
    '4. A step file that cannot be read is a STUCK condition naming the file.',
  ],
  [
    'missing file under --chained',
    '[STATUS: /verify-build] RETURN → STUCK: cannot read <file>`',
  ],
  [
    'missing file otherwise',
    '═══ COMMAND STUCK: /verify-build ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`, then `notify-complete.sh "verify-build" "stuck"`.',
  ],
  [
    'unreadable on re-read',
    'A step file that cannot be read is STUCK (rule 4); never carry on from memory.',
  ],
  ['the rule is for compaction only', 'This applies after a compaction only'],
  [
    'state is never repaired here',
    'Nothing here writes anything or repairs state, and every line is tied to the current run: a file an earlier run left behind never places the session.',
  ],
  [
    'every number goes through the index',
    'Every `Step` number and section name this command cites is found through this table.',
  ],
  ['no state is written to find the step', 'The first\nline that matches decides.'],
  [
    'a call in flight is never dispatched twice',
    '1. This session has a `verify-functional` Workflow call that has not returned: wait for it, and never dispatch it a second time.',
  ],
  [
    'the state file is this run\'s only when newer than start',
    '**The state file\nis this run\'s** only when the last entry has `outcome: null` and the file was modified after that\nentry\'s `started_at`',
  ],
  [
    'the fix loop round',
    '2. The fix loop runs in this run and `functional_verification.fix.stopped` is `false`: the fix\n   loop, in the round after the last `fix.rounds` entry (round 0 when there is none)',
  ],
  [
    'the fix loop step 6',
    '3. The fix loop runs, `fix.stopped` is `true` and the last entry has `outcome: null`: the fix\n   loop\'s step 6.',
  ],
  [
    'outcome set means Step 5',
    '4. The state file is this run\'s and has an outcome: Step 5 (the workflow returned; `finish` has not\n   run).',
  ],
  [
    'start ran, the call was not made',
    '`start` ran and the call was never made.',
  ],
  [
    'start is never run twice',
    'without running `start` again, which would close this run\'s entry as `abandoned` and count a second run.',
  ],
  ['otherwise Step 1', '6. Otherwise: Step 1.'],
  [
    'a --resume run begins at Step 1',
    'This applies after a compaction only; a run started with `--resume` begins at Step 1.',
  ],
  [
    'a run that had already finished is not re-run or counted twice',
    'where this run had already finished, step 1a reads no change since its report and takes scope `none`, so nothing is re-run or counted twice.',
  ],
  [
    're-read list: the files this run\'s flags pulled in',
    '(2) re-read every file this run\'s flags and inputs pulled in: `fix-flags` always; `chained`, `criteria`, `no-fix` and `fix-loop` when their Read when holds; `3-derive` when the input is a sweep file, for the sweep\'s dispatch values in Step 4 and its evidence copy after Step 5;',
  ],
  [
    'a run start never counts falls to Step 1',
    'A run `start` never counts (a sweep file, `--criteria`) has no entry of its own, so lines 4 and 5 never match it.',
  ],
])('%s', (_name, sentence) => {
    expect(core).toContain(squash(sentence));
  });

  test.each([
  ['Step 1', '| Step 1 | `1-resolve` | |'],
  [
    'Step 2 or 3',
    '| Step 2 or 3 | `2-preflight-inputs`, and `3-derive` when its Read when holds | |',
  ],
  [
    'Step 3b or 3c',
    '| Step 3b or 3c | `3-checks-lanes`, `2-preflight-inputs` | step 3\'s input list |',
  ],
  [
    'Step 4',
    '| Step 4 | `4-dispatch`, `3-checks-lanes`, `2-preflight-inputs` | the 35 fields come from steps 3 to 3c |',
  ],
  ['Step 5', '| Step 5 | `5-report` | |'],
  [
    'the fix loop',
    '| the fix loop | `fix-loop`, `2-preflight-inputs`, `3-checks-lanes`, `4-dispatch`, `5-report` |',
  ],
])('after a compaction, %s re-reads exactly its files', (_step, row) => {
    expect(core).toContain(row);
  });
});

describe(`${NAME}: each step file is read when its flags and settings call for it`, () => {
  test('the rows are the step files in order, each with its Read when', () => {
    expect(readWhenProblems(REPO)).toEqual([]);
  });

  test('fails when a row\'s Read when changes', () => {
    const root = scratch();
    editCore(root, 'only with `--criteria` on a TRD', 'always');
    expect(readWhenProblems(root)).toHaveLength(1);
  });

  test('fails when a file leaves the index', () => {
    const root = scratch();
    const lines = read(commandFiles(NAME, { root })[0]).split('\n');
    const at = lines.findIndex((l) => l.includes(`contracts/${NAME}-${Object.keys(READ_WHEN)[0]}.md`));
    fs.writeFileSync(commandFiles(NAME, { root })[0], lines.filter((_, i) => i !== at).join('\n'));
    expect(readWhenProblems(root)).toHaveLength(1);
  });
});

describe(`${NAME}: every step-file heading is named in its row`, () => {
  test('on the split tree', () => {
    expect(headingProblems(REPO)).toEqual([]);
  });

  test('fails when a row stops naming a heading', () => {
    const root = scratch();
    editCore(root, 'Record the success definition, Step 3b, Step 3c', 'Record the success definition, Step 3b');
    expect(headingProblems(root)).toEqual(['verify-build-3-checks-lanes.md: "3c. Resolve criteria to environments and lanes" is not named in its row']);
  });
});

describe(`${NAME}: every name in a row is held by its file`, () => {
  test('on the split tree', () => {
    expect(phantomEntryProblems(REPO)).toEqual([]);
  });

  test('fails when a row names a section its file does not hold', () => {
    const root = scratch();
    editCore(root, "Record the success definition, Step 3b", "Record the success definition, Invented heading, Step 3b");
    expect(phantomEntryProblems(root)).toEqual([
      `${NAME}-3-checks-lanes.md: its row names "Invented heading", which the file does not hold`,
    ]);
  });

  test('fails when a row names a step its file does not hold', () => {
    const root = scratch();
    editCore(root, "Step 5 | `.claude/contracts/verify-build-5-report.md", "Step 5, Step 8 | `.claude/contracts/verify-build-5-report.md");
    expect(phantomEntryProblems(root)).toEqual([
      `${NAME}-5-report.md: its row names "Step 8", which the file does not hold`,
    ]);
  });
});

describe(`${NAME}: the every-step rules and argument parsing stay in the core file`, () => {
  test('the core, read alone, holds all of them', () => {
    expect(coreProblems(REPO)).toEqual([]);
  });

  // Moved to a step file, the joined text still holds the text; only the core check notices.
  test.each(Object.entries(CORE_KEEPS))('fails when %s moves to a step file', (name, [, texts]) => {
    const root = scratch();
    const [core, step] = commandFiles(NAME, { root });
    for (const moved of texts) {
      expect(read(core)).toContain(moved);
      fs.writeFileSync(core, read(core).split(moved).join(''));
      fs.appendFileSync(step, `\n${moved}\n`);
    }
    for (const moved of texts) expect(commandText(NAME, { root })).toContain(moved);
    expect(coreProblems(root)).toContain(name);
  });

  test.each(Object.entries(CORE_KEEPS).map(([name, [heading]]) => [name, heading]))(
    'fails when the core loses the heading of %s',
    (name, heading) => {
      const root = scratch();
      editCore(root, `${heading}\n`, '');
      expect(coreProblems(root)).toContain(name);
    }
  );
});

test('the frontmatter is the one the command had before the split', () => {
  expect(read(commandFiles(NAME)[0]).split('\n').slice(0, 7)).toEqual([
  '---',
  'name: verify-build',
  'description: Run the functional verification loop on its own — does the delivered software do what the PRD says, checked with artifacts',
  'version: 1.0.0',
  'argument-hint: "[trd-path] [--resume] [--cap N] [--no-fix] [--fix [plan-path]] [--criteria <ids>] [--publish] [--chained]"',
  'category: verification',
  '---',
]);
});

describe(`${NAME}: retired passages left the command for the rules history`, () => {
  const command = squash(commandText(NAME));
  const history = squash(read(path.join(REPO, `docs/rules-history/${NAME}.md`)));

  test.each([
  'The loop is the same loop — one `Workflow(verify-functional, …)` call',
  'a subtle path to rely on for the ordinary act of "verify what is already built."',
  '**Reported from the field, 2026-08-23.** A run of `/implement-trd` with `--no-verify` was',
  'citing Step 8\'s reasoning. The reasoning was inherited without checking whether its premises',
  '- You **fixed something by hand** — a credential, a config, the environment — and want to',
  'Running `/implement-trd --verify --resume` (the EXPLICIT flag, not the now-default behaviour)',
])('%s', (passage) => {
    expect(command).not.toContain(squash(passage));
    expect(history).toContain(squash(passage));
  });
});

describe(`${NAME}: reference pages name only step files that exist`, () => {
  test('on the split tree', () => {
    expect(unindexedReferences(REPO)).toEqual([]);
  });

  test('fails on a page naming a step file the index does not list', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'docs/reference/fixture.md'),
      `See \`.claude/contracts/${NAME}-gone.md\`.\n`
    );
    expect(unindexedReferences(root)).toEqual([
      `fixture.md names ${NAME}-gone.md, which the index does not list`,
    ]);
  });
});

describe(`citations of ${NAME} steps resolve`, () => {
  // Built by concatenation: a literal one would be picked up by the real-tree scan.
  const cite = (form, id) => `See ${form}${id} and follow it.\n`;
  const fixture = (root, text) =>
    fs.writeFileSync(path.join(root, 'packages/core/commands/fixture.md'), text);
  const unresolved = (id) => [`packages/core/commands/fixture.md cites step ${id}, which does not resolve`];

  test('every citation under packages/core and test/smoke resolves', () => {
    expect(citations(REPO).length).toBeGreaterThan(0);
    expect(citationProblems(REPO)).toEqual([]);
  });

  test.each([
    `${NAME} §`, `${NAME}.md §`, `/${NAME} §`, `\`/${NAME}\` §`, `\`${NAME}\` §`,
    `${NAME} Step `, `${NAME} step `, `\`/${NAME}\`'s step `,
  ])('the form "%s" is read and a real step resolves', (form) => {
    const root = scratch();
    fixture(root, cite(form, '3a'));
    expect(citations(root).map((c) => c.id)).toContain('3a');
    expect(citationProblems(root)).toEqual([]);
  });

  test('a citation wrapped across two lines is read', () => {
    const root = scratch();
    fixture(root, `See ${NAME}\n  step 3a and follow it.\n`);
    expect(citations(root).map((c) => c.id)).toContain('3a');
  });

  test.each(['1', '1a', '2', '3', '3a', '3b', '3c', '4', '5', '6'])('step %s resolves', (id) => {
    const root = scratch();
    fixture(root, cite(`${NAME} step `, id));
    expect(citationProblems(root)).toEqual([]);
  });

  test.each(['9', '12'])('fails on a citation of a missing step %s', (id) => {
    const root = scratch();
    fixture(root, cite(`${NAME} step `, id));
    expect(citationProblems(root)).toEqual(unresolved(id));
  });

  test('a citation in a .js file under a subfolder is read too', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'packages/core/lib'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages/core/lib/fixture.js'), `// ${cite(`${NAME} §`, '9')}`);
    expect(citationProblems(root)).toEqual([
      `packages/core/lib/fixture.js cites step 9, which does not resolve`,
    ]);
  });

  test('a citation in a smoke script is read too', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'test/smoke/scenarios'), { recursive: true });
    fs.writeFileSync(path.join(root, 'test/smoke/scenarios/fixture.sh'), `# ${cite(`${NAME} §`, '9')}`);
    expect(citationProblems(root)).toEqual([
      `test/smoke/scenarios/fixture.sh cites step 9, which does not resolve`,
    ]);
  });

  test('"step 1a.1" is read as step 1a', () => {
    const root = scratch();
    fixture(root, cite(`${NAME} step `, '1a.1'));
    expect(citations(root).map((c) => c.id)).toEqual(['1a']);
    expect(citationProblems(root)).toEqual([]);
  });

  test('fails when no row lists a step any more', () => {
    const root = scratch();
    editCore(root, '| Step 3a |', '| Step 3x |');
    fixture(root, cite(`${NAME} §`, '3a'));
    expect(citationProblems(root)).toEqual(unresolved('3a'));
  });
});

describe(`${NAME}: a file name's number is a step number the row lists`, () => {
  test('on the split tree', () => {
    expect(numberedNameProblems(REPO)).toEqual([]);
  });

  test('fails when a step file is renamed to carry a number its row does not list', () => {
    const root = scratch();
    const from = `${NAME}-5-report.md`;
    const to = `${NAME}-7-report.md`;
    for (const tree of ['packages/core', '.claude']) {
      fs.renameSync(path.join(root, tree, 'contracts', from), path.join(root, tree, 'contracts', to));
    }
    editCore(root, `contracts/${from}`, `contracts/${to}`);
    expect(numberedNameProblems(root)).toEqual([`${to} carries 7 but its row lists no Step 7`]);
  });
});

describe(`${NAME}: the reference docs describe the step files`, () => {
  const page = (f) => squash(read(path.join(REPO, 'docs/reference', f)));
  const verification = page('verification.md');
  test.each([
    ['the index is the only list', '**The index is the only list of the step files**'],
    ['the re-read rule', '**The re-read rule:** after a compaction only the core comes back'],
    ['the step to find after a compaction', 'core\'s "Finding the current step after a compaction"'],
    ['a missing step file is STUCK', 'A missing step file stops the run as STUCK'],
    ['where retired history went', '[`docs/rules-history/verify-build.md`](../rules-history/verify-build.md)'],
  ])('verification.md says %s', (_what, text) => {
    expect(verification).toContain(text);
  });

  test('the history page it links exists', () => {
    expect(fs.existsSync(path.join(REPO, 'docs/rules-history/verify-build.md'))).toBe(true);
  });

  // Each reference page cites a step file with the section it means: `contracts/verify-build-x.md`
  // "Quoted heading", Step 2, §3c, 3a. Only the file's existence was checked, so a heading
  // renamed or a step renumbered in a step file left the page pointing at nothing.
  const CITED = /contracts\/(verify-build-[\w-]+\.md)`?(?: (?:(?:[Ss]teps? |§)(\d+[a-z]?)|(\d[a-z])))?(?: "([^"]+)")?/g;
  const citations = (root) =>
    fs.readdirSync(path.join(root, 'docs/reference')).flatMap((f) =>
      [...squash(read(path.join(root, 'docs/reference', f))).matchAll(CITED)]
        .map(([, file, id1, id2, quoted]) => ({ page: f, file, id: id1 || id2, quoted }))
        .filter((c) => c.id || c.quoted)
    );
  const unresolvedCitations = (root) =>
    citations(root).flatMap(({ page: f, file, id, quoted }) => {
      const lines = read(path.join(root, 'packages/core/contracts', file)).split('\n');
      // A section is a `##`-`####` heading or a paragraph opening with its bold title.
      const headings = lines.filter((l) => /^(?:#{2,4} |\*\*)/.test(l)).map((l) => l.replace(/`/g, ''));
      const problems = [];
      const stepLine = new RegExp(`^(?:#{2,4} |\\*\\*)${id}(?![A-Za-z0-9])`);
      if (id && !lines.some((l) => stepLine.test(l))) problems.push(`${f} cites ${file} step ${id}, which is not there`);
      if (quoted && !headings.some((h) => h.includes(quoted.replace(/`/g, '')))) {
        problems.push(`${f} cites ${file} "${quoted}", which is no section there`);
      }
      return problems;
    });

  test('every step and heading a reference page cites in a step file is there', () => {
    expect(citations(REPO).length).toBeGreaterThan(0);
    expect(unresolvedCitations(REPO)).toEqual([]);
  });

  test.each([
    ['a section the step file does not have', 'contracts/verify-build-fix-loop.md "No such heading"'],
    ['a step the step file does not have', 'contracts/verify-build-4-dispatch.md step 9'],
  ])('a page citing %s is reported', (_what, cite) => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs/reference/fixture.md'), `See \`${cite}\`.\n`);
    expect(unresolvedCitations(root)).toHaveLength(1);
  });

  test('the core holds what the page says about a compaction and a missing step file', () => {
    const core = squash(read(commandFiles(NAME)[0]));
    expect(read(commandFiles(NAME)[0])).toMatch(/^### Finding the current step after a compaction$/m);
    expect(core).toMatch(/restore it with `\/rebase-project`/);
    expect(core).toContain('COMMAND STUCK');
  });
});
