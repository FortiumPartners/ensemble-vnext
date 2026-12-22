'use strict';
// SPLIT-B005 (docs/TRD/split-implement-trd-core-and-steps.md, D12): the two failures
// reading the core cannot catch. (a) a step file missing from, or differing between,
// packages/core/contracts and .claude/contracts; (b) a citation of a section of
// /implement-trd, from anywhere under packages/core, that no longer lands.
// Each check takes a root so its failure can be shown on a temporary copy.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandFiles, commandText, stepIndex } = require('../../../test/helpers/command-text');
const { maskFencedLines } = require('../lib/trd-parser');

const REPO = path.resolve(__dirname, '../../..');
const COMMAND = 'implement-trd';
// The four command-generic checks (both trees, the index, the contracts folder, $ARGUMENTS)
// run for every split command. Everything else in this file is implement-trd's own.
const SPLIT_COMMANDS = ['implement-trd', 'verify-build', 'audit-build'];
const read = (p) => fs.readFileSync(p, 'utf8');

/** (a) Every indexed file of `command` exists in both trees and is byte-identical. */
function mirrorProblems(root, command) {
  let source;
  let mirror;
  try {
    source = commandFiles(command, { root });
    mirror = commandFiles(command, { root, tree: 'claude' });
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

/** A temporary root holding every split command and its step files in both trees. */
function copyOfSplitCommand() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'implement-trd-split-'));
  for (const tree of ['packages', 'claude']) {
    for (const command of SPLIT_COMMANDS) {
      for (const file of commandFiles(command, { tree })) {
        const target = path.join(root, path.relative(REPO, file));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(file, target);
      }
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

describe.each(SPLIT_COMMANDS)('%s step files are in both trees', (command) => {
  test('every indexed file exists in both trees and is byte-identical', () => {
    expect(commandFiles(command).length).toBeGreaterThan(1);
    expect(mirrorProblems(REPO, command)).toEqual([]);
  });

  test.each(['packages/core', '.claude'])('fails when a file is deleted from %s', (tree) => {
    const root = scratch();
    const name = path.basename(commandFiles(command, { root })[1]);
    fs.rmSync(path.join(root, tree, 'contracts', name));
    expect(mirrorProblems(root, command).join()).toContain(name);
  });

  test('fails when the two copies differ', () => {
    const root = scratch();
    const file = commandFiles(command, { root, tree: 'claude' })[1];
    fs.appendFileSync(file, 'drift\n');
    expect(mirrorProblems(root, command)).toEqual([
      `${path.basename(file)} differs between the two trees`,
    ]);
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

describe.each(SPLIT_COMMANDS)('the %s step index matches the step files', (command) => {
  const rows = stepIndex(command);

  test('has a row for every step file', () => {
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.file)).toEqual(
      commandFiles(command).slice(1).map((f) => path.basename(f))
    );
  });

  test.each(['packages/core', '.claude'])('no step file in %s/contracts is left out of it', (tree) => {
    const onDisk = fs
      .readdirSync(path.join(REPO, tree, 'contracts'))
      .filter((f) => f.startsWith(`${command}-`) && f.endsWith('.md'));
    expect(onDisk.sort()).toEqual(rows.map((r) => r.file).sort());
  });

  test('no step file relies on $ARGUMENTS, which is substituted only in the command file', () => {
    const carrying = commandFiles(command).slice(1).filter((f) => read(f).includes('$ARGUMENTS'));
    expect(carrying.map((f) => path.basename(f))).toEqual([]);
  });
});

describe('the implement-trd step index matches its numbered sections', () => {
  const rows = indexRows(REPO);
  const numbers = (text, re) => [...text.matchAll(re)].map((m) => m[1]).sort();

  test.each(rows.map((r) => [r.file, r.sections]))(
    '%s holds exactly the numbered sections its row lists',
    (file, sections) => {
      expect(numbers(stepText(REPO, file), /^### (\d+\.\d+[a-z]?) /gm)).toEqual(
        numbers(sections, /§(\d+\.\d+[a-z]?)/g)
      );
    }
  );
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

// O7 and SPLIT-B004: the frontmatter is public surface and did not move in the split.
test('the frontmatter is the one the command had before the split', () => {
  expect(read(commandFiles(COMMAND)[0]).split('\n').slice(0, 7)).toEqual([
    '---',
    'name: implement-trd',
    'description: Execute TRD implementation with staged specialist delegation, dependency-tracked tasks, risk-aware debugging, and quality gates',
    'argument-hint: "[trd-path] [--resume] [--reconcile] [--include-deferred] [--reset-state] [--verify] [--no-verify] [--chained] [--publish] [--shipping] [--sweep-flag <text>]"',
    'version: 4.0.0',
    'category: implementation',
    '---',
  ]);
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
      '  -> Workflow(implement-phase, {trd, phase: N, tasks, gate, project})',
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
function coreProblems(root) {
  const core = read(commandFiles(COMMAND, { root })[0]);
  return Object.entries(CORE_KEEPS)
    .filter(([, [heading, texts]]) => {
      const range = sectionRange(core, heading);
      const section = range ? core.slice(...range) : '';
      return !texts.every((text) => section.includes(text));
    })
    .map(([name]) => name);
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
