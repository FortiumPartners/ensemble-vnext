'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { buildTrace, collect, writeRunTrace } = require('./run-trace-writer');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');
const { loadPinnedRunTrace } = require('../../../test/helpers/sunstone-run-trace-reference');

const SAMPLE = path.resolve(__dirname, '../../../test/fixtures/sunstone/conformance-samples/trace-run-sample-1.jsonl');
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
    ledger('start', '10:01:00', 'a1'), ledger('stop', '10:05:00', 'a1', { label: 'task:TRD-001' }), // failed attempt
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(st, 'feat', 'dispatch.jsonl'), [
    ledger('start', '10:06:00', 'a2'), ledger('stop', '10:12:00', 'a2', { label: 'task:TRD-001' }), // retry
    ledger('start', '10:07:00', 'a3'), ledger('stop', '10:11:00', 'a3', { label: 'task:TRD-002' }),
    ledger('start', '10:13:00', 'g1'), ledger('stop', '10:18:00', 'g1', { label: 'gate:phase-gate' }),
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
      expect(Object.values(r.attrs).every((v) => typeof v === 'string')).toBe(true);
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

describe('vendored copy', () => {
  test('.claude/lib/run-trace-writer.js is byte-identical to its source', () => {
    const repo = path.resolve(__dirname, '..', '..', '..');
    expect(fs.readFileSync(path.join(repo, '.claude/lib/run-trace-writer.js')).equals(fs.readFileSync(path.join(__dirname, 'run-trace-writer.js')))).toBe(true);
  });
});
