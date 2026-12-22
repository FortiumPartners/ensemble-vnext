'use strict';

/**
 * ship-primitives.test.js -- shape and content checks for the /ship-build primitive contracts
 * (TRD ship-build SHIP-B016, D41).
 *
 * The directory is read, not a fixed list: a new `ship-primitive-<name>.md` is checked for its
 * front matter, its four sections and the order rules with no edit here. Behaviour assertions
 * for a particular primitive are added beside its own describe block.
 *
 * Run with: npx jest packages/core/contracts/ship-primitives.test.js
 */

const fs = require('fs');
const path = require('path');
const { commandText } = require('../../../test/helpers/command-text');
const seq = require('../lib/ship-sequencer');

const DIR = __dirname;
const MIRROR = path.join(DIR, '..', '..', '..', '.claude', 'contracts');
const TEMPLATE = path.join(DIR, '..', 'templates', 'claude-directory', 'rules', 'ship.md');

const files = fs.readdirSync(DIR).filter((f) => /^ship-primitive-.+\.md$/.test(f)).sort();
const names = files.map((f) => f.replace(/^ship-primitive-/, '').replace(/\.md$/, ''));
const text = (name) => fs.readFileSync(path.join(DIR, `ship-primitive-${name}.md`), 'utf8');
const flat = (name) => text(name).replace(/\s+/g, ' ');

const { contracts, errors } = seq.loadPrimitives(DIR);

/** §3.2 of the TRD: front matter each shipped primitive must carry. */
const EXPECTED = {
  push: { results: ['pushed'], outward: 'no', needs: [], provides: ['head'], section: 'ship' },
  'open-pr': { results: ['opened', 'reused'], outward: { unless: 'ensemble.openPullRequest', equals: 'auto' }, needs: ['head'], provides: ['pr'], section: 'ship' },
  'request-review': { results: ['reviewed'], outward: 'yes', needs: ['pr'], provides: [], section: 'ship' },
  'wait-ci': { results: ['passed', 'failed', 'no-checks', 'conflicted'], outward: 'no', needs: ['head'], provides: [], section: 'ship' },
  'await-approval': { results: ['approved'], outward: 'no', needs: ['pr'], provides: [], section: 'ship' },
  'collect-findings': { results: ['clean', 'found'], outward: 'no', needs: ['head'], provides: ['findings'], section: 'ship' },
  'fix-findings': { results: ['fixed', 'nothing'], outward: 'no', needs: ['findings'], provides: [], section: 'ship' },
  merge: { results: ['merged', 'red', 'moved'], outward: 'yes', needs: ['pr'], provides: ['merged'], section: 'ship' },
  release: { results: ['released'], outward: 'yes', needs: ['head'], provides: [], section: 'ship' },
  run: { results: ['ran'], outward: 'yes', needs: [], provides: [], section: 'any' },
  'close-issue': { results: ['closed', 'none'], outward: 'yes', needs: [], provides: [], section: 'after' },
  'file-followups': { results: ['filed'], outward: 'yes', needs: [], provides: [], section: 'after' },
  'sync-design': { results: ['synced', 'nothing', 'skipped'], outward: 'yes', needs: ['merged'], provides: [], section: 'after' },
};

describe('every contract in the directory', () => {
  test('the sequencer loads them all with no error', () => {
    expect(errors).toEqual([]);
    expect([...contracts.keys()].sort()).toEqual(names);
  });

  test.each(names)('%s has Input, Do, Result and Waiting sections', (name) => {
    const body = text(name);
    for (const h of ['## Input', '## Do', '## Result', '## Waiting']) {
      expect(body).toMatch(new RegExp(`^${h}$`, 'm'));
    }
  });

  test.each(names)('%s: every needs key is provided by some contract', (name) => {
    const provided = new Set([...contracts.values()].flatMap((c) => c.provides));
    for (const key of contracts.get(name).needs) expect(provided.has(key)).toBe(true);
  });

  test.each(names)('%s names neither AskUserQuestion nor Forge', (name) => {
    expect(text(name)).not.toMatch(/AskUserQuestion/);
    expect(text(name)).not.toMatch(/forge/i);
  });

  test.each(names)('%s is byte-identical to its .claude/contracts copy', (name) => {
    const f = `ship-primitive-${name}.md`;
    expect(fs.readFileSync(path.join(MIRROR, f), 'utf8')).toBe(fs.readFileSync(path.join(DIR, f), 'utf8'));
  });
});

describe('the thirteen shipped primitives (TRD 3.2)', () => {
  test('the set is the thirteen', () => {
    expect(names).toEqual(Object.keys(EXPECTED).sort());
  });

  test.each(Object.entries(EXPECTED))('%s front matter matches the table', (name, want) => {
    const c = contracts.get(name);
    // Read the declared line itself: the sequencer's list reader drops the word `none` (recorded
    // as a discovery), and close-issue's `none` result must stay declared.
    const raw = /^results:\s*(.*)$/m.exec(text(name))[1].split(',').map((x) => x.trim());
    expect(raw).toEqual(want.results);
    expect(c.outward).toEqual(want.outward);
    expect(c.needs).toEqual(want.needs);
    expect(c.provides).toEqual(want.provides);
    expect(c.section).toBe(want.section);
  });

  test('collect-findings declares repeat-until clean; release needs head; no other declares repeat-until', () => {
    expect(contracts.get('collect-findings').repeatUntil).toBe('clean');
    expect(contracts.get('release').needs).toContain('head');
    const others = [...contracts.values()].filter((c) => c.primitive !== 'collect-findings' && c.repeatUntil);
    expect(others).toEqual([]);
  });

  test('parameters: required, defaulted and rest', () => {
    expect(contracts.get('request-review').params.tool).toEqual({ default: null, required: true });
    expect(contracts.get('collect-findings').params.bar.default).toBe('significant');
    expect(contracts.get('merge').params.method.default).toBe('merge');
    expect(contracts.get('file-followups').params['below-bar'].default).toBe('no');
    expect(Object.keys(contracts.get('release').params).sort()).toEqual(['command', 'env', 'identity']);
    expect(contracts.get('run').rest).toBe('command');
  });

  test('required parameters are marked required, and optional ones are not (AC-F14.3)', () => {
    // A names-only check would pass if identity were quietly made optional again.
    expect(contracts.get('release').params.identity).toEqual({ default: null, required: true });
    expect(contracts.get('release').params.env.required).toBe(false);
    expect(contracts.get('release').params.command.required).toBe(false);
    expect(contracts.get('run').params.command.required).toBe(true);
    expect(contracts.get('request-review').params.tool.required).toBe(true);
  });
});

describe('the template examples parse against the contracts', () => {
  const tpl = fs.readFileSync(TEMPLATE, 'utf8');
  const blocks = [...tpl.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1]);
  // Each block is a ship.md fragment; those without headings are `## Ship` lines.
  const asPolicy = (b) => (/^## /m.test(b) ? b : `## Ship\n\n${b}`);
  const policyBlocks = blocks.filter((b) => /^\d+\.\s+(push|run)\b/m.test(b));

  test('there are examples to check', () => {
    expect(policyBlocks.length).toBeGreaterThanOrEqual(6);
  });

  test.each(policyBlocks.map((b, i) => [i, b]))('example %i parses with no error', (_i, block) => {
    const r = seq.parse(asPolicy(block), contracts);
    expect(r.errors).toEqual([]);
    expect(r.steps.length).toBeGreaterThan(0);
  });
});

const gateText = fs.readFileSync(path.join(DIR, 'ship-custody-gate.md'), 'utf8');
const gateFlat = gateText.replace(/\s+/g, ' ');

describe('the custody gate (ship-custody-gate.md)', () => {
  test('is not a primitive: no primitive front matter, and the sequencer does not load it', () => {
    expect(gateText).not.toMatch(/^primitive:/m);
    expect(contracts.has('custody-gate')).toBe(false);
    expect(names).not.toContain('custody-gate');
  });
  test('fetches the base and polls headRefOid before it reconciles', () => {
    const iFetch = gateFlat.indexOf('git fetch origin <base>');
    const iPoll = gateFlat.indexOf('headRefOid');
    const iRec = gateFlat.indexOf('custody.js reconcile');
    expect(iFetch).toBeGreaterThan(-1);
    expect(iPoll).toBeGreaterThan(iFetch);
    expect(iRec).toBeGreaterThan(iPoll);
    expect(gateFlat).toMatch(/up to 8 times, 15s apart/);
    expect(gateFlat).toMatch(/--base origin\/<base>/);
  });
  test('re-verifies after the head is on the PR, then repeats the reconcile with --reverified', () => {
    const iVerify = gateFlat.indexOf('/verify-build <work.trd> --criteria <ids> --no-fix --chained');
    const iRec = gateFlat.indexOf('custody.js reconcile');
    expect(iVerify).toBeGreaterThan(iRec);
    expect(gateFlat.indexOf('--reverified', iVerify)).toBeGreaterThan(iVerify);
    expect(gateFlat).toMatch(/reverify\/verification-state\.json/);
  });
  test('records the re-proof with reproof between the verify call and the --reverified reconcile', () => {
    const iVerify = gateFlat.indexOf('/verify-build <work.trd> --criteria <ids> --no-fix --chained');
    const iReproof = gateFlat.indexOf('ship-sequencer.js reproof');
    const iRecon = gateFlat.indexOf('repeat the reconcile above with `--reverified');
    expect(iReproof).toBeGreaterThan(iVerify);
    expect(iRecon).toBeGreaterThan(iReproof);
    for (const f of ['--custody', '--reverified', '--started-at', '--outcome']) {
      expect(gateFlat.slice(iReproof, iRecon)).toContain(f);
    }
    expect(gateFlat).toMatch(/refused call \(`ok:false`\) is one readout line, never a stop/);
  });
  test('names the merged re-proof file and the retried flag', () => {
    expect(gateFlat).toMatch(/holds the merged result after the re-proof's one retry/);
    expect(gateFlat).toMatch(/`retried: true` marks a criterion re-judged on the second try/);
  });
  test('refused returns stop, and reused and excused are reported in data.custody', () => {
    expect(gateFlat).toMatch(/refused[^.]*stop/);
    // tie both id lists to data.custody; bare /reused/ and /excused/ match any prose that mentions them
    expect(gateFlat).toMatch(/`reused` ids[^.]*`excused` paths[^.]*`data\.custody`/);
  });
  test('forbids a commit or push between the gate and the act it guards', () => {
    expect(gateFlat).toMatch(/Do not commit or push anything between the gate and the act it guards/);
  });
});

describe('push', () => {
  const t = flat('push');
  test('only sets the anchor (--set-only) before pushing, and proves no link', () => {
    const iSet = t.indexOf('custody.js reconcile --set-only');
    const iPush = t.indexOf('git push -u origin');
    expect(iSet).toBeGreaterThan(-1);
    expect(iPush).toBeGreaterThan(iSet);
    expect(t).not.toMatch(/--link push/);
    expect(t).not.toMatch(/custody\.js check/);
    expect(t).not.toMatch(/--reverified/);
  });
  test('carries the sweep branch and pathspec rules', () => {
    expect(t).toMatch(/ship\/<work\.id>/);
    expect(t).toMatch(/laterNeeds/);
    expect(t).toMatch(/never `git add -A`/);
  });
  test('writes the records ref, with --no-fallback, before it pushes the branch', () => {
    const iWrite = t.indexOf('record-ref.js write');
    const iPush = t.indexOf('git push -u origin');
    expect(iWrite).toBeGreaterThan(-1);
    expect(iPush).toBeGreaterThan(iWrite);
    // The write command ends where the next sentence begins; --no-fallback must sit inside it.
    const writeCmd = t.slice(iWrite, iPush);
    expect(writeCmd).toMatch(/--no-fallback/);
  });
  test('commits the verification notes for feature and plan work before the records-ref write and the push', () => {
    const iNotes = t.indexOf('record-files.js commit-notes --branch <work.branch>');
    const iWrite = t.indexOf('record-ref.js write');
    const iPush = t.indexOf('git push -u origin');
    expect(iNotes).toBeGreaterThan(-1);
    expect(iWrite).toBeGreaterThan(iNotes);
    expect(iPush).toBeGreaterThan(iNotes);
    expect(t).toMatch(/Feature and plan work only \(not sweep/);
  });
  test('keeps every .trd-state/ path out of the first-push pathspec and out of any git add', () => {
    expect(t).toMatch(/except every `\.trd-state\/` path/);
    const gitAddLines = text('push').split('\n').filter((l) => /git add/.test(l));
    expect(gitAddLines.length).toBeGreaterThan(0);
    for (const l of gitAddLines) expect(l).not.toMatch(/\.trd-state/);
  });
});

describe('open-pr', () => {
  const t = flat('open-pr');
  test('calls ensure with --base and --listed, and has no push-link check', () => {
    expect(t).toMatch(/pull-request\.js ensure --base <base> --listed/);
    expect(t).not.toMatch(/--link push/);
  });
});

describe('merge', () => {
  const t = flat('merge');
  test('runs the custody gate before it reads the PR state', () => {
    expect(t).toMatch(/ship-custody-gate\.md/);
    expect(t.indexOf('ship-custody-gate.md')).toBeLessThan(t.indexOf('Read `gh pr view <pr> --json state`'));
  });
  test('orders gate, pr-head check, gh pr merge, merge link; a gate stop leaves the PR unmerged', () => {
    const iGate = t.indexOf('ship-custody-gate.md');
    const iHead = t.indexOf('--link pr-head');
    const iMerge = t.indexOf('gh pr merge <pr> --<method>');
    const iLink = t.indexOf('--link merge');
    // indexOf is -1 when a marker is missing, which would satisfy the < comparisons below
    for (const i of [iGate, iHead, iMerge, iLink]) expect(i).toBeGreaterThan(-1);
    expect(iGate).toBeLessThan(iHead);
    expect(iHead).toBeLessThan(iMerge);
    expect(iMerge).toBeLessThan(iLink);
    expect(t).toMatch(/A gate stop returns `stop` before `gh pr merge`, so the PR stays unmerged/);
  });
  test('matches on the observed id', () => {
    expect(t).toMatch(/--match-head-commit <observed>/);
    expect(t).not.toMatch(/--match-head-commit <head>/);
  });
  test('commits and pushes nothing between the gate and gh pr merge', () => {
    expect(t).toMatch(/Commit and push nothing between the gate and `gh pr merge`/);
  });
  test('passes --head with the PR headRefOid to the gate', () => {
    expect(t).toMatch(/`--head` set to the PR's `headRefOid`/);
  });
  test('an already MERGED PR still skips to the merge proof', () => {
    expect(t).toMatch(/Already `MERGED`[^]*skip to step 4/);
  });
  test('step 1 brings the base in before the gate: merge-up.js decide, MERGED skip, UNKNOWN poll, merge-in on CONFLICTING or BEHIND, base fetch, merge-base-in, push, head wait, CI wait', () => {
    const marks = [
      'merge-up.js decide',
      '`skip`',
      '`poll`',
      '`merge-in`',
      'git fetch origin <base>',
      'record-files.js merge-base-in',
      'git push',
      'until it equals the pushed commit',
      'ship-primitive-wait-ci.md',
      'return `red`',
    ].map((m) => t.indexOf(m));
    for (const i of marks) expect(i).toBeGreaterThan(-1);
    const iGate = t.indexOf('ship-custody-gate.md');
    for (let k = 1; k < marks.length; k += 1) expect(marks[k - 1]).toBeLessThan(marks[k]);
    expect(marks[marks.length - 1]).toBeLessThan(iGate);
    // a merged PR reads UNKNOWN forever, so decide checks MERGED first; poll is 8 times, 15s apart
    expect(t).toMatch(/`skip`[^]*`poll`[^]*8 times, 15s apart/);
    expect(t).toMatch(/`merge-in`[^]*`CONFLICTING`[^]*`BEHIND`/);
  });
  test('a skip goes straight to the gate, and the inline mergeable read is gone', () => {
    expect(t).toMatch(/`skip`[^]*go straight to step 2/);
    expect(t).not.toMatch(/--json mergeable,state/);
    expect(t).not.toMatch(/`MERGEABLE`/);
  });
  test('a decide failure is a stop, and is listed under "One rule for every stop"', () => {
    expect(t).toMatch(/merge-up\.js decide[^]*`ok: false` because it could not read the PR[^]*up to 8 times, 15s apart; still unreadable returns\s*`stop`/);
    expect(t).toMatch(/closed without being merged returns\s*`stop` at once/);
    expect(t).toMatch(/One rule for every stop[^]*`decide` failure/);
  });
  test('a refused or reason-only stop of merge-base-in names the paths or the reason', () => {
    expect(t).toMatch(/`outcome: "refused"`[^]*returns `stop`\s*naming `notRecord` or its `reason`/);
    expect(t).toMatch(/`outcome: "stopped"` with an `invalidJson` list or only a `reason` returns `stop`/);
  });
  test('the graded merge runs only on outcome "stopped" with a non-empty notRecord, never on notRecord alone', () => {
    expect(t).toMatch(/`outcome: "stopped"` with a non-empty `notRecord`[^]*graded merge/);
    expect(t).toMatch(/never `notRecord` alone: a `refused` result also lists it/);
  });
  test('the graded merge calls merge-resolve.js start, check, commit and entry, and edits only conflict hunks', () => {
    const marks = ['merge-resolve.js start', 'merge-resolve.js check', 'merge-resolve.js commit', 'git push origin <branch>', 'merge-resolve.js entry'].map((m) => t.indexOf(m, t.indexOf('Graded merge')));
    for (const i of marks) expect(i).toBeGreaterThan(-1);
    for (let k = 1; k < marks.length; k += 1) expect(marks[k - 1]).toBeLessThan(marks[k]);
    expect(t).toMatch(/Edit \*\*only the conflict hunks\*\*/);
    expect(t).toMatch(/never with\s+force/);
  });
  test('the graded merge stops on a behavioural or forbidden clash and on two failed fix attempts, with the STUCK reason and next', () => {
    expect(t).toMatch(/`stopped` \(a forbidden file[^]*behavioural clash[^]*`stuck\.reason` then `stuck\.next`/);
    expect(t).toMatch(/checks still fail after two failed fix attempts[^]*`stuck\.reason` then\s+`stuck\.next`[^]*do not abort it and send nothing/);
  });
  test('data.resolution rides on every result after a graded merge, and the entry is built by the library', () => {
    expect(t).toMatch(/Every result this step returns after a graded merge ran[^]*`data\.resolution`/);
    expect(t).toMatch(/`resolution` \(any result\)[^]*reproofScope, failedAttempts/);
    expect(t).toMatch(/--reproof-ids <ids\|none>/);
  });
  test('graded-merge stops are listed under "One rule for every stop"', () => {
    expect(t).toMatch(/One rule for every stop[^]*graded-merge stop/);
  });
  test('the new stops are listed under "One rule for every stop"', () => {
    expect(t).toMatch(/One rule for every stop[^]*merge-base-in[^]*push[^]*(head wait|headRefOid)[^]*CI/);
  });
  test('declares the red loop: rounds defaults to 2, loop keys load, loop order is fixed', () => {
    const c = contracts.get('merge');
    expect(c.params.rounds.default).toBe('2');
    expect(c.stopsOn).toEqual(['red', 'moved']);
    expect(c.loopOn).toBe('red');
    expect(c.loopOnAll).toEqual(['red', 'moved']);
    expect(c.loopVia).toEqual(['collect-findings', 'fix-findings', 'push', 'wait-ci']);
    expect(c.loopRounds).toBe('rounds');
  });
  test('the head wait is 40 polls; the 8-poll head wait is gone', () => {
    expect(t).toMatch(/up to 40 times, 15s apart \(10 minutes\), until it equals the pushed commit/);
    expect(t).not.toMatch(/up to 8 times, 15s apart, until it equals/);
  });
  test('CI is awaited on every head that is not context.judgedHead, and red comes before the custody gate', () => {
    const iWait = t.indexOf('wait for CI on every PR head that is not `context.judgedHead`');
    const iReread = t.indexOf('read `gh pr view <pr> --json state` again (see "One rule for every stop")');
    const iRed = t.indexOf('Otherwise return `red`, before the custody gate');
    const iGate = t.indexOf('ship-custody-gate.md');
    for (const i of [iWait, iReread, iRed, iGate]) expect(i).toBeGreaterThan(-1);
    expect(iWait).toBeLessThan(iReread);
    expect(iReread).toBeLessThan(iRed);
    expect(iRed).toBeLessThan(iGate);
    expect(t).not.toMatch(/A CI failure on the new head is a `stop`/);
    expect(t).toMatch(/One rule for every stop[^]*`stop` or `red`[^]*MERGED/);
  });
  test('the old "head this step pushed" wait rule is gone, and a judged head is not waited on', () => {
    expect(t).not.toMatch(/only on a head no recorded step judged/);
    expect(t).not.toMatch(/the latest pushed commit, meaning one this step pushed/);
    expect(t).toMatch(/A head equal to `context\.judgedHead` is judged: do not wait on it/);
  });
  test('step 0 runs sync-head before decide, passing context.judgedHead, and is a listed stop', () => {
    const iSync = t.indexOf('merge-up.js sync-head');
    const iDecide = t.indexOf('merge-up.js decide');
    expect(iSync).toBeGreaterThan(-1);
    expect(iSync).toBeLessThan(iDecide);
    expect(t).toMatch(/sync-head --pr <pr> --base <base> \\ --judged <context\.judgedHead\|none> --rounds-left <input\.loop\.roundsLeft\|none>/);
    expect(t).toMatch(/up to 8\s+times, 15s apart, like `decide`/);
    expect(t).toMatch(/One rule for every stop[^]*`sync-head` failure/);
  });
  test('step 0 passes no --branch or --trd to sync-head and asks gh for no branch name of its own', () => {
    const step0 = t.slice(t.indexOf('0. **Catch up with the branch first.**'), t.indexOf('1. **Bring the base in'));
    expect(step0).toMatch(/merge-up\.js sync-head/);
    expect(step0).not.toMatch(/--branch|--trd|headRefName/);
  });
  test('step 0 names redo-merge-in and where a dropped commit is kept', () => {
    const step0 = t.slice(t.indexOf('0. **Catch up with the branch first.**'), t.indexOf('1. **Bring the base in'));
    expect(step0).toMatch(/`redo-merge-in`/);
    expect(step0).toMatch(/`refs\/ensemble\/dropped\/<id>`/);
  });
  test('every sentence in sync-head\'s issues goes into data.issues of whatever the step returns', () => {
    expect(t).toMatch(/Every sentence in `issues` goes into `data\.issues` of this step's result, as it is/);
    expect(text('merge')).toMatch(/^`issues` \(any result\)/m);
  });
  test('the green wait acts on onGreen, for the head finally waited on, and decides nothing from context.judgedHead', () => {
    const para = t.slice(t.indexOf('**A green wait.**'), t.indexOf('2. **Run the custody gate**'));
    expect(para).toMatch(/`onGreen` from step 0/);
    expect(para).toMatch(/head finally waited on, including a merge-in commit this step pushed/);
    for (const word of ['go-on', 'moved', 'merge-with-issue']) expect(para).toContain(`- \`${word}\``);
    expect(para).not.toMatch(/judgedHead` is recorded|With none recorded|baseOnly|roundsLeft/);
    expect(t).not.toMatch(/This applies only when `context\.judgedHead` is recorded/);
  });
  // The unjudged-head and onGreen sentences the sync-head change added (AMEND-003). Each is
  // pinned inside the paragraph it belongs to, so a like-worded sentence elsewhere cannot stand in.
  describe('sync-head sentences, each pinned where it applies', () => {
    const between = (from, to) => t.slice(t.indexOf(from), t.indexOf(to));
    const step0 = between('0. **Catch up with the branch first.**', '1. **Bring the base in');
    const ciWait = between('Then, after whichever action ran', '**A green wait.**');
    const green = between('**A green wait.**', '2. **Run the custody gate**');
    const goOn = between('- `go-on` (', '- `moved` (another');
    const movedBullet = between('- `moved` (another', '- `merge-with-issue` (');
    const withIssue = between('- `merge-with-issue` (', '2. **Run the custody gate**');

    test('step 0 polls the PR head when moved is true or unjudged is true, before any CI wait', () => {
      expect(step0).toMatch(/When `moved` is `true`, or `unjudged` is `true` \(`moved` is then `null`\), poll `gh pr view <pr> --json headRefOid` up to 40 times, 15s apart \(10 minutes\), until it equals `head` \(still different: `stop`\)/);
    });
    test('the CI wait covers any head when step 0 said unjudged', () => {
      expect(ciWait).toContain('any head when step 0 said `unjudged` (there is no judged head, so the tip is not one)');
    });
    test.each([
      ['--rounds-left is none without a loop', '(`--rounds-left` is `none` when `input.loop` is `null`.)'],
      ['another checked-out branch stops', 'a closed PR, another branch checked out,'],
      ['an overwritable uncommitted edit stops', 'an uncommitted edit a move would overwrite,'],
      ['a stop names the remedy and repairs nothing', 'returns `stop` with its `reason`, which names the remedy; nothing is repaired.'],
      ['a MERGED PR goes on untouched', 'A `MERGED` PR comes back `moved: false`, `onGreen: "go-on"` and touches nothing.'],
      ['local is brought to the pushed tip', "it has brought local to the branch's pushed tip and returns `head` (that tip), `sync`,"],
      ['moved is null when unjudged', '`moved` (`head` is not `context.judgedHead`; `null` when `unjudged`, because there is nothing to compare the tip with, which is not the same as another writer pushing)'],
      ['what unjudged means', '`unjudged` (no judged head is recorded, or it does not resolve)'],
      ['the other output fields', '`baseOnly`, `changed`, `onGreen`, `dropped` and `issues`.'],
      ['the sync values and what redo-merge-in did', "`sync` is `none`, `fast-forward`, `merged` or `redo-merge-in`: this checkout's merge of the base had never been pushed and the branch moved on without it, so it was dropped to take the tip (`dropped` holds the ids,"],
      ['a dropped merge-in is not redone by hand', 'Redo nothing by hand: step 1 asks `decide` as always and merges the base in again if GitHub still asks for it.'],
      ['issues ride on every kind of result', 'whichever result that is (`merged`, `red`, `moved` or any `stop`).'],
      ['what step 1 keeps', 'Keep `head`, `moved`, `unjudged`, `onGreen` and `issues` for step 1.'],
    ])('step 0: %s', (_what, sentence) => {
      expect(step0).toContain(sentence);
    });
    test('onGreen is not decided again from the context or step 0\'s other fields', () => {
      expect(green).toContain("act on it and do not decide it again from the context or from step 0's other fields.");
    });
    test('go-on: an unmoved, unknown or base-only head goes to step 2 and spends no round', () => {
      expect(goOn).toContain('(the head did not move, nothing is known about what it moved from, or only the base was merged in): go on to step 2. No loop round is spent.');
    });
    test('moved: only with a round left, a hand merge is proven first, and the new head is not waited on twice', () => {
      expect(movedBullet).toContain("(another writer's commits, no findings collected on them, a loop round left):");
      expect(movedBullet).toContain('read `gh pr view <pr> --json state` first; `MERGED` (merged by hand during the wait) goes on to step 2, which proves that merge. Otherwise return `moved`');
      expect(movedBullet).toContain('`head` and `judgedHead` both the head just waited on.');
      expect(movedBullet).toContain('it then finds `context.judgedHead` equal to the branch tip and does not wait again.');
    });
    test('merge-with-issue: only with no round left, re-proved at the gate, its sentence already in issues', () => {
      expect(withIssue).toContain('(the same with no loop round left):');
      expect(withIssue).toContain('which re-proves any must-pass criterion the new commits affect, and merge pinned to the new head. The sentence saying so is already in `issues`.');
    });
    test('the Result section carries issues unchanged', () => {
      expect(t).toContain("`issues` (any result): the sentences `sync-head` returned in `issues` (step 0), unchanged, in `data.issues`; absent or empty when it had nothing to say.");
    });
  });
  test('declares moved: results, stops-on, loop-on, and the data it carries', () => {
    const raw = text('merge');
    expect(raw).toMatch(/^results: merged, red, moved$/m);
    expect(raw).toMatch(/^stops-on: red, moved$/m);
    expect(raw).toMatch(/^loop-on: red, moved$/m);
    expect(t).toMatch(/return `moved` with `data: \{ failed: \[\], flaky, head, judgedHead \}`/);
    expect(raw).toMatch(/^`moved`, with `data`: `\{ failed: \[\], flaky, head, judgedHead \}`/m);
  });
  test('red records judgedHead, and merge-with-issue goes through the custody gate to the merge', () => {
    expect(t).toMatch(/`data: \{ failed, flaky, head, judgedHead \}`/);
    expect(text('merge')).toMatch(/^`red`, with `data`: `\{ failed, flaky, head, judgedHead \}`/m);
    expect(t).toMatch(/- `merge-with-issue`[^]*go on to the custody gate[^]*pinned to the new head/);
  });
  test('red carries wait-ci\'s failures for the loop, and a hand merge during the wait is proven, not stopped', () => {
    expect(t).toMatch(/return `red`, before the custody gate[^]*`head` names that red head, so `context\.head` points at the commit the loop is fixing/);
    expect(t).toMatch(/`MERGED` \(merged by hand during the wait\) goes on to step 2/);
    expect(t).toMatch(/a `red` is not\s+returned at all: go on to step 2/);
  });
  test('declares detach-on: merged, and says the record leaves the tracked tree after merged', () => {
    expect(text('merge')).toMatch(/^detach-on:\s*merged$/m);
    expect(contracts.get('merge').detachOn).toEqual(['merged']);
    expect(t).toMatch(/outside the tracked tree/);
  });
  test('detach-on-data: merged loads, and one rule ties every stop to the MERGED re-read', () => {
    expect(contracts.get('merge').detachOnData).toEqual(['merged']);
    expect(t).toMatch(/One rule for every stop/);
    expect(t).toMatch(/Before returning any `stop`[^]*`gh pr view <pr> --json state`[^]*`MERGED`[^]*`data: \{ merged: true, base \}`/);
    expect(t).toMatch(/sequencer keeps the run\s+record outside the tracked tree/);
  });
});

describe('custody gate report', () => {
  test('step 4 names mergeBases', () => {
    const g = fs.readFileSync(path.join(__dirname, 'ship-custody-gate.md'), 'utf8').replace(/\s+/g, ' ');
    expect(g).toMatch(/Report\.[^]*`mergeBases`/);
  });
});

describe('release', () => {
  const t = flat('release');
  // push first: release needs the head that push provides.
  const parseShip = (line) => seq.parse(`## Ship\n\n1. push\n2. ${line}\n`, contracts);
  test('a release line without identity= fails to parse, naming identity (AC-F14.3)', () => {
    const r = parseShip('release env=production');
    expect(r.errors.join('\n')).toMatch(/release needs identity/);
  });
  test('an empty identity= is rejected too', () => {
    expect(parseShip('release env=production identity=').errors.join('\n')).toMatch(/release needs identity/);
  });
  test('a release line with identity= parses', () => {
    const r = parseShip('release env=production identity="echo abc"');
    expect(r.errors).toEqual([]);
    expect(r.steps).toHaveLength(2);
  });
  test('runs the custody gate before its command, with the local HEAD', () => {
    expect(t).toMatch(/ship-custody-gate\.md/);
    expect(t.indexOf('ship-custody-gate.md')).toBeLessThan(t.indexOf('Run the command as written'));
    expect(t).toMatch(/local `?HEAD`?/);
    expect(t).not.toMatch(/A `check` with no anchor fails; do not set one/);
  });
  test('resolves its command with readFullDeploy and never guesses', () => {
    expect(t).toMatch(/readFullDeploy/);
    expect(t).toMatch(/no command is guessed/);
  });
  test('stops on a failure without fixing, and checks the deploy link', () => {
    expect(t).toMatch(/non-zero exit returns `stop`/);
    expect(t).toMatch(/do not fix it/);
    expect(t).toMatch(/--link deploy/);
  });
});

describe('the waiting primitives', () => {
  test('wait-ci reads mergeability before waiting and returns conflicted instead of waiting', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/merge-up\.js pre-ci --pr <pr>/);
    expect(t.indexOf('pre-ci')).toBeLessThan(t.indexOf('1. Find the checks'));
    expect(t).toMatch(/return .conflicted. now/);
    expect(t).toMatch(/up to 8 times, 15s apart/);
    expect(contracts.get('wait-ci').redirectOn).toEqual({ conflicted: 'merge' });
  });
  test('wait-ci re-polls an unknown mergeability up to 8 times, then proceeds', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/`poll` \(GitHub has not computed mergeability yet\): run the same command up to 8 times, 15s\s+apart/);
    expect(t).toMatch(/Still `poll` after the 8 runs: treat it\s+as `proceed`/);
  });
  test('wait-ci reads the merge commit after a merge and polls 120s before no-checks', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/context\.merged/);
    expect(t).toMatch(/--json mergeCommit/);
    expect(t).toMatch(/up to 120s before returning `no-checks`/);
    const waiting = t.slice(t.indexOf('## Waiting'));
    expect(waiting).toMatch(/gh run list --commit <merge-sha>/);
  });
  test.each(['request-review', 'wait-ci', 'await-approval', 'collect-findings'])('%s defines the current head as the head last published', (name) => {
    const t = flat(name);
    expect(t).toMatch(/headRefOid/);
    expect(t).toMatch(/latest `pushed` result/);
    expect(t).toMatch(/never local `HEAD`/);
  });
  test.each(['wait-ci', 'collect-findings'])('%s records judgedHead in its result data', (name) => {
    expect(flat(name)).toMatch(/with `data`: `\{[^}]*judgedHead[^}]*\}`/);
  });
  test.each(['request-review', 'wait-ci'])('%s uses Monitor with timeout_ms 1800000', (name) => {
    expect(flat(name)).toMatch(/Monitor/);
    expect(flat(name)).toMatch(/timeout_ms: 1800000/);
  });
  test('wait-ci re-arms only while a check is pending, and re-runs failed jobs once', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/Re-arm only while a check reports pending/);
    expect(t).toMatch(/gh run rerun <run-id> --failed/);
    expect(t).toMatch(/once/);
  });
  test('wait-ci records each rerun-pass through flaky-ci.js, caps at 3 and names the job from --json jobs', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/gh run view <run-id> --json jobs/);
    expect(t).toMatch(/flaky-ci\.js record --state-dir <work\.stateDir> --job <name> --run-id <id>/);
    expect(t).toMatch(/3 or more times/);
    expect(t).toMatch(/`capped: true`/);
    expect(t).toMatch(/never files anything/);
    expect(t).not.toMatch(/was flaky: list it in `data\.flaky`\. Still failing/);
  });
  test('wait-ci applies the cap to a rerun-pass it did not make, so a resume cannot bypass it', () => {
    const t = flat('wait-ci');
    expect(t).toMatch(/--json attempt,jobs/);
    expect(t).toMatch(/resuming after a capped stop cannot turn the stop into a pass/);
  });
  test('request-review arms once and returns wait; claude uses a background Bash', () => {
    const t = flat('request-review');
    expect(t).toMatch(/One arm, no re-arm/);
    expect(t).toMatch(/return(s)? `wait`/);
    expect(t).toMatch(/@coderabbitai review/);
    expect(t).toMatch(/@codex review/);
    expect(t).toMatch(/run_in_background: true/);
  });
  test('request-review tool=claude narrows its permissions and defines how its review is recognised', () => {
    const t = flat('request-review');
    expect(t).toMatch(/--allowedTools/);
    expect(t).toMatch(/Bash\(gh pr comment:\*\)/);
    expect(t).not.toMatch(/Bash\(gh:\*\)/);
    expect(t).toMatch(/gh api user --jq \.login/);
    expect(t).toMatch(/requestedAt/);
    expect(t).toMatch(/ship-review\.js match --login/);
    expect(t).toMatch(/review-<head>\.log/);
    expect(t).toMatch(/exit with nothing posted[^.]*return(s)? `wait`/);
  });
  test('await-approval returns wait, with remoteResume only when the workflow file is on the remote default branch', () => {
    const t = flat('await-approval');
    expect(t).toMatch(/return `wait`/);
    expect(t).toMatch(/remoteResume: true/);
    expect(t).toMatch(/exists on the remote default branch/);
  });
  test('await-approval names a self-authored PR and ties remoteResume to the workflow file and the ANTHROPIC_API_KEY secret', () => {
    const t = flat('await-approval');
    expect(t).toMatch(/gh pr view <pr> --json author/);
    expect(t).toMatch(/gh api user --jq \.login/);
    expect(t).toMatch(/does not let an author approve their own PR/);
    expect(t).toMatch(/selfAuthored/);
    expect(t).toMatch(/gh secret list --json name/);
    expect(t).toMatch(/ANTHROPIC_API_KEY/);
    expect(t).toMatch(/Only if the file exists and the secret is listed, put `remoteResume: true`/);
    expect(t).toMatch(/organization-level secret is not visible/);
  });
});

describe('collect-findings and fix-findings', () => {
  test('collect-findings carries the label table, the one-judge fail-closed rule and the final-pass sort', () => {
    const t = flat('collect-findings');
    for (const w of ['critical', 'blocker', 'major', 'high', 'minor', 'low', 'nit', 'nitpick', 'trivial', 'info']) {
      expect(t).toContain(`\`${w}\``);
    }
    expect(t).toMatch(/One judge per pass/);
    expect(t).toMatch(/Fail closed/);
    expect(t).toMatch(/Final pass/);
    expect(t).toMatch(/\[below-critical\]/);
    expect(t).toMatch(/\[lint\]/);
  });
  test('collect-findings treats a capped failure as a known flake: no log, no judge, [flaky-capped], stop', () => {
    const t = flat('collect-findings');
    expect(t).toMatch(/`capped: true`/);
    expect(t).toMatch(/\[flaky-capped\] <job>/);
    expect(t).toMatch(/flaky-capped:<job>/);
    expect(t).toMatch(/return `stop`/);
    expect(t).toMatch(/once step 4\s+has recorded everything else, return `stop`/);
  });
  test('fix-findings chains the shipping reconcile, stops for sweep work naming /plan, and resolves rows in order', () => {
    const t = flat('fix-findings');
    expect(t).toMatch(/--reconcile --chained --shipping/);
    expect(t).toMatch(/sweep/);
    expect(t).toMatch(/\/plan <the findings>/);
    expect(t).toMatch(/--reason format/);
    const iFormat = t.indexOf('formatted <sha>');
    const iChain = t.indexOf('--reconcile --chained --shipping');
    expect(iFormat).toBeGreaterThan(-1);
    expect(iFormat).toBeLessThan(iChain);
    expect(t).toMatch(/fixed by reconcile at <sha>/);
    expect(t).toMatch(/not built/);
    expect(t).toMatch(/custody gate before the merge re-verifies/);
  });
  test('collect-findings records the files a CI failure points at, for fix-findings to size the fix by', () => {
    const t = flat('collect-findings');
    expect(t).toMatch(/`files`/);
    expect(t).toMatch(/what `fix-findings` sizes the fix by/);
  });
  test('routeRow sends test-only and CI-config rows to the direct path and product code to reconcile', () => {
    const { routeRow } = require('../lib/ci-fix-route');
    expect(routeRow({ summary: 'ci: unit', files: ['packages/x/foo.test.js'] }).route).toBe('direct');
    expect(routeRow({ summary: 'ci: lint workflow', file: '.github/workflows/ci.yml' }).route).toBe('direct');
    expect(routeRow({ summary: 'ci: unit', files: ['packages/core/lib/custody.js'] }).route).toBe('reconcile');
  });
  test('fix-findings contract: direct path avoids implement-trd and /code-review, with its guards', () => {
    const t = flat('fix-findings');
    const iRoute = t.indexOf('ci-fix-route.js route');
    const iDirect = t.indexOf('**Direct path.**');
    const iReconcile = t.indexOf('**Reconcile path.**');
    expect(iRoute).toBeGreaterThan(-1);
    expect(iRoute).toBeLessThan(iDirect);
    expect(iDirect).toBeLessThan(iReconcile);
    const direct = t.slice(iDirect, iReconcile);
    for (const w of ['ci-fix-route.js check-diff', 'needs-product', 'actionlint', 'fixed directly at <sha>', 'git add --']) {
      expect(direct).toContain(w);
    }
    expect(direct).not.toMatch(/implement-trd/);
    expect(direct).not.toMatch(/\/code-review/);
  });
  test('fix-findings contract: product-code rows take the reconcile path, sweep step unchanged', () => {
    const t = flat('fix-findings');
    const reconcile = t.slice(t.indexOf('**Reconcile path.**'));
    expect(reconcile).toContain('--reconcile --chained --shipping');
    expect(t).toMatch(/\/plan <the findings>/);
  });
  test('fix-findings contract: sweep work goes to step 4 before any routing', () => {
    const t = flat('fix-findings');
    const sentence = 'Sweep work (`work.kind` is `sweep`) goes to step 4 first, before any routing';
    expect(t).toContain(sentence);
    expect(t.indexOf(sentence)).toBeLessThan(t.indexOf('ci-fix-route.js route'));
  });
  test('fix-findings contract: direct path names the clean-tree rule and the diff-only judge', () => {
    const t = flat('fix-findings');
    const direct = t.slice(t.indexOf('**Direct path.**'), t.indexOf('**Reconcile path.**'));
    expect(direct).toContain('git status --porcelain');
    expect(direct).toMatch(/otherwise every row takes the reconcile path/);
    expect(direct).toMatch(/subagent_type: "code-reviewer"/);
    expect(direct).toMatch(/reads only that diff/);
    expect(direct).toMatch(/subagent_type: "app-debugger"/);
  });
  test('fix-findings contract: Result names a direct fix', () => {
    const t = flat('fix-findings');
    const iResult = t.indexOf('## Result');
    const iWaiting = t.indexOf('## Waiting');
    expect(iResult).toBeGreaterThan(-1);
    expect(iWaiting).toBeGreaterThan(iResult);
    expect(t.slice(iResult, iWaiting)).toContain('a direct fix');
  });
  test('fix-findings contract: reconcile path runs only when reconcile rows remain, and step 4 keeps its sweep sentence', () => {
    const t = flat('fix-findings');
    const reconcile = t.slice(t.indexOf('**Reconcile path.**'), t.indexOf('4. **Sweep work has no TRD**'));
    expect(reconcile).toMatch(/Run only when reconcile rows remain/);
    const step4 = t.slice(t.indexOf('4. **Sweep work has no TRD**'), t.indexOf('## Result'));
    expect(step4).toMatch(/return `stop` naming `\/plan <the findings>`/);
    expect(step4).toMatch(/handed to \/plan/);
  });
  test('run leaves a command\'s commit to the custody gate', () => {
    expect(flat('run')).toMatch(/reconciled by the custody gate before the next merge or release/);
  });
});

describe('the after-shipping primitives', () => {
  test('close-issue carries the one-reference rule', () => {
    const t = flat('close-issue');
    expect(t).toMatch(/Exactly one distinct reference: close it/);
    expect(t).toMatch(/None: close nothing/);
    expect(t).toMatch(/More than one: close nothing/);
  });
  test('close-issue never closes a waived-defect issue its own feature filed', () => {
    const t = flat('close-issue');
    expect(t).toMatch(/A waived-defect issue is never closed by the feature that waived it/);
    expect(t).toMatch(/only when a later feature cites it as its source/);
  });
  test('file-followups files a [non-blocking] row only through waived-defects.js gate, never twice', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/`\[non-blocking\]` row is filed only through `node \.claude\/lib\/waived-defects\.js gate --state-dir <dir> --stack "\$\(node \.claude\/lib\/owner-rules\.js path stack\.md\)"`/);
    expect(t).toMatch(/never with a plain `gh issue create`/);
    expect(t).toMatch(/never refiled when it already carries a `filed <url>` marker/);
  });
  test('file-followups imports flaked jobs through flaky-ci.js as [flaky-ci] rows keyed flaky:<job>', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/flaky-ci\.js import --state-dir <work\.stateDir>/);
    expect(t).toMatch(/flaky:<job>/);
    expect(t).toMatch(/\[flaky-ci\]/);
  });
  test('file-followups reports a [flaky-capped] row and never files it', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/A `\[flaky-capped\]` row is\s+reported, never filed/);
  });
  test('file-followups imports then resolves, reads no sweep-ledger row, reports unfiled rows', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/Import what has no row yet/);
    expect(t).toMatch(/discovered\.resolve\(dir, row, "filed <url>"\)/);
    expect(t).toMatch(/criterion:<id>/);
    expect(t).toMatch(/followup:<index>/);
    expect(t).toMatch(/reads no row of the sweep ledger/);
    expect(t).not.toMatch(/readAll\([^)]*_sweep/);
    expect(t).toMatch(/\[review-pending\]/);
    expect(t).toMatch(/`data\.issues`/);
    expect(t).toMatch(/below-bar=yes/);
  });
  test('file-followups reads rows through followup-rank.js in rank order and files in that order', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/node \.claude\/lib\/followup-rank\.js open --state-dir <dir>/);
    expect(t).toMatch(/repeated `--state-dir`/);
    expect(t).toMatch(/product, host, tooling, paperwork, not-verifiable/);
    expect(t).toMatch(/each carrying `class` and `dir`/);
    expect(t).not.toMatch(/discovered\.readAll\(dir, \{ open: true \}\)/);
    expect(t).toMatch(/in that order/);
    expect(t).toMatch(/against its own `dir`/);
    expect(t).toMatch(/\{ summary, url, class \}/);
  });
  test('file-followups writes class-led data.issues lines in rank order, the no-row line last', () => {
    const t = flat('file-followups');
    expect(t).toMatch(/starting with the row's class/);
    expect(t).toMatch(/product · <summary> — <ledger path> — <why>/);
    expect(t).toMatch(/the line naming the record of unfixed review findings[^.]*goes last/);
    expect(t).toMatch(/\{ filed: \[\{ summary, url, class \}\], unfiled: \[row summaries, in rank order\], issues \}/);
  });
  test('ship-build.md Step 6 orders filed and unfiled follow-ups by class and shows the class', () => {
    const t = fs.readFileSync(path.join(DIR, '..', 'commands', 'ship-build.md'), 'utf8').replace(/\s+/g, ' ');
    expect(t).toMatch(/in the order product, host, tooling, paperwork, not-verifiable/);
    expect(t).toMatch(/the row's class, its summary/);
    expect(t).toMatch(/Recorded, not yet filed[^]*each line shows its class[^]*all `product`/);
  });
  test('sync-design sets the tree aside with a tagged stash, restores with apply, and never stops', () => {
    const t = flat('sync-design');
    expect(t).toMatch(/git stash push -u -m "ship-build sync-design/);
    expect(t).toMatch(/git stash apply <sha>/);
    expect(t).toMatch(/--merged-into origin\/<base>/);
    expect(t).toMatch(/--merged-head <context\.mergedHead>/);
    expect(t).toMatch(/never returns `stop`/);
    expect(t).toMatch(/Never a bare `git stash`/);
  });
  test('owner-governed rule files are read through owner-rules.js path, not the branch path', () => {
    const rel = flat('release');
    expect(rel).toMatch(/owner-rules\.js path verification\.md/);
    expect(rel).not.toMatch(/readFileSync\("\.claude\/rules\/verification\.md"/);
    const close = flat('close-issue');
    expect(close).toMatch(/owner-rules\.js path stack\.md/);
    expect(close).not.toMatch(/in `\.claude\/rules\/stack\.md`/);
  });
  test('ship-build.md resolves rules before starting and passes the path form to --policy', () => {
    const t = fs.readFileSync(path.join(DIR, '..', 'commands', 'ship-build.md'), 'utf8');
    expect(t).toMatch(/owner-rules\.js resolve/);
    expect(t).toMatch(/--policy "\$\(node \.claude\/lib\/owner-rules\.js path ship\.md\)"/);
    expect(t).not.toMatch(/--policy \.claude\/rules\/ship\.md/);
  });
});

describe('verify-build --criteria reads the plan\'s rulings (FIX-004)', () => {
  const vb = commandText('verify-build');
  const section = vb.slice(vb.indexOf('## `--criteria <ids>`'), vb.indexOf('## `--fix [plan-path]`'));
  const t = section.replace(/\s+/g, ' ');
  test('writes both ruling tables to owner-rulings.md and passes rulingsPath, whatever the plan timestamp', () => {
    expect(section.length).toBeGreaterThan(0);
    expect(t).toMatch(/`## Owner rulings`/);
    expect(t).toMatch(/`## Accepted as not verifiable`/);
    expect(t).toMatch(/to `owner-rulings\.md` in `\.trd-state\/<feature>\/reverify\/`/);
    expect(t).toMatch(/pass that path as `rulingsPath`/);
    expect(t).not.toMatch(/into `notes`/);
    expect(t).toMatch(/whatever (its|the plan's) `?\*{0,2}Written/i);
  });
  test('still builds nothing', () => {
    expect(t).toMatch(/builds nothing/);
  });
});

describe('ship-build Step 5 after a merge (FIX-004)', () => {
  const sb = fs.readFileSync(path.join(DIR, '..', 'commands', 'ship-build.md'), 'utf8');
  const t = sb.replace(/\s+/g, ' ');
  test('no longer tells the owner to commit the state directory on the default branch', () => {
    expect(t).not.toMatch(/commit (it|the state directory) on the default branch/i);
    expect(t).not.toMatch(/Merged with the state directory uncommitted/);
  });
  test('names the record under the git directory via recordPath', () => {
    expect(t).toMatch(/recordPath/);
    expect(t).toMatch(/records ref/);
    expect(t).toMatch(/<ref>:shipped\.json/);
    expect(t).toMatch(/git show/);
    expect(t).not.toMatch(/untracked file under the git common directory/);
    expect(t).toMatch(/data\.custody/);
  });
});

describe('ship-build Step 4 writes the records ref per step (AMEND-003)', () => {
  const t = fs.readFileSync(path.join(DIR, '..', 'commands', 'ship-build.md'), 'utf8').replace(/\s+/g, ' ');
  test('writes the ref with --no-fallback after each step result, until the merge step has run', () => {
    const m = t.match(/write the records ref, until the merge step has run:\*\*\s*```bash node \.claude\/lib\/record-ref\.js write ([^`]*)```/);
    expect(m).not.toBeNull();
    expect(m[1]).toMatch(/--no-fallback/);
    expect(m[1]).toMatch(/--step "<step\.id> <result>"/);
    expect(t).toMatch(/Once the merge step has run, stop these per-step writes/);
  });
});
