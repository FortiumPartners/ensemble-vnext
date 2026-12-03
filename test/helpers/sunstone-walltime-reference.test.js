'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { REF, INPUTS, PINNED_MODULES, PINNED_INPUTS, sha256, pinMismatches, loadPinnedWalltime } = require('./sunstone-walltime-reference');

const OUT_COHORT = path.resolve(__dirname, '../fixtures/sunstone/capture/out-cohort');

describe('pinned Sunstone wall-time reference', () => {
  test('the four pins are the ones the TRD names, and every vendored file matches its pin', () => {
    expect(PINNED_MODULES['pr-review-walltime.js']).toBe('28d55a4994a93da6e6ebc86160e432dd6d173f565dfba1898a4316ba08e5b100');
    expect(PINNED_MODULES['pr-review-metrics.js']).toBe('ca70cfef2e3847131b7b19398b3609445a578e931195636370639b56293771ac');
    expect(PINNED_INPUTS['review-walltime-baseline-2026-11-07.json']).toBe('a509223d0a68054b594078851f99693d691b1eac7b10a33bbacde789fc03be80');
    expect(PINNED_INPUTS['cohort-new-chosen.json']).toBe('93e8b55356a9c9f0dc38175757f6036e67e9358b089b71b714597315b1892e1b');
    for (const [rel, want] of Object.entries(PINNED_MODULES)) expect(sha256(path.join(REF, rel))).toBe(want);
    for (const [rel, want] of Object.entries(PINNED_INPUTS)) expect(sha256(path.join(INPUTS, rel))).toBe(want);
    expect(pinMismatches()).toEqual([]);
  });

  test('a copy altered by one byte is refused, naming the file', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-pin-'));
    try {
      const dir = path.join(tmp, 'ref');
      const inputs = path.join(tmp, 'inputs');
      for (const rel of Object.keys(PINNED_MODULES)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.copyFileSync(path.join(REF, rel), path.join(dir, rel));
      }
      fs.mkdirSync(inputs, { recursive: true });
      for (const rel of Object.keys(PINNED_INPUTS)) fs.copyFileSync(path.join(INPUTS, rel), path.join(inputs, rel));
      expect(pinMismatches(dir, inputs)).toEqual([]);
      fs.appendFileSync(path.join(dir, 'pr-review-walltime.js'), '\n');
      expect(() => loadPinnedWalltime(dir, inputs)).toThrow(/^refusing to compare .*\n {2}pr-review-walltime\.js: sha256 [0-9a-f]{64}, pinned 28d55a49/);
      fs.copyFileSync(path.join(REF, 'pr-review-walltime.js'), path.join(dir, 'pr-review-walltime.js'));
      fs.appendFileSync(path.join(inputs, 'cohort-new-chosen.json'), ' ');
      expect(() => loadPinnedWalltime(dir, inputs)).toThrow(/cohort-new-chosen\.json: sha256 [0-9a-f]{64}, pinned 93e8b553/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('computeWalltimeCohort over the vendored baseline equals the captured summary', () => {
    const { computeWalltimeCohort } = loadPinnedWalltime();
    const base = JSON.parse(fs.readFileSync(path.join(INPUTS, 'review-walltime-baseline-2026-11-07.json'), 'utf8'));
    const want = JSON.parse(fs.readFileSync(path.join(OUT_COHORT, 'walltime-summarize-baseline.json'), 'utf8'));
    expect(computeWalltimeCohort(base)).toEqual(want);
  });
});
