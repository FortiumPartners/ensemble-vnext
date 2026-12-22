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
 *     A ratchet on file-less references. A reference is a step ("Step 4", "steps 7 and 8",
 *     "the phase loop"), a § section or a quoted section title held by a step file other than
 *     the one the sentence is in; it is file-less when the sentence does not name that file.
 *     Every wording counts, so no hand-off can slip past by its choice of verb, and a bare
 *     sub-step ("go to 3a") is a reference too. The mentions that are not hand-offs (a
 *     value's name, a TRD section citation) are stored as the referring sentences, per
 *     (source file, reference), in step-boundary-baseline.json. A sentence not stored there
 *     fails, and so does a stored one that is gone, so one cannot be swapped for another.
 *     Regenerate it with: node test/helpers/step-boundary.js --update
 *     The compaction-recovery sections are not counted: the file table beside them already
 *     names what to re-read. Also checks that a core never cites a step file without Read.
 */

const fs = require('fs');
const path = require('path');
const { commandFiles, stepIndex } = require('./command-text');

const BOUNDARY_PHRASE =
  'Every step begins with its Read: before anything else in this step, Read its file(s), even if familiar';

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
  if (section === null) return [`${corePath}: no "## Step files" section, so no boundary rule`];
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

const SPLIT_COMMANDS = ['implement-trd', 'verify-build', 'audit-build', 'create-trd', 'create-prd'];
const BASELINE_PATH = path.join(__dirname, 'step-boundary-baseline.json');
const REGENERATE = 'node test/helpers/step-boundary.js --update';

const STEP_ID = '\\d+(?:\\.\\d+)?[a-z]?(?![\\w])';
const SECTION_ID = '\\d+(?:\\.\\d+)?[a-z]?';
// "/implement-trd §3.6a", "`/verify-build` 3a": a step of a named command.
// "§8.1b step 5", "§3.6 step 1's": the step is the section's own, so it is part of that reference.
const SUBSTEP = "(?:(?:'s)?\\s+steps?\\s+" + STEP_ID + '(?:\\s*(?:and|,|to|[-–])\\s*' + STEP_ID + ')*)?';
const CITE = new RegExp(
  '`?/(' + SPLIT_COMMANDS.join('|') + ")`?(?:'s)?\\s+([Ss]tep\\s+" + STEP_ID + '|§' + SECTION_ID + '|\\d+[a-z]\\b)' + SUBSTEP,
  'g'
);
// "step 2", and the list forms "steps 2 and 2a", "Steps 4 to 6".
const STEPS = new RegExp(
  '\\b([Ss]tep)(?:s\\s+(' + STEP_ID + '(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|or|to)\\s+|\\s*[-–]\\s*)' + STEP_ID + ')*)|\\s+(' + STEP_ID + '))',
  'g'
);
// "§4.2", and the spelled-out "section 4.2".
const SECTIONS = new RegExp('(?:§|\\b[Ss]ection )(' + SECTION_ID + ')' + SUBSTEP, 'g');
// A lettered sub-step with no "step" before it: "go to 3a".
const BARE_SUBSTEP = /(?<![\w.§/-])\d+[a-z](?![\w])/g;
const PHASE_LOOP = /\b([Pp]hase loop|[Nn]ext phase)\b/g;
const QUOTED = /["“]([^"“”]{4,90})["”]/g;

// A command whose own index has no § sections, but whose text cites another command's by
// number alone ("exactly as §3.6a documents"), and the command those numbers belong to.
const BORROWS = { 'verify-build': 'implement-trd' };

/**
 * The index rows a reference points at. "Step 3.6" is the section §3.6 where the index lists
 * one; a lettered step the index does not list belongs to its number's step. The word's case
 * picks between two files' steps of one number, but an exact id in the other case still beats
 * the number alone ("step 1b" is Step 1b, not step 1).
 */
function targetRows(label, rows) {
  if (/^(?:[Pp]hase loop|[Nn]ext phase)$/.test(label)) return rows.filter((r) => r.steps.has('Step 4') && r.secs.has('4.0'));
  const [, first, id] = label.match(/^([Ss]tep\s+|§)(.+)$/);
  const bySection = rows.filter((r) => r.secs.has(id));
  if (first === '§' || (id.includes('.') && bySection.length > 0)) return bySection;
  const word = first.trim();
  const words = [word, (word[0] === 'S' ? 's' : 'S') + word.slice(1)];
  for (const step of [id, id.match(/^\d+/)[0]]) {
    for (const w of words) {
      const found = rows.filter((r) => r.steps.has(`${w} ${step}`));
      if (found.length > 0) return found;
    }
  }
  return [];
}

/**
 * The compaction-recovery sections say which step a run is in, not how to enter one: the
 * file table beside them already names what to re-read.
 */
function withoutRecovery(text) {
  return text.replace(/^#{2,3} Finding the current step[^\n]*\n[\s\S]*?(?=^#{2,3} |(?![\s\S]))/m, '');
}

function sentences(text) {
  const out = [];
  // A blank line, list item or table row ends a sentence, so one bullet's file never covers
  // another's. A heading is its own sentence.
  for (const para of text.split(/\n\s*\n|\n(?=\s*(?:(?:[-*]|\d+\.)\s|\|))|\n(?=#)|(?<=^#[^\n]*)\n/m)) {
    for (const s of para.split(/(?<=[.!?]\**)\s+(?=[A-Z`*(])/)) out.push(s.replace(/\s+/g, ' ').trim());
  }
  return out;
}

/** A heading or bold lead-in as it gets quoted: no numbering, markup or trailing aside. */
function normalTitle(title) {
  return title
    .replace(/[`*]/g, '')
    .replace(/^#+\s*/, '')
    .replace(/^(?:§?\d+(?:\.\d+)*[a-z]?[.:]?|Step \d+[a-z]?\s*[:.—-])\s+/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/[.:]$/, '')
    .trim()
    .toLowerCase();
}

/** The titles of a file's headings and bold lead-ins. */
function headings(text) {
  return [...text.matchAll(/^(?:#{2,6}\s+(.+)|(?:\s*(?:[-*]|\d+\.)\s+)?\*\*([^*\n]{4,90})\*\*)/gm)].map((m) =>
    normalTitle(m[1] || m[2])
  );
}

/** title -> basenames of the command's step files that hold it. */
function titles(rows, corePath) {
  const held = new Map();
  for (const { file } of rows) {
    const text = fs.readFileSync(path.join(path.dirname(corePath), '..', 'contracts', file), 'utf8');
    for (const title of headings(text)) {
      if (!held.has(title)) held.set(title, new Set());
      held.get(title).add(file);
    }
  }
  return held;
}

/** Every file-less reference in the command's core and step files. */
function filelessReferences(name, options) {
  const files = commandFiles(name, options);
  const [corePath] = files;
  const index = {};
  const rowsOf = (cmd) => (index[cmd] = index[cmd] || indexRows(cmd, options));
  const rows = rowsOf(name);
  if (rows.length === 0) return [];
  const owner = BORROWS[name];
  const own = titles(rows, corePath);
  const borrowed = owner ? titles(rowsOf(owner), corePath) : new Map();
  // A title the core holds is already in context: no file has to be opened to reach it.
  const inCore = new Set(headings(fs.readFileSync(corePath, 'utf8')));
  const found = [];
  for (const file of files) {
    const here = path.basename(file);
    let text = fs.readFileSync(file, 'utf8');
    // The index table is what the other references are checked against, not a reference.
    if (file === corePath) text = text.replace(readSection(corePath) || '', '');
    for (const sentence of sentences(withoutRecovery(text))) {
      const refs = []; // [token, basenames of the files holding it]
      const add = (token, targets) => refs.push([token, targets]);
      const filesOf = (label, from) => citedRows(label, from).map((r) => r.file);
      let rest = sentence.replace(CITE, (whole, cmd, label) => {
        add(cmd === name ? label : `/${cmd} ${label}`, filesOf(label, rowsOf(cmd)));
        return ' ';
      });
      rest = rest.replace(STEPS, (whole, word, list, one) => {
        for (const id of (list || one).match(new RegExp(STEP_ID, 'g'))) {
          add(`${word} ${id}`, filesOf(`${word} ${id}`, rows));
        }
        return ' ';
      });
      rest = rest.replace(SECTIONS, (whole, id) => {
        let targets = filesOf(`§${id}`, rows);
        if (targets.length === 0 && owner) targets = filesOf(`§${id}`, rowsOf(owner));
        add(`§${id}`, targets);
        return ' ';
      });
      for (const [id] of rest.matchAll(BARE_SUBSTEP)) add(id, filesOf(id, rows));
      // Only /implement-trd has a phase loop; it is its Step 4.
      if (name === 'implement-trd') {
        for (const m of rest.matchAll(PHASE_LOOP)) add(m[1], targetRows(m[1], rows).map((r) => r.file));
      }
      for (const m of sentence.matchAll(QUOTED)) {
        const title = normalTitle(m[1]);
        const targets = inCore.has(title) ? null : own.get(title) || borrowed.get(title);
        if (targets) add(`"${m[1]}"`, [...targets]);
      }
      for (const [token, targets] of refs) {
        if (targets.length === 0 || targets.includes(here)) continue;
        if (targets.some((f) => sentence.includes(f))) continue;
        found.push({ file: here, token, targets: [...new Set(targets)], sentence });
      }
    }
  }
  return found;
}

/** file -> token -> the sentences of the file-less references carrying it, sorted. */
function grouped(references) {
  const groups = {};
  for (const r of [...references].sort((x, y) => (x.file + x.token + x.sentence < y.file + y.token + y.sentence ? -1 : 1))) {
    const byToken = (groups[r.file] = groups[r.file] || {});
    (byToken[r.token] = byToken[r.token] || []).push(r.sentence);
  }
  return groups;
}

/** The entries of `list` that `other` does not match one for one. */
function unmatched(list, other) {
  const left = [...other];
  return list.filter((entry) => {
    const at = left.indexOf(entry);
    if (at !== -1) left.splice(at, 1);
    return at === -1;
  });
}

function ratchetProblems(name, options) {
  const allowed = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'))[name] || {};
  const references = filelessReferences(name, options);
  const now = grouped(references);
  const quoted = (list) => list.map((s) => `  "${s}"`).join('\n');
  const problems = [];
  for (const file of new Set([...Object.keys(allowed), ...Object.keys(now)])) {
    const was = allowed[file] || {};
    const is = now[file] || {};
    for (const token of new Set([...Object.keys(was), ...Object.keys(is)])) {
      const added = unmatched(is[token] || [], was[token] || []);
      const gone = unmatched(was[token] || [], is[token] || []);
      if (added.length > 0) {
        const { targets } = references.find((r) => r.file === file && r.token === token);
        problems.push(
          `${file}: a reference to ${token} names no file and is not in the baseline. ` +
            `Name the file (${targets.join(' or ')}) in the sentence, or, if it is not a hand-off ` +
            `(a value mention or a TRD section citation), update the baseline: ${REGENERATE}\n` +
            quoted(added)
        );
      } else if (gone.length > 0) {
        problems.push(
          `${file}: the baseline for ${token} holds a sentence that is gone. Regenerate: ${REGENERATE}\n${quoted(gone)}`
        );
      }
    }
  }
  return problems;
}

function handoffProblems(name, options) {
  const rows = indexRows(name, options);
  if (rows.length === 0) return [];
  return ratchetProblems(name, options).concat(citeProblems(name, options, rows));
}

/** The rows of `name`'s index, with the step numbers and § ids each covers. */
function indexRows(name, options) {
  return stepIndex(name, options).map((r) => ({ ...r, ...rowRefs(r.sections) }));
}

/** Rows a cited step points at: "3a" is "Step 3a". */
function citedRows(label, rows) {
  return targetRows(/^\d/.test(label) ? 'Step ' + label : label, rows);
}

/**
 * A sentence in a core, outside its "## Step files" section, that names an indexed file by its
 * contracts/ path must tell the run to Read it ("follow X" or "as X describes" lets a model
 * answer from memory instead). "Read when" and "already read" are not instructions; the one
 * exception is a pointer that defers the file, "opened only as its Read when says".
 */
function citeProblems(name, options, rows) {
  const DEFERRED = 'opened only as its Read when says';
  const [corePath] = commandFiles(name, options);
  const text = fs.readFileSync(corePath, 'utf8');
  const section = readSection(corePath);
  const outside = section === null ? text : text.replace(section.trim().slice(0, 40) && section, '');
  const problems = [];
  for (const s of sentences(outside)) {
    for (const r of rows) {
      const orders = s.includes(DEFERRED) || /\bread\b/i.test(s.replace(/\b(?:Read when|already read)\b/gi, ''));
      if (s.includes('contracts/' + r.file) && !orders) {
        problems.push(`${path.basename(corePath)}: cites ${r.file} without telling the run to Read it: "${s.slice(0, 140)}"`);
      }
    }
  }
  return problems;
}

function baseline() {
  const out = {};
  for (const name of SPLIT_COMMANDS) {
    const groups = grouped(filelessReferences(name));
    out[name] = {};
    for (const file of Object.keys(groups).sort()) {
      out[name][file] = {};
      for (const token of Object.keys(groups[file]).sort()) out[name][file][token] = groups[file][token];
    }
  }
  return out;
}

module.exports = { boundaryRuleProblems, handoffProblems, filelessReferences, sentences, BOUNDARY_PHRASE };

if (require.main === module && process.argv.includes('--update')) {
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(baseline(), null, 2) + '\n');
}
