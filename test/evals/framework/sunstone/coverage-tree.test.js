'use strict';
// FIX-001: the coverage-tree writer, checked by running Sunstone's own unchanged loader over what it writes.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cli = require('../sunstone-evals');
const ourCoverage = require('./coverage');
const tree = require('./coverage-tree');
const fx = require('./suite-fixture');
const { runBinaryChecks } = require('../run-eval');

const REF = path.join(fx.REPO, 'test', 'fixtures', 'sunstone', 'reference', 'evals', 'lib');
const vendored = require(path.join(REF, 'coverage.js'));
const graders = require(path.join(REF, 'graders.js'));

const io = () => { const o = { out: [], err: [] }; return { o, out: (t) => o.out.push(t), err: (t) => o.err.push(t) }; };
const run = (root, argv = []) => { const i = io(); const code = cli.main(['coverage-tree', ...argv], { EVALS_REPO_ROOT: root }, i); return { code, out: i.o.out.join('\n'), err: i.o.err.join('\n') }; };
const treeDir = (root) => path.join(root, 'evals', 'sunstone-tree');
const sunstoneOf = (root, dir) => vendored.computeCoverage({ repoRoot: dir || treeDir(root), skillsDir: path.join(root, 'evals', 'skills'), exemptionsFile: path.join(root, 'evals', 'exemptions.json') });
const statuses = (c) => c.rows.map((r) => [r.skill, r.status]);

function listed(root) {
  return fs.readFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/)[0]);
}

/** A temp root listing the given skills, each with a SKILL.md; setting on. */
function rootWith(skills, enabled = true) {
  const root = fx.makeRoot({ enabled, skill: skills[0] });
  fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), skills.map((s) => s + ' check').join('\n') + '\n');
  for (const s of skills) {
    fs.mkdirSync(path.join(root, 'packages', 'skills', s), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages', 'skills', s, 'SKILL.md'), '---\nname: ' + s + '\n---\nbody of ' + s + '\n');
  }
  return root;
}
const specsDir = (root) => { const d = path.join(root, 'test', 'evals', 'specs'); fs.mkdirSync(d, { recursive: true }); return d; };
const addSpec = (root, skill, over = {}, file = skill + '.yaml') => fx.writeSpec(specsDir(root), fx.devLoopSpec({ name: skill, ...over }), file);

/** Every file under dir with its hash, for before/after comparisons. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) out[path.relative(dir, p)] = 'link:' + fs.readlinkSync(p);
      else if (e.isDirectory()) { out[path.relative(dir, p) + '/'] = 'dir'; walk(p); } else out[path.relative(dir, p)] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  };
  walk(dir);
  return out;
}

describe('against this repository\'s skill list (a temp copy of it)', () => {
  const REPO_LIST = fs.readFileSync(path.join(fx.REPO, 'packages', 'skills', 'framework-skills.txt'), 'utf8');
  function copy() {
    const root = fx.tmp('evsn-ct-');
    fs.mkdirSync(path.join(root, 'packages', 'skills'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), REPO_LIST);
    for (const s of REPO_LIST.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/)[0])) {
      fs.mkdirSync(path.join(root, 'packages', 'skills', s), { recursive: true });
      fs.copyFileSync(path.join(fx.REPO, 'packages', 'skills', s, 'SKILL.md'), path.join(root, 'packages', 'skills', s, 'SKILL.md'));
    }
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
    fs.mkdirSync(path.join(root, 'evals'), { recursive: true });
    fs.copyFileSync(path.join(fx.REPO, 'evals', 'limits.json'), path.join(root, 'evals', 'limits.json'));
    return root;
  }

  test('without the writer Sunstone sees nothing; with it, one row per listed skill and the same statuses as the port', () => {
    const root = copy();
    const before = sunstoneOf(root, root);
    expect(before.counts).toEqual({ evaluated: 0, exempt: 0, missing: 0, total: 0 });
    const r = run(root);
    expect(r).toMatchObject({ code: 0, err: '' });
    const theirs = sunstoneOf(root);
    const ours = ourCoverage.computeCoverage({ repoRoot: root });
    expect(theirs.errors).toEqual([]);
    expect(theirs.rows).toHaveLength(listed(root).length);
    expect(theirs.rows).toHaveLength(16);
    expect(statuses(theirs)).toEqual(statuses(ours));
    expect(theirs.counts).toEqual(ours.counts);
    expect(theirs.counts).toEqual({ evaluated: 0, exempt: 0, missing: 16, total: 16 });
  });

  test('the tree holds real directories with SKILL.md copied from packages/skills only', () => {
    const root = copy();
    fs.mkdirSync(path.join(root, '.claude', 'skills', 'verify-flow-as-built'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', 'skills', 'verify-flow-as-built', 'SKILL.md'), 'WRONG');
    expect(run(root).code).toBe(0);
    const f = path.join(treeDir(root), 'packages', 'skills', 'skills', 'verify-flow-as-built');
    expect(fs.lstatSync(f).isDirectory()).toBe(true);
    expect(fs.readFileSync(path.join(f, 'SKILL.md'), 'utf8')).toBe(fs.readFileSync(path.join(fx.REPO, 'packages', 'skills', 'verify-flow-as-built', 'SKILL.md'), 'utf8'));
    expect(fs.readdirSync(path.join(treeDir(root), 'packages'))).toEqual(['skills']);
  });
});

describe('a root with one evaluated, one exempt and one missing skill', () => {
  function staged() {
    const root = rootWith(['alpha', 'beta', 'gamma']);
    addSpec(root, 'alpha', { description: 'the alpha eval', test_case: { base_prompt: 'do alpha' }, runs_per_variant: 3, sunstone: { bar: 2 } });
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ gamma: 'adapter, nothing to eval' }));
    return root;
  }

  test('Sunstone reads the generated eval.json: statuses and counts equal the port\'s, no errors', () => {
    const root = staged();
    expect(run(root).code).toBe(0);
    const theirs = sunstoneOf(root);
    const ours = ourCoverage.computeCoverage({ repoRoot: root });
    expect(theirs.errors).toEqual([]);
    expect(statuses(theirs)).toEqual([['alpha', 'evaluated'], ['beta', 'missing'], ['gamma', 'exempt']]);
    expect(statuses(theirs)).toEqual(statuses(ours));
    expect(theirs.counts).toEqual(ours.counts);
    const def = JSON.parse(fs.readFileSync(path.join(root, 'evals', 'skills', 'alpha', 'eval.json'), 'utf8'));
    expect(def).toMatchObject({ id: 'alpha', skill: 'alpha', description: 'the alpha eval', runtimes: ['claude'], prompt: 'do alpha', repeats: 3, bar: 2 });
    expect(def.checks).toHaveLength(1);
    expect(def.checks[0].type).toBe('testsPass');
    expect(fs.existsSync(path.join(root, 'evals', 'skills', 'alpha', 'fixture', 'README.md'))).toBe(true);
    expect(fs.readFileSync(path.join(root, 'evals', 'skills', 'alpha', '.gitignore'), 'utf8')).toBe('*\n');
    expect(fs.existsSync(path.join(root, 'evals', 'skills', 'beta'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'evals', 'skills', 'gamma'))).toBe(false);
  });

  test('a second run changes nothing and still succeeds', () => {
    const root = staged();
    expect(run(root).code).toBe(0);
    const a = snapshot(root);
    expect(run(root).code).toBe(0);
    expect(snapshot(root)).toEqual(a);
  });

  test('coverage stays read-only', () => {
    const root = staged();
    const a = snapshot(root);
    expect(cli.main(['coverage'], { EVALS_REPO_ROOT: root }, io())).toBe(0);
    expect(snapshot(root)).toEqual(a);
  });
});

describe('the gate', () => {
  test('setting off: says so, exit 0, nothing written', () => {
    const root = rootWith(['alpha'], false);
    addSpec(root, 'alpha');
    const a = snapshot(root);
    const r = run(root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/sunstoneMetrics is off/);
    expect(snapshot(root)).toEqual(a);
  });

  test('an unknown flag and a stray argument are exit 2', () => {
    const root = rootWith(['alpha']);
    expect(run(root, ['--nope']).code).toBe(2);
    expect(run(root, ['extra']).code).toBe(2);
    expect(fs.existsSync(treeDir(root))).toBe(false);
  });
});

describe('refusals leave existing content unchanged (exit 2)', () => {
  const unchanged = (root, fn) => { const a = snapshot(root); const r = fn(); expect(r.code).toBe(2); expect(snapshot(root)).toEqual(a); return r; };

  test('an unmarked evals/skills/<skill> with an eval.json', () => {
    const root = rootWith(['alpha', 'beta']);
    addSpec(root, 'alpha');
    const d = path.join(root, 'evals', 'skills', 'beta');
    fs.mkdirSync(path.join(d, 'fixture'), { recursive: true });
    fs.writeFileSync(path.join(d, 'eval.json'), '{}');
    const r = unchanged(root, () => run(root));
    expect(r.err).toMatch(/not generate|not marked/);
    expect(fs.existsSync(treeDir(root))).toBe(false);
  });

  test('an unmarked folder where one would be generated', () => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha');
    fs.mkdirSync(path.join(root, 'evals', 'skills', 'alpha'), { recursive: true });
    fs.writeFileSync(path.join(root, 'evals', 'skills', 'alpha', 'mine.txt'), 'hand written');
    unchanged(root, () => run(root));
  });

  test('an unmarked --dir', () => {
    const root = rootWith(['alpha']);
    const d = path.join(root, 'out');
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, 'keep.txt'), 'x');
    unchanged(root, () => run(root, ['--dir', d]));
  });

  test.each(['packages', 'packages/skills', 'evals/skills', 'evals/skills/x', '.'])('--dir %s is refused', (rel) => {
    const root = rootWith(['alpha']);
    fs.mkdirSync(path.join(root, 'evals', 'skills'), { recursive: true });
    unchanged(root, () => run(root, ['--dir', path.join(root, rel)]));
  });

  test.each([['packages', 'new'], ['packages', 'a/b'], ['evals/skills', 'new']])('--dir through a link outside the repository into %s (%s) is refused', (rel, tail) => {
    const root = rootWith(['alpha']);
    fs.mkdirSync(path.join(root, rel), { recursive: true });
    const link = path.join(fx.tmp('evsn-ct-link-'), 'link');
    fs.symlinkSync(path.join(root, rel), link);
    unchanged(root, () => run(root, ['--dir', path.join(link, tail)]));
  });

  test('--dir that differs from packages/ only in case is refused', () => {
    const root = rootWith(['alpha']);
    unchanged(root, () => run(root, ['--dir', path.join(root, 'Packages', 'new')]));
  });

  test('--dir above the repository root is refused', () => {
    const root = rootWith(['alpha']);
    unchanged(root, () => run(root, ['--dir', path.dirname(root)]));
  });

  test('a symlinked tree, a symlinked skill folder and a symlinked evals/skills', () => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha');
    const elsewhere = fx.tmp('evsn-ct-elsewhere-');
    fs.symlinkSync(elsewhere, treeDir(root));
    unchanged(root, () => run(root));
    fs.unlinkSync(treeDir(root));
    fs.mkdirSync(path.join(root, 'evals', 'skills'), { recursive: true });
    fs.symlinkSync(elsewhere, path.join(root, 'evals', 'skills', 'alpha'));
    unchanged(root, () => run(root));
    fs.unlinkSync(path.join(root, 'evals', 'skills', 'alpha'));
    fs.rmdirSync(path.join(root, 'evals', 'skills'));
    fs.symlinkSync(elsewhere, path.join(root, 'evals', 'skills'));
    unchanged(root, () => run(root));
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });

  test.each([
    ['a file added to the tree', (root) => fs.writeFileSync(path.join(treeDir(root), 'packages', 'skills', 'skills', 'alpha', 'extra.md'), 'x')],
    ['a file edited in the tree', (root) => fs.appendFileSync(path.join(treeDir(root), 'packages', 'skills', 'skills', 'alpha', 'SKILL.md'), 'edit')],
    ['a file added to a generated eval folder', (root) => fs.writeFileSync(path.join(root, 'evals', 'skills', 'alpha', 'rubric.md'), 'x')],
    ['eval.json edited', (root) => fs.appendFileSync(path.join(root, 'evals', 'skills', 'alpha', 'eval.json'), ' ')],
    ['a file added under fixture', (root) => fs.writeFileSync(path.join(root, 'evals', 'skills', 'alpha', 'fixture', 'a.txt'), 'x')],
  ])('%s', (_n, tamper) => {
    const root = rootWith(['alpha', 'beta']);
    addSpec(root, 'alpha');
    expect(run(root).code).toBe(0);
    tamper(root);
    unchanged(root, () => run(root));
  });

  test('a stale exemption', () => {
    const root = rootWith(['alpha']);
    fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), JSON.stringify({ ghost: 'no such skill' }));
    const r = unchanged(root, () => run(root));
    expect(r.err).toMatch(/stale exemption "ghost"/);
    expect(fs.existsSync(treeDir(root))).toBe(false);
  });

  test('a listed skill with no SKILL.md', () => {
    const root = rootWith(['alpha']);
    fs.rmSync(path.join(root, 'packages', 'skills', 'alpha', 'SKILL.md'));
    unchanged(root, () => run(root));
  });
});

describe('what a spec turns into', () => {
  test('two skills whose specs share a name are both evaluated in Sunstone\'s result', () => {
    const root = rootWith(['alpha', 'beta']);
    addSpec(root, 'shared', { sunstone: { skill: 'alpha' } }, 'a.yaml');
    addSpec(root, 'shared', { sunstone: { skill: 'beta' } }, 'b.yaml');
    expect(run(root).code).toBe(0);
    const theirs = sunstoneOf(root);
    expect(theirs.errors).toEqual([]);
    expect(statuses(theirs)).toEqual([['alpha', 'evaluated'], ['beta', 'evaluated']]);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'evals', 'skills', 'beta', 'eval.json'), 'utf8')).id).toBe('beta');
  });

  test('a spec with a top-level prompt works', () => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha', { prompt: 'top level prompt', test_case: undefined });
    expect(run(root).code).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'evals', 'skills', 'alpha', 'eval.json'), 'utf8')).prompt).toBe('top level prompt');
    expect(statuses(sunstoneOf(root))).toEqual([['alpha', 'evaluated']]);
  });

  test('a further spec for the same skill is named in the output and the status is unchanged', () => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha', {}, 'a1.yaml');
    addSpec(root, 'alpha', {}, 'a2.yaml');
    const r = run(root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/a2\.yaml/);
    expect(statuses(sunstoneOf(root))).toEqual([['alpha', 'evaluated']]);
  });

  test.each([
    ['no prompt', { test_case: {} }],
    ['no binary check', { binary_checks: [] }],
    ['a prompt starting with "-"', { test_case: { base_prompt: '-rf' } }],
    ['a prompt starting with "@"', { test_case: { base_prompt: '@file' } }],
    ['a prompt starting with "/"', { test_case: { base_prompt: '/plan x' } }],
    ['a bar above repeats', { runs_per_variant: 1, sunstone: { bar: 2 } }],
  ])('%s: exit 2 naming the spec, nothing written', (_n, over) => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha', over);
    const a = snapshot(root);
    const r = run(root);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/spec alpha/);
    expect(snapshot(root)).toEqual(a);
  });

  test('the fixture README names the repository and the with-skill path, or says the setup is inline', () => {
    const root = rootWith(['alpha', 'beta']);
    addSpec(root, 'alpha', { fixture: { repo: 'my-fixtures' }, variants: [{ id: 'baseline', fixture_path: 'variants/baseline/x' }, { id: 'framework', fixture_path: 'variants/full/x' }] });
    addSpec(root, 'beta', { fixture: { repo: 'r2', setup_files: [{ name: 'a', content: 'b' }] } });
    expect(run(root).code).toBe(0);
    const readme = (s) => fs.readFileSync(path.join(root, 'evals', 'skills', s, 'fixture', 'README.md'), 'utf8');
    expect(readme('alpha')).toMatch(/my-fixtures/);
    expect(readme('alpha')).toMatch(/variants\/full\/x/);
    expect(readme('alpha')).not.toMatch(/variants\/baseline\/x/);
    expect(readme('beta')).toMatch(/inline/);
    expect(readme('alpha')).toMatch(/^Spec: test\/evals\/specs\/alpha\.yaml$/m);
  });
});

describe('a generated check, run through the vendored testsPass, behaves as ours does', () => {
  const checks = [
    ['passes', 'test -f {workspace}/a.txt', true],
    ['fails', 'test -f {workspace}/missing.txt', false],
    ['uses {workspace} after a cd', 'cd / && test -f {workspace}/a.txt', true],
    ['fails after a cd', 'cd / && test -f {workspace}/missing.txt', false],
    ['keeps pipes and quotes', "grep -q 'hello world' {workspace}/a.txt && echo \"it's fine\" | grep -q fine", true],
  ];
  test.each(checks)('%s', async (_n, command, expected) => {
    const ws = fx.tmp('evsn-ct-ws-');
    fs.writeFileSync(path.join(ws, 'a.txt'), 'hello world\n');
    const generated = tree.checkCommand(command);
    const theirs = await graders.testsPass({ dir: ws, env: process.env }, { command: generated });
    const ours = runBinaryChecks(ws, [{ name: 'c', check: command, weight: 1 }]);
    expect(theirs.pass).toBe(expected);
    expect(ours[0].passed).toBe(expected);
  });

  test('a workspace path with a space', async () => {
    const ws = path.join(fx.tmp('evsn-ct-ws-'), 'with space');
    fs.mkdirSync(ws);
    fs.writeFileSync(path.join(ws, 'a.txt'), 'x');
    const theirs = await graders.testsPass({ dir: ws, env: process.env }, { command: tree.checkCommand('cd / && test -f "{workspace}/a.txt"') });
    expect(theirs.pass).toBe(true);
  });
});

describe('a skill that stops being evaluated, and leftovers', () => {
  test('its generated folder is removed on the next run; Sunstone then sees it missing', () => {
    const root = rootWith(['alpha', 'beta']);
    const spec = addSpec(root, 'alpha');
    expect(run(root).code).toBe(0);
    expect(fs.existsSync(path.join(root, 'evals', 'skills', 'alpha'))).toBe(true);
    fs.unlinkSync(spec);
    const r = run(root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/removed/);
    expect(fs.existsSync(path.join(root, 'evals', 'skills', 'alpha'))).toBe(false);
    expect(statuses(sunstoneOf(root))).toEqual([['alpha', 'missing'], ['beta', 'missing']]);
  });

  test('hand-written folders and files beside generated ones are left alone', () => {
    const root = rootWith(['alpha', 'beta']);
    addSpec(root, 'alpha');
    fs.mkdirSync(path.join(root, 'evals', 'skills', 'notes'), { recursive: true });
    fs.writeFileSync(path.join(root, 'evals', 'skills', 'notes', 'todo.txt'), 'mine');
    expect(run(root).code).toBe(0);
    expect(fs.readFileSync(path.join(root, 'evals', 'skills', 'notes', 'todo.txt'), 'utf8')).toBe('mine');
  });

  test('a leftover temporary folder carrying the marker is cleaned up; one without it is not touched', () => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha');
    expect(run(root).code).toBe(0);
    const skills = path.join(root, 'evals', 'skills');
    const left = path.join(skills, 'alpha' + '.ensemble-tmp-123');
    fs.mkdirSync(left);
    fs.writeFileSync(path.join(left, tree.MARKER), tree.markerText(new Map([['eval.json', Buffer.from('{"cut": "short"}')]])));
    fs.writeFileSync(path.join(left, 'eval.json'), '{}');
    const cutMarker = path.join(skills, 'y.ensemble-tmp-8');
    fs.mkdirSync(cutMarker);
    fs.writeFileSync(path.join(cutMarker, tree.MARKER), '{"fil');
    const stranger = path.join(skills, 'x.ensemble-tmp-9');
    fs.mkdirSync(stranger);
    fs.writeFileSync(path.join(stranger, 'keep'), 'k');
    expect(run(root).code).toBe(0);
    expect(fs.existsSync(left)).toBe(false);
    expect(fs.existsSync(path.join(stranger, 'keep'))).toBe(true);
    expect(fs.existsSync(cutMarker)).toBe(true);
    expect(statuses(sunstoneOf(root))).toEqual([['alpha', 'evaluated']]);
  });

  test.each([
    ['a marked leftover holding a file it does not list', (d) => { fs.writeFileSync(path.join(d, tree.MARKER), '{"files":{}}'); fs.writeFileSync(path.join(d, 'mine.txt'), 'x'); }],
    ['an unmarked folder named like a leftover that holds an eval.json', (d) => fs.writeFileSync(path.join(d, 'eval.json'), '{}')],
  ])('%s: exit 2, nothing changed', (_n, fill) => {
    const root = rootWith(['alpha']);
    addSpec(root, 'alpha');
    const d = path.join(root, 'evals', 'skills', 'x.ensemble-tmp-9');
    fs.mkdirSync(d, { recursive: true });
    fill(d);
    const a = snapshot(root);
    expect(run(root).code).toBe(2);
    expect(snapshot(root)).toEqual(a);
  });
});
