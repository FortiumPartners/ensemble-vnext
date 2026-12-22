'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { check, stepReads, DEFAULT_PATH } = require('./step-reads');
const { stepIndex } = require('../helpers/command-text');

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
  expect(run(lines).outOfOrder).toEqual([{ file: '5-checkpoint', before: 'first phase checkpoint action' }]);
});

test('a Step 1-3 file read after the phase loop file is out of order', () => {
  const lines = goodRun();
  const [l] = lines.splice(lines.findIndex((x) => x.includes('3-environment')), 1);
  lines.splice(lines.findIndex((x) => x.includes('10-stuck')) + 1, 0, l);
  expect(run(lines).outOfOrder).toEqual([{ file: '3-environment', before: 'first read of 4-phase-loop' }]);
});

// The state check's own first action, not only the later phase loop read, bounds its two files.
const FV1_CALL = [ // a live run's Step 1 pointer and lock command, which also printed the file
  "cat > .trd-state/current.json <<'EOF'",
  '{ "trd": "docs/TRD/f.md", "status": ".trd-state/f/implement.json" }',
  'EOF',
  'printf x > .trd-state/f/implement.lock',
];
const withStep1Call = (call) => { const lines = goodRun(); lines.splice(1, 0, call); return run(lines).outOfOrder; };
const bash = (command) => tool('Bash', { command });

test.each([
  ['a cat ending the pointer and lock command', bash([...FV1_CALL, 'cat .trd-state/f/implement.json; git status --short'].join('\n'))],
  ['the implement-state library', bash('node -e \'const { load } = require("./.claude/lib/implement-state"); load(".trd-state/f/implement.json")\'')],
  ['jq', bash("jq '.tasks' .trd-state/f/implement.json")],
  ['readFileSync', bash('node -e \'console.log(require("fs").readFileSync(".trd-state/f/implement.json","utf8"))\'')],
  ['the Read tool', tool('Read', { file_path: '/p/.trd-state/f/implement.json' })],
])('the state file opened in Step 1 by %s puts the state-check files out of order', (_, call) => {
  expect(withStep1Call(call)).toEqual([
    { file: '2-state-check', before: 'first load of implement.json' },
    { file: '6-state', before: 'first load of implement.json' },
  ]);
});

test.each([
  ['the pointer and lock command without the print', FV1_CALL.join('\n')],
  ['the start script', 'node .claude/lib/implement-start.js --trd docs/TRD/f.md'],
  ['the search over every feature for a TRD', 'jq -r .trd_file .trd-state/*/implement.json'],
])('%s is not a load of the state file', (_, command) => {
  expect(withStep1Call(bash(command))).toEqual([]);
});

test('the state file loaded after the state-check files are read is in order', () => {
  const lines = goodRun();
  lines.splice(lines.findIndex((l) => l.includes('implement-trd-6-state.md')) + 1, 0, bash('cat .trd-state/f/implement.json'));
  expect(run(lines).ok).toBe(true);
});

test('a whole-file cat counts and is listed apart; head and subagent reads do not', () => {
  const lines = goodRun().map((l) => (l.includes('9-completion') ? tool('Bash', { command: 'cat .claude/contracts/implement-trd-9-completion.md' }) : l));
  const r = run(lines);
  expect(r.ok).toBe(true);
  expect(r.cat).toEqual(['9-completion']);
  expect(stepReads(tool('Bash', { command: 'head -50 .claude/contracts/implement-trd-9-completion.md' }))).toEqual([]);
  expect(stepReads(tool('Read', { file_path: '/p/.claude/contracts/implement-trd-9-completion.md' }, true))).toEqual([]);
});

// The list the extractor checks is the command's own: every row a plain run reads.
test('the default path is the implement-trd index without its flag-only rows', () => {
  const files = stepIndex('implement-trd')
    .filter((r) => !r.readWhen.startsWith('only with'))
    .map((r) => r.file.replace(/^implement-trd-|\.md$/g, ''));
  expect([...DEFAULT_PATH].sort()).toEqual(files.sort());
});

test.each([
  ['4-phase-loop', "'implement-phase'", 'first phase dispatch'],
  ['7-review-audit', "'audit-build'", 'first review or audit action'],
  ['8-verify-intro', "'verify-functional'", 'first verification action'],
  ['8-verify', "'verify-functional'", 'first verification action'],
  ['9-completion', 'COMMAND COMPLETE', 'first completion action'],
])('%s read only after its marker is out of order', (file, marker, label) => {
  const lines = goodRun();
  const [l] = lines.splice(lines.findIndex((x) => x.includes(`implement-trd-${file}.md`)), 1);
  const at = lines.findIndex((x) => x.includes(marker.replace(/'/g, '"')));
  expect(at).toBeGreaterThan(-1);
  lines.splice(at + 1, 0, l);
  expect(run(lines).outOfOrder).toEqual([{ file, before: label }]);
});

// No default-path file is left without an order check: read last of all, each one is reported.
test.each(DEFAULT_PATH)('%s read at the very end of the run is out of order', (file) => {
  const lines = goodRun();
  const [l] = lines.splice(lines.findIndex((x) => x.includes(`implement-trd-${file}.md`)), 1);
  lines.push(l);
  expect(run(lines).outOfOrder.map((o) => o.file)).toContain(file);
});

test('10-stuck-errors read after the first implement-phase Workflow is out of order', () => {
  const lines = goodRun();
  const [l] = lines.splice(lines.findIndex((x) => x.includes('implement-trd-10-stuck-errors.md')), 1);
  lines.splice(lines.findIndex((x) => x.includes('"implement-phase"')) + 1, 0, l);
  expect(run(lines).outOfOrder).toEqual([{ file: '10-stuck-errors', before: 'first implement-phase Workflow' }]);
});

test.each(['1-preflight', '2-state-check', '6-state', '3-parse', '3-delegation', '3-derive'])(
  '%s read after the phase loop file is out of order',
  (file) => {
    const lines = goodRun();
    const [l] = lines.splice(lines.findIndex((x) => x.includes(`implement-trd-${file}.md`)), 1);
    lines.splice(lines.findIndex((x) => x.includes('implement-trd-4-phase-loop.md')) + 1, 0, l);
    expect(run(lines).outOfOrder).toEqual([{ file, before: 'first read of 4-phase-loop' }]);
  }
);

// Each step's own first action bounds its file, well before the phase loop file is read. The action
// is placed just ahead of the file's Read, so only that marker can report it.
const agent = tool('Agent', { description: 'Derive success definition from PRD' });
const OWN = [
  ['1-preflight', 'implement-start.js run', bash('node .claude/lib/implement-start.js --trd docs/TRD/f.md')],
  ['3-parse', 'parseTrd call', bash('node -e \'const { parseTrd } = require("./.claude/lib/trd-parser");\'')],
  ['3-delegation', 'first brief written', bash("mkdir -p .trd-state/f/briefs && cat > .trd-state/f/briefs/T-1.md <<'EOF'\nx\nEOF")],
  ['3-delegation', 'first brief written', tool('Write', { file_path: '/p/.trd-state/f/briefs/T-1.md' })],
  ['3-derive', 'first success-definition derive action', agent],
  ['3-derive', 'first success-definition derive action', bash('node .claude/lib/spec-scope.js source --file docs/TRD/f.md')],
  ['3-derive', 'first success-definition derive action', bash('node .claude/lib/verification-runs.js check --state-dir .trd-state/f')],
  ['3-environment', 'owner-rules.js resolve', bash('node .claude/lib/owner-rules.js resolve')],
  ['4-phase-loop', 'first phase dispatch', bash('node -e \'implementState.markDispatched(state, ids)\'')],
  ['5-checkpoint', 'first phase checkpoint action', bash("git add -A -- . ':(exclude).trd-state'")],
  ['5-checkpoint', 'first phase checkpoint action', bash('node .claude/lib/sunstone-reqs.js gate --phase 1')],
  ['7-review-audit', 'first review or audit action', bash('node -e \'require("./.claude/lib/discovered").record(d,{summary:"[review-pending] /code-review on x"})\'')],
  ['7-review-audit', 'first review or audit action', tool('Skill', { skill: 'code-review', args: 'high --fix a...HEAD' })],
  ['9-completion', 'first completion action', bash('node .claude/lib/record-files.js commit-notes --branch b')],
  ['9-completion', 'first completion action', bash('node .claude/lib/functional-verification.js read-outcome --state-dir .trd-state/f')],
  ['9-completion', 'first completion action', bash('git push -u origin b')],
  ['9-completion', 'first completion action', tool('Skill', { skill: 'audit-build', args: 'd --chained --close-deferred' })],
];
const before = (file, ...calls) => {
  const lines = goodRun();
  lines.splice(lines.findIndex((l) => l.includes(`implement-trd-${file}.md`)), 0, ...calls);
  return run(lines).outOfOrder;
};

test.each(OWN)('%s read after its own first action (%s) is out of order', (file, label, call) => {
  expect(before(file, call)).toContainEqual({ file, before: label });
});

// Step 8's helpers count only after Step 7.3 recorded its audit result: 3.6 runs the same check.
const audited = bash('node -e \'s.audit = { return: "passed, close deferred" }; save(p, s)\'');
test.each(['check --state-dir d', 'start --state-dir d', 'request --state-dir d'])(
  'the Step 8 files read after verification-runs.js %s are out of order',
  (args) => {
    const call = bash('node .claude/lib/verification-runs.js ' + args);
    expect(before('8-verify-intro', audited, call)).toEqual([
      { file: '8-verify-intro', before: 'first verification action' },
      { file: '8-verify', before: 'first verification action' },
    ]);
    expect(before('8-verify-intro', call).map((o) => o.file)).not.toContain('8-verify');
  }
);

test('searching for a script name is not that step\'s action', () => {
  const calls = [
    'grep -n parseTrd .claude/lib/trd-parser.js',
    'ls .claude/lib/implement-start.js .claude/lib/owner-rules.js',
    'ls .trd-state/f/briefs',
    'grep -c "\\[review-pending\\]" .trd-state/f/discovered.jsonl',
  ].map(bash);
  const lines = goodRun();
  lines.splice(0, 0, ...calls);
  expect(run(lines).ok).toBe(true);
});

test('a piped or redirected cat is not a read', () => {
  const f = '.claude/contracts/implement-trd-9-completion.md';
  for (const command of [`cat ${f} | head -5`, `cat ${f} > /tmp/x`]) {
    expect(stepReads(tool('Bash', { command }))).toEqual([]);
  }
});

test('a cat that only merges stderr is still a whole-file read', () => {
  const command = 'cat .claude/contracts/implement-trd-9-completion.md 2>&1';
  expect(stepReads(bash(command)).map((r) => [r.file, r.tool])).toEqual([['9-completion', 'cat']]);
});

test('a STUCK banner is a completion action too', () => {
  expect(before('9-completion', text('═══ COMMAND STUCK: /implement-trd ═══'))).toEqual([
    { file: '9-completion', before: 'first completion action' },
  ]);
});

test('an order that could not be checked is listed, not silently passed', () => {
  expect(run(goodRun()).unchecked).toContainEqual({ file: '3-delegation', before: 'first brief written' });
  const lines = goodRun();
  lines.splice(5, 0, tool('Write', { file_path: '/p/.trd-state/f/briefs/T-1.md' }));
  expect(run(lines).unchecked.map((o) => o.before)).not.toContain('first brief written');
});

test('comparing the audit field is not recording it', () => {
  const compare = bash('node -e \'if (s.audit == null) process.exit(1)\'');
  const check = bash('node .claude/lib/verification-runs.js check --state-dir d');
  expect(before('8-verify-intro', compare, check)).toEqual([]);
});

test('a Read that returned an error is not a read', () => {
  const lines = goodRun().map((l) =>
    l.includes('implement-trd-8-verify.md') ? l.replace('"type":"tool_use"', '"type":"tool_use","id":"t1"') : l
  );
  lines.push(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true }] } }));
  expect(run(lines).missing).toEqual(['8-verify']);
});

test('the command line exits 0 on a good run, 1 on a bad one, 2 on bad input', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'step-reads-'));
  const exit = (args) => spawnSync(process.execPath, [path.join(__dirname, 'step-reads.js'), ...args]).status;
  try {
    const good = path.join(dir, 'good.jsonl');
    const bad = path.join(dir, 'bad.jsonl');
    fs.writeFileSync(good, goodRun().join('\n'));
    fs.writeFileSync(bad, goodRun().slice(1).join('\n'));
    expect(exit([good])).toBe(0);
    expect(exit([good, '--json'])).toBe(0);
    expect(exit([bad])).toBe(1);
    expect(exit([bad, '--json'])).toBe(1);
    expect(exit([])).toBe(2);
    expect(exit([path.join(dir, 'absent.jsonl')])).toBe(2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test.each([
  ['the first lines only', { limit: 20 }],
  ['a few lines from the middle', { offset: 68, limit: 6 }],
  ['everything but the top', { offset: 40 }],
])('a Read of %s is not a read of the file', (_, range) => {
  const peek = tool('Read', { file_path: '/p/.claude/contracts/implement-trd-8-verify.md', ...range });
  const r = run(goodRun().map((l) => (l.includes('implement-trd-8-verify.md') ? peek : l)));
  expect(r.missing).toEqual(['8-verify']);
  expect(r.ok).toBe(false);
});

test('a file read in chunks from the top is a read, at its first chunk', () => {
  const chunk = (range) => tool('Read', { file_path: '/p/.claude/contracts/implement-trd-8-verify.md', ...range });
  const lines = goodRun();
  lines.splice(lines.findIndex((l) => l.includes('implement-trd-8-verify.md')), 1, chunk({ limit: 300 }), chunk({ offset: 301 }));
  expect(run(lines).ok).toBe(true);
});
