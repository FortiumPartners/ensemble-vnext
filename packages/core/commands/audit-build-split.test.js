'use strict';
// SVA-B005 (docs/TRD/split-verify-build-and-audit-build.md, D12 c, 3.7): what the split of
// /audit-build must keep true beyond what reading its core can catch. The two checks every
// split command shares (both trees byte-identical, the index equals the files on disk) live
// in implement-trd-split.test.js; the rest is this command's own. Each check takes a root so
// its failure can be shown on a temporary copy or an in-test fixture.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles, commandText, stepIndex } = require('../../../test/helpers/command-text');
const { maskFencedLines } = require('../lib/trd-parser');

const REPO = path.resolve(__dirname, '../../..');
const NAME = 'audit-build';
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
  'audit': /^when the run starts, after User Input; under `--chained --close-deferred`, only at that mode's step 2, /,
  'rounds': /^unless `--chained --close-deferred`; when the workflow returns, /,
  '4-close': /^unless `--report-only`: after step 2's `decide`; /,
  'reaudit': /^only on a re-audit /,
  'finish': /^always: after step 4 /,
  'chained': /^only with `--chained` and one caller mode; /,
  'defer-close': /^only with `--chained --defer-close`; /,
  'close-deferred': /^only with `--chained --close-deferred`; /,
  'readout': /^when the workflow returns, before the audit report is written, on every path that writes one /,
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
    ['```text\n$ARGUMENTS\n```', '**No TRD (D14).**', '**Parse `--report-only`.**', '**Parse the caller-only modes.**'],
  ],
  'what the command is for': [
    '## What this command is for, and what it replaces',
    ['It answers three questions:'],
  ],
  'Output discipline': [
    '## Output discipline (see `.claude/rules/command-status.md`)',
    [
      '**Under `--chained` (either mode), emit no banner',
      '═══ COMMAND COMPLETE: /audit-build ═══',
      '═══ COMMAND STUCK: /audit-build ═══',
      '.claude/hooks/notify-complete.sh "audit-build" "complete"',
    ],
  ],
  'Autonomous-execution discipline': [
    '## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)',
    [
      'This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner.',
      '### Autonomy is the default, not a mode',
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
 * A cited step resolves when a row's Sections cell lists it, and only one row does, so a cited step names one file (3.2).
 */
function citationProblems(root) {
  const rows = stepIndex(NAME, { root });
  return citations(root)
    .filter(({ id }) => {
      const listing = rows.filter(({ sections }) => listsStep(sections, id)).length;
      return listing !== 1;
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
    '[STATUS: /audit-build] RETURN → STUCK: cannot read <file>`',
  ],
  [
    'missing file otherwise',
    '═══ COMMAND STUCK: /audit-build ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`, then `notify-complete.sh "audit-build" "stuck"`.',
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
    'Every step number and section name this command cites is found through this table.',
  ],
  [
    'the snapshot is the start of this run',
    'The snapshot `.trd-state/<feature>/trd-before-audit.md` is the\nfirst thing Execution writes, on every run that reaches it',
  ],
  [
    'the snapshot shows no dispatch',
    'It shows that Execution began, not that the workflow was dispatched',
  ],
  [
    'close-deferred first',
    '1. `--chained --close-deferred`: that mode\'s steps.',
  ],
  [
    'a call in flight is never dispatched twice',
    '2. This session has an `audit-build` Workflow call that has not returned: Execution, waiting for\n   it. Never dispatch it a second time.',
  ],
  [
    'no round since the snapshot',
    '5. No ledger round has `ts` at or after the snapshot: "After the workflow returns", step 1.',
  ],
  [
    'decide again, then step 4',
    'run `decide` again (it reads only the ledger, so it returns the\n   same answer).',
  ],
  [
    'otherwise the finishing steps',
    '7. Otherwise: the finishing steps, then the readout or, under `--chained`, the RETURN line.',
  ],
  [
    'close-deferred: the ledger and closed.json place the session',
    'If the ledger holds the `consume-close` line for `audit.runId` (`closeConsumedAt`): its step 3 after `consume-close` (the unsynced-boards check, the pull request), then its step 4. Else, if `closed.json` is newer than the pending round\'s `ts`: its step 3 at `consume-close`. Else: its step 1.',
  ],
  [
    'a report older than the snapshot and no round: the guard, then the report, or Execution again',
    '3. `audit-build-report.md` is not newer than the snapshot and no ledger round has `ts` at or after it: if this session\'s `audit-build` Workflow call has returned, "Guarding the TRD edit", then the report; otherwise Execution after the snapshot, which is not taken again',
  ],
  [
    '--report-only resumes at the finishing steps',
    '4. `--report-only`: the finishing steps (the report record and the records write), then the readout.',
  ],
  [
    'a chained fix run not yet returned waits at step 3',
    'With `chain` true and the chained fix run not yet returned (a task it was given still `pending` or `in_progress` in `implement.json`): step 3, at the wait for its RETURN line.',
  ],
  [
    're-read list: the files this run\'s flags pulled in',
    '(2) re-read every file this run\'s flags and inputs pulled in: under `--chained`, `chained` and `defer-close`, or `chained` and `close-deferred`;',
  ],
])('%s', (_name, sentence) => {
    expect(core).toContain(squash(sentence));
  });

  test.each([
  [
    'Execution',
    '| Execution | `audit`, and `reaudit` on a re-audit | |',
  ],
  [
    'steps 0 to 3',
    '| steps 0 to 3 | `rounds`, `audit`, and `readout` when `audit-build-report.md` is not newer than the snapshot |',
  ],
  [
    'step 4',
    '| step 4 | `4-close`, `rounds` | `decide` and the counts |',
  ],
  [
    'the finishing steps',
    '| the finishing steps | `finish`, `4-close` | the close record and the `anchorCommit` rule |',
  ],
  [
    '--chained --close-deferred',
    '| `--chained --close-deferred` | `close-deferred`, `4-close`, `finish`, `readout`, `audit` |',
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
    editCore(root, 'unless `--report-only`: after step 2\'s `decide`', 'always');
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
    editCore(root, 'But it DOES close the loop, Rejecting a bad finding, ', 'But it DOES close the loop, ');
    expect(headingProblems(root)).toEqual(['audit-build-audit.md: "Rejecting a bad finding is part of the job" is not named in its row']);
  });
});

describe(`${NAME}: every name in a row is held by its file`, () => {
  test('on the split tree', () => {
    expect(phantomEntryProblems(REPO)).toEqual([]);
  });

  test('fails when a row names a section its file does not hold', () => {
    const root = scratch();
    editCore(root, "Writing the audit report | ", "Writing the audit report, Invented heading | ");
    expect(phantomEntryProblems(root)).toEqual([
      `${NAME}-audit.md: its row names "Invented heading", which the file does not hold`,
    ]);
  });

  test('fails when a row names a step its file does not hold', () => {
    const root = scratch();
    editCore(root, "After the workflow returns: step 4 |", "After the workflow returns: step 4, step 9 |");
    expect(phantomEntryProblems(root)).toEqual([
      `${NAME}-4-close.md: its row names "step 9", which the file does not hold`,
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
  expect(read(commandFiles(NAME)[0]).split('\n').slice(0, 6)).toEqual([
  '---',
  'name: audit-build',
  'description: Pipeline stage after /implement-trd. Runs the delivered-code audit wave against a TRD and its PRD (traceability is the headline check), writes the audit report, and chains /implement-trd --reconcile for tasks found unbuilt unless --report-only. A passing audit closes the feature.',
  'version: 1.0.0',
  'argument-hint: "[path-to-trd] [--prd <path>] [--project <dir>] [--report-only] [--publish] [--chained --defer-close | --chained --close-deferred [--verified]]"',
  '---',
]);
});

describe(`${NAME}: retired passages left the command for the rules history`, () => {
  const command = squash(commandText(NAME));
  const history = squash(read(path.join(REPO, `docs/rules-history/${NAME}.md`)));

  test.each([
  '# MODEL-INVOCABLE as of 2026-10-21, owner-requested ("verify and audit steps need to be model',
  '§"`--report-only` suppresses the chain" before any step parsed it, so a user who typed it got',
  'This command **replaces the per-task acceptance-criteria job** that used to run inside',
  '## The measured case this exists to catch',
  'Reporting a gap and leaving the owner to carry it into the TRD by hand was measured costing',
  'a full implementation run anyway.',
  'Acceptance-criteria checking now happens once, over the whole delivered surface',
  '`sanitize_error_detail()` was documented in a design doc, inherited as fact through two',
  'several turns of confusion, with "completion" and "most of the work wasn\'t done" both true',
  'The easy way to fake this check is to report "has a test" whenever a test file merely imports',
  'a decoy test, and cannot be defeated by a document that insists something exists when the tree',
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
    fixture(root, cite(form, '4'));
    expect(citations(root).map((c) => c.id)).toContain('4');
    expect(citationProblems(root)).toEqual([]);
  });

  test('a citation wrapped across two lines is read', () => {
    const root = scratch();
    fixture(root, `See ${NAME}\n  step 4 and follow it.\n`);
    expect(citations(root).map((c) => c.id)).toContain('4');
  });

  test.each(['0', '1', '2', '3', '4'])('step %s resolves', (id) => {
    const root = scratch();
    fixture(root, cite(`${NAME} step `, id));
    expect(citationProblems(root)).toEqual([]);
  });

  test.each(['7', '12'])('fails on a citation of a missing step %s', (id) => {
    const root = scratch();
    fixture(root, cite(`${NAME} step `, id));
    expect(citationProblems(root)).toEqual(unresolved(id));
  });

  test('a citation in a .js file under a subfolder is read too', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'packages/core/lib'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages/core/lib/fixture.js'), `// ${cite(`${NAME} §`, '7')}`);
    expect(citationProblems(root)).toEqual([
      `packages/core/lib/fixture.js cites step 7, which does not resolve`,
    ]);
  });

  test('a citation in a smoke script is read too', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'test/smoke/scenarios'), { recursive: true });
    fs.writeFileSync(path.join(root, 'test/smoke/scenarios/fixture.sh'), `# ${cite(`${NAME} §`, '7')}`);
    expect(citationProblems(root)).toEqual([
      `test/smoke/scenarios/fixture.sh cites step 7, which does not resolve`,
    ]);
  });

  test('fails when step 4 leaves the row of its own file', () => {
    const root = scratch();
    editCore(root, 'After the workflow returns: step 4 |', 'After the workflow returns |');
    fixture(root, cite(`${NAME} step `, '4'));
    expect(citationProblems(root)).toContain(unresolved('4')[0]);
  });

  test('fails when step 4 is listed by a second row as well', () => {
    const root = scratch();
    editCore(root, 'step 2, step 3 |', 'step 2, step 3, step 4 |');
    fixture(root, cite(`${NAME} step `, '4'));
    expect(citationProblems(root)).toContain(unresolved('4')[0]);
  });
});

describe(`${NAME}: a file name's number is a step number the row lists`, () => {
  test('on the split tree', () => {
    expect(numberedNameProblems(REPO)).toEqual([]);
  });

  test('fails when a step file is renamed to carry a number its row does not list', () => {
    const root = scratch();
    const from = `${NAME}-4-close.md`;
    const to = `${NAME}-5-close.md`;
    for (const tree of ['packages/core', '.claude']) {
      fs.renameSync(path.join(root, tree, 'contracts', from), path.join(root, tree, 'contracts', to));
    }
    editCore(root, `contracts/${from}`, `contracts/${to}`);
    expect(numberedNameProblems(root)).toEqual([`${to} carries 5 but its row lists no Step 5`]);
  });
});

describe(`${NAME}: the reference docs describe the step files`, () => {
  const page = (f) => squash(read(path.join(REPO, 'docs/reference', f)));
  const otherCommands = page('other-commands.md');
  test.each([
    ['the index is the only list', '**The index is the only list of the step files**'],
    ['the re-read rule', '**The re-read rule:** after a compaction only the core comes back'],
    ['the step to find after a compaction', 'core\'s "Finding the current step after a compaction"'],
    ['a missing step file is STUCK', 'A missing step file stops the run as STUCK'],
    ['where retired history went', '[`docs/rules-history/audit-build.md`](../rules-history/audit-build.md)'],
  ])('other-commands.md says %s', (_what, text) => {
    expect(otherCommands).toContain(text);
  });

  test('the history page it links exists', () => {
    expect(fs.existsSync(path.join(REPO, 'docs/rules-history/audit-build.md'))).toBe(true);
  });

  test('other-commands.md corrections: full commit id, only the TRD committed, records to the ref', () => {
    expect(otherCommands).toContain('`- Audited commit:` (`git rev-parse HEAD`, the full id)');
    expect(otherCommands).toContain('commits the TRD alone (`git commit -- <trd-path>`)');
    expect(otherCommands).toContain('The report and the close record are records, not commits: they go to the records ref');
    expect(otherCommands).toContain('Lead->>Disk: git commit the TRD only (when the audit fixed a citation); records go to the records ref');
  });

  // Each reference page cites a step file with the section it means: `contracts/audit-build-x.md`
  // "Quoted heading", Step 2, §3c, 3a. Only the file's existence was checked, so a heading
  // renamed or a step renumbered in a step file left the page pointing at nothing.
  const CITED = /contracts\/(audit-build-[\w-]+\.md)`?(?: (?:(?:[Ss]teps? |§)(\d+[a-z]?)|(\d[a-z])))?(?: "([^"]+)")?/g;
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
    ['a section the step file does not have', 'contracts/audit-build-finish.md "No such heading"'],
    ['a step the step file does not have', 'contracts/audit-build-4-close.md step 9'],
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

  test('other-commands.md says only the TRD is committed, in the step 8 row too', () => {
    expect(otherCommands).toContain('and only the TRD (when the audit fixed a citation) is committed');
  });
});
