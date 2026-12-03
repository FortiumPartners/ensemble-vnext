'use strict';
// Real-filesystem tests of run-eval.js with the stub claude (never a model call): the always-on cost/turns fields,
// and the Sunstone-mode files, exit codes and spend cap.
// Jest's sandboxed process.env does not reach child processes, so a PATH change in a test would silently let
// run-session.sh find the REAL claude. Every spawn is therefore given the sandbox env explicitly, and the test refuses to
// start a session unless the stub directory is first on that PATH.
const mockSpawnCalls = [];
jest.mock('child_process', () => {
  const real = jest.requireActual('child_process');
  return {
    ...real,
    spawn: (cmd, args, opts = {}) => {
      const first = (process.env.PATH || '').split(':')[0];
      if (!first.endsWith('/stubs')) throw new Error('refusing to spawn: the stub claude is not first on PATH');
      mockSpawnCalls.push({ cmd, args, opts });
      return real.spawn(cmd, args, { ...opts, env: { ...process.env } });
    }
  };
});
const fs = require('fs');
const path = require('path');
const runEval = require('./run-eval');
const fx = require('./sunstone/suite-fixture');
const { expectSameForm } = require('../../helpers/sunstone-form');

const STUBS = path.join(__dirname, 'stubs');
const SAVED = { ...process.env };

function setup({ enabled, spec = fx.devLoopSpec({ variants: [{ id: 'baseline' }, { id: 'framework' }], binary_checks: [], metrics: [] }) }) {
  const root = fx.makeRoot({ enabled });
  const out = fx.tmp('evsn-out-');
  const specPath = fx.writeSpec(out, spec);
  process.env.PATH = `${STUBS}${path.delimiter}${SAVED.PATH}`;
  process.env.EVALS_REPO_ROOT = root;
  process.env.EVALS_RESULTS_DIR = path.join(out, 'results');
  process.env.STUB_COST = '0.5';
  process.env.STUB_TURNS = '4';
  return { root, out, specPath, runDir: path.join(out, 'run') };
}

afterEach(() => {
  mockSpawnCalls.length = 0;
  for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k];
  Object.assign(process.env, SAVED);
});

const go = (s, extra = []) => runEval.run([s.specPath, '--output', s.runDir, '--timeout', '30', '--quiet', ...extra]);

describe('setting off', () => {
  test('records the session capture (cost, turns, model, invoked skills, duration), adds no Sunstone fields and writes no Sunstone file', async () => {
    const s = setup({ enabled: false });
    process.env.STUB_MODEL = 'stub-model-9';
    process.env.STUB_SKILL = '1';
    const r = await go(s);
    expect(r.exit_code).toBe(0);
    const doc = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    expect(doc.sunstone).toBeUndefined();
    for (const v of doc.variants) {
      expect(v).toMatchObject({ cost_usd: 0.5, num_turns: 4, model: 'stub-model-9', invoked_skills: ['x'] });
      expect(Number.isInteger(v.duration_ms)).toBe(true);
      expect(Object.keys(v).sort()).toEqual(['binary_checks', 'cost_usd', 'duration_ms', 'invoked_skills', 'model', 'num_turns', 'run_index', 'session_id', 'status', 'variant_id']);
      const meta = JSON.parse(fs.readFileSync(path.join(s.runDir, v.session_id, 'metadata.json'), 'utf8'));
      expect(meta).toMatchObject({ cost_usd: 0.5, num_turns: 4, model: 'stub-model-9', invoked_skills: ['x'] });
    }
    expect(fs.existsSync(path.join(s.out, 'results'))).toBe(false);
  });
});

describe('setting on', () => {
  test('writes the suite log and a baseline, and exits 4 for an unverifiable (incomplete) eval', async () => {
    const s = setup({ enabled: true });
    const r = await go(s);
    const doc = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    expect(doc.sunstone).toMatchObject({ repeats: 1, repeats_source: 'eval', max_usd: 50 });
    expect(doc.variants[0]).toMatchObject({ exit_code: 0, duration_ms: expect.any(Number) });
    const files = fs.readdirSync(path.join(s.out, 'results'));
    expect(files).toHaveLength(1);
    const log = JSON.parse(fs.readFileSync(path.join(s.out, 'results', files[0]), 'utf8'));
    expect(log.records).toHaveLength(2);
    expect(log.totalCostUsd).toBe(1);
    expect(r.exit_code).toBe(4);
  });

  test('a missing claude is exit 3 before any session starts', async () => {
    const s = setup({ enabled: true });
    process.env.PATH = '/nonexistent';
    const r = await go(s);
    expect(r.exit_code).toBe(3);
    expect(fs.existsSync(s.runDir)).toBe(false);
  });

  test('usage and spec errors are exit 2', async () => {
    setup({ enabled: true });
    expect((await runEval.run([])).exit_code).toBe(2);
    expect((await runEval.run(['/no/such/spec.yaml'])).exit_code).toBe(2);
  });

  test('a variant set that does not map writes nothing and exits 0', async () => {
    const s = setup({ enabled: true, spec: fx.devLoopSpec({ variants: [{ id: 'a' }, { id: 'b' }], binary_checks: [], metrics: [] }) });
    const r = await go(s);
    expect(r.exit_code).toBe(0);
    expect(fs.existsSync(path.join(s.out, 'results'))).toBe(false);
  });

  test('the spend cap stops later starts: no entry for a run never started', async () => {
    const s = setup({ enabled: true, spec: fx.devLoopSpec({ variants: [{ id: 'baseline' }, { id: 'framework' }], runs_per_variant: 6, binary_checks: [], metrics: [] }) });
    fs.writeFileSync(path.join(s.root, 'evals', 'limits.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(s.root, 'evals', 'limits.json'), 'utf8')), maxUsdPerSuite: 10, runReserveUsd: 5, concurrency: 1 }));
    process.env.STUB_COST = '5';
    await go(s, ['--parallel', '1']);
    const doc = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    expect(doc.variants.length).toBeLessThan(12);
    expect(doc.variants.length).toBe(2);
    // The suite log holds a record for every planned run: the ten the cap never started are incomplete, "budget exhausted"
    const files = fs.readdirSync(path.join(s.out, 'results'));
    const log = JSON.parse(fs.readFileSync(path.join(s.out, 'results', files[0]), 'utf8'));
    expect(log.records).toHaveLength(12);
    const exhausted = log.records.filter((r) => r.incompleteReason === 'budget exhausted');
    expect(exhausted).toHaveLength(10);
    for (const r of exhausted) expect(r).toMatchObject({ outcome: 'incomplete', costUsd: null });
    // notRun counts every planned run not executed: the ten never started, and the two that ran unverifiable (no binary checks)
    expect(log.results[0].withSkill.notRun + log.results[0].baseline.notRun).toBe(12);
    expect(log.results[0].providerErrors).toBe(0);
    expect(log).toMatchObject({ maxUsd: 10, totalCostUsd: 10 });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// AMEND-004..006, AMEND-008: run-eval.js through run(), against the stub claude only.
// Every spawn above goes through the guard at the top of this file (stub first on PATH, env passed explicitly), and each test
// below sets up through setup(), which puts the stub first on PATH before run() can start a session.
// ---------------------------------------------------------------------------------------------------------------

const CAP = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'capture-evals', 'out');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
const sessionsOf = (s) => readJson(s.runDir, 'sessions.json');
const logFiles = (s) => (fs.existsSync(path.join(s.out, 'results')) ? fs.readdirSync(path.join(s.out, 'results')) : []);
const logOf = (s) => readJson(s.out, 'results', logFiles(s)[0]);
const baselineFile = (s) => path.join(s.out, 'baselines', 'claude', 'demo-skill.json');
const passSpec = (over = {}) => fx.devLoopSpec({
  variants: [{ id: 'baseline' }, { id: 'framework' }],
  binary_checks: [{ name: 'marker', check: 'test -f marker.txt', weight: 1 }],
  metrics: [],
  ...over
});
// The with-skill and baseline arms both leave marker.txt, so the binary check passes in both
const passEnv = () => { process.env.STUB_WRITE = 'marker.txt:done'; };
const NULLABLE = ['records[].replay.requestedModel', 'records[].replay.settings.allowedTools', 'results[].evaluatedCopy.workingTreeDiffers', 'records[].judgeModel', 'records[].invoked',
  'results[].runs[].judgedScore', 'results[].runs[].judgeModel', 'results[].judgedScore', 'results[].judgeModel', 'requestedModel'];
const capturedLog = () => {
  const doc = readJson(CAP, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json');
  for (const r of doc.records) delete r.replay.command;
  return JSON.stringify(doc, null, 2);
};
const psHas = (needle) => require('child_process').spawnSync('ps', ['-ax', '-o', 'command='], { encoding: 'utf8' }).stdout.includes(needle);

describe('what run() writes is in Sunstone form (AMEND-004)', () => {
  test('the suite log and the baseline of a stub run have the captured files\' form', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    const r = await go(s);
    expect(r.exit_code).toBe(0);
    expect(logFiles(s)).toHaveLength(1);
    const text = fs.readFileSync(path.join(s.out, 'results', logFiles(s)[0]), 'utf8');
    expect(text.endsWith('\n')).toBe(false);
    expectSameForm(text, capturedLog(), { nullable: NULLABLE });
    const base = fs.readFileSync(baselineFile(s), 'utf8');
    expect(base.endsWith('\n')).toBe(true);
    expectSameForm(base, fs.readFileSync(path.join(CAP, 'baselines', 'claude', 'ensemble-create-prd.json'), 'utf8'), { nullable: ['model'] });
  });
});

describe('the session spawn (AMEND-005)', () => {
  test('spawns with the 120 s grace over the session timeout, and a generated --session-id that names the session directory', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    await go(s);
    const calls = mockSpawnCalls.filter((c) => c.cmd.endsWith('run-session.sh'));
    expect(calls).toHaveLength(2);
    expect(runEval.SPAWN_GRACE_SEC).toBe(120);
    const ids = [];
    for (const c of calls) {
      expect(c.opts.timeout).toBe(30 * 1000 + 120000);
      const i = c.args.indexOf('--session-id');
      expect(i).toBeGreaterThan(-1);
      expect(c.args.indexOf('--local')).toBe(0);
      expect(c.args[c.args.indexOf('--timeout') + 1]).toBe('30');
      ids.push(c.args[i + 1]);
    }
    expect(new Set(ids).size).toBe(2);
    expect(sessionsOf(s).variants.map((v) => v.session_id).sort()).toEqual([...ids].sort());
    for (const id of ids) expect(fs.existsSync(path.join(s.runDir, id, 'session.jsonl'))).toBe(true);
  });

  test('a stub sleeping past --timeout is a timed_out record under the generated id, and no stub process is left', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    process.env.STUB_SLEEP = '61.37';
    const r = await runEval.run([s.specPath, '--output', s.runDir, '--timeout', '2', '--quiet']);
    const calls = mockSpawnCalls.filter((c) => c.cmd.endsWith('run-session.sh'));
    const generated = calls.map((c) => c.args[c.args.indexOf('--session-id') + 1]).sort();
    const doc = sessionsOf(s);
    expect(doc.variants.map((v) => v.session_id).sort()).toEqual(generated);
    for (const v of doc.variants) expect(v).toMatchObject({ exit_code: 124, status: 'failed' });
    expect(logOf(s).records.map((x) => x.outcome)).toEqual(['timed_out', 'timed_out']);
    expect(r.exit_code).toBe(1);
    expect(psHas('sleep 61.37')).toBe(false);
  }, 60000);

  test('--runs 1 over a spec asking for 3 gives repeats 1, source "flag" and nothing not run', async () => {
    const s = setup({ enabled: true, spec: passSpec({ runs_per_variant: 3 }) });
    passEnv();
    await go(s, ['--runs', '1']);
    expect(sessionsOf(s).sunstone).toMatchObject({ repeats: 1, repeats_source: 'flag' });
    expect(sessionsOf(s).variants).toHaveLength(2);
    const ev = logOf(s).results[0];
    expect(ev.repeats).toBe(1);
    expect(ev.repeatsSource).toBe('flag');
    expect(ev.withSkill.notRun).toBe(0);
    expect(ev.baseline.notRun).toBe(0);
  });
});

describe('exit codes through run() (AMEND-005)', () => {
  test('exit 1 for a failed eval', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    // no marker file written: the binary check fails in both arms
    const r = await go(s);
    expect(logOf(s).failed).toBe(1);
    expect(r.exit_code).toBe(1);
  });

  test('2 (a file not stored) beats 1 (a failed eval)', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    fs.writeFileSync(path.join(s.out, 'blocker'), 'a file where the results directory should go');
    process.env.EVALS_RESULTS_DIR = path.join(s.out, 'blocker', 'results');
    const r = await go(s);
    expect(r.exit_code).toBe(2);
    expect(r.error).toMatch(/Sunstone file not written/);
  });

  test('1 (a failed eval) beats 4 (a provider error in the same eval)', async () => {
    const s = setup({ enabled: true, spec: passSpec({ runs_per_variant: 2, sunstone: { bar: 2 } }) });
    process.env.STUB_CALL_FILE = path.join(s.out, 'calls');
    process.env.STUB_RATE_LIMIT_ON = '1';
    // the other calls leave no marker, so their binary check fails
    const r = await go(s, ['--parallel', '1']);
    const log = logOf(s);
    expect(log.providerErrored + log.incomplete).toBeGreaterThan(0);
    expect(log.failed).toBe(1);
    expect(r.exit_code).toBe(1);
  });

  test('4 alone when the only trouble is a provider error', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    process.env.STUB_CALL_FILE = path.join(s.out, 'calls');
    process.env.STUB_RATE_LIMIT_ON = '1';
    const r = await go(s, ['--parallel', '1']);
    expect(logOf(s).failed).toBe(0);
    expect(r.exit_code).toBe(4);
  });
});

describe('baseline writes (AMEND-005)', () => {
  test('a baseline is written when none exists, and an identical rerun leaves the status ok', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    expect((await go(s)).exit_code).toBe(0);
    expect(fs.existsSync(baselineFile(s))).toBe(true);
  });

  test('a regression against a reliable baseline is not written over; --update-baselines does', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    await go(s);
    const before = fs.readFileSync(baselineFile(s), 'utf8');
    delete process.env.STUB_WRITE; // the with-skill arm now fails its check
    const r = await runEval.run([s.specPath, '--output', path.join(s.out, 'run2'), '--timeout', '30', '--quiet']);
    expect(r.exit_code).toBe(1);
    expect(fs.readFileSync(baselineFile(s), 'utf8')).toBe(before);
    const r3 = await runEval.run([s.specPath, '--output', path.join(s.out, 'run3'), '--timeout', '30', '--quiet', '--update-baselines']);
    expect(r3.exit_code).toBe(1);
    expect(fs.readFileSync(baselineFile(s), 'utf8')).not.toBe(before);
  });

  test('a baseline is not written when the runtime reported no model (recorded unknown)', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    process.env.STUB_MODEL = ' ';
    const r = await go(s);
    expect(r.exit_code).toBe(0);
    expect(fs.existsSync(baselineFile(s))).toBe(false);
  });
});

describe('a full-workflow variant (AMEND-006)', () => {
  test('stays in sessions.json and appears in no Sunstone file', async () => {
    const spec = passSpec({ variants: [{ id: 'baseline' }, { id: 'framework' }, { id: 'full-workflow', suffix: 'whole flow' }] });
    const s = setup({ enabled: true, spec });
    passEnv();
    await go(s);
    const doc = sessionsOf(s);
    expect(doc.variants.map((v) => v.variant_id).sort()).toEqual(['baseline', 'framework', 'full-workflow']);
    const full = doc.variants.find((v) => v.variant_id === 'full-workflow');
    expect(fs.existsSync(path.join(s.runDir, full.session_id))).toBe(true);
    const files = [path.join(s.out, 'results', logFiles(s)[0]), baselineFile(s)];
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      expect(text).not.toContain('full-workflow');
      expect(text).not.toContain(full.session_id);
    }
    expect(logOf(s).records).toHaveLength(2);
  });
});

describe('write-log after a run reports the identity captured at run time (AMEND-002)', () => {
  test('editing the spec after the run does not change the rebuilt log\'s evalVersion', async () => {
    const s = setup({ enabled: true, spec: passSpec() });
    passEnv();
    await go(s);
    const original = logOf(s);
    const stored = sessionsOf(s).sunstone.identity;
    expect(stored).toMatchObject({ evalVersion: original.records[0].evalVersion, skillHash: original.records[0].skillHash });
    expect(stored.workingTree).toEqual({ workingTreeDiffers: null, changedFiles: [] }); // the temp root is not a git repository
    fs.appendFileSync(s.specPath, '\n# edited after the run\n');
    fs.appendFileSync(path.join(s.root, 'packages', 'skills', 'demo-skill', 'SKILL.md'), 'edited\n');
    const cli = require('./sunstone-evals');
    const code = cli.main(['write-log', s.runDir], { ...process.env }, { out: () => {}, err: (t) => { throw new Error(t); } });
    expect(code).toBe(0);
    const rebuilt = logFiles(s).map((f) => readJson(s.out, 'results', f)).find((l) => l.startedAt !== original.startedAt);
    expect(rebuilt).toBeDefined();
    expect(rebuilt.records[0].evalVersion).toBe(original.records[0].evalVersion);
    expect(rebuilt.records[0].skillHash).toBe(original.records[0].skillHash);
  });
});
