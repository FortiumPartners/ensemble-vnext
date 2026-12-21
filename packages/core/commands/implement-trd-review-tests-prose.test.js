'use strict';

// docs/TRD/fix-review-judges-tests.md (FIX-001): the end-of-build review judges the tests too.

const fs = require('fs');
const path = require('path');
const { commandText, commandFiles } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');
const slice = (raw, from, to) => {
  const start = raw.indexOf(from);
  expect(start).toBeGreaterThan(-1);
  const end = raw.indexOf(to, start + from.length);
  expect(end).toBeGreaterThan(start);
  return raw.slice(start, end);
};

const raw = commandText('implement-trd');

const INSTRUCTION = [
  'Also judge the tests, with the same care as the code.',
  'For each test in the diff, decide whether it would fail if the behaviour it names were broken.',
  'Report as a finding: every test that would still pass, every test that asserts nothing or asserts',
  "the wrong thing, and every requirement in the project's requirements and design documents that no",
  'test covers.',
  'These are correctness findings, not nits.',
  'List each one separately, in addition to your other findings: they do not count towards the usual',
  'limit on the number of findings, and no other finding is left out to make room for them.',
  'Fix each one by correcting the test or adding the missing one, and run the tests afterwards.',
].join(' ');

describe('implement-trd end-of-run review judges the tests', () => {
  const step72 = () => slice(raw, '### 7.2 End-of-run full-branch code review', '**Recording (ship-build D25).**');

  test('§7.2 passes the range, one blank line, then the instruction, all inside args', () => {
    // A real blank line in the fenced block, not a \n escape; nothing after the instruction.
    const call = `\`\`\`\nSkill({ skill: "code-review", args: "high --fix {branch_base}...HEAD\n\n${INSTRUCTION}" })\n\`\`\``;
    expect(step72()).toContain(call);
  });

  test('the instruction text lives in one place', () => {
    expect(flat(raw).split('Also judge the tests')).toHaveLength(2);
  });

  test("the --shipping paragraph refers to §7.2's call instead of quoting it", () => {
    const shipping = flat(slice(raw, '**Unchanged**: phase gates', '**The readout is replaced by one line**'));
    expect(shipping).toContain("§7.2's end-of-run `code-review` call");
    // Any form of the call quoted here could drift from §7.2: no args, no slash form, no range.
    expect(shipping).not.toMatch(/args:|Skill\(|\/code-review|--fix|\.\.\.HEAD/);
  });

  test('the reference doc says §7.2 also passes the test-judging instruction', () => {
    const step7 = flat(slice(read('docs/reference/implement-trd.md'), '## 7. End-of-run review and audit', '**Then the audit'));
    expect(step7).toContain('a test-judging instruction after the range in `args`');
    expect(step7).toContain('every test that would still pass if its behaviour broke');
    expect(step7).toContain('every test that asserts nothing or the wrong thing');
    expect(step7).toContain('every requirement no test covers');
  });

  // Found anywhere in the file, so it still holds once a release renames [Unreleased].
  test('the CHANGELOG states the change with its measured result and cost', () => {
    const entry = read('CHANGELOG.md')
      .split('\n')
      .find((l) => l.includes('The end-of-build review now judges the tests as well as the code.'));
    expect(entry).toBeDefined();
    [
      '22 of 22 planted defects found (was 17)',
      '4 of 4 weak or wrong tests (was 0)',
      '13 of 13 weak or missing tests in unmodified builds (was 0)',
      '7.2 minutes and $2.96 a run (was 2.9 minutes and $1.77)',
      '11 real non-test flaws against 14',
      'may be chance',
    ].forEach((figure) => expect(entry).toContain(figure));
  });

  test.each(['commands/implement-trd.md', 'lib/review-run-writer.js'])(
    'the .claude copy of %s is byte-identical to its packages/core source',
    (p) => {
      // A command is compared file by file: its core plus any step files.
      const bodies = (tree) => (p.startsWith('commands/')
        ? commandFiles(path.basename(p, '.md'), { tree }).map((f) => fs.readFileSync(f, 'utf8'))
        : [read(`${tree === 'claude' ? '.claude' : 'packages/core'}/${p}`)]);
      expect(bodies('claude')).toEqual(bodies('packages'));
    },
  );
});
