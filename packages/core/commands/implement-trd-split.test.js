'use strict';
// SPLIT-B005 (docs/TRD/split-implement-trd-core-and-steps.md, D12): the two failures
// reading the core cannot catch. (a) a step file missing from, or differing between,
// packages/core/contracts and .claude/contracts; (b) a citation of a section of
// /implement-trd, from anywhere under packages/core, that no longer lands.
// Each check takes a root so its failure can be shown on a temporary copy.
//
// CRSPLIT-B003 (docs/TRD/split-create-trd-and-create-prd.md, D12, 3.4): the same checks,
// and the ones generalised from implement-trd's, also run over every command whose core
// has a "## Step files" section (last part of this file).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles, commandText } = require('../../../test/helpers/command-text');
const { maskFencedLines } = require('../lib/trd-parser');

const REPO = path.resolve(__dirname, '../../..');
const COMMAND = 'implement-trd';
const read = (p) => fs.readFileSync(p, 'utf8');

/** (a) Every indexed file exists in both trees and is byte-identical. */
function mirrorProblems(root, name = COMMAND) {
  let source;
  let mirror;
  try {
    source = commandFiles(name, { root });
    mirror = commandFiles(name, { root, tree: 'claude' });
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
function indexRows(root, name = COMMAND) {
  const [core] = commandFiles(name, { root });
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

const historyFile = (root, name) => path.join(root, 'docs/rules-history', `${name}.md`);

/** A temporary root holding a command and its step files in both trees, and its history. */
function copyOfSplitCommand(name = COMMAND) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-split-`));
  const files = ['packages', 'claude'].flatMap((tree) => commandFiles(name, { tree }));
  if (fs.existsSync(historyFile(REPO, name))) files.push(historyFile(REPO, name));
  for (const file of files) {
    const target = path.join(root, path.relative(REPO, file));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(file, target);
  }
  return root;
}

const copies = [];
const scratch = (name) => {
  const root = copyOfSplitCommand(name);
  copies.push(root);
  return root;
};
afterAll(() => copies.forEach((root) => fs.rmSync(root, { recursive: true, force: true })));

const IMPLEMENT_READ_WHEN = {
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

const UNAVAILABLE = /^only when the Workflow tool is unavailable$/;

/** Each step file's expected Read when cell, keyed by command, then by file-name suffix. */
const READ_WHEN_BY_COMMAND = {
  [COMMAND]: IMPLEMENT_READ_WHEN,
  'create-trd': {
    design: /^with --design, or when the PRD names a docs\/ui\/<slug> path \(--boards is valid only with --design\)$/,
    fallback: UNAVAILABLE,
  },
  'create-prd': {
    brief: /^only when a brief is written: the source includes this session's conversation$/,
    'session-fidelity': /^at the final step, only when the PRD was sourced from this session \(no verbatim source document\)$/,
    fallback: UNAVAILABLE,
  },
  'verify-build': {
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
},
  'audit-build': {
  'audit': /^when the run starts, after User Input; under `--chained --close-deferred`, only at that mode's step 2, /,
  'rounds': /^unless `--chained --close-deferred`; when the workflow returns, /,
  '4-close': /^unless `--report-only`: after step 2's `decide`; /,
  'reaudit': /^only on a re-audit /,
  'finish': /^always: after step 4 /,
  'chained': /^only with `--chained` and one caller mode; /,
  'defer-close': /^only with `--chained --defer-close`; /,
  'close-deferred': /^only with `--chained --close-deferred`; /,
  'readout': /^when the workflow returns, before the audit report is written, on every path that writes one /,
},
};

/** The core's [suffix, Read when] per step file row. */
function readWhenRows(root, name = COMMAND) {
  const row = new RegExp(`\`\\.claude/contracts/${name}-([\\w-]+)\\.md\`\\s*\\|\\s*(.*?)\\s*\\|$`);
  return read(commandFiles(name, { root })[0])
    .split('\n')
    .map((l) => l.match(row))
    .filter(Boolean)
    .map(([, suffix, when]) => [suffix, when]);
}

/** Each command's frontmatter, `---` to `---`: public surface the splits do not move. */
const FRONTMATTER = {
  [COMMAND]: [
    '---',
    'name: implement-trd',
    'description: Execute TRD implementation with staged specialist delegation, dependency-tracked tasks, risk-aware debugging, and quality gates',
    'argument-hint: "[trd-path] [--resume] [--reconcile] [--include-deferred] [--reset-state] [--verify] [--no-verify] [--chained] [--publish] [--shipping] [--sweep-flag <text>]"',
    'version: 4.0.0',
    'category: implementation',
    '---',
  ],
  'create-trd': [
    '---',
    'name: create-trd',
    'description: Take an existing PRD and create Technical Requirements Document with architecture, task breakdown, and execution plan',
    'version: 2.0.0',
    'argument-hint: "[path-to-prd] [--publish] [--design docs/ui/<slug> [--boards <ids>]]"',
    '# Expensive, and its description matches how a user would phrase the task —',
    '# so it must not be picked up by description match. Scope authorization is autonomy.md\'s job, not this flag\'s.',
    'disable-model-invocation: true',
    '---',
  ],
  'create-prd': [
    '---',
    'name: create-prd',
    'description: Create comprehensive Product Requirements Document from product description',
    'version: 2.0.0',
    'argument-hint: "[product-description-or-issue-ref] [--publish]"',
    '# Expensive, and its description matches how a user would phrase the task —',
    '# so it must not be picked up by description match. Scope authorization is autonomy.md\'s job, not this flag\'s.',
    'disable-model-invocation: true',
    '---',
  ],
  'verify-build': [
    '---',
    'name: verify-build',
    'description: Run the functional verification loop on its own — does the delivered software do what the PRD says, checked with artifacts',
    'version: 1.0.0',
    'argument-hint: "[trd-path] [--resume] [--cap N] [--no-fix] [--fix [plan-path]] [--criteria <ids>] [--publish] [--chained]"',
    'category: verification',
    '---',
  ],
  'audit-build': [
    '---',
    'name: audit-build',
    'description: Pipeline stage after /implement-trd. Runs the delivered-code audit wave against a TRD and its PRD (traceability is the headline check), writes the audit report, and chains /implement-trd --reconcile for tasks found unbuilt unless --report-only. A passing audit closes the feature.',
    'version: 1.0.0',
    'argument-hint: "[path-to-trd] [--prd <path>] [--project <dir>] [--report-only] [--publish] [--chained --defer-close | --chained --close-deferred [--verified]]"',
    '---',
  ],
};

/** Passages that left each command for docs/rules-history/<command>.md. */
const HISTORY = {
  [COMMAND]: [
    '7.1 Feature-scale hardening pass',
    '**`reviewPrompt` — REMOVED',
    'kept for the reasoning',
    'On the retired session-coordination map',
  ],
  'create-trd': [
    'this verb was the defect',
    'PERSISTENCE applies to BOTH paths as of 2026-09-20',
    'Three things the script gives you',
    'Read it before changing any stage description',
    'Buildability is the cheapest check',
    'removed from all 13 agents in 4.1.1',
  ],
  'create-prd': [
    'Scope note, 2026-09-20',
    'Reported from a live run 2026-08-20',
    'Three things the script gives you',
    'Read it before changing any stage description',
  ],
  'verify-build': [
'The loop is the same loop — one `Workflow(verify-functional, …)` call',
  'a subtle path to rely on for the ordinary act of "verify what is already built."',
  '**Reported from the field, 2026-08-23.** A run of `/implement-trd` with `--no-verify` was',
  'citing Step 8\'s reasoning. The reasoning was inherited without checking whether its premises',
  '- You **fixed something by hand** — a credential, a config, the environment — and want to',
  'Running `/implement-trd --verify --resume` (the EXPLICIT flag, not the now-default behaviour)',
  ],
  'audit-build': [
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
  ],
};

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

  test('a citation in a .js file under a subfolder is read too', () => {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'packages/core/lib'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages/core/lib/fixture.js'), `// ${cite('implement-trd §', '9.9')}`);
    expect(citationProblems(root)).toEqual([
      'packages/core/lib/fixture.js cites §9.9, which does not resolve',
    ]);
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
    ['missing file otherwise',
      '═══ COMMAND STUCK: /implement-trd ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`.'],
    ['session log first', 're-read `.trd-state/<feature>/session-log.md`'],
    ['current step comes from implement.json', 'Read `.trd-state/<feature>/implement.json`; the first line that matches decides.'],
    ['no state file', '1. No `implement.json`: Step 1.'],
    ['interrupted verification', '`outcome` of `null`: Step 8, at §8.2.'],
    ['start file', "3. Every task `pending` and no checkpoint (Step 1.0's start file): Step 1."],
    ['unfinished tasks', 'neither `success` nor `deferred`: Step 3 from §3.1, then Step 4 at `phase_cursor`.'],
    ['review or audit unproven', '5. Step 7 not proven done in this run: Step 7.'],
    ['verification unfinished',
      '6. Neither --no-verify nor --chained, and the last `functional_verification.runs` entry with `command` `/implement-trd` and `started_at` at or after `state.run_started_at` is missing or has `outcome: null`: Step 8.'],
    ['otherwise', '7. Otherwise: Step 9.'],
    ['every number goes through the index', 'Every `§` and `Step` number is found through this table.'],
    ['Read when is this run only', "**Read when** governs only this command's own run, with its own flags and settings."],
    ['rule 3', '3. After a compaction, follow **Re-reading after a compaction**, below, before acting.'],
    ['missing file is STUCK', '4. A step file that cannot be read is a STUCK condition naming the file, ended as §10.1 ends one:'],
    ['re-read item 2', '(2) find the current step with the rule below;'],
    ['re-read item 3: flag and setting files',
      "(3) re-read every file this run's flags and settings pulled in: `2-resume-flags` with --reset-state, --reconcile, --resume or --continue, `3-beads` with ensemble.beads on, `3-chained` under --chained;"],
    ["re-read item 4: the step's files and its inputs",
      "(4) re-read the current step's files and the files it takes inputs from, as the table after the rule gives them."],
    ['unreadable on re-read', 'A step file that cannot be read is STUCK (rule 4); never carry on from memory.'],
    ['the rule is for compaction only',
      "This applies after a compaction only. A run started with --resume or --continue begins at Step 1 and finds its place through §2.2 and Step 4's `phase_cursor`."],
    ['the --resume --verify condition',
      'Started with --resume or --continue and an explicit --verify, and `.trd-state/<feature>/verification-state.json` has a top-level'],
    ['that path skips Steps 4 to 7', 'Steps 4 to 7 do not run on this path.'],
    ['start file re-runs Steps 1 to 3', 'Steps 1 to 3 run again.'],
    ['Steps 1 and 2 are not repeated', 'Step 3 runs again, each file as its Read when holds. Do not run Steps 1 and 2 again.'],
    ['Step 7 under --no-verify or --chained',
      'Under --no-verify or --chained this line always matches once every task is done; under --chained, Step 7 runs §7.2 only.'],
    ['Step 7 proof by a verification run',
      "Otherwise Step 7 is proven done by (a) a `functional_verification.runs` entry with `command` `/implement-trd` and `started_at` at or after `state.run_started_at`,"],
    ['Step 7 proof by the audit',
      "(b) an `audit` field whose `runId` is not null and equals the `runId` of a round in `.trd-state/<feature>/audit-rounds.jsonl` whose `ts` is at or after `state.run_started_at`. An `audit` field alone is not proof."],
    ['earlier runs never count', 'Entries from earlier runs never count.'],
    ['after the line 2 path',
      "On the line 2 path, once its loop has ended, the continued run's `run_started_at` and run entry count as this run's for lines 5 and 6, and the session goes to Step 9."],
    ['state is never repaired here',
      'An `implement.json` that does not parse is handled by §2.3/§2.4; this rule never repairs state.'],
  ])('%s', (_name, sentence) => {
    expect(core).toContain(sentence);
  });

  // The files each current step re-reads, its own and the ones it takes inputs from (item 4).
  test.each([
    ['Step 1', '`1-preflight`'],
    ['Step 2', '`2-state-check`, `6-state`'],
    ['Step 3', '`3-parse`, `3-delegation`, `3-derive`, `3-environment`, each as its Read when holds'],
    ['Step 4 or 5',
      '`1-preflight`, `3-parse`, `3-delegation`, `4-phase-loop`, `5-checkpoint`, `6-state`, `10-stuck-errors`'],
    ['Step 7', '`7-review-audit`, `3-derive` (not under --chained), `6-state`, `10-stuck-errors`'],
    ['Step 8', '`8-verify-intro`, `8-verify`, `3-derive`, `3-environment`, `6-state`, `10-stuck-errors`'],
    ['Step 9', '`9-completion`, `8-verify-intro`, `6-state`, `10-stuck-errors`'],
  ])('after a compaction, %s re-reads exactly its files', (step, files) => {
    expect(core).toContain(`| ${step} | ${files} |`);
  });

  const readWhen = readWhenRows(REPO);
  const READ_WHEN = READ_WHEN_BY_COMMAND[COMMAND];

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

// O7 and SPLIT-B004: the frontmatter is public surface and did not move in the split.
test('the frontmatter is the one the command had before the split', () => {
  expect(read(commandFiles(COMMAND)[0]).split('\n').slice(0, 7)).toEqual(FRONTMATTER[COMMAND]);
});

// What the split keeps in the core (D4): the core is what comes back after a compaction, and
// the tests that read commandText would still pass if any of this moved to a step file.
// Each entry is [the heading it sits under (null: above the first), text that must be there].
const CORE_KEEPS = {
  'the Usage block': [null, [
    '> **Usage:** `/implement-trd [trd-path] [options]`',
    ...['<trd-path>', '--resume', '--reconcile', '--include-deferred', '--reset-state', '--verify',
      '--no-verify', '--publish', '--chained', '--shipping', '--sweep-flag "<text>"',
    ].map((flag) => `> - \`${flag}\``),
    '> **Examples:**',
  ]],
  'the argument parsing': ['## User Input', [
    '```text\n$ARGUMENTS\n```',
    'Parse: TRD path, `--resume`/`--continue`, `--reconcile`, `--include-deferred`,\n`--reset-state`, `--verify`, `--no-verify`, `--chained`, `--publish`, `--shipping`, `--sweep-flag "<text>"`.',
    'Verification runs by default; `--no-verify` opts out;',
    '`--chained` (§3.7) is for callers only — `/verify-build`\'s fix loop, `/audit-build`',
    '`--shipping` (§3.7) is for `/ship-build` only.',
    '`--sweep-flag` is likewise for callers only',
  ]],
  'the pipeline line': ['## Execution Model', [
    'PREFLIGHT -> RESUME CHECK -> PARSE TRD + BUILD GRAPH -> PHASE LOOP -> END-OF-RUN REVIEW -> AUDIT -> FUNCTIONAL VERIFICATION -> CLOSE (when verification allows) -> COMPLETE',
  ]],
  'the Phase Loop with state-write-before-dispatch': ['## Execution Model', [
    // The whole block: D4 keeps it unchanged.
    [
      'Phase Loop (per phase N):',
      "  mark this phase GROUP's tasks in_progress (state-write-before-dispatch)",
      '  -> Workflow(implement-phase, see §4.2)',
      '       (per task, inside the workflow: IMPLEMENT -> checks -> [self-debug on fail])',
      '       (phase gate, inside the workflow: verify-app; review runs once, at Step 7)',
      '  -> command runs the full deterministic battery (resolved per project) at the phase gate',
      '  -> on failure: retry the WHOLE phase (whole-phase retry, capped) or STUCK',
      '  -> checkpoint + commit + PHASE banner -> next phase (no pause)',
    ].join('\n'),
  ]],
  'Output discipline': ['## Output discipline (see `.claude/rules/command-status.md`)', [
    '[STATUS: /implement-trd] DISPATCHED →',
    '[STATUS: /implement-trd] RESUMED →',
    'node .claude/hooks/dispatch-ledger.js --open',
    '[STATUS: /implement-trd] PHASE <N>/<M> COMPLETE →',
    '═══ COMMAND COMPLETE: /implement-trd ═══',
    'PushNotification({',
    '.claude/hooks/notify-complete.sh "implement-trd" "complete"',
    'Nothing after the COMMAND COMPLETE banner.',
    '**On every RESUMED turn, read the dispatch ledger before deciding anything:**',
    '- **Nothing open** —',
    '- **Something open and progressing** —',
    '- **Something open and suspiciously old**',
    'On `COMMAND STUCK`, send a `PushNotification`',
    'For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`',
    'On unrecoverable failure use `═══ COMMAND STUCK: /implement-trd ═══` with Reason + Next',
  ]],
  'Autonomous-execution discipline': ['## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)', [
    '`AskUserQuestion` is permitted ONLY in these four cases:',
    '1. **Genuine requirement ambiguity**',
    '2. **Missing information that cannot be derived**',
    '3. **Truly irreversible destructive operations**',
    '4. **STUCK conditions**',
    'Outside these four cases: **decide based on documented constraints,',
    'Forbidden patterns:',
    '- "Should I proceed to phase N+1?"',
    '- "Please review this artifact before I continue."',
    '- "Multiple approaches possible; which do you prefer?"',
    '- "Should I check with product/legal/stakeholders?"',
    '- "Checkpoint reached. Continue?"',
    '- "I\'ll continue unless you want me to pause."',
    '- "Given the previous step went cleanly, do you want me to pause and review?"',
    '### Autonomy is the default, not a mode',
    'there is no flag that turns this on, and none that turns it off.',
  ]],
};

const OUTPUT = '## Output discipline (see `.claude/rules/command-status.md`)';
const AUTONOMY = '## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)';
const EXECUTION = '## Execution: the workflow is the orchestrator';
const FOUR_CASES = [
  '`AskUserQuestion` is permitted ONLY in these four cases:',
  '1. **Genuine requirement ambiguity**',
  '2. **Missing information that cannot be derived**',
  '3. **Truly irreversible destructive operations**',
  '4. **STUCK conditions**',
];
const headingOnly = (heading) => [heading, [heading]];

const CORE_KEEPS_BY_COMMAND = {
  [COMMAND]: CORE_KEEPS,
  'create-trd': {
    'the design trigger': ['## User Input', ['The design is `--design docs/ui/<slug>`, or a']],
    // O9: the argument forms, the output path, the state update and the artifact steps are public
    // surface that runs on every path. The prose tests read commandText(), so they would pass if
    // any of it moved into a step file or was deleted.
    'the argument parsing': ['## User Input', [
      '```text\n$ARGUMENTS\n```',
      'Remove a standalone `--publish` token first',
      'resolve from `.trd-state/current.json` field `prd`',
      '`--design` alone is not a source',
    ]],
    'Output Management': ['## Output Management', [
      'Save to `docs/TRD/<feature-name>.md`', '"trd": "docs/TRD/<feature-name>.md"', '"status": "trd-created"',
    ]],
    Usage: ['## Usage', ['/create-trd [path-to-prd] [--publish]', '`--publish` — publish this run\'s document']],
    'the artifact link and record': [OUTPUT, [
      'artifacts.js get --state-dir .trd-state/<feature> --kind trd',
      'artifacts.js publish --kind trd',
      'artifacts.js record --state-dir .trd-state/<feature> --kind trd --path docs/TRD/<feature>.md --command /create-trd',
    ]],
    'the workflow call, assemble and the which-path sentence': [EXECUTION, [
      'Workflow({ name: "create-trd"', 'trd-grounding.js assemble', 'Say which path you',
    ]],
    'Wave profile': headingOnly('## Wave profile — run this before the readout'),
    'Grounding report': ['## Grounding report — run this just before the readout', [
      '## Grounding report — run this just before the readout', 'trd-grounding.js report',
    ]],
    Readout: headingOnly('## Readout'),
    'Output discipline': [OUTPUT, [
    '═══ COMMAND COMPLETE: /create-trd ═══',
    '═══ COMMAND STUCK: /create-trd ═══',
    '.claude/hooks/notify-complete.sh "create-trd" "complete"',
  ]],
    'Autonomous-execution discipline': [AUTONOMY, FOUR_CASES],
  },
  'create-prd': {
    // O9, as for create-trd: public surface that runs on every path stays in the core.
    'the argument parsing': ['## User Input', [
      '```text\n$ARGUMENTS\n```',
      'If no arguments provided, conduct a user interview',
    ]],
    'Output Management': ['## Output Management', [
      'Save to `docs/PRD/<feature-name>.md`', '"trd": null', '"status": "prd-created"',
    ]],
    Usage: ['## Usage', [
      '/create-prd <product description or feature idea> [--publish]',
      'Strip the flag from the description before using it.',
    ]],
    'the artifact link and record': [OUTPUT, [
      'artifacts.js get --state-dir .trd-state/<feature> --kind prd',
      'artifacts.js publish --kind prd',
      'artifacts.js record --state-dir .trd-state/<feature> --kind prd --path docs/PRD/<feature>.md --command /create-prd',
    ]],
    'the workflow call and the which-path sentence': [EXECUTION, [
      'Workflow({ name: "create-prd"', 'Say which path you',
    ]],
    'its first steps': ['## Workflow: source, author, verify', [
      '### 0. Resolve the source', '### 1. Build the source package',
    ]],
    'session fidelity': ['## Final step: session fidelity — did the PRD keep what you told it?', [
      '## Final step: session fidelity — did the PRD keep what you told it?',
      '.claude/contracts/create-prd-session-fidelity.md',
    ]],
    Readout: headingOnly('## Readout'),
    'Output discipline': [OUTPUT, [
    '═══ COMMAND COMPLETE: /create-prd ═══',
    '═══ COMMAND STUCK: /create-prd ═══',
    '.claude/hooks/notify-complete.sh "create-prd" "complete"',
  ]],
    'Autonomous-execution discipline': [AUTONOMY, FOUR_CASES],
  },
  'verify-build': {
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
},
  'audit-build': {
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
},
};

/** [start, end) of a level-2 section in the raw text; fenced blocks are masked while looking. */
function sectionRange(text, heading) {
  const raw = text.split('\n');
  const masked = maskFencedLines(raw);
  const start = heading === null ? 0 : masked.indexOf(heading);
  if (start === -1) return null;
  let end = masked.findIndex((line, i) => (heading === null || i > start) && line.startsWith('## '));
  if (end === -1) end = raw.length;
  const offset = (n) => raw.slice(0, n).join('\n').length + (n ? 1 : 0);
  return [offset(start), offset(end)];
}

/** The names of the CORE_KEEPS entries the core file, read alone, no longer holds. */
function coreProblems(root, name = COMMAND) {
  if (!CORE_KEEPS_BY_COMMAND[name]) return [`${name} has no CORE_KEEPS entry`];
  const core = read(commandFiles(name, { root })[0]);
  return Object.entries(CORE_KEEPS_BY_COMMAND[name])
    .filter(([, [heading, texts]]) => {
      const range = sectionRange(core, heading);
      const section = range ? core.slice(...range) : '';
      return !texts.every((text) => section.includes(text));
    })
    .map(([entry]) => entry);
}

describe('the every-step rules and argument parsing stay in the core file', () => {
  test('the core, read alone, holds all of them', () => {
    expect(coreProblems(REPO)).toEqual([]);
  });

  // Moved to a step file, the joined text still holds the text; only the core check notices.
  test.each(Object.entries(CORE_KEEPS))('fails when %s moves to a step file', (name, [, texts]) => {
    const root = scratch();
    const [core, step] = commandFiles(COMMAND, { root });
    const text = read(core);
    for (const moved of texts) {
      expect(text).toContain(moved);
      fs.writeFileSync(core, read(core).split(moved).join(''));
      fs.appendFileSync(step, `\n${moved}\n`);
    }
    for (const moved of texts) expect(commandText(COMMAND, { root })).toContain(moved);
    expect(coreProblems(root)).toContain(name);
  });

  test.each([
    ["  mark this phase GROUP's tasks in_progress (state-write-before-dispatch)\n",
      'the Phase Loop with state-write-before-dispatch'],
    ['## Output discipline (see `.claude/rules/command-status.md`)\n', 'Output discipline'],
    ['## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)\n',
      'Autonomous-execution discipline'],
  ])('fails when the core loses the line %j', (line, name) => {
    const root = scratch();
    const [core] = commandFiles(COMMAND, { root });
    const before = read(core);
    expect(before).toContain(line);
    fs.writeFileSync(core, before.replace(line, ''));
    expect(coreProblems(root)).toContain(name);
  });
});

describe('retired passages left the command for the rules history (O10)', () => {
  const command = commandText(COMMAND);
  const history = read(path.join(REPO, 'docs/rules-history/implement-trd.md'));

  test.each(HISTORY[COMMAND])('%s', (passage) => {
    expect(command).not.toContain(passage);
    expect(history).toContain(passage);
  });
});

// SPLIT-D001 (AC-D001, O13): what the reference pages say about the split. Nothing else reads it.
describe('the reference docs describe the step files', () => {
  const doc = (name) => read(path.join(REPO, 'docs/reference', name));
  const page = doc('implement-trd.md').replace(/\s+/g, ' ');

  test.each([
    ['where the step files live', '`packages/core/contracts/implement-trd-*.md`'],
    ['where a project reads them', '`.claude/contracts/implement-trd-*.md`'],
    ['the index is the only list', '**The index is the only list of the step files.** It is the table under `## Step files` in the core.'],
    ['the re-read rule',
      '**The re-read rule.** After a compaction only the core comes back, so before acting the lead (1) re-reads `.trd-state/<feature>/session-log.md`, (2) finds the current step with the rule in the core\'s "Re-reading after a compaction", (3) re-reads the files this run\'s flags and settings pulled in, and (4) re-reads the current step\'s files and the files it takes inputs from.'],
    ['where retired history went', '[`docs/rules-history/implement-trd.md`](../rules-history/implement-trd.md)'],
  ])('implement-trd.md says %s', (_name, text) => {
    expect(page).toContain(text);
  });

  test('the index and the history page it points at exist', () => {
    expect(read(commandFiles(COMMAND)[0])).toMatch(/^## Step files$/m);
    expect(fs.existsSync(path.join(REPO, 'docs/rules-history/implement-trd.md'))).toBe(true);
  });

  // README.md cites single step files, each with the heading or section it means.
  test.each([
    ['implement-trd-1-preflight.md', '"Step 1: Preflight"', /^## Step 1: Preflight/m],
    ['implement-trd-4-phase-loop.md', '§4.2', /^### 4\.2 /m],
  ])('README.md cites %s %s, which is there', (name, cited, heading) => {
    expect(doc('README.md')).toContain(`\`contracts/${name}\` ${cited}`);
    expect(read(path.join(REPO, 'packages/core/contracts', name))).toMatch(heading);
  });

  test('every step file a reference page names exists', () => {
    const named = fs
      .readdirSync(path.join(REPO, 'docs/reference'))
      .flatMap((f) => [...doc(f).matchAll(/contracts\/(implement-trd-[\w-]+\.md)/g)])
      .map((m) => m[1]);
    const indexed = indexRows(REPO).map((r) => r.file);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((f) => !indexed.includes(f))).toEqual([]);
  });
});

// --- CRSPLIT-B003: the checks above, for every split command ---------------------------

/** Every packages/core/commands/<name>.md whose core has a level-2 "Step files" heading. */
function splitCommands(root) {
  const dir = path.join(root, 'packages/core/commands');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .filter((f) => maskFencedLines(read(path.join(dir, f)).split(/\r?\n/)).includes('## Step files'))
    .map((f) => f.slice(0, -'.md'.length))
    .sort();
}

/** `<name>-*.md` files in either contracts folder that the index does not list. */
function unindexedStepFiles(root, name) {
  const indexed = indexRows(root, name).map((r) => r.file);
  return ['packages/core', '.claude'].flatMap((tree) =>
    fs
      .readdirSync(path.join(root, tree, 'contracts'))
      .filter((f) => f.startsWith(`${name}-`) && f.endsWith('.md') && !indexed.includes(f))
      .map((f) => `${tree}/contracts/${f} is not in the index`)
  );
}

/** Step files carrying $ARGUMENTS, which Claude Code substitutes only in the command file. */
const argumentsProblems = (root, name) =>
  commandFiles(name, { root })
    .slice(1)
    .filter((f) => read(f).includes('$ARGUMENTS'))
    .map((f) => path.basename(f));

// A command file name, optional closing backtick and possessive, a quoted heading, then
// the word "section". \s+ also catches a citation wrapped across two lines.
const NAME_CITATION = /\b([a-z][a-z0-9-]*)\.md`?(?:'s)?\s+"([^"\n]+)"\s+section/g;

/** Citations of a command's section by name, anywhere under packages/core. */
function nameCitations(root) {
  return markdownAndJs(path.join(root, 'packages', 'core')).flatMap((file) =>
    [...read(file).matchAll(NAME_CITATION)]
      .filter(([, name]) =>
        fs.existsSync(path.join(root, 'packages/core/commands', `${name}.md`)))
      .map(([, name, heading]) => ({ file: path.relative(root, file), name, heading }))
  );
}

/** Each name citation is a heading (or its opening words) in the command or a step file. */
function nameCitationProblems(root) {
  const resolves = ({ name, heading }) =>
    commandFiles(name, { root }).some((file) =>
      maskFencedLines(read(file).split(/\r?\n/)).some((line) => {
        const title = line.match(/^#{1,6} (.*)$/)?.[1];
        return title === heading || Boolean(title?.startsWith(`${heading} `));
      })
    );
  return nameCitations(root)
    .filter((c) => !resolves(c))
    .map((c) => `${c.file} cites ${c.name} "${c.heading}", which does not resolve`);
}

/** Step files whose Read when is missing from the table, or differs from it. */
function readWhenProblems(root, name) {
  const expected = READ_WHEN_BY_COMMAND[name];
  if (!expected) return [`${name} has no READ_WHEN entry`];
  const rows = readWhenRows(root, name);
  const suffixes = (list) => [...list].sort().join();
  if (suffixes(rows.map(([suffix]) => suffix)) !== suffixes(Object.keys(expected))) {
    return [`${name}: the index rows and READ_WHEN name different step files`];
  }
  return rows
    .filter(([suffix, when]) => !expected[suffix].test(when))
    .map(([suffix, when]) => `${name}-${suffix}: unexpected Read when "${when}"`);
}

function frontmatterProblems(root, name) {
  if (!FRONTMATTER[name]) return [`${name} has no FRONTMATTER entry`];
  const lines = read(commandFiles(name, { root })[0]).split('\n');
  const actual = lines.slice(0, lines.indexOf('---', 1) + 1);
  return actual.join('\n') === FRONTMATTER[name].join('\n')
    ? []
    : [`${name}: the frontmatter changed`];
}

/** Each retired passage is gone from the command and its step files, and is in history. */
function historyProblems(root, name) {
  if (!HISTORY[name]) return [`${name} has no HISTORY entry`];
  // Whitespace is collapsed so that re-wrapping a passage does not hide it.
  const flat = (text) => text.replace(/\s+/g, ' ');
  const command = flat(commandText(name, { root }));
  const file = historyFile(root, name);
  const history = fs.existsSync(file) ? flat(read(file)) : '';
  return HISTORY[name].flatMap((passage) => [
    ...(command.includes(passage) ? [`${name} still says "${passage}"`] : []),
    ...(history.includes(passage) ? [] : [`docs/rules-history/${name}.md lacks "${passage}"`]),
  ]);
}

describe('split commands are discovered', () => {
  test('implement-trd is among them', () => {
    expect(splitCommands(REPO)).toContain(COMMAND);
  });

  // A command nobody gave table entries to: every keyed check names what is missing.
  test('a discovered command with no entries fails each keyed check', () => {
    const root = scratch();
    const name = 'fixture-split';
    for (const tree of ['packages/core', '.claude']) {
      fs.mkdirSync(path.join(root, tree, 'commands'), { recursive: true });
      fs.writeFileSync(
        path.join(root, tree, 'commands', `${name}.md`),
        `## Step files\n\n| Sections | File | Read when |\n|---|---|---|\n| A | \`.claude/contracts/${name}-a.md\` | always |\n`
      );
      fs.writeFileSync(path.join(root, tree, 'contracts', `${name}-a.md`), 'a\n');
    }
    expect(splitCommands(root)).toEqual([name, COMMAND]);
    expect(coreProblems(root, name)).toEqual([`${name} has no CORE_KEEPS entry`]);
    expect(readWhenProblems(root, name)).toEqual([`${name} has no READ_WHEN entry`]);
    expect(frontmatterProblems(root, name)).toEqual([`${name} has no FRONTMATTER entry`]);
    expect(historyProblems(root, name)).toEqual([`${name} has no HISTORY entry`]);
  });
});

describe.each(splitCommands(REPO))('the split of %s', (name) => {
  test('every indexed file exists in both trees and is byte-identical', () => {
    expect(commandFiles(name).length).toBeGreaterThan(1);
    expect(mirrorProblems(REPO, name)).toEqual([]);
  });

  test('every step file on disk is in the index', () => {
    expect(unindexedStepFiles(REPO, name)).toEqual([]);
  });

  test('no step file relies on $ARGUMENTS', () => {
    expect(argumentsProblems(REPO, name)).toEqual([]);
  });

  test('the core, read alone, holds its CORE_KEEPS texts', () => {
    expect(coreProblems(REPO, name)).toEqual([]);
  });

  test('each step file is read when its path is taken', () => {
    expect(readWhenProblems(REPO, name)).toEqual([]);
  });

  test('the frontmatter is the one the command had before its split', () => {
    expect(frontmatterProblems(REPO, name)).toEqual([]);
  });

  test('retired passages are in the rules history, not in the command', () => {
    expect(historyProblems(REPO, name)).toEqual([]);
  });
});

describe('citations of a command section by name resolve', () => {
  // Built by concatenation: a literal one would be picked up by the real-tree scan.
  const cite = (heading) => `See \`${COMMAND}` + `.md\`'s "${heading}" section.\n`;
  const citing = (heading) => {
    const root = scratch();
    fs.writeFileSync(path.join(root, 'packages/core/commands/fixture.md'), cite(heading));
    return root;
  };

  test('every one under packages/core resolves', () => {
    expect(nameCitations(REPO).length).toBeGreaterThan(0);
    expect(nameCitationProblems(REPO)).toEqual([]);
  });

  test('a heading in the core resolves', () => {
    const root = citing('Output discipline');
    expect(nameCitations(root)).toHaveLength(1);
    expect(nameCitationProblems(root)).toEqual([]);
  });

  test('fails on a citation of a missing heading', () => {
    expect(nameCitationProblems(citing('No such heading'))).toEqual([
      `packages/core/commands/fixture.md cites ${COMMAND} "No such heading", which does not resolve`,
    ]);
  });
});

// The mirror check's failing copies are the two cases at the top of this file.
describe('each per-command check fails on a temporary copy', () => {
  /** Rewrite a file of a scratch copy, insisting that the text to replace was there. */
  const replace = (file, from, to) => {
    const before = read(file);
    expect(before).toContain(from);
    fs.writeFileSync(file, before.replace(from, () => to));
  };

  test.each(['packages/core', '.claude'])('an unindexed step file in %s', (tree) => {
    const root = scratch();
    fs.writeFileSync(path.join(root, tree, 'contracts', `${COMMAND}-99-stray.md`), 'stray\n');
    expect(unindexedStepFiles(root, COMMAND)).toEqual([
      `${tree}/contracts/${COMMAND}-99-stray.md is not in the index`,
    ]);
  });

  test('$ARGUMENTS in a step file', () => {
    const root = scratch();
    const step = commandFiles(COMMAND, { root })[1];
    fs.appendFileSync(step, '$ARGUMENTS\n');
    expect(argumentsProblems(root, COMMAND)).toEqual([path.basename(step)]);
  });

  test('a changed Read when', () => {
    const root = scratch();
    const [core] = commandFiles(COMMAND, { root });
    replace(core, '| only with --chained ', '| always, or with --chained ');
    expect(readWhenProblems(root, COMMAND)).toEqual([
      expect.stringContaining(`${COMMAND}-3-chained: unexpected Read when`),
    ]);
  });

  test('a changed frontmatter line', () => {
    const root = scratch();
    const [core] = commandFiles(COMMAND, { root });
    replace(core, 'version: 4.0.0', 'version: 4.0.1');
    expect(frontmatterProblems(root, COMMAND)).toEqual([`${COMMAND}: the frontmatter changed`]);
  });

  test('a retired passage put back into a step file', () => {
    const root = scratch();
    const step = commandFiles(COMMAND, { root })[1];
    expect(historyProblems(root, COMMAND)).toEqual([]);
    fs.appendFileSync(step, `${HISTORY[COMMAND][0]}\n`);
    expect(historyProblems(root, COMMAND)).toEqual([
      `${COMMAND} still says "${HISTORY[COMMAND][0]}"`,
    ]);
  });
});

// --- CRSPLIT-D001: the reference docs, for every split command ------------------------------

/** Step files of <name> that a page under docs/reference names but the core's index lacks. */
function referenceNamingProblems(root, name) {
  const dir = path.join(root, 'docs/reference');
  const indexed = indexRows(root, name).map((r) => r.file);
  const pattern = new RegExp(`\\b(${name}-[\\w-]+\\.md)`, 'g');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .flatMap((f) =>
      [...read(path.join(dir, f)).matchAll(pattern)]
        .map((m) => m[1])
        .filter((file) => !indexed.includes(file))
        .map((file) => `docs/reference/${f} names ${file}, which is not in the ${name} index`)
    );
}

/** A quoted section after a step file's name is a heading in that file. */
function referenceCitationProblems(root, name) {
  const dir = path.join(root, 'docs/reference');
  // The file name may carry a folder (`contracts/<file>.md`), as docs/reference/design.md writes it.
  const pattern = new RegExp(`\\\`(?:[\\w./-]*/)?(${name}-[\\w-]+\\.md)\\\`\\s+"([^"\\n]+)"`, 'g');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .flatMap((f) =>
      [...read(path.join(dir, f)).matchAll(pattern)]
        .filter(([, file, heading]) =>
          !maskFencedLines(read(path.join(root, 'packages/core/contracts', file)).split('\n')).some(
            (line) => line.match(/^#{1,6} (.*)$/)?.[1]?.startsWith(heading)
          )
        )
        .map(([, file, heading]) => `docs/reference/${f} cites ${file} "${heading}", which is not a heading`)
    );
}

describe.each(['create-trd', 'create-prd'])('the reference docs describe the step files of %s', (name) => {
  const page = read(path.join(REPO, 'docs/reference/authoring.md')).replace(/\s+/g, ' ');

  test('authoring.md lists every step file, with the path a project reads it from', () => {
    const missing = indexRows(REPO, name)
      .map((r) => r.file)
      .filter((file) => !page.includes(`.claude/contracts/${file}`) && !page.includes(`\`${file}\``));
    expect(indexRows(REPO, name).length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  test('authoring.md links the history page, which exists', () => {
    expect(page).toContain(`(../rules-history/${name}.md)`);
    expect(fs.existsSync(historyFile(REPO, name))).toBe(true);
  });

  test('every step file a reference page names is in the index', () => {
    expect(referenceNamingProblems(REPO, name)).toEqual([]);
  });

  test('every section cited from a step file is a heading there', () => {
    expect(referenceCitationProblems(REPO, name)).toEqual([]);
  });

  test('fails on a page naming a step file the index lacks, or citing a missing heading', () => {
    const root = scratch(name);
    fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'docs/reference/fixture.md'),
      `See \`contracts/${name}-99-stray.md\` and \`${indexRows(root, name)[0].file}\` "No such heading".\n`
    );
    expect(referenceNamingProblems(root, name)).toEqual([
      `docs/reference/fixture.md names ${name}-99-stray.md, which is not in the ${name} index`,
    ]);
    expect(referenceCitationProblems(root, name)).toEqual([
      `docs/reference/fixture.md cites ${indexRows(root, name)[0].file} "No such heading", which is not a heading`,
    ]);
  });
});

// O9 and O12: a section cited by name keeps resolving. NAME_CITATION above covers the
// `<command>.md`'s "<Heading>" section form under packages/core; the step files cite the
// core as "<Heading>" in <command>.md, and the pages under docs/ cite it as `<command>.md`
// "<Heading>". Neither form reached the check, so a renamed core heading broke them silently.
/** Quoted headings that step files and docs pages cite for <name>, which no heading or paragraph lead holds. */
function quotedCitationProblems(root, name) {
  const squash = (text) => text.replace(/\s+/g, ' ');
  const files = commandFiles(name, { root });
  // A heading, or the bold lead of a paragraph (the pages cite a few of those by name).
  const targets = files.flatMap((file) =>
    maskFencedLines(read(file).split(/\r?\n/))
      .map((line) => line.match(/^#{1,6} (.*)$/)?.[1] ?? line.match(/^\*\*(.*)$/)?.[1])
      .filter(Boolean)
  );
  const resolves = (cited) => targets.some((target) => target.startsWith(cited));
  const pages = ['docs/reference', 'docs/guides'].flatMap((dir) =>
    fs.existsSync(path.join(root, dir))
      ? fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.md')).map((f) => path.join(root, dir, f))
      : []
  );
  const cite = new RegExp(
    `\\b${name}\\.md\`?(?:'s)?\\s+"([^"]+)"|"([^"]+)" (?:in|of) \`?${name}\\.md`,
    'g'
  );
  return [...files, ...pages].flatMap((file) =>
    [...squash(read(file)).matchAll(cite)]
      .map((m) => m[1] || m[2])
      .filter((cited) => !resolves(cited))
      .map((cited) => `${path.relative(root, file)} cites ${name}.md "${cited}", which is not there`)
  );
}

describe.each(['create-trd', 'create-prd'])('quoted citations of the %s core resolve', (name) => {
  test('every one in the step files and under docs/reference and docs/guides resolves', () => {
    expect(quotedCitationProblems(REPO, name)).toEqual([]);
  });

  test('fails on a step file, and on a page, citing a heading that is not there', () => {
    const root = scratch(name);
    const step = commandFiles(name, { root })[1];
    fs.appendFileSync(step, `\nSee "No such heading" in ${name}.md.\n`);
    fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'docs/reference/fixture.md'),
      `\`${name}.md\` "Gone, wrapped\nacross two lines"\n`
    );
    expect(quotedCitationProblems(root, name)).toEqual([
      `${path.relative(root, step)} cites ${name}.md "No such heading", which is not there`,
      `docs/reference/fixture.md cites ${name}.md "Gone, wrapped across two lines", which is not there`,
    ]);
  });
});
