'use strict';

// With no PRD, every TRD objective gets a success criterion or an untestable note
// (docs/TRD/fix-no-prd-objectives-criteria.md). Documentation-level assertions: they prove
// what the commands and the deriver are told, not that a given run obeyed.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');

const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
// Prose wraps at ~80 columns, so flatten before matching a multi-word phrase.
const flat = (rel) => read(rel).replace(/\s+/g, ' ');

const between = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start + from.length);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
};

const MIRRORED = [
  'commands/implement-trd.md',
  'commands/verify-build.md',
  'commands/plan.md',
  'contracts/functional-verification.md',
  'contracts/trd-authoring.md',
];

describe.each(MIRRORED)('%s mirror parity', (file) => {
  test('the .claude copy is byte-identical', () => {
    expect(read(`.claude/${file}`)).toBe(read(`packages/core/${file}`));
  });
});

describe.each(['packages/core', '.claude'])('%s: implement-trd.md', (root) => {
  const text = () => flat(`${root}/commands/implement-trd.md`);
  const step2a = () => between(text(), '**2a. The objectives.**', 'already on `constitution.md`');

  test('a section source passes every objective, must-pass told apart', () => {
    expect(step2a()).toMatch(
      /`reproduction`, `intended-change`, `behaviour-preserved`: every row, in two lists labelled `Must-pass objectives` \(`mustPass: true`\) and `Other objectives`/
    );
    expect(step2a()).toContain('as its `id` and `text` and nothing else');
  });

  test('a PRD source passes must-pass objectives only', () => {
    expect(step2a()).toMatch(/`prd`: only the `Must-pass objectives` list/);
  });

  test('the dispatch carries no TRD path, excerpt or task list', () => {
    expect(step2a()).toContain('no TRD path, no TRD excerpt, no task list');
  });

  test('the foreground re-derive carries the same objectives', () => {
    expect(text()).toContain('the same step 2a objectives block');
  });

  test('the readout names each untestable objective', () => {
    expect(text()).toContain('for each bullet under `## Untestable objectives`');
  });
});

describe.each(['packages/core', '.claude'])('%s: verify-build.md', (root) => {
  const text = () => flat(`${root}/commands/verify-build.md`);
  const dispatch = () =>
    between(text(), 'The objectives are read and passed', '**Foreground, not background');

  test('a section source passes every objective, must-pass told apart', () => {
    expect(dispatch()).toContain('as its `id` and `text` and nothing else');
    expect(dispatch()).toMatch(
      /`behaviour-preserved`\) pass every objective, in two lists labelled "Must-pass objectives" .* and "Other objectives"/
    );
  });

  test('a PRD source passes must-pass objectives only', () => {
    expect(dispatch()).toMatch(/For a PRD source pass only the entries with `mustPass: true`/);
  });

  test('the dispatch carries no plan, task list or TRD path', () => {
    expect(dispatch()).toContain('no plan, no task list, no TRD path');
  });

  test('the readout and the chained output name each untestable objective', () => {
    expect(text()).toContain('ISSUES also has one line per untestable note');
    expect(text()).toContain('untestable objective: <id>: <why>');
  });
});

describe.each(['packages/core', '.claude'])('%s: functional-verification.md', (root) => {
  const text = () => flat(`${root}/contracts/functional-verification.md`);
  const prd = () => between(text(), '**PRD source: must-pass', '**Section source (');
  const section = () => between(text(), '**Section source (', '**Output:**');

  test('every objective ends with a criterion or an untestable note', () => {
    expect(section()).toContain(
      'Every objective ends with at least one criterion, or with a note under `## Untestable objectives`'
    );
    expect(section()).toContain('An objective is a legitimate `Cites` source here');
  });

  test('a Must pass cell names marked objectives only', () => {
    expect(section()).toContain('A `Must pass` cell names only ids from "Must-pass objectives"');
    expect(section()).toContain('still blocks `satisfied`');
  });

  test('the PRD source keeps must-pass only and never cites an objective', () => {
    expect(prd()).toContain('never a `Cites` source');
  });
});

describe.each(['packages/core', '.claude'])('%s: the none-marked sentence', (root) => {
  test.each(['commands/plan.md', 'contracts/trd-authoring.md'])(
    '%s says a no-PRD derive covers unmarked objectives',
    (file) => {
      const text = flat(`${root}/${file}`);
      expect(text).toContain('a no-PRD derive still covers every objective, marked or not');
      expect(text).not.toContain('verification then behaves as it does today');
    }
  );
});
