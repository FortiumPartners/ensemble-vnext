'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cov = require('./coverage');

const REPO = path.resolve(__dirname, '..', '..', '..', '..');
const listed = fs.readFileSync(path.join(REPO, 'packages', 'skills', 'framework-skills.txt'), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/)[0]);

/** A temp tree: a skill list, specs and an exemptions file. */
function tree({ skills, specs = {}, exemptions }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evsn-cov-'));
  fs.mkdirSync(path.join(root, 'packages', 'skills'), { recursive: true });
  fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), `# comment\n\n${skills.map((s) => `${s} check`).join('\n')}\n`);
  fs.mkdirSync(path.join(root, 'test', 'evals', 'specs'), { recursive: true });
  for (const [f, body] of Object.entries(specs)) fs.writeFileSync(path.join(root, 'test', 'evals', 'specs', f), body);
  fs.mkdirSync(path.join(root, 'evals'), { recursive: true });
  if (exemptions !== undefined) fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), typeof exemptions === 'string' ? exemptions : JSON.stringify(exemptions));
  return root;
}
const spec = (name, extra = '') => `name: ${name}\nversion: 1\nfixture: {repo: r}\nvariants: []\nbinary_checks: []\nmetrics: []\nruns_per_variant: 1\nacceptance: {}\n${extra}`;

describe('coverage over this repository', () => {
  test('every listed skill is missing; counts and rows come from the list', () => {
    const c = cov.computeCoverage();
    expect(c.rows).toHaveLength(listed.length);
    expect(c.counts).toEqual({ evaluated: 0, exempt: 0, missing: listed.length, total: listed.length });
    expect(c.errors).toEqual([]);
    expect(c.rows.map((r) => r.skill)).toEqual([...listed].sort());
    expect(c.rows.every((r) => r.status === 'missing' && r.packages[0] === 'skills')).toBe(true);
  });
});

describe('coverage over a temp tree', () => {
  test('one row of each status in skill order, via sunstone.skill and via the spec name', () => {
    const root = tree({
      skills: ['alpha', 'beta', 'gamma', 'delta'],
      specs: { 'a.yaml': spec('some-eval', 'sunstone:\n  skill: alpha\n'), 'b.yaml': spec('delta') },
      exemptions: { beta: 'adapter, nothing to eval' },
    });
    const c = cov.computeCoverage({ repoRoot: root });
    expect(c.rows.map((r) => [r.skill, r.status])).toEqual([['alpha', 'evaluated'], ['beta', 'exempt'], ['delta', 'evaluated'], ['gamma', 'missing']]);
    expect(c.rows[0]).toEqual({ skill: 'alpha', packages: ['skills'], status: 'evaluated', evalId: 'some-eval', runtimes: ['claude'] });
    expect(c.rows[1].reason).toBe('adapter, nothing to eval');
    expect(c.rows[3]).toEqual({ skill: 'gamma', packages: ['skills'], status: 'missing', note: 'no eval and no exemption' });
    expect(c.counts).toEqual({ evaluated: 2, exempt: 1, missing: 1, total: 4 });
    const text = cov.formatCoverage(c);
    expect(text).toMatch(/^EVALUATED: 2\n/);
    expect(text).toMatch(/EXEMPT: 1/);
    expect(text).toMatch(/MISSING \(uncovered\): 1/);
    expect(text).toMatch(/total 4: 2 evaluated, 1 exempt, 1 missing$/);
  });

  test('a spec that does not validate evaluates nothing; a blank reason is missing', () => {
    const root = tree({ skills: ['alpha', 'beta'], specs: { 'bad.yaml': 'name: alpha\n' }, exemptions: { beta: '   ' } });
    const c = cov.computeCoverage({ repoRoot: root });
    expect(c.rows.map((r) => r.status)).toEqual(['missing', 'missing']);
    expect(c.rows[1].note).toBe('exempt but no reason is given');
  });

  test.each([
    ['a stale exemption', { skills: ['a'], exemptions: { zzz: 'why' } }, /stale exemption "zzz"/],
    ['a duplicate exemption key', { skills: ['a'], exemptions: '{"a":"x","a":"y"}' }, /duplicate exemption for "a"/],
    ['an exemption for an evaluated skill', { skills: ['a'], specs: { 'a.yaml': spec('a') }, exemptions: { a: 'x' } }, /has an eval/],
    ['an invalid skill name', { skills: ['a'], exemptions: { 'bad name': 'x' } }, /invalid skill name/],
  ])('%s is an error', (_n, args, re) => {
    const c = cov.computeCoverage({ repoRoot: tree(args) });
    expect(c.errors.join('\n')).toMatch(re);
  });

  test('a malformed exemptions file throws; an absent one is empty', () => {
    expect(() => cov.computeCoverage({ repoRoot: tree({ skills: ['a'], exemptions: '{bad' }) })).toThrow(cov.CoverageError);
    expect(cov.computeCoverage({ repoRoot: tree({ skills: ['a'] }) }).counts.missing).toBe(1);
  });

  test('specSkill uses sunstone.skill, else name', () => {
    expect(cov.specSkill({ name: 'n', sunstone: { skill: 's' } })).toBe('s');
    expect(cov.specSkill({ name: 'n' })).toBe('n');
  });
});
