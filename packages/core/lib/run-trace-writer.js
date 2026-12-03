#!/usr/bin/env node
/*
 * Ensemble
 * Copyright 2026 Sunstone Partners
 *
 * This product includes software developed at Sunstone Partners
 * (https://github.com/Sunstone-Partners/ensemble).
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this
 * file except in compliance with the License. You may obtain a copy of the License at
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * This file reproduces the trace FILE FORM of this Sunstone file at commit c9a147fe, and it was
 * modified here (spans are built after the fact from measured records instead of opened and
 * closed live; written through the ensemble.sunstoneMetrics switch):
 *   packages/development/lib/run-trace.js   (span_start / span_end line shape, run-id charset)
 *   packages/development/lib/pr-review-run-support.js:647-716, pr-review-run.js:1011
 *       (an agent span ends with {state, last_message_ts, ...figures}; see agent-stats.js)
 *
 * run-trace-writer.js - builds one run's span trace from records the framework already measured
 * and writes it to <root>/.ensemble/state/toolchain/trace-<runId>.jsonl.
 *
 * Records read: the run (from the command run log's close), the feature's implement.json
 * (task phase, checkpoint times), every feature's dispatch ledger and the shared one (with their
 * .1 rotations; rows are filtered to the run's session), the session file (AskUserQuestion waits)
 * and, for each agent's last stop row, the subagent transcript it points at (agent_transcript_path;
 * read once, bounded to the lines at or before that stop row: the figures on the agent span's end,
 * see agent-stats.js). Nothing is timed by this module:
 * a missing end stays missing (span_start only) and a span with no measured start is not written.
 *
 * The run is `{run_id, command, session_id, started_at, ended_at, outcome, transcript_path?,
 * root?}`; times are ISO strings or epoch ms; outcome is complete | stuck | cancelled.
 *
 * Failure posture: reached from hooks, so nothing exported here throws.
 * CLI: `node run-trace-writer.js '<run as JSON>'` (root: run.root, else CLAUDE_PROJECT_DIR, else cwd). It collects the
 * records once, writes the trace, then hands the same records to review-run-writer.js (review runs).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { sunstoneEnabled, ensureStateDir, appendLine } = require('./sunstone-mode');
const { measureTranscript, readTranscript, sunstoneFigures, WHY_NO_PATH, WHY_UNREADABLE } = require('./agent-stats');

// Sunstone's run-id charset (toolchain/run-id.js).
const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const SESSION_PATTERN = /^[A-Za-z0-9_.-]+$/;
const TRACE_DIR = path.join('.ensemble', 'state', 'toolchain');

const isValidRunId = (id) => typeof id === 'string' && RUN_ID_PATTERN.test(id);

function toMs(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  return typeof v === 'string' ? Date.parse(v) : NaN;
}
const iso = (ms) => new Date(ms).toISOString();
const str = (v) => String(v);

/**
 * Pure. records: {ledger: rows[], implement: object|null, waits: [{tool_use_id, start, end|null}],
 * agentStats: {<agent_id>: {measure: object|null, why?: string}}} (agentStats as `collect` builds it)
 * Ledger rows are filtered to the run's session here.
 * @returns {string[]} JSONL lines (no trailing newline each), in time order
 */
function buildTrace(run, records) {
  const rec = records || {};
  const startMs = toMs(run.started_at);
  if (!Number.isFinite(startMs)) return [];
  const endMs = toMs(run.ended_at);
  const inWindow = (ms) => Number.isFinite(ms) && ms >= startMs && (!Number.isFinite(endMs) || ms <= endMs);
  const impl = rec.implement || {};
  const pid = process.pid;

  // spans: {id, parent, name, kind, start, end|null, status, attrs, depth}
  const spans = [];
  const mk = (o) => { const s = { id: crypto.randomBytes(6).toString('hex'), status: 'ok', end: null, ...o }; spans.push(s); return s; };

  const root = mk({
    parent: null, name: run.command, kind: 'phase', start: startMs, depth: 0,
    end: run.outcome === 'cancelled' || !Number.isFinite(endMs) ? null : endMs,
    status: run.outcome === 'stuck' ? 'error' : 'ok',
    attrs: { command: str(run.command), session_id: str(run.session_id), outcome: str(run.outcome) },
  });

  // Pair ledger rows by agent_id: first start, last stop (the label is on the stop row only).
  const agents = new Map();
  for (const r of rec.ledger || []) {
    if (!r || !r.agent_id || r.session_id !== run.session_id) continue;
    const a = agents.get(r.agent_id) || { id: r.agent_id, type: null, start: null, stop: null };
    if (r.agent_type) a.type = r.agent_type;
    const ms = toMs(r.ts);
    if (Number.isFinite(ms)) {
      if (r.event === 'start' && (a.start === null || ms < a.start)) a.start = ms;
      if (r.event === 'stop' && (a.stop === null || ms >= a.stop.ms)) a.stop = { ms, label: r.label || null };
    }
    agents.set(r.agent_id, a);
  }
  const checkpoints = (Array.isArray(impl.checkpoints) ? impl.checkpoints : [])
    .map((c) => ({ phase: c && c.phase, ms: toMs(c && c.timestamp) }))
    .filter((c) => c.phase !== undefined && c.phase !== null && inWindow(c.ms))
    .sort((x, y) => x.ms - y.ms);

  const items = [];
  for (const a of [...agents.values()].sort((x, y) => (x.start || 0) - (y.start || 0))) {
    if (a.start === null || !inWindow(a.start)) continue;
    const label = a.stop && a.stop.label;
    let m;
    if (label && (m = /^task:(.+)$/.exec(label))) {
      const t = impl.tasks && impl.tasks[m[1]];
      const phase = t && t.phase !== undefined && t.phase !== null ? str(t.phase) : null;
      items.push({ a, name: 'task', kind: 'agent', phase, attrs: { task_id: m[1] } });
    } else if (label && (m = /^gate:(.+)$/.exec(label))) {
      const cp = checkpoints.find((c) => c.ms >= a.stop.ms);
      items.push({ a, name: 'gate', kind: 'gate', phase: cp ? str(cp.phase) : null, attrs: { gate: m[1] } });
    } else {
      items.push({ a, name: 'subagent', kind: 'agent', phase: null, attrs: label ? { label } : {} });
    }
  }

  // Phase spans: only for phases that hold a task or gate span.
  const phaseSpans = new Map();
  for (const it of items) {
    if (it.phase === null) continue;
    const p = phaseSpans.get(it.phase);
    if (!p || it.a.start < p.start) phaseSpans.set(it.phase, { start: it.a.start });
  }
  const phaseSpan = new Map();
  for (const [phase, { start }] of [...phaseSpans].sort((x, y) => x[1].start - y[1].start)) {
    const cp = checkpoints.find((c) => str(c.phase) === phase);
    phaseSpan.set(phase, mk({
      parent: root, name: 'phase', kind: 'phase', start, depth: 1,
      end: cp ? Math.max(cp.ms, start) : null, attrs: { phase },
    }));
  }
  for (const it of items) {
    const parent = it.phase !== null ? phaseSpan.get(it.phase) : root;
    const attrs = { ...it.attrs };
    if (it.phase !== null) attrs.phase = it.phase;
    if (it.a.type) attrs.agent = str(it.a.type);
    attrs.agent_id = str(it.a.id);
    mk({
      parent, name: it.name, kind: it.kind, start: it.a.start, end: it.a.stop ? Math.max(it.a.stop.ms, it.a.start) : null,
      attrs, depth: parent.depth + 1, agentId: it.a.id,
    });
  }
  for (const w of rec.waits || []) {
    const ws = toMs(w.start);
    if (!inWindow(ws)) continue;
    const we = toMs(w.end);
    mk({
      parent: root, name: 'human-wait.ask-user-question', kind: 'human-wait', start: ws,
      end: Number.isFinite(we) ? Math.max(we, ws) : null, attrs: { tool_use_id: str(w.tool_use_id) }, depth: 1,
    });
  }

  // Time order; at an equal time starts before ends, parents' starts first, children's ends first.
  const events = [];
  spans.forEach((s, i) => {
    events.push({ ms: s.start, rank: 0, depth: s.depth, seq: i, s, end: false });
    if (s.end !== null) events.push({ ms: s.end, rank: 1, depth: -s.depth, seq: i, s, end: true });
  });
  events.sort((x, y) => x.ms - y.ms || x.rank - y.rank || x.depth - y.depth || x.seq - y.seq);
  return events.map((e) => {
    const s = e.s;
    if (!e.end) {
      return JSON.stringify({
        type: 'span_start', run_id: run.run_id, span_id: s.id, parent_id: s.parent ? s.parent.id : null,
        name: s.name, kind: s.kind, start_ts: iso(s.start), mono_ms: s.start, attrs: s.attrs, pid,
      });
    }
    return JSON.stringify({
      type: 'span_end', run_id: run.run_id, span_id: s.id, end_ts: iso(s.end), mono_ms: s.end, status: s.status, attrs: endAttrs(s),
    });
  });

  // Sunstone stamps figures only on agent spans, as {state, last_message_ts, ...figures}; every other
  // span (root, phase, gate, human-wait) ends with attrs {}. An agent span with an end has a stop row,
  // so it arrived. No measurement (no entry, no path, unreadable) is null figures with a reason; no entry
  // at all means measuring that agent failed, which is not the same as the ledger naming no path.
  function endAttrs(s) {
    if (s.kind !== 'agent') return {};
    const st = (rec.agentStats && rec.agentStats[s.agentId]) || { why: WHY_UNREADABLE };
    const m = st.measure || null;
    return {
      state: 'arrived',
      last_message_ts: m && m.last_message_ts ? m.last_message_ts : iso(s.end),
      ...sunstoneFigures(m, st.why || WHY_NO_PATH),
    };
  }
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function readLedgerRows(file) {
  const rows = [];
  for (const f of [file + '.1', file]) {
    let raw;
    try { raw = fs.readFileSync(f, 'utf8'); } catch { continue; }
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try { const r = JSON.parse(line); if (r && typeof r === 'object' && r.agent_id) rows.push(r); } catch { /* skip */ }
    }
  }
  return rows;
}

/**
 * For each agent that started inside the run window and has a stop row, measures the subagent
 * transcript that agent's LAST stop row names (the row buildTrace pairs), once, over the lines at or
 * before that row's time. Gate agents are skipped: their spans carry no figures. Never throws.
 * @returns {Object<string, {measure: object|null, why?: string}>} by agent_id
 */
function measureAgents(run, ledger) {
  const out = Object.create(null);
  const startMs = toMs(run.started_at);
  const endMs = toMs(run.ended_at);
  const agents = new Map();
  for (const r of ledger) {
    if (!r || !r.agent_id || r.session_id !== run.session_id) continue;
    const a = agents.get(r.agent_id) || { start: null, stop: null };
    const ms = toMs(r.ts);
    if (Number.isFinite(ms)) {
      if (r.event === 'start' && (a.start === null || ms < a.start)) a.start = ms;
      if (r.event === 'stop' && (a.stop === null || ms >= a.stop.ms)) a.stop = { ms, row: r };
    }
    agents.set(r.agent_id, a);
  }
  for (const [id, a] of agents) {
    try {
      if (a.start === null || !a.stop || !(a.start >= startMs) || (Number.isFinite(endMs) && a.start > endMs)) continue;
      if (/^gate:/.test(a.stop.row.label || '')) continue;
      const file = a.stop.row.agent_transcript_path;
      if (typeof file !== 'string' || !file) { out[id] = { measure: null, why: WHY_NO_PATH }; continue; }
      const t = readTranscript(file);
      out[id] = t.ok ? { measure: measureTranscript(t.text, { until: a.stop.ms }) } : { measure: null, why: t.reason };
    } catch { /* leave this agent unmeasured: buildTrace gives it null figures */ }
  }
  return out;
}

/** The feature name current.json's trd names, by the dispatch ledger's own rule; or null. */
function featureOf(root) {
  const { featureDir } = require('../hooks/lib/dispatch-ledger');
  const dir = featureDir(root);
  return dir ? path.basename(dir) : null;
}

function findSessionFile(run) {
  if (typeof run.transcript_path === 'string' && run.transcript_path) {
    try { if (fs.statSync(run.transcript_path).isFile()) return run.transcript_path; } catch { /* fall through */ }
  }
  const sid = run.session_id;
  if (typeof sid !== 'string' || !SESSION_PATTERN.test(sid) || sid === '.' || sid === '..') return null;
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  let dirs;
  try { dirs = fs.readdirSync(base); } catch { return null; }
  for (const d of dirs) {
    const f = path.join(base, d, `${sid}.jsonl`);
    try { if (fs.statSync(f).isFile()) return f; } catch { /* next */ }
  }
  return null;
}

/** Reads the session file once; parses only lines naming AskUserQuestion or a collected tool_use id. */
function readWaits(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const lines = raw.split('\n');
  const waits = new Map();
  for (const line of lines) {
    if (!line.includes('AskUserQuestion')) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const content = e && e.message && e.message.content;
    if (e.type !== 'assistant' || !Array.isArray(content)) continue;
    for (const c of content) {
      if (c && c.type === 'tool_use' && c.name === 'AskUserQuestion' && typeof c.id === 'string' && !waits.has(c.id)) {
        waits.set(c.id, { tool_use_id: c.id, start: e.timestamp, end: null });
      }
    }
  }
  if (waits.size === 0) return [];
  const ids = [...waits.keys()];
  for (const line of lines) {
    if (!line.includes('tool_result') || !ids.some((id) => line.includes(id))) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const content = e && e.message && e.message.content;
    if (e.type !== 'user' || !Array.isArray(content)) continue;
    for (const c of content) {
      const w = c && c.type === 'tool_result' && waits.get(c.tool_use_id);
      if (w && w.end === null) w.end = e.timestamp;
    }
  }
  return [...waits.values()];
}

/** Reads the records for a run. Never throws. */
function collect(root, run) {
  const out = { ledger: [], implement: null, waits: [], agentStats: Object.create(null) };
  const state = path.join(root, '.trd-state');
  try {
    const feature = featureOf(root);
    if (feature) out.implement = readJson(path.join(state, feature, 'implement.json'));
  } catch { /* no implement.json */ }
  try {
    // Every feature's ledger, not only the one current.json names at close time: a command that
    // moves the pointer mid-run (/create-trd, /plan, /close-feature) dispatched its earlier agents
    // under the old pointer. buildTrace filters rows to the run's session and window, and each row
    // lives in one file, so reading more files adds no duplicate.
    for (const d of fs.readdirSync(state, { withFileTypes: true })) {
      if (d.isDirectory()) out.ledger.push(...readLedgerRows(path.join(state, d.name, 'dispatch.jsonl')));
    }
  } catch { /* partial records are fine */ }
  out.ledger.push(...readLedgerRows(path.join(state, '_dispatch.jsonl')));
  try {
    out.agentStats = measureAgents(run, out.ledger);
  } catch { /* no figures */ }
  try {
    const sf = findSessionFile(run);
    if (sf) out.waits = readWaits(sf);
  } catch { /* no waits */ }
  return out;
}

/**
 * Gated write of one trace. One trace per run id: an existing file is left alone.
 * `records` is what `collect` returns; when omitted, `collect` runs here (after the existing-trace check).
 * @returns {{written: boolean, reason?: string, path?: string}}
 */
function writeRunTrace(root, run, records) {
  try {
    if (!root || !run || !isValidRunId(run.run_id)) return { written: false, reason: 'invalid run id' };
    if (!sunstoneEnabled(root)) return { written: false, reason: 'sunstoneMetrics is off' };
    const file = path.join(TRACE_DIR, `trace-${run.run_id}.jsonl`);
    if (fs.existsSync(path.resolve(root, file))) return { written: false, reason: 'trace already exists' };
    const lines = buildTrace(run, records || collect(root, run));
    if (lines.length === 0) return { written: false, reason: 'run has no measured start' };
    const made = ensureStateDir(root, TRACE_DIR);
    if (made.written === false) return made;
    return appendLine(root, file, lines.join('\n'));
  } catch (e) {
    return { written: false, reason: String((e && e.message) || e) };
  }
}

/**
 * What the detached launcher runs for one closed run: collect the records once (only with the setting on),
 * write the command trace, then the review runs (review-run-writer.js), each in its own try so one's failure
 * never stops the other. `deps.writeReviewRuns` is injectable (tests). Never throws.
 */
function writeRunRecords(root, run, deps = {}) {
  let records;
  try {
    if (root && run && sunstoneEnabled(root)) records = collect(root, run);
  } catch { /* each writer collects for itself or finds nothing */ }
  try {
    writeRunTrace(root, run, records);
  } catch { /* a failed trace leaves the review runs to write */ }
  try {
    const write = deps.writeReviewRuns || require('./review-run-writer').writeReviewRuns;
    write(root, run, records);
  } catch { /* a failed review run leaves the trace written */ }
}

module.exports = { buildTrace, collect, writeRunTrace, writeRunRecords, isValidRunId };

if (require.main === module) {
  try {
    const run = JSON.parse(process.argv[2] || '');
    const root = path.resolve(run.root || process.env.CLAUDE_PROJECT_DIR || process.cwd());
    writeRunRecords(root, run);
  } catch { /* never fail the launcher */ }
}
