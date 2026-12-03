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
 * This file reproduces behaviour of these Sunstone files at commit c9a147fe, and they were
 * modified here (the plan is built from this project's parsed task-table TRD, not from
 * Sunstone's checklist TRD, so phases are always phase-format stories and a task's
 * description has no PRD-requirement or sub-item sections):
 *   packages/development/lib/scaffold-planner.js   (MAX_TITLE_CHARS and clampTitle, ~56-70;
 *                                                   epicPrefix, storyPrefix, taskPrefix, ~146-156;
 *                                                   buildImplTaskDescription, ~196-242;
 *                                                   checklistBlock, numberedBlock, joinSections, ~88-100;
 *                                                   buildScaffoldPlan: plan, epic, stories, tasks
 *                                                   and edge assembly, ~322-581)
 *   packages/development/lib/bead-refs.js          (toPosix, READ_FIRST_TEXT, buildReferencesBlock,
 *                                                   ~25-78)
 *   packages/development/lib/trd-parser.js         (extractTitle, extractSummary, ~249-283)
 *   packages/development/lib/estimate-actual.js    (ESTIMATE_RE, line 18)
 *
 * TRD -> a plan in Sunstone's `scaffold-plan` shape, and plan + existing beads -> the operations
 * still to run. Pure: nothing here reads a file, spawns a process or touches `br`. The one
 * dependency that does I/O at load time (`sunstone-reqs.js`, for `deriveSlug` and `phaseTitle`)
 * is required inside `buildPlan`, so loading this module does no work.
 *
 *   const { buildPlan, operations } = require('./beads-plan');
 *   const { ok, slug, plan } = buildPlan({ parsed: parseTrd(md, { path }), markdown: md, trdPath, prdPath });
 *   const { creates, edges, labelPrefixes } = operations(plan, new Map());
 */
'use strict';

const DEFAULT_PRIORITY = 2;

// br rejects a title over 500 Unicode code points and then refuses to load the whole tracker,
// so stay clear of the limit rather than at it.
const MAX_TITLE_CHARS = 480;

// Sunstone's estimate pattern (estimate-actual.js), case-insensitive: `(Nh)` or `(Est: Nh)`.
const ESTIMATE_RE = /\(\s*(?:est(?:imate)?\s*:?\s*)?(\d+(?:\.\d+)?)\s*h\b/i;
const ESTIMATE_RE_ALL = new RegExp(ESTIMATE_RE.source, 'gi');

const UNRESOLVED_SUFFIX = ' (UNRESOLVED)';
const READ_FIRST_TEXT =
  'read the TRD, TRD Task section, PRD and PRD Requirement above before any work on this bead.';

// ---------------------------------------------------------------------------
// Ported helpers
// ---------------------------------------------------------------------------

/**
 * Join a bead title prefix and its text, truncating the text on a word boundary (with an
 * ellipsis) so the whole title fits br's limit. Counts code points, as br does, so a surrogate
 * pair is never split. A title that already fits is unchanged.
 */
function clampTitle(prefix, text, max = MAX_TITLE_CHARS) {
  const chars = Array.from(String(text));
  const room = max - Array.from(prefix).length - 1; // 1 = the joining space
  if (chars.length <= room) return `${prefix} ${text}`;
  const head = chars.slice(0, Math.max(room - 1, 0)).join(''); // 1 = the ellipsis
  const lastSpace = head.lastIndexOf(' ');
  const cut = lastSpace > head.length / 2 ? head.slice(0, lastSpace) : head;
  return `${prefix} ${cut.trimEnd()}…`;
}

/** Normalise to a repo-style forward-slash path. */
function toPosix(p) {
  return String(p == null ? '' : p).replace(/\\/g, '/');
}

/**
 * Build the `## References` block text (no trailing newline).
 *
 * @param {Object} a
 * @param {string} a.trdPath            repo-relative TRD path
 * @param {string} [a.trdTaskId]        TRD task id (any case); omit for epic/story
 * @param {string} [a.prdPath]          repo-relative PRD path, or the raw reference when unresolved
 * @param {boolean} [a.prdUnresolved]   PRD named by the TRD but not found on disk
 * @param {string[]} [a.reqIds]         satisfied PRD requirement ids
 * @param {string[]} [a.acIds]
 * @param {string} [a.verifiesTaskId]   test beads only
 * @param {string} [a.parentEpicPrefix] e.g. "[trd:foo]"; omit for the epic
 * @returns {string}
 */
function buildReferencesBlock(a) {
  const o = a || {};
  const trd = toPosix(o.trdPath);
  const lines = ['## References', `TRD: ${trd}`];
  if (o.trdTaskId) lines.push(`TRD Task: ${trd}#${String(o.trdTaskId).toLowerCase()}`);
  const prd = toPosix(o.prdPath);
  if (prd) {
    lines.push(`PRD: ${prd}${o.prdUnresolved ? UNRESOLVED_SUFFIX : ''}`);
    if (!o.prdUnresolved) {
      for (const r of o.reqIds || []) {
        if (r) lines.push(`PRD Requirement: ${prd}#${String(r).toLowerCase()}`);
      }
    }
  }
  const acs = (o.acIds || []).filter(Boolean);
  if (acs.length) lines.push(`PRD ACs: ${acs.join(', ')}`);
  if (o.verifiesTaskId) lines.push(`Verifies Task: ${trd}#${String(o.verifiesTaskId).toLowerCase()}`);
  if (o.parentEpicPrefix) lines.push(`Parent Epic: ${o.parentEpicPrefix}`);
  lines.push(`Read-first: ${READ_FIRST_TEXT}`);
  return lines.join('\n');
}

/** The text of the first `# ` heading, trimmed; '' when there is none. */
function extractTitle(lines) {
  for (const line of lines) {
    const m = line.match(/^#\s+(.*)$/);
    if (m) return m[1].trim();
  }
  return '';
}

/**
 * First non-empty prose paragraph after the H1. Skips "Based on PRD:", blockquotes, and
 * horizontal rules. Truncates to 500 chars.
 */
function extractSummary(lines) {
  let h1Index = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^#\s+/.test(lines[i])) {
      h1Index = i;
      break;
    }
  }
  if (h1Index === -1) return '';

  for (let i = h1Index + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === '') continue;
    if (/^based on prd:/i.test(trimmed)) continue;
    if (/^prd:/i.test(trimmed)) continue;
    if (trimmed.startsWith('>')) continue; // blockquote
    if (/^-{3,}$/.test(trimmed)) continue; // horizontal rule
    if (/^#{1,6}\s/.test(trimmed)) break; // hit another heading before prose
    return trimmed.slice(0, 500);
  }
  return '';
}

// ---------------------------------------------------------------------------
// Title-prefix builders (the idempotency keys) and description helpers
// ---------------------------------------------------------------------------

const epicPrefix = (slug) => `[trd:${slug}]`;
const storyPrefix = (slug, n) => `[trd:${slug}:phase:${n}]`;
const taskPrefix = (slug, taskId) => `[trd:${slug}:task:${taskId}]`;

const checklistBlock = (items) => items.map((t) => `- [ ] ${t}`).join('\n');
const numberedBlock = (items) => items.map((t, i) => `${i + 1}. ${t}`).join('\n');
const joinSections = (sections) => sections.filter((s) => s !== null && s !== undefined).join('\n');

/** A task's description, in Sunstone's section order (buildImplTaskDescription). */
function taskDescription(task, ctx) {
  const acIds = task.serves.filter((s) => /^AC-/i.test(s));
  const sections = [
    `## Task: ${task.id}`,
    buildReferencesBlock({
      trdPath: ctx.trdPath, trdTaskId: task.id, prdPath: ctx.prdPath, acIds, parentEpicPrefix: epicPrefix(ctx.slug),
    }),
    '',
    `Satisfies: ${task.serves.join(', ')}`,
    `Target File: ${ctx.touches(task.id).join(', ')}`,
    'Actions:',
    numberedBlock([]), // this project's tasks carry no action list
    'Implementation AC:',
    checklistBlock(task.acceptance ? [task.acceptance] : []),
    `Dependencies: ${task.dependencies.join(', ')}`,
  ];
  return joinSections(sections);
}

// ---------------------------------------------------------------------------
// buildPlan
// ---------------------------------------------------------------------------

/**
 * Build Sunstone's `scaffold-plan` result from a parsed TRD.
 *
 * @param {Object} input
 * @param {Object} input.parsed     `parseTrd()` output (tasks, phases, grounding, warnings)
 * @param {string} input.markdown   the TRD text, for the H1 title and summary
 * @param {string} input.trdPath    repo-relative, forward slashes
 * @param {string|null} input.prdPath  from the TRD's `**Source PRD**` header, when that file exists
 * @returns {{ok: true, slug: string, plan: Object}}
 */
function buildPlan({ parsed, markdown, trdPath, prdPath }) {
  // Lazy: sunstone-reqs.js loads fs and child_process, and this module is on a hook's path.
  const { deriveSlug, phaseTitle } = require('./sunstone-reqs');
  const slug = deriveSlug(trdPath);
  const trd = toPosix(trdPath);
  const prd = prdPath ? toPosix(prdPath) : '';
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const title = extractTitle(lines);
  const summary = extractSummary(lines);
  const warnings = [];
  const refsBase = { trdPath: trd, prdPath: prd };
  const epicRef = epicPrefix(slug);

  const epic = {
    titlePrefix: epicRef,
    title: clampTitle(epicRef, `Implement TRD: ${title}`),
    type: 'epic',
    labels: [slug],
    priority: DEFAULT_PRIORITY,
    description: `${buildReferencesBlock(refsBase)}\n\n${summary}`,
    externalRef: trd,
  };

  const tasks = parsed.tasks || [];
  const phaseNumbers = Object.keys(parsed.phases || {}).map(Number).sort((a, b) => a - b);
  const storyPrefixByPhase = {};
  const stories = phaseNumbers.map((n) => {
    const prefix = storyPrefix(slug, n);
    storyPrefixByPhase[n] = prefix;
    const name = phaseTitle({ parsed }, parsed.phases[n]);
    const count = tasks.filter((t) => t.phase === n).length;
    return {
      phaseN: n,
      titlePrefix: prefix,
      title: clampTitle(prefix, name ? `Phase ${n}: ${name}` : `Phase ${n}`),
      type: 'feature',
      labels: [slug],
      priority: DEFAULT_PRIORITY,
      description: `${buildReferencesBlock({ ...refsBase, parentEpicPrefix: epicRef })}\n\nPhase ${n} of TRD: ${title}. Contains ${count} tasks.`,
      externalRef: trd,
      // Always null: our stories are phase-format (Sunstone: `phase.shippableState || null`).
      shippableState: null,
    };
  });

  const ctx = {
    slug, trdPath: trd, prdPath: prd,
    touches: (id) => ((parsed.grounding || {})[id] || {}).touches || [],
  };
  const known = new Set(tasks.map((t) => t.id));
  const planTasks = tasks.map((task) => {
    const prefix = taskPrefix(slug, task.id);
    const text = `- [ ] **${task.id}**: ${String(task.rawDescription ?? task.description ?? '').replace(/\s+/g, ' ').trim()}`;
    const entryTitle = clampTitle(prefix, text);
    const clamped = entryTitle !== `${prefix} ${text}`;
    const description = taskDescription(task, ctx);
    if ((text.match(ESTIMATE_RE_ALL) || []).length > 1) {
      warnings.push(`Task ${task.id} has more than one hour figure in its description — the first one is read as the estimate`);
    }
    return {
      id: task.id,
      phaseN: task.phase,
      titlePrefix: prefix,
      title: entryTitle,
      type: 'task',
      labels: [slug],
      priority: DEFAULT_PRIORITY,
      // The task's own text is not in its bead description, so keep it whole when the title was cut.
      description: clamped ? `Full title: ${text}\n\n${description}` : description,
      externalRef: `${trd}#${task.id.toLowerCase()}`,
      isTest: false,
      dependsOn: task.dependencies.slice(),
    };
  });

  // blockerId blocks blockedId.
  const deps = stories.map((s) => ({ type: 'story-blocks-epic', blockerId: s.titlePrefix, blockedId: epicRef }));
  for (const t of planTasks) {
    const sp = storyPrefixByPhase[t.phaseN];
    if (sp) deps.push({ type: 'task-blocks-story', blockerId: t.titlePrefix, blockedId: sp });
    else warnings.push(`Task ${t.id} belongs to phase ${t.phaseN} which has no story — task-blocks-story edge skipped`);
  }
  for (const t of planTasks) {
    for (const depId of t.dependsOn) {
      if (known.has(depId) && depId !== t.id) {
        deps.push({ type: 'task-depends', blockerId: taskPrefix(slug, depId), blockedId: t.titlePrefix });
      } else if (depId.includes('..')) {
        warnings.push(`Task ${t.id} depends on the range ${depId} — a range names no single task, dependency skipped`);
      } else {
        warnings.push(`Task ${t.id} depends on unknown task id ${depId} — dependency skipped`);
      }
    }
  }

  return {
    ok: true,
    slug,
    plan: { label: slug, epic, stories, tasks: planTasks, synthesizedTests: [], deps, warnings },
  };
}

// ---------------------------------------------------------------------------
// operations
// ---------------------------------------------------------------------------

/**
 * What a scaffold still has to do, given the beads already in the store.
 *
 * @param {Object} plan  the `plan` from buildPlan
 * @param {Map<string, {id: string, status: string, labels: string[]}>} existing  by title prefix
 * @returns {{creates: Object[], edges: {blockedPrefix: string, blockerPrefix: string}[], labelPrefixes: string[]}}
 *   `creates`: plan entries with no bead yet, epic then phases then tasks. `edges`: every plan
 *   edge (re-adding one is not an error). `labelPrefixes`: every entry whose bead lacks the label
 *   (a new bead is created without it; Sunstone labels after creation).
 */
function operations(plan, existing) {
  const entries = [plan.epic, ...plan.stories, ...plan.tasks];
  const have = existing || new Map();
  const creates = entries.filter((e) => !have.has(e.titlePrefix));
  const edges = plan.deps.map((d) => ({ blockedPrefix: d.blockedId, blockerPrefix: d.blockerId }));
  const labelPrefixes = entries
    .filter((e) => {
      const bead = have.get(e.titlePrefix);
      return !bead || !(bead.labels || []).includes(plan.label);
    })
    .map((e) => e.titlePrefix);
  return { creates, edges, labelPrefixes };
}

module.exports = {
  MAX_TITLE_CHARS,
  ESTIMATE_RE,
  clampTitle,
  buildReferencesBlock,
  extractTitle,
  extractSummary,
  buildPlan,
  operations,
};
