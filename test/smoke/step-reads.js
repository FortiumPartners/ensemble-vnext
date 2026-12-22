#!/usr/bin/env node
'use strict';

/**
 * step-reads.js: list the step files a lead session read, in order, and check each default-path
 * file of a plain /implement-trd run was read before the action its step starts with.
 *
 * Usage: node test/smoke/step-reads.js <lead-transcript.jsonl> [--json]
 * Exit 0: nothing missing, nothing out of order. Exit 1: otherwise. Exit 2: bad input.
 *
 * Only the lead's own tool calls count (a record with isSidechain true is a subagent's).
 * A read is the Read tool, or a whole-file shell cat (listed apart, never failed: rule 1 of the
 * command says Read only, and the 4.17.20 measurement counted both). A Read counts only when it
 * starts at the top and either has no `limit` or is carried on by a later `offset` Read of the same
 * file: a peek at a few lines is not a read.
 */

const fs = require('fs');

const PREFIX = 'implement-trd-';
const DEFAULT_PATH = [
  '1-preflight', '2-state-check', '6-state', '3-parse', '3-delegation', '3-derive',
  '3-environment', '4-phase-loop', '5-checkpoint', '10-stuck-errors', '7-review-audit',
  '8-verify-intro', '8-verify', '9-completion',
];
const BEFORE_PHASE_LOOP = ['1-preflight', '2-state-check', '6-state', '3-parse', '3-delegation', '3-derive', '3-environment'];

const STEP_FILE = /contracts\/(implement-trd-[\w-]+)\.md/g;

/** The lead's tool calls and banner text, in order: [{i, kind, tool, ...}]. */
function events(jsonlText) {
  const out = [];
  const failed = new Set(); // tool_use ids whose result is an error: that call read nothing
  let i = 0;
  for (const line of jsonlText.split('\n')) {
    if (!line.startsWith('{')) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    if (rec.isSidechain) continue;
    const content = rec.message && rec.message.content;
    if (!Array.isArray(content)) continue;
    if (rec.type === 'user') {
      for (const block of content) {
        if (block.type === 'tool_result' && block.is_error) failed.add(block.tool_use_id);
      }
    }
    if (rec.type !== 'assistant') continue;
    for (const block of content) {
      if (block.type === 'text' && /COMMAND (COMPLETE|STUCK): \/implement-trd/.test(block.text || '')) {
        out.push({ i: i++, kind: 'banner' });
      } else if (block.type === 'tool_use') {
        out.push({ i: i++, kind: 'tool', tool: block.name, input: block.input || {}, id: block.id });
      }
    }
  }
  return out.filter((e) => !(e.kind === 'tool' && failed.has(e.id)));
}

/** [{file, tool: 'Read'|'cat', i}] for every step file the lead opened, in order. */
function stepReads(jsonlText) {
  const reads = [];
  for (const e of events(jsonlText)) {
    if (e.kind !== 'tool') continue;
    if (e.tool === 'Read' && typeof e.input.file_path === 'string') {
      const m = /contracts\/(implement-trd-[\w-]+)\.md$/.exec(e.input.file_path);
      if (m) {
        const { offset, limit } = e.input;
        reads.push({ file: m[1].slice(PREFIX.length), tool: 'Read', i: e.i, offset, limit });
      }
    } else if (e.tool === 'Bash' && typeof e.input.command === 'string') {
      const cmd = e.input.command.trim();
      // a whole-file cat only: not head, sed, grep, or a pipe into one
      if (/^cat\s/.test(cmd) && !/[|<>]/.test(cmd.replace(/\s2>&1/, ''))) {
        for (const m of cmd.matchAll(STEP_FILE)) reads.push({ file: m[1].slice(PREFIX.length), tool: 'cat', i: e.i });
      }
    }
  }
  const carriedOn = (r) => reads.some((o) => o.file === r.file && o.i > r.i && o.offset > 1);
  return reads
    .filter((r) => !(r.offset > 1) && (r.limit === undefined || carriedOn(r)))
    .map(({ file, tool, i }) => ({ file, tool, i }));
}

// Opening one feature's implement.json, or loading it through the library: the state check's first
// action (Step 2.3). Not matched: writing its path into current.json, implement-start.js (which
// only writes the file), and a `.trd-state/*/` glob, which is Step 1.2's search for a TRD.
const STATE_LOAD = [
  /\b(?:cat|head|tail|less|jq|sed|grep)\b[^\n;|&<>]*\s["']?[^\s;|&<>*]*implement\.json\b/,
  /\brequire\([^)\n]*implement-state/,
  /\b(?:require|readFileSync)\(\s*["'`][^"'`*\n]*implement\.json/,
];
const loadsState = (e) =>
  e.kind === 'tool' &&
  ((e.tool === 'Read' && /\/implement\.json$/.test(e.input.file_path || '')) ||
    (e.tool === 'Bash' && STATE_LOAD.some((re) => re.test(e.input.command || ''))));

const isWorkflow = (e, name) =>
  e.kind === 'tool' && e.tool === 'Workflow' && (e.input.name === name || String(e.input.script || '').includes(name));
const isBash = (e, re) => e.kind === 'tool' && e.tool === 'Bash' && re.test(e.input.command || '');
const isSkill = (e, re) => e.kind === 'tool' && e.tool === 'Skill' && re.test((e.input.skill || '') + ' ' + (e.input.args || ''));

// Each step's own first action. A script is matched where it is run or required, not where it is
// only searched or printed.
const START = /\bnode\s+[^\n;|&]*implement-start\.js/;
const PARSE = /\brequire\([^)\n]*trd-parser|\bparseTrd\s*\(/;
const BRIEF_WRITE = /\bmkdir\b[^\n;|&]*\bbriefs\b|>\s*["']?[^\s;|&<>]*\bbriefs\//;
const DERIVE = /\bnode\s+[^\n;|&]*(?:spec-scope\.js|verification-runs\.js\s+check)/;
const ENVIRONMENT = /\bnode\s+[^\n;|&]*owner-rules\.js\s+resolve/;
const DISPATCHED = /\bmarkDispatched\s*\(/;
const CHECKPOINT = /\bnode\s+[^\n;|&]*sunstone-reqs\.js\s+gate|\bgit\s+(?:-C\s+\S+\s+)?(?:add\s+-A\s+--\s+\.|commit\b)/;
const REVIEW_PENDING = /\.record\([^]*\[review-pending\]/;
const AUDIT_RECORDED = /\.audit\s*=[^=]/;
const VERIFY = /\bnode\s+[^\n;|&]*(?:verification-runs\.js\s+(?:check|start|request)|functional-verification\.js\s+(?:read-coverage-floor|read-blocking-policy|verification-digest|preclassify))/;
const COMPLETION = /\bnode\s+[^\n;|&]*(?:record-files\.js\s+commit-notes|functional-verification\.js\s+read-outcome)|\bgit\s+(?:-C\s+\S+\s+)?push\s+(?:-u\s+)?origin\b/;

/** The marker action each default-path file must precede: [{file, label, at}] (at: event index or null). */
function markers(evs, reads) {
  const first = (pred) => { const e = evs.find(pred); return e ? e.i : null; };
  const phaseLoopRead = reads.find((r) => r.file === '4-phase-loop');
  const phaseCall = first((e) => isWorkflow(e, 'implement-phase'));
  // Steps 3 to 7 run some of Step 8's helpers too (the run-limit check in 3.6), so Step 8's own
  // first action is looked for only after Step 7.3 records its audit result.
  const audited = first((e) => isBash(e, AUDIT_RECORDED));
  const verifyStart = first((e) => isWorkflow(e, 'verify-functional') || (audited !== null && e.i > audited && isBash(e, VERIFY)));
  const list = [];
  const add = (files, label, at) => { for (const file of files) list.push({ file, label, at }); };
  add(['1-preflight'], 'implement-start.js run', first((e) => isBash(e, START)));
  // The state check validates against the 6-state schema, so both come before the first load.
  add(['2-state-check', '6-state'], 'first load of implement.json', first(loadsState));
  add(['3-parse'], 'parseTrd call', first((e) => isBash(e, PARSE)));
  add(['3-delegation'], 'first brief written', first((e) =>
    isBash(e, BRIEF_WRITE) || (e.kind === 'tool' && /^(Write|Edit)$/.test(e.tool) && /\/briefs\//.test(e.input.file_path || ''))));
  add(['3-derive'], 'first success-definition derive action', first((e) =>
    isBash(e, DERIVE) || (e.kind === 'tool' && /^(Agent|Task)$/.test(e.tool) && /success definition/i.test(e.input.description || ''))));
  add(['3-environment'], 'owner-rules.js resolve', first((e) => isBash(e, ENVIRONMENT)));
  add(BEFORE_PHASE_LOOP, 'first read of 4-phase-loop', phaseLoopRead ? phaseLoopRead.i : null);
  add(['4-phase-loop'], 'first phase dispatch', first((e) => isBash(e, DISPATCHED) || isWorkflow(e, 'implement-phase')));
  // Due when Step 4 starts (the command's step index); a passing run takes no action of its own here.
  add(['10-stuck-errors'], 'first implement-phase Workflow', phaseCall);
  add(['5-checkpoint'], 'first phase checkpoint action', first((e) => isBash(e, CHECKPOINT)));
  add(['7-review-audit'], 'first review or audit action', first((e) => isBash(e, REVIEW_PENDING) || isSkill(e, /code-review|audit-build/)));
  add(['8-verify-intro', '8-verify'], 'first verification action', verifyStart);
  add(['9-completion'], 'first completion action', first((e) =>
    e.kind === 'banner' || isBash(e, COMPLETION) || isSkill(e, /--close-deferred/)));
  return list;
}

/** {reads, cat, missing, outOfOrder, unchecked, ok} for one transcript. */
function check(jsonlText) {
  const evs = events(jsonlText);
  const reads = stepReads(jsonlText);
  const firstRead = new Map();
  for (const r of reads) if (!firstRead.has(r.file)) firstRead.set(r.file, r);
  const missing = DEFAULT_PATH.filter((f) => !firstRead.has(f));
  const outOfOrder = [];
  const unchecked = []; // the marker action never happened, so that order was not checked
  for (const m of markers(evs, reads)) {
    if (m.at === null) unchecked.push({ file: m.file, before: m.label });
    const r = firstRead.get(m.file);
    if (!r || m.at === null) continue; // a missing read is reported above; a marker that never happened has nothing to precede
    if (r.i > m.at) outOfOrder.push({ file: m.file, before: m.label });
  }
  return {
    reads,
    cat: reads.filter((r) => r.tool === 'cat').map((r) => r.file),
    missing,
    outOfOrder,
    unchecked,
    ok: missing.length === 0 && outOfOrder.length === 0,
  };
}

function main(argv) {
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) { console.error('usage: step-reads.js <lead-transcript.jsonl> [--json]'); return 2; }
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { console.error('cannot read ' + file + ': ' + e.code); return 2; }
  const res = check(text);
  if (argv.includes('--json')) { console.log(JSON.stringify(res, null, 2)); return res.ok ? 0 : 1; }
  console.log('step files read, in order:');
  for (const r of res.reads) console.log('  ' + String(r.i).padStart(4) + '  ' + r.tool.padEnd(4) + '  ' + r.file);
  console.log('cat reads (counted as reads, listed apart): ' + (res.cat.join(', ') || 'none'));
  console.log('missing (' + res.missing.length + '): ' + (res.missing.join(', ') || 'none'));
  console.log('out of order (' + res.outOfOrder.length + '): ' + (res.outOfOrder.map((o) => o.file + ' after ' + o.before).join('; ') || 'none'));
  console.log('not checked, action never seen (' + res.unchecked.length + '): ' + (res.unchecked.map((o) => o.file + ' before ' + o.before).join('; ') || 'none'));
  console.log(res.ok ? 'PASS' : 'FAIL');
  return res.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { events, stepReads, check, DEFAULT_PATH };
