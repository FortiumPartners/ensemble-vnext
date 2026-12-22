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

    test('a boundary rule that covers only the start of a path fails', () => {
      const p = file('commands/create-trd.md');
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace(BOUNDARY_PHRASE, 'When a path starts, Read its file(s) before anything else in this step');
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
      expect(boundaryRuleProblems('create-trd', { root })).toHaveLength(1);
    });

    // Each phrasing hands the run to a step another file holds, and names no file.
    test.each([
      ['verify-build', 'verify-build-1-resolve.md', 'Copy the runs and go on to step 2.'],
      ['verify-build', 'verify-build-1-resolve.md', 'Copy the runs and go on to Step 2.'],
      ['verify-build', 'verify-build-3-derive.md', 'Dispatch Step 4 with these values.'],
      ['verify-build', 'verify-build-fix-loop.md', "Step 4's dispatch (above), unchanged."],
      ['implement-trd', 'implement-trd-8-verify.md', 'Both exits continue straight to Step 9.'],
      ['implement-trd', 'implement-trd-8-verify.md', 'Record the outcome for Step 9 and continue.'],
      ['implement-trd', 'implement-trd-8-verify.md', "In that case, run §3.6a's checks now."],
      ['implement-trd', 'implement-trd-3-derive.md', 'Skip the review, going straight to Step 8.'],
      ['implement-trd', 'implement-trd-3-derive.md', 'Skip steps 2 and 2a and go on to the phase loop.'],
      ['implement-trd', 'implement-trd-3-environment.md', 'Then continue straight into the phase loop.'],
      ['implement-trd', 'implement-trd-5-checkpoint.md', 'Then continue into the next phase.'],
      ['implement-trd', 'implement-trd-2-state-check.md', 'Let it be fresh and let Step 3.6 carry on from it.'],
      ['implement-trd', 'implement-trd-4-phase-loop.md', 'Rewrite each brief as Step 3.5 does.'],
      ['implement-trd', 'implement-trd-5-checkpoint.md', 'Then immediately spawn the next phase.'],
      ['audit-build', 'audit-build-close-deferred.md', "Otherwise run step 4's close branch."],
      ['verify-build', 'verify-build-fix-loop.md', "Step 4's dispatch, unchanged, with `resume` synthesised."],
      ['verify-build', 'verify-build-fix-loop.md', 'Finish the run (Step 5\'s "Finish the counted run").'],
      // Into another split command's step, looked up in that command's own table.
      ['verify-build', 'verify-build-2-preflight-inputs.md', '**Identical to `/implement-trd` §3.6a — read that section and follow it.**'],
      ['verify-build', 'verify-build-3-checks-lanes.md', '**Identical to `/implement-trd` §8.1b steps 7 and 8; read them and follow them.**'],
      ['verify-build', 'verify-build-3-derive.md', 'Resolve the source exactly as `/implement-trd` §3.6 step 1 does.'],
      ['verify-build', 'verify-build-3-derive.md', 'Then dispatch the same agent §3.6 dispatches.'],
      ['verify-build', 'verify-build-5-report.md', '**§8.5 applies here in full.**'],
      ['implement-trd', 'implement-trd-8-verify.md', 'Re-derive once, exactly as `/verify-build` 3a does.'],
      ['audit-build', 'audit-build-finish.md', 'Then run `/implement-trd` §9.0a.'],
    ])('%s: %s with "%s" fails', (name, contract, sentence) => {
      expect(handoffProblems(name, { root })).toEqual([]);
      fs.appendFileSync(file(`contracts/${contract}`), `\n\n${sentence}\n`);
      const problems = handoffProblems(name, { root });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(sentence);
    });

    test('a hand-off into a step the same file holds needs no file', () => {
      fs.appendFileSync(file('contracts/verify-build-fix-loop.md'), '\n\nOtherwise continue to step 4.\n');
      expect(handoffProblems('verify-build', { root })).toEqual([]);
    });

    test.each([
      ['verify-build-chained.md', 'No question reaches the owner (compare `/implement-trd` §3.7).'],
      ['verify-build-5-report.md', 'Identical to `/implement-trd` §8.1a: read that section in `.claude/contracts/implement-trd-8-verify.md` and follow it.'],
    ])('%s: "%s" passes', (contract, sentence) => {
      fs.appendFileSync(file(`contracts/${contract}`), `\n\n${sentence}\n`);
      expect(handoffProblems('verify-build', { root })).toEqual([]);
    });

    // Every file the verify-build text names beside an /implement-trd step is load-bearing:
    // take any one away and the check reports it.
    test('each /implement-trd file named in the verify-build text is required', () => {
      const texts = ['commands/verify-build.md'].concat(
        fs.readdirSync(file('contracts')).filter((f) => f.startsWith('verify-build-')).map((f) => `contracts/${f}`)
      );
      let removals = 0;
      const missed = [];
      for (const rel of texts) {
        const text = fs.readFileSync(file(rel), 'utf8');
        for (const m of text.matchAll(/`\.claude\/contracts\/implement-trd-[a-z0-9-]+\.md`/g)) {
          removals += 1;
          fs.writeFileSync(file(rel), text.slice(0, m.index) + 'it' + text.slice(m.index + m[0].length));
          if (handoffProblems('verify-build', { root }).length === 0) missed.push(`${rel}@${m.index}: ${m[0]}`);
        }
        fs.writeFileSync(file(rel), text);
      }
      expect(removals).toBeGreaterThan(10);
      expect(missed).toEqual([]);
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
