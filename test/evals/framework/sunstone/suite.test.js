'use strict';
const fs = require('fs');
const path = require('path');
const suite = require('./suite');
const limitsLib = require('./limits');
const fx = require('./suite-fixture');

const CAP = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'capture-evals', 'out');
const capLog = JSON.parse(fs.readFileSync(path.join(CAP, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json'), 'utf8'));
const limits = limitsLib.loadLimits(path.join(fx.REPO, 'evals', 'limits.json'));

/** Build a suite for a spec and entries (session dirs staged by `stage`). */
function build({ spec = fx.devLoopSpec(), entries, stage = {}, meta = {}, root = fx.makeRoot() } = {}) {
  const runDir = fx.tmp('evsn-run-');
  const specPath = fx.writeSpec(runDir, spec);
  for (const e of entries) if (e.session_id) fx.stageSession(runDir, e.session_id, stage[e.session_id] || {});
  const sessions = fx.sessionsDoc(spec, entries, { spec_path: specPath, ...meta });
  const out = suite.buildSuite({ spec, specPath, sessions, runDir, root, limits, now: new Date('2026-12-03T05:38:10.780Z') });
  return { ...out, runDir, root, specPath, sessions, spec };
}
const base = (over = {}) => fx.entry('baseline', 0, over);
const withS = (over = {}) => fx.entry('framework', 0, over);
const withRecord = (b) => b.log.records.find((r) => r.arm === 'with-skill');

describe('arm mapping', () => {
  test('a dev-loop spec maps baseline and framework and leaves full-workflow out of every Sunstone object', () => {
    const b = build({ entries: [base(), withS(), fx.entry('full-workflow', 0)] });
    expect(b.log.records.map((r) => r.arm).sort()).toEqual(['baseline', 'with-skill']);
    expect(b.log.results[0].runs.map((r) => r.arm).sort()).toEqual(['baseline', 'with-skill']);
    expect(JSON.stringify(b.log)).not.toContain('full-workflow');
    expect(b.log.cache.executed).toBe(3);
  });

  test('a skill-spec variant pair with_skill/without_skill maps too', () => {
    const spec = fx.devLoopSpec({ variants: [{ id: 'without_skill' }, { id: 'with_skill' }] });
    const b = build({ spec, entries: [fx.entry('without_skill', 0), fx.entry('with_skill', 0)] });
    expect(b.log.records.map((r) => r.arm).sort()).toEqual(['baseline', 'with-skill']);
  });

  test('sunstone_arm overrides the id, and none removes a variant', () => {
    expect(suite.armOf({ id: 'framework', sunstone_arm: 'baseline' })).toBe('baseline');
    expect(suite.armOf({ id: 'baseline', sunstone_arm: 'none' })).toBeNull();
    expect(suite.armOf({ id: 'x', is_baseline: true })).toBe('baseline');
    expect(() => suite.armOf({ id: 'x', sunstone_arm: 'bogus' })).toThrow(suite.SuiteError);
  });

  test('a spec with two baseline variants writes nothing and says why in one line', () => {
    const spec = fx.devLoopSpec({ variants: [{ id: 'baseline' }, { id: 'without_skill' }, { id: 'framework' }] });
    const b = build({ spec, entries: [] });
    expect(b.skip).toMatch(/2 baseline and 1 with-skill/);
    expect(b.skip).not.toMatch(/\n/);
  });
});

describe('outcomes (section 3.3)', () => {
  const outcomeOf = (over, stage = {}) => {
    const b = build({ entries: [withS(over), base()], stage });
    const r = withRecord(b);
    return { outcome: r.outcome, reason: r.incompleteReason, run: b.log.results[0].runs.find((x) => x.arm === 'with-skill'), b };
  };

  test('exit 124 is timed_out', () => {
    const o = outcomeOf({ exit_code: 124, binary_checks: [] });
    expect(o.outcome).toBe('timed_out');
    expect(o.run.timedOut).toBe(true);
    expect(o.run.pass).toBe(false);
  });
  test('a signal kill (exit null) is timed_out', () => {
    expect(outcomeOf({ exit_code: null, binary_checks: [] }).outcome).toBe('timed_out');
  });
  test('non-zero with no result line is incomplete with a provider error from stderr.log', () => {
    const o = outcomeOf({ exit_code: 1, binary_checks: [] }, { 'framework-0': { stream: 'noresult', stderr: '\nAPI Error: overloaded   please retry\nsecond line' } });
    expect(o.outcome).toBe('incomplete');
    expect(o.reason).toBe('provider error: API Error: overloaded please retry');
    expect(o.run.pass).toBeNull();
    expect(o.b.log.results[0].providerErrors).toBe(1);
  });
  test('a provider error reason is cut to 160 characters', () => {
    const o = outcomeOf({ exit_code: 1, binary_checks: [] }, { 'framework-0': { stream: 'noresult', stderr: 'x'.repeat(500) } });
    expect(o.reason.length).toBe('provider error: '.length + 160);
  });
  test('non-zero with a result line is a fail', () => {
    expect(outcomeOf({ exit_code: 2, binary_checks: [] }).outcome).toBe('fail');
  });
  describe('a provider error on the result line (AMEND-001, D22)', () => {
    const errLine = (extra) => JSON.stringify({ type: 'result', is_error: true, total_cost_usd: 0, num_turns: 1, ...extra });
    const withErr = (extra, code = 1) => {
      const entries = [withS({ exit_code: code, binary_checks: [] }), base()];
      const runDir = fx.tmp('evsn-run-');
      const spec = fx.devLoopSpec();
      const specPath = fx.writeSpec(runDir, spec);
      for (const e of entries) fx.stageSession(runDir, e.session_id, {});
      fs.writeFileSync(path.join(runDir, 'framework-0', 'session.jsonl'), `${fx.initLine()}\n${errLine(extra)}\n`);
      const sessions = fx.sessionsDoc(spec, entries, { spec_path: specPath });
      return suite.buildSuite({ spec, specPath, sessions, runDir, root: fx.makeRoot(), limits });
    };
    test.each([['API Error: 429 rate limit exceeded'], ['API Error: 529 overloaded_error'], ['402: credit balance is too low'], ['Failed to authenticate. API Error: 401']])(
      'is_error with "%s" is incomplete, counted in providerErrors',
      (text) => {
        const b = withErr({ result: text });
        const r = withRecord(b);
        expect(r.outcome).toBe('incomplete');
        expect(r.incompleteReason).toBe(`provider error: ${text}`);
        expect(b.log.results[0].providerErrors).toBe(1);
        expect(b.log.results[0].runs.find((x) => x.arm === 'with-skill').pass).toBeNull();
      },
    );
    test('an error subtype without is_error counts too', () => {
      expect(withRecord(withErr({ is_error: false, subtype: 'error_during_x', result: 'API Error: 503' })).outcome).toBe('incomplete');
    });
    test('exit 0 with such a result line is incomplete too', () => {
      expect(withRecord(withErr({ result: 'API Error: 429' }, 0)).outcome).toBe('incomplete');
    });
    test('a request the provider rejected (400, prompt too long) stays a fail', () => {
      expect(withRecord(withErr({ result: 'API Error: 400 invalid_request_error: prompt is too long' })).outcome).toBe('fail');
    });
    test('error text Sunstone cannot place stays a fail', () => {
      expect(withRecord(withErr({ result: 'something odd happened' })).outcome).toBe('fail');
    });
    test('a deliberate stop (max_turns, budget) is never a provider error', () => {
      expect(withRecord(withErr({ subtype: 'error_max_turns', result: 'API Error: 429' })).outcome).toBe('fail');
      expect(withRecord(withErr({ subtype: 'error_max_budget_usd', result: 'rate limit' })).outcome).toBe('fail');
    });
    test('a timeout wins over the result line', () => {
      expect(withRecord(withErr({ result: 'API Error: 429' }, 124)).outcome).toBe('timed_out');
    });
    test('the reason is redacted and cut like Sunstone', () => {
      const r = withRecord(withErr({ result: `API Error: 429 ${'x'.repeat(500)}` }));
      expect(r.incompleteReason.length).toBe('provider error: '.length + 160);
    });
  });

  test('a setup failure is incomplete with "setup failed"', () => {
    const o = outcomeOf({ exit_code: 1, session_id: null, setup_error: 'Spawn error: ENOENT', binary_checks: [] });
    expect(o.outcome).toBe('incomplete');
    expect(o.reason).toBe('setup failed: Spawn error: ENOENT');
    expect(o.b.log.results[0].setupFailures).toBe(1);
  });
  test('a spec with no binary checks is unverifiable (stored incomplete)', () => {
    const spec = fx.devLoopSpec({ binary_checks: [] });
    const b = build({ spec, entries: [withS({ binary_checks: [] }), base({ binary_checks: [] })] });
    const r = withRecord(b);
    expect(r.outcome).toBe('incomplete');
    expect(r.incompleteReason).toBe('unverifiable');
    expect(b.log.results[0].runs.find((x) => x.arm === 'with-skill').outcome).toBe('unverifiable');
    expect(b.log.results[0].withSkill.unverifiable).toBe(1);
  });
  test('exit 0 with no workspace to check is unverifiable', () => {
    const o = outcomeOf({ binary_checks: [] });
    expect(o.outcome).toBe('incomplete');
    expect(o.reason).toBe('unverifiable');
  });
  test('pass and fail from the checks', () => {
    expect(outcomeOf({}).outcome).toBe('pass');
    expect(outcomeOf({ binary_checks: [{ name: 'c1', passed: true }, { name: 'c2', passed: false }] }).outcome).toBe('fail');
  });

  test('a run the cap never started is an incomplete "budget exhausted" record, has no run-level object, and notRun counts it', () => {
    const spec = fx.devLoopSpec({ runs_per_variant: 3 });
    const b = build({ spec, entries: [withS(), base()], meta: { repeats: 3, repeats_source: 'eval' } });
    expect(b.log.records).toHaveLength(6);
    expect(b.log.records.map((r) => `${r.arm}#${r.run}:${r.outcome}`)).toEqual([
      'with-skill#1:pass', 'with-skill#2:incomplete', 'with-skill#3:incomplete',
      'baseline#1:pass', 'baseline#2:incomplete', 'baseline#3:incomplete',
    ]);
    for (const r of b.log.records.filter((x) => x.outcome === 'incomplete')) {
      expect(r).toMatchObject({ incompleteReason: 'budget exhausted', costUsd: null, durationMs: null, graders: [], invoked: null });
    }
    expect(b.log.results[0].runs).toHaveLength(2);
    expect(b.log.results[0].withSkill.notRun).toBe(2);
    expect(b.log.results[0].baseline.notRun).toBe(2);
    expect(b.log.results[0].providerErrors).toBe(0);
    expect(b.log.results[0].outcome).toBe('incomplete');
  });

  test('an estimated cost is the reservation with costEstimated', () => {
    const b = build({ entries: [withS({ cost_usd: null, cost_estimated: true, exit_code: null, binary_checks: [] }), base()] });
    expect(withRecord(b)).toMatchObject({ costUsd: 5, costEstimated: true });
    expect(b.log.totalCostUsd).toBe(5.5);
  });
});

describe('judge mapping (D6)', () => {
  const score = (overall) => {
    const b = build({ entries: [withS(), base()], stage: { 'framework-0': { scores: { 'code-quality': { overall, model: 'judge-x' } } }, 'baseline-0': { scores: { 'code-quality': { overall: 5 } } } } });
    const r = withRecord(b);
    return { r, g: r.graders.find((x) => x.type === 'judge'), b };
  };
  test.each([[5, 1], [1, 0], [3, 0.5], [5.25, 1], [0.75, 0]])('overall %s becomes score %s', (overall, expected) => {
    expect(score(overall).g.score).toBe(expected);
  });
  test('overall 3 passes the grader, never changes the outcome, and names the judge model', () => {
    const { r, g } = score(3);
    expect(g).toMatchObject({ type: 'judge', pass: true, judged: true });
    expect(g.detail).toBe('judged 0.5 by judge-x: code-quality 3/5');
    expect(r.outcome).toBe('pass');
    expect(r.judgeModel).toBe('judge-x');
  });
  test('a low score fails the grader and still leaves the outcome pass', () => {
    const { r, g } = score(1);
    expect(g.pass).toBe(false);
    expect(r.outcome).toBe('pass');
  });
  test('baseline records carry no judged grader even when a score file exists', () => {
    const { b } = score(4);
    const baseRec = b.log.records.find((x) => x.arm === 'baseline');
    expect(baseRec.graders.every((g) => g.type === 'binaryCheck')).toBe(true);
    expect(baseRec.judgeModel).toBeNull();
  });
  test('binary graders come first in spec order', () => {
    const { r } = score(4);
    expect(r.graders[0]).toEqual({ type: 'binaryCheck', pass: true, detail: 'c1' });
  });
});

describe('form (key order and shapes)', () => {
  const b = build({ entries: [withS(), base()], stage: { 'framework-0': { stream: 'skill', scores: { 'code-quality': { overall: 4 } } } } });
  test('top-level, per-eval, run-level and record key order equal the captured log', () => {
    expect(Object.keys(b.log)).toEqual(Object.keys(capLog));
    expect(Object.keys(b.log.results[0])).toEqual(Object.keys(capLog.results[0]));
    expect(Object.keys(b.log.results[0].runs[0])).toEqual(Object.keys(capLog.results[0].runs[0]));
    expect(Object.keys(b.log.records[0])).toEqual(Object.keys(capLog.records[0]));
    expect(Object.keys(b.log.results[0].evaluatedCopy)).toEqual(Object.keys(capLog.results[0].evaluatedCopy));
    expect(Object.keys(b.log.records[0].replay)).toEqual(Object.keys(capLog.records[0].replay).filter((k) => k !== 'command'));
  });
  test('the with-skill run reads skills from the stream and the model from init', () => {
    const run = b.log.results[0].runs[0];
    expect(run).toMatchObject({ invoked: true, invokedSkills: ['demo:s'], loadedSource: 'startup-event', turns: 3, claudeExitCode: 0, model: 'stub-model-1' });
    expect(b.log.results[0].runs[1].invoked).toBe(false);
  });
  test('identity: skill from the spec name, hashes from packages/, version from SKILL.md', () => {
    expect(b.log.records[0]).toMatchObject({ evalId: 'demo-skill', skill: 'demo-skill', skillVersion: '0.1.0', runtime: 'claude', invocationMode: 'plain' });
    expect(b.log.records[0].skillHash).not.toBe(b.log.results[0].evaluatedCopy.packageHash);
    expect(b.log.results[0].evaluatedCopy).toMatchObject({ packagePath: 'packages', workingTreeDiffers: null, changedFiles: [] });
  });
  test('sunstone.skill wins over the spec name and a skill with no directory falls back to the package hash', () => {
    const spec = fx.devLoopSpec({ name: 'my-eval', sunstone: { skill: 'no-such-dir' } });
    const c = build({ spec, entries: [withS(), base()] });
    expect(c.log.records[0].skill).toBe('no-such-dir');
    expect(c.log.records[0].skillHash).toBe(c.log.results[0].evaluatedCopy.packageHash);
    expect(c.log.records[0].skillVersion).toBeNull();
  });
  test('repeats and bar follow D20', () => {
    expect(b.log.results[0]).toMatchObject({ repeats: 1, repeatsSource: 'eval', bar: 1, barSource: 'scaled' });
    const f = build({ spec: fx.devLoopSpec({ runs_per_variant: 3 }), entries: [withS(), base()], meta: { repeats: 1, repeats_source: 'flag' } });
    expect(f.log.results[0]).toMatchObject({ repeats: 1, repeatsSource: 'flag' });
    expect(f.log.results[0].withSkill.notRun).toBe(0);
    const d = build({ entries: [withS(), base()], meta: { repeats: 1, repeats_source: 'default' } });
    expect(d.log.results[0].repeatsSource).toBe('default');
    expect(() => build({ spec: fx.devLoopSpec({ sunstone: { bar: 9 } }), entries: [withS(), base()] })).toThrow(/exceeds repeats/);
  });
  test('the file name is default-<stamp>.json', () => {
    expect(b.fileName).toMatch(/^default-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.json$/);
  });
  test('totals and header fields', () => {
    expect(b.log).toMatchObject({ requestedModel: null, model: 'default', runtime: 'claude', maxUsd: 50, concurrency: 2, timeoutSec: 600, totalCostUsd: 1, peakCommittedUsd: 10, passed: 1, failed: 0, incomplete: 0, providerErrored: 0, total: 1 });
    expect(b.log.cache).toEqual({ reused: 0, executed: 2, stored: 0, enabled: false });
  });
  test('a missing sunstone object is a SuiteError', () => {
    const spec = fx.devLoopSpec();
    expect(() => suite.buildSuite({ spec, specPath: fx.writeSpec(fx.tmp(), spec), sessions: { variants: [] }, runDir: fx.tmp(), root: fx.makeRoot(), limits })).toThrow(/no "sunstone" object/);
  });
});

describe('paths (D8)', () => {
  test('defaults, EVALS_RESULTS_DIR sibling baselines, and EVALS_BASELINES_DIR', () => {
    const root = fx.makeRoot();
    expect(suite.sunstonePaths({ EVALS_REPO_ROOT: root })).toMatchObject({ root, resultsDir: path.join(root, 'evals', 'results'), baselinesDir: path.join(root, 'evals', 'baselines') });
    const out = fx.tmp();
    expect(suite.sunstonePaths({ EVALS_REPO_ROOT: root, EVALS_RESULTS_DIR: path.join(out, 'results') })).toMatchObject({ resultsDir: path.join(out, 'results'), baselinesDir: path.join(out, 'baselines') });
    expect(suite.sunstonePaths({ EVALS_REPO_ROOT: root, EVALS_BASELINES_DIR: '/x/b' }).baselinesDir).toBe('/x/b');
    expect(suite.sunstonePaths({}).root).toBe(suite.REPO_ROOT);
  });
  test('a root without packages/ is refused', () => {
    expect(() => suite.sunstonePaths({ EVALS_REPO_ROOT: fx.tmp() })).toThrow(/packages/);
  });
});

describe('baseline rules and exit codes', () => {
  const run = ({ entries, over = {}, spec, baselines } = {}) => {
    const root = fx.makeRoot();
    const b = build({ spec, entries: entries || [withS(), base({ binary_checks: [{ name: 'c1', passed: false }] })], root });
    const baselinesDir = baselines || path.join(fx.tmp(), 'baselines');
    const r = suite.applyBaselines({ evalResult: b.evalResult, ctx: b.ctx, baselinesDir, root, ...over });
    return { r, b, baselinesDir };
  };
  test('no-baseline writes one; a second identical run is ok and rewrites it', () => {
    const first = run();
    expect(first.r.status).toBe('no-baseline');
    expect(fs.existsSync(path.join(first.baselinesDir, 'claude', 'demo-skill.json'))).toBe(true);
    const second = run({ baselines: first.baselinesDir });
    expect(second.r.status).toBe('ok');
    expect(second.r.written).toMatch(/demo-skill\.json$/);
  });
  test('a regression is reported, not written, unless --update-baselines', () => {
    const first = run();
    const failing = fx.devLoopSpec();
    const root = fx.makeRoot();
    // the committed baseline is reliable; now with-skill fails
    const b = build({ spec: failing, entries: [withS({ binary_checks: [{ name: 'c1', passed: false }] }), base()], root });
    const committed = JSON.parse(fs.readFileSync(path.join(first.baselinesDir, 'claude', 'demo-skill.json'), 'utf8'));
    committed.evalVersion = b.ctx.evalVersion; // like for like
    committed.model = 'stub-model-1';
    fs.writeFileSync(path.join(first.baselinesDir, 'claude', 'demo-skill.json'), JSON.stringify(committed, null, 2));
    const r = suite.applyBaselines({ evalResult: b.evalResult, ctx: b.ctx, baselinesDir: first.baselinesDir, root });
    expect(r.status).toBe('regression');
    expect(r.regression).toBe(true);
    expect(r.written).toBeNull();
    const forced = suite.applyBaselines({ evalResult: b.evalResult, ctx: b.ctx, baselinesDir: first.baselinesDir, root, updateBaselines: true });
    expect(forced.written).toMatch(/demo-skill\.json$/);
  });
  test('model unknown never writes a baseline without --update-baselines', () => {
    const root = fx.makeRoot();
    const b = build({ entries: [withS(), base()], stage: { 'framework-0': { stream: 'none' }, 'baseline-0': { stream: 'none' } }, root });
    const dir = path.join(fx.tmp(), 'baselines');
    const r = suite.applyBaselines({ evalResult: b.evalResult, ctx: b.ctx, baselinesDir: dir, root });
    expect(r.written).toBeNull();
    expect(r.lines.join('\n')).toMatch(/unknown/);
  });
  test('an incomplete eval is never written', () => {
    const root = fx.makeRoot();
    const b = build({ entries: [withS({ exit_code: 1, binary_checks: [] }), base()], stage: { 'framework-0': { stream: 'noresult', stderr: 'boom' } }, root });
    const r = suite.applyBaselines({ evalResult: b.evalResult, ctx: b.ctx, baselinesDir: path.join(fx.tmp(), 'b'), root });
    expect(r.written).toBeNull();
    expect(r.status).toBe('incomplete');
  });
  test('exitCodeFor: 2 > 1 > 4 > 0', () => {
    const log = (o) => ({ failed: 0, incomplete: 0, providerErrored: 0, ...o });
    expect(exitCodeFor({ log: log({ failed: 1 }), storeErrors: 1 })).toBe(2);
    expect(exitCodeFor({ log: log({ incomplete: 1 }), regressions: 1 })).toBe(1);
    expect(exitCodeFor({ log: log({ failed: 1, incomplete: 1 }) })).toBe(1);
    expect(exitCodeFor({ log: log({ incomplete: 1 }) })).toBe(4);
    expect(exitCodeFor({ log: log({ providerErrored: 1 }) })).toBe(4);
    expect(exitCodeFor({ log: log({}) })).toBe(0);
  });
});
const exitCodeFor = suite.exitCodeFor;
