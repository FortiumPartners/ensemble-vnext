'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { aggregate, groupKey, blank, add, usdOf, priceRow, loadPrices, startsOf, summarizeStarts, scanStarts } = require('./token-usage');

const usage = (o = {}) => ({
  output_tokens: o.out || 0,
  input_tokens: o.in || 0,
  cache_creation_input_tokens: o.cw || 0,
  cache_read_input_tokens: o.cr || 0,
});
const T = (s) => Date.parse(s);

describe('the four token classes stay separate', () => {
  test('no `total` field is produced — a caller must own that decision', () => {
    // Summing them is the obvious mistake and it is badly wrong: cache_read dwarfs
    // output by ~500x in real data, so a combined figure tracks session LENGTH, not
    // cost. Measured on this machine over 7 days: 12.7M output vs 6.0B cache-read
    // (taken before the per-message-id dedup, so both are ~2x high; the ratio holds).
    expect(Object.keys(blank()).sort()).toEqual(
      ['cacheCreate', 'cacheRead', 'input', 'msgs', 'output'].sort()
    );
    expect(blank()).not.toHaveProperty('total');
    expect(blank()).not.toHaveProperty('tokens');
  });

  test('each class accumulates into its own bucket', () => {
    const a = blank();
    add(a, usage({ out: 1, in: 2, cw: 3, cr: 4 }));
    add(a, usage({ out: 10, in: 20, cw: 30, cr: 40 }));
    expect(a).toEqual({ output: 11, input: 22, cacheCreate: 33, cacheRead: 44, msgs: 2 });
  });

  test('a missing class counts as zero, not NaN', () => {
    const a = blank();
    add(a, {});
    expect(a).toEqual({ output: 0, input: 0, cacheCreate: 0, cacheRead: 0, msgs: 1 });
  });
});

describe('groupKey', () => {
  test('project strips the ~/.claude/projects slug prefix and restores slashes', () => {
    expect(groupKey('project', { dir: '-Users-james-dev-fortium-ensemble-vnext' }))
      .toBe('dev/fortium/ensemble/vnext');
  });
  test('model falls back to `unknown` rather than dropping the row', () => {
    expect(groupKey('model', { model: '' })).toBe('unknown');
    expect(groupKey('model', { model: 'claude-opus-5' })).toBe('claude-opus-5');
  });
  test('day is the UTC date', () => {
    expect(groupKey('day', { ts: T('2026-08-20T23:59:00Z') })).toBe('2026-08-20');
  });
});

describe('aggregate', () => {
  const rows = [
    { usage: usage({ out: 100, cr: 5000 }), dir: '-Users-james-dev-a', model: 'opus', ts: T('2026-08-20T10:00:00Z') },
    { usage: usage({ out: 50,  cr: 1000 }), dir: '-Users-james-dev-b', model: 'haiku', ts: T('2026-08-20T11:00:00Z') },
    { usage: usage({ out: 999, cr: 9999 }), dir: '-Users-james-dev-a', model: 'opus', ts: T('2026-08-01T10:00:00Z') },
  ];

  test('groups by project and totals across them', () => {
    const { groups, total } = aggregate(rows, 'project', T('2026-08-19T00:00:00Z'));
    expect(groups['dev/a'].output).toBe(100);
    expect(groups['dev/b'].output).toBe(50);
    expect(total.output).toBe(150);
  });

  test('the since cutoff EXCLUDES older rows — the window is the whole point', () => {
    const { total } = aggregate(rows, 'project', T('2026-08-19T00:00:00Z'));
    expect(total.msgs).toBe(2);          // the 2026-08-01 row is out of window
    expect(total.output).toBe(150);      // and its 999 is not counted
  });

  test('a row with no usage block is skipped, not counted as an empty message', () => {
    const { total } = aggregate([{ dir: 'x', ts: Date.now() }], 'project', 0);
    expect(total.msgs).toBe(0);
  });

  test('cache-read does not leak into output', () => {
    // The specific confusion this report exists to prevent.
    const { total } = aggregate(rows, 'project', 0);
    expect(total.output).toBe(1149);
    expect(total.cacheRead).toBe(15999);
  });
});

describe('aggregate deduplicates by message.id', () => {
  const row = (id, o = {}) => ({ usage: usage({ out: 5, cr: 100 }), id, dir: 'd', model: 'm', ts: T('2026-01-02T00:00:00Z'), ...o });

  test('lines sharing one id count once; another id counts separately', () => {
    const { total } = aggregate([row('a'), row('a'), row('a'), row('b')], 'model');
    expect(total.msgs).toBe(2);
    expect(total.output).toBe(10);
    expect(total.cacheRead).toBe(200);
  });

  test('rows sharing one id with different usage count the LAST row in every class, once', () => {
    // Identical usage blocks cannot tell last-wins from first-wins; these differ in all four classes.
    const first = usage({ out: 1, in: 2, cw: 3, cr: 4 });
    const mid = usage({ out: 10, in: 20, cw: 30, cr: 40 });
    const last = usage({ out: 100, in: 200, cw: 300, cr: 400 });
    const { total, groups } = aggregate(
      [row('a', { usage: first }), row('a', { usage: mid }), row('a', { usage: last })], 'model');
    expect(total).toEqual({ output: 100, input: 200, cacheCreate: 300, cacheRead: 400, msgs: 1 });
    expect(groups.m).toEqual(total);
  });

  test('a row with no id is still counted', () => {
    const { total } = aggregate([row(undefined), row(undefined), row('a')], 'model');
    expect(total.msgs).toBe(3);
  });

  test('the same id in rows from different dirs counts once', () => {
    // Different usage and dir per row: the LAST row's dir group must hold the last row's usage.
    const { total, groups } = aggregate(
      [row('a', { dir: 'x', usage: usage({ out: 1 }) }), row('a', { dir: 'y', usage: usage({ out: 9 }) })], 'project');
    expect(total.msgs).toBe(1);
    expect(Object.keys(groups)).toEqual(['y']);
    expect(groups.y.output).toBe(9);
    expect(total.output).toBe(9);
  });

  test('out-of-window lines never replace an in-window one', () => {
    const since = T('2026-01-01T00:00:00Z');
    const { total } = aggregate([row('a', { usage: usage({ out: 7 }) }), row('a', { usage: usage({ out: 99 }), ts: T('2025-12-01T00:00:00Z') })], 'model', since);
    expect(total.output).toBe(7);
  });
});

// ---------------------------------------------------------------------------------------------
// subagent transcripts, --by agent and the USD estimate
// ---------------------------------------------------------------------------------------------

const CLI = path.join(__dirname, 'token-usage.js');
const PRICES = loadPrices();

describe('the price table', () => {
  test('every row carries its source URL and the date it was read; the file says it is an estimate', () => {
    expect(Object.keys(PRICES.models).length).toBeGreaterThan(10);
    for (const [model, row] of Object.entries(PRICES.models)) {
      expect([model, row.source]).toEqual([model, 'https://platform.claude.com/docs/en/about-claude/pricing']);
      expect([model, row.as_of]).toEqual([model, '2026-12-03']);
    }
    expect(PRICES.note).toMatch(/ESTIMATE/);
  });
});

describe('usdOf', () => {
  const u = (o) => ({ input_tokens: o.in || 0, output_tokens: o.out || 0, cache_creation_input_tokens: o.cw || 0, cache_read_input_tokens: o.cr || 0, ...(o.split ? { cache_creation: o.split } : {}) });

  test('sonnet 5.5: 1M input is 2, 1M output is 10, 1M cache read is 0.10, 1M cache write (all 5-minute) is 2.50', () => {
    expect(usdOf(PRICES, 'claude-sonnet-5-5', u({ in: 1e6 }))).toBe(2);
    expect(usdOf(PRICES, 'claude-sonnet-5-5', u({ out: 1e6 }))).toBe(10);
    expect(usdOf(PRICES, 'claude-sonnet-5-5', u({ cr: 1e6 }))).toBeCloseTo(0.1, 10);
    expect(usdOf(PRICES, 'claude-sonnet-5-5', u({ cw: 1e6 }))).toBeCloseTo(2.5, 10);
  });

  test('a cache write with a 5m/1h split is priced by the split', () => {
    // 100k 5-minute at 5/M = 0.50, 100k 1-hour at 8/M = 0.80 (opus 5.5)
    expect(usdOf(PRICES, 'claude-opus-5-5', u({ cw: 2e5, split: { ephemeral_5m_input_tokens: 1e5, ephemeral_1h_input_tokens: 1e5 } }))).toBeCloseTo(1.3, 10);
  });

  test("haiku 5.5's long-context row applies above 100,000 prompt tokens, not at 100,000", () => {
    // at 100,000: 100000*0.10/1e6 = 0.01; at 100,001 (long context): 100001*0.50/1e6 = 0.0500005
    expect(usdOf(PRICES, 'claude-haiku-5-5', u({ in: 1e5 }))).toBeCloseTo(0.01, 10);
    expect(usdOf(PRICES, 'claude-haiku-5-5', u({ in: 100001 }))).toBeCloseTo(0.0500005, 10);
    // the threshold counts input + cache-create + cache-read together
    expect(usdOf(PRICES, 'claude-haiku-5-5', u({ in: 40000, cw: 30000, cr: 30001 }))).toBeCloseTo(40000 * 0.5 / 1e6 + 30000 * 0.625 / 1e6 + 30001 * 0.05 / 1e6, 10);
  });

  test('a model id followed by -YYYYMMDD finds its row; an unknown, synthetic or missing model is null, not 0', () => {
    expect(priceRow(PRICES, 'claude-haiku-4-5-20251001')).toBe(PRICES.models['claude-haiku-4-5']);
    expect(usdOf(PRICES, 'claude-haiku-4-5-20251001', u({ in: 1e6 }))).toBe(1);
    // a bracketed context-window suffix (as written in real subagent transcripts) finds the same row
    expect(priceRow(PRICES, 'claude-opus-5-5[1m]')).toBe(PRICES.models['claude-opus-5-5']);
    expect(priceRow(PRICES, 'claude-haiku-4-5-20251001[1m]')).toBe(PRICES.models['claude-haiku-4-5']);
    expect(usdOf(PRICES, 'claude-made-up-9', u({ in: 1e6 }))).toBeNull();
    expect(usdOf(PRICES, '<synthetic>', u({ in: 1e6 }))).toBeNull();
    expect(usdOf(PRICES, undefined, u({ in: 1e6 }))).toBeNull();
    expect(usdOf(PRICES, 'toString', u({ in: 1e6 }))).toBeNull();
    expect(usdOf(null, 'claude-sonnet-5-5', u({ in: 1e6 }))).toBeNull();
  });
});

describe('aggregate with prices', () => {
  const row = (id, model, o) => ({ id, model, dir: 'd', ts: T('2026-01-02T00:00:00Z'), usage: usage(o), agentType: 'x' });
  test('USD and unpriced live beside the token classes, which keep their shape; an unpriced row adds 0 USD', () => {
    const { total, extra, totalExtra } = aggregate(
      [row('a', 'claude-sonnet-5-5', { in: 1e6 }), row('b', 'claude-made-up-9', { in: 5e6 })], 'model', undefined, PRICES);
    expect(total).toEqual({ output: 0, input: 6e6, cacheCreate: 0, cacheRead: 0, msgs: 2 });
    expect(totalExtra).toEqual({ usd: 2, unpriced: 1, durationMs: 0 });
    expect(extra['claude-made-up-9']).toEqual({ usd: 0, unpriced: 1, durationMs: 0 });
  });
  test('by agent groups on agentType, `unknown` when empty', () => {
    expect(groupKey('agent', { agentType: 'verify-app' })).toBe('verify-app');
    expect(groupKey('agent', {})).toBe('unknown');
  });
});

describe('the CLI over a temp projects tree', () => {
  let root;
  const line = (ts, extra) => JSON.stringify({ type: 'assistant', timestamp: ts, ...extra });
  const msg = (id, model, ts, o) => line(ts, { message: { id, model, usage: { input_tokens: o.in || 0, output_tokens: o.out || 0, cache_creation_input_tokens: o.cw || 0, cache_read_input_tokens: o.cr || 0, ...(o.split ? { cache_creation: o.split } : {}) } } });
  const user = (ts) => JSON.stringify({ type: 'user', timestamp: ts, message: { role: 'user', content: 'x' } });
  const put = (rel, lines) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, lines.join('\n') + '\n'); };
  const run = (...args) => {
    const r = spawnSync(process.execPath, [CLI, '--root', root, '--days', '36500', ...args], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    return r.stdout;
  };

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tu-'));
    const P = '-Users-x-proj';
    // main session, 09:00:00 to 09:30:00 (1,800,000 ms): sonnet 5.5, in 1M, out 100k, cache write 400k (5-minute), cache read 2M = 4.20
    put(`${P}/sess1.jsonl`, [user('2026-12-03T09:00:00.000Z'), msg('msg_main', 'claude-sonnet-5-5', '2026-12-03T09:30:00.000Z', { in: 1e6, out: 1e5, cw: 4e5, cr: 2e6 })]);
    // backend-implementer, 10:00:00 to 10:05:30 (330,000 ms): one opus 5.5 message written as two lines
    // (the second, complete one wins): in 500k = 2.00, out 50k = 1.00, cache write 100k 5m = 0.50 + 100k 1h = 0.80 -> 4.30
    put(`${P}/sess1/subagents/agent-a1.jsonl`, [
      user('2026-12-03T10:00:00.000Z'),
      msg('msg_a1', 'claude-opus-5-5', '2026-12-03T10:05:00.000Z', { in: 1, out: 1 }),
      msg('msg_a1', 'claude-opus-5-5', '2026-12-03T10:05:30.000Z', { in: 5e5, out: 5e4, cw: 2e5, split: { ephemeral_5m_input_tokens: 1e5, ephemeral_1h_input_tokens: 1e5 } }),
    ]);
    fs.writeFileSync(path.join(root, P, 'sess1/subagents/agent-a1.meta.json'), JSON.stringify({ agentType: 'backend-implementer' }));
    // workflow agent with no meta file, 10:10:00 to 10:10:10 (10,000 ms): haiku 5.5 long context
    // in 120k at 0.50 = 0.06, out 1M at 2.50 = 2.50 -> 2.56; and one message from a model with no price row
    put(`${P}/sess1/subagents/workflows/wf1/agent-a2.jsonl`, [
      user('2026-12-03T10:10:00.000Z'),
      msg('msg_a2', 'claude-haiku-5-5', '2026-12-03T10:10:05.000Z', { in: 120000, out: 1e6 }),
      msg('msg_a2u', 'claude-made-up-9', '2026-12-03T10:10:10.000Z', { out: 1000 }),
    ]);
  });

  test('totals count the main session, a subagent and a workflow subagent, each message once', () => {
    const out = JSON.parse(run('--by', 'project', '--json'));
    // output 100,000 + 50,000 + 1,000,000 + 1,000; input 1M + 500k + 120k; cache write 400k + 200k; cache read 2M; 4 messages
    expect(out.total).toMatchObject({ output: 1151000, input: 1620000, cacheCreate: 600000, cacheRead: 2000000, msgs: 4 });
    // the subagent rows group under their project
    expect(Object.keys(out.groups)).toEqual(['proj']);
    expect(out.groups.proj.msgs).toBe(4);
  });

  test('--by agent has main, the meta file agent type and unknown, each with agent time', () => {
    const out = JSON.parse(run('--by', 'agent', '--json'));
    expect(Object.keys(out.groups).sort()).toEqual(['backend-implementer', 'main', 'unknown']);
    expect(out.groups.main).toMatchObject({ msgs: 1, output: 1e5, usdEstimate: 4.2, durationMs: 1800000 });
    expect(out.groups['backend-implementer']).toMatchObject({ msgs: 1, output: 5e4, usdEstimate: 4.3, durationMs: 330000 });
    expect(out.groups.unknown).toMatchObject({ msgs: 2, output: 1001000, usdEstimate: 2.56, unpriced: 1, durationMs: 10000 });
  });

  test('USD sits only under keys containing Estimate, beside the price table source and date; unpriced is counted', () => {
    const out = JSON.parse(run('--by', 'agent', '--json'));
    expect(out.priceTable).toMatchObject({ source: 'https://platform.claude.com/docs/en/about-claude/pricing', as_of: '2026-12-03' });
    expect(out.total.usdEstimate).toBe(11.06);
    expect(out.total.unpriced).toBe(1);
    const walk = (o, key) => {
      if (typeof o === 'number' && /usd/i.test(key)) expect(key).toMatch(/Estimate/);
      else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, k);
    };
    walk(out, '');
  });

  test('the text output shows the same USD value on a line containing estimate, and every USD or $ line says estimate', () => {
    const text = run('--by', 'agent');
    const lines = text.split('\n');
    expect(lines.some((l) => l.startsWith('main') && l.includes('$4.20') && l.includes('estimate'))).toBe(true);
    expect(lines.some((l) => l.startsWith('backend-implementer') && l.includes('$4.30') && l.includes('estimate'))).toBe(true);
    for (const l of lines.filter((x) => /\$|USD/.test(x))) expect(l).toMatch(/estimate/);
    expect(text).not.toMatch(/NO PRICING|No dollar figures/);
    expect(text).toMatch(/1 message\(s\) have no price row/);
  });

  test('--by model and --by day keep their columns and add the estimate', () => {
    for (const by of ['model', 'day']) {
      const text = run('--by', by);
      expect(text).toMatch(/GROUP\s+OUTPUT\s+INPUT\s+CACHE-WR\s+CACHE-RD\s+MSGS\s+USD \(estimate\)/);
    }
    const byModel = JSON.parse(run('--by', 'model', '--json'));
    expect(byModel.groups['claude-sonnet-5-5'].usdEstimate).toBe(4.2);
    expect(byModel.groups['claude-made-up-9'].usdEstimate).toBe(0);
    expect(byModel.groups['claude-made-up-9'].unpriced).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------
// --starts: starting tokens, peak input tokens and prompt characters per agent type
// ---------------------------------------------------------------------------------------------

const userLine = (content, extra = {}) => ({ type: 'user', timestamp: '2026-12-03T10:00:00.000Z', message: { role: 'user', content }, ...extra });
const turn = (inp, cw = 0, cr = 0) => ({ type: 'assistant', timestamp: '2026-12-03T10:01:00.000Z', message: { id: 'm', usage: { input_tokens: inp, output_tokens: 999, cache_creation_input_tokens: cw, cache_read_input_tokens: cr } } });

describe('startsOf', () => {
  test('starting tokens are the first usage-bearing assistant message; the peak is the largest of any', () => {
    expect(startsOf([userLine('hello'), { type: 'assistant', message: {} }, turn(1, 2, 3), turn(10, 20, 30), turn(4)]))
      .toEqual({ promptChars: 5, startingTokens: 6, peakInputTokens: 60 });
  });

  test('only the first user line is the prompt, and text parts are joined', () => {
    const parts = [{ type: 'text', text: 'abc' }, { type: 'image' }, { type: 'text', text: 'de' }];
    expect(startsOf([userLine(parts), userLine('a much longer later message', { isMeta: true })]))
      .toEqual({ promptChars: 5, startingTokens: null, peakInputTokens: null });
  });

  test('no user line and no usage gives all null', () => {
    expect(startsOf([])).toEqual({ promptChars: null, startingTokens: null, peakInputTokens: null });
  });
});

describe('summarizeStarts', () => {
  const rec = (agentType, n) => ({ agentType, promptChars: n, startingTokens: n, peakInputTokens: n });
  test('median of an odd count is the middle value, of an even count the mean of the two middle ones', () => {
    const out = summarizeStarts([rec('a', 9), rec('a', 1), rec('a', 5), rec('b', 10), rec('b', 2)]);
    expect(out.a).toMatchObject({ count: 3, startingTokens: { median: 5, max: 9 } });
    expect(out.b).toMatchObject({ count: 2, promptChars: { median: 6, max: 10 } });
  });
});

describe('--starts over a temp projects tree', () => {
  let root;
  const put = (rel, lines, agentType) => {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
    if (agentType) fs.writeFileSync(f.replace(/\.jsonl$/, '.meta.json'), JSON.stringify({ agentType }));
  };
  const run = (dir, ...args) => {
    const r = spawnSync(process.execPath, [CLI, '--starts', '--root', dir, '--days', '36500', ...args], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    return r.stdout;
  };

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tus-'));
    const S = '-Users-x-proj/sess1/subagents';
    put('-Users-x-proj/sess1.jsonl', [userLine('main prompt'), turn(5000)]);
    // the later turn of a1 carries more input than its first: peak above start
    put(`${S}/agent-a1.jsonl`, [userLine('x'.repeat(10)), turn(10, 20, 70), turn(100, 0, 800)], 'backend-implementer');
    put(`${S}/agent-a2.jsonl`, [userLine('x'.repeat(30)), 'not json {', turn(300)], 'backend-implementer');
    put(`${S}/workflows/wf1/agent-a3.jsonl`, [userLine('x'.repeat(20)), turn(200)], 'backend-implementer');
    put(`${S}/agent-b1.jsonl`, [userLine('x'.repeat(40)), turn(50, 50)], 'verify-app');
    put(`${S}/agent-b2.jsonl`, [userLine('x'.repeat(400))], 'verify-app');
    put('-Users-x-other/sess2/subagents/agent-c1.jsonl', [userLine('y'), turn(7)], 'code-reviewer');
  });

  test('--json: count, median and maximum per agent type, main sessions left out', () => {
    const out = JSON.parse(run(root, '--json'));
    expect(out).toMatchObject({ days: 36500, transcripts: 6, skipped: 0 });
    expect(Object.keys(out.agents).sort()).toEqual(['backend-implementer', 'code-reviewer', 'verify-app']);
    expect(out.agents['backend-implementer']).toEqual({
      count: 3,
      startingTokens: { median: 200, max: 300 },
      peakInputTokens: { median: 300, max: 900 },
      promptChars: { median: 20, max: 30 },
    });
    // b2 has no usage: it counts under prompt size only
    expect(out.agents['verify-app']).toEqual({
      count: 2,
      startingTokens: { median: 100, max: 100 },
      peakInputTokens: { median: 100, max: 100 },
      promptChars: { median: 220, max: 400 },
    });
  });

  test('the text report has one row per agent type, and `-` where nothing was measured', () => {
    const only = fs.mkdtempSync(path.join(os.tmpdir(), 'tus-none-'));
    const f = path.join(only, 'p/s/subagents/agent-n1.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(userLine('abc')) + '\n');
    expect(run(only)).toMatch(/^unknown\s+1\s+-\s+-\s+-\s+-\s+3\s+3$/m);
    expect(run(root)).toMatch(/^backend-implementer\s+3\s+200\s+300\s+300\s+900\s+20\s+30$/m);
  });

  test('a --root holding a symlink to one project folder measures that project alone', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tus-link-'));
    fs.symlinkSync(path.join(root, '-Users-x-other'), path.join(tmp, '-Users-x-other'));
    expect(Object.keys(JSON.parse(run(tmp, '--json')).agents)).toEqual(['code-reviewer']);
  });

  test('scanStarts reads subagent transcripts only, and skips files untouched since the window', () => {
    const read = scanStarts(root, 0);
    expect(read).toMatchObject({ files: 6, skipped: 0 });
    expect(read.records).toContainEqual({ agentType: 'code-reviewer', promptChars: 1, startingTokens: 7, peakInputTokens: 7 });
    // the skip count is of every transcript file, the main session's included
    expect(scanStarts(root, Date.now() + 60000)).toEqual({ records: [], files: 0, skipped: 7 });
  });
});
