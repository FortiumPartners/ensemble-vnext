'use strict';
/**
 * Every split command's core carries the boundary rule, and every hand-off to another step
 * names the file to open (helper: test/helpers/step-boundary.js). Each check takes a root, so
 * a failure is shown on a temporary copy of the tree below.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { stepIndex } = require('../../../test/helpers/command-text');
const {
  boundaryRuleProblems,
  handoffProblems,
  BOUNDARY_PHRASE,
} = require('../../../test/helpers/step-boundary');

const REPO = path.resolve(__dirname, '..', '..', '..');
const COMMANDS = ['implement-trd', 'verify-build', 'audit-build', 'create-trd', 'create-prd'];
const TREES = ['packages', 'claude'];

function copyTree(tree) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'step-boundary-'));
  const base = tree === 'claude' ? '.claude' : path.join('packages', 'core');
  for (const dir of ['commands', 'contracts']) {
    fs.mkdirSync(path.join(root, base, dir), { recursive: true });
    for (const f of fs.readdirSync(path.join(REPO, base, dir))) {
      if (f.endsWith('.md')) fs.copyFileSync(path.join(REPO, base, dir, f), path.join(root, base, dir, f));
    }
  }
  return root;
}

describe('step-boundary rule and hand-offs', () => {
  test.each(COMMANDS)('%s has a step index', (name) => {
    expect(stepIndex(name).length).toBeGreaterThan(0);
  });

  describe.each(TREES)('%s tree', (tree) => {
    test.each(COMMANDS)('%s core carries the boundary rule', (name) => {
      expect(boundaryRuleProblems(name, { tree })).toEqual([]);
    });
    test.each(COMMANDS)('%s hand-offs name the file to open', (name) => {
      expect(handoffProblems(name, { tree })).toEqual([]);
    });
  });

  describe('a failure shows on a temporary copy', () => {
    let root;
    beforeEach(() => { root = copyTree('packages'); });
    afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });
    const file = (rel) => path.join(root, 'packages', 'core', rel);

    test('a core without the boundary rule fails', () => {
      const p = file('commands/implement-trd.md');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split(BOUNDARY_PHRASE).join('at some point'));
      expect(boundaryRuleProblems('implement-trd', { root })).toHaveLength(1);
    });

    test('a hand-off that names a step but no file fails', () => {
      const p = file('contracts/implement-trd-7-review-audit.md');
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace(/Then go to Step 8 whatever the last\s+RETURN says:[^\n]*\n[^\n]*\n/, 'Then go to Step 8 whatever the last RETURN says.\n');
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
      const problems = handoffProblems('implement-trd', { root });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/Step 8/);
    });

    test('a running-order line that crosses into another file without naming it fails', () => {
      const p = file('contracts/implement-trd-8-verify-intro.md');
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace(/\*\*Running order \(§8\.1 to §8\.4 are in [^:]*: read it now[^)]*\): /, '**Running order: ');
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
      expect(handoffProblems('implement-trd', { root }).length).toBeGreaterThan(0);
    });

    test('a core that cites a step file without Read fails', () => {
      const p = file('commands/create-trd.md');
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace('Read `.claude/contracts/create-trd-fallback.md` first', 'Use `.claude/contracts/create-trd-fallback.md` first');
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
      expect(handoffProblems('create-trd', { root })).toHaveLength(1);
    });
  });
});
