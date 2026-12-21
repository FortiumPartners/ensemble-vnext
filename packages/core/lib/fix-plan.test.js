'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { plan, sweepChainNext, SWEEP_CHAIN_INPUTS, VERIFICATION_SECTION } = require('./fix-plan');

/** A temp project root holding the named files, for plan()'s disk check. */
const roots = [];
const rootWith = (...files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fix-plan-'));
  roots.push(root);
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), '# record\n');
  }
  return root;
};
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

// Every record the slugs below hand off to, so the other tests see an unrefused plan().
const ROOT = rootWith(...['demo', 'lane'].flatMap((s) => [`docs/TRD/${s}.md`, `docs/plan/${s}.sweep.md`]));

const P = (over = {}) => plan({ weight: 'trivial', route: 'plan', kind: 'defect', slug: 'demo', root: ROOT, ...over });

describe('fix-plan: the invariant that prose kept breaking', () => {
  // Each of these pins one of round 3's defects, where the same table was written
  // in five places and disagreed with itself. Repointed for plan-weight-router:
  // tier (AUTO/REVIEW/ESCALATE) is gone, replaced by weight + route.

  test('a pointer is written IFF work actually begins', () => {
    // Was keyed on tier === AUTO, which wrote a pointer on an AUTO --spec-only run
    // — a run that deliberately starts nothing. Now: implement is the only thing
    // that starts work, at every weight.
    expect(P({ implement: true }).writePointer).toBe(true);
    expect(P({ implement: false }).writePointer).toBe(false);
    for (const weight of ['trivial', 'small', 'medium']) {
      expect(P({ weight, implement: false }).writePointer).toBe(false);
    }
  });

  test('chaining and the banner are mutually exclusive', () => {
    // command-status.md: nothing may follow COMMAND COMPLETE. A chained run must
    // emit no banner, because the chained-to command's is the terminator.
    for (const weight of ['trivial', 'small', 'medium']) {
      for (const implement of [false, true]) {
        const p = P({ weight, implement });
        expect(p.chain && p.banner !== null).toBe(false);
        expect(p.chain || p.banner !== null).toBe(true); // exactly one, never neither
      }
    }
    // route: 'prd' also chains, at any weight — but the create-prd workflow prints no
    // terminator, so /plan itself emits the banner (the one chain that does).
    for (const weight of ['trivial', 'small', 'medium']) {
      const p = P({ weight, route: 'prd' });
      expect(p.chain).toBe(true);
      expect(p.banner).toBe('═══ COMMAND COMPLETE: /plan ═══');
    }
  });

  test('the completion signal never fires at handoff', () => {
    // notify-complete.sh signals webhooks/queues. On a chained run the work is
    // BEGINNING — command-completion.md Path B requires exactly-once at real completion.
    expect(P({ implement: true }).notify).toBe(false);
  });

  test('the completion signal fires on EVERY terminating path', () => {
    // Including the early reject, which previously ended the command silently.
    expect(P({ implement: false }).notify).toBe(true);
    expect(P({ neverUnattendedHit: ['auth/'] }).notify).toBe(true);
  });

  test('--implement not passed never chains, at any weight', () => {
    for (const weight of ['trivial', 'small', 'medium']) {
      expect(P({ weight, implement: false }).chain).toBe(false);
    }
  });

  test('no --implement reports the FLAG, never an invented failing axis', () => {
    // Nothing about weight or route blocked this; claiming a failing one would
    // report a downgrade nothing computed.
    expect(P({ implement: false }).bannerBody).toMatch(/re-run with --implement/);
    expect(P({ implement: false }).bannerBody).not.toMatch(/axis/);
  });

  test('a chained implement run always carries --verify', () => {
    expect(P({ implement: true }).chainArgs).toMatch(/--verify$/);
  });

  test('the handoff line names the run correctly', () => {
    expect(P({ implement: true }).handoffLine).toMatch(/HANDOFF/);
    expect(P({ implement: true }).handoffLine).not.toMatch(/PHASE 1\/2/);
  });
});

describe('fix-plan: workBegins is identical across weights (AC-F5.1/AC-F5.2)', () => {
  test('workBegins depends only on implement and neverUnattendedHit, never on weight', () => {
    for (const implement of [false, true]) {
      const results = ['trivial', 'small', 'medium'].map(
        (weight) => P({ weight, implement }).writePointer // writePointer mirrors workBegins
      );
      expect(new Set(results).size).toBe(1);
    }
  });

  test('a non-empty neverUnattendedHit suppresses the chain at every weight, even with --implement', () => {
    for (const weight of ['trivial', 'small', 'medium']) {
      const r = P({ weight, implement: true, neverUnattendedHit: ['secrets/'] });
      expect(r.chain).toBe(false);
      expect(r.writePointer).toBe(false);
    }
  });

  test('the neverUnattendedHit reason names the matched paths', () => {
    const r = P({ implement: true, neverUnattendedHit: ['auth/login.js', 'secrets/vault.js'] });
    expect(r.bannerBody).toMatch(/auth\/login\.js/);
    expect(r.bannerBody).toMatch(/secrets\/vault\.js/);
  });

  test('an unreadable never-unattended list (status invalid) suppresses the chain even with empty hits', () => {
    for (const weight of ['trivial', 'small', 'medium']) {
      const r = P({ weight, implement: true, neverUnattendedHit: [], neverUnattendedStatus: 'invalid' });
      expect(r.chain).toBe(false);
      expect(r.writePointer).toBe(false);
      expect(r.bannerBody).toMatch(/could not be read/);
    }
  });

  test('a readable list with no hits still lets --implement chain', () => {
    const r = P({ implement: true, neverUnattendedHit: [], neverUnattendedStatus: 'declared' });
    expect(r.chain).toBe(true);
  });
});

describe('fix-plan: route "prd" exits directly (D8, AC-F7.5, AC-F7.2)', () => {
  test('returns the banner, notify: true, chainSkill: create-prd', () => {
    const r = P({ route: 'prd', slug: 'demo' });
    expect(r.banner).toBe('═══ COMMAND COMPLETE: /plan ═══');
    expect(r.bannerBody).toMatch(/docs\/PRD\/demo\.md \(unverified — run \/audit-prd\)/);
    expect(r.notify).toBe(true);
    expect(r.chainSkill).toBe('create-prd');
  });

  test('chains unconditionally, regardless of --implement', () => {
    expect(P({ route: 'prd', implement: false }).chain).toBe(true);
    expect(P({ route: 'prd', implement: true }).chain).toBe(true);
  });

  test('chainArgs derives from slug, per §2.2.5 (docs/plan/<slug>.investigation.md)', () => {
    expect(P({ route: 'prd', slug: 'my-feature' }).chainArgs).toBe(
      'docs/plan/my-feature.investigation.md'
    );
  });

  test('writes no pointer', () => {
    expect(P({ route: 'prd' }).writePointer).toBe(false);
  });
});

describe('fix-plan: verification source follows the kind of work', () => {
  test.each([
    ['defect', '## Reproduction'],
    ['change', '## Intended Change'],
    ['refactor', '## Behaviour Preserved'],
  ])('%s -> %s', (kind, section) => {
    expect(P({ kind }).verificationSection).toBe(section);
  });

  test('an unknown kind falls back to the defect section rather than undefined', () => {
    expect(P({ kind: 'nonsense' }).verificationSection).toBe(VERIFICATION_SECTION.defect);
  });
});

describe('fix-plan: refuses what it cannot plan', () => {
  test('an unknown weight throws rather than guessing', () => {
    expect(() => plan({ weight: 'maybe', route: 'plan' })).toThrow(/unknown weight/);
  });

  test('an unknown route throws rather than guessing', () => {
    expect(() => plan({ weight: 'trivial', route: 'nowhere' })).toThrow(/unknown route/);
  });

  test('no input throws', () => {
    expect(() => plan()).toThrow();
  });
});

describe('fix-plan: the two /fix strings are gone', () => {
  test('every runtime string produced by plan() names /plan, never /fix', () => {
    const seen = [];
    for (const weight of ['trivial', 'small', 'medium']) {
      for (const route of ['plan', 'prd']) {
        for (const implement of [false, true]) {
          const r = plan({ weight, route, implement, slug: 'demo', root: ROOT });
          seen.push(r.banner, r.bannerBody, r.handoffLine);
        }
      }
    }
    const text = seen.filter(Boolean).join('\n');
    expect(text).not.toMatch(/\/fix\b/);
    expect(text).toMatch(/COMMAND COMPLETE: \/plan/);
  });
});

// plan-from-spec (FIX-003): when a sweep list exists, plan() owns how /plan ends. It never
// chains and never writes the pointer, whatever `implement` says, because the sweep must be
// built, verified and committed before the core TRD is built.
describe('fix-plan: the sweep path (plan-from-spec)', () => {
  const S = (over = {}) => P({ sweepList: true, coreTrd: true, ...over });
  const stepOrder = (body, needles) => needles.map((n) => body.indexOf(n));

  test('with a sweep list and implement false there is no chain and no pointer', () => {
    for (const weight of ['trivial', 'small', 'medium']) {
      for (const implement of [false]) {
        const r = S({ weight, implement });
        expect(r.chain).toBe(false);
        expect(r.chainSkill).toBeNull();
        expect(r.chainArgs).toBeNull();
        expect(r.handoffLine).toBeNull();
        expect(r.writePointer).toBe(false);
        expect(r.banner).toBe('═══ COMMAND COMPLETE: /plan ═══');
        expect(r.notify).toBe(true);
      }
    }
  });

  test('the banner lists sweep, verify the sweep, commit, then implement, in that order', () => {
    const r = S({ implement: false, slug: 'lane' });
    const at = stepOrder(r.bannerBody, [
      '/sweep docs/plan/lane.sweep.md',
      '/verify-build docs/plan/lane.sweep.md',
      'commit the swept fixes',
      '/implement-trd docs/TRD/lane.md',
    ]);
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  test('the banner never says to re-run with --implement', () => {
    for (const implement of [false]) {
      expect(S({ implement }).bannerBody).not.toMatch(/re-run with --implement/);
    }
  });

  test('the banner says the sweep is built, verified and committed first', () => {
    expect(S().bannerBody).toMatch(/built, verified and committed first/);
  });

  test('a core TRD keeps writeTrd true', () => {
    expect(S().writeTrd).toBe(true);
  });

  test('coreTrd false: no TRD, and the banner omits /implement-trd', () => {
    const r = S({ coreTrd: false, implement: false, slug: 'lane' });
    expect(r.writeTrd).toBe(false);
    expect(r.bannerBody).not.toMatch(/implement-trd/);
    expect(r.bannerBody).not.toMatch(/docs\/TRD\//);
    expect(r.bannerBody).toMatch(/\/sweep docs\/plan\/lane\.sweep\.md/);
    expect(r.bannerBody).toMatch(/commit/);
  });

  test('coreTrd defaults to true when a sweep list is given', () => {
    expect(P({ sweepList: true }).writeTrd).toBe(true);
  });

  test('without a sweep list nothing changes', () => {
    expect(P({ implement: true }).chain).toBe(true);
    expect(P({ implement: false }).bannerBody).toMatch(/re-run with --implement/);
    expect(P({ coreTrd: false }).writeTrd).toBe(true); // coreTrd is read only with a sweep list
  });

  test('with implement true the sweep path chains with a lookup of steps', () => {
    for (const coreTrd of [true, false]) {
      const r = S({ implement: true, slug: 'lane', coreTrd });
      expect(r.chain).toBe(true);
      expect(r.chainSkill).toBeNull();
      expect(r.writePointer).toBe(false);
      expect(r.banner).toBeNull();
      expect(r.bannerBody).toBeNull();
      expect(r.notify).toBe(false);
      expect(r.handoffLine).toMatch(/^\[STATUS: \/plan\] HANDOFF/);
      expect(r.chainSteps.sweep.args).toBe('docs/plan/lane.sweep.md --chained');
      expect(r.chainSteps.verify.args).toBe('docs/plan/lane.sweep.md --chained');
      expect(r.chainSteps.implement.args).toBe('docs/TRD/lane.md');
      expect(r.chainSteps.implement.args).not.toMatch(/--chained/);
    }
  });

  test('a hit or an invalid status returns the no-chain ending even with implement', () => {
    const hit = S({ implement: true, neverUnattendedHit: ['auth/'] });
    expect(hit.chain).toBe(false);
    expect(hit.notify).toBe(true);
    for (const coreTrd of [true, false]) {
      const r = S({ implement: true, coreTrd, neverUnattendedStatus: 'invalid' });
      expect(r.chain).toBe(false);
      expect(r.banner).toBe('═══ COMMAND COMPLETE: /plan ═══');
      expect(r.bannerBody).toMatch(/§5b could not be read/);
    }
  });

  test('an owner-policy hit still names its paths on the sweep path', () => {
    const r = S({ implement: true, neverUnattendedHit: ['auth/'] });
    expect(r.chain).toBe(false);
    expect(r.bannerBody).toMatch(/auth\//);
  });

  test('route prd still wins over a sweep list', () => {
    expect(P({ route: 'prd', sweepList: true }).chainSkill).toBe('create-prd');
  });
});

// Issue #198: a docs-only run left no TRD, so nothing could close it. An implementing
// hand-off is refused unless the records covering the work are on disk.
describe('fix-plan: an implementing hand-off needs its record on disk', () => {
  const TRD = 'docs/TRD/demo.md';
  const SWEEP = 'docs/plan/demo.sweep.md';
  const go = (over = {}) => P({ implement: true, root: rootWith(), ...over });

  const expectRefused = (r) => {
    expect(r.chain).toBe(false);
    expect(r.chainSkill).toBeNull();
    expect(r.chainArgs).toBeNull();
    expect(r.chainSteps).toBeUndefined();
    expect(r.handoffLine).toBeNull();
    expect(r.writePointer).toBe(false);
    expect(r.banner).toBe('═══ COMMAND STUCK: /plan ═══');
    expect(r.notify).toBe(true);
    expect(r.notifyStatus).toBe('stuck');
  };

  test('a missing TRD is refused at every weight, naming the file', () => {
    for (const weight of ['trivial', 'small', 'medium']) {
      const r = go({ weight });
      expectRefused(r);
      expect(r.writeTrd).toBe(true);
      expect(r.bannerBody).toContain(TRD);
      expect(r.bannerBody).toMatch(/^Reason: .*\nNext: /);
      expect(r.verificationSection).toBe(VERIFICATION_SECTION.defect);
    }
  });

  test('the refusal wins over a never-unattended hit and over an invalid list', () => {
    for (const over of [{ neverUnattendedHit: ['auth/'] }, { neverUnattendedStatus: 'invalid' }]) {
      const r = go(over);
      expectRefused(r);
      expect(r.bannerBody).toContain(TRD);
      expect(r.bannerBody).not.toMatch(/never-unattended/);
    }
  });

  test('coreTrd false without a sweep list does not waive the TRD', () => {
    expectRefused(go({ coreTrd: false }));
  });

  test('sweep list: both missing records are named', () => {
    const r = go({ sweepList: true });
    expectRefused(r);
    expect(r.bannerBody).toContain(SWEEP);
    expect(r.bannerBody).toContain(TRD);
  });

  test('sweep list: only the missing one is named', () => {
    const noSweep = go({ sweepList: true, root: rootWith(TRD) });
    expectRefused(noSweep);
    expect(noSweep.bannerBody).toContain(SWEEP);
    expect(noSweep.bannerBody).not.toContain(TRD);

    const noTrd = go({ sweepList: true, root: rootWith(SWEEP) });
    expectRefused(noTrd);
    expect(noTrd.bannerBody).toContain(TRD);
    expect(noTrd.bannerBody).not.toContain(SWEEP);
  });

  test('sweep list with no core TRD needs only the sweep file', () => {
    expect(go({ sweepList: true, coreTrd: false, root: rootWith(SWEEP) }).chain).toBe(true);
    const r = go({ sweepList: true, coreTrd: false });
    expectRefused(r);
    expect(r.writeTrd).toBe(false);
    expect(r.bannerBody).toContain(SWEEP);
    expect(r.bannerBody).not.toContain(TRD);
  });

  test('root defaults to the current directory', () => {
    const cwd = jest.spyOn(process, 'cwd').mockReturnValue(rootWith(TRD));
    try {
      expect(P({ implement: true, root: undefined }).chain).toBe(true);
      cwd.mockReturnValue(rootWith());
      expectRefused(P({ implement: true, root: undefined }));
    } finally {
      cwd.mockRestore();
    }
  });

  test('without --implement, and on route prd, nothing on disk is required', () => {
    const empty = rootWith();
    for (const over of [{}, { sweepList: true }, { neverUnattendedStatus: 'invalid' }]) {
      expect(P({ ...over, implement: false, root: empty })).toEqual(P({ ...over, implement: false }));
    }
    expect(go({ route: 'prd' })).toEqual(P({ route: 'prd', implement: true }));
  });
});

describe('fix-plan: sweepChainNext, the only sequencer', () => {
  const N = (over = {}) => sweepChainNext({ slug: 'lane', ...over });

  test('SWEEP_CHAIN_INPUTS lists the keys it reads', () => {
    expect(SWEEP_CHAIN_INPUTS).toEqual(expect.arrayContaining(['after', 'coreTrdExists', 'verificationOutcome']));
    expect(new Set(SWEEP_CHAIN_INPUTS).size).toBe(SWEEP_CHAIN_INPUTS.length);
  });

  test('after sweep: not-sweep items or overlap fold back, each id once; else verify', () => {
    const r = N({ after: 'sweep', notSweepItems: ['A', 'B'], overlap: { B: ['x.js'], C: ['y.js'] } });
    expect(r.action).toBe('fold-back');
    expect(r.ids.sort()).toEqual(['A', 'B', 'C']);
    expect(r.banner).toBeNull();
    expect(N({ after: 'sweep', overlap: { Z: ['f'] } }).action).toBe('fold-back');
    expect(N({ after: 'sweep' }).action).toBe('verify');
  });

  test('after fold-back: sweep ids left verify, none left commit', () => {
    expect(N({ after: 'fold-back', sweepIdsLeft: ['A'] }).action).toBe('verify');
    expect(N({ after: 'fold-back', sweepIdsLeft: [] }).action).toBe('commit');
  });

  test('after fold-back: a core hit or an invalid core status stops', () => {
    const hit = N({ after: 'fold-back', sweepIdsLeft: ['A'], coreNeverUnattendedHit: ['auth/'] });
    expect(hit.action).toBe('stop');
    expect(hit.bannerBody).toMatch(/auth\//);
    const bad = N({ after: 'fold-back', coreNeverUnattendedStatus: 'invalid' });
    expect(bad.action).toBe('stop');
    expect(bad.bannerBody).toMatch(/§5b could not be read/);
  });

  test('after verify: anything but exactly satisfied stops, naming the outcome', () => {
    for (const o of ['stalled', 'stuck', 'insufficient-coverage', 'unbuilt', 'Satisfied']) {
      const r = N({ after: 'verify', verificationOutcome: o });
      expect(r.action).toBe('stop');
      expect(r.bannerBody).toContain(o);
    }
    const none = N({ after: 'verify', verificationOutcome: null });
    expect(none.action).toBe('stop');
    expect(none.bannerBody).toMatch(/no outcome/);
  });

  test('after satisfied verify: a sweep hit or invalid status stops, else commit', () => {
    const hit = N({ after: 'verify', verificationOutcome: 'satisfied', sweepNeverUnattendedHit: ['auth/x.js'] });
    expect(hit.action).toBe('stop');
    expect(hit.bannerBody).toMatch(/auth\/x\.js/);
    expect(N({ after: 'verify', verificationOutcome: 'satisfied', sweepNeverUnattendedStatus: 'invalid' }).action).toBe('stop');
    expect(N({ after: 'verify', verificationOutcome: 'satisfied' }).action).toBe('commit');
  });

  test('after verify: setup failures commit carrying a flag instead of stopping', () => {
    const cases = [
      { verificationOutcome: 'setup-failure' },
      { verificationOutcome: null, verifyEndedBySetup: true },
      { verificationOutcome: 'insufficient-coverage', coverageShortByEnvironmentOnly: true },
    ];
    for (const c of cases) {
      const r = N({ after: 'verify', ...c });
      expect(r.action).toBe('commit');
      expect(r.flag).toContain('docs/plan/lane.sweep.md');
      expect(r.flag).toContain('committed unverified');
    }
    expect(N({ after: 'verify', verificationOutcome: 'setup-failure' }).flag).toContain('the environment, not the code');
    expect(N({ after: 'verify', verificationOutcome: null, verifyEndedBySetup: true }).flag).toContain('the environment, not the code');
  });

  test('after verify: the booleans are inert unless their outcome matches', () => {
    expect(N({ after: 'verify', verificationOutcome: null }).action).toBe('stop');
    expect(N({ after: 'verify', verificationOutcome: 'insufficient-coverage' }).action).toBe('stop');
    expect(N({ after: 'verify', verificationOutcome: 'stalled', verifyEndedBySetup: true, coverageShortByEnvironmentOnly: true }).action).toBe('stop');
    expect(N({ after: 'verify', verificationOutcome: 'satisfied' }).flag).toBeUndefined();
  });

  test('after verify: a flagged commit still goes through the never-unattended brake', () => {
    const hit = N({ after: 'verify', verificationOutcome: 'setup-failure', sweepNeverUnattendedHit: ['auth/x.js'] });
    expect(hit.action).toBe('stop');
    expect(hit.bannerBody).toMatch(/auth\/x\.js/);
  });

  test('after commit: a carried flag rides onto implement, or onto the done text without a core TRD', () => {
    const flag = 'swept fixes committed unverified';
    const imp = N({ after: 'commit', coreTrdExists: true, carriedFlag: flag });
    expect(imp.action).toBe('implement');
    expect(imp.flag).toBe(flag);
    expect(N({ after: 'commit', coreTrdExists: true }).flag).toBeUndefined();
    const done = N({ after: 'commit', coreTrdExists: false, carriedFlag: flag });
    expect(done.action).toBe('stop');
    expect(done.bannerBody).toMatch(/not verified/);
    expect(done.bannerBody).not.toMatch(/swept, verified and committed/);
    expect(N({ after: 'commit', coreTrdExists: false }).bannerBody).toMatch(/swept, verified and committed/);
  });

  test('SWEEP_CHAIN_INPUTS carries the three setup-aware keys', () => {
    expect(SWEEP_CHAIN_INPUTS).toEqual(expect.arrayContaining(['verifyEndedBySetup', 'coverageShortByEnvironmentOnly', 'carriedFlag']));
  });

  test('after commit: implement with a core TRD, else a completion stop', () => {
    expect(N({ after: 'commit', coreTrdExists: true }).action).toBe('implement');
    const done = N({ after: 'commit', coreTrdExists: false });
    expect(done.action).toBe('stop');
    expect(done.banner).toBe('═══ COMMAND COMPLETE: /plan ═══');
    expect(done.notifyStatus).toBe('complete');
  });

  test('every stop carries banner, bannerBody, notify and notifyStatus; non-stops carry none', () => {
    const s = N({ after: 'verify', verificationOutcome: 'stalled' });
    expect(s.banner).toBe('═══ COMMAND STUCK: /plan ═══');
    expect(s.bannerBody).toBeTruthy();
    expect(s.notify).toBe(true);
    expect(s.notifyStatus).toBe('stuck');
    const g = N({ after: 'sweep' });
    expect(g.notify).toBe(false);
    expect(g.notifyStatus).toBeNull();
  });

  test('an unknown step throws', () => {
    expect(() => N({ after: 'nope' })).toThrow(/unknown chain step/);
  });
});

// This repository runs the vendored copy, so drift would silently drop the missing-TRD refusal.
test('.claude/lib/fix-plan.js is byte-identical to packages/core/lib/fix-plan.js', () => {
  const vendored = path.join(__dirname, '..', '..', '..', '.claude', 'lib', 'fix-plan.js');
  expect(fs.readFileSync(vendored, 'utf8')).toBe(fs.readFileSync(path.join(__dirname, 'fix-plan.js'), 'utf8'));
});
