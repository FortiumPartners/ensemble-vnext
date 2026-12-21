/**
 * verify-functional.js takes its contract, notes, rules and stack hints by path (BYPATH-B008,
 * D1, D3, D4, D6, D12, D20, D23). Runs the workflow through test-harness.js and reads what
 * the Exercise and Debug agents are actually told.
 *
 * Run with: npx jest packages/core/workflows/inputs-by-path.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { contractFiles } = require('../../../test/helpers/command-text');
const { readScript, runWorkflow, makeAgentStub } = require('./test-harness');

const REPO = path.join(__dirname, '..', '..', '..');
const SOURCE = readScript('verify-functional.js');

const NOTES_PATH = '.claude/verification-notes.md';
const STACK_HINT_PATHS = ['.claude/rules/stack.md', 'CLAUDE.md', '.claude/rules/verification.md'];
const RULINGS_PATH = '.trd-state/example/owner-rulings.md';
const IDS = ['FS-1', 'FS-2', 'FS-3', 'FS-4', 'FS-5', 'FS-6', 'FS-7', 'FS-8'];

function criterion(id) {
  return { id, statement: 'statement for ' + id, cites: 'FR-1', evidence: 'some artifact', derivation: '[read]' };
}

function baseArgs(overrides = {}) {
  return {
    criteria: IDS.map(criterion),
    contractDir: '.claude/contracts',
    notesPath: NOTES_PATH,
    stackHintPaths: STACK_HINT_PATHS,
    rulingsPath: RULINGS_PATH,
    evidenceDir: '.trd-state/example/evidence',
    checker: '.claude/lib/functional-verification.js',
    since: 1700000000,
    cap: 3,
    statePath: '.trd-state/example/verification-state.json',
    reportPath: '.trd-state/example/verification-report.md',
    resume: null,
    project: '',
    feature: 'example',
    prd: 'docs/PRD/example.md',
    definitionPath: '.trd-state/example/success-definition.md',
    ...overrides,
  };
}

function judge(satisfied) {
  const criteria = IDS.map((id) => {
    const bad = !satisfied && id === 'FS-1';
    return {
      id,
      status: bad ? 'not_met' : 'met',
      tier1: bad ? 'fail' : 'pass',
      artifact: bad ? null : id + '.txt',
      reason: bad ? 'no artifact' : null,
      files: bad ? ['src/a.js'] : [],
    };
  });
  return {
    action: satisfied ? 'exit-satisfied' : 'remediate',
    reason: satisfied ? 'all criteria met' : 'FS-1 not met',
    criteria,
    gaps: satisfied ? [] : ['FS-1'],
    unbuilt: [],
    closed: [],
    notesUpdated: false,
    ...(satisfied ? {} : { debugGaps: [{ id: 'FS-1', statement: 'statement for FS-1', reason: 'no artifact', artifact: null, files: ['src/a.js'] }] }),
  };
}

// One Exercise, one Debug, then a second Exercise that satisfies the run.
function runStub() {
  let judges = 0;
  return makeAgentStub((prompt, opts) => {
    if (opts.label === 'exercise') return { claims: IDS.map((id) => ({ criterion: id, artifact: id + '.txt', reason: '' })) };
    if (opts.label === 'judge') {
      judges += 1;
      return judge(judges > 1);
    }
    if (opts.label === 'debug') return { results: [{ cause: 'criterion:FS-1', addressed: true, result: 'fixed it' }], filesChanged: [] };
    return null;
  });
}

async function promptsFor(args) {
  const agent = runStub();
  await runWorkflow(SOURCE, { agent, args });
  const calls = agent.calls;
  return {
    exercise: calls.filter((c) => c.opts.label === 'exercise').map((c) => c.prompt),
    debug: calls.filter((c) => c.opts.label === 'debug').map((c) => c.prompt),
    judge: calls.filter((c) => c.opts.label === 'judge').map((c) => c.prompt),
  };
}

// ROLE_FILES is read as text, the way workflow-inputs.js reads it.
function roleFiles() {
  const body = SOURCE.match(/const ROLE_FILES = \{([\s\S]*?)\n\}/)[1];
  const role = (name) => [...body.match(new RegExp(name + ':\\s*\\[([^\\]]*)\\]'))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return { exerciser: role('exerciser'), debugger: role('debugger') };
}

describe('verify-functional: inputs by path', () => {
  let prompts;
  beforeAll(async () => {
    prompts = await promptsFor(baseArgs());
  });

  it('runs at least one Exercise pass and one Debug', () => {
    expect(prompts.exercise.length).toBeGreaterThanOrEqual(1);
    expect(prompts.debug).toHaveLength(1);
  });

  it('every Exercise prompt names each ROLE_FILES.exerciser file, the notes path and each stack-hint path', () => {
    const { exerciser } = roleFiles();
    expect(exerciser.length).toBeGreaterThan(1);
    for (const p of prompts.exercise) {
      for (const f of exerciser) expect(p).toContain('.claude/contracts/' + f);
      expect(p).toContain(NOTES_PATH);
      for (const h of STACK_HINT_PATHS) expect(p).toContain(h);
    }
  });

  it('every Debug prompt names the ROLE_FILES.debugger files and the notes path', () => {
    const { debugger: dbg } = roleFiles();
    expect(dbg.length).toBeGreaterThan(0);
    for (const p of prompts.debug) {
      for (const f of dbg) expect(p).toContain('.claude/contracts/' + f);
      expect(p).toContain(NOTES_PATH);
      for (const h of STACK_HINT_PATHS) expect(p).toContain(h);
    }
  });

  it("ROLE_FILES equals the core's Role files rows for each role (D14)", () => {
    const core_ = fs.readFileSync(path.join(REPO, 'packages/core/contracts/functional-verification.md'), 'utf8');
    const rows = core_
      .slice(core_.lastIndexOf('\n## Role files'))
      .split('\n')
      .filter((l) => l.startsWith('| ' + String.fromCharCode(96)))
      .map((l) => l.split('|').map((c) => c.trim()))
      .map(([, file, readBy]) => ({ file: file.replace(/\x60/g, '').split('/').pop(), roles: readBy.split(',').map((r) => r.trim()) }));
    const core = 'functional-verification.md';
    const expected = (role) => [core, ...rows.filter((r) => r.roles.includes(role)).map((r) => r.file)];
    expect(roleFiles()).toEqual({ exerciser: expected('exerciser'), debugger: expected('debugger') });
    const joined = contractFiles('functional-verification').map((f) => path.basename(f));
    for (const f of [...roleFiles().exerciser, ...roleFiles().debugger]) expect(joined).toContain(f);
  });

  // D23: every sentence another test pins in both a sampled file and a checked prompt is listed
  // here with that test. Today none is: the scratch-folder sentence (rm-shape.test.js SITES) and
  // KS-1/KS-2 (verify-functional.test.js, Judge prompt) are in no file sampled below.
  const EXEMPT = [];

  const norm = (s) => s.replace(/\s+/g, ' ');
  const WINDOW = 120;
  function corpus() {
    const files = [
      ...fs.readdirSync(path.join(REPO, 'packages/core/contracts')).filter((f) => /^functional-verification(-[a-z]+)?\.md$/.test(f)).map((f) => path.join('packages/core/contracts', f)),
      NOTES_PATH,
      'CLAUDE.md',
      ...fs.readdirSync(path.join(REPO, '.claude/rules')).filter((f) => f.endsWith('.md')).map((f) => path.join('.claude/rules', f)),
    ];
    return files.map((f) => norm(fs.readFileSync(path.join(REPO, f), 'utf8'))).join('\u0000');
  }
  function sharedRun(prompt, text) {
    let p = norm(prompt);
    for (const e of EXEMPT) p = p.split(norm(e)).join('\u0001');
    for (const segment of p.split('\u0001')) {
      for (let i = 0; i + WINDOW <= segment.length; i += 1) {
        if (text.includes(segment.slice(i, i + WINDOW))) return segment.slice(i, i + WINDOW);
      }
    }
    return null;
  }

  it('no Exercise or Debug prompt holds a 120-character run of a contract file, the notes, the rules or CLAUDE.md', () => {
    const text = corpus();
    for (const p of [...prompts.exercise, ...prompts.debug]) expect(sharedRun(p, text)).toBeNull();
  });

  it('every Exercise and Debug prompt is shorter than the notes file', () => {
    const size = fs.statSync(path.join(REPO, NOTES_PATH)).size;
    for (const p of [...prompts.exercise, ...prompts.debug]) expect(p.length).toBeLessThan(size);
  });

  it('a non-empty rulingsPath is named as binding in every Exercise and Debug prompt, and nothing is named when it is ""', async () => {
    for (const p of [...prompts.exercise, ...prompts.debug]) {
      expect(p).toContain(RULINGS_PATH);
      expect(p).toMatch(/binding/);
    }
    const none = await promptsFor(baseArgs({ rulingsPath: '' }));
    for (const p of [...none.exercise, ...none.debug]) {
      expect(p).not.toMatch(/binding/);
      expect(p).not.toContain('owner-rulings');
    }
  });

  // O9, TRD 3.6 item 2: the notes file is too long to read whole, so each prompt carries the method.
  it('every Exercise and Debug prompt tells the agent to find notes by heading index, feature section and grep, not to read the file whole (O9)', () => {
    for (const p of [...prompts.exercise, ...prompts.debug]) {
      expect(p).toContain("grep -n '^## ' " + NOTES_PATH);
      expect(p).toContain('Read every section whose heading names "example"');
      expect(p).toMatch(/do not read it whole/);
      expect(p).toMatch(/grep it for each file path, command, library, check skill and environment name/);
    }
  });

  it('with feature empty the feature-section step is left out and the rest of the notes method stays', async () => {
    const none = await promptsFor(baseArgs({ feature: '' }));
    expect(none.exercise.length).toBeGreaterThan(0);
    for (const p of [...none.exercise, ...none.debug]) {
      expect(p).not.toContain('Read every section whose heading');
      expect(p).toContain("grep -n '^## ' " + NOTES_PATH);
    }
  });

  it('an Exercise prompt says how to write the notes (append a headed section, re-read first); a Debug prompt does not', () => {
    for (const p of prompts.exercise) {
      expect(p).toMatch(/NOTES, WRITING/);
      expect(p).toMatch(/with a shell append, headed `## Exercising <subject> \(<date> run, example, iteration \d+\)`/);
      expect(p).toMatch(/Re-read right before you write/);
    }
    for (const p of prompts.debug) expect(p).not.toMatch(/NOTES, WRITING/);
  });

  it('the Judge is never handed the rulings file (D4, NG3: reach stays Exercise and Debug)', () => {
    expect(prompts.judge.length).toBeGreaterThanOrEqual(1);
    for (const p of prompts.judge) {
      expect(p).not.toContain(RULINGS_PATH);
      expect(p).not.toContain('owner-rulings');
    }
  });

  it('whenToUse names paths and no longer says the contract text or the notes are passed (3.3)', () => {
    const when = SOURCE.match(/whenToUse:\s*'((?:[^'\\]|\\.)*)'/)[1];
    expect(when).toMatch(/paths of the contract folder, the notes file, the stack-hint files and the owner rulings file/);
    expect(when).not.toMatch(/contract text|project notes\/stack hints/);
  });

  it('with project set, PATH SCOPING keeps the contract, rulings and stack-hint paths where they are', async () => {
    const scoped = await promptsFor(baseArgs({ project: '/tmp/target-repo' }));
    for (const p of [...scoped.exercise, ...scoped.debug]) {
      expect(p).toMatch(/PATH SCOPING/);
      expect(p).toMatch(/checker CLI, the evidence directory, the state file/);
      const scope = p.split('PATH SCOPING')[1].split('Use those paths exactly as')[0];
      expect(scope).toContain('.claude/contracts');
      expect(scope).toContain(RULINGS_PATH);
      for (const h of STACK_HINT_PATHS) expect(scope).toContain(h);
    }
  });
});

describe('verify-functional: argument validation (D1, D20)', () => {
  const run = (args) => runWorkflow(SOURCE, { agent: runStub(), args });

  it("today's argument shape throws, naming the field, 'predates contracts by path' and /rebase-project", async () => {
    const old = baseArgs({ contract: 'contract text', notes: '', stackHints: 'hints' });
    delete old.contractDir;
    delete old.notesPath;
    delete old.stackHintPaths;
    delete old.rulingsPath;
    const err = await run(old).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/args\.contractDir/);
    expect(err.message).toMatch(/predates contracts by path/);
    expect(err.message).toMatch(/\/rebase-project/);
  });

  it.each(['notesPath', 'stackHintPaths', 'rulingsPath'])('a missing %s throws naming it and /rebase-project', async (field) => {
    const args = baseArgs();
    delete args[field];
    await expect(run(args)).rejects.toThrow(new RegExp('args\\.' + field + '[\\s\\S]*predates contracts by path[\\s\\S]*/rebase-project'));
  });

  it.each([
    ['contractDir', 7],
    ['contractDir', ''],
    ['notesPath', 7],
    ['notesPath', ''],
    ['rulingsPath', 7],
    ['stackHintPaths', 'CLAUDE.md'],
    ['stackHintPaths', ['CLAUDE.md', 3]],
  ])('a non-string %s (%j) throws', async (field, value) => {
    await expect(run(baseArgs({ [field]: value }))).rejects.toThrow(new RegExp('args\\.' + field));
  });

  it('the source never reads a.contract (a.contractDir is allowed)', () => {
    expect(SOURCE).not.toMatch(/a\.contract\b/);
  });
});

describe('verify-functional: the installed copy passes workflow-inputs.js check (IC-8)', () => {
  it("exits 0 against this repository's own .claude/", () => {
    const r = spawnSync('node', [path.join(REPO, 'packages/core/lib/workflow-inputs.js'), 'check', 'verify-functional', '--root', REPO], { encoding: 'utf8' });
    expect(r.stdout).toBe('');
    expect(r.status).toBe(0);
  });
});
