'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const W = require('./review-run-writer');
const { collect } = require('./run-trace-writer');
const { sunstoneFigures } = require('./agent-stats');
const reviewTiming = require('../scripts/review-timing');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');
const { loadPinnedReviewTiming } = require('../../../test/helpers/sunstone-review-timing-reference');
const agentRef = require('../../../test/helpers/sunstone-agent-stats-reference');

const FIXTURE_FINAL = path.resolve(__dirname, '../../../test/fixtures/sunstone/capture/out-run/repo/.ensemble/pr-review/run/run1/final.json');
const SAMPLES = path.resolve(__dirname, '../../../test/fixtures/subagent-transcripts/sess-sample-1/subagents');
const S1 = path.join(SAMPLES, 'agent-a1111111111111111.jsonl');
const T = (hhmmss) => `2026-12-03T${hhmmss}.000Z`;
const HEAD1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const HEAD2 = 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1';
const HEAD3 = 'c3d4e5f60718293a4b5c6d7e8f9012345678a1b2';

const NULL_BY_MAPPING = [
  'prState', 'mode', 'tier', 'depth', 'gate', 'reviewStatus', 'ledger', 'carry', 'votes', 'security', 'coverage',
  'notReviewed', 'approvals', 'protection', 'precheck', 'unavailable', 'reducedReview', 'statePath', 'headSha', 'baseSha',
];

const roots = [];
let cfg;
const savedCfg = process.env.CLAUDE_CONFIG_DIR;
beforeAll(() => { cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'rrw-cfg-')); process.env.CLAUDE_CONFIG_DIR = cfg; });
afterAll(() => {
  if (savedCfg === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = savedCfg;
  for (const r of [...roots, cfg]) fs.rmSync(r, { recursive: true, force: true });
});

function git(root, ...args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** A temp project: a git repo with two commits, the setting, current.json and feature folder `feat`. */
function mkProject(setting = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rrw-'));
  roots.push(root);
  git(root, 'init', '-q');
  git(root, 'config', 'user.email', 't@example.com');
  git(root, 'config', 'user.name', 't');
  fs.writeFileSync(path.join(root, 'a.txt'), '1');
  git(root, 'add', 'a.txt');
  git(root, 'commit', '-q', '-m', 'one');
  const base = git(root, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(root, 'a.txt'), '2');
  git(root, 'commit', '-q', '-am', 'two');
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify(setting === undefined ? {} : { ensemble: { sunstoneMetrics: setting } }));
  fs.mkdirSync(path.join(root, '.trd-state', 'feat'), { recursive: true });
  fs.writeFileSync(path.join(root, '.trd-state', 'current.json'), JSON.stringify({ trd: 'docs/TRD/feat.md' }));
  return { root, base };
}

const row = (event, ts, id, extra = {}) => ({ ts, event, agent_id: id, agent_type: 'general-purpose', session_id: 'sess-1', prompt_id: `p-${id}`, ...extra });
const writeLedger = (root, rows) => fs.writeFileSync(path.join(root, '.trd-state', 'feat', 'dispatch.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const writeDiscovered = (root, rows) => fs.writeFileSync(path.join(root, '.trd-state', 'feat', 'discovered.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const pendingRow = (ts, head, base) => ({ ts, foundBy: 'code-review', summary: `[review-pending] /code-review on ${head}${base ? ` base ${base}` : ''}` });
const finalPath = (root, id) => path.join(root, '.ensemble', 'pr-review', 'run', id, 'final.json');
const tracePathOf = (root, id) => path.join(root, '.ensemble', 'state', 'toolchain', `trace-${id}.jsonl`);
const readFinal = (root, id) => JSON.parse(fs.readFileSync(finalPath(root, id), 'utf8'));
const secs = (iso) => Math.floor(Date.parse(iso) / 1000);
const mode = (p) => fs.statSync(p).mode & 0o777;

function snapshot(root) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out[path.relative(root, p)] = fs.readFileSync(p, 'utf8');
    }
  };
  if (fs.existsSync(path.join(root, '.ensemble'))) walk(path.join(root, '.ensemble'));
  return out;
}

const runOf = (over) => ({
  run_id: 'run-x', command: 'implement-trd', session_id: 'sess-1',
  started_at: T('11:00:00'), ended_at: T('12:00:00'), outcome: 'complete', ...over,
});
const writeNow = (root, run) => W.writeReviewRuns(root, run, collect(root, run));

/** The /implement-trd fixture of TRD-004 (a). */
function implementFixture() {
  const p = mkProject();
  const base7 = p.base.slice(0, 7);
  writeLedger(p.root, [
    row('start', T('11:41:30'), 'cr1'),
    row('stop', '2026-12-03T11:47:39.500Z', 'cr1', { label: `/code-review high --fix ${base7}...HEAD`, agent_transcript_path: S1 }),
    // a stop row with no start row, of the review agent's prompt: no measured interval
    { ts: T('11:44:00'), event: 'stop', agent_id: 'stray1', session_id: 'sess-1', prompt_id: 'p-cr1' },
    // a second review, its label cut by Claude Code
    row('start', T('11:50:00'), 'cr2'),
    row('stop', T('11:52:00'), 'cr2', { label: '/code-review high --fix deadbee…' }),
    // not reviews of this run: another session, before the window, a task agent
    { ...row('start', T('11:41:40'), 'xs'), session_id: 'other' },
    { ...row('stop', T('11:45:00'), 'xs', { label: `/code-review high --fix ${base7}...HEAD` }), session_id: 'other' },
    row('start', T('10:30:00'), 'old'),
    row('stop', T('10:35:00'), 'old', { label: `/code-review high --fix ${base7}...HEAD` }),
    row('start', T('11:10:00'), 'imp'),
    row('stop', T('11:20:00'), 'imp', { label: 'task:TRD-001' }),
  ]);
  const pend1 = pendingRow(T('11:41:29'), HEAD1);
  writeDiscovered(p.root, [
    pend1,
    { ts: T('11:48:00'), resolves: pend1.ts, resolvesSummary: pend1.summary.slice(0, 80), summary: 'reviewed clean' },
    pendingRow(T('11:49:59'), HEAD2),
    pendingRow(T('10:29:59'), HEAD3), // before the run: never matched
  ]);
  return { ...p, run: runOf({}) };
}

describe('review-run-writer: an /implement-trd run with /code-review agents', () => {
  let fx;
  let res;
  beforeAll(() => { fx = implementFixture(); res = writeNow(fx.root, fx.run); });

  const id1 = () => `feat-${HEAD1.slice(0, 12)}-${secs(T('11:41:30'))}`;
  const id2 = () => `feat-${HEAD2.slice(0, 12)}-${secs(T('11:50:00'))}`;

  test('two /code-review agents give two review runs, each with its own pending row\'s headSha', () => {
    expect(res.skipped).toEqual([]);
    const dirs = fs.readdirSync(path.join(fx.root, '.ensemble', 'pr-review', 'run')).sort();
    expect(dirs).toEqual([id1(), id2()].sort());
    expect(readFinal(fx.root, id1()).headSha).toBe(HEAD1);
    expect(readFinal(fx.root, id2()).headSha).toBe(HEAD2);
  });

  test('final.json has the form of the captured Sunstone final.json', () => {
    const text = fs.readFileSync(finalPath(fx.root, id1()), 'utf8');
    const fixtureText = fs.readFileSync(FIXTURE_FINAL, 'utf8');
    const blank = (t) => { const o = JSON.parse(t); o.metrics.agentsByRole = {}; return JSON.stringify(o, null, 2) + '\n'; };
    expectSameForm(blank(text), blank(fixtureText), { nullable: NULL_BY_MAPPING });
    const actual = JSON.parse(text);
    const fixture = JSON.parse(fixtureText);
    expect(Object.keys(actual)).toEqual(Object.keys(fixture));
    expect(Object.keys(actual.metrics)).toEqual(Object.keys(fixture.metrics));
    expect(text).toBe(`${JSON.stringify(actual, null, 2)}\n`);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
    expect(mode(finalPath(fx.root, id1()))).toBe(0o600);
    expect(mode(path.dirname(finalPath(fx.root, id1())))).toBe(0o700);
    expect(mode(path.join(fx.root, '.ensemble', 'pr-review'))).toBe(0o700);
  });

  test('keys are null by the mapping, never imitated; reReview, triage and the adjudication keys are absent', () => {
    const f = readFinal(fx.root, id1());
    for (const k of ['prState', 'mode', 'tier', 'depth', 'gate', 'reviewStatus', 'ledger', 'carry', 'votes', 'security', 'coverage',
      'notReviewed', 'approvals', 'protection', 'precheck', 'unavailable', 'reducedReview', 'statePath']) expect(f[k]).toBeNull();
    for (const k of ['reReview', 'triage', 'adjudicate', 'adjudicatedBy', 'adjudications', 'rereadResults', 'restated']) expect(k in f).toBe(false);
    expect('triageCalls' in f.metrics).toBe(false);
    expect(f.ok).toBe(true);
    expect(f.status).toBe('DONE');
    expect(f.runId).toBe(id1());
  });

  test('metrics equal values computed by hand from the fixture times', () => {
    const m = readFinal(fx.root, id1()).metrics;
    const wall = Date.parse('2026-12-03T11:47:39.500Z') - Date.parse(T('11:41:30')); // 369500
    expect(wall).toBe(369500);
    expect(m).toEqual({
      wallMs: 369500, runnerCalls: 0, dispatchRounds: 1, agentsDispatched: 1, agentsByRole: { reviewer: 1 },
      adjudicationCalls: 0, orchestratorTurns: { atLeast: 1, basis: m.orchestratorTurns.basis },
      runnerMs: 0, agentActiveMs: 369500, orchestratorOnlyMs: 0,
    });
    // the basis is the sentence the vendored Sunstone computeMetrics returns
    expect(agentRef.pinMismatches()).toEqual([]);
    const support = require(path.join(agentRef.REF, 'pr-review-run-support.js'));
    const theirs = support.computeMetrics({ calls: [], waves: [] }, 0);
    expect(m.orchestratorTurns.basis).toBe(theirs.orchestratorTurns.basis);
    expect(W.ORCHESTRATOR_TURNS_BASIS).toBe(theirs.orchestratorTurns.basis);
  });

  test('baseSha: a whole hex base resolves through git; a cut label gives null and a warning', () => {
    const f1 = readFinal(fx.root, id1());
    expect(f1.baseSha).toBe(fx.base);
    const f2 = readFinal(fx.root, id2());
    expect(f2.baseSha).toBeNull();
    expect(f2.warnings.some((w) => /cut short/.test(w))).toBe(true);
  });

  test('warnings name a stop row with no start row of the review agent\'s prompt', () => {
    const f1 = readFinal(fx.root, id1());
    expect(f1.warnings).toHaveLength(1);
    expect(f1.warnings[0]).toMatch(/^1 ledger row of this review's prompt stops with no start row/);
  });

  test('the review trace: Sunstone\'s stage contract, parent_id null, figures on the agent end', () => {
    const lines = fs.readFileSync(tracePathOf(fx.root, id1()), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const starts = lines.filter((l) => l.type === 'span_start');
    expect(starts.map((l) => l.name)).toEqual(['review', 'review.reviewer']);
    for (const l of lines) expect(l.run_id).toBe(id1());
    for (const s of starts) expect(s.parent_id).toBeNull();
    expect(starts[0].attrs).toEqual({ round: 1, headSha: HEAD1 });
    expect(starts[0].kind).toBe('phase');
    expect(starts[1].kind).toBe('agent');
    expect(starts[1].attrs).toEqual({ agent: 'general-purpose-cr1', role: 'reviewer', round: 1, wave: 1 });
    const ends = lines.filter((l) => l.type === 'span_end');
    const root = ends.find((l) => l.span_id === starts[0].span_id);
    expect(root.attrs).toEqual({ phase: 'done' });
    const agentEnd = ends.find((l) => l.span_id === starts[1].span_id);
    expect(Object.keys(agentEnd.attrs).slice(0, 2)).toEqual(['state', 'last_message_ts']);
    expect(agentEnd.attrs.state).toBe('arrived');
    // figures are Sunstone's six, in its order (null with a reason when the transcript has nothing to measure)
    const keys = Object.keys(agentEnd.attrs).filter((k) => !k.endsWith('_reason')).slice(2);
    expect(keys).toEqual(['tool_calls', 'turns', 'retries', 'rate_limits', 'effort', 'model']);
    const stats = collect(fx.root, fx.run).agentStats.cr1;
    const want = sunstoneFigures(stats.measure || null, stats.why);
    const { state, last_message_ts, ...figures } = agentEnd.attrs; // eslint-disable-line no-unused-vars
    expect(figures).toEqual(want);
    expect(starts.every((s) => s.mono_ms === Date.parse(s.start_ts))).toBe(true);
  });

  test("the pinned Sunstone loadReviewTiming returns ok and equals review-timing.js byte for byte; its figures follow metrics", () => {
    const sunstone = loadPinnedReviewTiming();
    for (const id of [id1(), id2()]) {
      const theirs = sunstone.loadReviewTiming({ runId: id, projectRoot: fx.root });
      expect(theirs.ok).toBe(true);
      let ours = '';
      expect(reviewTiming.main([id, '--cwd', fx.root, '--json'], { out: (t) => { ours += t; } })).toBe(0);
      expect(ours).toBe(`${JSON.stringify(theirs)}\n`);
      const m = readFinal(fx.root, id).metrics;
      expect(theirs.wall.ms).toBe(m.wallMs);
      expect(theirs.activeMs.ms).toBeLessThanOrEqual(m.agentActiveMs);
      // no verifier and no verdict: the critical path is reported missing, by Sunstone's own rule
      expect(theirs.criticalPath.missing).toBe(true);
      expect(theirs.criticalPath.reason).toMatch(/no verifier span recorded/);
    }
  });

  test('a second writeReviewRuns changes no byte', () => {
    const before = snapshot(fx.root);
    const again = writeNow(fx.root, fx.run);
    expect(again.written).toEqual([]);
    expect(snapshot(fx.root)).toEqual(before);
  });

  test('the .ensemble/pr-review/.gitignore holds "*\\n" once and is never overwritten', () => {
    const gi = path.join(fx.root, '.ensemble', 'pr-review', '.gitignore');
    expect(fs.readFileSync(gi, 'utf8')).toBe('*\n');
  });
});

describe('review-run-writer: a /ship-build run with a PR and two findings rounds', () => {
  const B = Date.parse('2026-12-03T12:10:00.000Z');
  let fx;
  let run;

  beforeAll(() => {
    fx = mkProject();
    run = runOf({ run_id: 'run-ship', command: 'ship-build', session_id: 'sess-1', started_at: T('12:00:00'), ended_at: T('13:00:00') });
    const base7 = fx.base.slice(0, 7);
    const at = (ms) => new Date(B + ms).toISOString();
    const agent = (id, type, s, e, extra = {}) => [row('start', at(s), id, { agent_type: type }), row('stop', at(e), id, { agent_type: type, ...extra })];
    writeLedger(fx.root, [
      ...agent('v1', 'code-reviewer', 1000, 61000),
      ...agent('r1', 'code-reviewer', 64000, 124000),
      ...agent('d1', 'app-debugger', 70000, 90000),
      ...agent('cr', 'general-purpose', 100000, 110000, { label: `/code-review high --fix ${base7}...HEAD` }),
      ...agent('v2', 'code-reviewer', 200500, 200900),
      ...agent('early', 'code-reviewer', -5000, -4000), // before every step window
    ]);
    writeDiscovered(fx.root, [pendingRow(at(99000), HEAD3)]);
    const call = (c, step, pass, s, e) => ({ call: c, step, pass, startedAt: B + s, endedAt: B + e });
    const shipped = {
      version: 2, startedAt: T('12:05:00'), updatedAt: T('12:20:00'), status: 'done', shipped: true, cursor: null, handedOut: null,
      work: { kind: 'feature', id: 'feat', trd: 'docs/TRD/feat.md', branch: 'b' },
      steps: [
        { id: '1', section: 'ship', primitive: 'push', params: {} },
        { id: '2', section: 'ship', primitive: 'open-pr', params: {} },
        {
          id: '3', section: 'ship', primitive: 'repeat', repeat: { until: 'clean', rounds: 2 },
          body: [
            { id: '3.1', section: 'ship', primitive: 'push', params: {} },
            { id: '3.2', section: 'ship', primitive: 'wait-ci', params: {} },
            { id: '3.3', section: 'ship', primitive: 'collect-findings', params: {} },
            { id: '3.4', section: 'ship', primitive: 'fix-findings', params: {} },
          ],
        },
      ],
      results: [
        { step: '2', pass: 1, result: 'opened', data: { pr: 42 }, reason: null, at: at(-60000) },
        { step: '3.3', pass: 1, result: 'found', data: { judgedHead: HEAD1 }, reason: null, at: at(62500) },
        { step: '3.4', pass: 1, result: 'fixed', data: {}, reason: null, at: at(125000) },
        { step: '3.3', pass: 2, result: 'clean', data: { judgedHead: HEAD2 }, reason: null, at: at(201300) },
      ],
      calls: [
        call('next', '3.1', 1, -20000, -19500), call('record', '3.1', 1, -19000, -18900),
        call('next', '3.2', 1, -10000, -9800), call('record', '3.2', 1, -5000, -4900),
        call('next', '3.3', 1, 0, 500), call('record', '3.3', 1, 62000, 62500),
        call('next', '3.4', 1, 63000, 63400), call('record', '3.4', 1, 124500, 125000),
        call('next', '3.3', 2, 200000, 200400), call('record', '3.3', 2, 201000, 201300),
        // a record of another run, outside this run's window
        { call: 'next', step: '3.3', pass: 1, startedAt: B - 7200000, endedAt: B - 7199000 },
      ],
    };
    fs.writeFileSync(path.join(fx.root, '.trd-state', 'feat', 'shipped.json'), JSON.stringify(shipped, null, 2));
    writeNow(fx.root, run);
  });

  const round1 = () => `pr42-${HEAD1.slice(0, 12)}-${Math.floor(B / 1000)}`;
  const round2 = () => `pr42-${HEAD2.slice(0, 12)}-${Math.floor((B + 200000) / 1000)}`;
  const chained = () => `feat-${HEAD3.slice(0, 12)}-${Math.floor((B + 100000) / 1000)}`;

  test('three review runs: one per round and one for the chained /code-review', () => {
    const dirs = fs.readdirSync(path.join(fx.root, '.ensemble', 'pr-review', 'run')).sort();
    expect(dirs).toEqual([round1(), round2(), chained()].sort());
  });

  test('the found round: roles in first-dispatch order, fixing agents and the /code-review agent uncounted, values by hand', () => {
    const f = readFinal(fx.root, round1());
    expect(f.headSha).toBe(HEAD1);
    expect(f.baseSha).toBeNull();
    expect(Object.keys(f.metrics.agentsByRole)).toEqual(['verifier', 'reviewer']);
    expect(f.metrics).toEqual({
      wallMs: 125000, // B .. B+125000
      runnerCalls: 4, // next+record of 3.3 and of 3.4 at pass 1
      dispatchRounds: 2,
      agentsDispatched: 2,
      agentsByRole: { verifier: 1, reviewer: 1 },
      adjudicationCalls: 0,
      orchestratorTurns: { atLeast: 6, basis: W.ORCHESTRATOR_TURNS_BASIS },
      runnerMs: 500 + 500 + 400 + 500,
      agentActiveMs: 60000 + 60000,
      orchestratorOnlyMs: 125000 - 1900 - 120000,
    });
    expect(f.metrics.orchestratorOnlyMs).toBe(3100);
  });

  test('the clean round', () => {
    const f = readFinal(fx.root, round2());
    expect(f.headSha).toBe(HEAD2);
    expect(f.metrics).toMatchObject({
      wallMs: 1300, runnerCalls: 2, dispatchRounds: 1, agentsDispatched: 1, agentsByRole: { verifier: 1 },
      runnerMs: 700, agentActiveMs: 400, orchestratorOnlyMs: 200,
    });
  });

  test('the round metrics equal Sunstone\'s computeMetrics over the same calls and agents', () => {
    expect(agentRef.pinMismatches()).toEqual([]);
    const support = require(path.join(agentRef.REF, 'pr-review-run-support.js'));
    const calls = [[0, 500], [62000, 62500], [63000, 63400], [124500, 125000]].map(([s, e]) => ({ startedAt: B + s, endedAt: B + e }));
    const run1 = {
      calls,
      waves: [
        { status: 'collected', agents: [{ role: 'verifier', dispatchedAt: B + 1000, arrivedAt: B + 61000 }] },
        { status: 'collected', agents: [{ role: 'reviewer', dispatchedAt: B + 64000, arrivedAt: B + 124000 }] },
      ],
    };
    expect(readFinal(fx.root, round1()).metrics).toEqual(support.computeMetrics(run1, B + 125000));
  });

  test('the chained /code-review is its own run, with its own head and base', () => {
    const f = readFinal(fx.root, chained());
    expect(f.headSha).toBe(HEAD3);
    expect(f.baseSha).toBe(fx.base);
    expect(f.metrics.wallMs).toBe(10000);
    expect(f.metrics.agentsByRole).toEqual({ reviewer: 1 });
  });

  test('traces: the pinned loadReviewTiming is ok, equals review-timing.js, and the critical path is missing for the predicted reason', () => {
    const sunstone = loadPinnedReviewTiming();
    const want = {
      [round1()]: /the steps overlap or run out of order/,
      [round2()]: /no reviewer span recorded/,
      [chained()]: /no verifier span recorded/,
    };
    for (const id of [round1(), round2(), chained()]) {
      const theirs = sunstone.loadReviewTiming({ runId: id, projectRoot: fx.root });
      expect(theirs.ok).toBe(true);
      let ours = '';
      reviewTiming.main([id, '--cwd', fx.root, '--json'], { out: (t) => { ours += t; } });
      expect(ours).toBe(`${JSON.stringify(theirs)}\n`);
      const m = readFinal(fx.root, id).metrics;
      expect(theirs.wall.ms).toBe(m.wallMs);
      expect(theirs.activeMs.ms).toBeLessThanOrEqual(m.agentActiveMs);
      expect(theirs.criticalPath.missing).toBe(true);
      expect(JSON.stringify(theirs.criticalPath)).toMatch(want[id]);
    }
  });

  test('a round\'s trace holds review, its agents and the verdict (the round\'s last record call), parent_id null, round and wave attrs', () => {
    const lines = fs.readFileSync(tracePathOf(fx.root, round1()), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const starts = lines.filter((l) => l.type === 'span_start');
    expect(starts.map((l) => l.name)).toEqual(['review', 'review.verifier', 'review.reviewer', 'review.verdict']);
    expect(starts[0].attrs).toEqual({ pr: 42, round: 1, headSha: HEAD1 });
    expect(starts[1].attrs).toMatchObject({ role: 'verifier', round: 1, wave: 1 });
    expect(starts[2].attrs).toMatchObject({ role: 'reviewer', round: 1, wave: 1 });
    expect(starts[3].attrs).toEqual({ round: 1, headSha: HEAD1 });
    expect(starts[3].mono_ms).toBe(B + 124500);
    for (const s of starts) expect(s.parent_id).toBeNull();
    const verdictEnd = lines.find((l) => l.type === 'span_end' && l.span_id === starts[3].span_id);
    expect(verdictEnd.attrs).toEqual({});
    expect(verdictEnd.mono_ms).toBe(B + 125000);
  });
});

describe('review-run-writer: waves', () => {
  const mk = (agents) => W.buildReviewRun({
    kind: 'ship-round', slug: 'feat', pr: 1, round: 1, headSha: HEAD1, baseSha: null, warnings: [], startMs: 0, endMs: 100000,
    calls: [{ startedAt: 0, endedAt: 10 }], verdictCall: null,
    agents: agents.map(([id, role, start, stop]) => ({ id, type: 'code-reviewer', role, start, stop, wave: 1, stat: { why: 'x' } })),
  });

  test('an agent joins the wave while one is running, otherwise opens the next; roles are numbered apart', () => {
    const built = mk([['a', 'reviewer', 1000, 5000], ['b', 'reviewer', 2000, 9000], ['c', 'reviewer', 9500, 12000], ['d', 'verifier', 20000, 30000]]);
    const waves = built.traceLines.map((l) => JSON.parse(l)).filter((l) => l.type === 'span_start' && l.kind === 'agent')
      .map((l) => [l.attrs.agent, l.attrs.role, l.attrs.wave]);
    expect(waves).toEqual([['code-reviewer-a', 'reviewer', 1], ['code-reviewer-b', 'reviewer', 1], ['code-reviewer-c', 'reviewer', 2], ['code-reviewer-d', 'verifier', 1]]);
    expect(built.finalJson.metrics.dispatchRounds).toBe(3);
  });

  test('an agent with no stop row has only a span_start and is measured to the end of the review', () => {
    const built = mk([['a', 'reviewer', 1000, null]]);
    const lines = built.traceLines.map((l) => JSON.parse(l));
    expect(lines.filter((l) => l.type === 'span_start').map((l) => l.name)).toEqual(['review', 'review.reviewer']);
    expect(lines.filter((l) => l.type === 'span_end')).toHaveLength(1);
    expect(built.finalJson.metrics.agentActiveMs).toBe(99000);
  });

  test('a run id is cut to the charset', () => {
    const built = W.buildReviewRun({
      kind: 'code-review', slug: `${'x'.repeat(200)}`, pr: null, round: 1, headSha: HEAD1, baseSha: null, warnings: [], startMs: 5000, endMs: 6000,
      calls: [], verdictCall: null, agents: [],
    });
    expect(built.runId).toMatch(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
    expect(built.runId.endsWith(`-${HEAD1.slice(0, 12)}-5`)).toBe(true);
    expect(W.buildReviewRun({ kind: 'code-review', slug: 'f', pr: null, round: 1, headSha: null, baseSha: null, warnings: [], startMs: 5000, endMs: 6000, calls: [], verdictCall: null, agents: [] }).runId).toBe('f-5');
  });
});

describe('review-run-writer: the setting and failure posture', () => {
  test.each([['absent', undefined], ['false', false], ['the string "true"', 'true']])('with the setting %s nothing is written, not even .ensemble/', (_n, setting) => {
    const fx = implementFixture();
    fs.writeFileSync(path.join(fx.root, '.claude', 'settings.json'), JSON.stringify(setting === undefined ? { ensemble: {} } : { ensemble: { sunstoneMetrics: setting } }));
    const res = writeNow(fx.root, fx.run);
    expect(res.written).toEqual([]);
    expect(fs.existsSync(path.join(fx.root, '.ensemble'))).toBe(false);
  });

  test('nothing exported throws on bad input', () => {
    expect(() => W.writeReviewRuns(null, null, null)).not.toThrow();
    expect(() => W.writeReviewRuns('/nonexistent-root-xyz', { started_at: 'x' }, {})).not.toThrow();
    expect(() => W.findReviews('/nonexistent-root-xyz', { started_at: T('11:00:00'), session_id: 's' }, { ledger: 'nope' })).not.toThrow();
    expect(W.findReviews('/nonexistent-root-xyz', null, null)).toEqual([]);
  });

  test('a symlinked .ensemble is refused, nothing written through it', () => {
    const fx = implementFixture();
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'rrw-else-'));
    roots.push(elsewhere);
    fs.symlinkSync(elsewhere, path.join(fx.root, '.ensemble'));
    const res = writeNow(fx.root, fx.run);
    expect(res.written).toEqual([]);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });

  test('a run with no review leaves nothing', () => {
    const fx = mkProject();
    writeLedger(fx.root, [row('start', T('11:10:00'), 'imp'), row('stop', T('11:20:00'), 'imp', { label: 'task:TRD-001' })]);
    const res = writeNow(fx.root, runOf({}));
    expect(res.written).toEqual([]);
    expect(fs.existsSync(path.join(fx.root, '.ensemble'))).toBe(false);
  });
});

describe('review-run-writer: ship rounds, command name and unfinished rounds', () => {
  const B = Date.parse('2026-12-03T12:10:00.000Z');
  const call = (c, step, pass, s, e) => ({ call: c, step, pass, startedAt: B + s, endedAt: B + e });
  const shippedWith = (calls) => ({
    version: 2, startedAt: T('12:05:00'), updatedAt: T('12:20:00'), status: 'running', shipped: false, cursor: null, handedOut: null,
    work: { kind: 'feature', id: 'feat', trd: 'docs/TRD/feat.md', branch: 'b' },
    steps: [{
      id: '3', section: 'ship', primitive: 'repeat', repeat: { until: 'clean', rounds: 2 },
      body: [
        { id: '3.3', section: 'ship', primitive: 'collect-findings', params: {} },
        { id: '3.4', section: 'ship', primitive: 'fix-findings', params: {} },
      ],
    }],
    results: [{ step: '3.3', pass: 1, result: 'found', data: { judgedHead: HEAD1 }, reason: null, at: new Date(B + 1000).toISOString() }],
    calls,
  });
  const runFor = (command) => runOf({ run_id: 'run-ns', command, session_id: 'sess-1', started_at: T('12:00:00'), ended_at: T('13:00:00') });

  test('a plugin-namespaced /<plugin>:ship-build run is read as /ship-build', () => {
    const fx = mkProject();
    fs.writeFileSync(path.join(fx.root, '.trd-state', 'feat', 'shipped.json'), JSON.stringify(shippedWith([
      call('next', '3.3', 1, 0, 100), call('record', '3.3', 1, 1000, 1100),
      call('next', '3.4', 1, 2000, 2100), call('record', '3.4', 1, 3000, 3100),
    ])));
    const reviews = W.findReviews(fx.root, runFor('/ensemble-vnext:ship-build'), { ledger: [] });
    expect(reviews.map((r) => [r.kind, r.round])).toEqual([['ship-round', 1]]);
  });

  test('a round whose fix-findings step was handed out and never recorded has no measured end: no review run', () => {
    const fx = mkProject();
    fs.writeFileSync(path.join(fx.root, '.trd-state', 'feat', 'shipped.json'), JSON.stringify(shippedWith([
      call('next', '3.3', 1, 0, 100), call('record', '3.3', 1, 1000, 1100),
      call('next', '3.4', 1, 2000, 2100),
    ])));
    expect(W.findReviews(fx.root, runFor('/ship-build'), { ledger: [] })).toEqual([]);
  });
});

describe('review-run-writer: a review agent found from its [review-pending] row', () => {
  const unlabelled = (id, start, stop, extra = {}) => [row('start', T(start), id, extra), row('stop', T(stop), id, extra)];
  const setup = (rows, pend) => {
    const p = mkProject();
    writeLedger(p.root, rows);
    writeDiscovered(p.root, pend);
    return p;
  };
  const reviewsOf = (p) => W.findReviews(p.root, runOf({}), collect(p.root, runOf({})));

  test('(a) an unlabelled agent after the row is the review; writeReviewRuns writes final.json and the trace', () => {
    const p = setup(unlabelled('u1', '11:41:30', '11:47:00'), [pendingRow(T('11:41:29'), HEAD1)]);
    const rs = reviewsOf(p);
    expect(rs).toHaveLength(1);
    expect(rs[0].headSha).toBe(HEAD1);
    expect(rs[0].agents.map((g) => g.id)).toEqual(['u1']);
    const res = writeNow(p.root, runOf({}));
    expect(res.skipped).toEqual([]);
    const id = `feat-${HEAD1.slice(0, 12)}-${secs(T('11:41:30'))}`;
    expect(fs.existsSync(finalPath(p.root, id))).toBe(true);
    expect(fs.existsSync(tracePathOf(p.root, id))).toBe(true);
  });

  test('(a2) the pinned Sunstone timing reader accepts the unlabelled review and reports the review agent\'s own start and stop', () => {
    const p = setup(unlabelled('u1', '11:41:30', '11:47:00'), [pendingRow(T('11:41:29'), HEAD1)]);
    writeNow(p.root, runOf({}));
    const id = `feat-${HEAD1.slice(0, 12)}-${secs(T('11:41:30'))}`;
    const theirs = loadPinnedReviewTiming().loadReviewTiming({ runId: id, projectRoot: p.root });
    expect(theirs.ok).toBe(true);
    const want = Date.parse(T('11:47:00')) - Date.parse(T('11:41:30'));
    expect(theirs.wall.ms).toBe(want);
    expect(theirs.activeMs.ms).toBe(want);
    expect(readFinal(p.root, id).metrics.wallMs).toBe(want);
    let ours = '';
    expect(reviewTiming.main([id, '--cwd', p.root, '--json'], { out: (t) => { ours += t; } })).toBe(0);
    expect(ours).toBe(`${JSON.stringify(theirs)}\n`);
  });

  test('(b) no pending row: nothing is taken', () => {
    const p = setup(unlabelled('u1', '11:41:30', '11:47:00'), [pendingRow(T('10:29:59'), HEAD3)]);
    expect(reviewsOf(p)).toHaveLength(0);
  });

  test('(c) another session, an earlier start, a start over 120 s late and a task label are never taken', () => {
    const other = { session_id: 'other' };
    const cases = [
      [unlabelled('x', '11:41:30', '11:47:00', other)],
      [unlabelled('x', '11:41:00', '11:47:00')],
      [unlabelled('x', '11:43:30', '11:47:00')],
      [[row('start', T('11:41:30'), 'x'), row('stop', T('11:47:00'), 'x', { label: 'task:FIX-001' })]],
    ];
    for (const [rows] of cases) {
      expect(reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1)]))).toHaveLength(0);
    }
  });

  test('a later agent is not taken when the first agent after the row is not the review', () => {
    const rows = [
      row('start', T('11:41:30'), 'first'), row('stop', T('11:41:40'), 'first', { label: 'task:FIX-001' }),
      ...unlabelled('later', '11:42:00', '11:47:00'),
    ];
    expect(reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1)]))).toHaveLength(0);
  });

  test('(d) two pending rows with two unlabelled agents give two reviews, each agent once', () => {
    const rows = [...unlabelled('u1', '11:41:30', '11:47:00'), ...unlabelled('u2', '11:50:00', '11:52:00')];
    const rs = reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1), pendingRow(T('11:49:59'), HEAD2)]));
    expect(rs.map((r) => [r.headSha, r.agents[0].id])).toEqual([[HEAD1, 'u1'], [HEAD2, 'u2']]);
  });

  test('a labelled review keeps its own earlier row, leaving a later row to the review it belongs to', () => {
    const rows = [
      row('start', T('11:41:30'), 'cr'), row('stop', T('11:50:00'), 'cr', { label: '/code-review high --fix main...HEAD' }),
      ...unlabelled('u2', '11:42:01', '11:45:00'),
    ];
    const rs = reviewsOf(setup(rows, [pendingRow(T('11:40:00'), HEAD1), pendingRow(T('11:42:00'), HEAD2)]));
    expect(rs.map((r) => [r.headSha, r.agents[0].id])).toEqual([[HEAD1, 'cr'], [HEAD2, 'u2']]);
  });

  test('a review that started before its row is not replaced by its nested child: nothing is taken', () => {
    const rows = [...unlabelled('rev', '11:41:28', '11:47:00'), ...unlabelled('child', '11:41:35', '11:44:00')];
    expect(reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1)]))).toHaveLength(0);
  });

  test('a non-string label on the first agent takes nothing and leaves the other reviews in place', () => {
    const rows = [
      row('start', T('11:41:30'), 'odd'), row('stop', T('11:47:00'), 'odd', { label: 42 }),
      ...unlabelled('u2', '11:50:00', '11:52:00'),
    ];
    const rs = reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1), pendingRow(T('11:49:59'), HEAD2)]));
    expect(rs.map((r) => [r.headSha, r.agents[0].id])).toEqual([[HEAD2, 'u2']]);
  });

  test('(e) a labelled review beside its pending row is one review, not two', () => {
    const rows = [row('start', T('11:41:30'), 'cr'), row('stop', T('11:47:00'), 'cr', { label: '/code-review high --fix deadbee…' })];
    expect(reviewsOf(setup(rows, [pendingRow(T('11:41:29'), HEAD1)]))).toHaveLength(1);
  });
});

describe('review-run-writer: the base recorded in the [review-pending] row', () => {
  const run = runOf({});
  const baseOf = (p, rows, pend) => {
    writeLedger(p.root, rows);
    writeDiscovered(p.root, pend);
    const rs = W.findReviews(p.root, run, collect(p.root, run));
    expect(rs).toHaveLength(1);
    return rs[0];
  };
  const labelled = (label) => [row('start', T('11:41:30'), 'cr'), row('stop', T('11:47:00'), 'cr', { label })];
  const noBaseWarning = (r) => r.warnings.filter((w) => /baseSha/.test(w));

  test('(a) the row\'s base wins over a label whose range base is a branch name', () => {
    const p = mkProject();
    const r = baseOf(p, labelled('/code-review high --fix main...HEAD'), [pendingRow(T('11:41:29'), HEAD1, p.base)]);
    expect(r.baseSha).toBe(p.base);
    expect(noBaseWarning(r)).toEqual([]);
  });

  test('(b) an unlabelled review takes the base in its row', () => {
    const p = mkProject();
    const rows = [row('start', T('11:41:30'), 'u1'), row('stop', T('11:47:00'), 'u1')];
    const r = baseOf(p, rows, [pendingRow(T('11:41:29'), HEAD1, p.base)]);
    expect(r.baseSha).toBe(p.base);
    expect(noBaseWarning(r)).toEqual([]);
  });

  test('(c) an old-form row (no base) with a branch-name label still gives null and the branch-name warning', () => {
    const p = mkProject();
    const r = baseOf(p, labelled('/code-review high --fix main...HEAD'), [pendingRow(T('11:41:29'), HEAD1)]);
    expect(r.baseSha).toBeNull();
    expect(noBaseWarning(r).join()).toMatch(/not a commit id \(a branch name may have moved/);
  });

  test('(d) a cut label and no recorded base give null and a warning', () => {
    const p = mkProject();
    const r = baseOf(p, labelled('/code-review high --fix deadbee…'), [pendingRow(T('11:41:29'), HEAD1)]);
    expect(r.baseSha).toBeNull();
    expect(noBaseWarning(r).join()).toMatch(/cut short/);
  });

  // Claude Code cuts a multi-line args string to `<first line>\n\nAlso …`, so the range is mid-label.
  test.each([['a newline', '\n\n'], ['a space', ' ']])('a range followed by %s and a cut tail resolves when the row has none', (_, gap) => {
    const p = mkProject();
    const r = baseOf(p, labelled(`/code-review high --fix ${p.base.slice(0, 7)}...HEAD${gap}Also …`), [pendingRow(T('11:41:29'), HEAD1)]);
    expect(r.baseSha).toBe(p.base);
    expect(noBaseWarning(r)).toEqual([]);
  });

  test.each(['...HEAD…', '...HE…', '...…', '…'])('a label cut after the base as %s gives null and a warning', (tail) => {
    const p = mkProject();
    const r = baseOf(p, labelled(`/code-review high --fix ${p.base.slice(0, 7)}${tail}`), [pendingRow(T('11:41:29'), HEAD1)]);
    expect(r.baseSha).toBeNull();
    expect(noBaseWarning(r).join()).toMatch(/cut short/);
  });

  test('a hex base in the label still resolves when the row has none', () => {
    const p = mkProject();
    const r = baseOf(p, labelled(`/code-review high --fix ${p.base.slice(0, 7)}...HEAD`), [pendingRow(T('11:41:29'), HEAD1)]);
    expect(r.baseSha).toBe(p.base);
  });
});

describe('vendored copies', () => {
  const repo = path.resolve(__dirname, '..', '..', '..');
  test('.claude/lib copies are byte-identical, packages/full/lib is a symlink', () => {
    for (const f of ['review-run-writer.js', 'sunstone-mode.js', 'ship-sequencer.js', 'run-trace-writer.js']) {
      expect(fs.readFileSync(path.join(repo, '.claude/lib', f)).equals(fs.readFileSync(path.join(__dirname, f)))).toBe(true);
    }
    expect(fs.readlinkSync(path.join(repo, 'packages/full/lib/review-run-writer.js'))).toBe('../../core/lib/review-run-writer.js');
  });
  test('the header names the Sunstone sources and the commit', () => {
    const head = fs.readFileSync(path.join(__dirname, 'review-run-writer.js'), 'utf8').slice(0, 2500);
    expect(head).toMatch(/Apache License, Version 2\.0/);
    expect(head).toMatch(/pr-review-run\.js/);
    expect(head).toMatch(/pr-review-run-support\.js/);
    expect(head).toMatch(/c9a147fe/);
  });
});
