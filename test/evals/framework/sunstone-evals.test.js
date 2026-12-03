'use strict';
const fs = require('fs');
const path = require('path');
const cli = require('./sunstone-evals');
const fx = require('./sunstone/suite-fixture');
const suiteLib = require('./sunstone/suite');
const limitsLib = require('./sunstone/limits');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');

const CAP = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'capture-evals', 'out');
const LOG = path.join(CAP, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json');

function io() {
  const o = { out: [], err: [] };
  return { o, out: (t) => o.out.push(t), err: (t) => o.err.push(t) };
}
const run = (argv, env) => { const i = io(); const code = cli.main(argv, env, i); return { code, out: i.o.out.join('\n'), err: i.o.err.join('\n') }; };

/** A staged finished run in a Sunstone-on root. */
function stagedRun({ enabled = true, spec = fx.devLoopSpec() } = {}) {
  const root = fx.makeRoot({ enabled });
  const outDir = fx.tmp('evsn-out-');
  const runDir = path.join(outDir, 'run');
  fs.mkdirSync(runDir);
  const specPath = fx.writeSpec(runDir, spec);
  const entries = [fx.entry('baseline', 0), fx.entry('framework', 0), fx.entry('full-workflow', 0)];
  for (const e of entries) fx.stageSession(runDir, e.session_id, e.variant_id === 'framework' ? { stream: 'skill' } : {});
  fs.writeFileSync(path.join(runDir, 'sessions.json'), JSON.stringify(fx.sessionsDoc(spec, entries, { spec_path: specPath }), null, 2));
  const env = { EVALS_REPO_ROOT: root, EVALS_RESULTS_DIR: path.join(outDir, 'results') };
  return { root, outDir, runDir, specPath, spec, entries, env };
}

describe('usage', () => {
  test('an unknown verb is exit 2 with a usage line', () => {
    const r = run(['nope'], {});
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/usage: sunstone-evals\.js/);
  });
});

describe('write-log', () => {
  test('with the setting off writes nothing and exits 0', () => {
    const s = stagedRun({ enabled: false });
    const r = run(['write-log', s.runDir], s.env);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/sunstoneMetrics is off/);
    expect(fs.existsSync(path.join(s.outDir, 'results'))).toBe(false);
    expect(fs.existsSync(path.join(s.root, 'evals', 'results'))).toBe(false);
  });

  test('rebuilds a log equal to the one built in-process for the same run, apart from startedAt', () => {
    const s = stagedRun();
    const r = run(['write-log', s.runDir], s.env);
    expect(r.code).toBe(0);
    const files = fs.readdirSync(path.join(s.outDir, 'results'));
    expect(files).toHaveLength(1);
    const written = JSON.parse(fs.readFileSync(path.join(s.outDir, 'results', files[0]), 'utf8'));
    const sessions = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    const limits = limitsLib.loadLimits(path.join(s.root, 'evals', 'limits.json'));
    const inproc = suiteLib.buildSuite({ spec: s.spec, specPath: s.specPath, sessions, runDir: s.runDir, root: s.root, limits }).log;
    written.startedAt = inproc.startedAt = 'X';
    // the written copy went through sanitize (repo root becomes <repo>); compare after the same pass
    const sanitized = JSON.parse(JSON.stringify(require('./sunstone/results').sanitize(inproc, { repoRoot: s.root })));
    expect(written).toEqual(sanitized);
  });

  test('a sessions.json with no sunstone object is exit 2', () => {
    const s = stagedRun();
    const sessions = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    delete sessions.sunstone;
    fs.writeFileSync(path.join(s.runDir, 'sessions.json'), JSON.stringify(sessions));
    const r = run(['write-log', s.runDir], s.env);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/no "sunstone" object/);
  });

  test('uses judge scores found in the session directories', () => {
    const s = stagedRun();
    fx.stageSession(s.runDir, 'framework-0', { stream: 'skill', scores: { 'code-quality': { overall: 5 } } });
    expect(run(['write-log', s.runDir], s.env).code).toBe(0);
    const files = fs.readdirSync(path.join(s.outDir, 'results'));
    const log = JSON.parse(fs.readFileSync(path.join(s.outDir, 'results', files[0]), 'utf8'));
    expect(log.records.find((r) => r.arm === 'with-skill').graders.some((g) => g.judged && g.score === 1)).toBe(true);
  });

  test('a missing run directory and a bad usage are exit 2', () => {
    expect(run(['write-log', '/no/such/dir'], { EVALS_REPO_ROOT: fx.makeRoot() }).code).toBe(2);
    expect(run(['write-log'], {}).code).toBe(2);
  });
});

describe('write-log identity (AMEND-002)', () => {
  const stored = { packageHash: 'a'.repeat(64), skillHash: 'b'.repeat(64), skillVersion: '0.1.0', evalVersion: 'c'.repeat(16), workingTree: { workingTreeDiffers: true, changedFiles: ['packages/x'] } };
  const logOf = (s) => {
    const dir = path.join(s.outDir, 'results');
    return JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8'));
  };

  test('reuses the identity stored at run time, not the spec and tree as they are at rebuild', () => {
    const s = stagedRun();
    const sessions = JSON.parse(fs.readFileSync(path.join(s.runDir, 'sessions.json'), 'utf8'));
    sessions.sunstone.identity = stored;
    fs.writeFileSync(path.join(s.runDir, 'sessions.json'), JSON.stringify(sessions));
    // edit the spec and the skill after the run
    fs.writeFileSync(s.specPath, `${fs.readFileSync(s.specPath, 'utf8')}\n# edited after the run\n`);
    fs.appendFileSync(path.join(s.root, 'packages', 'skills', 'demo-skill', 'SKILL.md'), 'changed\n');
    expect(run(['write-log', s.runDir], s.env).code).toBe(0);
    const log = logOf(s);
    expect(log.records[0]).toMatchObject({ evalVersion: stored.evalVersion, skillHash: stored.skillHash });
    expect(log.results[0].evaluatedCopy).toMatchObject({ packageHash: stored.packageHash, skillHash: stored.skillHash, workingTreeDiffers: true, changedFiles: ['packages/x'] });
  });

  test('falls back to recomputing when the run stored none', () => {
    const s = stagedRun();
    expect(run(['write-log', s.runDir], s.env).code).toBe(0);
    const log = logOf(s);
    expect(log.records[0].evalVersion).not.toBe(stored.evalVersion);
    expect(log.records[0].skillHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('compare', () => {
  test('--json over the captured log and baseline equals the captured compare.json in form', () => {
    const r = run(['compare', '--results', LOG, '--baselines', path.join(CAP, 'baselines'), '--json'], { EVALS_REPO_ROOT: fx.makeRoot() });
    expect(r.code).toBe(0);
    expectSameForm(`${r.out}\n`, fs.readFileSync(path.join(CAP, 'compare.json'), 'utf8'));
    expect(JSON.parse(r.out)).toMatchObject({ log: path.basename(LOG), exit: 0 });
  });

  test('defaults to the newest log in the results directory; exit 4 and a line when nothing was compared', () => {
    const s = stagedRun();
    expect(run(['compare'], s.env).code).toBe(2); // no results dir yet
    run(['write-log', s.runDir], s.env);
    const r = run(['compare'], s.env);
    expect(r.code).toBe(0); // no-baseline is not a regression
    expect(r.out).toMatch(/NOTHING COMPARABLE/);
    expect(run(['compare', '--skill', 'other'], s.env)).toMatchObject({ code: 4 });
  });

  test('bad flags are exit 2', () => {
    expect(run(['compare', '--bogus'], {}).code).toBe(2);
    expect(run(['compare', '--results'], {}).code).toBe(2);
  });
});

describe('coverage', () => {
  test('over the real repository: all listed skills missing, exit 0, and 1 with --strict', () => {
    const r = run(['coverage', '--json'], {});
    expect(r.code).toBe(0);
    const j = JSON.parse(r.out);
    expect(j.counts.evaluated).toBe(0);
    expect(j.counts.missing).toBe(j.counts.total);
    expect(run(['coverage', '--strict'], {}).code).toBe(1);
    expect(r.out.endsWith('}')).toBe(true);
  });

  test('--out writes the --json object to a file; text form has the Sunstone blocks', () => {
    const f = path.join(fx.tmp(), 'cov.json');
    const r = run(['coverage', '--out', f], {});
    expect(r.out).toMatch(/^EVALUATED: 0\nEXEMPT: 0\nMISSING \(uncovered\): \d+/);
    expect(JSON.parse(fs.readFileSync(f, 'utf8')).counts.total).toBeGreaterThan(0);
  });

  test('a stale exemption is exit 2', () => {
    const root = fx.makeRoot();
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ ghost: 'why' }));
    const r = run(['coverage'], { EVALS_REPO_ROOT: root });
    expect(r.code).toBe(2);
    expect(r.out).toMatch(/ERROR exemptions.json: stale exemption "ghost"/);
  });
});
