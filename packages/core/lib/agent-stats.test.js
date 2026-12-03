'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  measureTranscript, readTranscript, sunstoneFigures, WHY_UNREADABLE, WHY_NO_PATH,
} = require('./agent-stats');
const { loadPinnedParseAgentStats } = require('../../../test/helpers/sunstone-agent-stats-reference');

const SAMPLES = path.resolve(__dirname, '../../../test/fixtures/subagent-transcripts/sess-sample-1/subagents');
const S1 = path.join(SAMPLES, 'agent-a1111111111111111.jsonl'); // normal agent, 15 turns, 14 tool calls
const WF = path.join(SAMPLES, 'workflows/wf-sample/agent-a2222222222222222.jsonl'); // one 429 and nothing else
const S3 = path.join(SAMPLES, 'agent-a3333333333333333.jsonl'); // 6 turns, then 429, 403, 429
const S4 = path.join(SAMPLES, 'agent-a4444444444444444.jsonl'); // 2 turns, no effort recorded
const S5 = path.join(SAMPLES, 'agent-a5555555555555555.jsonl'); // 2 turns, model claude-opus-5-5[1m]

const parseAgentStats = loadPinnedParseAgentStats();
const text = (f) => fs.readFileSync(f, 'utf8');
const figs = (file, opts) => {
  const r = readTranscript(file);
  return sunstoneFigures(r.ok ? measureTranscript(r.text, opts) : null, r.ok ? undefined : r.reason);
};
/** Sunstone's parser accepts the figures and returns them key for key, in the same order. */
function expectSunstoneAccepts(figures) {
  const res = parseAgentStats({ x: figures });
  expect(res.ok).toBe(true);
  expect(Object.entries(res.stats.get('x'))).toEqual(Object.entries(figures));
}

describe('measureTranscript, hand counts of the samples', () => {
  test('a normal agent: turns are distinct message ids, tool calls distinct tool_use ids', () => {
    // 23 assistant lines, 15 distinct message ids, 14 distinct tool_use ids (hand count with jq)
    expect(measureTranscript(text(S1))).toEqual({
      tool_calls: 14, turns: 15, rate_limits: 0, effort: 'medium', model: 'claude-sonnet-5-5',
      last_message_ts: '2026-12-03T11:47:39.271Z',
    });
  });

  test('429 and 403 error lines are not turns; only the 429s are rate limits', () => {
    const m = measureTranscript(text(S3));
    expect([m.turns, m.tool_calls, m.rate_limits]).toEqual([6, 6, 2]);
    expect([m.effort, m.model]).toEqual(['medium', 'claude-sonnet-5-5']); // of the last REAL turn, not <synthetic>
    expect(m.last_message_ts).toBe('2026-12-03T11:41:52.300Z'); // the last error line is still an assistant line
  });

  test('an agent that only met an error made no turn and has no effort or model', () => {
    expect(measureTranscript(text(WF))).toEqual({
      tool_calls: 0, turns: 0, rate_limits: 1, effort: null, model: null, last_message_ts: '2026-11-29T05:35:55.227Z',
    });
  });

  test('lines after the bound change no figure and are not last_message_ts', () => {
    const bound = '2026-12-03T11:45:35.000Z'; // between the 10th message and the 11th
    const m = measureTranscript(text(S1), { until: bound });
    expect(m).toEqual({
      tool_calls: 10, turns: 10, rate_limits: 0, effort: 'medium', model: 'claude-sonnet-5-5',
      last_message_ts: '2026-12-03T11:45:33.589Z',
    });
    // the bound is inclusive and accepts epoch milliseconds
    expect(measureTranscript(text(S1), { until: Date.parse('2026-12-03T11:45:33.589Z') })).toEqual(m);
    expect(measureTranscript(text(S1), { until: Date.parse('2026-12-03T11:45:33.588Z') }).turns).toBe(9);
  });

  test('a message split over several lines counts once, and a tool_use id repeated counts once', () => {
    const line = (o) => JSON.stringify(o);
    const a = (id, uuid, ts, tool) => line({
      type: 'assistant', uuid, timestamp: ts, effort: 'low',
      message: { model: 'claude-haiku-5-5', id, content: [{ type: 'tool_use', id: tool, name: 'T', input: {} }] },
    });
    const t = [
      a('m1', 'u1', '2026-12-03T10:00:00.000Z', 'tool-1'),
      a('m1', 'u2', '2026-12-03T10:00:01.000Z', 'tool-1'),
      a('m2', 'u3', '2026-12-03T10:00:02.000Z', 'tool-2'),
    ].join('\n');
    expect(measureTranscript(t)).toMatchObject({ turns: 2, tool_calls: 2, effort: 'low', model: 'claude-haiku-5-5' });
  });

  test('garbage lines and non-string input never throw', () => {
    expect(() => measureTranscript('not json\n{"type":"assistant"\n\n')).not.toThrow();
    expect(measureTranscript('not json\n')).toMatchObject({ turns: 0, tool_calls: 0, rate_limits: 0 });
    expect(measureTranscript(undefined)).toBeNull();
    expect(measureTranscript(42)).toBeNull();
  });
});

describe('sunstoneFigures against the vendored parseAgentStats', () => {
  test('a normal agent', () => {
    const f = figs(S1);
    expect(Object.entries(f)).toEqual([
      ['tool_calls', 14], ['turns', 15], ['retries', null],
      ['retries_reason', 'Claude Code records no retry count for a subagent'],
      ['rate_limits', 0], ['effort', 'medium'], ['model', 'claude-sonnet-5-5'],
    ]);
    expectSunstoneAccepts(f);
  });

  test('two 429s and a 403', () => {
    const f = figs(S3);
    expect([f.tool_calls, f.turns, f.rate_limits]).toEqual([6, 6, 2]);
    expectSunstoneAccepts(f);
  });

  test('an error-only agent: counts are 0, effort and model are null with the no-call reason', () => {
    const f = figs(WF);
    expect(Object.entries(f)).toEqual([
      ['tool_calls', 0], ['turns', 0], ['retries', null],
      ['retries_reason', 'Claude Code records no retry count for a subagent'],
      ['rate_limits', 1],
      ['effort', null], ['effort_reason', 'the subagent made no completed API call'],
      ['model', null], ['model_reason', 'the subagent made no completed API call'],
    ]);
    expectSunstoneAccepts(f);
  });

  test('a turn with no effort recorded', () => {
    const f = figs(S4);
    expect([f.turns, f.effort, f.effort_reason, f.model]).toEqual([2, null, 'the subagent transcript records no effort for its turns', 'claude-sonnet-5-5']);
    expect(f).not.toHaveProperty('model_reason');
    expectSunstoneAccepts(f);
  });

  test('a model name Sunstone refuses is null with its reason', () => {
    const f = figs(S5);
    expect([f.effort, f.model, f.model_reason]).toEqual(['medium', null, 'the model recorded in the transcript is not a short name Sunstone accepts']);
    expectSunstoneAccepts(f);
  });

  test('an effort name Sunstone refuses is null with its reason', () => {
    const lines = text(S4).trim().split('\n').map((l) => JSON.parse(l));
    const t = lines.map((o) => (o.type === 'assistant' ? { ...o, effort: 'very high' } : o)).map((o) => JSON.stringify(o)).join('\n');
    const f = sunstoneFigures(measureTranscript(t));
    expect([f.effort, f.effort_reason]).toEqual([null, 'the effort recorded in the transcript is not a short name Sunstone accepts']);
    expectSunstoneAccepts(f);
  });

  test('no measure: every measured figure is null with the given reason, still accepted', () => {
    const f = sunstoneFigures(null, WHY_NO_PATH);
    expect(Object.keys(f)).toEqual([
      'tool_calls', 'tool_calls_reason', 'turns', 'turns_reason', 'retries', 'retries_reason',
      'rate_limits', 'rate_limits_reason', 'effort', 'effort_reason', 'model', 'model_reason',
    ]);
    expect(f.tool_calls_reason).toBe('the dispatch ledger recorded no transcript path for this agent');
    expectSunstoneAccepts(f);
  });

  test('a test that swaps two keys or adds tokens would fail Sunstone parsing', () => {
    const f = figs(S1);
    const { turns, tool_calls, ...rest } = f;
    const swapped = { turns, tool_calls, ...rest };
    const res = parseAgentStats({ x: swapped });
    expect(Object.entries(res.stats.get('x'))).not.toEqual(Object.entries(swapped));
    expect(parseAgentStats({ x: { ...f, tokens: 5 } }).ok).toBe(false);
  });
});

describe('readTranscript', () => {
  let dir;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'as-')); });
  const mk = (rel, content = '{}\n') => {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
    return f;
  };

  test('reads a sample', () => {
    const r = readTranscript(S1);
    expect(r.ok).toBe(true);
    expect(r.text).toBe(text(S1));
  });

  test.each([
    ['a missing file', () => path.join(dir, 'sess/subagents/agent-missing.jsonl')],
    ['a path with a .. segment', () => `${path.join(dir, 'sess/subagents')}/../subagents/agent-a1.jsonl`],
    ['a name that is not agent-<id>.jsonl', () => mk('sess2/subagents/notes.jsonl')],
    ['a file outside a subagents directory', () => mk('sess3/agent-a1.jsonl')],
    ['a relative path', () => 'subagents/agent-a1.jsonl'],
    ['a directory', () => { const d = path.join(dir, 'sess4/subagents/agent-dir.jsonl'); fs.mkdirSync(d, { recursive: true }); return d; }],
    ['a non-string', () => 42],
    ['an empty string', () => ''],
  ])('%s gives the unreadable reason and null figures', (_n, get) => {
    const r = readTranscript(get());
    expect(r).toEqual({ ok: false, reason: WHY_UNREADABLE });
    const f = sunstoneFigures(null, r.reason);
    expect(f.tool_calls).toBeNull();
    expect(f.turns_reason).toBe('the subagent transcript could not be read');
    expectSunstoneAccepts(f);
  });

  test('a symlink is refused', () => {
    const real = mk('sess5/real.jsonl');
    const link = path.join(dir, 'sess5/subagents/agent-link.jsonl');
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(real, link);
    expect(readTranscript(link).ok).toBe(false);
  });

  test('a file over 64 MiB is refused without being read', () => {
    const f = mk('sess6/subagents/agent-big.jsonl', '');
    fs.truncateSync(f, 64 * 1024 * 1024 + 1);
    expect(readTranscript(f)).toEqual({ ok: false, reason: WHY_UNREADABLE });
    fs.truncateSync(f, 64 * 1024 * 1024);
    expect(readTranscript(f).ok).toBe(true);
  });
});

describe('measureTranscript on a forked agent', () => {
  // Shape of a real fork transcript (Claude Code 2.1.335): a fork-context-ref line, then the
  // parent's message that launched the fork, then the fork's own work. Text is placeholder.
  const L = (o) => JSON.stringify(o);
  const fork = [
    L({ type: 'fork-context-ref', agentId: 'af0', parentSessionId: 's', parentLastUuid: 'u0', contextLength: 10 }),
    L({ parentUuid: null, isSidechain: true, agentId: 'af0', type: 'assistant', timestamp: '2026-11-08T16:43:53.191Z', effort: 'max', uuid: 'p1',
      message: { model: 'claude-opus-5-5', id: 'msg_parent', content: [{ type: 'tool_use', id: 'toolu_parent', name: 'Agent', input: {} }] } }),
    L({ parentUuid: 'p1', isSidechain: true, agentId: 'af0', type: 'user', timestamp: '2026-11-08T16:43:53.212Z', uuid: 'u1',
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_parent', content: 'placeholder' }] } }),
    L({ parentUuid: 'u1', isSidechain: true, agentId: 'af0', type: 'assistant', timestamp: '2026-11-08T16:44:00.000Z', effort: 'high', uuid: 'a1',
      message: { model: 'claude-sonnet-5-5', id: 'msg_own1', content: [{ type: 'tool_use', id: 'toolu_own1', name: 'Bash', input: {} }] } }),
    L({ parentUuid: 'a1', isSidechain: true, agentId: 'af0', type: 'assistant', timestamp: '2026-11-08T16:44:05.000Z', effort: 'high', uuid: 'a2',
      message: { model: 'claude-sonnet-5-5', id: 'msg_own2', content: [{ type: 'text', text: 'placeholder mentioning "fork-context-ref"' }] } }),
  ].join('\n');

  test('the inherited parent message is not counted as the fork\'s work', () => {
    expect(measureTranscript(fork, {})).toEqual({
      tool_calls: 1, turns: 2, rate_limits: 0, effort: 'high', model: 'claude-sonnet-5-5',
      last_message_ts: '2026-11-08T16:44:05.000Z',
    });
  });

  test('a fork that never got past the inherited message has no completed call of its own', () => {
    const m = measureTranscript(fork.split('\n').slice(0, 2).join('\n'), {});
    expect(m).toMatchObject({ tool_calls: 0, turns: 0, effort: null, model: null, last_message_ts: null });
  });
});
