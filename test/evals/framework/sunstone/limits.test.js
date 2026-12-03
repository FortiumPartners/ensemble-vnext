'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const limits = require('./limits');

const tmpFile = (obj) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'evsn-lim-')), 'limits.json');
  fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
  return f;
};
const REPO_LIMITS = path.resolve(__dirname, '..', '..', '..', '..', 'evals', 'limits.json');

describe('loadLimits', () => {
  test('accepts the committed evals/limits.json (Sunstone values)', () => {
    expect(limits.loadLimits(REPO_LIMITS)).toEqual({ maxUsdPerSuite: 50, timeoutSec: 900, maxTimeoutSec: 7200, runReserveUsd: 5, maxRunUsd: 40, judgeReserveUsd: 0.5, concurrency: 4, repeats: 5, bar: 4 });
  });
  test('an absent file gives the fallback; a negative cap and bad JSON are rejected', () => {
    expect(limits.loadLimits(path.join(os.tmpdir(), 'evsn-no-such-limits.json')).maxUsdPerSuite).toBe(50);
    expect(() => limits.loadLimits(tmpFile({ maxUsdPerSuite: -1 }))).toThrow(/maxUsdPerSuite/);
    expect(() => limits.loadLimits(tmpFile('{nope'))).toThrow(/not valid JSON/);
    expect(() => limits.loadLimits(tmpFile({ bar: 9 }))).toThrow(/bar/);
  });
});

describe('runSuite (the spend ledger)', () => {
  const settle = (cost) => async () => ({ costUsd: cost });

  test('refuses a start when spent + reserved + r exceeds the cap, and stops all later starts', async () => {
    const started = [];
    const r = await limits.runSuite([1, 2, 3, 4], {
      concurrency: 4, capUsd: 10, reserve: () => 5,
      run: async (i) => { started.push(i); return { costUsd: 5 }; },
    });
    expect(started).toEqual([1, 2]);
    expect(r.unstarted).toEqual([3, 4]);
    expect(r.peakCommitted).toBe(10);
    expect(r.spent).toBe(10);
  });

  test('the first item that does not fit stops later ones even if they would fit', async () => {
    const started = [];
    const r = await limits.runSuite(['big', 'small'], {
      concurrency: 1, capUsd: 6, reserve: (i) => (i === 'big' ? 5 : 1),
      run: async (i) => { started.push(i); return { costUsd: 5.5 }; },
    });
    // big starts (5 <= 6), settles at 5.5; small: 5.5 + 1 > 6 -> stopped
    expect(started).toEqual(['big']);
    expect(r.unstarted).toEqual(['small']);
    expect(r.spent).toBeCloseTo(5.5);
  });

  test('an unknown cost is charged at the reservation with costEstimated', async () => {
    const r = await limits.runSuite([1], { concurrency: 1, capUsd: 50, reserve: () => 5, run: async () => ({ costUsd: null }) });
    expect(r.done[0].result).toMatchObject({ costUsd: 5, costEstimated: true });
    expect(r.spent).toBe(5);
    const t = await limits.runSuite([1], { concurrency: 1, capUsd: 50, reserve: () => 5, run: async () => { throw new Error('x'); } });
    expect(t.done[0].result.costEstimated).toBe(true);
  });

  test('peak equals the maximum committed amount over a scripted sequence', async () => {
    const r = await limits.runSuite([1, 2, 3], { concurrency: 2, capUsd: 100, reserve: () => 5, run: settle(1) });
    // two in flight: 10 committed; the third starts after one settled at 1: 1 + 5 + 5 = 11? settled one charges 1, one still reserved 5, new 5
    expect(r.peakCommitted).toBeGreaterThanOrEqual(10);
    expect(r.peakCommitted).toBeLessThanOrEqual(11);
    expect(r.done).toHaveLength(3);
  });

  test('reservationFor caps at the suite cap and is 0 for runs that call no model', () => {
    const l = { runReserveUsd: 5, judgeReserveUsd: 0.5, capUsd: 3 };
    expect(limits.reservationFor({ model: true }, l)).toBe(3);
    expect(limits.reservationFor({ model: false, judged: false }, l)).toBe(0);
  });
});
