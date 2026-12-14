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
 * This file reproduces the output FORM and the arithmetic of these Sunstone files at commit
 * c9a147fe, and it was modified here (a review run is built after the fact from records the
 * framework already measured, instead of being opened and closed by a runner; written through
 * the ensemble.sunstoneMetrics switch):
 *   packages/development/lib/pr-review-run.js          (the final.json answer literal, :1973-2008;
 *                                                       its key order, 2-space indent, mode 0600)
 *   packages/development/lib/pr-review-run-support.js  (computeMetrics and unionMs, :588-643;
 *                                                       ORCHESTRATOR_TURNS_BASIS, copied verbatim)
 *   packages/development/lib/pr-review-timing.js       (the review stage contract the trace follows)
 *
 * review-run-writer.js - after a command run closes, writes one Sunstone-form review run per review
 * the run held, found in records the framework already keeps:
 *   - an end-of-run /code-review: a dispatch-ledger agent whose last stop row's label begins
 *     `/code-review` (one run per such agent);
 *   - in a /ship-build run: each findings round, pass p of a `collect-findings` step plus the
 *     `fix-findings` step of the same repeat (or loop) body at pass p, read from `shipped.json`.
 * Each review leaves `<root>/.ensemble/pr-review/run/<runId>/final.json` (mode 0600, directories 0700)
 * and a review trace `<root>/.ensemble/state/toolchain/trace-<runId>.jsonl` in the stage contract of
 * Sunstone's pr-review-timing.js. Nothing here times anything: a figure with no measurement is null
 * or absent, as the TRD review-runs-in-sunstone-form maps it, and is never imitated.
 *
 * ONE DEVIATION from Sunstone's computeMetrics: a /code-review's `wallMs` is its agent's own span
 * (ledger start row to last stop row). The protocol calls no runner, so Sunstone's rule
 * (`endAt - min(calls[].startedAt)`) would give 0. A ship round's `wallMs` is Sunstone's rule over the
 * round's sequencer calls (`shipped.json` `calls`).
 *
 * Failure posture: reached from a hook's detached child, so nothing exported here throws.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { sunstoneEnabled, ensureStateDir, writeAtomic, writeOnce } = require('./sunstone-mode');
const { sunstoneFigures, WHY_NO_PATH, WHY_UNREADABLE } = require('./agent-stats');

// Sunstone's run-id charset (toolchain/run-id.js).
const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const TRACE_DIR = path.join('.ensemble', 'state', 'toolchain');
const RUN_DIR = path.join('.ensemble', 'pr-review', 'run');
const IGNORE_FILE = path.join('.ensemble', 'pr-review', '.gitignore');
const MAX_FILE_BYTES = 8 * 1024 * 1024;
// `base <40 hex>` is optional: rows written before the base was recorded, and rows written under --shipping
// (where {branch_base} is unset), carry none. review-cohort.js keeps its own pattern for the `on <head>` prefix.
const PENDING = /^\[review-pending\] \/code-review on ([0-9a-f]{40})(?: base ([0-9a-f]{40}))?\b/i;

/** What `orchestratorTurns.atLeast` counts: Sunstone's sentence, word for word (pr-review-run-support.js:606). */
const ORCHESTRATOR_TURNS_BASIS = 'one model turn per runner call plus one per dispatch round (the model starts that round\'s agents): the turns this protocol itself requires. A lower bound, not a measurement of the model: the runner cannot see the dispatcher\'s transcript, so turns spent outside the protocol (reading the skill, retries, the final report) are not counted, and re-reading a finished run is not counted either.';

const isValidRunId = (id) => typeof id === 'string' && RUN_ID_PATTERN.test(id);
const isHex40 = (v) => typeof v === 'string' && /^[0-9a-f]{40}$/i.test(v);
const iso = (ms) => new Date(ms).toISOString();

function toMs(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  return typeof v === 'string' ? Date.parse(v) : NaN;
}

/** Length of the union of [start, end] intervals (Sunstone's unionMs). */
function unionMs(intervals) {
  const sorted = intervals.filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curStart, curEnd] = sorted.length > 0 ? sorted[0] : [0, 0];
  for (const [s, e] of sorted.slice(1)) {
    if (s > curEnd) {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    } else if (e > curEnd) {
      curEnd = e;
    }
  }
  return total + (curEnd - curStart);
}

/**
 * Number the waves of agents of one role: ordered by start, an agent joins the current wave when it
 * starts before every agent of that wave has stopped (an agent with no stop never has), else it opens
 * the next. Sets `wave` on each agent; returns the number of waves.
 */
function numberWaves(agents) {
  const sorted = [...agents].sort((a, b) => a.start - b.start);
  let wave = 0;
  let waveEnd = -Infinity;
  for (const a of sorted) {
    if (wave === 0 || !(a.start < waveEnd)) {
      wave += 1;
      waveEnd = a.stop === null ? Infinity : a.stop;
    } else {
      waveEnd = Math.max(waveEnd, a.stop === null ? Infinity : a.stop);
    }
    a.wave = wave;
  }
  return wave;
}

/**
 * Sunstone's computeMetrics over measured records.
 * @param {{wallStart: number, endAt: number, calls: {startedAt:number, endedAt:number}[], agents: {role:string, start:number, stop:number|null}[], dispatchRounds: number}} m
 */
function computeMetrics(m) {
  const wallMs = Math.max(0, m.endAt - m.wallStart);
  const runnerMs = m.calls.reduce((sum, c) => sum + Math.max(0, c.endedAt - c.startedAt), 0);
  const ordered = [...m.agents].sort((a, b) => a.start - b.start);
  const agentsByRole = {};
  for (const a of ordered) agentsByRole[a.role] = (agentsByRole[a.role] || 0) + 1;
  const agentActiveMs = unionMs(m.agents.map((a) => [a.start, a.stop === null ? m.endAt : a.stop]));
  return {
    wallMs,
    runnerCalls: m.calls.length,
    dispatchRounds: m.dispatchRounds,
    agentsDispatched: m.agents.length,
    agentsByRole,
    adjudicationCalls: 0,
    orchestratorTurns: { atLeast: m.calls.length + m.dispatchRounds, basis: ORCHESTRATOR_TURNS_BASIS },
    runnerMs,
    agentActiveMs,
    orchestratorOnlyMs: Math.max(0, wallMs - runnerMs - agentActiveMs),
  };
}

// ---------------------------------------------------------------------------------------------
// reading records
// ---------------------------------------------------------------------------------------------

function readJson(file) {
  try {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { return null; }
}

function readJsonl(file) {
  let raw;
  try {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return [];
    raw = fs.readFileSync(file, 'utf8');
  } catch { return []; }
  const rows = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try { const r = JSON.parse(line); if (r && typeof r === 'object') rows.push(r); } catch { /* skip */ }
  }
  return rows;
}

/** Ledger rows of the run's session paired by agent_id: first start, last stop (label is on the stop row only). */
function pairAgents(ledger, sessionId) {
  const agents = new Map();
  for (const r of Array.isArray(ledger) ? ledger : []) {
    if (!r || !r.agent_id || r.session_id !== sessionId) continue;
    const a = agents.get(r.agent_id) || { id: r.agent_id, type: null, start: null, stop: null, promptId: null, stopRows: [] };
    if (r.agent_type) a.type = r.agent_type;
    if (r.prompt_id) a.promptId = r.prompt_id;
    const ms = toMs(r.ts);
    if (Number.isFinite(ms)) {
      if (r.event === 'start' && (a.start === null || ms < a.start)) a.start = ms;
      if (r.event === 'stop') {
        a.stopRows.push(ms);
        if (a.stop === null || ms >= a.stop.ms) a.stop = { ms, label: r.label || null };
      }
    }
    agents.set(r.agent_id, a);
  }
  return [...agents.values()];
}

/** The feature folder name current.json names, by the dispatch ledger's own rule; or null. */
function featureOf(root) {
  try {
    const { featureDir } = require('../hooks/lib/dispatch-ledger');
    const dir = featureDir(root);
    return dir ? path.basename(dir) : null;
  } catch { return null; }
}

function stateDirNames(root) {
  try {
    return fs.readdirSync(path.join(root, '.trd-state'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch { return []; }
}

/** `[review-pending] /code-review on <40 hex> [base <40 hex>]` rows of every feature's discovered.jsonl: [{ms, head, base}] (base null when the row has none). */
function readPendingRows(root) {
  const out = [];
  for (const name of stateDirNames(root)) {
    for (const r of readJsonl(path.join(root, '.trd-state', name, 'discovered.jsonl'))) {
      if (r.resolves || typeof r.summary !== 'string') continue;
      const m = PENDING.exec(r.summary);
      const ms = toMs(r.ts);
      if (m && Number.isFinite(ms)) out.push({ ms, head: m[1].toLowerCase(), base: m[2] ? m[2].toLowerCase() : null });
    }
  }
  return out;
}

/** Every readable `shipped.json` run record: the feature folder current.json names, each ship-sweep-* folder, any folder holding one. */
function readShipRecords(root) {
  const out = [];
  let recordDirs;
  try { recordDirs = require('./ship-record-dir'); } catch { return out; }
  const base = path.join(root, '.trd-state');
  const feature = featureOf(root);
  const names = new Set(stateDirNames(root).filter((n) => n.startsWith('ship-sweep-') || fs.existsSync(path.join(base, n, 'shipped.json'))));
  if (feature && fs.existsSync(path.join(base, feature))) names.add(feature);
  for (const name of names) {
    try {
      const dir = path.join(base, name);
      const tracked = readJson(path.join(dir, 'shipped.json'));
      const found = recordDirs.resolveRun(dir, tracked, { local: true });
      if (found && found.state && Array.isArray(found.state.steps)) out.push({ name, state: found.state });
    } catch { /* an unreadable record is skipped */ }
  }
  return out;
}

/**
 * The base named by a label's first whole `<base>...HEAD` range, resolved to a full id; else {sha: null, warning}.
 * The range may sit anywhere: a multi-line args string is labelled `<base>...HEAD\n\nAlso …`, cut after the range.
 * A label cut inside the base or inside `...HEAD` has no whole range and warns.
 */
function resolveBase(root, label) {
  if (typeof label !== 'string' || !label) return { sha: null, warning: 'baseSha is null: the agent label is empty' };
  // HEAD must be followed by space or the end, so a cut `...HEAD…` never counts as whole.
  const m = /(\S+)\.\.\.HEAD(?=\s|$)/.exec(label);
  if (!m) {
    const why = label.endsWith('…')
      ? 'the agent label was cut short by Claude Code, so its range base is not resolved from a prefix'
      : 'the agent label holds no <base>...HEAD range';
    return { sha: null, warning: `baseSha is null: ${why}` };
  }
  const base = m[1];
  if (!/^[0-9a-f]{7,40}$/i.test(base)) {
    return { sha: null, warning: `baseSha is null: the label's base "${base.slice(0, 60)}" is not a commit id (a branch name may have moved since the review)` };
  }
  try {
    const env = { ...process.env };
    delete env.GIT_DIR; delete env.GIT_WORK_TREE; delete env.GIT_INDEX_FILE;
    const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { cwd: root, encoding: 'utf8', env, timeout: 10000 });
    const out = r.status === 0 && typeof r.stdout === 'string' ? r.stdout.trim() : '';
    if (isHex40(out)) return { sha: out.toLowerCase(), warning: null };
  } catch { /* fall through */ }
  return { sha: null, warning: `baseSha is null: git cannot resolve the label's base ${base} to a commit` };
}

/** run id slug: the feature folder current.json names, else the command name. */
function slugFor(root, run) {
  const raw = featureOf(root) || String(run.command || '').replace(/^\//, '') || 'review';
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '-').replace(/^[^A-Za-z0-9]+/, '');
  return cleaned || 'review';
}

/** `<slug>-<12 of headSha>-<floor(W0/1000)>`, the slug cut so the whole id fits the charset. */
function slugRunId(slug, headSha, w0) {
  const tail = `${headSha ? `-${headSha.slice(0, 12)}` : ''}-${Math.floor(w0 / 1000)}`;
  let id = `${slug.slice(0, Math.max(1, 128 - tail.length))}${tail}`;
  if (!isValidRunId(id)) id = `r${tail}`.slice(0, 128);
  return id;
}

/** Stop rows with no start row, of the given prompt ids, inside [lo, hi]: how many agents have no measured interval. */
function strayStops(ledger, sessionId, promptIds, lo, hi) {
  const ids = new Set(promptIds.filter(Boolean));
  if (ids.size === 0) return 0;
  return pairAgents(ledger, sessionId).filter((a) => a.start === null && a.promptId && ids.has(a.promptId) && a.stopRows.some((ms) => ms >= lo && ms <= hi)).length;
}

const strayWarning = (n) => `${n} ledger row${n === 1 ? '' : 's'} of this review's prompt stop${n === 1 ? 's' : ''} with no start row inside its window; ${n === 1 ? 'it has' : 'they have'} no measured interval and ${n === 1 ? 'is' : 'are'} not counted`;

// ---------------------------------------------------------------------------------------------
// finding reviews
// ---------------------------------------------------------------------------------------------

/** One review agent as the review carries it (times in epoch ms; stop null when the ledger has none). */
function reviewAgent(a, role, records) {
  const stat = (records.agentStats && records.agentStats[a.id]) || { why: WHY_UNREADABLE };
  return { id: a.id, type: a.type, role, start: a.start, stop: a.stop ? Math.max(a.stop.ms, a.start) : null, wave: 1, stat };
}

/** How long after a [review-pending] row its review agent may start and still be taken as that review. */
const PENDING_START_MS = 120000;

function codeReviews(root, run, records, win) {
  const out = [];
  const pending = readPendingRows(root);
  const agents = pairAgents(records.ledger, run.session_id);
  const claimed = new Set();
  const claimedRows = new Set();
  const build = (a, headSha, label, extraWarnings, recordedBase = null) => {
    const warnings = [...extraWarnings];
    const stopMs = Math.max(a.stop.ms, a.start);
    if (!headSha) warnings.push('headSha is null: no [review-pending] /code-review row of discovered.jsonl lies between the run start and the agent stop');
    // The base the review was dispatched with (full id, recorded in its pending row) is exact; the label is the fallback.
    const base = recordedBase ? { sha: recordedBase, warning: null } : resolveBase(root, label);
    if (base.warning) warnings.push(base.warning);
    const stray = strayStops(records.ledger, run.session_id, [a.promptId], a.start, stopMs);
    if (stray > 0) warnings.push(strayWarning(stray));
    claimed.add(a.id);
    out.push({
      kind: 'code-review', slug: slugFor(root, run), pr: null, round: 1, headSha, baseSha: base.sha, warnings,
      startMs: a.start, endMs: stopMs, calls: [], agents: [reviewAgent(a, 'reviewer', records)], verdictCall: null,
    });
  };
  // Labelled path: the agent's own stop label names it a review.
  const found = agents
    .filter((a) => a.start !== null && win.has(a.start) && a.stop && typeof a.stop.label === 'string' && a.stop.label.startsWith('/code-review'))
    .sort((x, y) => x.start - y.start);
  for (const a of found) {
    const stopMs = Math.max(a.stop.ms, a.start);
    const inRange = pending.filter((p) => p.ms >= win.start && p.ms <= stopMs && !claimedRows.has(p));
    // Its own row is written before the review starts: prefer the latest row at or before the start, so a
    // later review's row (closer in time while this one still runs) is left for that review.
    const before = inRange.filter((p) => p.ms <= a.start);
    const near = (before.length ? before : inRange).sort((x, y) => Math.abs(x.ms - a.start) - Math.abs(y.ms - a.start) || x.ms - y.ms)[0];
    if (near) claimedRows.add(near);
    build(a, near ? near.head : null, a.stop.label, [], near ? near.base : null);
  }
  // Pending-row path: a workflow agent's label can be missing, so the review is the FIRST agent of this
  // session to start after the row (never a later one: a nested child or a later workflow agent starts after it).
  const rows = pending.filter((p) => win.has(p.ms)).sort((x, y) => x.ms - y.ms);
  rows.forEach((p, i) => {
    if (claimedRows.has(p)) return;
    const next = i + 1 < rows.length ? rows[i + 1].ms : Infinity;
    const first = agents
      .filter((a) => a.start !== null && win.has(a.start) && !claimed.has(a.id) && a.start >= p.ms && a.start < next && a.start - p.ms <= PENDING_START_MS)
      .sort((x, y) => x.start - y.start)[0];
    if (!first || !first.stop) return;
    const label = first.stop.label;
    if (label && (typeof label !== 'string' || !label.startsWith('/code-review'))) return;
    // A review that started just BEFORE its row (the row recorded with or after the Skill call) is still running
    // when its own nested child starts, and that child is then the first agent after the row: ambiguous, take nothing.
    const parent = agents.some((a) => a.id !== first.id && !claimed.has(a.id) && a.start !== null && a.start < p.ms
      && p.ms - a.start <= PENDING_START_MS && (!a.stop || a.stop.ms > first.start)
      && (!a.stop || !a.stop.label || (typeof a.stop.label === 'string' && a.stop.label.startsWith('/code-review'))));
    if (parent) return;
    build(first, p.head, label, [], p.base);
  });
  return out.sort((x, y) => x.startMs - y.startMs);
}

/** Collect-findings / fix-findings steps of a snapshot, grouped by the repeat or loop body they sit in. */
function findingContainers(state) {
  const out = [];
  const consider = (list) => {
    const collects = list.filter((s) => s && s.primitive === 'collect-findings');
    const fix = list.find((s) => s && s.primitive === 'fix-findings') || null;
    for (const c of collects) out.push({ collect: c.id, fix: fix ? fix.id : null });
  };
  for (const step of state.steps) {
    if (!step || typeof step !== 'object') continue;
    if (step.repeat && Array.isArray(step.body)) consider(step.body);
    else {
      consider([step]);
      if (step.loop && Array.isArray(step.loop.body)) consider(step.loop.body);
    }
  }
  return out;
}

function shipRounds(root, run, records, win, claimedIds = new Set()) {
  const out = [];
  for (const { state } of readShipRecords(root)) {
    const calls = (Array.isArray(state.calls) ? state.calls : []).filter((c) => c && typeof c.step === 'string'
      && Number.isInteger(c.startedAt) && Number.isInteger(c.endedAt) && (c.call === 'next' || c.call === 'record') && win.has(c.startedAt));
    if (calls.length === 0) continue;
    const results = Array.isArray(state.results) ? state.results : [];
    const prStep = (() => {
      const walk = (list) => { for (const s of list) { if (s && s.primitive === 'open-pr') return s.id; if (s && Array.isArray(s.body)) { const r = walk(s.body); if (r) return r; } } return null; };
      return walk(state.steps);
    })();
    let pr = null;
    for (const r of results) {
      if (r && r.step === prStep && r.data && Number.isInteger(r.data.pr) && r.data.pr > 0) pr = r.data.pr;
    }
    for (const { collect, fix } of findingContainers(state)) {
      const passes = [...new Set(calls.filter((c) => c.step === collect).map((c) => c.pass))].filter(Number.isInteger).sort((a, b) => a - b);
      for (const p of passes) {
        const inRound = calls.filter((c) => c.pass === p && (c.step === collect || c.step === fix));
        if (!inRound.some((c) => c.call === 'record')) continue; // no measured end
        // A step handed out and not yet recorded (the run closed mid-round): the round has no measured end.
        const lastOf = (step) => inRound.filter((c) => c.step === step).reduce((b, c) => (b === null || c.startedAt >= b.startedAt ? c : b), null);
        if ([collect, fix].some((step) => { const l = step ? lastOf(step) : null; return l !== null && l.call === 'next'; })) continue;
        const startMs = Math.min(...inRound.map((c) => c.startedAt));
        const endMs = Math.max(...inRound.map((c) => c.endedAt));
        const windowOf = (step) => {
          const own = inRound.filter((c) => c.step === step);
          return own.length ? { lo: Math.min(...own.map((c) => c.startedAt)), hi: Math.max(...own.map((c) => c.endedAt)) } : null;
        };
        const cw = windowOf(collect);
        const fw = fix ? windowOf(fix) : null;
        const warnings = [];
        let headSha = null;
        for (const r of results) {
          if (r && r.step === collect && r.pass === p && r.data && isHex40(r.data.judgedHead)) headSha = r.data.judgedHead.toLowerCase();
        }
        if (!headSha) warnings.push('headSha is null: the round\'s collect-findings result records no judgedHead');
        const agents = [];
        for (const a of pairAgents(records.ledger, run.session_id).sort((x, y) => (x.start || 0) - (y.start || 0))) {
          if (a.type !== 'code-reviewer' || a.start === null || claimedIds.has(a.id)) continue;
          if (a.stop && typeof a.stop.label === 'string' && a.stop.label.startsWith('/code-review')) continue;
          const role = cw && a.start >= cw.lo && a.start <= cw.hi ? 'verifier' : fw && a.start >= fw.lo && a.start <= fw.hi ? 'reviewer' : null;
          if (!role) continue;
          if (!a.stop) warnings.push(`agent ${a.type}-${a.id} has no stop row: its span is unfinished and it is measured to the end of the round`);
          agents.push(reviewAgent(a, role, records));
        }
        const stray = strayStops(records.ledger, run.session_id, pairAgents(records.ledger, run.session_id).filter((a) => agents.some((g) => g.id === a.id)).map((a) => a.promptId), startMs, endMs);
        if (stray > 0) warnings.push(strayWarning(stray));
        const records2 = inRound.filter((c) => c.call === 'record');
        const verdictCall = records2.reduce((best, c) => (best === null || c.endedAt >= best.endedAt ? c : best), null);
        out.push({
          kind: 'ship-round', slug: slugFor(root, run), pr, round: p, headSha, baseSha: null, warnings,
          startMs, endMs, calls: inRound.map((c) => ({ startedAt: c.startedAt, endedAt: c.endedAt })), agents, verdictCall,
        });
      }
    }
  }
  return out.sort((a, b) => a.startMs - b.startMs || a.round - b.round);
}

/**
 * The reviews a closed run held, as review descriptors (see buildReviewRun). Reads the project's
 * discovered.jsonl rows and shipped.json records, and resolves a label's base through git. Never throws.
 * @param {string} root
 * @param {object} run {run_id, command, session_id, started_at, ended_at, outcome}
 * @param {object} records as run-trace-writer collect() builds them ({ledger, agentStats, ...})
 */
function findReviews(root, run, records) {
  try {
    if (!root || !run) return [];
    const rec = records && typeof records === 'object' ? records : {};
    const lo = toMs(run.started_at);
    const hi = toMs(run.ended_at);
    if (!Number.isFinite(lo)) return [];
    const win = { start: lo, has: (ms) => Number.isFinite(ms) && ms >= lo && (!Number.isFinite(hi) || ms <= hi) };
    const reviews = codeReviews(root, run, rec, win);
    // The run log records the command as typed: `/ship-build`, or plugin-namespaced `/<plugin>:ship-build`.
    if (/^\/?(?:[A-Za-z0-9_.-]+:)?ship-build$/.test(String(run.command || ''))) reviews.push(...shipRounds(root, run, rec, win, new Set(reviews.flatMap((r) => r.agents.map((g) => g.id)))));
    return reviews;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------------------------
// building
// ---------------------------------------------------------------------------------------------

/**
 * Pure. One review descriptor -> `{runId, finalJson, traceLines}`.
 * finalJson is the answer object in Sunstone's light-mode key order; traceLines are JSONL lines.
 */
function buildReviewRun(review) {
  const agents = review.agents.map((a) => ({ ...a }));
  const reviewers = agents.filter((a) => a.role === 'reviewer');
  const verifiers = agents.filter((a) => a.role === 'verifier');
  const dispatchRounds = numberWaves(reviewers) + numberWaves(verifiers);
  const w0 = review.startMs;
  const endAt = review.endMs;

  const runId = review.pr !== null && review.pr !== undefined
    ? `pr${review.pr}${review.headSha ? `-${review.headSha.slice(0, 12)}` : ''}-${Math.floor(w0 / 1000)}`
    : slugRunId(review.slug, review.headSha, w0);

  const metrics = computeMetrics({ wallStart: w0, endAt, calls: review.calls, agents, dispatchRounds });
  const finalJson = {
    ok: true,
    status: 'DONE',
    runId,
    headSha: review.headSha || null,
    baseSha: review.baseSha || null,
    prState: null,
    mode: null,
    tier: null,
    depth: null,
    gate: null,
    reviewStatus: null,
    ledger: null,
    carry: null,
    votes: null,
    security: null,
    coverage: null,
    notReviewed: null,
    approvals: null,
    protection: null,
    precheck: null,
    unavailable: null,
    warnings: [...review.warnings],
    reducedReview: null,
    statePath: null,
    metrics,
  };

  // The review trace: every span's parent_id null, as in Sunstone's captured review trace.
  const spans = [];
  const mk = (o) => { const s = { id: crypto.randomBytes(6).toString('hex'), status: 'ok', ...o }; spans.push(s); return s; };
  mk({
    name: 'review', kind: 'phase', start: w0, end: endAt,
    startAttrs: { ...(review.pr !== null && review.pr !== undefined ? { pr: review.pr } : {}), round: review.round, ...(review.headSha ? { headSha: review.headSha } : {}) },
    endAttrs: { phase: 'done' },
  });
  for (const a of [...agents].sort((x, y) => x.start - y.start)) {
    mk({
      name: `review.${a.role}`, kind: 'agent', start: a.start, end: a.stop,
      startAttrs: { agent: `${a.type || 'agent'}-${a.id}`, role: a.role, round: review.round, wave: a.wave },
      endAttrs: a.stop === null ? null : {
        state: 'arrived',
        last_message_ts: a.stat.measure && a.stat.measure.last_message_ts ? a.stat.measure.last_message_ts : iso(a.stop),
        ...sunstoneFigures(a.stat.measure || null, a.stat.why || WHY_NO_PATH),
      },
    });
  }
  if (review.verdictCall) {
    mk({
      name: 'review.verdict', kind: 'phase', start: review.verdictCall.startedAt, end: Math.max(review.verdictCall.startedAt, review.verdictCall.endedAt),
      startAttrs: { round: review.round, ...(review.headSha ? { headSha: review.headSha } : {}) }, endAttrs: {},
    });
  }
  const events = [];
  spans.forEach((s, i) => {
    events.push({ ms: s.start, rank: 0, seq: i, s, end: false });
    if (s.end !== null && s.endAttrs !== null) events.push({ ms: s.end, rank: 1, seq: -i, s, end: true });
  });
  events.sort((x, y) => x.ms - y.ms || x.rank - y.rank || x.seq - y.seq);
  const pid = process.pid;
  const traceLines = events.map(({ s, end }) => (end
    ? JSON.stringify({ type: 'span_end', run_id: runId, span_id: s.id, end_ts: iso(s.end), mono_ms: s.end, status: s.status, attrs: s.endAttrs })
    : JSON.stringify({ type: 'span_start', run_id: runId, span_id: s.id, parent_id: null, name: s.name, kind: s.kind, start_ts: iso(s.start), mono_ms: s.start, attrs: s.startAttrs, pid })));
  return { runId, finalJson, traceLines };
}

/**
 * Gated write of every review run the closed run held. One review run per run id: an existing
 * final.json or trace is left alone, so a second call changes no byte. The trace is written before
 * final.json, so a crash between them is repaired by the next call.
 * @returns {{written: string[], skipped: string[], reason?: string}} paths written; never throws
 */
function writeReviewRuns(root, run, records) {
  const result = { written: [], skipped: [] };
  try {
    if (!root || !run) return { ...result, reason: 'no root or run' };
    if (!sunstoneEnabled(root)) return { ...result, reason: 'sunstoneMetrics is off' };
    const reviews = findReviews(root, run, records);
    for (const review of reviews) {
      try {
        const built = buildReviewRun(review);
        if (!isValidRunId(built.runId)) { result.skipped.push(`${built.runId}: invalid run id`); continue; }
        const finalRel = path.join(RUN_DIR, built.runId, 'final.json');
        const traceRel = path.join(TRACE_DIR, `trace-${built.runId}.jsonl`);
        if (!fs.existsSync(path.resolve(root, traceRel)) && built.traceLines.length > 0) {
          const made = ensureStateDir(root, TRACE_DIR);
          // Create-only, so two writers racing on one run id never append two traces into one file.
          const w = made.written === false ? made : writeOnce(root, traceRel, `${built.traceLines.join('\n')}\n`, { mode: 0o666 });
          if (w.written) result.written.push(w.path); else result.skipped.push(`${traceRel}: ${w.reason}`);
        }
        if (fs.existsSync(path.resolve(root, finalRel))) { result.skipped.push(`${finalRel}: exists`); continue; }
        writeOnce(root, IGNORE_FILE, '*\n');
        const w = writeAtomic(root, finalRel, `${JSON.stringify(built.finalJson, null, 2)}\n`, 0o600);
        if (w.written) result.written.push(w.path); else result.skipped.push(`${finalRel}: ${w.reason}`);
      } catch (e) {
        result.skipped.push(String((e && e.message) || e));
      }
    }
    return result;
  } catch (e) {
    return { ...result, reason: String((e && e.message) || e) };
  }
}

module.exports = {
  ORCHESTRATOR_TURNS_BASIS, computeMetrics, findReviews, buildReviewRun, writeReviewRuns, isValidRunId,
};
