'use strict';

const { resolveAgentType } = require('./agent-routing');

/**
 * trd-parser.js — deterministic markdown -> records for TRD documents.
 *
 * No interpretation, no LLM-shaped guessing. Markdown in, records out. Ambiguity goes to
 * `warnings`, never to a silent default. See `docs/TRD/implement-trd-rework.md` §3.1 for the
 * binding spec and `docs/modernization/runs/item8/sunstone-read.md` for what was deliberately
 * NOT ported from the Sunstone reference implementation (checklist task shape, hard-coded
 * `TRD-` prefix, exact-match headings, synthetic "validation" tasks, "never throws").
 */

// ---------------------------------------------------------------------------
// Regexes
// ---------------------------------------------------------------------------

const HEADING_RE = /^(#{1,6})\s+(.*?)\s*$/;
const TABLE_ROW_RE = /^\s*\|(.*)\|\s*$/;
// A separator row is made only of pipes, dashes, colons and whitespace, e.g. `|---|:---:|`.
const SEPARATOR_ROW_RE = /^[\s|:-]+$/;
const PHASE_TEXT_RE = /Phase\s+(\d+)/i;
// Task-ID-shaped token: PREFIX-SUFFIX, optionally with a `..SUFFIX2` range tail
// (e.g. "DISC-P001..P004"). Deliberately not expanded — the range is captured as one token
// rather than fabricated into two, per the "no interpretation" rule.
const ID_TOKEN_RE = /[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9]+(?:\.\.[A-Za-z0-9]+)?/g;
const LIVE_MARKER_RE = /\[LIVE\]/;
const OWNER_ONLY_RE = /owner-only|owner ruling/i;
// The label may carry a parenthetical qualifier before its closing colon, e.g.
// "**Careful (delivery — now owned by ITR-B014, v1.1.0):**" — match past it, non-greedily.
// `Decision` is in this whitelist for a reason found by a blind audit 2026-08-23:
// an UNRECOGNISED top-level bullet does not merely get ignored, it FLUSHES the
// preceding field's body (see the ANY_BULLET_RE branch below). So an author who
// wrote the intuitive `- **Decision:** ...` lost both that line AND the tail of
// whatever field came before it, with no warning. Recognising the label costs
// nothing and removes a silent double-loss.
const BULLET_FIELD_RE = /^\s*-\s+\*\*(Touches|Reuse|Replaces|Follow|Careful|Decision)[^*]*?:\*\*\s*(.*)$/i;
const ANY_BULLET_RE = /^\s*-\s+/;
const NUMBERED_SUBITEM_RE = /(?:^|\n)\s*\d+\.\s+/;

// ---------------------------------------------------------------------------
// Small text helpers
// ---------------------------------------------------------------------------

/** Normalize CRLF/CR to LF. Every heading/table regex below is line-anchored ($-anchored via
 * trim), and a lone `\r` left in the buffer is invisible to `.` in a way that breaks matches
 * that otherwise look correct when trimmed — see sunstone-read.md's "Adopt" list. */
function normalizeLineEndings(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function headingLevel(line) {
  const m = HEADING_RE.exec(line);
  return m ? m[1].length : null;
}

function headingText(line) {
  const m = HEADING_RE.exec(line);
  return m ? m[2].trim() : null;
}

/** Loose heading match: text CONTAINS phrase, case-insensitive, at any heading level, with or
 * without a leading number/separator. Applied uniformly — including to the Master Task List
 * heading, which the Sunstone reference does not do (and is why it silently misparses its own
 * "## 2. Master Task List"-numbered TRDs). */
/**
 * Blank out every line inside a fenced code block, KEEPING THE ARRAY THE SAME LENGTH.
 *
 * Fenced content is illustration, not structure. Until 2026-08-23 the parser read it
 * as structure: a `## Master Task List` inside a ```markdown fence was parsed as the
 * real one, and `findSection`'s `strategy: 'first'` meant the fenced example WON over
 * the real section below it. Measured — a TRD documenting this very defect had its own
 * task list replaced by the example inside its reproduction, silently.
 *
 * MASK, never splice. `findSection` returns `{start, end}` used to slice `lines`, so
 * removing entries would shift every index after the first fence. A blanked line is
 * not a heading, not a table row and not a bullet, which is all the structural scans
 * ask.
 *
 * Fence LENGTH is tracked, not just presence: a ````-delimited block may legally
 * contain ``` ones, and a length-blind toggle reads the inner opener as the outer
 * closer. `packages/core/scripts/lint-command-structure.js` had exactly that bug and
 * reported a false positive on a real document; this matches its corrected form.
 */
function maskFencedLines(lines) {
  const out = lines.slice();
  let openLen = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(`{3,})/.exec(lines[i]);
    if (m) {
      const len = m[1].length;
      if (openLen === 0) {
        openLen = len;
        out[i] = '';
        continue;
      }
      if (len >= openLen) {
        openLen = 0;
        out[i] = '';
        continue;
      }
      // A shorter fence inside a longer block is ordinary content.
    }
    if (openLen > 0) out[i] = '';
  }
  return out;
}

function headingContains(text, phrase) {
  return text.toLowerCase().includes(phrase.toLowerCase());
}

/** Strip markdown emphasis/code markers from a cell of text: `**bold**`, `~~strike~~`, `` `code` ``. */
function stripMarkup(text) {
  return text.replace(/~~/g, '').replace(/\*\*/g, '').replace(/`/g, '').trim();
}

function isStruckThrough(rawCell) {
  const t = rawCell.trim();
  return /^~~.*~~$/.test(t);
}

/** Split a table row line into trimmed cell strings. Handles a leading/trailing pipe and
 * `\|` escaped pipes inside a cell. */
function splitRowCells(line) {
  const m = TABLE_ROW_RE.exec(line);
  const inner = m ? m[1] : line;
  const cells = [];
  let current = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '\\' && inner[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function splitLines(markdown) {
  return normalizeLineEndings(markdown).split('\n');
}

// ---------------------------------------------------------------------------
// Section / table extraction
// ---------------------------------------------------------------------------

/**
 * Find the first heading whose text loosely contains `phrase`, and the span of lines it owns
 * (up to, but not including, the next heading whose level is <= the found heading's level).
 * Returns null when no such heading exists.
 */
/**
 * `strategy: 'first'` (default) returns the first matching heading. `strategy: 'last'` returns
 * the last one — used for "Could Not Verify" / "Open Questions", which trd-authoring.md places
 * as terminal sections and which are also the two headings most likely to appear quoted inline
 * in prose describing this very matching rule (e.g. a line-wrapped `` `## Open Questions` ``
 * inside a sentence forms a syntactically real, but unintended, ATX heading — observed at
 * implement-trd-rework.md:85). Preferring the last match favours the canonical terminal section
 * over an accidental collision earlier in the document.
 */
function findSection(lines, phrase, { fromIndex = 0, strategy = 'first' } = {}) {
  let found = null;
  for (let i = fromIndex; i < lines.length; i++) {
    const lvl = headingLevel(lines[i]);
    if (lvl == null) continue;
    const text = headingText(lines[i]);
    if (text && headingContains(text, phrase)) {
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        const jLvl = headingLevel(lines[j]);
        if (jLvl != null && jLvl <= lvl) {
          end = j;
          break;
        }
      }
      const section = { headingIndex: i, level: lvl, text, start: i + 1, end };
      if (strategy === 'first') return section;
      found = section; // strategy === 'last': keep overwriting, return the final one found
    }
  }
  return found;
}

/**
 * Scan [start, end) for GFM-style tables: a `|`-delimited header row immediately followed by a
 * separator row, then data rows until a non-table line. Multiple tables in one span are all
 * returned, in document order.
 */
function findTables(lines, start, end) {
  const tables = [];
  let i = start;
  while (i < end) {
    const line = lines[i];
    if (
      TABLE_ROW_RE.test(line) &&
      i + 1 < end &&
      TABLE_ROW_RE.test(lines[i + 1]) &&
      SEPARATOR_ROW_RE.test(lines[i + 1])
    ) {
      const headerCells = splitRowCells(line);
      const headerLine = i;
      let j = i + 2;
      const dataRows = [];
      while (j < end && TABLE_ROW_RE.test(lines[j])) {
        dataRows.push({ line: j, cells: splitRowCells(lines[j]) });
        j++;
      }
      tables.push({ headerLine, headerCells, dataRows });
      i = j;
      continue;
    }
    i++;
  }
  return tables;
}

/** Is `header` an "ID" column? Deliberately narrow (`id` / `task id`, whole-word) rather than a
 * bare substring test — `.includes('id')` also matches inside "Provided", "evidence", "Rapid",
 * etc., which silently steals the id role from later, unrelated columns in some tables. */
function isIdHeader(header) {
  return /^(task\s+)?id$/i.test(header.trim());
}

/** Word-boundary substring test — avoids "verdict".includes(...) style false positives that a
 * bare `.includes()` on short keywords is prone to. */
function headerHasWord(header, word) {
  return new RegExp(`\\b${word}`, 'i').test(header);
}

/** Map a table's own header row to column roles. Column identity is keyed on THIS table's
 * header, not a fixed width or a fixed schema — a 5-column and a 6-column Master Task List
 * table are both valid, per §3.1's resolution of the discipline-judgment.md/implement-trd-rework.md
 * disagreement. First matching column wins each role; later columns never steal it. */
function mapTaskColumns(headerCells) {
  const roles = {};
  headerCells.forEach((raw, idx) => {
    const h = raw.toLowerCase();
    if (roles.id === undefined && isIdHeader(raw)) roles.id = idx;
    else if (roles.description === undefined && headerHasWord(h, 'description')) roles.description = idx;
    else if (roles.taskTitle === undefined && headerHasWord(h, 'task')) roles.taskTitle = idx;
    else if (roles.serves === undefined && headerHasWord(h, 'serves')) roles.serves = idx;
    else if (roles.skills === undefined && headerHasWord(h, 'skills')) roles.skills = idx;
    else if (roles.dependencies === undefined && headerHasWord(h, 'dependenc')) roles.dependencies = idx;
    else if (roles.acceptance === undefined && headerHasWord(h, 'acceptance')) roles.acceptance = idx;
  });
  return roles;
}

function mapOpenQuestionColumns(headerCells) {
  const roles = {};
  headerCells.forEach((raw, idx) => {
    if (roles.id === undefined && isIdHeader(raw)) roles.id = idx;
    else if (roles.question === undefined && headerHasWord(raw, 'question')) roles.question = idx;
  });
  // "assumed" column: prefer the template's own "What I assumed" header, then an explicit
  // default/ships column, then a bare answer, then a verdict.
  const priorities = ['assum', 'default', 'answer', 'verdict'];
  for (const p of priorities) {
    const idx = headerCells.findIndex((c) => headerHasWord(c, p));
    if (idx !== -1) {
      roles.assumed = idx;
      break;
    }
  }
  return roles;
}

function mapCouldNotVerifyColumns(headerCells) {
  const roles = {};
  headerCells.forEach((raw, idx) => {
    const h = raw.toLowerCase();
    if (roles.claim === undefined && headerHasWord(h, 'claim')) roles.claim = idx;
    else if (roles.check === undefined && (headerHasWord(h, 'why') || headerHasWord(h, 'how') || headerHasWord(h, 'check')))
      roles.check = idx;
  });
  // Fallback for a plain two-column table with no matching header text.
  if (roles.claim === undefined && headerCells.length >= 1) roles.claim = 0;
  if (roles.check === undefined && headerCells.length >= 2) roles.check = 1;
  return roles;
}

// ---------------------------------------------------------------------------
// Cell-level parsing
// ---------------------------------------------------------------------------

function parseCommaList(rawCell) {
  const cleaned = stripMarkup(rawCell);
  if (!cleaned) return [];
  return cleaned
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseDependencies(rawCell) {
  const cleaned = stripMarkup(rawCell);
  if (!cleaned || /^none$/i.test(cleaned)) return [];
  const matches = cleaned.match(ID_TOKEN_RE);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

// ---------------------------------------------------------------------------
// Master Task List -> tasks + phases
// ---------------------------------------------------------------------------

function parseMasterTaskList(lines, warnings, filePath) {
  const section = findSection(lines, 'Master Task List');
  if (!section) {
    const where = filePath ? ` in ${filePath}` : '';
    throw new Error(`No "Master Task List" heading found${where}`);
  }

  // Split the section into phase spans. Phase headings are matched by TEXT ("Phase <n>"),
  // never by section number, and the separator between the number and the name is not fixed
  // (":" vs em-dash vs plain "-"). See §3.1.
  const phaseHeadings = [];
  for (let i = section.start; i < section.end; i++) {
    const lvl = headingLevel(lines[i]);
    if (lvl == null) continue;
    const text = headingText(lines[i]);
    const m = text && PHASE_TEXT_RE.exec(text);
    if (m) phaseHeadings.push({ index: i, level: lvl, num: Number(m[1]), text });
  }

  const phases = {};
  const phaseSpans = [];

  if (phaseHeadings.length === 0) {
    // No phase headings at all — single implicit phase covering the whole section. This is a
    // structural default (no content was guessed), not an interpretation of task content.
    phases[1] = null;
    phaseSpans.push({ num: 1, start: section.start, end: section.end });
    warnings.push(
      'No "Phase <n>" heading found in Master Task List section; all tasks assigned to phase 1'
    );
  } else {
    for (let k = 0; k < phaseHeadings.length; k++) {
      const ph = phaseHeadings[k];
      let end = section.end;
      for (let n = k + 1; n < phaseHeadings.length; n++) {
        if (phaseHeadings[n].level <= ph.level) {
          end = phaseHeadings[n].index;
          break;
        }
      }
      // Also stop at any non-phase heading of level <= this phase heading's level.
      for (let j = ph.index + 1; j < end; j++) {
        const jLvl = headingLevel(lines[j]);
        if (jLvl != null && jLvl <= ph.level) {
          end = j;
          break;
        }
      }
      if (!(ph.num in phases)) {
        // Name = whatever follows the "Phase <n>" token in the heading text, with its
        // separator stripped. Anything BEFORE "Phase <n>" (a section number like "4.2 ") is
        // discarded too — the section number is not part of the phase's name.
        const m = PHASE_TEXT_RE.exec(ph.text);
        const afterPhaseToken = m ? ph.text.slice(m.index + m[0].length) : ph.text;
        const name = afterPhaseToken.replace(/^\s*[:—–-]\s*/, '').trim();
        phases[ph.num] = name || null;
      }
      phaseSpans.push({ num: ph.num, start: ph.index + 1, end });
    }
  }

  const tasks = [];
  const seenIds = new Map(); // id -> true, first occurrence wins

  for (const span of phaseSpans) {
    const tables = findTables(lines, span.start, span.end);
    for (const table of tables) {
      const roles = mapTaskColumns(table.headerCells);
      if (roles.id === undefined) continue; // not a task table (no ID-shaped column)
      const expectedCols = table.headerCells.length;

      for (const row of table.dataRows) {
        if (row.cells.length !== expectedCols) {
          warnings.push(
            `Malformed table row (expected ${expectedCols} columns, got ${row.cells.length}) at line ${
              row.line + 1
            }`
          );
          continue;
        }

        const rawId = row.cells[roles.id];
        if (isStruckThrough(rawId)) continue; // retirement record, not a live task

        // A [LIVE] marker written in the ID cell is a marker, not part of the ID.
        const idHasLive = LIVE_MARKER_RE.test(rawId);
        const id = stripMarkup(rawId.replace(/\[LIVE\]/g, ''));
        if (!id) continue;

        if (seenIds.has(id)) {
          warnings.push(`Duplicate task id: ${id} (kept first occurrence, ignored row at line ${row.line + 1})`);
          continue;
        }
        seenIds.set(id, true);

        const descriptionCell = roles.description !== undefined ? row.cells[roles.description] : '';
        const taskTitleCell = roles.taskTitle !== undefined ? row.cells[roles.taskTitle] : '';
        let description;
        if (taskTitleCell && descriptionCell) {
          description = `${stripMarkup(taskTitleCell)}: ${stripMarkup(descriptionCell)}`;
        } else if (descriptionCell) {
          description = stripMarkup(descriptionCell);
        } else {
          description = stripMarkup(taskTitleCell);
        }

        // The cell text as written, markup kept; bead task titles are built from it.
        let rawDescription;
        if (taskTitleCell && descriptionCell) {
          rawDescription = `${taskTitleCell.trim()}: ${descriptionCell.trim()}`;
        } else {
          rawDescription = (descriptionCell || taskTitleCell || '').trim();
        }

        const rawDescriptionForLiveCheck = `${taskTitleCell} ${descriptionCell}`;

        tasks.push({
          id,
          description,
          rawDescription,
          serves: roles.serves !== undefined ? parseCommaList(row.cells[roles.serves]) : [],
          skills: roles.skills !== undefined ? parseCommaList(row.cells[roles.skills]) : [],
          dependencies:
            roles.dependencies !== undefined ? parseDependencies(row.cells[roles.dependencies]) : [],
          acceptance: roles.acceptance !== undefined ? stripMarkup(row.cells[roles.acceptance]) : '',
          phase: span.num,
          live: idHasLive || LIVE_MARKER_RE.test(rawDescriptionForLiveCheck),
        });
      }
    }
  }

  // Unknown dependency IDs -> warning, not fatal. The graph module decides whether it matters.
  // Range-notation tokens (e.g. "DISC-P001..P004") are not individually verifiable and are
  // skipped rather than flagged as unknown.
  const knownIds = new Set(tasks.map((t) => t.id));
  for (const task of tasks) {
    for (const dep of task.dependencies) {
      if (dep.includes('..')) continue;
      if (dep === task.id) continue;
      if (!knownIds.has(dep)) {
        warnings.push(`Task ${task.id} depends on unknown task id: ${dep}`);
      }
    }
  }

  return { tasks, phases };
}

// ---------------------------------------------------------------------------
// Task Grounding (§10 of trd-authoring.md; "## 9. Task Grounding" in practice)
// ---------------------------------------------------------------------------

const GROUNDING_FIELD_KEYS = {
  touches: 'touches',
  reuse: 'reuse',
  replaces: 'replaces',
  follow: 'follow',
  careful: 'careful',
  decision: 'decision',
};

function splitGroundingFieldBody(label, body) {
  const trimmed = body.trim();
  if (!trimmed) return [];
  if (label === 'touches') {
    const backticked = trimmed.match(/`([^`]+)`/g);
      if (backticked) {
        // Not every backticked span in a Touches body is a path. Grounding prose carries
        // evidence markers and symbol names in the same code spans -- [ran cmp] and
        // smoke_write_trd() both surfaced as "files" before this filter, which fabricates
        // conflict edges: task-graph.js then serializes two tasks that share nothing. A false
        // conflict costs parallelism silently, which is the harder failure to notice.
        const isPathLike = (t) => t.includes('/') || /\.[A-Za-z0-9]{1,6}$/.test(t);
        return Array.from(
          new Set(backticked.map((s) => s.replace(/`/g, '').trim()))
        ).filter((t) => t && isPathLike(t));
      }
    return trimmed
      .split(',')
      .map((s) => stripMarkup(s))
      .filter(Boolean);
  }
  if (NUMBERED_SUBITEM_RE.test(trimmed)) {
    return trimmed
      .split(NUMBERED_SUBITEM_RE)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [trimmed];
}

function collectGroundingBlocks(lines, section, blocks) {
  // Per-task grounding blocks are subheadings within the section, one per task ID, e.g.
  // "### ITR-B001 — `packages/core/lib/trd-parser.js`".
  for (let i = section.start; i < section.end; i++) {
    const lvl = headingLevel(lines[i]);
    if (lvl == null) continue;
    const text = headingText(lines[i]);
    if (!text) continue;
    const m = /^`?([A-Za-z][A-Za-z0-9]*-[A-Za-z0-9]+)`?/.exec(text);
    if (!m) continue;
    let end = section.end;
    for (let j = i + 1; j < section.end; j++) {
      const jLvl = headingLevel(lines[j]);
      if (jLvl != null && jLvl <= lvl) {
        end = j;
        break;
      }
    }
    blocks.push({ id: m[1], start: i + 1, end });
  }
}

function parseGrounding(lines, tasks, warnings) {
  const grounding = {};
  // The FIRST heading containing "Task Grounding" is not necessarily the real section: an
  // earlier prose heading (e.g. "How Task Grounding works") would hide it. Take the first
  // matching section that actually holds task-id blocks.
  const blocks = [];
  let section = findSection(lines, 'Task Grounding');
  while (section && blocks.length === 0) {
    collectGroundingBlocks(lines, section, blocks);
    section = findSection(lines, 'Task Grounding', { fromIndex: section.start });
  }

  for (const block of blocks) {
    if (grounding[block.id]) continue; // first occurrence wins

    const fields = { touches: [], reuse: [], replaces: [], follow: [], careful: [], decision: [] };
    let currentLabel = null;
    let currentBody = '';

    const flush = () => {
      if (!currentLabel) return;
      const key = GROUNDING_FIELD_KEYS[currentLabel.toLowerCase()];
      // A label (e.g. "Careful") may appear more than once in one block — append rather than
      // overwrite, so a second occurrence doesn't silently discard the first.
      fields[key] = fields[key].concat(splitGroundingFieldBody(key, currentBody));
      currentLabel = null;
      currentBody = '';
    };

    for (let i = block.start; i < block.end; i++) {
      const line = lines[i];
      const fieldMatch = BULLET_FIELD_RE.exec(line);
      if (fieldMatch) {
        flush();
        currentLabel = fieldMatch[1];
        currentBody = fieldMatch[2];
        continue;
      }
      if (currentLabel) {
        if (ANY_BULLET_RE.test(line) && !/^\s{2,}/.test(line)) {
          // A new, unrecognized top-level bullet ends the current field's body.
          flush();
          continue;
        }
        currentBody += '\n' + line;
      }
    }
    flush();

    const result = {};
    for (const key of Object.keys(fields)) {
      if (fields[key].length > 0) result[key] = fields[key];
    }
    if (!result.touches) {
      warnings.push(`Grounding block for ${block.id} is missing the mandatory Touches field`);
      result.touches = [];
    }
    grounding[block.id] = result;
  }

  return grounding;
}

// ---------------------------------------------------------------------------
// Open Questions
// ---------------------------------------------------------------------------

function parseOpenQuestions(lines, warnings) {
  const section = findSection(lines, 'Open Questions', { strategy: 'last' });
  if (!section) return [];

  const results = [];
  const tables = findTables(lines, section.start, section.end);
  for (const table of tables) {
    const roles = mapOpenQuestionColumns(table.headerCells);
    if (roles.id === undefined) continue;

    // Which heading (if any) most closely precedes this table, to inherit an owner-only marker
    // stated only in the subsection heading rather than in the row text itself.
    let headingForTable = '';
    for (let j = table.headerLine; j >= section.start; j--) {
      const lvl = headingLevel(lines[j]);
      if (lvl != null) {
        headingForTable = headingText(lines[j]) || '';
        break;
      }
    }

    for (const row of table.dataRows) {
      if (row.cells.length !== table.headerCells.length) {
        warnings.push(
          `Malformed Open Questions row (expected ${table.headerCells.length} columns, got ${
            row.cells.length
          }) at line ${row.line + 1}`
        );
        continue;
      }
      const id = stripMarkup(row.cells[roles.id]);
      if (!id) continue;
      const question = roles.question !== undefined ? stripMarkup(row.cells[roles.question]) : '';
      const assumed = roles.assumed !== undefined ? stripMarkup(row.cells[roles.assumed]) : '';
      const rawRowText = row.cells.join(' ');
      const ownerOnly = OWNER_ONLY_RE.test(rawRowText) || OWNER_ONLY_RE.test(headingForTable);
      results.push({ id, question, assumed, ownerOnly });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Decided Questions, and what /refine-trd hands back from them
// ---------------------------------------------------------------------------

/**
 * Rows of the `## Decided Questions` table /refine-trd writes when it closes a question.
 * A row whose cell count does not match its header is reported by line, never dropped silently:
 * it may hold a decision taken for the owner.
 *
 * @returns {{rows: {id:string, question:string, decision:string, reasoning:string, verdict:string}[], malformed: number[]}}
 */
function parseDecidedQuestions(markdown) {
  const lines = maskFencedLines(splitLines(markdown));
  const section = findSection(lines, 'Decided Questions', { strategy: 'last' });
  const rows = [];
  const malformed = [];
  if (!section) return { rows, malformed };
  for (const table of findTables(lines, section.start, section.end)) {
    const idCol = table.headerCells.findIndex((c) => isIdHeader(c));
    if (idCol === -1) continue;
    const col = (word) => table.headerCells.findIndex((c) => headerHasWord(c, word));
    const cols = { question: col('question'), decision: col('decision'), reasoning: col('reasoning'), verdict: col('verdict') };
    for (const row of table.dataRows) {
      if (row.cells.length !== table.headerCells.length) {
        malformed.push(row.line + 1);
        continue;
      }
      const cell = (i) => (i === -1 ? '' : stripMarkup(row.cells[i]));
      const id = cell(idCol);
      if (!id) continue;
      rows.push({
        id,
        question: cell(cols.question),
        decision: cell(cols.decision),
        reasoning: cell(cols.reasoning),
        verdict: cell(cols.verdict),
      });
    }
  }
  return { rows, malformed };
}

const isOwnerCall = (row) => /^OWNER-CALL\b/.test(row.verdict);
const sentence = (text) => text.replace(/[.\s]+$/, '');
const unreadable = (malformed) =>
  malformed.map((n) => `Decided Questions row at line ${n} is malformed: read it in the TRD`);

/**
 * One line per decision /refine-trd took for the owner, each opening with its id, for a readout's
 * DECISIONS. Printed by code because live runs that wrote these from memory left the ids out.
 */
function ownerCallLines(markdown) {
  const { rows, malformed } = parseDecidedQuestions(markdown);
  return [
    ...rows.filter(isOwnerCall).map(
      (r) => `Taken for you (${r.id}): ${sentence(r.question)} → ${sentence(r.decision)}. Why: ${sentence(r.reasoning)}.`
    ),
    ...unreadable(malformed),
  ];
}

/** What still stands under Open Questions, in words; '' when nothing does (/plan's zero rule). */
function standingQuestions(markdown) {
  const { openQuestions, warnings } = parseTrd(markdown);
  if (openQuestions.length) return openQuestions.map((q) => `${q.id}: ${sentence(q.question)}`).join('; ');
  const bad = warnings.find((w) => /^Malformed Open Questions row/.test(w));
  if (bad) return bad;
  const lines = maskFencedLines(splitLines(markdown));
  const section = findSection(lines, 'Open Questions', { strategy: 'last' });
  if (!section) return '';
  const prose = lines.slice(section.start, section.end).filter((l) => l.trim() && !TABLE_ROW_RE.test(l));
  const uncounted =
    findTables(lines, section.start, section.end).some((t) => t.dataRows.length) ||
    (prose.length > 0 && !/^\W*none\b/i.test(prose[0]));
  return uncounted ? 'the Open Questions section holds text that cannot be counted as questions' : '';
}

/**
 * What a chained /refine-trd hands its caller: an OWNER-CALL line per decision taken for the
 * owner, then one return line. Read from the TRD, so it cannot be forgotten or disagree with it.
 * Counts cover the whole Decided Questions table, earlier runs included.
 */
function refineReturnLines(markdown) {
  const { rows, malformed } = parseDecidedQuestions(markdown);
  const calls = rows.filter(isOwnerCall);
  let stuck;
  try {
    stuck = standingQuestions(markdown);
  } catch (err) {
    stuck = `the TRD cannot be read: ${err.message}`;
  }
  return [
    ...calls.map((r) => `OWNER-CALL ${sentence(r.question)} (${r.id}): ${sentence(r.decision)}. Why: ${sentence(r.reasoning)}.`),
    ...unreadable(malformed),
    stuck
      ? `[STATUS: /refine-trd] RETURN → STUCK: ${stuck}`
      : `[STATUS: /refine-trd] RETURN → complete, ${rows.length} questions closed, ${calls.length} OWNER-CALL`,
  ];
}

// ---------------------------------------------------------------------------
// Could Not Verify
// ---------------------------------------------------------------------------

/**
 * The TRD's top-level `## Decision` section: the approach chosen, and why an
 * alternative was rejected.
 *
 * WHY THIS IS PARSED AT ALL. A blind audit (2026-08-23) traced every placeholder
 * `/implement-trd` §3.5 enumerates and found the `## Decision` section reaches NO
 * implementer by any route. The only working carrier was the author manually
 * duplicating the sentence into each task's `**Follow:**` bullet — under a field
 * whose own instruction calls it "an existing pattern in this repository", which
 * for a decision being made right now is simply untrue.
 *
 * The cost of the gap is measured: FIX-001 was told to emit `{}` while FIX-002,
 * a different agent, wrote a test asserting the opposite. The phase gate caught
 * it, but only after a failed gate and a repair pass.
 *
 * Returns '' when absent, which is the common and legitimate case — most TRDs
 * record decisions in their Key Technical Decisions table instead.
 */
function parseDecision(lines, structural = lines) {
  // Bounds from the masked copy so a fenced "## Decision" cannot define the section;
  // text from the original so a decision that quotes code keeps it.
  const section = findSection(structural, 'Decision');
  if (!section) return '';
  return lines
    .slice(section.start, section.end)
    .join('\n')
    .replace(/^#+\s*Decision\s*$/im, '')
    .trim();
}

function parseCouldNotVerify(lines, warnings) {
  const section = findSection(lines, 'Could Not Verify', { strategy: 'last' });
  if (!section) return [];

  const results = [];
  const tables = findTables(lines, section.start, section.end);
  for (const table of tables) {
    const roles = mapCouldNotVerifyColumns(table.headerCells);
    if (roles.claim === undefined || roles.check === undefined) continue;
    for (const row of table.dataRows) {
      if (row.cells.length !== table.headerCells.length) {
        warnings.push(
          `Malformed Could Not Verify row (expected ${table.headerCells.length} columns, got ${
            row.cells.length
          }) at line ${row.line + 1}`
        );
        continue;
      }
      const claim = stripMarkup(row.cells[roles.claim]);
      const check = stripMarkup(row.cells[roles.check]);
      if (!claim && !check) continue;
      results.push({ claim, check });
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Deferred by design

/**
 * Tasks a TRD states, in its own text, cannot complete in a normal implementation run.
 *
 * WHY THIS EXISTS. Two tasks in a real TRD read "delete the drained consumer ONE DEPLOY
 * CYCLE AFTER LSA-B013 reaches the target environment" and "[LIVE] end-to-end verification
 * on a real trip day". Both were dispatched into a single 6.42-hour run that could not, by
 * their own wording, finish them. They produced half-finished `wip` commits and days of
 * cleanup, because a deferral nobody PREDICTED arrives looking like a failure.
 *
 * `/create-trd`'s sizing stage writes this section; `/implement-trd` reads it and reports
 * those tasks as planned deferrals rather than attempting them. Same shape as
 * `Could Not Verify` and `Open Questions`, and parsed the same way.
 *
 * Absent section => empty array. Most TRDs defer nothing and that is the correct answer.
 */
function parseDeferred(lines, warnings) {
  const section = findSection(lines, 'Deferred by design', { strategy: 'last' });
  if (!section) return [];

  const results = [];
  for (const table of findTables(lines, section.start, section.end)) {
    const roles = {};
    table.headerCells.forEach((h, i) => {
      if (roles.id === undefined && headerHasWord(h, 'task')) roles.id = i;
      else if (roles.why === undefined && /why|reason/i.test(h)) roles.why = i;
    });
    if (roles.id === undefined) continue;
    for (const row of table.dataRows) {
      if (row.cells.length !== table.headerCells.length) {
        warnings.push(
          `Malformed Deferred by design row (expected ${table.headerCells.length} columns, got ${
            row.cells.length
          }) at line ${row.line + 1}`
        );
        continue;
      }
      const id = stripMarkup(row.cells[roles.id]);
      if (!id) continue;
      results.push({ id, why: roles.why !== undefined ? stripMarkup(row.cells[roles.why]) : '' });
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @param {string} markdown  full TRD text
 * @param {{path?: string}} [opts]
 * @returns {{
 *   tasks: object[],
 *   phases: Object<number,string|null>,
 *   grounding: Object<string,object>,
 *   couldNotVerify: {claim:string, check:string}[],
 *   openQuestions: {id:string, question:string, assumed:string, ownerOnly:boolean}[],
 *   warnings: string[]
 * }}
 */
/**
 * Extract the agent each task is assigned to, from the Execution Plan's Session
 * Details (§5.2). The template `create-trd.md` emits blocks shaped:
 *
 *     **Session 1A: Sunstone read**
 *     - Tasks: ITR-P001, ITR-P002
 *     - Agent: @backend-implementer
 *
 * The TRD's author already decided which specialist each task needs, with the whole
 * design in front of it. The pre-rework command honoured that (`trdTask.assignee`);
 * the rework dropped it and fell back to keyword-matching the task description, which
 * is a strictly worse signal — it re-derives, from a one-line summary, a decision the
 * architect made from the full context.
 *
 * Returns { taskId: 'backend-implementer', ... }. Absent section, malformed block,
 * unknown task id, or an agent token that is not shaped like an agent name yields no
 * entry rather than a guess: an assignment nobody wrote is exactly the
 * manufactured-requirement failure this project keeps finding elsewhere.
 */

/**
 * Agent names in this framework are lowercase kebab-case with at least one hyphen
 * (`backend-implementer`, `verify-app`, `agent-implementer`). The shape check matters
 * because the fallback scan widens to the WHOLE Execution Plan when a TRD has no
 * "Session Details" heading, and that span routinely carries prose bullets such as
 * `- Agents: 3 in parallel` — which the Agent: pattern otherwise matches, yielding the
 * agentType `"3"`. `task.agent` OUTRANKS the keyword fallback in implement-trd §3.3, so
 * a junk value does not degrade to a sane default; it replaces one.
 */
const AGENT_NAME_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;

/** A `**Session 2A: ...**`/`#### Phase 2` line starts a new block. */
const SESSION_BOUNDARY_RE = /^\s*(?:#{1,6}\s|Session\b|Phase\b)/i;

function parseSessionAgents(lines, tasks, warnings) {
  const known = new Set(tasks.map((t) => t.id));
  const section = findSection(lines, 'Session Details') || findSection(lines, 'Execution Plan');
  const assignments = {};
  if (!section) return assignments;

  let pending = [];
  for (const raw of lines.slice(section.start, section.end)) {
    // Strip bold markers before matching: the template writes `- **Tasks:** A, B`, where
    // the colon sits INSIDE the emphasis. Normalising once beats a pattern that has to
    // allow the colon on either side of the asterisks.
    const line = raw.replace(/\*\*/g, '');
    const tasksMatch = /^\s*[-*]\s*Tasks?\s*:\s*(.+)$/i.exec(line);
    if (tasksMatch) {
      // A new Tasks: line supersedes any un-paired previous one — a session block
      // missing its Agent: line must not leak its ids into the next block's agent.
      pending = parseCommaList(tasksMatch[1]).filter((id) => known.has(id));
      continue;
    }
    const agentMatch = /^\s*[-*]\s*Agents?\s*:\s*@?([A-Za-z0-9-]+)/i.exec(line);
    if (agentMatch) {
      const agent = agentMatch[1];
      if (!AGENT_NAME_RE.test(agent)) {
        warnings.push(
          `"${agent}" in Session Details is not shaped like an agent name — ignoring the assignment for ${pending.join(', ') || '(no pending tasks)'}`
        );
        pending = [];
        continue;
      }
      for (const id of pending) {
        if (assignments[id] && assignments[id] !== agent) {
          warnings.push(
            `${id} is assigned to both "${assignments[id]}" and "${agent}" in Session Details — using the first`
          );
          continue;
        }
        assignments[id] = agent;
      }
      pending = [];
      continue;
    }
    // Clearing `pending` only on the next Tasks: line leaves the no-Agent-line guard
    // order-dependent: a block that writes `- Agent:` BEFORE `- Tasks:` would absorb
    // the previous unpaired block's ids. A block boundary drops them instead.
    if (SESSION_BOUNDARY_RE.test(line)) pending = [];
  }
  return assignments;
}

function parseTrd(markdown, opts = {}) {
  const warnings = [];
  const lines = splitLines(markdown);
  // Structure comes from the masked copy; prose that legitimately CONTAINS a fence
  // (the Decision section, say) is still read from the original.
  const structural = maskFencedLines(lines);

  const { tasks, phases } = parseMasterTaskList(structural, warnings, opts.path);

  if (tasks.length === 0) {
    warnings.push(
      'Master Task List section found but zero tasks were parsed from it — check for a table shape this parser does not recognize (e.g. a bullet-list task format)'
    );
  }

  const grounding = parseGrounding(structural, tasks, warnings);

  // Warn on the OUTCOME — a task ended up with no grounding — rather than on each
  // cause. The causes are open-ended and were all SILENT: a block simply omitted,
  // a task id with no hyphen (the block regex requires one), or a heading loosely
  // containing "Task Grounding" capturing the section. The existing
  // missing-Touches warning fires per BLOCK, so zero blocks meant zero warnings.
  //
  // Not fatal: a TRD may legitimately have tasks without grounding, and
  // implement-trd §3.5 handles that by omitting the <grounding> element. This is
  // about visibility. Grounding is the highest-value element in a task prompt —
  // losing it silently means the implementer invents its own file list.
  const ungrounded = tasks.filter((t) => !grounding[t.id]).map((t) => t.id);
  if (ungrounded.length > 0 && tasks.length > 0) {
    warnings.push(
      Object.keys(grounding).length === 0
        ? `No grounding block matched any task (${ungrounded.length} task(s): ${ungrounded.join(', ')}) — check the "Task Grounding" section exists and its "### <task-id>" headings match the Master Task List ids`
        : `No grounding block for: ${ungrounded.join(', ')}`
    );
  }
  const sessionAgents = parseSessionAgents(structural, tasks, warnings);
  for (const task of tasks) {
    if (sessionAgents[task.id]) task.agent = sessionAgents[task.id];
    // Resolve the implementer HERE so the parse output is self-contained: the command
    // copies a field instead of applying a three-step rule from its own prompt. That rule
    // (implement-trd.md 3.3) was prose, and the smoke harness caught it being skipped --
    // the task went to the generic workflow subagent, which inherits the SESSION model and
    // so ran implementation on Opus rather than the Sonnet implementer. Never unset.
    task.agentType = resolveAgentType(task);
  }
  const couldNotVerify = parseCouldNotVerify(structural, warnings);
  const openQuestions = parseOpenQuestions(structural, warnings);
  const deferred = parseDeferred(structural, warnings);
  // Stamp the task objects too: task-graph.js and implement-trd both iterate tasks, and
  // making each one carry its own status avoids every consumer re-deriving it from a
  // separate array (which is how `task.live` ended up with no reader at all).
  const deferredIds = new Set(deferred.map((d) => d.id));
  for (const t of tasks) if (deferredIds.has(t.id)) t.deferred = true;
  const decision = parseDecision(lines, structural);

  return {
    tasks,
    phases,
    grounding,
    sessionAgents,
    couldNotVerify,
    openQuestions,
    deferred,
    decision,
    warnings,
  };
}

module.exports = {
  maskFencedLines,
  parseTrd,
  parseDecidedQuestions,
  ownerCallLines,
  refineReturnLines,
  parseSessionAgents,
  normalizeLineEndings,
  headingContains,
  findSection,
  findTables,
  splitRowCells,
};

// `node trd-parser.js <file.md>` prints the counts as JSON. Two flags print lines instead:
// `--refine-return` (what a chained /refine-trd hands back) and `--owner-calls` (the decisions
// taken for the owner, for a readout's DECISIONS).
if (require.main === module) {
  const fs = require('fs');
  const args = process.argv.slice(2);
  const path = args.find((a) => !a.startsWith('--'));
  const flags = args.filter((a) => a.startsWith('--'));
  const printers = { '--refine-return': refineReturnLines, '--owner-calls': ownerCallLines };
  if (!path || flags.length > 1 || flags.some((f) => !Object.hasOwn(printers, f))) {
    console.error('Usage: node trd-parser.js <path-to-trd.md> [--refine-return | --owner-calls]');
    process.exit(1);
  }
  const markdown = fs.readFileSync(path, 'utf8');
  if (flags.length) {
    console.log(printers[flags[0]](markdown).join('\n') || 'no decision was taken for the owner');
    process.exit(0);
  }
  const result = parseTrd(markdown, { path });
  console.log(
    JSON.stringify(
      {
        path,
        taskCount: result.tasks.length,
        phases: result.phases,
        groundingCount: Object.keys(result.grounding).length,
        openQuestionCount: result.openQuestions.length,
        couldNotVerifyCount: result.couldNotVerify.length,
        warnings: result.warnings,
      },
      null,
      2
    )
  );
}
