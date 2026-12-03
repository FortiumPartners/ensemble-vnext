'use strict';
// review-walltime.js against the vendored Sunstone pr-review-walltime.js (loaded through
// loadPinnedWalltime, which refuses an altered copy): the captured outputs byte for byte, then the
// same synthetic cohorts through both modules with the outputs compared as JSON text (so a renamed,
// reordered or added key fails), then the CLI against what the pinned module answers.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadPinnedWalltime, INPUTS } = require('../../../test/helpers/sunstone-walltime-reference');
const { loadPinnedReviewTiming } = require('../../../test/helpers/sunstone-review-timing-reference');
const { buildReviewRun } = require('../lib/review-run-writer');
const { redact } = require('./pr-metrics');
const ours = require('./review-walltime');

const SCRIPT = path.resolve(__dirname, 'review-walltime.js');
const OUT = path.resolve(__dirname, '../../../test/fixtures/sunstone/capture/out-cohort');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const compact = (file) => JSON.stringify(readJson(file));
const H1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const H2 = 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1';

let theirs;
beforeAll(() => { theirs = loadPinnedWalltime(); });

describe('captured outputs', () => {
  test('computeWalltimeCohort over the baseline is the captured summarize answer', () => {
    const baseline = readJson(path.join(INPUTS, 'review-walltime-baseline-2026-11-07.json'));
    expect(JSON.stringify(ours.computeWalltimeCohort(baseline))).toBe(compact(path.join(OUT, 'walltime-summarize-baseline.json')));
  });

  test('compareWalltime of the baseline and the chosen new cohort is the captured compare answer', () => {
    const baseline = readJson(path.join(INPUTS, 'review-walltime-baseline-2026-11-07.json'));
    const current = readJson(path.join(INPUTS, 'cohort-new-chosen.json'));
    expect(JSON.stringify(ours.compareWalltime({ baseline, current }))).toBe(compact(path.join(OUT, 'walltime-compare-v26-no-tracechecks.json')));
  });

  test('exports the names Sunstone exports, plus main', () => {
    expect(Object.keys(ours).sort()).toEqual([...Object.keys(theirs), 'main'].sort());
    for (const key of ['SCHEMA', 'TIERS', 'ROUNDS', 'ORIGINS', 'REQUIRED_STRATA', 'MINIMUMS', 'SPEEDUP_TARGET']) {
      expect(ours[key]).toEqual(theirs[key]);
    }
  });
});

// ---- synthetic cohorts ----------------------------------------------------------------------
let seq = 0;
const row = (pr, tier, round, wall, extra = {}) => ({
  id: `pr${pr}-${round}-${seq++}`, pr, tier, round, origin: 'real', wall_min: wall,
  ...(wall === null ? { wall_min_reason: 'not recorded' } : {}),
  chains: 1, gate_runs: 1, source: 'synthetic', ...extra,
});
const cohort = (runs) => ({ schema: 'review-walltime-cohort/1', runs });
/** `walls` for PRs starting at `first`, one first-review run each in `tier`/`round`. */
const side = (first, tier, round, walls, extra) => walls.map((wall, i) => row(first + i, tier, round, wall, extra));

const same = (fn) => {
  const want = JSON.stringify(fn(theirs));
  expect(JSON.stringify(fn(ours))).toBe(want);
  return JSON.parse(want);
};
const compare = (baseline, current, more = {}) => same((mod) => mod.compareWalltime({ baseline: cohort(baseline), current: cohort(current), ...more }));
const stratum = (result, id) => result.strata.find((entry) => entry.id === id);

describe('thin strata', () => {
  test('2 PRs on the baseline side, 5 on the current: unknown', () => {
    const result = compare(side(1, 'medium', 'first', [100, 100]), side(10, 'medium', 'first', [20, 20, 20, 20, 20]));
    const entry = stratum(result, 'medium/first');
    expect(entry.status).toBe('unknown');
    expect(entry.reasons).toEqual(['baseline-too-few-prs: 2 of the 3 needed']);
  });
  test('the same with the sides swapped', () => {
    const result = compare(side(10, 'medium', 'first', [100, 100, 100, 100, 100]), side(1, 'medium', 'first', [20, 20]));
    expect(stratum(result, 'medium/first').reasons).toEqual(['current-too-few-prs: 2 of the 3 needed']);
  });
  test('3 runs from only 2 PRs', () => {
    const thin = [row(1, 'medium', 'first', 100), row(1, 'medium', 'first', 100), row(2, 'medium', 'first', 100)];
    expect(stratum(compare(thin, side(10, 'medium', 'first', [20, 20, 20])), 'medium/first').status).toBe('unknown');
  });
  test('3 PRs of which one has only a row with wall_min null', () => {
    const base = [row(1, 'medium', 'first', 100), row(2, 'medium', 'first', 100), row(3, 'medium', 'first', null)];
    expect(stratum(compare(base, side(10, 'medium', 'first', [20, 20, 20])), 'medium/first').status).toBe('unknown');
  });
});

describe('the target', () => {
  const base = side(1, 'medium', 'first', [100, 100, 100]);
  test('exactly a fifth on median and p75 is met', () => {
    expect(stratum(compare(base, side(10, 'medium', 'first', [20, 20, 20])), 'medium/first').status).toBe('met');
  });
  test('the median 0.001 above is not met', () => {
    const entry = stratum(compare(base, side(10, 'medium', 'first', [20.001, 20.001, 20.001])), 'medium/first');
    expect(entry.status).toBe('not-met');
    expect(entry.reasons).toContain('median-above-target');
  });
  test('only the p75 above is not met on p75', () => {
    const entry = stratum(compare(base, side(10, 'medium', 'first', [20, 20, 20.001])), 'medium/first');
    expect(entry.reasons).toEqual(['p75-above-target']);
  });
});

describe('fiveX', () => {
  const carry = { carried: 1, head_sha: H1, from_heads: [H2] };
  const baseline = [
    ...side(1, 'medium', 'first', [100, 100, 100]),
    ...side(10, 'high', 'first', [100, 100, 100]),
    ...side(20, 'high', 're-review', [100, 100, 100]),
  ];
  const current = (reRe = [20, 20, 20], extra = (i) => ({}), mediumWall = 20) => [
    ...side(30, 'medium', 'first', [mediumWall, mediumWall, mediumWall]),
    ...side(40, 'high', 'first', [20, 20, 20]),
    ...reRe.map((wall, i) => row(50 + i, 'high', 're-review', wall, extra(i))),
  ];
  test('unknown without the carry evidence', () => {
    const result = compare(baseline, current());
    expect(result.fiveX.claim).toBe('unknown');
  });
  test('met with a real carried high re-review', () => {
    expect(compare(baseline, current(undefined, (i) => (i === 0 ? { carry } : {}))).fiveX.claim).toBe('met');
  });
  test('not met with one required stratum not met', () => {
    expect(compare(baseline, current(undefined, (i) => (i === 0 ? { carry } : {}), 30)).fiveX.claim).toBe('not-met');
  });
  test('not met under a re-based target factor', () => {
    const result = compare(baseline, current(undefined, (i) => (i === 0 ? { carry } : {})), { targetFactors: { 'medium/first': 3 } });
    expect(result.fiveX.claim).toBe('not-met');
  });
  test('traceChecks, when given, withhold met for an unchecked row', () => {
    const rows = current(undefined, (i) => (i === 0 ? { carry } : {}));
    const result = compare(baseline, rows, { traceChecks: {} });
    expect(result.fiveX.claim).toBe('unknown');
  });
});

describe('refusals and exclusions', () => {
  const good = side(1, 'medium', 'first', [100, 100, 100]);
  const refusal = (bad) => same((mod) => mod.compareWalltime({ baseline: bad, current: cohort(good) }));
  test.each([
    ['wrong schema', { schema: 'nope', runs: good }],
    ['an unknown row key', cohort([{ ...good[0], surprise: 1 }])],
    ['a PR in two tiers', cohort([row(1, 'medium', 'first', 100), row(1, 'high', 'first', 100)])],
    ['a duplicate run_id', cohort([row(1, 'medium', 'first', 100, { id: 'x', run_id: 'r' }), row(2, 'medium', 'first', 100, { id: 'y', run_id: 'r' })])],
  ])('%s', (_name, bad) => {
    const result = refusal(bad);
    expect(result.ok).toBe(false);
    same((mod) => mod.computeWalltimeCohort(bad));
  });
  test('a stand-in row and a row of 0.5 minutes are excluded', () => {
    const doc = cohort([...good, row(9, 'medium', 'first', 100, { origin: 'stand-in' }), row(8, 'medium', 'first', 0.5)]);
    const result = same((mod) => mod.computeWalltimeCohort(doc));
    expect(JSON.stringify(result.excluded)).toMatch(/stand-in|0\.5/);
    same((mod) => mod.compareWalltime({ baseline: doc, current: cohort(good) }));
  });
  test('summarize leaves the non-enumerable raw out of the output', () => {
    const result = ours.computeWalltimeCohort(cohort(good));
    expect(JSON.stringify(result)).not.toContain('"raw"');
  });
});

// ---- a review trace on disk -----------------------------------------------------------------
let tmp;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'review-walltime-')); });
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

function writeTrace(root, startMs = 1000) {
  const built = buildReviewRun({
    kind: 'code-review', slug: 'feat', pr: 42, round: 1, headSha: H1, baseSha: null, warnings: [], startMs, endMs: startMs + 600000,
    calls: [{ startedAt: startMs, endedAt: startMs + 10 }], verdictCall: { startedAt: startMs + 590000, endedAt: startMs + 600000 },
    agents: [
      { id: 'a', type: 'code-reviewer', role: 'reviewer', start: startMs + 1000, stop: startMs + 300000, wave: 1, stat: { why: 'x' } },
      { id: 'b', type: 'code-reviewer', role: 'verifier', start: startMs + 310000, stop: startMs + 580000, wave: 1, stat: { why: 'x' } },
    ],
  });
  const dir = path.join(root, '.ensemble', 'state', 'toolchain');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `trace-${built.runId}.jsonl`), `${built.traceLines.join('\n')}\n`);
  return built.runId;
}

describe('rowFromTiming over a review-run-writer trace', () => {
  test('is the same row from both modules', () => {
    const runId = writeTrace(tmp);
    const timing = require('./review-timing').loadReviewTiming({ runId, projectRoot: tmp });
    const result = same((mod) => mod.rowFromTiming({ timing, pr: 42, tier: 'high', round: 'first', origin: 'real' }));
    expect(result.ok).toBe(true);
    expect(result.row.run_id).toBe(runId);
    same((mod) => mod.rowFromTiming({ timing, pr: 42, tier: 'high', round: 're-review', origin: 'real', carry: { headSha: H1, verdicts: [{ head: H1, carriedFrom: H2 }] } }));
  });
});

// ---- the CLI --------------------------------------------------------------------------------
function cli(args, input, cwd = tmp) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { input, cwd, encoding: 'utf8' });
  return { stdout: r.stdout, status: r.status };
}
const walltime = (payload, cwd) => cli(['walltime'], JSON.stringify(payload), cwd);

/** Sunstone's walltime-compare trace check, restated over the pinned modules (pr-review-cli.js:1075-1106). */
function pinnedTraceChecks(current, cwd) {
  const checks = {};
  for (const run of current.runs) {
    if (run.origin !== 'real') continue;
    if (typeof run.run_id !== 'string' || run.run_id === '') {
      checks[run.id] = { ok: false, reason: 'the row names no trace (run_id), so its figures cannot be re-derived' };
      continue;
    }
    const timing = loadPinnedReviewTiming().loadReviewTiming({ runId: run.run_id, projectRoot: cwd });
    const rebuilt = theirs.rowFromTiming({ timing, pr: run.pr, tier: run.tier, round: run.round, origin: run.origin, id: run.id });
    const differs = ['wall_min', 'chains', 'gate_runs', 'review_gate_spans'].filter((key) => rebuilt.row[key] !== run[key]);
    checks[run.id] = differs.length === 0
      ? { ok: true }
      : { ok: false, reason: differs.map((key) => `${key} is ${JSON.stringify(run[key])}, its trace says ${JSON.stringify(rebuilt.row[key])}`).join('; ') };
  }
  return checks;
}

describe('CLI walltime', () => {
  const base = cohort(side(1, 'medium', 'first', [100, 100, 100]));
  const cur = cohort(side(10, 'medium', 'first', [20, 20, 20]));

  test.each([
    ['summarize', () => ({ action: 'summarize', cohort: base }), (mod) => mod.computeWalltimeCohort(base)],
    ['compare', () => ({ action: 'compare', baseline: base, current: cur, targetFactors: { 'medium/first': 4 } }),
      (mod) => mod.compareWalltime({ baseline: base, current: cur, traceChecks: pinnedTraceChecks(cur, tmp), targetFactors: { 'medium/first': 4 } })],
    ['a refused cohort', () => ({ action: 'summarize', cohort: { schema: 'nope', runs: [] } }), (mod) => mod.computeWalltimeCohort({ schema: 'nope', runs: [] })],
  ])('%s prints the redacted answer and a newline, exit 0', (_name, payload, answer) => {
    const got = walltime(payload());
    expect(got.status).toBe(0);
    expect(got.stdout).toBe(`${JSON.stringify(redact(answer(theirs)))}\n`);
  });

  test('row from a trace in cwd', () => {
    const runId = writeTrace(tmp);
    const got = walltime({ action: 'row', pr: 42, tier: 'high', round: 'first', origin: 'real', runId, cwd: tmp });
    const timing = loadPinnedReviewTiming().loadReviewTiming({ runId, projectRoot: tmp });
    const want = theirs.rowFromTiming({ timing, pr: 42, tier: 'high', round: 'first', origin: 'real' });
    expect(got.status).toBe(0);
    expect(got.stdout).toBe(`${JSON.stringify(redact(want))}\n`);
  });

  test('compare re-derives real current rows from their traces: one matching, one not', () => {
    const runA = writeTrace(tmp, 1000);
    const runB = writeTrace(tmp, 5000);
    const rowOf = (runId, pr, id) => theirs.rowFromTiming({
      timing: loadPinnedReviewTiming().loadReviewTiming({ runId, projectRoot: tmp }), pr, tier: 'medium', round: 'first', origin: 'real', id,
    }).row;
    const matching = rowOf(runA, 42, 'match');
    const wrong = { ...rowOf(runB, 43, 'wrong') };
    wrong.wall_min += 1;
    const current = cohort([matching, wrong]);
    const traceChecks = pinnedTraceChecks(current, tmp);
    expect(traceChecks.match.ok).toBe(true);
    expect(traceChecks.wrong.ok).toBe(false);
    const want = theirs.compareWalltime({ baseline: base, current, traceChecks });
    const got = walltime({ action: 'compare', baseline: base, current, cwd: tmp });
    expect(got.status).toBe(0);
    expect(got.stdout).toBe(`${JSON.stringify(redact(want))}\n`);
    expect(got.stdout).toContain("trace-check-failed: row 'wrong'");
  });

  test('an unknown action, an extra key and invalid JSON print the error text, exit 1', () => {
    const unknown = walltime({ action: 'frob' });
    expect(unknown.status).toBe(1);
    expect(unknown.stdout).toBe(`${JSON.stringify({ error: "Unknown walltime action 'frob'. Expected one of: summarize, row, compare" })}\n`);
    const extra = walltime({ action: 'summarize', cohort: base, nope: 1 });
    expect(extra.status).toBe(1);
    expect(extra.stdout).toBe(`${JSON.stringify({ error: "walltime action 'summarize' does not accept payload key(s) 'nope'" })}\n`);
    const bad = cli(['walltime'], '{not json');
    expect(bad.status).toBe(1);
    expect(JSON.parse(bad.stdout).error).toMatch(/^invalid JSON on stdin: /);
  });

  test('an unknown subcommand names only walltime', () => {
    const got = cli(['metrics'], '{}');
    expect(got.status).toBe(1);
    expect(got.stdout).toBe(`${JSON.stringify({ error: "Unknown subcommand 'metrics'. Usage: review-walltime <walltime> < payload.json" })}\n`);
  });
});
