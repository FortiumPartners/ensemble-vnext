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
 * This file reproduces the agent-figures FORM of this Sunstone file at commit c9a147fe (the
 * figure names and their order, the short-name patterns, the one-line reason rules), and it was
 * modified here (the figures are measured from the subagent's own transcript instead of being
 * supplied by the omp harness's job status):
 *   packages/development/lib/pr-review-run-support.js:647-716   (STAT_FIGURES, STAT_NAMES, parseAgentStats rules)
 *
 * agent-stats.js - measures one Claude Code subagent transcript and returns Sunstone's agent
 * figures: tool_calls, turns, retries, rate_limits, effort, model, each followed by its
 * `<figure>_reason` when, and only when, the figure is null.
 *
 * measureTranscript(text, {until}) is pure; readTranscript(file) reads one validated path;
 * sunstoneFigures(measure, why) builds the object Sunstone's parseAgentStats accepts unchanged.
 * Failure posture: reached from a detached hook, so nothing exported here throws.
 */
'use strict';

const fs = require('fs');
const path = require('path');

// Sunstone's figure names and order (pr-review-run-support.js:648-651).
const STAT_COUNTS = Object.freeze(['tool_calls', 'turns', 'retries', 'rate_limits']);
const STAT_NAMES = Object.freeze({
  effort: /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/,
  model: /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,99}$/,
});
const STAT_FIGURES = Object.freeze([...STAT_COUNTS, ...Object.keys(STAT_NAMES)]);

const MAX_TRANSCRIPT_BYTES = 64 * 1024 * 1024;

const WHY_UNREADABLE = 'the subagent transcript could not be read';
const WHY_NO_PATH = 'the dispatch ledger recorded no transcript path for this agent';
const WHY_RETRIES = 'Claude Code records no retry count for a subagent';
const WHY_NO_TURN = 'the subagent made no completed API call';
const WHY_NO_FIELD = (f) => `the subagent transcript records no ${f} for its turns`;
const WHY_BAD_NAME = (f) => `the ${f} recorded in the transcript is not a short name Sunstone accepts`;

const SYNTHETIC = '<synthetic>';
const ISO = (ms) => new Date(ms).toISOString();

function untilMs(until) {
  if (typeof until === 'number') return Number.isFinite(until) ? until : Infinity;
  if (typeof until === 'string') { const ms = Date.parse(until); return Number.isFinite(ms) ? ms : Infinity; }
  return Infinity;
}

/**
 * Measures one subagent transcript, over the lines timestamped at or before `until` (ISO string or
 * epoch ms; none = no bound). A real turn is an assistant line that is not an API error and whose
 * model is not `<synthetic>`; one API message is written as several lines sharing message.id.
 * `effort` and `model` are the raw values of the last real turn (null when absent), checked by
 * sunstoneFigures. Returns null when `text` is not a string.
 */
function measureTranscript(text, opts) {
  if (typeof text !== 'string') return null;
  const bound = untilMs(opts && opts.until);
  const turnIds = new Set();
  const toolIds = new Set();
  const rateLimited = new Set();
  let effort = null;
  let model = null;
  let lastTs = null;
  let n = 0;
  // A forked agent's transcript opens with a `fork-context-ref` line and then repeats the
  // parent's message that launched the fork (an assistant line with the Agent tool_use).
  // Lines before the fork's first `user` line are the parent's, not the agent's own work.
  let inherited = false;
  for (const line of text.split('\n')) {
    n += 1;
    if (!line) continue;
    if (line.indexOf('"fork-context-ref"') !== -1 || (inherited && line.indexOf('"user"') !== -1)) {
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      if (r && r.type === 'fork-context-ref') { inherited = true; continue; }
      if (r && r.type === 'user') { inherited = false; continue; }
    }
    if (inherited || line.indexOf('"assistant"') === -1) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    if (!d || d.type !== 'assistant') continue;
    const ms = Date.parse(d.timestamp);
    if (!Number.isFinite(ms) || ms > bound) continue;
    lastTs = ms;
    const m = d.message && typeof d.message === 'object' ? d.message : {};
    if (d.isApiErrorMessage === true) {
      if (d.apiErrorStatus === 429) rateLimited.add(typeof d.uuid === 'string' ? d.uuid : `line:${n}`);
      continue;
    }
    if (m.model === SYNTHETIC) continue;
    turnIds.add(typeof m.id === 'string' ? m.id : typeof d.uuid === 'string' ? d.uuid : `line:${n}`);
    for (const c of Array.isArray(m.content) ? m.content : []) {
      if (c && c.type === 'tool_use' && typeof c.id === 'string') toolIds.add(c.id);
    }
    effort = d.effort === undefined ? null : d.effort;
    model = m.model === undefined ? null : m.model;
  }
  return {
    tool_calls: toolIds.size,
    turns: turnIds.size,
    rate_limits: rateLimited.size,
    effort,
    model,
    last_message_ts: lastTs === null ? null : ISO(lastTs),
  };
}

/**
 * Reads one subagent transcript: an absolute path with no `..` segment, a `subagents` directory in
 * it, a basename `agent-<id>.jsonl`, a regular file (not a link) of at most 64 MiB.
 * @returns {{ok: true, text: string}|{ok: false, reason: string}} never throws
 */
function readTranscript(file) {
  const no = { ok: false, reason: WHY_UNREADABLE };
  try {
    if (typeof file !== 'string' || !file || !path.isAbsolute(file)) return no;
    const parts = file.split(/[\\/]+/);
    if (parts.includes('..')) return no;
    if (!/^agent-[A-Za-z0-9_-]+\.jsonl$/.test(parts[parts.length - 1])) return no;
    if (!parts.slice(0, -1).includes('subagents')) return no;
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.size > MAX_TRANSCRIPT_BYTES) return no;
    return { ok: true, text: fs.readFileSync(file, 'utf8') };
  } catch {
    return no;
  }
}

// A reason is one line: no control character (C0, DEL, C1) and no line or paragraph separator.
// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]');
const oneLine = (s) => (typeof s === 'string' && s.trim() !== '' && s.length <= 300 && !CONTROL.test(s) ? s : WHY_UNREADABLE);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

/**
 * The six figures in Sunstone's order, each `<figure>_reason` directly after its null figure.
 * `measure` null (nothing measured) makes every measured figure null with `why`.
 */
function sunstoneFigures(measure, why) {
  const reason = oneLine(why);
  const out = {};
  const put = (figure, value, because) => {
    out[figure] = value;
    if (value === null) out[`${figure}_reason`] = oneLine(because);
  };
  const m = measure && typeof measure === 'object' ? measure : null;
  const count = (figure) => put(figure, m && isCount(m[figure]) ? m[figure] : null, reason);
  const name = (figure) => {
    if (!m) return put(figure, null, reason);
    const v = m[figure];
    if (!isCount(m.turns) || m.turns === 0) return put(figure, null, WHY_NO_TURN);
    if (v === null || v === undefined) return put(figure, null, WHY_NO_FIELD(figure));
    return put(figure, typeof v === 'string' && STAT_NAMES[figure].test(v) ? v : null, WHY_BAD_NAME(figure));
  };
  count('tool_calls');
  count('turns');
  put('retries', null, WHY_RETRIES);
  count('rate_limits');
  name('effort');
  name('model');
  return out;
}

module.exports = {
  measureTranscript, readTranscript, sunstoneFigures,
  STAT_FIGURES, MAX_TRANSCRIPT_BYTES, WHY_UNREADABLE, WHY_NO_PATH, WHY_RETRIES, WHY_NO_TURN,
};
