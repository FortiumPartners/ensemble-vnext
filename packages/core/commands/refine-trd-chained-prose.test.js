'use strict';

// Pins /refine-trd's caller-only --chained mode, its source resolution, the protected
// requirements and the Decided Questions table (docs/TRD/plan-runs-refine-trd.md 3.2).

const fs = require('fs');
const path = require('path');
const { parseTrd } = require('../lib/trd-parser');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const raw = read('packages/core/commands/refine-trd.md');
const flat = (s) => s.replace(/\s+/g, ' ');
const text = flat(raw);
const frontmatter = raw.split('---')[1];

test('is model-invocable and the description opens on the pipeline position', () => {
  expect(frontmatter).not.toContain('disable-model-invocation');
  expect(frontmatter).toMatch(/\ndescription: Pipeline stage after \/create-trd/);
  expect(frontmatter).toContain('[--auto] [--chained] [--source <path>] [--publish] [feedback]');
});

test('reads its arguments and strips the flags before the feedback', () => {
  expect(raw).toContain('$ARGUMENTS');
  expect(text).toContain("Strip the flags, and `--source`'s value, before reading the rest as feedback");
});

test('resolves the source in order, plus the changelog rulings', () => {
  const at = [
    '`--source <path>` when given',
    "the file the TRD's `Source PRD` header names",
    '`docs/plan/<trd basename>.investigation.md`',
  ].map((p) => text.indexOf(p, text.indexOf('### Phase 1b')));
  at.forEach((i) => expect(i).toBeGreaterThan(-1));
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(text).toContain('the original source ∪ every ruling cited in the changelog');
  expect(text).toContain('A `--source` path that does not exist is STUCK');
  expect(text).toContain('SOURCE: <resolved source file> + changelog rulings');
});

test('protects what the source carries, and locks the spec', () => {
  expect(text).toContain('Nothing the source carries is ever struck and never lowered');
  expect(text).toContain('When the TRD or its source record carries `**Source spec**:`');
  expect(text).toContain('never edit the Objectives table and never strike a task serving one of its criteria');
  expect(text).toContain('closes with the criterion as written, recorded as an OWNER-CALL');
  expect(text).toContain("An owner's interactive answer overrides the first rule");
  expect(text).toContain('It never overrides the spec lock');
});

const table = (raw.match(/```\n(## Decided Questions\n[\s\S]*?)```/) || [])[1];

test('closes a question into a Decided Questions table before the open questions', () => {
  expect(table).toContain('| ID | Question | Decision | Reasoning | Verdict |');
  expect(text).toContain('directly before the open-questions section');
  for (const v of ['answered', 'default', 'OWNER-CALL']) expect(text).toContain(`**${v}**`);
  expect(text).toContain('remove its row from the open-questions table');
  expect(text).toContain('reads `none`');
});

// After the open-questions section is where a wrong heading level or name would be counted.
test.each(['before', 'after'])('the example table %s the open questions adds no open question', (where) => {
  expect(table).toBeDefined();
  const open = ['## Open Questions', '', 'none', ''];
  const decided = [table, ''];
  const trd = [
    '# Sample TRD', '', '## Master Task List', '',
    '- [ ] **SMP-B001**: do the thing', '',
    ...(where === 'before' ? [...decided, ...open] : [...open, ...decided]),
  ].join('\n');
  const parsed = parseTrd(trd);
  expect(parsed.openQuestions).toHaveLength(0);
  expect(parsed.warnings.filter((w) => /Open Questions/i.test(JSON.stringify(w)))).toEqual([]);
});

test('an interactive answer is recorded with owner and date, and rows are appended', () => {
  expect(text).toContain('An interactive answer is `answered`, citing the owner and the date');
  expect(text).toContain('Append to an existing table');
  expect(text).toContain('### Closing a question (both modes)');
});

test('provenance and omission are judged against the resolved source', () => {
  expect(text).toContain('Provenance and Omission are checked against that source');
});

test('closing a question writes the answer into the work, and an OWNER-CALL into the table', () => {
  expect(text).toContain('Write the answer into the task or criterion it affects');
  // The final readout reads OWNER-CALLs from this table and nowhere else.
  expect(text).toContain('Record, in its `Decided Questions` row:');
});

test('with no source file to resolve, the TRD is judged as before', () => {
  expect(text).toContain('When none resolves, judge as before, from what the TRD and its changelog cite');
});

test('--chained runs both passes', () => {
  expect(text).toContain('implies `--auto`; both passes still run');
});

test('under --chained every STUCK exit prints the return line, and a failed publish is not one', () => {
  expect(text).toContain('Every exit that would end `COMMAND STUCK` prints this instead');
  expect(text).toContain('failed publish is one line above them, never STUCK');
});

test('--chained prints both RETURN forms and the caller carries on in the same turn', () => {
  expect(text).toContain('`--chained` is for callers only and implies `--auto`');
  expect(raw).toContain('[STATUS: /refine-trd] RETURN → complete, <n> questions closed, <k> OWNER-CALL\n');
  expect(raw).toContain('[STATUS: /refine-trd] RETURN → STUCK: <');
  expect(raw).toContain('OWNER-CALL <what was decided, in plain words> (<id>): <decision>. Why: <reason>');
  expect(text).toContain("continue the caller's next step in the same turn");
});

// Live runs dropped the lines when they were to be typed, so a command prints them.
test('under --chained the hand-back is printed by a command, not typed', () => {
  const chained = text.slice(text.indexOf('### Under `--chained`'));
  expect(chained).toContain('node .claude/lib/trd-parser.js docs/TRD/<feature>.md --refine-return');
  expect(chained).toContain('do not type the lines yourself');
});

test('under --chained both agents go out together and the audit is not repeated', () => {
  const chained = text.slice(text.indexOf('### Under `--chained`'));
  expect(chained).toContain('Dispatch both agents in one message');
  expect(chained).toContain('makes every other Phase 1 check by reading the TRD and its source once');
});

test('every closing readout opens STATE with the SOURCE line and the file path', () => {
  const readout = text.slice(text.indexOf('## Readout'), text.indexOf('## Expected Output'));
  expect(readout).toMatch(/STATE opens with the `TRD: … SOURCE: …` line below, in every closing readout, even when nothing changed/);
  expect(readout).toContain("Write the source file's path (`docs/plan/<slug>.investigation.md`)");
});

test('under --chained the record names /refine-trd', () => {
  const chained = text.slice(text.indexOf('### Under `--chained`'));
  expect(chained).toContain("Record with `--command /refine-trd`; the caller's own record does not replace it");
});

// AMEND-005: /plan reads the TRD, not the reply, so a STUCK has to be on disk.
test('under --chained a STUCK stands as an open-question row before the exit', () => {
  const chained = text.slice(text.indexOf('### Under `--chained`'));
  const row = chained.indexOf('write the contradiction or failure as a row in the TRD\'s `## Open Questions` table');
  expect(row).toBeGreaterThan(-1);
  expect(chained.indexOf('RETURN → STUCK: <')).toBeGreaterThan(row);
  expect(chained).toContain('builds nothing while that table has a row');
  // A short row in a wider table is dropped by the parser.
  expect(chained).toContain('a cell for every column the table already has');
});

test('under --chained there is no banner or notify, and the artifact is still recorded', () => {
  expect(text).toContain('emit no banner, no readout and no `notify-complete.sh`');
  expect(text).toContain('publish and record) still runs, before those lines');
  expect(text).toContain('Without `--chained`, end your final turn with the banner');
});

test('is byte-identical in .claude/commands', () => {
  expect(read('.claude/commands/refine-trd.md')).toBe(raw);
});
