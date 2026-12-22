'use strict';
const { check, stepReads, DEFAULT_PATH } = require('./step-reads');

const tool = (name, input, sidechain = false) =>
  JSON.stringify({ type: 'assistant', isSidechain: sidechain, message: { content: [{ type: 'tool_use', name, input }] } });
const text = (t) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } });
const read = (f) => tool('Read', { file_path: '/p/.claude/contracts/implement-trd-' + f + '.md' });

/** A well-ordered plain run. */
function goodRun() {
  return [
    ...['1-preflight', '2-state-check', '6-state', '3-parse', '3-delegation', '3-derive', '3-environment'].map(read),
    read('4-phase-loop'), read('10-stuck-errors'),
    tool('Workflow', { name: 'implement-phase' }),
    read('5-checkpoint'), tool('Bash', { command: 'git commit -m phase1' }),
    read('7-review-audit'), tool('Skill', { skill: 'audit-build' }),
    read('8-verify-intro'), read('8-verify'), tool('Workflow', { name: 'verify-functional' }),
    read('9-completion'), text('═══ COMMAND COMPLETE: /implement-trd ═══'),
  ];
}
const run = (lines) => check(lines.join('\n'));

test('a well-ordered run passes with all 14 files read', () => {
  const r = run(goodRun());
  expect(r.ok).toBe(true);
  expect(r.reads.map((x) => x.file).sort()).toEqual([...DEFAULT_PATH].sort());
});

test('a step file never read is reported missing', () => {
  const r = run(goodRun().filter((l) => !l.includes('implement-trd-8-verify.md')));
  expect(r.missing).toEqual(['8-verify']);
  expect(r.ok).toBe(false);
});

test('a file read after its marker action is out of order', () => {
  const lines = goodRun();
  const i = lines.findIndex((l) => l.includes('implement-trd-5-checkpoint.md'));
  const [l] = lines.splice(i, 1);
  lines.splice(lines.findIndex((x) => x.includes('phase1')) + 1, 0, l);
  expect(run(lines).outOfOrder).toEqual([{ file: '5-checkpoint', before: 'first git commit' }]);
});

test('a Step 1-3 file read after the phase loop file is out of order', () => {
  const lines = goodRun();
  const [l] = lines.splice(lines.findIndex((x) => x.includes('3-environment')), 1);
  lines.splice(lines.findIndex((x) => x.includes('10-stuck')) + 1, 0, l);
  expect(run(lines).outOfOrder).toEqual([{ file: '3-environment', before: 'first read of 4-phase-loop' }]);
});

test('a whole-file cat counts and is listed apart; head and subagent reads do not', () => {
  const lines = goodRun().map((l) => (l.includes('9-completion') ? tool('Bash', { command: 'cat .claude/contracts/implement-trd-9-completion.md' }) : l));
  const r = run(lines);
  expect(r.ok).toBe(true);
  expect(r.cat).toEqual(['9-completion']);
  expect(stepReads(tool('Bash', { command: 'head -50 .claude/contracts/implement-trd-9-completion.md' }))).toEqual([]);
  expect(stepReads(tool('Read', { file_path: '/p/.claude/contracts/implement-trd-9-completion.md' }, true))).toEqual([]);
});
