'use strict';
/**
 * Step-boundary checks for the split commands (test-only helper).
 *
 * A split command's core says to open a step file only when its step starts. Two things make
 * that work in practice, and both are checked here, each against a root so a failure can be
 * shown on a temporary copy of the tree:
 *
 *   boundaryRuleProblems(name, {root, tree}) -> [string]
 *     The core's "## Step files" section must carry the boundary rule: at the start of every
 *     step, before anything else in that step, Read that step's file(s).
 *
 *   handoffProblems(name, {root, tree}) -> [string]
 *     Every sentence that hands the run to another step ("go to / proceed to / continue to /
 *     then Step N", an arrow into Step N, or a "Running order" line that crosses into another
 *     file's sections) must name, in that sentence, a file the index lists for that step.
 *     A hand-off into a step held by the file the sentence is in needs no file.
 */

const fs = require('fs');
const { commandFiles, stepIndex } = require('./command-text');

const BOUNDARY_PHRASE = 'before anything else in this step';

function readSection(corePath) {
  const text = fs.readFileSync(corePath, 'utf8');
  const start = text.search(/^## Step files\s*$/m);
  if (start === -1) return null;
  const rest = text.slice(start + 1);
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}

function boundaryRuleProblems(name, options) {
  const [corePath] = commandFiles(name, options);
  const section = readSection(corePath);
  if (section === null) return [];
  return section.replace(/\s+/g, ' ').includes(BOUNDARY_PHRASE)
    ? []
    : [`${corePath}: "## Step files" lacks the boundary rule ("${BOUNDARY_PHRASE}")`];
}

/** Step numbers and § section ids each index row covers. */
function rowRefs(sections) {
  const steps = new Set(); // "Step 4" / "step 4": the word's case is part of the label
  const secs = new Set();
  for (const m of sections.matchAll(/\b([Ss]tep) (\d+)/g)) steps.add(m[1] + ' ' + m[2]);
  for (const m of sections.matchAll(/§(\d+(?:\.\d+)?[a-z]?)/g)) secs.add(m[1]);
  return { steps, secs };
}

const VERB = '(?:[Gg]o to|[Gg]oes to|[Pp]roceed to|[Pp]roceeds to|[Cc]ontinue to|[Cc]ontinues to|[Mm]ove on to|[Mm]oves on to|[Tt]hen(?: go to| proceed to)?|→)';
const HANDOFF = new RegExp(`${VERB}\\s+(?:the\\s+)?([Ss]tep)\\s+(\\d+)`, 'g');

/**
 * The compaction-recovery sections say which step a run is in, not how to enter one: the
 * file table beside them already names what to re-read. They hold no hand-offs.
 */
function withoutRecovery(text) {
  return text.replace(/^#{2,3} Finding the current step[^\n]*\n[\s\S]*?(?=^#{2,3} |(?![\s\S]))/m, '');
}

function sentences(text) {
  const out = [];
  for (const para of text.split(/\n\s*\n/)) {
    for (const s of para.split(/(?<=[.!?])\s+(?=[A-Z`*(])/)) out.push(s.replace(/\s+/g, ' '));
  }
  return out;
}

function handoffProblems(name, options) {
  const files = commandFiles(name, options);
  const rows = stepIndex(name, options).map((r) => ({ ...r, ...rowRefs(r.sections) }));
  if (rows.length === 0) return [];
  const problems = [];
  const path = require('path');
  for (const file of files) {
    const here = path.basename(file);
    const text = withoutRecovery(fs.readFileSync(file, 'utf8'));
    for (const s of sentences(text)) {
      const needs = new Map(); // target label -> file basenames that satisfy it
      for (const m of s.matchAll(HANDOFF)) {
        const label = m[1] + ' ' + m[2];
        const targets = rows.filter((r) => r.steps.has(label));
        if (targets.length === 0 || targets.some((r) => r.file === here)) continue;
        needs.set(label, targets.map((r) => r.file));
      }
      if (/Running order/i.test(s)) {
        for (const m of s.matchAll(/§(\d+(?:\.\d+)?[a-z]?)/g)) {
          const targets = rows.filter((r) => r.secs.has(m[1]));
          if (targets.length === 0 || targets.some((r) => r.file === here)) continue;
          needs.set('§' + m[1], targets.map((r) => r.file));
        }
      }
      for (const [label, accept] of needs) {
        if (!accept.some((f) => s.includes(f))) {
          problems.push(`${here}: hand-off to ${label} names none of ${accept.join(', ')}: "${s.slice(0, 140)}"`);
        }
      }
    }
  }
  return problems.concat(citeProblems(name, options, rows));
}

/**
 * A sentence in a core, outside its "## Step files" section, that names an indexed file by its
 * contracts/ path must tell the run to Read it ("follow X" or "as X describes" lets a model
 * answer from memory instead).
 */
function citeProblems(name, options, rows) {
  const [corePath] = commandFiles(name, options);
  const text = fs.readFileSync(corePath, 'utf8');
  const section = readSection(corePath);
  const outside = section === null ? text : text.replace(section.trim().slice(0, 40) && section, '');
  const problems = [];
  for (const s of sentences(outside)) {
    for (const r of rows) {
      if (s.includes('contracts/' + r.file) && !/\bRead\b/i.test(s)) {
        problems.push(`${require('path').basename(corePath)}: cites ${r.file} without telling the run to Read it: "${s.slice(0, 140)}"`);
      }
    }
  }
  return problems;
}

module.exports = { boundaryRuleProblems, handoffProblems, BOUNDARY_PHRASE };
