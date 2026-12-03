'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { REF, PINNED, sha256, pinMismatches, loadPinnedReviewTiming } = require('./sunstone-review-timing-reference');

const OUT_RUN = path.resolve(__dirname, '../fixtures/sunstone/capture/out-run');

describe('pinned Sunstone review-timing reference', () => {
  test('the two review pins are the ones the TRD names, and every vendored file matches its pin', () => {
    expect(PINNED['pr-review-timing.js']).toBe('677af1130dbf7eaffc219f7ac6a8e8d0de1b1ebecac6114eba42f1d66235a55d');
    expect(PINNED['pr-review-load.js']).toBe('63222f57662f167a957d10028e43ebc4826791dd9ff2bcd64735874dc0eb9fff');
    for (const rel of ['run-trace.js', 'toolchain/run-id.js', 'toolchain/state-dir.js']) expect(PINNED[rel]).toBeDefined();
    for (const [rel, want] of Object.entries(PINNED)) expect(sha256(path.join(REF, rel))).toBe(want);
    expect(pinMismatches()).toEqual([]);
  });

  test('a copy altered by one byte is refused, naming the file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-pin-'));
    try {
      for (const rel of Object.keys(PINNED)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.writeFileSync(path.join(dir, rel), fs.readFileSync(path.join(REF, rel)));
      }
      expect(pinMismatches(dir)).toEqual([]);
      fs.appendFileSync(path.join(dir, 'pr-review-timing.js'), '\n');
      expect(() => loadPinnedReviewTiming(dir)).toThrow(/^refusing to compare .*\n {2}pr-review-timing\.js: sha256 [0-9a-f]{64}, pinned 677af113/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('loadReviewTiming over the captured trace returns ok with the captured figures', () => {
    const { loadReviewTiming } = loadPinnedReviewTiming();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-cap-'));
    try {
      const dir = path.join(tmp, '.ensemble', 'state', 'toolchain');
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(path.join(OUT_RUN, 'trace-run1.jsonl'), path.join(dir, 'trace-run1.jsonl'));
      const got = loadReviewTiming({ runId: 'run1', projectRoot: tmp });
      const want = JSON.parse(fs.readFileSync(path.join(OUT_RUN, 'timing.json'), 'utf8'));
      expect(got.ok).toBe(true);
      expect(got.wall.ms).toBe(289700);
      expect(got.activeMs.ms).toBe(283800);
      expect(got.orchestratorOnly.ms).toBe(5900);
      for (const k of ['wall', 'activeMs', 'orchestratorOnly', 'turns', 'toolCalls', 'agents', 'beforeFirstDispatch', 'criticalPath', 'stages', 'warnings']) {
        expect(got[k]).toEqual(want[k]);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
