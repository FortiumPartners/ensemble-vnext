'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  REF, PINNED, sha256, loadPinnedParseAgentStats,
} = require('./sunstone-agent-stats-reference');

const TRACE = path.resolve(__dirname, '../fixtures/sunstone/capture/out-run/trace-run1.jsonl');

const EXPECTED_PINS = {
  'pr-review-run-support.js': '8fe46784648971f73e9e074f3d6afe72613f5f5adca2de9aacf7fdd7d9122c03',
  'pr-review-depth.js': 'c2f991376e613a6bca5bd31ac055b53fe366fb84e49b51924df7273f37666871',
  'pr-review-ledger.js': '2d6b9023a17220de171f28e573bcfc0544b7f49a6e520b357fe3c985bfec4f02',
  'pr-review-state.js': '52610918ca82867264f2be0d31bf5b74a69c80c127afed4e9d8639612caa7af1',
  'pr-review-scope.js': '4d61a6c90a14f19f94e88d4396ef17ee42585211a36d3c605a513fc2a6393edf',
  'pr-review-verify-assign.js': '7009107948e15519726214b4f892b6ddf458fdb416e4c00b6846d41e2c316a84',
  'pr-review-votes.js': '8b64e59626bef7d963fc73b356daeffecf4feef45ca26db6df782fd35bf0d7c0',
  'pr-review-briefs.js': 'bcb2ab24546dd57d320968eee4a2f6ace81966254fe4f887bc57f2b290649f6f',
};

describe('pinned Sunstone agent-stats reference', () => {
  test('the eight pins are the ones the TRD names, and every vendored file matches its pin', () => {
    expect(PINNED).toEqual(EXPECTED_PINS);
    for (const [rel, want] of Object.entries(EXPECTED_PINS)) expect(sha256(path.join(REF, rel))).toBe(want);
  });

  test('the captured trace is byte for byte the one Sunstone wrote', () => {
    expect(sha256(TRACE)).toBe('010d5a3ca8cc8b30720b816e470bd4d90743cf80a27769e365a49bc5756e7741');
  });

  test('parseAgentStats accepts the stat-bearing span ends of the captured trace and returns them unchanged', () => {
    const parseAgentStats = loadPinnedParseAgentStats();
    const lines = fs.readFileSync(TRACE, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    for (const id of ['47b20ceeaef0', '7c8f722ac433', '14e4154f4fd6', '2652d183bc00']) {
      const start = lines.find((l) => l.type === 'span_start' && l.span_id === id);
      const end = lines.find((l) => l.type === 'span_end' && l.span_id === id);
      const { state, last_message_ts, ...figures } = end.attrs; // eslint-disable-line no-unused-vars
      const name = `${start.name}#${id}`;
      const res = parseAgentStats({ [name]: figures });
      expect(res.ok).toBe(true);
      expect(Object.entries(res.stats.get(name))).toEqual(Object.entries(figures));
    }
    // 2652d183bc00 leaves figures out entirely
    const sparse = lines.find((l) => l.type === 'span_end' && l.span_id === '2652d183bc00').attrs;
    expect(Object.keys(sparse)).toEqual(['state', 'last_message_ts', 'tool_calls']);
  });

  test('it refuses a null figure with no reason', () => {
    const parseAgentStats = loadPinnedParseAgentStats();
    expect(parseAgentStats({ a: { retries: null } }).ok).toBe(false);
  });

  test('altering one byte of a vendored copy makes the loader throw, naming the file', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asref-'));
    for (const rel of Object.keys(PINNED)) fs.copyFileSync(path.join(REF, rel), path.join(tmp, rel));
    expect(() => loadPinnedParseAgentStats(tmp)).not.toThrow();
    fs.appendFileSync(path.join(tmp, 'pr-review-votes.js'), ' ');
    expect(() => loadPinnedParseAgentStats(tmp)).toThrow(/pr-review-votes\.js: sha256 [0-9a-f]{64}, pinned 8b64e596/);
  });
});
