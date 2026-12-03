'use strict';
// Real-filesystem tests of run-eval.js with the stub claude (never a model call): the always-on cost/turns fields,
// and the Sunstone-mode files, exit codes and spend cap.
// Jest's sandboxed process.env does not reach child processes, so a PATH change in a test would silently let
// run-session.sh find the REAL claude. Every spawn is therefore given the sandbox env explicitly, and the test refuses to
// start a session unless the stub directory is first on that PATH.
jest.mock('child_process', () => {
  const real = jest.requireActual('child_process');
  return {
    ...real,
    spawn: (cmd, args, opts = {}) => {
      const first = (process.env.PATH || '').split(':')[0];
      if (!first.endsWith('/stubs')) throw new Error('refusing to spawn: the stub claude is not first on PATH');
      return real.spawn(cmd, args, { ...opts, env: { ...process.env } });
    }
  };
});
const fs = require('fs');
const path = require('path');
const runEval = require('./run-eval');
const fx = require('./sunstone/suite-fixture');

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
  for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k];
  Object.assign(process.env, SAVED);
});

const go = (s, extra = []) => runEval.run([s.specPath, '--output', s.runDir, '--timeout', '30', '--quiet', ...extra]);

describe('setting off', () => {
  test('records cost and turns, adds no Sunstone fields and writes no Sunstone file', async () => {
    const s = setup({ enabled: false });
    const r = await go(s);
    expect(r.exit_code).toBe(0);
    const doc = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    expect(doc.sunstone).toBeUndefined();
    for (const v of doc.variants) {
      expect(v).toMatchObject({ cost_usd: 0.5, num_turns: 4 });
      expect(Object.keys(v).sort()).toEqual(['binary_checks', 'cost_usd', 'num_turns', 'run_index', 'session_id', 'status', 'variant_id']);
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
  });
});
