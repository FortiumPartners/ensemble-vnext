'use strict';
const fs = require('fs');
const path = require('path');
const arms = require('./arms');

const FX = path.resolve(__dirname, '..', '..', '..', 'fixtures', 'sunstone', 'capture-evals', 'out');
const log = JSON.parse(fs.readFileSync(path.join(FX, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json'), 'utf8'));

const run = (outcome, extra = {}) => ({ outcome, ...extra });

describe('arms', () => {
  test('summarizeEval reproduces the captured results[0] arm stats, reliability, uplift and bar', () => {
    const e = log.results[0];
    const by = { 'with-skill': e.runs.filter((r) => r.arm === 'with-skill'), baseline: e.runs.filter((r) => r.arm === 'baseline') };
    const s = arms.summarizeEval(
      { id: e.id, skill: e.skill, invocation: e.invocationMode },
      { repeats: e.repeats, bar: e.bar, repeatsSource: e.repeatsSource, barSource: e.barSource },
      by, { copy: e.evaluatedCopy },
    );
    expect(s.withSkill).toEqual(e.withSkill);
    expect(s.baseline).toEqual(e.baseline);
    expect(s.reliable).toBe(true);
    expect(s.uplift).toBe(1);
    expect(s.bar).toBe(2);
    expect(s.barSource).toBe('scaled');
    expect(Object.keys(s)).toEqual(Object.keys(e));
  });

  test('reliability: true, false and null on the three boundaries', () => {
    expect(arms.reliability({ passes: 4, runs: 5 }, 4, 5)).toBe(true);
    expect(arms.reliability({ passes: 1, runs: 5 }, 4, 5)).toBe(false);
    expect(arms.reliability({ passes: 2, runs: 3 }, 4, 5)).toBeNull();
  });

  test('bar is 4 (default) for 5 repeats and 3 (scaled) for 3; 1 repeat scales to 1', () => {
    const limits = { repeats: 5, bar: 4 };
    expect(arms.resolveRepeats({ id: 'e', repeats: 5 }, { limits })).toMatchObject({ repeats: 5, bar: 4, barSource: 'default' });
    expect(arms.resolveRepeats({ id: 'e', repeats: 3 }, { limits })).toMatchObject({ repeats: 3, bar: 3, barSource: 'scaled' });
    expect(arms.resolveRepeats({ id: 'e' }, { limits, defaultRepeats: 1 })).toMatchObject({ repeats: 1, bar: 1, repeatsSource: 'default' });
    expect(arms.resolveRepeats({ id: 'e', repeats: 3 }, { limits, flagRepeats: 1 })).toMatchObject({ repeats: 1, repeatsSource: 'flag' });
    expect(arms.resolveRepeats({ id: 'e', bar: 1 }, { limits, defaultRepeats: 1 }).barSource).toBe('eval');
    expect(() => arms.resolveRepeats({ id: 'e', bar: 9 }, { limits, defaultRepeats: 2 })).toThrow(/exceeds repeats/);
  });

  test('uplift is null with a 0-run arm or a provider error', () => {
    const ev = { id: 'e', skill: 's', invocation: 'plain' };
    const plan = { repeats: 2, bar: 2, repeatsSource: 'eval', barSource: 'scaled' };
    const none = arms.summarizeEval(ev, plan, { 'with-skill': [run('pass'), run('pass')], baseline: [] });
    expect(none.uplift).toBeNull();
    const err = arms.summarizeEval(ev, plan, {
      'with-skill': [run('pass'), run('pass')],
      baseline: [run('pass'), run('incomplete', { incompleteReason: 'provider error: boom' })],
    });
    expect(err.providerErrors).toBe(1);
    expect(err.uplift).toBeNull();
  });

  test('armStats counts the pre-storage unverifiable outcome and the stored incomplete shape for provider errors', () => {
    const st = arms.armStats([run('unverifiable'), run('incomplete', { incompleteReason: 'setup failed: x' }), run('timed_out'), run('pass')], 4);
    expect(st).toMatchObject({ passes: 1, runs: 2, timedOut: 1, unverifiable: 1, providerErrors: 1, setupFailures: 1, notRun: 2 });
  });
});
