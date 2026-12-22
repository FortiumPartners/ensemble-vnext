'use strict';

// With no PRD, every TRD objective gets a success criterion or an untestable note
// (docs/TRD/fix-no-prd-objectives-criteria.md). Documentation-level assertions: they prove
// what the commands and the deriver are told, not that a given run obeyed.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commandText, commandFiles, contractText, contractFiles } = require('../../../test/helpers/command-text');
const { readDefinitionRows } = require('../lib/functional-verification');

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
    // A command or contract is compared file by file: its core plus any step or role files.
    const bodies = (tree) => {
      const name = path.basename(file, '.md');
      if (file.startsWith('commands/')) return commandFiles(name, { tree }).map((f) => fs.readFileSync(f, 'utf8'));
      if (file.startsWith('contracts/')) return contractFiles(name, { tree }).map((f) => fs.readFileSync(f, 'utf8'));
      return [read(`${tree === 'claude' ? '.claude' : 'packages/core'}/${file}`)];
    };
    expect(bodies('claude')).toEqual(bodies('packages'));
  });
});

describe.each(['packages/core', '.claude'])('%s: implement-trd.md', (root) => {
  const tree = root === '.claude' ? 'claude' : 'packages';
  const text = () => commandText('implement-trd', { tree }).replace(/\s+/g, ' ');
  const step2a = () => between(text(), '**2a. The objectives.**', 'already on `constitution.md`');

  test('a section source passes every objective, must-pass told apart', () => {
    expect(step2a()).toMatch(
      /`reproduction`, `intended-change`, `behaviour-preserved`: every row, in two lists labelled `Must-pass objectives` \(`mustPass: true`\) and `Other objectives`/
    );
    expect(step2a()).toContain('as its `id` and `text` and nothing else');
  });

  test('a PRD source passes must-pass objectives only', () => {
    expect(step2a()).toContain(
      '- `prd`: only the `Must-pass objectives` list (`mustPass: true`). An empty list is passed'
    );
  });

  test('the dispatch prompt itself carries the step 2a objectives block', () => {
    const prompt = between(text(), '**2. Dispatch the derive pass', '**Record that the dispatch happened**');
    expect(prompt).toContain('<objectives block from step 2a: id and text only>');
    expect(prompt).not.toContain('must-pass objectives');
  });

  test('the dispatch carries no TRD path, excerpt or task list', () => {
    expect(step2a()).toContain('no TRD path, no TRD excerpt, no task list');
  });

  test('the dispatch names no Source header value, so no TRD path reaches the deriver', () => {
    expect(text()).toContain(
      "Nor does the prompt name a value for the definition's `**Source**` header: on a section source the deriver writes the section label alone"
    );
  });

  test('the foreground re-derive carries the same objectives', () => {
    expect(text()).toContain('the same step 2a objectives block');
  });

  test('the readout names each untestable objective, by text then id, with the reason', () => {
    const issues = between(
      text(),
      '{for each entry in `mustPass.uncovered` with no untestable note',
      '{for each Must pass cell'
    );
    expect(issues).toContain('for each bullet under `## Untestable objectives`');
    expect(issues).toContain("'{objective text}' ({id}) is untestable, so it has no criterion: {why}.");
  });

  test('an untestable must-pass objective gets one line that says it blocks satisfied', () => {
    const issues = between(
      text(),
      '{for each entry in `mustPass.uncovered` with no untestable note',
      '{for each Must pass cell'
    );
    expect(issues).toContain('this one line replaces the entry above');
    expect(issues).toContain('This blocks `satisfied`');
    // "nothing to cite" is true only where an objective cannot be cited.
    expect(issues).toContain('{on a `prd` or `spec` source: " — the PRD or spec gave nothing to cite');
  });

  test('appended check rows stay inside the criteria table, above the untestable notes', () => {
    const write = between(text(), '4. **Write them (D15).**', '5. **Collect the texts and comments.**');
    expect(write).toContain('Check rows go inside the criteria table');
    expect(write).toContain('never at the end of the file');
  });
});

describe.each(['packages/core', '.claude'])('%s: verify-build.md', (root) => {
  const text = () => commandText('verify-build', { tree: root === '.claude' ? 'claude' : 'packages' }).replace(/\s+/g, ' ');
  const dispatch = () =>
    between(text(), 'The objectives are read and passed', '**Foreground, not background');

  test('a section source passes every objective, must-pass told apart', () => {
    expect(dispatch()).toContain('as its `id` and `text` and nothing else');
    expect(dispatch()).toMatch(
      /`behaviour-preserved`\) pass every objective, in two lists labelled "Must-pass objectives" .* and "Other objectives"/
    );
  });

  test('a PRD source passes must-pass objectives only', () => {
    expect(dispatch()).toContain(
      'For a PRD source pass only the entries with `mustPass: true`, an empty block when none is marked.'
    );
  });

  test('the dispatch prompt itself carries the objectives by source kind', () => {
    const prompt = between(text(), 'Then dispatch the same agent', 'The objectives are read and passed');
    expect(prompt).toContain('<objectives: id and text only, listed by source kind as below>');
    expect(prompt).not.toContain('must-pass objectives');
  });

  test('the dispatch carries no plan, task list or TRD path', () => {
    expect(dispatch()).toContain('no plan, no task list, no TRD path');
  });

  test('the dispatch names no Source header value, so no TRD path reaches the deriver', () => {
    expect(dispatch()).toContain(
      "It names no value for the definition's `**Source**` header either: on a section source the deriver writes the section label alone"
    );
  });

  test('the untestable notes are read from the definition file', () => {
    const read = between(text(), '**Read the untestable notes**', '**Record what each proven criterion covers');
    expect(read).toContain('each bullet under its `## Untestable objectives` heading');
  });

  test('the readout names each untestable objective and keeps that a must-pass one blocks', () => {
    const issues = between(text(), '**STATE and ISSUES for must-pass', "**A sweep file's NEXT");
    expect(issues).toContain('ISSUES also has one line per untestable note');
    expect(issues).toContain("'{objective text}' ({id}) has no criterion, untestable: {why}");
    expect(issues).toContain('it is must-pass, so it blocks `satisfied`');
    expect(issues).toContain('replaces its "no criterion" line');
  });

  test('the chained output names each untestable objective', () => {
    const chained = between(text(), '**For callers, not for direct use.**', '[STATUS: /verify-build] RETURN');
    expect(chained).toContain('untestable objective: <objective text> (<id>): <why>');
    expect(chained).toContain('(must-pass, blocks satisfied)');
  });
});

describe.each(['packages/core', '.claude'])('%s: functional-verification.md', (root) => {
  const tree = root === '.claude' ? 'claude' : 'packages';
  const raw = () => contractText('functional-verification', { tree });
  const text = () => raw().replace(/\s+/g, ' ');
  const prd = () => between(text(), '**PRD source: must-pass', '**Section source (');
  const section = () => between(text(), '**Section source (', '**Output:**');

  test('a section source receives both lists as id and text only, and no plan', () => {
    expect(section()).toContain(
      '`{id, text}` only, in two labelled lists, "Must-pass objectives" and "Other objectives".'
    );
    expect(section()).toContain(
      'It receives no Source column, plan, task list, TRD excerpt beyond the section, or TRD path.'
    );
  });

  test('the citation rule admits an objective id on a section source', () => {
    const rule = between(text(), '**The citation rule (mandatory).**', '**The empty-definition rule.**');
    expect(rule).toContain('on a section source only, an objective id');
    expect(rule).toContain('it cites no objective id (section sources only)');
    // The old drop rule ("neither ... nothing in the source supports it") would discard a
    // criterion whose only citation is an objective.
    expect(rule).not.toContain('A row that can do neither');
  });

  test('an empty definition still carries the untestable notes', () => {
    expect(text()).toContain('Any `## Untestable objectives` notes are still written.');
  });

  test('the untestable notes in the output template are never read as criteria', () => {
    const template = between(raw(), '**Output:**', '**The citation rule');
    expect(template).toContain('## Untestable objectives\n\n- O3: <why>');
    expect(readDefinitionRows(template.replace(/```.*\n/g, '')).map((r) => r.id)).toEqual([
      'FS-1',
      'FS-2',
      'FS-3',
    ]);
  });

  test('the Source header on a section source is the section label alone, never a TRD path', () => {
    const template = between(raw(), '**Output:**', '**The citation rule');
    expect(template).not.toContain('<trd path>');
    expect(template).toContain('§Reproduction | §Intended Change | §Behaviour Preserved (the section label alone)');
    expect(text()).toContain(
      '**The `Source` header on a section source is the section label alone**: `§Reproduction`, `§Intended Change` or `§Behaviour Preserved`, never a TRD path.'
    );
  });

  test('every objective ends with a criterion or an untestable note', () => {
    expect(section()).toContain(
      'Every objective ends with at least one criterion, or with a note under `## Untestable objectives`'
    );
    expect(section()).toContain('An objective is a legitimate `Cites` source here');
  });

  test('one criterion may prove several objectives, provided it names each', () => {
    expect(section()).toContain('One criterion may prove several objectives if it names each.');
  });

  test('a Must pass cell names marked objectives only', () => {
    expect(section()).toContain('A `Must pass` cell names only ids from "Must-pass objectives"');
    expect(section()).toContain('leaves it blank and names the objective in `Cites`');
    expect(section()).toContain('still blocks `satisfied`');
    expect(text()).toContain("an unmarked objective's id never goes here");
  });

  test('the PRD source keeps must-pass only and never cites an objective', () => {
    expect(prd()).toContain(
      '**PRD source: must-pass objectives only.** When the TRD marks objectives `Must pass`, the deriver receives those objectives as `{id, text}` only'
    );
    expect(prd()).toContain('never a `Cites` source');
  });
});

describe('a must-pass objective with only an untestable note', () => {
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-prd-objectives-'));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('stays uncovered, so it still blocks satisfied', () => {
    const trd = path.join(dir, 'trd.md');
    const definition = path.join(dir, 'success-definition.md');
    fs.writeFileSync(
      trd,
      '## Objectives\n\n| ID | Objective | Source | Must pass |\n|--|--|--|--|\n' +
        '| O1 | a | x | yes |\n| O2 | b | x | yes |\n'
    );
    fs.writeFileSync(
      definition,
      '| ID | Functional statement | Cites | Must pass |\n|--|--|--|--|\n| FS-1 | s | O1 | O1 |\n\n' +
        '## Untestable objectives\n\n- O2: no observable outcome\n'
    );
    const cli = path.join(REPO, 'packages/core/lib/functional-verification.js');
    const run = spawnSync(
      process.execPath,
      [cli, 'must-pass-coverage', '--trd', trd, '--definition', definition],
      { encoding: 'utf8' }
    );
    const result = JSON.parse(run.stdout);
    expect(result.criteria).toEqual(['FS-1']);
    expect(result.uncovered).toEqual([{ id: 'O2', text: 'b' }]);
    expect(result.unknown).toEqual([]);
  });
});

describe('the records of the change', () => {
  test('the reference doc says an objective can be cited on a section source', () => {
    expect(flat('docs/reference/verification.md')).toContain(
      'on a section source also an objective id, for an objective the section does not restate'
    );
    expect(flat('docs/reference/verification.md')).toContain('under `## Untestable objectives`');
  });

  test('decision D3 of the must-pass TRD says it is amended for the no-PRD path', () => {
    const row = read('docs/TRD/verification-must-pass.md')
      .split('\n')
      .find((line) => line.startsWith('| D3 |'));
    expect(row).toContain('**Amended for the no-PRD path**');
    expect(row).toContain('docs/TRD/fix-no-prd-objectives-criteria.md');
  });

  test('the CHANGELOG records the change', () => {
    expect(flat('CHANGELOG.md')).toContain(
      'every TRD objective now gets a success criterion or an untestable note'
    );
  });
});

describe.each(['packages/core', '.claude'])('%s: the none-marked sentence', (root) => {
  // plan.md carries the sentence once per TRD template it writes.
  test.each([
    ['commands/plan.md', 3],
    ['contracts/trd-authoring.md', 1],
  ])('%s says a no-PRD derive covers unmarked objectives', (file, times) => {
    const text = flat(`${root}/${file}`);
    expect(text.split('a no-PRD derive still covers every objective, marked or not')).toHaveLength(times + 1);
    expect(text).not.toContain('verification then behaves as it does today');
  });
});
