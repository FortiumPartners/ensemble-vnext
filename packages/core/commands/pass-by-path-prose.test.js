'use strict';
/**
 * BYPATH-B010: the command side of "pass the contracts, notes and briefs by path".
 * Prose tests over /implement-trd (core plus step files) and /verify-build, in both trees:
 * the workflow-inputs check and its two STUCK forms, the brief written at Step 3.5, the derive
 * dispatches naming files not text, and the owner rulings travelling in their own file.
 */

const fs = require('fs');
const path = require('path');
const { commandText, contractFiles } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');
const flat = (s) => s.replace(/\s+/g, ' ');
const TREES = [
  ['packages', (n) => commandText(n), (p) => fs.readFileSync(path.join(REPO, 'packages/core', p), 'utf8')],
  ['claude', (n) => commandText(n, { tree: 'claude' }), (p) => fs.readFileSync(path.join(REPO, '.claude', p), 'utf8')],
];

describe.each(TREES)('pass by path, command side (%s tree)', (_tree, cmdText, readIn) => {
  const impl = () => flat(cmdText('implement-trd'));
  const vb = () => flat(cmdText('verify-build'));
  const section = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from) + 1));

  describe('the workflow-inputs check and its two STUCK forms', () => {
    test('/implement-trd checks both workflows right after 1.0, before 1.1', () => {
      const raw = cmdText('implement-trd');
      const at = raw.indexOf('node .claude/lib/workflow-inputs.js check implement-phase verify-functional');
      expect(at).toBeGreaterThan(raw.indexOf('### 1.0 Start the run'));
      expect(at).toBeLessThan(raw.indexOf('### 1.1 Load Constitution'));
      const s = flat(section(raw, '**1.0a Refuse an installed workflow', '### 1.1 Load Constitution'));
      expect(s).toMatch(/`verify-functional` unless `--no-verify` or `--chained` skips verification/);
    });

    test('/implement-trd ends STUCK naming /rebase-project: banner ordinarily, RETURN line with no banner under --chained', () => {
      const s = flat(section(cmdText('implement-trd'), '**1.0a Refuse an installed workflow', '### 1.1 Load Constitution'));
      expect(s).toContain('═══ COMMAND STUCK: /implement-trd ═══');
      expect(s).toMatch(/Next: +run \/rebase-project/);
      expect(s).toContain('[STATUS: /implement-trd] RETURN → STUCK: <the printed line> — run /rebase-project');
      expect(s).toMatch(/Under `--chained` \(§3\.7\) emit no banner/);
      expect(s).toMatch(/missing `\.claude\/lib\/workflow-inputs\.js` also exits non-zero/);
    });

    test('/verify-build step 2 checks verify-functional and has the same two forms', () => {
      const raw = cmdText('verify-build');
      const s = flat(section(raw, '### 2. Preflight the environment', '### 3. Read the inputs'));
      expect(s).toContain('node .claude/lib/workflow-inputs.js check verify-functional');
      expect(s).toContain('═══ COMMAND STUCK: /verify-build ═══');
      expect(s).toMatch(/Next:` run \/rebase-project/);
      expect(s).toContain('[STATUS: /verify-build] RETURN → STUCK: <the line>');
      expect(s).toMatch(/Under `--chained` \(a sweep file or `--criteria`\) emit only/);
      expect(s).toMatch(/and no banner/);
    });

    test('§4.4 reads "no record with a prompt" as a stale implement-phase.js, in both forms, instead of retrying', () => {
      const s = flat(section(cmdText('implement-trd'), '**A stale workflow is not a failed phase.**', '**On phase failure**'));
      expect(s).toContain('"no record with a prompt"');
      expect(s).toMatch(/predates briefs: do not retry, end STUCK naming \/rebase-project/);
      expect(s).toContain('═══ COMMAND STUCK: /implement-trd ═══');
      expect(s).toContain('[STATUS: /implement-trd] RETURN → STUCK: <that line>');
      expect(s).toMatch(/and no banner/);
    });
  });

  describe('briefs on disk (IC-6, prose half)', () => {
    test('§3.5 writes each brief under .trd-state/<feature>/briefs/ and sets rec.brief; no prompt is assembled', () => {
      const s = flat(section(cmdText('implement-trd'), '### 3.5 Assemble each task', '### 3.6'));
      expect(s).toContain('.trd-state/<feature>/briefs/<task-id>.md');
      expect(s).toMatch(/set `brief` in that task's record to the path/);
      expect(s).toMatch(/A retry \(§4\.4\) writes the brief again/);
      expect(s).toContain('`rec.brief`');
      expect(s).not.toMatch(/rec\.prompt/);
      expect(s).not.toMatch(/Assemble each task's delegation prompt/);
    });

    test('§3.5 keeps the scratch-folder shape sentence that rm-shape.test.js requires in this command', () => {
      expect(impl()).toContain('To remove a scratch folder, run `rm -rf <literal path>`');
    });

    test('§4.2 dispatches records with a brief path and the contractDir, never a prompt', () => {
      const s = flat(section(cmdText('implement-trd'), '### 4.2 Compute', '### 4.3'));
      expect(s).toContain('brief: briefPath(id)');
      expect(s).toContain('contractDir: ".claude/contracts"');
      expect(s).not.toMatch(/assembledPrompt|prompt:/);
    });

    test('§4.4 says the retry rewrites the brief', () => {
      expect(impl()).toMatch(/back through Step 4\.1, so `markDispatched` runs again, and rewriting each brief as Step 3\.5 does/);
    });
  });

  describe('the derive dispatches name files, never text (IC-4, D14)', () => {
    // The deriver's rows of the core's "## Role files" table, in table order.
    const deriverFiles = () => {
      const core = readIn('contracts/functional-verification.md');
      const rows = core.slice(core.lastIndexOf('\n## Role files')).split('\n').filter((l) => l.startsWith('| `'));
      return rows
        .map((l) => l.split('|').map((c) => c.trim()))
        .filter(([, , readBy]) => readBy.split(',').map((r) => r.trim()).includes('deriver'))
        .map(([, file]) => file.replace(/`/g, ''));
    };
    // The files an Agent prompt names, in the order it names them.
    const named = (text, anchor) => {
      const from = text.indexOf(anchor);
      const to = text.indexOf(' + <source file path', from);
      // Both ends must be found, or the slice would run to the end of the file and read files this prompt never names.
      expect(from).toBeGreaterThan(-1);
      expect(to).toBeGreaterThan(from);
      const prompt = text.slice(from, to);
      return [...prompt.matchAll(/\.claude\/contracts\/functional-verification[a-z-]*\.md/g)].map((m) => m[0]);
    };

    test('the table has a deriver row set: derive and evidence', () => {
      expect(deriverFiles()).toEqual([
        '.claude/contracts/functional-verification-derive.md',
        '.claude/contracts/functional-verification-evidence.md',
      ]);
    });

    test.each([
      ['/implement-trd §3.6 step 2', () => cmdText('implement-trd'), 'run_in_background: true,\n      prompt="Read'],
      ['/verify-build step 3a', () => cmdText('verify-build'), '      prompt="Read'],
    ])('%s names the core and the deriver role files, and nothing else', (_n, text, anchor) => {
      const t = text();
      expect(named(t, anchor)).toEqual(['.claude/contracts/functional-verification.md', ...deriverFiles()]);
      expect(t).not.toContain('<packages/core/contracts/functional-verification.md text>');
    });

    test('neither command says the contract is passed as text', () => {
      expect(impl()).not.toMatch(/the prompt already carries the contract/);
      expect(impl()).not.toMatch(/the contract text passed in the prompt/);
      expect(vb()).not.toMatch(/with the same contract text/);
    });

    test('the role files the deriver reads exist in this tree', () => {
      for (const f of contractFiles('functional-verification', { tree: _tree })) expect(fs.existsSync(f)).toBe(true);
    });
  });

  describe('owner rulings travel in their own file (IC-8, prose half)', () => {
    test('/implement-trd §8.3 passes paths and rulingsPath ""', () => {
      const s = impl();
      expect(s).toContain('contractDir: ".claude/contracts"');
      expect(s).toContain('notesPath: ".claude/verification-notes.md"');
      expect(s).toContain('rulingsPath: ""');
      expect(s).toMatch(/`stackHintPaths` lists the copy `node \.claude\/lib\/owner-rules\.js path stack\.md` prints, `CLAUDE\.md`/);
      expect(s).not.toMatch(/as `stackHints`|as `contract`/);
    });

    test('/verify-build: the fix loop and --criteria write owner-rulings.md and pass rulingsPath; the Judge is not named as a reader', () => {
      const s = vb();
      expect(s).toMatch(/to `owner-rulings\.md` beside the state file and pass it as `rulingsPath`/);
      expect(s).toMatch(/to `owner-rulings\.md` in `\.trd-state\/<feature>\/reverify\/` and pass that path as `rulingsPath`/);
      expect(s).toMatch(/so Exercise and Debug apply them; the Judge never receives them/);
      expect(s).not.toMatch(/so the Judge applies them/);
      expect(s).not.toMatch(/into `notes`/);
      expect(s).toContain('rulingsPath,');
    });
  });
});

describe.each([
  ['packages', 'packages/full/agents-lib/verify-app.md', 'packages/skills/verify-flow-as-built/SKILL.md', 'packages/core/contracts'],
  ['claude', '.claude/agents/verify-app.md', '.claude/skills/verify-flow-as-built/SKILL.md', '.claude/contracts'],
])('the agent, skill and contract pointers follow the split (%s tree)', (_tree, verifyApp, skill, contracts) => {
  const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

  test('verify-app Mode 2 reads the files its prompt names, not the one-file contract, and reads the notes only as its prompt says', () => {
    const t = flat(read(verifyApp));
    expect(t).not.toContain('packages/core/contracts/functional-verification.md');
    expect(t).toMatch(/read in full each contract file the dispatch prompt names/);
    expect(t).not.toMatch(/you read it at the start of every Exercise stage/);
    expect(t).toMatch(/You do not read it whole: the dispatch prompt names its path/);
  });

  test('verify-flow-as-built cites the stack-hint table in the file that now holds it', () => {
    const t = flat(read(skill));
    expect(t).toContain('(`functional-verification-exercise.md`, "The four stack hint rows")');
    expect(read(contracts + '/functional-verification-exercise.md')).toMatch(/^## The four stack hint rows/m);
  });

  test('implement-trd §8 points the evidence-reuse rule at the evidence file, which holds it', () => {
    const t = flat(read(contracts + '/implement-trd-8-verify.md'));
    expect(t).toContain('which the checker verifies by hash; see `contracts/functional-verification-evidence.md`');
    expect(read(contracts + '/functional-verification-evidence.md')).toMatch(/unless it qualifies for reuse/);
  });

  test('the preflight check drops verify-functional when verification is skipped', () => {
    const t = flat(read(contracts + '/implement-trd-1-preflight.md'));
    expect(t).toMatch(/With `--no-verify` or `--chained`, leave `verify-functional` off that line/);
  });
});
