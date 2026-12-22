#!/usr/bin/env node
'use strict';

/**
 * token-usage.js — token consumption across Claude Code sessions, from the transcripts.
 *
 * WHY THIS EXISTS: the framework's cost claims have all been per-run measurements taken by
 * hand ("40 agents vs 16", "$131 vs $67"). There was no way to answer "what did the last week
 * actually cost, and where did it go" without re-deriving it each time.
 *
 * WHAT IT COUNTS. Every assistant message carries a `usage` block with four token classes,
 * and they are NOT interchangeable. Claude Code writes ONE API message as several transcript
 * lines (one per content block: thinking, text, each tool_use), each repeating the same
 * `message.id` and the same usage block, so rows are deduplicated by `message.id` (see
 * `aggregate`). Counting every line inflated the totals about 2x (1.8x-2.3x measured).
 *
 *   output               generated. The expensive one, ~5x input on every published rate card.
 *   input                fresh prompt tokens, uncached.
 *   cache_creation       written to cache — charged at a PREMIUM over plain input.
 *   cache_read           served from cache — charged at a large DISCOUNT.
 *
 * Summing them into one number is the obvious mistake and it is badly wrong: a long session
 * is mostly cache_read, so a raw total tracks session LENGTH rather than cost. They are
 * reported separately here for that reason, and `output` is what to watch.
 *
 * USD IS AN ESTIMATE. Claude Code reports a dollar figure only for a whole `claude -p` run, so
 * a figure per group here is computed from packages/core/lib/model-prices.json, a table of the
 * API list price in which every row carries its source URL and the date it was read. It is
 * printed and written only beside the word "estimate": on a subscription plan it is what the
 * same tokens would cost on the API, not a bill. A model with no row in the table is counted
 * as unpriced and adds nothing; it is never priced at 0 and never guessed.
 *
 * SUBAGENTS ARE COUNTED. Claude Code writes each subagent's transcript to
 * <project>/<session>/subagents/agent-<id>.jsonl (workflow agents one level deeper, under
 * subagents/workflows/<wf>/), with a sibling agent-<id>.meta.json naming its agentType. Every
 * message is counted once, by message.id, wherever it was written. `--by agent` groups by agent
 * type (the main session as `main`, `unknown` when no meta file names one) and shows each group's
 * measured agent time: the sum, over its agents' transcripts, of first-to-last line.
 *
 *   node token-usage.js [--days N] [--by project|model|day|agent] [--root DIR] [--json]
 *   node token-usage.js --starts [--days N] [--root DIR] [--json]
 *
 * `--starts` reports, per subagent type, the count and the median and maximum of starting input
 * tokens, peak input tokens and prompt characters.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const PRICES_FILE = path.join(__dirname, '..', 'lib', 'model-prices.json');
const MAX_FILES = 100000;

const blank = () => ({ output: 0, input: 0, cacheCreate: 0, cacheRead: 0, msgs: 0 });

/**
 * Accumulate ONE usage block. The four classes stay separate on purpose -- see the header.
 * There is deliberately no `total` field: a caller that wants one has to decide which classes
 * to combine and own that decision, rather than inheriting a meaningless sum from here.
 * Counts one message per call, so callers must call it once per message id (`aggregate` does).
 */
const add = (a, u) => {
  a.output += u.output_tokens || 0;
  a.input += u.input_tokens || 0;
  a.cacheCreate += u.cache_creation_input_tokens || 0;
  a.cacheRead += u.cache_read_input_tokens || 0;
  a.msgs += 1;
};

/** Which bucket a row belongs to. Pure, so the grouping is testable without a filesystem. */
function groupKey(by, { dir = '', model = '', ts = 0, agentType = '' }) {
  if (by === 'model') return model || 'unknown';
  if (by === 'day') return new Date(ts).toISOString().slice(0, 10);
  if (by === 'agent') return agentType || 'unknown';
  return dir.replace(/^-Users-[a-z]+-/, '').replace(/-/g, '/');
}

/**
 * Fold rows -> {groups, total}. Pure: rows are {usage, id, dir, model, ts}.
 * Rows sharing an `id` (message.id) are one API message split across transcript lines, so the
 * last one seen wins and it is counted once. A row with no id is always counted. The `since`
 * filter runs first so an out-of-window line never replaces an in-window one.
 */
function aggregate(rows, by, since, prices) {
  const groups = {};
  const total = blank();
  const extra = {};
  const totalExtra = blankExtra();
  const byId = new Map();
  let anon = 0;
  for (const r of rows || []) {
    if (!r || !r.usage) continue;
    if (Number.isFinite(since) && !(r.ts >= since)) continue;
    byId.set(r.id ? 'id:' + r.id : 'anon:' + anon++, r);
  }
  for (const r of byId.values()) {
    const k = groupKey(by, r);
    add((groups[k] = groups[k] || blank()), r.usage);
    add(total, r.usage);
    const e = (extra[k] = extra[k] || blankExtra());
    const usd = usdOf(prices, r.model, r.usage);
    for (const x of [e, totalExtra]) { if (usd === null) x.unpriced += 1; else x.usd += usd; }
  }
  return { groups, total, extra, totalExtra };
}

/** Per-group figures kept apart from the token classes, so blank() and add() keep their shape. */
const blankExtra = () => ({ usd: 0, unpriced: 0, durationMs: 0 });

/**
 * The price row for a model: the exact id, or the id followed by -YYYYMMDD and/or a bracketed
 * context-window suffix such as `[1m]` (Claude Code writes `claude-opus-5-5[1m]` for a 1M-context
 * session). Pure. null = unpriced (including `<synthetic>` and a missing model).
 */
function priceRow(prices, model) {
  const models = prices && prices.models;
  if (!models || typeof model !== 'string' || !model) return null;
  const own = (k) => (Object.prototype.hasOwnProperty.call(models, k) ? models[k] : null);
  const base = model.replace(/\[[^\]]*\]$/, '');
  return own(model) || own(base) || own(base.replace(/-\d{8}$/, ''));
}

/**
 * USD estimate of ONE message's usage, or null when its model has no price. The long-context row
 * applies when input + cache-create + cache-read exceed its threshold; cache writes are split by
 * `cache_creation.ephemeral_5m/1h` when the block has it, else all counted as 5-minute.
 */
function usdOf(prices, model, u) {
  let r = priceRow(prices, model);
  if (!r || !u) return null;
  const inp = u.input_tokens || 0;
  const cw = u.cache_creation_input_tokens || 0;
  const cr = u.cache_read_input_tokens || 0;
  if (r.long_context && inp + cw + cr > r.long_context.threshold_prompt_tokens) r = r.long_context;
  let w1 = 0;
  let w5 = cw;
  const split = u.cache_creation;
  if (split && typeof split === 'object') {
    w1 = split.ephemeral_1h_input_tokens || 0;
    w5 = (split.ephemeral_5m_input_tokens || 0) + Math.max(0, cw - w1 - (split.ephemeral_5m_input_tokens || 0));
  }
  return (inp * r.input + w5 * r.cache_write_5m + w1 * r.cache_write_1h + cr * r.cache_read + (u.output_tokens || 0) * r.output) / 1e6;
}

/** The agent type of a subagent transcript: the sibling meta file's agentType, else `unknown`. */
function agentTypeOf(file) {
  try {
    const meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf-8'));
    return typeof meta.agentType === 'string' && meta.agentType ? meta.agentType : 'unknown';
  } catch { return 'unknown'; }
}

/** agent-*.jsonl files under dir, recursively (workflow agents live in subagents/workflows/<wf>/). */
function subagentFiles(dir, out = [], depth = 0) {
  if (depth > 6 || out.length >= MAX_FILES) return out;
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) subagentFiles(full, out, depth + 1);
    else if (e.isFile() && /^agent-[A-Za-z0-9_-]+\.jsonl$/.test(e.name)) out.push(full);
  }
  return out;
}

/**
 * Reads one transcript: pushes its usage rows (in window) onto `rows` and returns the span, in ms,
 * from its first to its last timestamped line in the window (0 when fewer than two).
 */
function readFile(fp, dir, agentType, since, rows) {
  let raw;
  try { raw = fs.readFileSync(fp, 'utf-8'); } catch { return null; }
  let lo = Infinity;
  let hi = -Infinity;
  for (const line of raw.split('\n')) {
    if (!line) continue;
    const at = line.indexOf('"timestamp":"');
    const close = at === -1 ? -1 : line.indexOf('"', at + 13);
    if (close !== -1) {
      const t = Date.parse(line.slice(at + 13, close));
      if (Number.isFinite(t) && t >= since) { if (t < lo) lo = t; if (t > hi) hi = t; }
    }
    if (line.indexOf('"usage"') === -1) continue;   // avoid parsing every row
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    const u = (d.message || {}).usage;
    if (!u) continue;
    const ts = Date.parse(d.timestamp || '');
    if (!Number.isFinite(ts) || ts < since) continue;
    const m = d.message || {};
    rows.push({ usage: u, id: m.id, dir, model: m.model, ts, agentType });
  }
  return hi > lo ? hi - lo : 0;
}

/**
 * Walks a projects directory: each project's top-level session files (`sub` false, agent type
 * `main`) and the subagent transcripts under <session>/subagents/ (`sub` true). A file untouched
 * since the window is skipped.
 * @returns {{files: number, skipped: number}}
 */
function walkRoot(root, since, visit) {
  let files = 0;
  let skipped = 0;
  const one = (fp, dir, agentType, sub) => {
    try { if (fs.statSync(fp).mtimeMs < since) { skipped++; return; } } catch { return; }   // cheap pre-filter
    files++;
    visit(fp, dir, agentType, sub);
  };
  for (const dir of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    const full = path.join(root, dir);
    let ents;
    try { ents = fs.readdirSync(full, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const fp = path.join(full, e.name);
      if (e.isFile() && e.name.endsWith('.jsonl')) one(fp, dir, 'main', false);
      else if (e.isDirectory()) {
        for (const sf of subagentFiles(path.join(fp, 'subagents'))) one(sf, dir, agentTypeOf(sf), true);
      }
    }
  }
  return { files, skipped };
}

/**
 * Usage rows and agent time of every transcript under root (main sessions and subagents).
 * @returns {{rows: object[], durations: {agentType: string, dir: string, ms: number}[], files: number, skipped: number}}
 */
function scanRoot(root, since) {
  const rows = [];
  const durations = [];
  const counts = walkRoot(root, since, (fp, dir, agentType) => {
    const ms = readFile(fp, dir, agentType, since, rows);
    if (ms !== null) durations.push({ agentType, dir, ms });
  });
  return { rows, durations, ...counts };
}

/**
 * What one transcript's parsed lines say about its start. Pure. The prompt is the first user
 * line's content (a string, or its text parts joined). Input tokens of an assistant message are
 * input + cache-creation + cache-read: `startingTokens` is the first such sum, `peakInputTokens`
 * the largest. A figure with nothing to measure is null.
 */
function startsOf(lines) {
  let promptChars = null;
  let startingTokens = null;
  let peakInputTokens = null;
  for (const d of lines) {
    const m = (d && d.message) || {};
    if (d && d.type === 'user' && promptChars === null) {
      const c = m.content;
      promptChars = (Array.isArray(c) ? c.map((p) => (p && p.type === 'text' && p.text) || '').join('') : String(c || '')).length;
    } else if (d && d.type === 'assistant' && m.usage) {
      const u = m.usage;
      const n = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      if (startingTokens === null) startingTokens = n;
      if (peakInputTokens === null || n > peakInputTokens) peakInputTokens = n;
    }
  }
  return { promptChars, startingTokens, peakInputTokens };
}

/** { median, max } of the non-null values, or null when there are none. */
function spread(values) {
  const v = values.filter((x) => x !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length >> 1;
  return { median: v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2, max: v[v.length - 1] };
}

const START_FIGURES = ['startingTokens', 'peakInputTokens', 'promptChars'];

/** Folds startsOf records, each with an `agentType`, into per-agent-type count and spreads. Pure. */
function summarizeStarts(records) {
  const byType = new Map();
  for (const r of records) {
    if (!byType.has(r.agentType)) byType.set(r.agentType, []);
    byType.get(r.agentType).push(r);
  }
  return Object.fromEntries([...byType].map(([type, rs]) => [type, {
    count: rs.length,
    ...Object.fromEntries(START_FIGURES.map((k) => [k, spread(rs.map((r) => r[k]))])),
  }]));
}

/** startsOf for every subagent transcript under root; main sessions are not agents and are left out. */
function scanStarts(root, since) {
  const records = [];
  let files = 0;
  const { skipped } = walkRoot(root, since, (fp, dir, agentType, sub) => {
    if (!sub) return;
    let raw;
    try { raw = fs.readFileSync(fp, 'utf-8'); } catch { return; }
    const lines = [];
    for (const line of raw.split('\n')) {
      try { lines.push(JSON.parse(line)); } catch { /* blank or partial line */ }
    }
    files++;
    records.push({ agentType, ...startsOf(lines) });
  });
  return { records, files, skipped };
}

function printStarts(root, days, since, asJson) {
  const { records, files, skipped } = scanStarts(root, since);
  const agents = summarizeStarts(records);
  if (asJson) {
    console.log(JSON.stringify({ days, transcripts: files, skipped, agents }, null, 2));
    return;
  }
  const names = Object.keys(agents).sort();
  const w = Math.max(12, ...names.map((n) => n.length));
  const row = (name, cells) => console.log(`${name.padEnd(w)}  ${cells.map((c) => String(c).padStart(10)).join('  ')}`);
  console.log(`\nSubagent start sizes — last ${days} day(s)`);
  console.log(`${files} subagent transcript(s) in window; ${skipped} file(s) skipped as older\n`);
  row('AGENT', ['COUNT', 'START med', 'START max', 'PEAK med', 'PEAK max', 'CHARS med', 'CHARS max']);
  for (const name of names) {
    const a = agents[name];
    row(name, [a.count, ...START_FIGURES.flatMap((k) => (a[k] ? [a[k].median, a[k].max] : ['-', '-']))]);
  }
  console.log('\nSTART and PEAK are input tokens (input + cache write + cache read); CHARS is the prompt length.\n');
}

module.exports = {
  aggregate, groupKey, blank, add, usdOf, priceRow, agentTypeOf, subagentFiles, scanRoot, loadPrices,
  startsOf, summarizeStarts, scanStarts,
};

// Everything below is the CLI. Guarded so `require()` gets the pure functions only --
// a top-level `return` here is valid in CommonJS but Babel (and therefore jest) rejects it.
if (require.main === module) main();

function loadPrices(file = PRICES_FILE) {
  try { return JSON.parse(fs.readFileSync(file, 'utf-8')); } catch { return null; }
}

function main() {
const argv = process.argv.slice(2);
const arg = (f, d) => { const i = argv.indexOf(f); return i === -1 ? d : argv[i + 1]; };
const DAYS = Number(arg('--days', 7));
const BY = arg('--by', 'project');
const ROOT = arg('--root', path.join(os.homedir(), '.claude', 'projects'));
const AS_JSON = argv.includes('--json');
const since = Date.now() - DAYS * 86400_000;
if (argv.includes('--starts')) {
  printStarts(ROOT, DAYS, since, AS_JSON);
  return;
}

const prices = loadPrices();
const { rows: allRows, durations, files, skipped } = scanRoot(ROOT, since);
const { groups, total, extra, totalExtra } = aggregate(allRows, BY, since, prices);
// Agent time is reported per agent type only; for model and day a transcript spans several groups.
if (BY === 'agent') {
  for (const d of durations) {
    if (extra[d.agentType]) extra[d.agentType].durationMs += d.ms;
  }
}
const round = (x) => Math.round(x * 1e6) / 1e6;
const tablePart = prices ? { source: prices.source, as_of: prices.as_of, note: prices.note } : null;

if (AS_JSON) {
  const out = {};
  for (const [k, v] of Object.entries(groups)) {
    out[k] = { ...v, usdEstimate: round(extra[k].usd), unpriced: extra[k].unpriced };
    if (BY === 'agent') out[k].durationMs = extra[k].durationMs;
  }
  console.log(JSON.stringify({
    days: DAYS, by: BY, priceTable: tablePart,
    total: { ...total, usdEstimate: round(totalExtra.usd), unpriced: totalExtra.unpriced }, groups: out,
  }, null, 2));
  process.exit(0);
}

const M = (n) => (n / 1e6).toFixed(1) + 'M';
const est = (x) => `$${x.toFixed(2)} (estimate)`;
const dur = (ms) => (ms >= 3600e3 ? (ms / 3600e3).toFixed(1) + 'h' : (ms / 60e3).toFixed(1) + 'm');
const withTime = BY === 'agent';
const rows = Object.entries(groups).sort((a, b) => b[1].output - a[1].output);
const w = Math.min(46, Math.max(12, ...rows.map(([k]) => k.length)));
const U = 20;

console.log(`\nToken usage — last ${DAYS} day(s), grouped by ${BY}`);
console.log(`${files} transcript(s) in window, ${skipped} skipped as older (main sessions and subagents)\n`);
console.log(`${'GROUP'.padEnd(w)}  ${'OUTPUT'.padStart(8)}  ${'INPUT'.padStart(8)}  ${'CACHE-WR'.padStart(8)}  ${'CACHE-RD'.padStart(9)}  ${'MSGS'.padStart(7)}  ${'USD (estimate)'.padStart(U)}${withTime ? '  ' + 'AGENT TIME'.padStart(10) : ''}`);
console.log('-'.repeat(w + 50 + U + 2 + (withTime ? 12 : 0)));
for (const [k, v] of rows) {
  console.log(`${k.slice(0, w).padEnd(w)}  ${M(v.output).padStart(8)}  ${M(v.input).padStart(8)}  ${M(v.cacheCreate).padStart(8)}  ${M(v.cacheRead).padStart(9)}  ${String(v.msgs).padStart(7)}  ${est(extra[k].usd).padStart(U)}${withTime ? '  ' + dur(extra[k].durationMs).padStart(10) : ''}`);
}
console.log('-'.repeat(w + 50 + U + 2 + (withTime ? 12 : 0)));
console.log(`${'TOTAL'.padEnd(w)}  ${M(total.output).padStart(8)}  ${M(total.input).padStart(8)}  ${M(total.cacheCreate).padStart(8)}  ${M(total.cacheRead).padStart(9)}  ${String(total.msgs).padStart(7)}  ${est(totalExtra.usd).padStart(U)}`);
console.log(`\nOUTPUT is the one to watch — roughly 5x input per token on every published rate card.`);
console.log(`CACHE-RD is heavily discounted; a big number there means long sessions, not big spend.`);
console.log(`The dollar figures are an estimate of API list price from ${prices ? `model-prices.json (${prices.source}, read ${prices.as_of})` : 'NO PRICE TABLE (model-prices.json unreadable)'}; on a subscription plan they are not what was paid.`);
if (totalExtra.unpriced) console.log(`${totalExtra.unpriced} message(s) have no price row for their model: counted in the tokens, adding nothing to the estimate.`);
console.log('');
}
