'use strict';
/**
 * Step-boundary checks for the split commands (test-only helper).
 *
 * A split command's core says to open a step file only when its step starts. Two things make
 * that work in practice, and both are checked here, each against a root so a failure can be
 * shown on a temporary copy of the tree:
 *
 *   boundaryRuleProblems(name, {root, tree}) -> [string]
 *     The core's "## Step files" section must carry the boundary rule, worded for every step
 *     (not only "when a path starts"): before anything else in that step, Read its file(s).
 *
 *   handoffProblems(name, {root, tree}) -> [string]
 *     Every sentence that hands the run to another step must name, in that sentence, a file the
 *     index lists for that step. A hand-off is a transition verb before a step ("go on to",
 *     "continue straight to", "going straight to", "then", "dispatch", "run", an arrow; see VERB),
 *     "for Step N and continue", a step said to be "(above)" or "(below)", or a "Running order"
 *     line that crosses into another file's sections. A step is "Step N", "Step N.M", "§N.M" or,
 *     in /implement-trd, "the phase loop" / "the next phase" (Step 4).
 *     A hand-off into a step held by the file the sentence is in needs no file.
 *     The same holds for a hand-off into another split command's step ("identical to
 *     `/implement-trd` §3.6a: read that section and follow it", "exactly as §3.6 step 1 does"):
 *     the file is looked up in the cited command's own table (see crossProblems). A plain
 *     mention of another command's step ("compare `/implement-trd` §3.7") needs no file.
 */

const fs = require('fs');
const { commandFiles, stepIndex } = require('./command-text');

const BOUNDARY_PHRASE =
  'Every step begins with its Read: before anything else in this step, Read its file(s)';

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
  for (const m of sections.matchAll(/\b([Ss]tep) (\d+[a-z]?)/g)) steps.add(m[1] + ' ' + m[2]);
  for (const m of sections.matchAll(/§(\d+(?:\.\d+)?[a-z]?)/g)) secs.add(m[1]);
  return { steps, secs };
}

// Words that may sit between the verb and its "to"/"into": "go on to", "continue straight to".
const FILLER = '(?:(?:on|straight|directly|back|over|ahead)\\s+)*';
const VERB = '(?:' + [
  '\\b[Gg]o(?:es|ing)?\\s+' + FILLER + '(?:to|into)',
  '\\b[Pp]roceed(?:s|ing)?\\s+' + FILLER + '(?:to|into|with)',
  '\\b[Cc]ontinu(?:e|es|ing)\\s+' + FILLER + '(?:to|into|with|at)',
  '\\b[Mm]ov(?:e|es|ing)\\s+' + FILLER + '(?:to|into)',
  '\\b[Cc]arr(?:y|ies|ying)\\s+on\\s+(?:to|into|with|at)',
  '\\b(?:[Ss]kip|[Jj]ump|[Rr]eturn)(?:s|ing)?\\s+' + FILLER + 'to',
  '\\b[Ff]all(?:s|ing)?\\s+through\\s+to',
  '\\b[Rr]esum(?:e|es|ing)\\s+(?:at|with)',
  '\\b[Tt]hen\\s+proceed\\s+as\\s+a\\s+normal\\s+run:',
  '\\b[Tt]hen(?:\\s+(?:run|do|start))?',
  '\\b[Dd]ispatch',
  '\\b[Rr]un',
  '\\b[Ss]pawn',
  '\\blet',
  '→',
].join('|') + ')';
const TARGET = '(?:[Ss]tep\\s+\\d+(?:\\.\\d+)?[a-z]?|§\\d+(?:\\.\\d+)?[a-z]?|phase loop|next phase)';
const HANDOFFS = [
  new RegExp(VERB + '\\s+(?:the\\s+)?(' + TARGET + ')', 'g'),
  new RegExp('\\bfor\\s+(' + TARGET + ')\\s+and\\s+continue', 'g'),
  new RegExp('(' + TARGET + ")(?:'s\\s+\\w+)?\\s+\\((?:above|below)\\)", 'g'),
  // "Step 4's dispatch, unchanged", "Step 5's "Finish the counted run"": work another step holds.
  new RegExp('([Ss]tep\\s+\\d+(?:\\.\\d+)?[a-z]?)' + "'s\\s+(?:dispatch\\b|\")", 'g'),
  // "rewriting each brief as Step 3.5 does": a procedure another step holds.
  new RegExp('\\bas\\s+(' + TARGET + ')\\s+(?:does|did)\\b', 'g'),
];

/**
 * Hand-offs into ANOTHER split command's step ("identical to `/implement-trd` §3.6a: read that
 * section and follow it"). The target is looked up in that command's own file table, so the
 * file it needs is the one that command's index lists.
 */
const SPLIT_COMMANDS = ['implement-trd', 'verify-build', 'audit-build', 'create-trd', 'create-prd'];
const CITE = '`?/(' + SPLIT_COMMANDS.join('|') + ")`?(?:'s)?\\s+(" + TARGET + '|\\d+[a-z]\\b)';
// Telling the run to do something the way the cited step does it.
const CROSS_COPY = new RegExp('(?:\\b[Ii]dentical\\s+to|\\b[Aa]s|\\bsame\\s+\\w+)\\s+' + CITE, 'g');
const CROSS_APPLIES = new RegExp(CITE + '(?:\\s+\\([^)]*\\))?\\s+applies\\b', 'g');
const CROSS_VERB = new RegExp('(?:' + VERB + '|\\b(?:[Rr]ead|[Ff]ollow|[Oo]pen))\\s+' + CITE, 'g');
const CROSS_ANY = new RegExp(CITE, 'g');
const FOLLOW =
  /\b(?:[Rr]ead|[Ff]ollow|[Oo]pen)\s+(?:(?:it|them)\b|(?:that|those|these)\s+(?:sections?|steps?)\b)/;

// A command whose own index has no § sections, but whose text cites another command's by
// number alone ("exactly as §3.6a documents"), and the command those numbers belong to.
const BORROWS = { 'verify-build': 'implement-trd' };
const SECTION = '§\\d+(?:\\.\\d+)?[a-z]?';
const BORROWED = [
  new RegExp('(?:\\bas|\\bsame\\s+\\w+|' + VERB + ')\\s+(' + SECTION + ')', 'g'),
  new RegExp('(' + SECTION + ')\\s+applies\\b', 'g'),
];

/**
 * The index rows a hand-off target points at. "Step 3.6" is the section §3.6 where the index
 * lists one; a lettered step the index does not list belongs to its number's step.
 */
function targetRows(label, rows) {
  if (/^(?:phase loop|next phase)$/.test(label)) return rows.filter((r) => r.steps.has('Step 4') && r.secs.has('4.0'));
  const [, word, id] = label.match(/^([Ss]tep\s+|§)(.+)$/);
  const bySection = rows.filter((r) => r.secs.has(id));
  if (word === '§' || (id.includes('.') && bySection.length > 0)) return bySection;
  const step = word.trim() + ' ';
  const exact = rows.filter((r) => r.steps.has(step + id));
  return exact.length > 0 ? exact : rows.filter((r) => r.steps.has(step + id.match(/^\d+/)[0]));
}

/**
 * The compaction-recovery sections say which step a run is in, not how to enter one: the
 * file table beside them already names what to re-read. They hold no hand-offs.
 */
function withoutRecovery(text) {
  return text.replace(/^#{2,3} Finding the current step[^\n]*\n[\s\S]*?(?=^#{2,3} |(?![\s\S]))/m, '');
}

function sentences(text) {
  const out = [];
  // A blank line or a new list item ends a sentence, so one bullet's file never covers another's.
  for (const para of text.split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)/)) {
    for (const s of para.split(/(?<=[.!?]\**)\s+(?=[A-Z`*(])/)) out.push(s.replace(/\s+/g, ' '));
  }
  return out;
}

function handoffProblems(name, options) {
  const files = commandFiles(name, options);
  const rows = indexRows(name, options);
  if (rows.length === 0) return [];
  const problems = [];
  const path = require('path');
  for (const file of files) {
    const here = path.basename(file);
    const text = withoutRecovery(fs.readFileSync(file, 'utf8'));
    for (const s of sentences(text)) {
      const needs = new Map(); // target label -> file basenames that satisfy it
      for (const m of HANDOFFS.flatMap((re) => [...s.matchAll(re)])) {
        const targets = targetRows(m[1], rows);
        if (targets.length === 0 || targets.some((r) => r.file === here)) continue;
        needs.set(m[1], targets.map((r) => r.file));
      }
      if (/\bRunning order/.test(s)) {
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
  return problems.concat(crossProblems(name, options), citeProblems(name, options, rows));
}

/** The rows of `name`'s index, with the step numbers and § ids each covers. */
function indexRows(name, options) {
  return stepIndex(name, options).map((r) => ({ ...r, ...rowRefs(r.sections) }));
}

/** Rows a cited step points at: "3a" is "Step 3a", and the word's case is not significant here. */
function citedRows(label, rows) {
  const full = /^\d/.test(label) ? 'Step ' + label : label;
  const found = targetRows(full, rows);
  if (found.length > 0 || full.startsWith('§')) return found;
  return targetRows((full[0] === 'S' ? 's' : 'S') + full.slice(1), rows);
}

/**
 * Sentences that send the run to another split command's step, by command and number, without
 * a file that command's index lists for it; and, in a command that borrows another's section
 * numbers, paragraphs that do so by number alone. A bare number may lean on its paragraph,
 * where the file was named beside the command.
 */
function crossProblems(name, options) {
  const problems = [];
  const path = require('path');
  const index = {};
  const rowsOf = (cmd) => (index[cmd] = index[cmd] || indexRows(cmd, options));
  const report = (file, label, targets, text, at) => {
    if (targets.length === 0 || targets.some((r) => text.includes(r.file))) return;
    problems.push(
      `${path.basename(file)}: hand-off to ${label} names none of ` +
        `${targets.map((r) => r.file).join(', ')}: "${text.slice(Math.max(0, at - 60), at + 140)}"`
    );
  };
  for (const file of commandFiles(name, options)) {
    const text = withoutRecovery(fs.readFileSync(file, 'utf8'));
    for (const s of sentences(text)) {
      const cites = new Map(); // "/command label" -> match, so one sentence reports a step once
      const patterns = FOLLOW.test(s) ? [CROSS_ANY] : [CROSS_COPY, CROSS_APPLIES, CROSS_VERB];
      for (const m of patterns.flatMap((re) => [...s.matchAll(re)])) {
        if (m[1] !== name) cites.set(`/${m[1]} ${m[2]}`, m);
      }
      for (const [label, m] of cites) report(file, label, citedRows(m[2], rowsOf(m[1])), s, m.index);
    }
    if (!BORROWS[name]) continue;
    const owner = BORROWS[name];
    for (const para of text.split(/\n\s*\n/)) {
      const flat = para.replace(/\s+/g, ' ');
      const bare = new Map();
      const patterns = FOLLOW.test(flat) ? [new RegExp('(' + SECTION + ')', 'g')] : BORROWED;
      for (const m of patterns.flatMap((re) => [...flat.matchAll(re)])) bare.set(m[1], m);
      for (const [label, m] of bare) {
        // Already reported beside its command's name, when it was named there.
        if (new RegExp('/' + owner + '`?\\s+' + label + '(?![\\w.])').test(flat)) continue;
        report(file, `/${owner} ${label}`, targetRows(label, rowsOf(owner)), flat, m.index);
      }
    }
  }
  return problems;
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
