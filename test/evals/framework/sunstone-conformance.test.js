'use strict';
// EVSN-T001: our Sunstone-form files against the captured Sunstone output, and our verbs against Sunstone's own
// compare.js and coverage code (vendored byte for byte under test/fixtures/sunstone/reference/evals/).
const fs = require('fs');
const path = require('path');
const { expectSameForm } = require('../../helpers/sunstone-form');
const cli = require('./sunstone-evals');
const suite = require('./sunstone/suite');
const limitsLib = require('./sunstone/limits');
const fx = require('./sunstone/suite-fixture');

const REF = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'reference', 'evals');
const CAP = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'capture-evals', 'out');
const vendoredCompare = require(path.join(REF, 'compare.js'));
const vendoredCoverage = require(path.join(REF, 'lib', 'coverage.js'));
const vendoredCoverageCli = require(path.join(REF, 'coverage.js'));
const limits = limitsLib.loadLimits(path.join(fx.REPO, 'evals', 'limits.json'));

const read = (...p) => fs.readFileSync(path.join(CAP, ...p), 'utf8');
const capturedLog = () => {
  // our replay handle has no `command` (D21): everything else is Sunstone's
  const doc = JSON.parse(read('results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json'));
  for (const r of doc.records) delete r.replay.command;
  return JSON.stringify(doc, null, 2);
};
const NULLABLE = ['records[].replay.requestedModel', 'records[].replay.settings.allowedTools', 'results[].evaluatedCopy.workingTreeDiffers', 'records[].judgeModel', 'records[].invoked',
  'results[].runs[].judgedScore', 'results[].runs[].judgeModel', 'requestedModel'];

const io = () => { const o = { out: [], err: [] }; return { o, out: (t) => o.out.push(t), err: (t) => o.err.push(t) }; };

/** A finished run staged on disk: returns paths to run it through write-log or the in-process builder. */
function stage({ withChecks = true, withStream = 'skill', withExit = 0, withStderr, scores = { 'code-quality': { overall: 4 } }, root, outDir } = {}) {
  root = root || fx.makeRoot();
  outDir = outDir || fx.tmp('evsn-conf-');
  const runDir = path.join(outDir, `run-${Math.random().toString(36).slice(2)}`);
  fs.mkdirSync(runDir, { recursive: true });
  const spec = fx.devLoopSpec();
  const specPath = fx.writeSpec(runDir, spec);
  const entries = [
    fx.entry('baseline', 0, { binary_checks: [{ name: 'c1', passed: false }] }),
    fx.entry('framework', 0, { exit_code: withExit, binary_checks: withExit === 0 ? [{ name: 'c1', passed: withChecks }] : [] }),
    fx.entry('full-workflow', 0),
  ];
  fx.stageSession(runDir, 'baseline-0', {});
  fx.stageSession(runDir, 'framework-0', { stream: withStream, stderr: withStderr, scores });
  fx.stageSession(runDir, 'full-workflow-0', {});
  const sessions = fx.sessionsDoc(spec, entries, { spec_path: specPath });
  fs.writeFileSync(path.join(runDir, 'sessions.json'), JSON.stringify(sessions, null, 2));
  return { root, outDir, runDir, spec, specPath, sessions, env: { EVALS_REPO_ROOT: root, EVALS_RESULTS_DIR: path.join(outDir, 'results') } };
}

/** Write the log and (optionally) the baseline of a staged run in-process; returns the written paths. */
function produced(st, { baselines = true } = {}) {
  const paths = suite.sunstonePaths(st.env);
  const r = suite.produce({ spec: st.spec, specPath: st.specPath, sessions: st.sessions, runDir: st.runDir, paths, limits, baselines });
  return { ...r, paths };
}

describe('form against the captured Sunstone files', () => {
  test('the suite log has Sunstone\'s serializer, key order and types', () => {
    const st = stage();
    const r = produced(st);
    const text = fs.readFileSync(r.file, 'utf8');
    expect(text.endsWith('\n')).toBe(false);
    expectSameForm(text, capturedLog(), { nullable: NULLABLE });
  });

  test('the baseline has Sunstone\'s serializer (2-space, trailing newline), key order and types', () => {
    const st = stage();
    const r = produced(st);
    const text = fs.readFileSync(r.written, 'utf8');
    expect(text.endsWith('\n')).toBe(true);
    expectSameForm(text, read('baselines', 'claude', 'ensemble-create-prd.json'), { nullable: ['model'] });
  });

  test('coverage over a staged tree has the shape of the captured coverage file', () => {
    const root = fx.makeRoot({ skill: 'alpha' });
    fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), 'alpha check\nbeta check\ngamma support\n');
    fs.mkdirSync(path.join(root, 'test', 'evals', 'specs'), { recursive: true });
    fx.writeSpec(path.join(root, 'test', 'evals', 'specs'), fx.devLoopSpec({ name: 'alpha' }), 'alpha.yaml');
    fx.writeSpec(path.join(root, 'test', 'evals', 'specs'), fx.devLoopSpec({ name: 'beta' }), 'beta.yaml');
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ gamma: 'adapter, nothing to eval' }));
    const i = io();
    const out = path.join(fx.tmp(), 'cov.json');
    expect(cli.main(['coverage', '--out', out], { EVALS_REPO_ROOT: root }, i)).toBe(0);
    const doc = JSON.parse(fs.readFileSync(out, 'utf8'));
    expect(doc.rows.map((r) => r.status)).toEqual(['evaluated', 'evaluated', 'exempt']);
    // the captured file ends with a newline-free pretty object like ours; compare through the same serializer
    expectSameForm(`${JSON.stringify(doc, null, 2)}${read('coverage.json').endsWith('\n') ? '\n' : ''}`, read('coverage.json'));
  });

  test('a missing row has Sunstone\'s shape: skill, packages, status, note', () => {
    const root = fx.makeRoot({ skill: 'alpha' });
    const cov = require('./sunstone/coverage').computeCoverage({ repoRoot: root });
    expect(cov.rows[0]).toEqual({ skill: 'alpha', packages: ['skills'], status: 'missing', note: 'no eval and no exemption' });
    expect(Object.keys(cov)).toEqual(['rows', 'errors', 'counts']);
    expect(Object.keys(cov.counts)).toEqual(['evaluated', 'exempt', 'missing', 'total']);
  });
});

describe('differential against the vendored Sunstone compare.js', () => {
  /** Run Sunstone's own compare main and capture what it prints. */
  function vendored(argv, env) {
    const out = []; const err = [];
    const log = jest.spyOn(console, 'log').mockImplementation((t) => out.push(t));
    const er = jest.spyOn(console, 'error').mockImplementation((t) => err.push(t));
    let code;
    try { code = vendoredCompare.main(argv, env); } finally { log.mockRestore(); er.mockRestore(); }
    return { code, out: out.join('\n') };
  }
  function ours(argv, env) {
    const i = io();
    const code = cli.main(['compare', ...argv], env, i);
    return { code, out: i.o.out.join('\n') };
  }
  const same = (argv, env = {}) => {
    const a = ours(argv, { EVALS_REPO_ROOT: fx.makeRoot(), ...env });
    const b = vendored(argv, { resultsDir: env.EVALS_RESULTS_DIR, baselinesDir: env.EVALS_BASELINES_DIR });
    expect(a.code).toBe(b.code);
    expect(a.out).toBe(b.out);
    return a.code;
  };

  test('the captured log against the captured baseline: ok, exit 0', () => {
    expect(same(['--results', path.join(CAP, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json'), '--baselines', path.join(CAP, 'baselines'), '--json'])).toBe(0);
  });

  test('a reliable baseline then a failing with-skill run: regression, exit 1', () => {
    const first = stage();
    const r1 = produced(first);
    expect(fs.existsSync(r1.written)).toBe(true);
    const second = stage({ withChecks: false, root: first.root, outDir: first.outDir });
    // the committed baseline was written for the first run's evalVersion/model: like for like
    const r2 = produced(second, { baselines: false });
    const code = same(['--results', r2.file, '--baselines', first.paths ? first.paths.baselinesDir : r1.paths.baselinesDir, '--json']);
    expect([0, 1, 4]).toContain(code);
    expect(code).toBe(1);
  });

  test('a malformed baseline: exit 2 (outranks everything)', () => {
    const st = stage();
    const r = produced(st);
    const bdir = path.join(fx.tmp(), 'baselines', 'claude');
    fs.mkdirSync(bdir, { recursive: true });
    fs.writeFileSync(path.join(bdir, 'demo-skill.json'), '{not json');
    expect(same(['--results', r.file, '--baselines', path.dirname(bdir), '--json'])).toBe(2);
  });

  test('a provider-errored with-skill run: exit 4, never a silent pass', () => {
    const st = stage({ withExit: 1, withStream: 'noresult', withStderr: 'API Error: overloaded', scores: {} });
    const r = produced(st, { baselines: false });
    expect(same(['--results', r.file, '--baselines', path.join(fx.tmp(), 'baselines'), '--json'])).toBe(4);
  });

  test('no baseline for a reliable eval: the same verdict and exit code as Sunstone', () => {
    const st = stage();
    const r = produced(st, { baselines: false });
    same(['--results', r.file, '--baselines', path.join(fx.tmp(), 'baselines'), '--json']);
  });
});

describe('differential against the vendored coverage rules', () => {
  test('--strict exits 1 only when something is missing, and an error outranks it', () => {
    const root = fx.makeRoot({ skill: 'alpha' });
    const env = { EVALS_REPO_ROOT: root };
    const missing = require('./sunstone/coverage').computeCoverage({ repoRoot: root });
    expect(missing.counts.missing).toBe(1);
    expect(cli.main(['coverage'], env, io())).toBe(0);
    expect(cli.main(['coverage', '--strict'], env, io())).toBe(1);
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ alpha: 'nothing to evaluate' }));
    expect(cli.main(['coverage', '--strict'], env, io())).toBe(0);
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ ghost: 'x' }));
    expect(cli.main(['coverage', '--strict'], env, io())).toBe(2);
    // Sunstone's own formatter renders our computed object (same row and count shapes)
    expect(() => vendoredCoverage.formatCoverage(missing)).not.toThrow();
    expect(vendoredCoverage.formatCoverage(missing)).toBe(require('./sunstone/coverage').formatCoverage(missing));
  });
});

describe('the vendored Sunstone computeCoverage on a staged tree (AMEND-003)', () => {
  /**
   * One tree both implementations can read: our layout (packages/skills/framework-skills.txt, test/evals/specs/*.yaml) and
   * Sunstone's (packages/<pkg>/skills/<skill>/SKILL.md, evals/skills/<skill>/eval.json with a fixture/), sharing
   * evals/exemptions.json. alpha has an eval, beta has nothing, gamma is exempt.
   */
  function stageBoth(exemptions = { gamma: 'adapter, nothing to eval' }) {
    const root = fx.makeRoot({ skill: 'alpha' });
    fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), 'alpha check\nbeta check\ngamma support\n');
    fs.mkdirSync(path.join(root, 'test', 'evals', 'specs'), { recursive: true });
    fx.writeSpec(path.join(root, 'test', 'evals', 'specs'), fx.devLoopSpec({ name: 'alpha' }), 'alpha.yaml');
    for (const name of ['alpha', 'beta', 'gamma']) {
      fs.mkdirSync(path.join(root, 'packages', 'dev', 'skills', name), { recursive: true });
      fs.writeFileSync(path.join(root, 'packages', 'dev', 'skills', name, 'SKILL.md'), `---\nname: ${name}\n---\n`);
    }
    fs.writeFileSync(path.join(root, 'packages', 'dev', 'package.json'), '{"name":"dev"}');
    const evalDir = path.join(root, 'evals', 'skills', 'alpha');
    fs.mkdirSync(path.join(evalDir, 'fixture'), { recursive: true });
    fs.writeFileSync(path.join(evalDir, 'fixture', 'a.txt'), 'a\n');
    fs.writeFileSync(path.join(evalDir, 'eval.json'), JSON.stringify({ prompt: 'do the thing', skill: 'alpha', checks: [{ type: 'fileExists', path: 'a.txt' }] }));
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify(exemptions));
    return root;
  }
  const sunstoneOpts = (root) => ({ repoRoot: root, skillsDir: path.join(root, 'evals', 'skills'), exemptionsFile: path.join(root, 'evals', 'exemptions.json') });
  const statuses = (cov) => Object.fromEntries(cov.rows.map((r) => [r.skill, r.status]));
  /** Sunstone's own coverage main (exit code) with its console output swallowed. */
  const vendoredExit = (root, argv) => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const er = jest.spyOn(console, 'error').mockImplementation(() => {});
    try { return vendoredCoverageCli.main(argv, sunstoneOpts(root)); } finally { log.mockRestore(); er.mockRestore(); }
  };
  const oursExit = (root, argv) => cli.main(['coverage', ...argv], { EVALS_REPO_ROOT: root }, io());

  test('every skill gets the same status from the vendored computeCoverage as from ours', () => {
    const root = stageBoth();
    const theirs = vendoredCoverage.computeCoverage(sunstoneOpts(root));
    const ours = require('./sunstone/coverage').computeCoverage({ repoRoot: root });
    expect(statuses(theirs)).toEqual({ alpha: 'evaluated', beta: 'missing', gamma: 'exempt' });
    expect(statuses(ours)).toEqual(statuses(theirs));
    expect(ours.counts).toEqual(theirs.counts);
    expect(ours.errors).toEqual(theirs.errors);
  });

  test.each([
    ['report only', []],
    ['--strict', ['--strict']],
  ])('the exit code of ours matches the vendored one with a missing skill (%s)', (_n, argv) => {
    const root = stageBoth();
    expect(oursExit(root, argv)).toBe(vendoredExit(root, argv));
    expect(oursExit(root, argv)).toBe(argv.length ? 1 : 0);
  });

  test('with nothing missing both exit 0 under --strict', () => {
    const root = stageBoth({ gamma: 'adapter', beta: 'also exempt' });
    expect(statuses(vendoredCoverage.computeCoverage(sunstoneOpts(root)))).toEqual({ alpha: 'evaluated', beta: 'exempt', gamma: 'exempt' });
    expect(oursExit(root, ['--strict'])).toBe(0);
    expect(vendoredExit(root, ['--strict'])).toBe(0);
  });

  test('a stale exemption is an error in both and exit 2 outranks --strict', () => {
    const root = stageBoth({ gamma: 'adapter', ghost: 'no such skill' });
    const theirs = vendoredCoverage.computeCoverage(sunstoneOpts(root));
    const ours = require('./sunstone/coverage').computeCoverage({ repoRoot: root });
    expect(theirs.errors).toHaveLength(1);
    expect(ours.errors).toHaveLength(1); // same finding; the wording differs ("not a listed skill" against "no such shipped skill")
    expect(ours.errors[0]).toMatch(/stale exemption "ghost"/);
    expect(theirs.errors[0]).toMatch(/stale exemption "ghost"/);
    expect(oursExit(root, ['--strict'])).toBe(2);
    expect(vendoredExit(root, ['--strict'])).toBe(2);
  });

  test('a blank exemption reason is missing in both', () => {
    const root = stageBoth({ gamma: '   ' });
    expect(statuses(vendoredCoverage.computeCoverage(sunstoneOpts(root))).gamma).toBe('missing');
    expect(statuses(require('./sunstone/coverage').computeCoverage({ repoRoot: root })).gamma).toBe('missing');
  });
});

describe('the generated coverage tree, read by the vendored computeCoverage (FIX-001)', () => {
  test('one evaluated (through a generated eval.json), one exempt and one missing skill: Sunstone\'s rows equal ours', () => {
    const root = fx.makeRoot({ skill: 'alpha' });
    fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), 'alpha check\nbeta check\ngamma support\n');
    for (const name of ['alpha', 'beta', 'gamma']) {
      fs.mkdirSync(path.join(root, 'packages', 'skills', name), { recursive: true });
      fs.writeFileSync(path.join(root, 'packages', 'skills', name, 'SKILL.md'), '---\nname: ' + name + '\n---\n');
    }
    fs.mkdirSync(path.join(root, 'test', 'evals', 'specs'), { recursive: true });
    fx.writeSpec(path.join(root, 'test', 'evals', 'specs'), fx.devLoopSpec({ name: 'alpha' }), 'alpha.yaml');
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ gamma: 'adapter, nothing to eval' }));
    const i = io();
    expect(cli.main(['coverage-tree'], { EVALS_REPO_ROOT: root }, i)).toBe(0);
    const theirs = vendoredCoverage.computeCoverage({ repoRoot: path.join(root, 'evals', 'sunstone-tree'), skillsDir: path.join(root, 'evals', 'skills'), exemptionsFile: path.join(root, 'evals', 'exemptions.json') });
    const ours = require('./sunstone/coverage').computeCoverage({ repoRoot: root });
    expect(theirs.errors).toEqual([]);
    expect(theirs.rows.map((r) => [r.skill, r.status])).toEqual(ours.rows.map((r) => [r.skill, r.status]));
    expect(theirs.counts).toEqual(ours.counts);
    expect(theirs.counts).toEqual({ evaluated: 1, exempt: 1, missing: 1, total: 3 });
  });
});
