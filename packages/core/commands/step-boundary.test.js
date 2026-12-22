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
  sentences,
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
    test.each(COMMANDS)('%s adds no file-less reference', (name) => {
      expect(handoffProblems(name, { tree })).toEqual([]);
    });

    // Hand-offs the baseline must never absorb: each names its file.
    test.each([
      ['verify-build-3-derive.md', '"Record the success definition"', 'verify-build-3-checks-lanes.md'],
      ['verify-build-chained.md', "the fix loop's step 2", 'verify-build-fix-loop.md'],
      ['verify-build-2-preflight-inputs.md', "the fix loop's step 2", 'verify-build-fix-loop.md'],
      ['verify-build-4-dispatch.md', 'the step 1b refusal', 'verify-build-1-resolve.md'],
      ['verify-build-5-report.md', '(as in step 1b', 'verify-build-1-resolve.md'],
      ['verify-build-2-preflight-inputs.md', 'See 3a', 'verify-build-3-derive.md'],
      ['verify-build-chained.md', 'the evidence step in 3a', 'verify-build-3-derive.md'],
      ['implement-trd-1-preflight.md', "Step 3's Error Handling", 'implement-trd-3-parse.md'],
      ['implement-trd-8-verify-intro.md', 'skip this step entirely; Step 9', 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', "into Step 9's FUNCTIONAL VERIFICATION block", 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', 'and the request path', 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', "into Step 9's block", 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', 'run, continue to Step 9', 'implement-trd-9-completion.md'],
      // End-of-step hand-offs. Deleting one leaves no file-less reference, so only these see it.
      ['verify-build-1-resolve.md', 'go on to Step 2', 'verify-build-2-preflight-inputs.md'],
      ['verify-build-fix-loop.md', 'Then go on to Step 2', 'verify-build-2-preflight-inputs.md'],
      ['implement-trd-3-derive.md', 're-enters the verification loop', 'implement-trd-8-verify-intro.md'],
      ['implement-trd-3-derive.md', 're-enters the verification loop', 'implement-trd-8-verify.md'],
      ['implement-trd-3-derive.md', 'a refused run spends no derive agent', 'implement-trd-3-environment.md'],
      ['implement-trd-3-derive.md', 'a refused run spends no derive agent', 'implement-trd-4-phase-loop.md'],
      ['implement-trd-3-derive.md', 'fire-and-forget dispatch', 'implement-trd-3-environment.md'],
      ['implement-trd-3-derive.md', 'fire-and-forget dispatch', 'implement-trd-4-phase-loop.md'],
      ['implement-trd-3-environment.md', 'continue straight into the phase loop', 'implement-trd-4-phase-loop.md'],
      ['implement-trd-5-checkpoint.md', 'After the last phase, go to Step 7', 'implement-trd-7-review-audit.md'],
      ['implement-trd-7-review-audit.md', 'only once that field is written', 'implement-trd-8-verify-intro.md'],
      ['implement-trd-7-review-audit.md', 'only once that field is written', 'implement-trd-8-verify.md'],
      ['implement-trd-8-verify-intro.md', 'Running order', 'implement-trd-8-verify.md'],
      ['implement-trd-8-verify-intro.md', 'record the outcome as `not-run-run-limit`', 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', 'Record the outcome as `not-run-no-source`', 'implement-trd-9-completion.md'],
      ['implement-trd-8-verify.md', 'Record `not-run-no-definition`', 'implement-trd-9-completion.md'],
      ['implement-trd-9-completion.md', 'go on to the readout', 'implement-trd-3-chained.md'],
      ['verify-build-5-report.md', 'NEXT name it', 'verify-build-readout.md'],
      ['verify-build-fix-flags.md', 'NEXT follows O4', 'verify-build-readout.md'],
      ['verify-build-fix-loop.md', 'Emit the readout', 'verify-build-readout.md'],
    ['verify-build-fix-loop.md', 'run exactly as above', 'verify-build-1-resolve.md'],
    ['verify-build-fix-loop.md', 'run exactly as above', 'verify-build-2-preflight-inputs.md'],
    ['verify-build-fix-loop.md', 'run exactly as above', 'verify-build-3-derive.md'],
    ['verify-build-fix-loop.md', 'run exactly as above', 'verify-build-3-checks-lanes.md'],
    // A sweep file and --criteria skip the run limit, and with it the other hand-off to Step 2.
    ['verify-build-1-resolve.md', 'skips this count and goes straight on', 'verify-build-2-preflight-inputs.md'],
    ['verify-build-1-resolve.md', 'and the Readout in', 'verify-build-readout.md'],
    ['verify-build-1-resolve.md', 'runs a subset', 'verify-build-criteria.md'],
    ['verify-build-1-resolve.md', 'the run that stopped mid-loop', 'verify-build-fix-flags.md'],
    ['verify-build-2-preflight-inputs.md', 'Read those sections', 'implement-trd-8-verify.md'],
    // None of these names a step, so only these rows see one lose its file name.
    ['audit-build-audit.md', 'the command records each as a discovery', 'audit-build-rounds.md'],
    ['audit-build-4-close.md', 'open the PR as', 'audit-build-finish.md'],
    ['audit-build-4-close.md', 'carry on to the TRD commit', 'audit-build-finish.md'],
    ['audit-build-4-close.md', 'gives the line and the RETURN', 'audit-build-chained.md'],
    ['audit-build-4-close.md', 'gives the line and the RETURN', 'audit-build-defer-close.md'],
    ['audit-build-4-close.md', 'The report is written to the records ref', 'audit-build-finish.md'],
    ['audit-build-4-close.md', 'The report goes to', 'audit-build-finish.md'],
    ['audit-build-close-deferred.md', 'check (', 'audit-build-readout.md'],
    ['implement-trd-2-state-check.md', 'have both been Read', 'implement-trd-6-state.md'],
    ])('%s: the sentence with %s names %s', (contract, phrase, target) => {
      const base = tree === 'claude' ? '.claude' : path.join('packages', 'core');
      // The helper's split: a neighbouring bullet's file name never covers this sentence's.
      const sentence = sentences(fs.readFileSync(path.join(REPO, base, 'contracts', contract), 'utf8')).find((s) =>
        s.includes(phrase)
      );
      expect(sentence).toBeDefined();
      expect(sentence).toContain(`.claude/contracts/${target}`);
    });
  });

  // A core's pointer that loses its path cites nothing, so the "without Read" check cannot see it.
  describe.each(TREES)('%s tree core hand-offs', (tree) => {
    test.each([
      ['create-trd', 'With `--design`', 'create-trd-design.md'],
      ['create-trd', 'If the workflow is unavailable', 'create-trd-fallback.md'],
      ['create-prd', 'If the workflow is unavailable', 'create-prd-fallback.md'],
      ['create-prd', 'supersession', 'create-prd-brief.md'],
      ['create-prd', 'When a brief is written', 'create-prd-brief.md'],
      ['create-prd', 'The fork to dispatch', 'create-prd-session-fidelity.md'],
    ])('%s: the sentence with %s names %s', (name, phrase, target) => {
      const base = tree === 'claude' ? '.claude' : path.join('packages', 'core');
      const core = fs.readFileSync(path.join(REPO, base, 'commands', `${name}.md`), 'utf8');
      const sentence = sentences(core).find((s) => s.includes(phrase));
      expect(sentence).toBeDefined();
      expect(sentence).toContain(`.claude/contracts/${target}`);
    });
  });

  describe.each(TREES)('%s tree hand-off placement', (tree) => {
    const base = tree === 'claude' ? '.claude' : path.join('packages', 'core');
    const read = (rel) => fs.readFileSync(path.join(REPO, base, rel), 'utf8');

    // A hand-off ahead of the audit write would leave Step 9 without the `audit` field.
    test('the audit step hands off to verification only after it has written its result', () => {
      const text = read('contracts/implement-trd-7-review-audit.md');
      // §7.3 only: the file's preamble lists the running order, ahead of any step's work.
      const step = text.slice(text.indexOf('### 7.3'));
      const written = step.indexOf('**Write the result into `implement.json`');
      expect(written).toBeGreaterThan(-1);
      expect(step.indexOf('implement-trd-8-verify-intro.md')).toBeGreaterThan(written);
    });

    // A live run ran the intro's "First" run-limit check before the read sentence that followed it.
    test('the verification intro orders the step file read ahead of the run-limit check', () => {
      const text = read('contracts/implement-trd-8-verify-intro.md');
      const readAt = text.replace(/\s+/g, ' ').indexOf(
        'implement-trd-8-verify.md`: read it now, before anything else in this step, unless `--no-verify` or `--chained`'
      );
      const checkAt = text.replace(/\s+/g, ' ').indexOf('verification-runs.js check');
      expect(readAt).toBeGreaterThan(-1);
      expect(readAt).toBeLessThan(checkAt);
      expect(text.replace(/\s+/g, ' ')).toContain('The run-limit check below waits for that Read.');
    });

    // Live runs printed implement.json from preflight, ahead of the state check's own files.
    test('preflight leaves implement.json alone and hands off to the state check files by name', () => {
      const text = read('contracts/implement-trd-1-preflight.md').replace(/\s+/g, ' ');
      expect(text).toContain("never print, read or load the resolved feature's `implement.json`");
      const handoff = text.slice(text.indexOf('**Preflight ends here.**'));
      const check = handoff.indexOf('Read `.claude/contracts/implement-trd-2-state-check.md`');
      expect(check).toBeGreaterThan(-1);
      expect(handoff.indexOf('.claude/contracts/implement-trd-6-state.md')).toBeGreaterThan(check);
      expect(handoff).toContain('Only after those Reads open `implement.json`');
      expect(handoff).toContain(
        '--reset-state, --reconcile, --resume or --continue, Read `.claude/contracts/implement-trd-2-resume-flags.md` before both'
      );
    });

    // Preflight's print was the state check's load: the check now has its own, after both Reads.
    test('the state check loads implement.json itself, after its two files are read', () => {
      const text = read('contracts/implement-trd-2-state-check.md');
      const reads = text.replace(/\s+/g, ' ').indexOf('have both been Read, load the state file');
      expect(reads).toBeGreaterThan(-1);
      const block = text.slice(0, text.indexOf('Validate:')).match(/```bash\n([\s\S]*?)```/);
      expect(block).not.toBeNull();
      expect(block[1]).toContain('require("./.claude/lib/implement-state")');
      expect(block[1]).toContain('load(process.argv[1])');
      expect(block[1]).toContain('".trd-state/<feature>/implement.json"');
    });

    // Both send a run that has no fix loop to one step of it.
    test.each(['verify-build-2-preflight-inputs.md', 'verify-build-chained.md'])(
      '%s limits a chained run to the fix loop step it names',
      (contract) => {
        const text = read(`contracts/${contract}`).replace(/\s+/g, ' ');
        expect(text).toContain('read only that step and run none of the rest');
      }
    );

    // Other commands, and a resumed verification, open these files for one section: the
    // hand-off at its end is for an /implement-trd run that reached it in order.
    test.each([
      ['implement-trd-3-environment.md', 'when this ran as Step 3 of an ordinary `/implement-trd` run, continue'],
      ['implement-trd-3-environment.md', 'goes back to where it came from and opens no phase-loop file'],
      ['implement-trd-7-review-audit.md', 'In an `/implement-trd` run, only once that field is written, go to Step 8'],
      ['implement-trd-8-verify.md', 'in an `/implement-trd` run, continue to Step 9'],
    ])('%s scopes its hand-off: %s', (contract, phrase) => {
      expect(read(`contracts/${contract}`).replace(/\s+/g, ' ')).toContain(phrase);
    });

    // A pointer in the core is read by every run, so it must not order an early or unwanted read.
    test.each(['verify-build-chained.md', 'verify-build-3-derive.md'])(
      'the verify-build core defers %s to its Read when',
      (target) => {
        const core = read('commands/verify-build.md').replace(/\s+/g, ' ');
        const outside = core.slice(0, core.indexOf('## Step files'));
        expect(outside).toContain(`.claude/contracts/${target}\`, opened only as its Read when says`);
        expect(outside).not.toContain(`(read \`.claude/contracts/${target}`);
      }
    );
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

    test.each([
      ['"even if familiar" dropped from the rule', ', even if familiar', ''],
      ['the "## Step files" heading renamed', /^## Step files\s*$/m, '## Files'],
    ])('%s fails', (_, from, to) => {
      expect(boundaryRuleProblems('create-prd', { root })).toEqual([]);
      const p = file('commands/create-prd.md');
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace(from, to);
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
      expect(boundaryRuleProblems('create-prd', { root })).toHaveLength(1);
    });

    const only = (name, sentence) => {
      const problems = handoffProblems(name, { root });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(sentence);
      return problems[0];
    };
    const edit = (rel, from, to) => {
      const p = file(rel);
      const text = fs.readFileSync(p, 'utf8');
      const bad = text.replace(from, to);
      expect(bad).not.toBe(text);
      fs.writeFileSync(p, bad);
    };

    // A file name taken away from a hand-off leaves one file-less reference too many.
    test.each([
      ['implement-trd', 'implement-trd-3-derive.md',
        /§3\.6a\s+\(`?\.claude\/contracts\/implement-trd-3-environment\.md`?\)/, '§3.6a', '§3.6a'],
      ['verify-build', 'verify-build-chained.md',
        /(step 2 records one)\s+\(in\s+`\.claude\/contracts\/verify-build-fix-loop\.md`/, '$1 (see there', "fix loop's step 2 records one"],
      ['verify-build', 'verify-build-4-dispatch.md',
        /(step 1b refusal[\s\S]{0,200}?)`\.claude\/contracts\/verify-build-1-resolve\.md`/, '$1there', 'the step 1b refusal'],
    ])('%s: %s without the file name fails, naming the sentence', (name, contract, from, to, sentence) => {
      expect(handoffProblems(name, { root })).toEqual([]);
      edit(`contracts/${contract}`, from, to);
      expect(only(name, sentence)).toContain('Name the file');
    });

    // No verb list: any wording that points at another file's step, section or title counts.
    test.each([
      ['implement-trd', 'implement-trd-3-derive.md', 'Carry on from §8.3.'],
      ['implement-trd', 'implement-trd-8-verify.md', 'Over at Step 9 the rest happens.'],
      ['implement-trd', 'implement-trd-3-derive.md', 'The phase loop takes it from here.'],
      ['implement-trd', 'implement-trd-3-derive.md', 'Phase loop next.'],
      ['implement-trd', 'implement-trd-3-derive.md', 'Next phase follows.'],
      ['verify-build', 'verify-build-3-derive.md', 'Nothing differs from `/implement-trd` 3a here.'],
      ['verify-build', 'verify-build-5-report.md', '**§8.5 applies here in full.**'],
      ['verify-build', 'verify-build-3-derive.md', 'What "Record the success definition" says holds.'],
    ])('%s: a new sentence in %s, "%s", fails', (name, contract, sentence) => {
      expect(handoffProblems(name, { root })).toEqual([]);
      fs.appendFileSync(file(`contracts/${contract}`), `\n\n${sentence}\n`);
      only(name, sentence);
    });

    // The two misses a per-reference count let through.
    test('a new bare sub-step reference fails', () => {
      expect(handoffProblems('verify-build', { root })).toEqual([]);
      const sentence = 'Now go to 3a and derive it.';
      fs.appendFileSync(file('contracts/verify-build-2-preflight-inputs.md'), `\n\n${sentence}\n`);
      expect(only('verify-build', sentence)).toContain('verify-build-3-derive.md');
    });

    test('swapping one file-less reference for another fails', () => {
      expect(handoffProblems('implement-trd', { root })).toEqual([]);
      const sentence = 'Now continue to Step 9.';
      // One mention of Step 9 goes, another arrives: the count of references is unchanged.
      edit('contracts/implement-trd-8-verify.md', /keep its notices\s+for Step 9/, 'keep its notices for the readout');
      fs.appendFileSync(file('contracts/implement-trd-8-verify.md'), `\n\n${sentence}\n`);
      expect(only('implement-trd', sentence)).toContain('not in the baseline');
    });

    test('a spelled-out "section N" reference fails', () => {
      fs.appendFileSync(file('contracts/implement-trd-3-derive.md'), '\n\nSee section 8.3.\n');
      only('implement-trd', 'See section 8.3.');
    });

    test('a baseline sentence that is gone fails with the regenerate command', () => {
      edit('contracts/implement-trd-9-completion.md', /Step 7\.3 wrote it/, 'the audit wrote it');
      const problems = handoffProblems('implement-trd', { root });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/baseline for Step 7\.3 holds a sentence that is gone.*node test\/helpers\/step-boundary\.js --update/);
    });

    test('a hand-off into a step the same file holds needs no file', () => {
      fs.appendFileSync(file('contracts/verify-build-fix-loop.md'), '\n\nOtherwise continue to step 4.\n');
      expect(handoffProblems('verify-build', { root })).toEqual([]);
    });

    test.each([
      ['verify-build-5-report.md', 'Identical to `/implement-trd` §8.1a: read that section in `.claude/contracts/implement-trd-8-verify.md` and follow it.'],
    ])('%s: "%s" passes', (contract, sentence) => {
      fs.appendFileSync(file(`contracts/${contract}`), `\n\n${sentence}\n`);
      expect(handoffProblems('verify-build', { root })).toEqual([]);
    });

    test.each([
      'Follow `.claude/contracts/create-trd-fallback.md` when its Read when holds.',
      'The stages are already read, as `.claude/contracts/create-trd-fallback.md` describes them.',
    ])('a core pointer that only mentions reading fails: %s', (sentence) => {
      fs.appendFileSync(file('commands/create-trd.md'), `\n\n${sentence}\n`);
      const problems = handoffProblems('create-trd', { root });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain('without telling the run to Read it');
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
