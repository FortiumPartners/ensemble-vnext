'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { buildTrace, collect, writeRunTrace, writeRunRecords } = require('./run-trace-writer');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');
const { loadPinnedRunTrace } = require('../../../test/helpers/sunstone-run-trace-reference');
const { loadPinnedParseAgentStats } = require('../../../test/helpers/sunstone-agent-stats-reference');

const SAMPLE = path.resolve(__dirname, '../../../test/fixtures/sunstone/conformance-samples/trace-run-sample-1.jsonl');
const CAPTURED_TRACE = path.resolve(__dirname, '../../../test/fixtures/sunstone/capture/out-run/trace-run1.jsonl');
const SAMPLES = path.resolve(__dirname, '../../../test/fixtures/subagent-transcripts/sess-sample-1/subagents');
const S1 = path.join(SAMPLES, 'agent-a1111111111111111.jsonl');
const S3 = path.join(SAMPLES, 'agent-a3333333333333333.jsonl');
const WF = path.join(SAMPLES, 'workflows/wf-sample/agent-a2222222222222222.jsonl');
const MISSING = path.join(SAMPLES, 'agent-a9999999999999999.jsonl');
const SUMMARY = path.resolve(__dirname, '../scripts/run-trace-summary.js');
const SID = 'sess-1';
const RUN = {
  run_id: 'run-fixture-1', command: 'implement-trd', session_id: SID,
  started_at: '2026-12-03T10:00:00.000Z', ended_at: '2026-12-03T11:00:00.000Z', outcome: 'complete',
};
const T = (hhmmss) => `2026-12-03T${hhmmss}.000Z`;

const ledger = (event, ts, id, extra = {}) => JSON.stringify({ ts: T(ts), event, agent_id: id, agent_type: 'backend-implementer', session_id: SID, ...extra });

function mkProject(opts = {}) {
  const enabled = 'enabled' in opts ? opts.enabled : true;
  const withSession = opts.withSession !== false;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtw-'));
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'rtw-cfg-'));
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  const settings = enabled === undefined ? {} : { ensemble: { sunstoneMetrics: enabled } };
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify(settings));
  const st = path.join(root, '.trd-state');
  fs.mkdirSync(path.join(st, 'feat'), { recursive: true });
  fs.writeFileSync(path.join(st, 'current.json'), JSON.stringify({ trd: 'docs/TRD/feat.md' }));
  fs.writeFileSync(path.join(st, 'feat', 'implement.json'), JSON.stringify({
    tasks: { 'TRD-001': { phase: 1 }, 'TRD-002': { phase: 1 }, 'TRD-003': { phase: 2 } },
    checkpoints: [
      { phase: 1, timestamp: T('10:20:00') },
      { phase: 0, timestamp: T('09:00:00') }, // before the run window
    ],
  }));
  // feature ledger (rotated half in .1, rest in the live file)
  fs.writeFileSync(path.join(st, 'feat', 'dispatch.jsonl.1'), [
    ledger('start', '10:01:00', 'a1'), ledger('stop', '10:05:00', 'a1', { label: 'task:TRD-001', agent_transcript_path: MISSING }), // failed attempt, transcript gone
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(st, 'feat', 'dispatch.jsonl'), [
    ledger('start', '10:06:00', 'a2'), ledger('stop', '10:12:00', 'a2', { label: 'task:TRD-001', agent_transcript_path: S1 }), // retry; every sample line is later than this stop row
    ledger('start', '10:07:00', 'a3'), ledger('stop', '10:11:00', 'a3', { label: 'task:TRD-002' }),
    ledger('start', '10:13:00', 'g1'), ledger('stop', '10:18:00', 'g1', { label: 'gate:phase-gate', agent_transcript_path: S1 }),
    // resumed agent: an earlier stop row, then a later one with the transcript having lines after the first
    ledger('start', '10:50:00', 'b1'), ledger('stop', '10:55:00', 'b1', { agent_transcript_path: WF }),
    ledger('stop', '11:46:00', 'b1', { agent_transcript_path: S1 }),
    ledger('start', '10:51:00', 'b2'), JSON.stringify({ ts: '2026-12-03T11:41:51.500Z', event: 'stop', agent_id: 'b2', agent_type: 'backend-implementer', session_id: SID, agent_transcript_path: S3 }),
    ledger('start', '10:52:00', 'b3'), ledger('stop', '10:53:00', 'b3', { agent_transcript_path: WF }),
    ledger('start', '10:30:00', 'a4'), // phase-2 task, no stop row
    JSON.stringify({ ts: T('10:08:00'), event: 'start', agent_id: 'x1', agent_type: 'other', session_id: 'other-session' }),
    JSON.stringify({ ts: T('10:09:00'), event: 'stop', agent_id: 'x1', agent_type: 'other', session_id: 'other-session', label: 'task:TRD-001' }),
    ledger('start', '09:30:00', 'old1'), ledger('stop', '09:31:00', 'old1', { label: 'task:TRD-001' }), // outside window
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(st, '_dispatch.jsonl'), [
    ledger('start', '10:14:00', 's1'), ledger('stop', '10:15:00', 's1'), // unrelated subagent
  ].join('\n') + '\n');
  // a1's stop label is only on its stop row; a4 has none, so a4 is classified from its label-less start
  // (written as subagent, unfinished): the phase-2 task is then covered by the stop-less case below.

  const sessionLines = [
    { type: 'assistant', timestamp: T('10:02:00'), message: { content: [{ type: 'tool_use', id: 'toolu_A', name: 'AskUserQuestion', input: {} }] } },
    { type: 'user', timestamp: T('10:03:30'), message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_A', content: 'x' }] } },
    { type: 'assistant', timestamp: T('10:40:00'), message: { content: [{ type: 'tool_use', id: 'toolu_B', name: 'AskUserQuestion', input: {} }] } },
    { type: 'assistant', timestamp: T('10:41:00'), message: { content: [{ type: 'tool_use', id: 'toolu_C', name: 'Bash', input: {} }] } },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n';
  if (withSession) {
    fs.mkdirSync(path.join(cfg, 'projects', 'proj'), { recursive: true });
    fs.writeFileSync(path.join(cfg, 'projects', 'proj', `${SID}.jsonl`), sessionLines);
  }
  return { root, cfg };
}

const parse = (text) => text.trim().split('\n').map((l) => JSON.parse(l));
const emptyAttrs = (text) => text.trim().split('\n').map((l) => { const o = JSON.parse(l); o.attrs = {}; return JSON.stringify(o); }).join('\n') + '\n';
const tracePath = (root) => path.join(root, '.ensemble', 'state', 'toolchain', `trace-${RUN.run_id}.jsonl`);

describe('run-trace-writer', () => {
  let saved;
  beforeEach(() => { saved = process.env.CLAUDE_CONFIG_DIR; });
  afterEach(() => { if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = saved; });

  function written(opts) {
    const p = mkProject(opts);
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    const res = writeRunTrace(p.root, RUN);
    return { ...p, res, text: fs.existsSync(tracePath(p.root)) ? fs.readFileSync(tracePath(p.root), 'utf8') : null };
  }
  const spansOf = (text) => {
    const recs = parse(text);
    const by = new Map();
    for (const r of recs) {
      if (r.type === 'span_start') by.set(r.span_id, { ...r, end: null });
      else by.get(r.span_id).end = r;
    }
    return [...by.values()];
  };

  test('form, ids, attrs types', () => {
    const { res, text } = written();
    expect(res.written).toBe(true);
    expectSameForm(emptyAttrs(text), emptyAttrs(fs.readFileSync(SAMPLE, 'utf8')));
    for (const r of parse(text)) {
      // span_end attrs hold figures (integers, null) on agent spans; span_start attrs are all strings
      if (r.type === 'span_start') expect(Object.values(r.attrs).every((v) => typeof v === 'string')).toBe(true);
      expect(r.span_id).toMatch(/^[0-9a-f]{12}$/);
    }
    expect(fs.readFileSync(path.join(path.dirname(path.dirname(tracePath(written().root))), '.gitignore'), 'utf8')).toBe('*\n');
  });

  test('every span carries the measured times of its record', () => {
    const { text } = written();
    const spans = spansOf(text);
    const byName = (n) => spans.filter((s) => s.name === n);
    const root = spans.find((s) => s.parent_id === null);
    expect(root.name).toBe('implement-trd');
    expect(root.attrs).toEqual({ command: 'implement-trd', session_id: SID, outcome: 'complete' });
    expect([root.start_ts, root.end.end_ts, root.end.status]).toEqual([RUN.started_at, RUN.ended_at, 'ok']);

    const tasks = byName('task').map((s) => [s.attrs.task_id, s.start_ts, s.end && s.end.end_ts]).sort();
    expect(tasks).toEqual([
      ['TRD-001', T('10:01:00'), T('10:05:00')], // failed attempt
      ['TRD-001', T('10:06:00'), T('10:12:00')], // retry
      ['TRD-002', T('10:07:00'), T('10:11:00')],
    ]);
    const [gate] = byName('gate');
    expect([gate.attrs.gate, gate.attrs.phase, gate.start_ts, gate.end.end_ts]).toEqual(['phase-gate', '1', T('10:13:00'), T('10:18:00')]);

    const phase1 = byName('phase').find((s) => s.attrs.phase === '1');
    expect([phase1.start_ts, phase1.end.end_ts, phase1.parent_id]).toEqual([T('10:01:00'), T('10:20:00'), root.span_id]);
    for (const s of [...byName('task'), gate]) expect(s.parent_id).toBe(phase1.span_id);

    // unrelated subagent: root child, start and stop of its own rows
    const subs = byName('subagent');
    const s1 = subs.find((s) => s.attrs.agent_id === 's1');
    expect([s1.parent_id, s1.start_ts, s1.end.end_ts]).toEqual([root.span_id, T('10:14:00'), T('10:15:00')]);
    // the stop-less agent has a start and no end
    const a4 = subs.find((s) => s.attrs.agent_id === 'a4');
    expect([a4.start_ts, a4.end]).toEqual([T('10:30:00'), null]);

    // waits
    const waits = byName('human-wait.ask-user-question');
    expect(waits.map((w) => [w.attrs.tool_use_id, w.start_ts, w.end && w.end.end_ts]).sort()).toEqual([
      ['toolu_A', T('10:02:00'), T('10:03:30')],
      ['toolu_B', T('10:40:00'), null],
    ]);

    // other-session and out-of-window rows give no span
    const ids = spans.map((s) => s.attrs.agent_id);
    expect(ids).not.toContain('x1');
    expect(ids).not.toContain('old1');
    // phase-2 task with no stop row has no label, so no phase: nothing invents a phase 2
    expect(byName('phase').map((s) => s.attrs.phase)).toEqual(['1']);
  });

  describe('agent figures on span ends', () => {
    const CANON = ['state', 'last_message_ts', 'tool_calls', 'tool_calls_reason', 'turns', 'turns_reason', 'retries', 'retries_reason',
      'rate_limits', 'rate_limits_reason', 'effort', 'effort_reason', 'model', 'model_reason'];
    const UNREADABLE = 'the subagent transcript could not be read';
    const NOPATH = 'the dispatch ledger recorded no transcript path for this agent';
    const RETRIES = 'Claude Code records no retry count for a subagent';
    const NOCALL = 'the subagent made no completed API call';
    // every measured figure null with one reason, as for a transcript that cannot be used
    const nulls = (ts, why) => ({
      state: 'arrived', last_message_ts: ts,
      tool_calls: null, tool_calls_reason: why, turns: null, turns_reason: why,
      retries: null, retries_reason: RETRIES, rate_limits: null, rate_limits_reason: why,
      effort: null, effort_reason: why, model: null, model_reason: why,
    });
    const byAgent = (spans, id) => spans.find((s) => s.attrs.agent_id === id);

    test('every agent span end carries Sunstone attrs with literal hand-counted figures', () => {
      const spans = spansOf(written().text);
      // a1: its transcript is gone; a3: its stop row names none
      expect(byAgent(spans, 'a1').end.attrs).toEqual(nulls(T('10:05:00'), UNREADABLE));
      expect(byAgent(spans, 'a3').end.attrs).toEqual(nulls(T('10:11:00'), NOPATH));
      expect(byAgent(spans, 's1').end.attrs).toEqual(nulls(T('10:15:00'), NOPATH));
      // a2: the sample's 38 lines are all later than this stop row (10:12): nothing counted, and
      // last_message_ts falls back to the stop row's time
      expect(byAgent(spans, 'a2').end.attrs).toEqual({
        state: 'arrived', last_message_ts: T('10:12:00'),
        tool_calls: 0, turns: 0, retries: null, retries_reason: RETRIES, rate_limits: 0,
        effort: null, effort_reason: NOCALL, model: null, model_reason: NOCALL,
      });
      // b1 was resumed: its last stop row (11:46:00) bounds the sample, which has lines up to 11:47:39;
      // 14 of its 15 messages fall in, each with one tool call
      expect(byAgent(spans, 'b1').end.attrs).toEqual({
        state: 'arrived', last_message_ts: '2026-12-03T11:45:53.456Z',
        tool_calls: 14, turns: 14, retries: null, retries_reason: RETRIES, rate_limits: 0,
        effort: 'medium', model: 'claude-sonnet-5-5',
      });
      // b2: stop row 11:41:51.500 admits the 429 (50.100) and the 403 (51.200), not the second 429 (52.300)
      expect(byAgent(spans, 'b2').end.attrs).toEqual({
        state: 'arrived', last_message_ts: '2026-12-03T11:41:51.200Z',
        tool_calls: 6, turns: 6, retries: null, retries_reason: RETRIES, rate_limits: 1,
        effort: 'medium', model: 'claude-sonnet-5-5',
      });
      // b3: a workflow agent's transcript holding one 429 and no turn
      expect(byAgent(spans, 'b3').end.attrs).toEqual({
        state: 'arrived', last_message_ts: '2026-11-29T05:35:55.227Z',
        tool_calls: 0, turns: 0, retries: null, retries_reason: RETRIES, rate_limits: 1,
        effort: null, effort_reason: NOCALL, model: null, model_reason: NOCALL,
      });
    });

    test("keys are in Sunstone's order, last_message_ts never follows the span end, no reason key", () => {
      const spans = spansOf(written().text);
      const agentSpans = spans.filter((s) => s.kind === 'agent' && s.end);
      expect(agentSpans).toHaveLength(7); // a1 a2 a3 b1 b2 b3 s1
      for (const s of agentSpans) {
        const keys = Object.keys(s.end.attrs);
        expect(keys).toEqual(CANON.filter((k) => keys.includes(k)));
        expect(Date.parse(s.end.attrs.last_message_ts)).toBeLessThanOrEqual(Date.parse(s.end.end_ts));
        expect(s.end.attrs).not.toHaveProperty('reason');
        expect(s.end.status).toBe('ok');
        expect(s.end.attrs.retries).toBeNull();
      }
    });

    test('a span with no stop row has no end; gate, phase, root and wait ends keep attrs {}', () => {
      const spans = spansOf(written().text);
      expect(byAgent(spans, 'a4').end).toBeNull();
      for (const s of spans.filter((x) => x.kind !== 'agent' && x.end)) expect(s.end.attrs).toEqual({});
      expect(spans.find((s) => s.name === 'gate').end.attrs).toEqual({});
    });

    test("the figures pass Sunstone's own parseAgentStats unchanged, and an agent end matches the captured form", () => {
      const parseAgentStats = loadPinnedParseAgentStats();
      const { text } = written();
      const spans = spansOf(text);
      const raw = {};
      for (const s of spans.filter((x) => x.kind === 'agent' && x.end)) {
        const { state, last_message_ts, ...figures } = s.end.attrs; // eslint-disable-line no-unused-vars
        raw[s.attrs.agent_id + '@' + s.span_id] = figures;
      }
      const res = parseAgentStats(raw);
      expect(res.ok).toBe(true);
      for (const [k, v] of Object.entries(raw)) expect(Object.entries(res.stats.get(k))).toEqual(Object.entries(v));

      // the captured 7c8f722ac433 line: envelope (keys, order, types) identical; attrs compared by shape
      const captured = fs.readFileSync(CAPTURED_TRACE, 'utf8').trim().split('\n')
        .find((l) => JSON.parse(l).span_id === '7c8f722ac433' && JSON.parse(l).type === 'span_end');
      const ours = text.trim().split('\n').find((l) => { const o = JSON.parse(l); return o.type === 'span_end' && o.span_id === byAgent(spans, 'a1').span_id; });
      const strip = (l) => { const o = JSON.parse(l); return [JSON.stringify({ ...o, attrs: {} }) + '\n', o.attrs]; };
      const [capEnv, capAttrs] = strip(captured);
      const [ourEnv, ourAttrs] = strip(ours);
      expectSameForm(ourEnv, capEnv);
      for (const [k, v] of Object.entries(ourAttrs)) {
        expect(typeof v === 'string' || Number.isInteger(v) || v === null).toBe(true);
        if (k.endsWith('_reason')) expect(typeof v).toBe('string');
      }
      expect(Object.keys(capAttrs).slice(0, 2)).toEqual(Object.keys(ourAttrs).slice(0, 2));
      expect(typeof ourAttrs.last_message_ts).toBe(typeof capAttrs.last_message_ts);
    });

    test('a transcript is read once per agent, only for the last stop row of an agent in the run', () => {
      const p = mkProject();
      process.env.CLAUDE_CONFIG_DIR = p.cfg;
      const rec = collect(p.root, RUN);
      expect(Object.keys(rec.agentStats).sort()).toEqual(['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 's1']); // not g1, x1, old1
      expect(rec.agentStats.b1.measure).toMatchObject({ turns: 14 });
    });

    test('mirrors: .claude/lib copies are byte-identical, packages/full/lib/agent-stats.js is a symlink', () => {
      const root = path.resolve(__dirname, '../../..');
      for (const f of ['run-trace-writer.js', 'agent-stats.js']) {
        expect(fs.readFileSync(path.join(root, '.claude/lib', f), 'utf8')).toBe(fs.readFileSync(path.join(root, 'packages/core/lib', f), 'utf8'));
      }
      expect(fs.readlinkSync(path.join(root, 'packages/full/lib/agent-stats.js'))).toBe('../../core/lib/agent-stats.js');
      expect(fs.readlinkSync(path.join(root, 'packages/full/lib/run-trace-writer.js'))).toBe('../../core/lib/run-trace-writer.js');
    });
  });

  test('a phase with a stopped task but no in-run checkpoint is unfinished; lines are in time order', () => {
    const p = mkProject();
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    fs.appendFileSync(path.join(p.root, '.trd-state', 'feat', 'dispatch.jsonl'),
      ledger('start', '10:31:00', 'a5') + '\n' + ledger('stop', '10:35:00', 'a5', { label: 'task:TRD-003' }) + '\n');
    writeRunTrace(p.root, RUN);
    const spans = spansOf(fs.readFileSync(tracePath(p.root), 'utf8'));
    const ph2 = spans.find((s) => s.name === 'phase' && s.attrs.phase === '2');
    expect([ph2.start_ts, ph2.end]).toEqual([T('10:31:00'), null]);
    const recs = parse(fs.readFileSync(tracePath(p.root), 'utf8'));
    const ts = recs.map((r) => Date.parse(r.start_ts || r.end_ts));
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
    expect(recs.every((r) => r.mono_ms === Date.parse(r.start_ts || r.end_ts))).toBe(true);
  });

  test('a cancelled run leaves the root unfinished; a stuck run ends it in error', () => {
    const p = mkProject();
    const cancelled = buildTrace({ ...RUN, outcome: 'cancelled' }, collect(p.root, { ...RUN, transcript_path: undefined }));
    const roots = cancelled.map((l) => JSON.parse(l)).filter((r) => r.parent_id === null || r.type === 'span_end');
    expect(roots.filter((r) => r.type === 'span_start' && r.parent_id === null)).toHaveLength(1);
    const rootId = JSON.parse(cancelled[0]).span_id;
    expect(cancelled.map((l) => JSON.parse(l)).some((r) => r.type === 'span_end' && r.span_id === rootId)).toBe(false);
    const stuck = buildTrace({ ...RUN, outcome: 'stuck' }, {}).map((l) => JSON.parse(l));
    expect(stuck[1]).toMatchObject({ type: 'span_end', status: 'error', end_ts: RUN.ended_at });
  });

  test("reads a ledger the pointer has moved off, filtered to the run's session", () => {
    const p = mkProject();
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    const prev = path.join(p.root, '.trd-state', 'prev-feature');
    fs.mkdirSync(prev);
    fs.writeFileSync(path.join(prev, 'dispatch.jsonl'), [
      ledger('start', '10:16:00', 'early1'), ledger('stop', '10:17:00', 'early1'),
      JSON.stringify({ ts: T('10:16:00'), event: 'start', agent_id: 'x2', session_id: 'other-session' }),
    ].join('\n') + '\n');
    writeRunTrace(p.root, RUN);
    const ids = spansOf(fs.readFileSync(tracePath(p.root), 'utf8')).map((s) => s.attrs.agent_id);
    expect(ids).toContain('early1');
    expect(ids).not.toContain('x2');
  });

  test('no session file: every other span is still written', () => {
    const { res, text } = written({ withSession: false });
    expect(res.written).toBe(true);
    const spans = spansOf(text);
    expect(spans.some((s) => s.name === 'human-wait.ask-user-question')).toBe(false);
    expect(spans.filter((s) => s.name === 'task')).toHaveLength(3);
  });

  test.each([[undefined], [false], ['true']])('setting %p writes no file and no .ensemble/', (value) => {
    const p = mkProject({ enabled: value });
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    const res = writeRunTrace(p.root, RUN);
    expect(res.written).toBe(false);
    expect(fs.existsSync(path.join(p.root, '.ensemble'))).toBe(false);
  });

  test('invalid run id, existing trace and unreadable inputs never throw or overwrite', () => {
    const p = mkProject();
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    expect(writeRunTrace(p.root, { ...RUN, run_id: '../evil' }).written).toBe(false);
    expect(fs.existsSync(path.join(p.root, '.ensemble'))).toBe(false);
    expect(writeRunTrace(p.root, null).written).toBe(false);
    expect(writeRunTrace(p.root, RUN).written).toBe(true);
    const first = fs.readFileSync(tracePath(p.root), 'utf8');
    expect(writeRunTrace(p.root, RUN).written).toBe(false);
    expect(fs.readFileSync(tracePath(p.root), 'utf8')).toBe(first);
    expect(() => writeRunTrace('/nonexistent-root-xyz', RUN)).not.toThrow();
  });

  test('CLI takes the run as one JSON argument', () => {
    const p = mkProject();
    const r = spawnSync(process.execPath, [path.join(__dirname, 'run-trace-writer.js'), JSON.stringify({ ...RUN, root: p.root })],
      { env: { ...process.env, CLAUDE_CONFIG_DIR: p.cfg }, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(fs.existsSync(tracePath(p.root))).toBe(true);
    expect(spawnSync(process.execPath, [path.join(__dirname, 'run-trace-writer.js'), 'not json']).status).toBe(0);
  });

  test("Sunstone's summarize over the written file equals run-trace-summary.js --json byte for byte", () => {
    // Throws, refusing the comparison, when the vendored reference differs from its SHA-256 pin.
    const REF = loadPinnedRunTrace();
    const { root, text } = written();
    const file = tracePath(root);
    const trace = REF.readTrace(file);
    const summary = REF.summarize(trace, { path: file });
    summary.warnings = trace.warnings;
    const expected = JSON.stringify(summary) + '\n';
    expect(text).not.toBeNull();
    if (fs.existsSync(SUMMARY)) {
      const r = spawnSync(process.execPath, [SUMMARY, '--run-id', RUN.run_id, '--project-root', root, '--json'], { encoding: 'utf8' });
      expect(r.stdout).toBe(expected);
    }
  });
});

describe('review runs beside the command trace (TRD review-runs-in-sunstone-form)', () => {
  const HEAD = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  let saved;
  beforeEach(() => { saved = process.env.CLAUDE_CONFIG_DIR; });
  afterEach(() => { if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = saved; });

  // mkProject's run plus one end-of-run /code-review agent and its pending row
  function reviewProject(opts) {
    const p = mkProject(opts);
    process.env.CLAUDE_CONFIG_DIR = p.cfg;
    const dispatch = path.join(p.root, '.trd-state', 'feat', 'dispatch.jsonl');
    fs.appendFileSync(dispatch, [
      ledger('start', '10:56:00', 'cr1', { agent_type: 'general-purpose' }),
      ledger('stop', '10:58:00', 'cr1', { agent_type: 'general-purpose', label: '/code-review high --fix deadbeef…' }),
    ].join('\n') + '\n');
    fs.writeFileSync(path.join(p.root, '.trd-state', 'feat', 'discovered.jsonl'),
      JSON.stringify({ ts: T('10:55:59'), foundBy: 'code-review', summary: `[review-pending] /code-review on ${HEAD}` }) + '\n');
    return p;
  }
  const reviewDir = (root) => path.join(root, '.ensemble', 'pr-review', 'run');
  const runCli = (p) => spawnSync(process.execPath, [path.join(__dirname, 'run-trace-writer.js'), JSON.stringify({ ...RUN, root: p.root })],
    { env: { ...process.env, CLAUDE_CONFIG_DIR: p.cfg }, encoding: 'utf8' });

  test('the CLI over a closed run leaves both the command trace and the review run', () => {
    const p = reviewProject();
    expect(runCli(p).status).toBe(0);
    expect(fs.existsSync(tracePath(p.root))).toBe(true);
    const ids = fs.readdirSync(reviewDir(p.root));
    expect(ids).toEqual([`feat-${HEAD.slice(0, 12)}-${Math.floor(Date.parse(T('10:56:00')) / 1000)}`]);
    const final = JSON.parse(fs.readFileSync(path.join(reviewDir(p.root), ids[0], 'final.json'), 'utf8'));
    expect(final.headSha).toBe(HEAD);
    expect(fs.existsSync(path.join(p.root, '.ensemble', 'state', 'toolchain', `trace-${ids[0]}.jsonl`))).toBe(true);
  });

  test('with the setting off the CLI leaves neither', () => {
    const p = reviewProject({ enabled: false });
    expect(runCli(p).status).toBe(0);
    expect(fs.existsSync(path.join(p.root, '.ensemble'))).toBe(false);
  });

  test('records are collected once and shared by both writers', () => {
    const p = reviewProject();
    const seen = [];
    const res = writeRunRecords(p.root, RUN, { writeReviewRuns: (root, run, records) => seen.push(records) });
    expect(res).toBeUndefined();
    expect(fs.existsSync(tracePath(p.root))).toBe(true);
    expect(seen).toHaveLength(1);
    expect(Array.isArray(seen[0].ledger)).toBe(true);
    expect(seen[0].ledger.length).toBeGreaterThan(0);
  });

  test('a writeReviewRuns that throws still leaves the command trace', () => {
    const p = reviewProject();
    expect(() => writeRunRecords(p.root, RUN, { writeReviewRuns: () => { throw new Error('boom'); } })).not.toThrow();
    expect(fs.existsSync(tracePath(p.root))).toBe(true);
  });

  test('a writeRunTrace that cannot write leaves the review runs to be written', () => {
    const p = reviewProject();
    fs.mkdirSync(path.join(p.root, '.ensemble', 'state', 'toolchain'), { recursive: true });
    fs.writeFileSync(tracePath(p.root), 'already here\n');
    writeRunRecords(p.root, RUN);
    expect(fs.readFileSync(tracePath(p.root), 'utf8')).toBe('already here\n');
    expect(fs.readdirSync(reviewDir(p.root))).toHaveLength(1);
  });

  test('writeRunTrace still collects for itself when no records are passed, and uses the ones it is given', () => {
    const p = reviewProject();
    expect(writeRunTrace(p.root, RUN).written).toBe(true);
    const q = reviewProject();
    const records = collect(q.root, RUN);
    expect(writeRunTrace(q.root, RUN, records).written).toBe(true);
    expect(fs.readFileSync(tracePath(q.root), 'utf8').split('\n').length).toBeGreaterThan(2);
    expect(parse(fs.readFileSync(tracePath(q.root), 'utf8')).filter((r) => r.type === 'span_start').map((r) => r.name))
      .toEqual(parse(fs.readFileSync(tracePath(p.root), 'utf8')).filter((r) => r.type === 'span_start').map((r) => r.name));
  });
});

describe('vendored copy', () => {
  test('.claude/lib/run-trace-writer.js is byte-identical to its source', () => {
    const repo = path.resolve(__dirname, '..', '..', '..');
    expect(fs.readFileSync(path.join(repo, '.claude/lib/run-trace-writer.js')).equals(fs.readFileSync(path.join(__dirname, 'run-trace-writer.js')))).toBe(true);
  });
});
