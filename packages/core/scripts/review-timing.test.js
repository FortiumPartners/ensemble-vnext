'use strict';
// Differential test: review-timing.js against the vendored Sunstone pr-review-timing.js (loaded
// through loadPinnedReviewTiming, which refuses an altered copy). Same project, same stdout bytes,
// same exit code, in the --json and text forms.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadPinnedReviewTiming } = require('../../../test/helpers/sunstone-review-timing-reference');
const ours = require('./review-timing');

const SCRIPT = path.resolve(__dirname, 'review-timing.js');
const CAPTURED = path.resolve(__dirname, '../../../test/fixtures/sunstone/capture/out-run/trace-run1.jsonl');

let tmp;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'review-timing-')); });
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

function place(runId, text) {
  const dir = path.join(tmp, '.ensemble', 'state', 'toolchain');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `trace-${runId}.jsonl`), text);
}

function run(mod, argv) {
  let stdout = '';
  const status = mod.main(argv, { out: (t) => { stdout += t; } });
  return { stdout, status };
}

function expectSame(runId, extra = []) {
  const sunstone = loadPinnedReviewTiming();
  for (const flags of [['--json'], []]) {
    const argv = [runId, '--cwd', tmp, ...flags, ...extra];
    const want = run(sunstone, argv);
    const got = run(ours, argv);
    expect(got.stdout).toBe(want.stdout);
    expect(got.status).toBe(want.status);
  }
}

// A small review trace in the stage contract: reviewer wave 1, verifier wave 1, verdict.
function reviewTrace() {
  const t0 = Date.parse('2026-12-03T10:00:00.000Z');
  const ts = (ms) => new Date(t0 + ms).toISOString();
  const line = (o) => JSON.stringify(o);
  const span = (id, name, kind, s, e, a0, a1) => [
    line({ type: 'span_start', run_id: 'rt1', span_id: id, parent_id: null, name, kind, start_ts: ts(s), mono_ms: t0 + s, attrs: a0, pid: 1 }),
    line({ type: 'span_end', run_id: 'rt1', span_id: id, end_ts: ts(e), mono_ms: t0 + e, status: 'ok', attrs: a1 }),
  ];
  return [
    ...span('aaaaaaaaaaaa', 'review', 'phase', 0, 90000, { pr: 7, round: 1 }, { phase: 'done' }),
    ...span('bbbbbbbbbbbb', 'review.reviewer', 'agent', 5000, 40000, { agent: 'code-reviewer-a1', role: 'reviewer', round: 1, wave: 1 }, { state: 'arrived', last_message_ts: ts(40000), tool_calls: 3, tool_calls_reason: null }),
    ...span('cccccccccccc', 'review.verifier', 'agent', 41000, 70000, { agent: 'code-reviewer-a2', role: 'verifier', round: 1, wave: 1 }, { state: 'arrived', last_message_ts: ts(70000) }),
    ...span('dddddddddddd', 'review.verdict', 'phase', 80000, 89000, { round: 1 }, {}),
  ].join('\n') + '\n';
}

describe('review-timing.js is Sunstone\'s pr-review-timing.js', () => {
  test('the captured Sunstone review trace: same --json and text bytes, same exit code', () => {
    place('run1', fs.readFileSync(CAPTURED, 'utf8'));
    expectSame('run1');
    const got = run(ours, ['run1', '--cwd', tmp, '--json']);
    expect(got.status).toBe(0);
    expect(JSON.parse(got.stdout).wall.ms).toBe(289700);
  });

  test('a review trace in the stage contract', () => {
    place('rt1', reviewTrace());
    expectSame('rt1');
    expect(run(ours, ['rt1', '--cwd', tmp, '--json']).status).toBe(0);
  });

  test('a missing trace: exit 1, same text', () => {
    expectSame('nope');
    expect(run(ours, ['nope', '--cwd', tmp]).status).toBe(1);
  });

  test('a trace with an unparseable line', () => {
    place('bad1', `{not json\n${reviewTrace().replace(/rt1/g, 'bad1')}`);
    expectSame('bad1');
  });

  test('an invalid run id, a missing run id and a stray argument print Sunstone\'s texts', () => {
    expectSame('bad.id');
    const sunstone = loadPinnedReviewTiming();
    for (const argv of [[], ['a', 'b'], ['--bogus']]) {
      expect(run(ours, argv)).toEqual(run(sunstone, argv));
    }
  });

  test('host-load samples beside the trace are read like Sunstone reads them', () => {
    place('rt1', reviewTrace());
    const dir = path.join(tmp, '.ensemble', 'state', 'toolchain');
    const t0 = Date.parse('2026-12-03T10:00:10.000Z');
    fs.writeFileSync(path.join(dir, 'load-rt1.jsonl'), [
      JSON.stringify({ ts: new Date(t0).toISOString(), load1: 1.5, load5: 1.2, load15: 1, cpus: 8 }),
      'garbage',
      JSON.stringify({ ts: new Date(t0 + 30000).toISOString(), load1: 2.5, load5: 1.4, load15: 1, cpus: 8 }),
    ].join('\n') + '\n');
    expectSame('rt1');
  });

  test('exports the same names as Sunstone\'s module', () => {
    expect(Object.keys(ours).sort()).toEqual(Object.keys(loadPinnedReviewTiming()).sort());
  });

  test('the CLI prints the same bytes and exits with the same code as main', () => {
    place('rt1', reviewTrace());
    const r = spawnSync(process.execPath, [SCRIPT, 'rt1', '--cwd', tmp, '--json'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(run(loadPinnedReviewTiming(), ['rt1', '--cwd', tmp, '--json']).stdout);
    const miss = spawnSync(process.execPath, [SCRIPT, 'nope', '--cwd', tmp], { encoding: 'utf8' });
    expect(miss.status).toBe(1);
  });
});
