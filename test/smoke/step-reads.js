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
 * command says Read only, and the 4.17.20 measurement counted both).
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
      if (m) reads.push({ file: m[1].slice(PREFIX.length), tool: 'Read', i: e.i });
    } else if (e.tool === 'Bash' && typeof e.input.command === 'string') {
      const cmd = e.input.command.trim();
      // a whole-file cat only: not head, sed, grep, or a pipe into one
      if (/^cat\s/.test(cmd) && !/[|<>]/.test(cmd.replace(/\s2>&1/, ''))) {
        for (const m of cmd.matchAll(STEP_FILE)) reads.push({ file: m[1].slice(PREFIX.length), tool: 'cat', i: e.i });
      }
    }
  }
  return reads;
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

/** The marker action each default-path file must precede: [{file, label, at}] (at: event index or null). */
function markers(evs, reads) {
  const first = (pred) => { const e = evs.find(pred); return e ? e.i : null; };
  const phaseLoopRead = reads.find((r) => r.file === '4-phase-loop');
  const verifyCall = first((e) => isWorkflow(e, 'verify-functional'));
  const list = [
    { file: '4-phase-loop', label: 'first implement-phase Workflow', at: first((e) => isWorkflow(e, 'implement-phase')) },
    { file: '5-checkpoint', label: 'first git commit', at: first((e) => e.kind === 'tool' && e.tool === 'Bash' && /\bgit\s+(?:-C\s+\S+\s+)?commit\b/.test(e.input.command || '')) },
    { file: '7-review-audit', label: 'audit-build Skill call', at: first((e) => e.kind === 'tool' && e.tool === 'Skill' && /audit-build/.test(e.input.skill || '')) },
    { file: '8-verify-intro', label: 'verify-functional Workflow', at: verifyCall },
    { file: '8-verify', label: 'verify-functional Workflow', at: verifyCall },
    { file: '9-completion', label: 'COMMAND COMPLETE banner', at: first((e) => e.kind === 'banner') },
  ];
  // The state check validates against the 6-state schema, so both come before the first load.
  const stateLoad = first(loadsState);
  for (const f of ['2-state-check', '6-state']) list.push({ file: f, label: 'first load of implement.json', at: stateLoad });
  for (const f of BEFORE_PHASE_LOOP) {
    list.push({ file: f, label: "first read of 4-phase-loop", at: phaseLoopRead ? phaseLoopRead.i : null });
  }
  return list;
}

/** {reads, cat, missing, outOfOrder, ok} for one transcript. */
function check(jsonlText) {
  const evs = events(jsonlText);
  const reads = stepReads(jsonlText);
  const firstRead = new Map();
  for (const r of reads) if (!firstRead.has(r.file)) firstRead.set(r.file, r);
  const missing = DEFAULT_PATH.filter((f) => !firstRead.has(f));
  const outOfOrder = [];
  for (const m of markers(evs, reads)) {
    const r = firstRead.get(m.file);
    if (!r || m.at === null) continue; // a missing read is reported above; a marker that never happened has nothing to precede
    if (r.i > m.at) outOfOrder.push({ file: m.file, before: m.label });
  }
  return {
    reads,
    cat: reads.filter((r) => r.tool === 'cat').map((r) => r.file),
    missing,
    outOfOrder,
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
  console.log(res.ok ? 'PASS' : 'FAIL');
  return res.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { events, stepReads, check, DEFAULT_PATH };
