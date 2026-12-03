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
 * This file is ported from these Sunstone files at commit c9a147fe, and it was modified
 * here (the module keeps only the read side; the run-id check and the trace path are
 * inlined; the CLI is the `trace summarize` branch of toolchain-cli):
 *   packages/development/lib/run-trace.js
 *   packages/development/lib/toolchain/run-id.js
 *   packages/development/lib/toolchain-cli.js
 */
'use strict';

/**
 * run-trace-summary: summarise one run's span trace,
 * `<project>/.ensemble/state/toolchain/trace-<runId>.jsonl`.
 *
 * Usage: run-trace-summary --run-id <id> [--project-root <dir>] [--json | --brief]
 *
 * Output and exit codes are Sunstone's `toolchain-cli trace summarize`: a failure prints
 * `trace: unavailable (<reason>)` on stderr and exits 1, or with --json / --brief prints
 * `{"trace":"unavailable","reason":...}` on stdout and --brief exits 0.
 */

const fs = require('fs');
const path = require('path');

const MONO_WALL_SLACK_MS = 5000;
const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

function isValidRunId(runId) {
  return typeof runId === 'string' && RUN_ID_PATTERN.test(runId);
}

function invalidRunIdMessage(runId) {
  return (
    `runId ${JSON.stringify(typeof runId === 'string' ? runId : String(runId))} is invalid: ` +
    'run ids must start with a letter or digit and contain only letters, digits, "_" or "-" ' +
    '(1-128 characters; no dots, no path separators, no control characters)'
  );
}

function stateDir(projectRoot) {
  return path.join(projectRoot, '.ensemble', 'state', 'toolchain');
}

/** @returns {string} absolute path of `trace-<runId>.jsonl`; throws on an invalid run id. */
function tracePath(projectRoot, runId) {
  if (!isValidRunId(runId)) throw new Error(`trace: ${invalidRunIdMessage(runId)}`);
  return path.join(stateDir(projectRoot), `trace-${runId}.jsonl`);
}

function parseTs(ts) {
  if (typeof ts !== 'string') return NaN;
  return Date.parse(ts);
}

/**
 * Read and materialize a trace file. Throws if the file cannot be read. Malformed lines
 * (for example a partial last line after SIGKILL) are skipped with a warning, never fatal.
 *
 * @returns {{spans: object[], lastTs: string|null, warnings: string[]}}
 */
function readTrace(file) {
  const text = fs.readFileSync(file, 'utf8');
  const warnings = [];
  const byId = new Map();
  const order = [];
  let lastMs = -Infinity;
  const observe = (ts) => {
    const ms = parseTs(ts);
    if (Number.isFinite(ms) && ms > lastMs) lastMs = ms;
  };

  const lines = text.split('\n');
  lines.forEach((line, idx) => {
    if (line.trim() === '') return;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch (_) {
      warnings.push(`line ${idx + 1}: not valid JSON, skipped`);
      return;
    }
    if (!rec || typeof rec !== 'object' || typeof rec.span_id !== 'string') {
      warnings.push(`line ${idx + 1}: not a span record, skipped`);
      return;
    }
    if (rec.type === 'span_start') {
      if (!Number.isFinite(parseTs(rec.start_ts))) {
        warnings.push(`line ${idx + 1}: span ${rec.span_id} has an unparseable start_ts, skipped`);
        return;
      }
      if (byId.has(rec.span_id)) {
        warnings.push(`line ${idx + 1}: duplicate span_start for ${rec.span_id}, skipped`);
        return;
      }
      observe(rec.start_ts);
      byId.set(rec.span_id, { start: rec, end: null });
      order.push(rec.span_id);
    } else if (rec.type === 'span_end') {
      const entry = byId.get(rec.span_id);
      if (!entry) {
        warnings.push(`line ${idx + 1}: span_end for unknown span ${rec.span_id}, skipped`);
        return;
      }
      if (entry.end) {
        warnings.push(`line ${idx + 1}: duplicate span_end for ${rec.span_id}, skipped`);
        return;
      }
      if (!Number.isFinite(parseTs(rec.end_ts))) {
        warnings.push(`line ${idx + 1}: span ${rec.span_id} has an unparseable end_ts, treated as unfinished`);
        return;
      }
      observe(rec.end_ts);
      entry.end = rec;
    } else {
      warnings.push(`line ${idx + 1}: unknown record type, skipped`);
    }
  });

  const spans = order.map((id) => {
    const { start, end } = byId.get(id);
    const attrs = { ...(start.attrs && typeof start.attrs === 'object' ? start.attrs : {}) };
    const span = {
      run_id: start.run_id,
      span_id: id,
      parent_id: start.parent_id || null,
      name: start.name,
      kind: start.kind || 'phase',
      start_ts: start.start_ts,
      end_ts: null,
      duration_ms: null,
      status: 'unfinished',
      attrs
    };
    if (!end) return span;
    Object.assign(attrs, end.attrs && typeof end.attrs === 'object' ? end.attrs : {});
    span.end_ts = end.end_ts;
    span.status = typeof end.status === 'string' && end.status ? end.status : 'ok';
    const wall = parseTs(end.end_ts) - parseTs(start.start_ts);
    const mono = Number.isFinite(start.mono_ms) && Number.isFinite(end.mono_ms) ? end.mono_ms - start.mono_ms : NaN;
    let duration;
    if (Number.isFinite(mono) && mono >= 0 && mono <= wall + MONO_WALL_SLACK_MS) {
      duration = mono;
      if (wall < 0) attrs.clock_anomaly = true;
    } else {
      duration = wall;
      if (Number.isFinite(mono) || wall < 0) attrs.clock_anomaly = true;
    }
    if (duration < 0) {
      duration = 0;
      attrs.clock_anomaly = true;
    }
    span.duration_ms = Math.round(duration);
    return span;
  });

  return {
    spans,
    lastTs: Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : null,
    warnings
  };
}

/**
 * @param {object[]|{spans: object[], lastTs?: string|null}} input
 * @param {{path?: string}} [opts]
 * @returns {object|null} summary, or null when there are no spans
 */
function summarize(input, opts = {}) {
  const spans = Array.isArray(input) ? input : (input && input.spans) || [];
  if (spans.length === 0) return null;
  const given = Array.isArray(input) ? null : input.lastTs;

  const rows = spans.map((span, index) => {
    const s = parseTs(span.start_ts);
    const e = span.end_ts ? parseTs(span.end_ts) : NaN;
    return { span, index, s, e, unfinished: !Number.isFinite(e) };
  });
  let maxObserved = Math.max(...rows.map((r) => (Number.isFinite(r.e) ? r.e : r.s)), ...rows.map((r) => r.s));
  const givenMs = given ? parseTs(given) : NaN;
  if (Number.isFinite(givenMs) && givenMs > maxObserved) maxObserved = givenMs;
  const wallStart = Math.min(...rows.map((r) => r.s));
  const wallEnd = maxObserved;
  const wallMs = wallEnd - wallStart;
  for (const r of rows) {
    r.end = r.unfinished ? wallEnd : Math.max(r.s, r.e);
    r.dur = r.unfinished ? Math.max(0, wallEnd - r.s) : r.span.duration_ms != null ? r.span.duration_ms : r.end - r.s;
  }

  const byId = new Map(rows.map((r) => [r.span.span_id, r]));
  const parentOf = (r) => {
    const pid = r.span.parent_id;
    return pid && pid !== r.span.span_id && byId.has(pid) ? byId.get(pid) : null;
  };
  const children = new Map();
  let orphanSpans = 0;
  const top = [];
  for (const r of rows) {
    const parent = parentOf(r);
    if (parent) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(r);
    } else {
      top.push(r);
      if (r.span.parent_id) orphanSpans += 1;
    }
  }
  const byStart = (a, b) => a.s - b.s || a.index - b.index;
  top.sort(byStart);

  // Sweep line over top-level intervals.
  const bounds = [...new Set([wallStart, wallEnd, ...top.flatMap((r) => [r.s, r.end])])].sort((a, b) => a - b);
  const attributed = new Map();
  const gaps = [];
  let covered = 0;
  for (let i = 0; i + 1 < bounds.length; i += 1) {
    const lo = bounds[i];
    const hi = bounds[i + 1];
    const owner = top.find((r) => r.s <= lo && r.end >= hi); // top is start-ordered => earliest-started
    if (owner) {
      covered += hi - lo;
      attributed.set(owner.span.name, (attributed.get(owner.span.name) || 0) + (hi - lo));
    } else {
      const last = gaps[gaps.length - 1];
      if (last && last.end === lo) last.end = hi;
      else gaps.push({ start: lo, end: hi });
    }
  }
  const unaccounted = wallMs - covered;

  const pct = (ms) => (wallMs > 0 ? Math.round((ms / wallMs) * 1000) / 10 : 0);
  const phaseMap = new Map();
  for (const r of top) {
    if (!phaseMap.has(r.span.name)) phaseMap.set(r.span.name, { name: r.span.name, count: 0, max_ms: 0, lower_bound: false });
    const row = phaseMap.get(r.span.name);
    row.count += 1;
    row.max_ms = Math.max(row.max_ms, r.dur);
    if (r.unfinished) row.lower_bound = true;
  }
  const phases = [...phaseMap.values()].map((row) => ({
    name: row.name,
    total_ms: attributed.get(row.name) || 0,
    pct_of_wall: pct(attributed.get(row.name) || 0),
    count: row.count,
    max_ms: row.max_ms,
    lower_bound: row.lower_bound
  }));

  // Inclusive per-name table over ALL spans (nested; not summable).
  const inclMap = new Map();
  for (const r of rows) {
    if (!inclMap.has(r.span.name)) inclMap.set(r.span.name, { name: r.span.name, total_ms: 0, count: 0, max_ms: 0, lower_bound: false });
    const row = inclMap.get(r.span.name);
    row.total_ms += r.dur;
    row.count += 1;
    row.max_ms = Math.max(row.max_ms, r.dur);
    if (r.unfinished) row.lower_bound = true;
  }
  const inclusive = [...inclMap.values()].sort((a, b) => b.total_ms - a.total_ms || a.name.localeCompare(b.name));

  // Human wait: union of human-wait intervals.
  const waits = rows
    .filter((r) => r.span.kind === 'human-wait')
    .map((r) => [r.s, r.end])
    .sort((a, b) => a[0] - b[0]);
  let humanWait = 0;
  let curLo = null;
  let curHi = null;
  for (const [lo, hi] of waits) {
    if (curHi === null || lo > curHi) {
      if (curHi !== null) humanWait += curHi - curLo;
      curLo = lo;
      curHi = hi;
    } else if (hi > curHi) {
      curHi = hi;
    }
  }
  if (curHi !== null) humanWait += curHi - curLo;

  // Critical path: top-level spans in order, each with its heaviest-descendant chain.
  const chainOf = (r, seen = new Set()) => {
    const out = [];
    let cur = r;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const kids = children.get(cur) || [];
      let best = null;
      for (const k of kids) if (!best || k.dur > best.dur || (k.dur === best.dur && byStart(k, best) < 0)) best = k;
      if (!best) break;
      out.push({ name: best.span.name, span_id: best.span.span_id, duration_ms: best.dur, lower_bound: best.unfinished });
      cur = best;
    }
    return out;
  };
  const criticalPath = top.map((r) => ({
    name: r.span.name,
    span_id: r.span.span_id,
    start_ts: r.span.start_ts,
    duration_ms: r.dur,
    lower_bound: r.unfinished,
    status: r.span.status,
    chain: chainOf(r)
  }));

  const topSpans = [...rows]
    .sort((a, b) => b.dur - a.dur || byStart(a, b))
    .slice(0, 5)
    .map((r) => ({
      name: r.span.name,
      span_id: r.span.span_id,
      kind: r.span.kind,
      duration_ms: r.dur,
      lower_bound: r.unfinished,
      status: r.span.status
    }));

  // Slowest subagent per round (nearest `round` ancestor).
  const perRound = new Map();
  for (const r of rows) {
    if (r.span.name !== 'subagent') continue;
    let anc = parentOf(r);
    const seen = new Set();
    while (anc && anc.span.name !== 'round' && !seen.has(anc)) {
      seen.add(anc);
      anc = parentOf(anc);
    }
    if (!anc || anc.span.name !== 'round') continue;
    const cur = perRound.get(anc);
    if (!cur || r.dur > cur.dur) perRound.set(anc, r);
  }
  const slowest = [...perRound.entries()]
    .sort((a, b) => byStart(a[0], b[0]))
    .map(([round, r]) => ({
      round_span_id: round.span.span_id,
      round: round.span.attrs ? round.span.attrs.round : undefined,
      span_id: r.span.span_id,
      finding_id: r.span.attrs ? r.span.attrs.finding_id : undefined,
      agent: r.span.attrs ? r.span.attrs.agent : undefined,
      duration_ms: r.dur,
      lower_bound: r.unfinished
    }));

  const iso = (ms) => new Date(ms).toISOString();
  return {
    run_id: spans[0].run_id,
    path: opts.path,
    wall_start: iso(wallStart),
    wall_end: iso(wallEnd),
    wall_ms: wallMs,
    phases,
    unaccounted_ms: unaccounted,
    unaccounted_pct: pct(unaccounted),
    largest_gaps: gaps
      .map((g) => ({ start: iso(g.start), end: iso(g.end), ms: g.end - g.start }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 5),
    human_wait_ms: humanWait,
    machine_ms: wallMs - humanWait,
    span_count: rows.length,
    unfinished: rows.filter((r) => r.unfinished).length,
    orphan_spans: orphanSpans,
    clock_anomalies: rows.filter((r) => r.span.attrs && r.span.attrs.clock_anomaly).length,
    inclusive,
    critical_path: criticalPath,
    top_spans: topSpans,
    slowest_subagent_per_round: slowest
  };
}

/**
 * The compact object embedded in pr-merge's final report as `trace_summary` and printed by
 * `trace summarize --brief`.
 */
function briefSummary(summary, { path: p } = {}) {
  const phases = {};
  for (const row of summary.phases) phases[row.name] = row.total_ms;
  return {
    path: p !== undefined ? p : summary.path,
    wall_ms: summary.wall_ms,
    phases,
    unaccounted_ms: summary.unaccounted_ms,
    human_wait_ms: summary.human_wait_ms,
    machine_ms: summary.machine_ms,
    unfinished: summary.unfinished
  };
}

function fmtMs(ms) {
  if (ms === null || ms === undefined) return '-';
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}m${String(Math.round(s - m * 60)).padStart(2, '0')}s`;
}

function table(header, body) {
  const all = [header, ...body];
  const widths = header.map((_, i) => Math.max(...all.map((row) => String(row[i]).length)));
  return all.map((row) => row.map((c, i) => (i === 0 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]))).join('  ')).join('\n');
}

/** Human-readable text report for a `summarize()` result. */
function formatSummary(s) {
  const lb = (flag) => (flag ? ' (lower bound)' : '');
  const out = [];
  out.push(`Trace ${s.run_id}${s.path ? ` (${s.path})` : ''}`);
  out.push(`Wall: ${fmtMs(s.wall_ms)} (${s.wall_start} .. ${s.wall_end}); spans=${s.span_count} unfinished=${s.unfinished} orphans=${s.orphan_spans} clock_anomalies=${s.clock_anomalies}`);
  out.push(`Human wait: ${fmtMs(s.human_wait_ms)}  Machine: ${fmtMs(s.machine_ms)}`);
  out.push('');
  out.push('Phases (top-level spans; sweep-line partition, sums to wall with unaccounted):');
  const body = s.phases.map((p) => [p.name + (p.lower_bound ? '*' : ''), fmtMs(p.total_ms), `${p.pct_of_wall}%`, p.count, fmtMs(p.max_ms)]);
  body.push(['(unaccounted)', fmtMs(s.unaccounted_ms), `${s.unaccounted_pct}%`, '', '']);
  out.push(table(['phase', 'total', '% wall', 'count', 'max'], body));
  if (s.phases.some((p) => p.lower_bound)) out.push('* contains an unfinished span: lower bound');
  if (s.largest_gaps.length) {
    out.push('');
    out.push('Largest gaps (no top-level span running):');
    for (const g of s.largest_gaps) out.push(`  ${fmtMs(g.ms)}  ${g.start} .. ${g.end}`);
  }
  out.push('');
  out.push('Critical path:');
  for (const c of s.critical_path) {
    const chain = c.chain.map((k) => `${k.name}(${fmtMs(k.duration_ms)}${lb(k.lower_bound)})`).join(' > ');
    out.push(`  ${c.name} ${fmtMs(c.duration_ms)}${lb(c.lower_bound)}${chain ? '  >  ' + chain : ''}`);
  }
  out.push('');
  out.push('Top 5 longest spans:');
  for (const t of s.top_spans) out.push(`  ${fmtMs(t.duration_ms).padStart(8)}  ${t.name} [${t.kind}] ${t.status}${lb(t.lower_bound)}`);
  if (s.slowest_subagent_per_round.length) {
    out.push('');
    out.push('Slowest subagent per round:');
    for (const r of s.slowest_subagent_per_round) {
      out.push(`  round ${r.round === undefined ? r.round_span_id : r.round}: ${r.finding_id || r.span_id} (${r.agent || 'unknown agent'}) ${fmtMs(r.duration_ms)}${lb(r.lower_bound)}`);
    }
  }
  out.push('');
  out.push('Inclusive per-name totals (ALL spans; nested spans overlap, NOT summable):');
  out.push(
    table(
      ['name', 'total', 'count', 'max'],
      s.inclusive.map((r) => [r.name + (r.lower_bound ? '*' : ''), fmtMs(r.total_ms), r.count, fmtMs(r.max_ms)])
    )
  );
  return out.join('\n');
}

const USAGE = 'Usage: run-trace-summary --run-id <id> [--project-root <dir>] [--json | --brief]';

function parseArgs(argv) {
  // --json is read from the whole argv, as Sunstone does, so a parse error still prints JSON.
  const opts = { json: argv.includes('--json'), brief: false, runId: undefined, projectRoot: undefined, help: false, error: null };
  for (let i = 0; i < argv.length && !opts.error; i += 1) {
    const token = argv[i];
    if (token === '--json') continue;
    else if (token === '--brief') opts.brief = true;
    else if (token === '-h' || token === '--help') opts.help = true;
    else if (token === '--run-id' || token === '--project-root') {
      const value = argv[i + 1];
      const flag = token === '--run-id' ? 'runId' : 'projectRoot';
      if (typeof value !== 'string' || value.startsWith('--') || (flag === 'projectRoot' && value === '')) {
        opts.error = `${token} requires ${flag === 'runId' ? 'a' : 'a path'} value (got ${value === undefined ? 'nothing' : JSON.stringify(value)})`;
      } else if (opts[flag] !== undefined) {
        opts.error = `${token} may be supplied at most once`;
      } else {
        opts[flag] = value;
        i += 1;
      }
    } else {
      opts.error = `Unknown argument: ${token}`;
    }
  }
  return opts;
}

/**
 * The `trace summarize` branch of Sunstone's toolchain-cli. Never throws.
 *
 * @returns {number} the exit code
 */
function run(argv, { cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  const opts = parseArgs(argv);
  if (opts.help) {
    stdout.write(USAGE + '\n');
    return 0;
  }
  const { json, brief } = opts;
  const fail = (reason) => {
    if (json || brief) stdout.write(JSON.stringify({ trace: 'unavailable', reason }) + '\n');
    else stderr.write(`trace: unavailable (${reason})\n`);
    return brief ? 0 : 1;
  };
  if (opts.error) return fail(opts.error);
  if (opts.runId === undefined) return fail('--run-id is required');
  const projectRoot = opts.projectRoot !== undefined ? path.resolve(opts.projectRoot) : cwd;
  let file;
  try {
    file = tracePath(projectRoot, opts.runId);
  } catch (error) {
    return fail(error.message.replace(/^trace: /, ''));
  }
  let read;
  try {
    read = readTrace(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      let why = 'no span was recorded';
      try {
        fs.accessSync(path.dirname(file), fs.constants.W_OK);
      } catch (accessError) {
        why = `the trace dir is not writable (${accessError.code || accessError.message})`;
      }
      return fail(`cannot read ${file} (ENOENT): ${why}`);
    }
    return fail(`cannot read ${file}: ${error.code || error.message}`);
  }
  const summary = summarize(read, { path: file });
  if (!summary) return fail(`no spans recorded in ${file}`);
  summary.warnings = read.warnings;
  if (brief) stdout.write(JSON.stringify(briefSummary(summary, { path: file })) + '\n');
  else if (json) stdout.write(JSON.stringify(summary) + '\n');
  else stdout.write(formatSummary(summary) + '\n');
  return 0;
}

if (require.main === module) {
  process.exitCode = run(process.argv.slice(2));
}

module.exports = { tracePath, readTrace, summarize, briefSummary, formatSummary, run };
