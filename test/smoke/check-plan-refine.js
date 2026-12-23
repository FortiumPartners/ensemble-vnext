#!/usr/bin/env node
'use strict';

/**
 * check-plan-refine.js - did a `/plan --implement` run put /refine-trd between audit and build?
 *
 * Reads the session log, the final TRD and the investigation record of the
 * scenarios/plan-refine-chain.sh run (docs/TRD/plan-runs-refine-trd.md section 3.6).
 *
 * Usage: node check-plan-refine.js <session.jsonl> <trd.md> <investigation.md> [--control | --stuck] [--keep <text>]...
 *        [--reason <text>]...
 * A run with a refine call must also show refine's artifact record between that call and the build.
 * /plan builds on its open-question recount alone, so a missing [STATUS: /refine-trd] RETURN line or
 * OWNER-CALL line is a note, not a problem. The OWNER-CALLs are judged from the TRD's Decided
 * Questions table and the final readout.
 * --keep names text of a sourced requirement that must survive in the TRD's Master Task List (with
 * no task list: outside its Changelog and Non-Goals). Prose elsewhere can still name a struck one.
 * --control judges a run of the plugin without the change: it must make no refine-trd call, and
 * questions left open at build start are reported, not failed.
 * --stuck judges a request refine cannot resolve: a question still open in the TRD, no build, no
 * commit, and one COMMAND STUCK: /plan banner with its Reason: line. --reason names text that line
 * must contain (the contradiction).
 * Prints one JSON object. Exit 0 when ok, 1 when there are problems, 2 on a usage or read error.
 */

const fs = require('fs');
const path = require('path');
const { readRecords } = require('./check-implement-pipeline');
const LIB = path.join(__dirname, '..', '..', 'packages', 'core', 'lib');
const { objectiveRows } = require(path.join(LIB, 'spec-scope'));
const { parseTrd } = require(path.join(LIB, 'trd-parser'));

const blocks = (r) => (Array.isArray(r.message?.content) ? r.message.content : []);
const plain = (content) => (Array.isArray(content) ? content.map((c) => c.text || '').join('\n') : String(content || ''));
const isSkill = (name) => (u) => u.name === 'Skill' && new RegExp(`(^|:)${name}$`).test(String(u.input?.skill || ''));
const isAudit = (u) => u.name === 'Workflow' &&
  /(^|[:/])audit-trd(\.js)?$/.test(String(u.input?.name || u.input?.workflow || u.input?.scriptPath || ''));

/** openQuestionCount from a trd-parser tool result, or null. A malformed row is never zero (D3). */
function countIn(command, output) {
  // A run's own `console.log(p.openQuestionCount, ...)`, or `console.log("open", p.openQuestionCount, ...)`,
  // prints the number at the start of a line, after the label when there is one.
  const printed = command.match(/console\.log\(\s*(?:["'](\w+)["']\s*,\s*)?\w+\.openQuestionCount\b/);
  const m = output.match(/openQuestionCount["']?\s*[:=]\s*(\d+)/) ||
    (command.includes('openQuestionCount') && output.trim().match(/^(\d+)$/)) ||
    (printed && output.match(new RegExp(`^${printed[1] ? `${printed[1]} ` : ''}(\\d+)\\b`, 'm')));
  if (!m) return null;
  const n = Number(m[1]);
  return n === 0 && /Malformed Open Questions row/.test(output) ? 1 : n;
}

/**
 * Where a kept requirement must stand: the task list, which is what gets built. A TRD with none is
 * read whole, less the sections that name what is NOT in it.
 */
function standing(trd) {
  const sections = trd.split(/^(?=##\s)/m);
  const titled = (names) => (s) => new RegExp(`^##\\s+(?:[\\d.]+\\s+)?(${names})\\b`).test(s);
  const tasks = sections.filter(titled('Master Task List'));
  return (tasks.length ? tasks : sections.filter((s) => !titled('Changelog|Non-Goals')(s))).join('');
}

/** Rows of the `## Decided Questions` table, header and rule excluded. */
function decidedRows(trd) {
  const section = trd.split(/^##\s+(?:[\d.]+\s+)?Decided Questions\s*$/m)[1];
  if (!section) return [];
  return section.split(/^##\s/m)[0].split('\n')
    .filter((l) => l.startsWith('|'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.replace(/[*`]/g, '').trim()))
    .filter((cells) => cells[0] !== 'ID' && !/^:?-+:?$/.test(cells[0] || ''));
}

/** Ids of the decided rows whose verdict is OWNER-CALL. */
const ownerCallIds = (trd) => decidedRows(trd)
  .filter((cells) => /^OWNER-CALL/.test(cells[cells.length - 1] || ''))
  .map((cells) => cells[0]);

/**
 * What chained refine leaves between its call and the build: the artifact record, which is judged,
 * and the OWNER-CALL and return lines, which are only noted. The lines count when printed by
 * `trd-parser.js --refine-return` or typed in the lead's own reply.
 */
function tail({ uses, texts, results, refine, build, ownerCalls, stuck }) {
  const end = build === -1 ? uses.length : build;
  const printed = uses
    .map((u, i) => ({ text: results.get(u.id) || '', at: i + 1, by: String(u.input?.command || '') }))
    .filter((p) => /trd-parser\.js\b[^\n;&|]*--refine-return\b/.test(p.by));
  const reply = [...texts, ...printed].filter((t) => t.at > refine && t.at <= end).map((t) => t.text).join('\n');
  const problems = [];
  const notes = [];
  const recorded = uses.slice(refine + 1, end).some((u) => u.name === 'Bash' &&
    /artifacts\.js["']?\s+record\b[^\n;&|]*--command[ =]\/refine-trd\b/.test(String(u.input?.command || '').replace(/\\\n/g, ' ')));
  if (!recorded) problems.push('no artifact record with --command /refine-trd between the refine call and the build');
  const returned = [...reply.matchAll(/^[ \t*`>]*\[STATUS: \/refine-trd\] RETURN → (\w+)/gm)].pop();
  if (!returned) notes.push('no [STATUS: /refine-trd] RETURN line between the refine call and the build');
  else if (stuck && returned[1] !== 'STUCK') notes.push(`refine did not return STUCK: ${returned[1]}`);
  else if (!stuck && returned[1] === 'STUCK' && build !== -1) problems.push('built after refine returned STUCK');
  const lines = (reply.match(/^[ \t*`>-]*OWNER-CALL\b/gm) || []).length;
  if (lines < ownerCalls.length) notes.push(`OWNER-CALL lines after refine: ${lines} of ${ownerCalls.length}`);
  return { problems, notes };
}

/** The entries of the last DECISIONS block: bullets, or lines, with indented lines joined on. */
function decisionEntries(text) {
  const lines = text.split('\n');
  const heading = (name) => new RegExp(`^\\W*(${name})\\W*$`);
  let start = -1;
  lines.forEach((l, i) => { if (heading('DECISIONS').test(l)) start = i; });
  if (start === -1) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => heading('ISSUES|NEXT').test(l));
  const body = (end === -1 ? rest : rest.slice(0, end)).filter((l) => l.trim() && !/^\s*```/.test(l));
  const bullet = /^\s*([-*•]|\d+\.)\s/;
  const indent = (l) => l.length - l.trimStart().length;
  const bulleted = body.some((l) => bullet.test(l));
  const entries = [];
  for (const l of body) {
    const starts = bulleted ? bullet.test(l) : indent(l) <= indent(body[0]);
    if (starts || !entries.length) entries.push(l);
    else entries[entries.length - 1] += ` ${l.trim()}`;
  }
  return entries;
}

/** Judge one run. Calls and text inside a subagent (parent_tool_use_id, isSidechain) are ignored. */
function checkRun({ records, trd, record, control = false, stuck = false, keep = [], reason = [] }) {
  const top = records.filter((r) => !r.parent_tool_use_id && !r.isSidechain);
  const uses = [];
  const results = new Map();
  const texts = [];
  for (const r of top) {
    for (const b of blocks(r)) {
      if (r.type === 'assistant' && b.type === 'tool_use') uses.push({ ...b, ts: r.timestamp });
      else if (r.type === 'assistant' && b.type === 'text') texts.push({ text: b.text || '', at: uses.length });
      else if (b.type === 'tool_result') results.set(b.tool_use_id, plain(b.content));
    }
  }
  const counts = uses.map((u, i) => {
    const command = String(u.input?.command || '');
    const n = u.name === 'Bash' && command.includes('trd-parser') ? countIn(command, results.get(u.id) || '') : null;
    return { i, n, ts: u.ts };
  }).filter((c) => c.n !== null);

  const audit = uses.findIndex(isAudit);
  const build = uses.findIndex(isSkill('implement-trd'));
  const refine = uses.findIndex(isSkill('refine-trd'));
  const before = (list, i) => list.filter((c) => c.i < i).pop();
  const afterAudit = audit === -1 ? undefined : counts.find((c) => c.i > audit && (refine === -1 || c.i < refine));
  const atBuild = build === -1 ? undefined : before(counts, build);
  const openAfterAudit = afterAudit ? afterAudit.n : null;
  const openAtBuildStart = atBuild ? atBuild.n : null;

  const problems = [];
  const notes = [];
  if (audit === -1) problems.push('no Workflow(audit-trd) call');
  // A STUCK run builds nothing: neither the build command nor its phase workflow.
  const built = build !== -1 || uses.some((u) => u.name === 'Workflow' && /implement-phase/.test(String(u.input?.name || u.input?.workflow || u.input?.scriptPath || '')));
  if (stuck && built) problems.push('built during a STUCK run');
  if (stuck && uses.some((u) => u.name === 'Bash' && /\bgit\b[^\n;&|]*\scommit\b/.test(String(u.input?.command || '')))) {
    problems.push('committed during a STUCK run');
  }
  if (!stuck && build === -1) problems.push('no implement-trd call: nothing was built');
  if (control) {
    if (refine !== -1) problems.push('the control run made a refine-trd call');
  } else {
    if (refine !== -1) {
      const args = String(uses[refine].input?.args || '').split(/\s+/);
      const absent = ['--auto', '--chained', '--source'].filter((flag) => !args.includes(flag));
      if (absent.length) problems.push(`the refine-trd call lacks: ${absent.join(', ')}`);
    }
    if (refine === -1) problems.push('no refine-trd call');
    else if (!(refine > audit && audit !== -1 && (build === -1 || refine < build))) {
      problems.push('the refine-trd call is not between audit-trd and implement-trd');
    }
    if (stuck) { /* no build start to count at */ }
    else if (openAtBuildStart === null) problems.push('the open-question count at build start cannot be read');
    else if (openAtBuildStart !== 0) problems.push(`questions still open when the build started: ${openAtBuildStart}`);
  }

  const wanted = objectiveRows(record).map((r) => r.id);
  const have = new Set(objectiveRows(trd).map((r) => r.id));
  const missingObjectives = wanted.filter((id) => !have.has(id));
  if (!wanted.length) problems.push('no objective ids read from the investigation record');
  if (missingObjectives.length) problems.push(`objective ids in the record missing from the TRD: ${missingObjectives.join(', ')}`);

  const kept = standing(trd);
  const missingText = keep.filter((t) => !kept.includes(t));
  if (missingText.length) problems.push(`sourced requirement text missing from the TRD: ${missingText.join(', ')}`);

  const all = texts.map((t) => t.text).join('\n');
  const ownerCalls = ownerCallIds(trd);
  let held = false;
  if (stuck) {
    // plan.md's count. A TRD the parser cannot read holds no question it can be judged on.
    try {
      const parsed = parseTrd(trd);
      held = parsed.openQuestions.length > 0 || parsed.warnings.some((w) => /Malformed Open Questions row/.test(w));
    } catch { /* held stays false */ }
  }
  // The row is what stops the build: /plan reads the TRD, not refine's reply.
  if (stuck && !held) problems.push('no open question stands in the TRD');
  if (!control && refine !== -1) {
    const left = tail({ uses, texts, results, refine, build, ownerCalls, stuck });
    problems.push(...left.problems);
    notes.push(...left.notes);
    // Without the table every OWNER-CALL check above and below passes on nothing (D4).
    if (openAfterAudit > 0 && !stuck && !decidedRows(trd).length) problems.push('questions were closed with no Decided Questions row');
  }
  if (ownerCalls.length) {
    const named = (entry) => ownerCalls.filter((id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(entry));
    const leading = new Set();
    for (const entry of decisionEntries(all)) {
      const ids = named(entry);
      if (!ids.length) break;
      ids.forEach((id) => leading.add(id));
    }
    if (leading.size < ownerCalls.length) problems.push(`the readout's DECISIONS does not open with the OWNER-CALLs: ${ownerCalls.join(', ')}`);
  }

  const banners = all.match(/═══ COMMAND (COMPLETE|STUCK)/g) || [];
  if (stuck) {
    if (banners.length !== 1 || !/═══ COMMAND STUCK: \/plan ═══/.test(all)) {
      problems.push(`expected exactly one COMMAND STUCK: /plan banner, found: ${banners.join(', ') || 'none'}`);
    }
    const said = all.match(/^\W*Reason:\W*\S[\s\S]*?(?=^\W*Next:|(?![\s\S]))/m)?.[0];
    if (!said) problems.push('no Reason: line under the STUCK banner');
    else {
      const unsaid = reason.filter((t) => !said.toLowerCase().includes(t.toLowerCase()));
      if (unsaid.length) problems.push(`Reason: does not name: ${unsaid.join(', ')}`);
    }
  } else if (banners.length !== 1 || !banners[0].endsWith('COMPLETE')) {
    problems.push(`expected exactly one COMMAND COMPLETE banner, found: ${banners.join(', ') || 'none'}`);
  }

  const times = records.map((r) => Date.parse(r.timestamp)).filter(Number.isFinite);
  const seconds = (from, to) => (from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 1000) : null);
  // Refine runs in the lead's session and no record marks its end: the recount (or the build) does.
  const next = refine === -1 ? undefined : counts.find((c) => c.i > refine) || uses[build];
  return {
    ok: problems.length === 0,
    problems,
    notes,
    control,
    stuck,
    // A run whose audit left no question open never reaches the change: record it and replace it.
    exercised: openAfterAudit > 0,
    openAfterAudit,
    openAtBuildStart,
    missingObjectives,
    ownerCalls,
    banners: banners.length,
    wallSeconds: times.length ? Math.round((Math.max(...times) - Math.min(...times)) / 1000) : null,
    refine: refine === -1 ? null : { from: uses[refine].ts || null, to: next?.ts || null, seconds: seconds(uses[refine].ts, next?.ts) },
  };
}

module.exports = { checkRun };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const files = [];
  const keep = [];
  const reason = [];
  let control = false;
  let stuck = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--control') control = true;
    else if (argv[i] === '--stuck') stuck = true;
    else if (argv[i] === '--keep') keep.push(argv[++i]);
    else if (argv[i] === '--reason') reason.push(argv[++i]);
    else files.push(argv[i]);
  }
  let verdict;
  try {
    if (files.length !== 3 || [...keep, ...reason].some((t) => !t)) {
      throw new Error('usage: check-plan-refine.js <session.jsonl> <trd.md> <investigation.md> [--control | --stuck] [--keep <text>]... [--reason <text>]...');
    }
    const [log, trd, record] = files.map((f) => fs.readFileSync(f, 'utf8'));
    verdict = checkRun({ records: readRecords(log), trd, record, control, stuck, keep, reason });
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  console.log(JSON.stringify(verdict));
  process.exit(verdict.ok ? 0 : 1);
}
