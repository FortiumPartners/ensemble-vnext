#!/usr/bin/env node
'use strict';

/**
 * check-implement-pipeline.js - did a headless /implement-trd run its own pipeline?
 *
 * WHY THIS EXISTS: a headless `claude --print` run once handed both TRD tasks to a single
 * agent-implementer and ended COMMAND COMPLETE with no implement.json and no phase workflow.
 * Nothing deterministic noticed. This reads the session log and says so.
 *
 * It judges FRESH runs only. A --resume, --reconcile or chained session may rightly have
 * nothing to dispatch, and a headless log does not record the prompt's flags, so callers
 * pass only fresh-run logs.
 *
 * Usage: node check-implement-pipeline.js <session.jsonl>
 * Prints one JSON object { applies, ok, problems }. Exit 0 when ok or not applicable, 1 when
 * the run ended COMMAND COMPLETE: /implement-trd without its pipeline, 2 on a usage error.
 */

const fs = require('fs');

/** Parse a session JSONL, skipping lines that are not JSON (as analyze-session.js does). */
function readRecords(text) {
  return text
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter(Boolean);
}

const blocks = (r) => (Array.isArray(r.message?.content) ? r.message.content : []);

// A write to implement.json from Bash: a redirect (not 2>&1), tee, sed -i, mv/cp, or the
// state library's save(). A bare cat/ls/jq of the file is a read and does not count, nor does a
// redirect to /dev/null or the `=>` of an inline script.
const BASH_WRITE = /(?<![0-9&=>])>>?(?![>&]|\s*\/dev\/null)|\btee\b|sed\s+-i|\b(mv|cp)\b|implement-state[\s\S]*\bsave\s*\(/;

function writesImplementJson(use) {
  const input = use.input || {};
  if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(use.name)) {
    return /implement\.json$/.test(String(input.file_path || ''));
  }
  if (use.name === 'Bash') {
    const cmd = String(input.command || '');
    return /implement-start\.js["']?\s+--trd\b/.test(cmd) || (/implement\.json/.test(cmd) && BASH_WRITE.test(cmd));
  }
  return false;
}

// The Workflow name may be `implement-phase`, `ensemble-vnext:implement-phase`, or a scriptPath.
const isPhaseWorkflow = (use) =>
  use.name === 'Workflow' &&
  /(^|[:/])implement-phase(\.js)?$/.test(String(use.input?.name || use.input?.workflow || use.input?.scriptPath || ''));

const isDirectImplementer = (use) =>
  (use.name === 'Agent' || use.name === 'Task') && /-implementer$/.test(String(use.input?.subagent_type || ''));

/** Judge a list of session records. Calls inside a subagent (parent_tool_use_id, isSidechain) are ignored. */
function checkRecords(records) {
  const top = records.filter((r) => r.type === 'assistant' && !r.parent_tool_use_id && !r.isSidechain);
  const texts = top.flatMap((r) => blocks(r).filter((b) => b.type === 'text').map((b) => b.text || ''));
  const resultRec = records.filter((r) => r.type === 'result').pop();
  const finalText = resultRec && typeof resultRec.result === 'string' ? resultRec.result : texts[texts.length - 1] || '';
  const applies = /COMMAND COMPLETE: \/implement-trd(?![\w-])/.test(finalText);
  if (!applies) return { applies: false, ok: true, problems: [] };

  const uses = top.flatMap((r) => blocks(r).filter((b) => b.type === 'tool_use'));
  const problems = [];
  if (!uses.some(isPhaseWorkflow)) problems.push('no Workflow(implement-phase) call: the phase loop never ran');
  if (!uses.some(writesImplementJson)) problems.push('no implement.json write (no implement-start.js call): Step 1 preflight never ran');
  const direct = uses.filter(isDirectImplementer);
  if (direct.length) {
    problems.push('direct per-task agent call: ' + direct.map((u) => u.input.subagent_type).join(', ') + ' (the command must dispatch through the phase workflow)');
  }
  return { applies: true, ok: problems.length === 0, problems };
}

module.exports = { readRecords, checkRecords };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: check-implement-pipeline.js <session.jsonl>');
    process.exit(2);
  }
  const verdict = checkRecords(readRecords(fs.readFileSync(file, 'utf8')));
  console.log(JSON.stringify(verdict));
  process.exit(verdict.ok ? 0 : 1);
}
