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
 * modified here (inputs read from this framework's TRD table, implement.json and audit index;
 * the REQ-NNN id filter dropped; self-tested tasks join the test index; the primary-test rule
 * prefers a self-tested task; a task with no test of its own counts, as its tests, the tasks
 * that directly depend on it and touch a test file (requirementStatus only); the declared
 * requirements, Objectives included, are the requirement universe of both outputs;
 * `npx --no-install`, `--` and a timeout on the test run):
 *   packages/development/lib/trd-checks.js                 (pct, requirementStatus)
 *   packages/development/lib/verify-requirements-evidence.js (buildChain)
 *   packages/development/lib/prd-parser.js                 (extractPrdContext, extractReqPriorities)
 *   packages/development/lib/trd-cli.js                    (slugify, deriveSlug, gitLines,
 *                                                           checkbox evidence, renderVerifyReport,
 *                                                           runReqStatus and its error form)
 *   packages/development/skills/completion-verification/SKILL.md (the completion report's template
 *                                                           and gap classes, Steps 1-6)
 *   packages/development/skills/ensemble-beads-build/references/phase-3-quality-gate.md
 *                                                          (the gate rule, result line and commit message)
 *
 * Requirement-status and traceability figures in Sunstone's form. Every verb of the CLI reads
 * `ensemble.sunstoneMetrics` through `sunstoneEnabled(root)` first; nothing is read or written
 * when it is not `true`.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseTrd } = require('./trd-parser');
const { objectiveRows } = require('./spec-scope');
const implementState = require('./implement-state');
const { sunstoneEnabled } = require('./sunstone-mode');

const OFF = 'sunstoneMetrics is off';
const NO_PHASE_WARNING = 'No "Phase <n>" heading found';
const TEST_TASK_RE = /-TEST(-S\d+)?$/i;
// A grounding Touches path that names a test file: our tasks carry their tests inside them.
const TEST_FILE_RE = /(?:\.(?:test|spec)\.[^/]+$)|(?:__tests__\/)|(?:(?:^|\/)test_[^/]+\.py$)|(?:_test\.(?:py|go)$)/;
// Sunstone's run-tests file filter.
const RUNNABLE_TEST_RE = /\.(test|spec)\.[jt]sx?$|__tests__\//;
const TEST_RUN_TIMEOUT_MS = 10 * 60 * 1000;

// ---------------------------------------------------------------------------
// Small utilities (trd-cli.js)
// ---------------------------------------------------------------------------

function slugify(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The TRD slug, from the filename only. */
function deriveSlug(trdPath) {
  const base = path.basename(String(trdPath || ''));
  return slugify(base.replace(/\.[^.]+$/, ''));
}

function gitLines(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

function pct(done, total) {
  return total === 0 ? null : Math.round((done / total) * 1000) / 10;
}

// ---------------------------------------------------------------------------
// PRD reading (prd-parser.js)
// ---------------------------------------------------------------------------

const REQ_RE = /^#{1,4}\s+(REQ-\d+)\s*(?:[—–-]|:)\s*(.+)/i;
const AC_RE = /^\s*(?:[-*+]\s+)?(?:\*\*)?(AC-\d+-\d+):?(?:\*\*)?:?\s*(.+)/i;
const REQ_PRIORITY_HEADING_RE = /^#{3,4}\s+(REQ-\d+)\s*:?\s*(.*)$/i;
const REQ_PRIORITY_SCOPE_END_RE = /^#{1,4}\s+/;
const REQ_PRIORITY_LINE_RE = /\*\*Priority:\*\*\s*(Must|Should|Could|Won'?t)/i;
const REQ_PRIORITY_INLINE_RE = /[[\(]\s*(Must|Should|Could|Wont|Won'?t)\s*[\])]\s*(?:\[|$)/i;

function normalizeMoscowTag(raw) {
  const tag = String(raw).toLowerCase();
  if (tag === "won't" || tag === 'wont') return "Won't";
  if (tag === 'must') return 'Must';
  if (tag === 'should') return 'Should';
  return 'Could';
}

/** `[{id, priority: 'Must'|'Should'|'Could'|"Won't"|null}]` from a PRD's REQ-NNN headings. */
function extractReqPriorities(prdMarkdown) {
  const text = String(prdMarkdown || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const reqs = [];
  let current = null;
  for (const line of text.split('\n')) {
    const headingMatch = line.match(REQ_PRIORITY_HEADING_RE);
    if (headingMatch) {
      current = { id: headingMatch[1].toUpperCase(), priority: null };
      const inlineMatch = (headingMatch[2] || '').match(REQ_PRIORITY_INLINE_RE);
      if (inlineMatch) current.priority = normalizeMoscowTag(inlineMatch[1]);
      reqs.push(current);
      continue;
    }
    if (REQ_PRIORITY_SCOPE_END_RE.test(line)) {
      current = null;
      continue;
    }
    if (!current || current.priority) continue;
    const priorityMatch = line.match(REQ_PRIORITY_LINE_RE);
    if (priorityMatch) current.priority = normalizeMoscowTag(priorityMatch[1]);
  }
  return reqs;
}

/** `{requirements: {id: {id, title, acIds}}}`: Sunstone's requirement map without the AC text. */
function extractPrdContext(prdMarkdown) {
  if (!prdMarkdown || typeof prdMarkdown !== 'string') return { requirements: {} };
  const lines = prdMarkdown.split('\n');
  const requirements = {};
  let i = 0;
  while (i < lines.length) {
    const reqMatch = lines[i].match(REQ_RE);
    if (!reqMatch) {
      i++;
      continue;
    }
    const id = reqMatch[1].toUpperCase();
    const title = reqMatch[2].trim();
    const acIds = [];
    i++;
    while (i < lines.length && !REQ_RE.test(lines[i])) {
      const acMatch = lines[i].match(AC_RE);
      if (acMatch) acIds.push(acMatch[1].toUpperCase());
      i++;
    }
    requirements[id] = { id, title, acIds };
  }
  return { requirements };
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

const toPosix = (p) => p.split(path.sep).join('/');

/** The value of the TRD's `**Source PRD**:` line, first token, or null (absent, or `None…`). */
function sourcePrdRef(markdown) {
  const m = /^\*\*Source PRD\*\*:[ \t]*(.*)$/m.exec(markdown);
  if (!m) return null;
  const value = m[1].trim();
  if (!value || /^none\b/i.test(value)) return null;
  const link = /\]\(([^)\s]+)\)/.exec(value);
  const token = (link ? link[1] : value.replace(/[`*]/g, '').split(/\s+/)[0]) || '';
  return token || null;
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Everything the figures are computed from.
 * `state` is `<stateDir>/implement.json` and a missing or unreadable one throws: a missing
 * state is never read as "all open". `index` is `<stateDir>/audit-index.json` or null.
 * `prd` is null unless the TRD's `**Source PRD**:` resolves to a file (from the root, then from
 * the TRD's directory); `prdRef` is the reference as written (null when none is named).
 */
function loadInputs({ root, trdPath, stateDir, tolerateParseError = false }) {
  const absRoot = path.resolve(root || process.cwd());
  const absTrd = path.resolve(absRoot, trdPath);
  const slug = deriveSlug(absTrd);
  const markdown = fs.readFileSync(absTrd, 'utf8');
  let parsed;
  let parseError = null;
  try {
    parsed = parseTrd(markdown, { path: absTrd });
  } catch (e) {
    // The completion report reads a parse failure as its PARSE-FAILURE gap; every other caller throws.
    if (!tolerateParseError) throw e;
    parseError = e.message;
    parsed = { tasks: [], phases: {}, grounding: {}, warnings: [] };
  }
  const objectives = objectiveRows(markdown);

  const prdRef = sourcePrdRef(markdown);
  let prd = null;
  let prdPath = null;
  if (prdRef) {
    for (const cand of [path.resolve(absRoot, prdRef), path.resolve(path.dirname(absTrd), prdRef)]) {
      if (isFile(cand)) {
        const text = fs.readFileSync(cand, 'utf8');
        prd = Object.assign(extractPrdContext(text), { priorities: extractReqPriorities(text) });
        prdPath = toPosix(path.relative(absRoot, cand));
        break;
      }
    }
  }

  const stem = path.basename(absTrd).replace(/\.[^.]+$/, '');
  const defaultState = [stem, slug]
    .map((d) => path.resolve(absRoot, '.trd-state', d))
    .find((d) => isFile(path.join(d, 'implement.json'))) || path.resolve(absRoot, '.trd-state', slug);
  const absState = stateDir ? path.resolve(absRoot, stateDir) : defaultState;
  const statePath = path.join(absState, 'implement.json');
  let state;
  try {
    state = implementState.load(statePath);
  } catch (e) {
    throw new Error(`cannot load ${toPosix(path.relative(absRoot, statePath))}: ${e.message}`);
  }

  let index = null;
  try {
    index = JSON.parse(fs.readFileSync(path.join(absState, 'audit-index.json'), 'utf8'));
  } catch {
    index = null;
  }

  return { root: absRoot, slug, trdPath: toPosix(path.relative(absRoot, absTrd)), parsed, parseError, objectives, prd, prdPath, prdRef, state, index };
}

// ---------------------------------------------------------------------------
// Mappings: our records standing in for Sunstone's
// ---------------------------------------------------------------------------

const isTestTask = (id) => TEST_TASK_RE.test(id);

function statusOf(inputs, id) {
  const t = inputs.state && inputs.state.tasks && inputs.state.tasks[id];
  return t && typeof t.status === 'string' ? t.status : null;
}

/** Sunstone's `isChecked`: the task's implement.json status is `success`. */
const isDone = (inputs, id) => statusOf(inputs, id) === 'success';

/** `success` -> closed, `in_progress` -> in_progress, anything else -> open. */
function stateOf(inputs, id) {
  const s = statusOf(inputs, id);
  return s === 'success' ? 'closed' : s === 'in_progress' ? 'in_progress' : 'open';
}

function touchesOf(inputs, id) {
  const g = inputs.parsed.grounding && inputs.parsed.grounding[id];
  return g && Array.isArray(g.touches) ? g.touches : [];
}

/** A non-test task whose grounding Touches names a test file. */
function isSelfTested(inputs, id) {
  return !isTestTask(id) && touchesOf(inputs, id).some((p) => TEST_FILE_RE.test(p));
}

/**
 * A Serves cell token is a requirement id only when it looks like one: a single word such as
 * `O1` or `REQ-001`. Prose a promoted amendment row carries there ("amendment — no objective
 * recorded") names no requirement and must not become one.
 */
const REQ_ID_RE = /^[A-Za-z][A-Za-z0-9_.-]*$/;
function servesOf(t) {
  return (t.serves || []).filter((r) => typeof r === 'string' && REQ_ID_RE.test(r));
}

/** Declared requirements, `{id: {title, acs}}`: PRD REQ ids, Objectives ids, every task's Serves id. */
function declaredRequirements(inputs) {
  const declared = {};
  const prdReqs = (inputs.prd && inputs.prd.requirements) || {};
  for (const [id, r] of Object.entries(prdReqs)) declared[id] = { title: r.title, acs: r.acIds };
  for (const o of inputs.objectives || []) {
    if (!declared[o.id]) declared[o.id] = { title: o.text, acs: [] };
  }
  for (const t of inputs.parsed.tasks) {
    for (const r of servesOf(t)) if (!declared[r]) declared[r] = { title: null, acs: [] };
  }
  return declared;
}

/**
 * `Map<taskId, Set<reqId>>`: a task serves a requirement when its Serves cell names it, or when
 * the audit index's `served_by` for that DECLARED requirement lists that existing task. The audit
 * map adds links between existing things, never a requirement.
 */
function servingMap(inputs, declared) {
  const known = new Set(inputs.parsed.tasks.map((t) => t.id));
  const serves = new Map(inputs.parsed.tasks.map((t) => [t.id, new Set(servesOf(t))]));
  const reqs = inputs.index && inputs.index.requirements;
  const entries = Array.isArray(reqs)
    ? reqs.filter((r) => r && typeof r.id === 'string').map((r) => [r.id, r.served_by])
    : reqs && typeof reqs === 'object'
      ? Object.entries(reqs).map(([id, r]) => [id, r && r.served_by])
      : [];
  for (const [req, servedBy] of entries) {
    if (!Object.prototype.hasOwnProperty.call(declared, req) || !Array.isArray(servedBy)) continue;
    for (const id of servedBy) if (known.has(id)) serves.get(id).add(req);
  }
  return serves;
}

function phaseTitle(inputs, name) {
  if (name) return name;
  return inputs.parsed.warnings.some((w) => w.startsWith(NO_PHASE_WARNING)) ? 'Implementation' : '';
}

// ---------------------------------------------------------------------------
// requirementStatus (trd-checks.js)
// ---------------------------------------------------------------------------

/**
 * The ids of the tasks that test a requirement, in TRD order: the one rule both
 * `requirementStatus` and `buildChain` use. For each task serving `req`: a test task itself; else
 * its `<id>-TEST` task if one exists; else the task itself when it is self-tested; else each task
 * that directly depends on it and touches a test file.
 * @param {object} inputs  loaded inputs
 * @param {Map<string, Set<string>>} serves  `servingMap` result
 * @param {string} req  requirement id
 * @returns {string[]}
 */
function testTasksFor(inputs, serves, req) {
  const tasks = inputs.parsed.tasks;
  const exists = new Set(tasks.map((t) => t.id));
  const found = new Set();
  for (const t of tasks) {
    if (!(serves.get(t.id) || new Set()).has(req)) continue;
    if (isTestTask(t.id)) found.add(t.id);
    else if (exists.has(`${t.id}-TEST`)) found.add(`${t.id}-TEST`);
    else if (isSelfTested(inputs, t.id)) found.add(t.id);
    else {
      // No test of its own: the tests sit in a task that directly depends on it and touches a test file.
      for (const d of tasks) {
        if ((d.dependencies || []).includes(t.id) && touchesOf(inputs, d.id).some((p) => TEST_FILE_RE.test(p))) found.add(d.id);
      }
    }
  }
  return tasks.map((t) => t.id).filter((id) => found.has(id));
}

/** `{checklist, requirements, summary, evidence, totalRequirements}` (O1). */
function requirementStatus(inputs) {
  const tasks = inputs.parsed.tasks;
  const declared = declaredRequirements(inputs);
  const serves = servingMap(inputs, declared);

  const phases = Object.keys(inputs.parsed.phases || {})
    .map(Number)
    .sort((a, b) => a - b)
    .map((n) => {
      const inPhase = tasks.filter((t) => t.phase === n);
      const done = inPhase.filter((t) => isDone(inputs, t.id)).length;
      return { n, title: phaseTitle(inputs, inputs.parsed.phases[n]), total: inPhase.length, done, pct: pct(done, inPhase.length) };
    });
  const doneAll = tasks.filter((t) => isDone(inputs, t.id)).length;

  const requirements = Object.keys(declared).sort().map((req) => {
    const tests = testTasksFor(inputs, serves, req).sort().map((id) => ({ id, state: stateOf(inputs, id) }));
    let status;
    if (tests.length === 0) status = 'NOT_PLANNED';
    else if (tests.every((x) => x.state === 'closed')) status = 'SATISFIED';
    else if (tests.every((x) => x.state === 'open')) status = 'PENDING';
    else status = 'IN_PROGRESS';
    return {
      req,
      title: declared[req].title,
      status,
      note: null,
      tests,
      acs: declared[req].acs,
      acsProven: [],
      evidence: 'closed-only',
    };
  });

  const summary = { SATISFIED: 0, IN_PROGRESS: 0, PENDING: 0, NOT_PLANNED: 0 };
  for (const r of requirements) summary[r.status] += 1;

  return {
    checklist: { total: tasks.length, done: doneAll, pct: pct(doneAll, tasks.length), phases },
    requirements,
    summary,
    evidence: 'closed-only',
    totalRequirements: requirements.length,
  };
}

// ---------------------------------------------------------------------------
// buildChain (verify-requirements-evidence.js) and renderVerifyReport (trd-cli.js)
// ---------------------------------------------------------------------------

/** Sunstone's checkbox evidence for one task: completion, target files, commit subjects. */
function checkboxEvidence(inputs, id, cwd) {
  const commits = gitLines(
    ['log', '--all', '--fixed-strings', '--pretty=format:%H\t%s\t%aI', `--grep=feat(${inputs.slug}): ${id}`],
    cwd
  ).map((l) => {
    const [sha, subject, date] = l.split('\t');
    return { sha, subject, date };
  });
  const files = touchesOf(inputs, id).map((p) => {
    const [sha, date] = (gitLines(['log', '-1', '--pretty=format:%H\t%aI', '--', p], cwd)[0] || '').split('\t');
    return { path: p, exists: fs.existsSync(path.resolve(cwd, p)), commit_sha: sha || null, commit_date: date || null };
  });
  return { complete: isDone(inputs, id), file_evidence: files, commit_evidence: commits };
}

/** `npx --no-install jest` over the test files, `'pass'` or `'fail'`. */
function runJest(testFiles, cwd, exec) {
  const opts = { cwd, stdio: 'ignore', timeout: TEST_RUN_TIMEOUT_MS };
  try {
    exec('npx', ['--no-install', 'jest', '--listTests', '--', ...testFiles], opts);
    exec('npx', ['--no-install', 'jest', '--silent', '--', ...testFiles], opts);
    return 'pass';
  } catch {
    return 'fail';
  }
}

const NPM_PLACEHOLDER_RE = /no test specified/i;

/**
 * The script text a declared command runs, resolving `npm test`, `npm run s`, `yarn s` and `pnpm s` through
 * `scripts` (trailing arguments allowed). An expanded command keeps its own text beside the script's, so
 * anything after the script name (`npm run lint && npx jest`) is still read.
 */
function expandCommand(command, scripts) {
  const m = /^\s*(?:npm\s+(?:run(?:-script)?\s+(\S+)|(test|t))|(?:yarn|pnpm)\s+(?:run\s+)?(\S+))(?:\s+.*)?$/.exec(command);
  if (!m) return command;
  const name = m[1] || (m[2] ? 'test' : m[3]);
  return typeof scripts[name] === 'string' ? `${scripts[name]}\n${command}` : command;
}

/** jest invoked as a command (`jest`, `npx jest`, `node_modules/jest/bin/jest.js`), not a word inside `jest.config.js` or `jest-junit`. */
const JEST_COMMAND_RE = /(?:^|[\s;&|/'"=(])jest(?=$|[\s;&|/'")@])/m;

/**
 * The test runner the project declares, from `--suite-command` and `package.json` `scripts.test`
 * (npm's placeholder script counts as none): `{kind: 'jest'}` when either invokes jest,
 * `{kind: 'suite', command}` for another runner (its whole-suite result is the caller's), or
 * `{kind: 'none'}`. This module never runs the suite itself.
 */
function resolveRunner(root, suiteCommand) {
  let scripts = {};
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    if (pkg && typeof pkg.scripts === 'object' && pkg.scripts) scripts = pkg.scripts;
  } catch { /* no readable package.json: no scripts */ }
  const testScript = typeof scripts.test === 'string' && scripts.test.trim() && !NPM_PLACEHOLDER_RE.test(scripts.test) ? scripts.test : null;
  const given = typeof suiteCommand === 'string' && suiteCommand.trim() ? suiteCommand.trim() : null;
  if (!given && !testScript) return { kind: 'none' };
  const texts = [given && expandCommand(given, scripts), testScript].filter(Boolean);
  if (texts.some((t) => JEST_COMMAND_RE.test(t))) return { kind: 'jest' };
  return { kind: 'suite', command: given || 'npm test' };
}

/**
 * Sunstone's `{ok, chain, summary, verdict, input_meta}`. `opts.runTests` runs the primary test
 * task's declared test files; without it no row is ever `VERIFIED` and the verdict is never
 * `COMPLETE` (Sunstone's rule). `opts.exec` replaces `execFileSync` (a test seam). `opts.runner` is
 * `resolveRunner`'s answer plus, for `kind: 'suite'`, `suiteResult` (`PASS|FAIL|NONE`); absent, Jest runs.
 */
function buildChain(inputs, opts = {}) {
  const cwd = opts.cwd || inputs.root;
  const exec = opts.exec || execFileSync;
  const tasks = inputs.parsed.tasks;
  const declared = declaredRequirements(inputs);
  const serves = servingMap(inputs, declared);

  const evidence = {};
  for (const t of tasks) evidence[t.id] = checkboxEvidence(inputs, t.id, cwd);

  // Impl index: non-test tasks serving the REQ. Test index: `testTasksFor`, the one rule shared
  // with requirementStatus.
  const implByReq = {};
  const testByReq = {};
  for (const t of tasks) {
    for (const req of serves.get(t.id)) {
      if (!isTestTask(t.id)) (implByReq[req] = implByReq[req] || []).push(t.id);
      if (!testByReq[req]) testByReq[req] = testTasksFor(inputs, serves, req);
    }
  }

  const runner = opts.runner || { kind: 'jest' };
  // Jest runs the task's own runnable files; another declared runner hands over the whole-suite
  // result already measured, for a task that declares a test file; none declared is not run.
  const runTask = (taskId) => {
    if (runner.kind === 'none') return 'not_run';
    if (runner.kind === 'suite') {
      if (!touchesOf(inputs, taskId).some((p) => TEST_FILE_RE.test(p))) return 'no_test_files_declared';
      return { PASS: 'pass', FAIL: 'fail' }[runner.suiteResult] || 'not_run';
    }
    const testFiles = touchesOf(inputs, taskId).filter((p) => RUNNABLE_TEST_RE.test(p));
    return testFiles.length === 0 ? 'no_test_files_declared' : runJest(testFiles, cwd, exec);
  };
  const testRuns = new Map(); // primary test task id -> result: one jest run per task, not per row
  const chain = [];
  const universe = new Set([...Object.keys(declared), ...Object.keys(implByReq), ...Object.keys(testByReq)]);
  for (const req of [...universe].sort()) {
    const prdReq = declared[req] || null;
    const implIds = implByReq[req] || [];
    const testIds = testByReq[req] || [];

    let primaryImpl = null;
    let primaryImplEvidence = null;
    for (const id of implIds) {
      const ev = evidence[id];
      if (ev && ev.file_evidence.length > 0) {
        primaryImpl = id;
        primaryImplEvidence = ev;
        break;
      }
    }
    if (!primaryImpl && implIds.length > 0) {
      primaryImpl = implIds[0];
      primaryImplEvidence = evidence[primaryImpl] || null;
    }

    let primaryTest = null;
    if (primaryImpl) {
      const convention = `${primaryImpl}-TEST`;
      if (testIds.includes(convention)) primaryTest = convention;
      else if (testIds.includes(primaryImpl)) primaryTest = primaryImpl;
      else if (testIds.length > 0) primaryTest = testIds[0];
    } else if (testIds.length > 0) {
      primaryTest = testIds[0];
    }
    const primaryTestEvidence = primaryTest ? evidence[primaryTest] : null;

    let testResult = 'not_run';
    if (opts.runTests && primaryTest) {
      if (!testRuns.has(primaryTest)) testRuns.set(primaryTest, runTask(primaryTest));
      testResult = testRuns.get(primaryTest);
    }

    let verdict;
    let statusIcon;
    if (!prdReq && !primaryImpl) {
      verdict = 'orphan';
      statusIcon = 'ORPHAN';
    } else if (primaryImpl && primaryImplEvidence && primaryImplEvidence.complete && testResult === 'pass') {
      verdict = 'verified';
      statusIcon = 'VERIFIED';
    } else if (primaryImpl && (!primaryImplEvidence || !primaryImplEvidence.complete)) {
      verdict = 'in_progress';
      statusIcon = 'IN PROGRESS';
    } else if (primaryImpl && primaryImplEvidence && primaryImplEvidence.complete && (!primaryTest || testResult === 'fail' || testResult === 'not_run')) {
      verdict = 'partial';
      statusIcon = 'PARTIAL';
    } else if (primaryImpl && primaryImplEvidence && primaryImplEvidence.file_evidence && primaryImplEvidence.file_evidence.some((f) => !f.exists)) {
      verdict = 'missing_file';
      statusIcon = 'MISSING FILE';
    } else if (!primaryImpl) {
      verdict = 'not_planned';
      statusIcon = 'NOT PLANNED';
    } else {
      verdict = 'unknown';
      statusIcon = 'UNKNOWN';
    }

    chain.push({
      req_id: req,
      prd_description: prdReq ? prdReq.title : null,
      prd_acs: prdReq ? prdReq.acs : null,
      impl_task_ids: implIds,
      primary_impl_task_id: primaryImpl,
      test_task_ids: testIds,
      primary_test_task_id: primaryTest,
      target_files: primaryImplEvidence && primaryImplEvidence.file_evidence ? primaryImplEvidence.file_evidence.map((f) => f.path) : [],
      commit_evidence: primaryImplEvidence && primaryImplEvidence.commit_evidence ? primaryImplEvidence.commit_evidence : [],
      bead_status: (primaryTestEvidence && primaryTestEvidence.status) || null,
      bead_verdict: (primaryTestEvidence && primaryTestEvidence.verdict) || null,
      test_result: testResult,
      verdict,
      status_icon: statusIcon,
    });
  }

  const summary = { total: chain.length };
  for (const row of chain) summary[row.verdict] = (summary[row.verdict] || 0) + 1;

  let overall;
  if (chain.length === 0) overall = 'EMPTY';
  else if (summary.verified === chain.length) overall = 'COMPLETE';
  else if (summary.in_progress > 0 || summary.partial > 0 || summary.missing_file > 0) overall = 'PARTIAL';
  else if (summary.not_planned === chain.length) overall = 'NO_CHAIN';
  else overall = 'PARTIAL';

  const out = {
    ok: true,
    chain,
    summary,
    verdict: overall,
    input_meta: { trd_slug: inputs.slug, mode_effective: 'checkbox', generated_at: new Date().toISOString() },
  };
  if (opts.runTests) {
    out.tests_run = runner.kind === 'none' ? 'not run: no test command declared'
      : runner.kind === 'suite' ? `the whole declared suite, \`${runner.command}\`, result ${['PASS', 'FAIL'].includes(runner.suiteResult) ? runner.suiteResult : 'NONE'}`
        : "the task's own test files, with Jest";
  }
  return out;
}

/** Sunstone's traceability markdown, ending with a newline. */
function renderVerifyReport(result, meta) {
  const lines = [
    `# Requirement Traceability: ${meta.slug}`,
    '',
    `Generated: ${new Date().toISOString()}`,
    `Mode: ${meta.modeEffective}`,
    `PRD: ${meta.prdPath || 'none'}`,
    ...(result.tests_run ? [`Tests run: ${result.tests_run}`] : []),
    '',
    `**Overall verdict: ${result.verdict}**`,
    '',
    '| REQ | Status | Impl | Test | Files | Commits | Tests |',
    '|-----|--------|------|------|-------|---------|-------|',
  ];
  for (const c of result.chain) {
    lines.push(
      `| ${c.req_id} | ${c.status_icon} | ${c.primary_impl_task_id || '-'} | ${c.primary_test_task_id || '-'} | ${c.target_files.length} | ${c.commit_evidence.length} | ${c.test_result} |`
    );
  }
  lines.push('', '## Summary', '', '```json', JSON.stringify(result.summary, null, 2), '```', '');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Completion report (completion-verification SKILL.md, Steps 1-6)
// ---------------------------------------------------------------------------

const GAP_CLASSES = ['PARSE-FAILURE', 'REQ-PRIORITY-UNPARSED', 'TASK-OPEN', 'TEST-GAP', 'REQ-UNSATISFIED', 'TEST-SUITE-FAILURE'];
const NO_SUITE_SUMMARY = 'no project-wide test command resolved; nothing was run';

const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

/**
 * `{markdown, verdict, gapCount}` (O3). `suite` is `{result: 'PASS'|'FAIL'|'NONE', command, summary}`:
 * this module never runs the suite. The last line is `**VERDICT: ...**` plus one newline.
 */
function completionReport(inputs, { date, trdPath, suite } = {}) {
  const tasks = inputs.parsed.tasks;
  const suiteResult = suite && ['PASS', 'FAIL', 'NONE'].includes(suite.result) ? suite.result : 'NONE';
  const gaps = Object.fromEntries(GAP_CLASSES.map((c) => [c, []]));

  // Step 1: is the task inventory trustworthy? A failure skips Steps 2-4.
  const warnings = inputs.parsed.warnings || [];
  const noTasks = warnings.find((w) => /no tasks found/i.test(w));
  if (inputs.parseError) gaps['PARSE-FAILURE'].push(`parser error: '${inputs.parseError}'`);
  else if (tasks.length === 0) gaps['PARSE-FAILURE'].push(noTasks ? `parser warning: '${noTasks}'` : 'no tasks were parsed from the TRD');
  for (const w of warnings) if (/^Malformed table row/.test(w)) gaps['PARSE-FAILURE'].push(`parser warning: '${w}'`);
  const parseFailed = gaps['PARSE-FAILURE'].length > 0;

  const exists = new Set(tasks.map((t) => t.id));
  let coverage = null;
  if (!parseFailed) {
    // Step 2: task closure and test pairs.
    for (const t of tasks) {
      if (!isTestTask(t.id) && !isDone(inputs, t.id)) gaps['TASK-OPEN'].push(`${t.id}: still open`);
    }
    for (const t of tasks) {
      const pair = `${t.id}-TEST`;
      if (!exists.has(pair) || isDone(inputs, pair)) continue;
      gaps['TEST-GAP'].push(isDone(inputs, t.id) ? `${t.id} closed without ${pair} closed` : `${pair} not closed (${t.id} is open)`);
    }

    // Step 3: requirement coverage, only when the TRD names a source PRD.
    if (inputs.prdRef) {
      if (!inputs.prd) {
        gaps['REQ-UNSATISFIED'].push(`PRD reference '${inputs.prdRef}' could not be resolved to a file`);
      } else {
        const declared = declaredRequirements(inputs);
        const serves = servingMap(inputs, declared);
        const priorities = inputs.prd.priorities || [];
        coverage = priorities.map((r) => {
          const by = tasks.filter((t) => serves.get(t.id).has(r.id)).map((t) => t.id);
          const closed = by.filter((id) => isDone(inputs, id));
          const gated = r.priority === 'Must' || r.priority === 'Should';
          if (gated && closed.length === 0) gaps['REQ-UNSATISFIED'].push(`${r.id} (${r.priority}): no closed satisfying task`);
          return {
            id: r.id,
            priority: r.priority || '-',
            by,
            status: !gated ? 'informational only' : closed.length > 0 ? 'SATISFIED' : 'UNSATISFIED',
          };
        });
        // Our extension: the other declared requirements (the TRD's Objectives and Serves ids)
        // follow the PRD's rows, sorted as the traceability report sorts them. They carry no
        // MoSCoW priority, so they are never a gap; one no task serves reads NOT PLANNED, as its
        // traceability row does.
        const listed = new Set(priorities.map((r) => r.id));
        for (const id of Object.keys(declared).sort()) {
          if (listed.has(id)) continue;
          const by = tasks.filter((t) => serves.get(t.id).has(id)).map((t) => t.id);
          coverage.push({ id, priority: '-', by, status: by.length === 0 ? 'NOT PLANNED' : 'informational only' });
        }
        if (priorities.length === 0 || priorities.every((r) => r.priority === null)) {
          gaps['REQ-PRIORITY-UNPARSED'].push(`${inputs.prdPath}: ${priorities.length} REQ(s), none with a MoSCoW priority (no REQ priority classifiable)`);
        }
      }
    }

    // Step 4: the suite result the caller measured.
    if (suiteResult === 'NONE') gaps['TEST-SUITE-FAILURE'].push(NO_SUITE_SUMMARY);
    else if (suiteResult === 'FAIL') gaps['TEST-SUITE-FAILURE'].push((suite.summary && String(suite.summary).trim()) || 'see full output');
  }

  const gapCount = GAP_CLASSES.reduce((n, c) => n + gaps[c].length, 0);
  const verdict = gapCount === 0 && suiteResult === 'PASS' ? 'COMPLETE' : 'INCOMPLETE';

  const lines = [
    `# Completion Verification Report: ${inputs.slug}`,
    '',
    `- TRD file: ${trdPath || inputs.trdPath}`,
    `- TRD slug: ${inputs.slug}`,
    `- Date: ${date}`,
    '- Tracking mode: checkbox',
    '',
    '## Task Inventory',
    '',
    '| ID | Description | Status | Evidence |',
    '|----|--------------|--------|----------|',
  ];
  for (const t of tasks) {
    const s = statusOf(inputs, t.id);
    lines.push(`| ${cell(t.id)} | ${cell(t.description)} | ${isDone(inputs, t.id) ? 'closed' : 'open'} | implement.json status → ${s || '(none)'} |`);
  }
  lines.push('');
  if (coverage) {
    lines.push('## Requirement Coverage', '', '| REQ | Priority | Satisfying Task(s) | Status |', '|-----|----------|---------------------|--------|');
    for (const c of coverage) lines.push(`| ${cell(c.id)} | ${c.priority} | ${c.by.length ? cell(c.by.join(', ')) : '(none)'} | ${c.status} |`);
    lines.push('');
  }
  lines.push('## Gap Summary', '', `Total gaps: ${gapCount}`, '');
  for (const c of GAP_CLASSES) {
    lines.push(`### ${c} (${gaps[c].length})`);
    for (const g of gaps[c]) lines.push(`- ${g}`);
    lines.push('');
  }
  const suiteCommand = suiteResult === 'NONE' ? '(none)' : (suite && suite.command) || '(none)';
  const suiteText = suiteResult === 'NONE' ? NO_SUITE_SUMMARY : (suite && suite.summary && String(suite.summary).trim()) || (suiteResult === 'PASS' ? 'passed' : 'see full output');
  lines.push('## Test Suite Result', '', `${suiteResult === 'PASS' ? 'PASS' : 'FAIL'} — ${suiteCommand === '(none)' ? '(none)' : `\`${suiteCommand}\``} — ${suiteText}`, '', '---', '');
  lines.push(`**VERDICT: ${verdict === 'COMPLETE' ? 'COMPLETE (0 gaps)' : `INCOMPLETE (${gapCount} gaps found)`}**`);
  return { markdown: lines.join('\n') + '\n', verdict, gapCount };
}

// ---------------------------------------------------------------------------
// Quality gate (ensemble-beads-build phase-3-quality-gate.md, Steps 3.2-3.3)
// ---------------------------------------------------------------------------

const NON_BLOCKING_STRATEGIES = new Set(['characterization', 'flexible']);
const floorOf = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * The quality-gate text, shared by `qualityGate` and the beads phase comment. `missing` is what a
 * null figure renders as: `qualityGate` passes `'n/a'`, beads passes `''` (a null figure renders
 * `unit: ` with nothing after it). The strategy is printed as given, so a blank one stays blank;
 * `qualityGate` applies its own `tdd` default before calling.
 */
function gateLine({ passed, coverage, strategy, missing = 'n/a' } = {}) {
  const cov = implementState.normalizeCoverage(coverage);
  const fmt = (v) => (v === null ? missing : `${v}%`);
  const strat = typeof strategy === 'string' ? strategy : '';
  return `Quality gate result: ${passed ? 'PASS' : 'FAIL'} | unit: ${fmt(cov.unit)} | integration: ${fmt(cov.integration)} | strategy: ${strat}`;
}

/**
 * `{passed, line, commitMessage}` (O4). `commitMessage` is null unless the gate passed AND the
 * battery was green: a skipped or red battery never gets a "tests pass" message.
 */
function qualityGate({ phase, coverage, strategy, floors, batteryGreen } = {}) {
  const cov = implementState.normalizeCoverage(coverage);
  const strat = typeof strategy === 'string' && strategy.trim() ? strategy.trim() : 'tdd';
  const f = floors || {};
  const unitFloor = floorOf(f.unit);
  const intFloor = floorOf(f.integration);
  const passed = NON_BLOCKING_STRATEGIES.has(strat)
    ? true
    : !(unitFloor !== null && cov.unit !== null && cov.unit < unitFloor) && !(intFloor !== null && cov.integration !== null && cov.integration < intFloor);
  const fmt = (v) => (v === null ? 'n/a' : `${v}%`);
  const line = gateLine({ passed, coverage: cov, strategy: strat });
  const commitMessage = passed && batteryGreen === true ? `chore(phase ${phase}): checkpoint (tests pass; unit ${fmt(cov.unit)}, int ${fmt(cov.integration)})` : null;
  return { passed, line, commitMessage };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

/** The req-status result as Sunstone prints it: `{ok, slug, beadsConsulted, ...figures}`. */
function reqStatus(inputs) {
  return Object.assign({ ok: true, slug: inputs.slug, beadsConsulted: false }, requirementStatus(inputs));
}

function parseArgs(argv, valueFlags) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const name = a.slice(2);
      if (valueFlags.has(name)) {
        if (i + 1 >= argv.length) throw new Error(`--${name} needs a value`);
        flags[name] = argv[++i];
      } else flags[name] = true;
    } else positionals.push(a);
  }
  return { positionals, flags };
}

function runReqStatus(argv) {
  const { positionals, flags } = parseArgs(argv, new Set(['root', 'state-dir']));
  const root = path.resolve(flags.root || process.cwd());
  if (!sunstoneEnabled(root)) throw Object.assign(new Error(OFF), { off: true });
  if (positionals.length !== 1) throw new Error('usage: sunstone-reqs.js req-status <trd> [--state-dir D] [--root R]');
  return reqStatus(loadInputs({ root, trdPath: positionals[0], stateDir: flags['state-dir'] }));
}

const WRITE_USAGE = 'usage: sunstone-reqs.js write --trd <trd> --suite-result PASS|FAIL|NONE [--suite-command C] [--suite-summary T] [--state-dir D] [--date YYYY-MM-DD] [--run-tests] [--root R]';
const GATE_USAGE = "usage: sunstone-reqs.js gate --phase N --coverage '<json>' [--strategy S] [--unit-floor N] [--int-floor N] [--battery green|skipped|baseline] [--root R]";

function localDate() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const usageError = (msg) => Object.assign(new Error(msg), { usage: true });

/** Refuse a symlink at any of the given paths (a missing path is fine). */
function refuseSymlinks(paths, root) {
  for (const p of paths) {
    let st = null;
    try {
      st = fs.lstatSync(p);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) throw new Error(`refusing to write: ${toPosix(path.relative(root, p))} is a symlink`);
  }
}

/** Write the traceability and completion reports; `{written:false,...}` when the setting is off. */
function runWrite(argv) {
  const { flags } = parseArgs(argv, new Set(['root', 'trd', 'suite-result', 'suite-command', 'suite-summary', 'state-dir', 'date']));
  const root = path.resolve(flags.root || process.cwd());
  if (!sunstoneEnabled(root)) return { written: false, reason: OFF };
  if (typeof flags.trd !== 'string' || !['PASS', 'FAIL', 'NONE'].includes(flags['suite-result'])) throw usageError(WRITE_USAGE);
  const date = flags.date === undefined ? localDate() : flags.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw usageError(WRITE_USAGE);

  const inputs = loadInputs({ root, trdPath: flags.trd, stateDir: flags['state-dir'], tolerateParseError: true });
  const runTests = flags['run-tests'] === true;
  const runner = runTests ? Object.assign(resolveRunner(root, flags['suite-command']), { suiteResult: flags['suite-result'] }) : undefined;
  const result = buildChain(inputs, { runTests, runner });
  const trace = renderVerifyReport(result, { slug: inputs.slug, modeEffective: 'checkbox', prdPath: inputs.prdPath });
  const completion = completionReport(inputs, {
    date,
    trdPath: inputs.trdPath,
    suite: { result: flags['suite-result'], command: flags['suite-command'], summary: flags['suite-summary'] },
  });

  const traceDir = path.join(root, 'docs', 'req-traceability');
  const reportDir = path.join(root, 'docs', 'reports');
  const traceFile = path.join(traceDir, `${inputs.slug}-${date}.md`);
  const reportFile = path.join(reportDir, `${inputs.slug}-completion-${date}.md`);
  refuseSymlinks([path.join(root, 'docs'), traceDir, reportDir, traceFile, reportFile], root);
  fs.mkdirSync(traceDir, { recursive: true });
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(traceFile, trace);
  fs.writeFileSync(reportFile, completion.markdown);
  return {
    written: true,
    traceability: toPosix(path.relative(root, traceFile)),
    completion: toPosix(path.relative(root, reportFile)),
    verdict: result.verdict,
    completionVerdict: completion.verdict,
    gapCount: completion.gapCount,
  };
}

/** The checkpoint quality gate; `{enabled:false}` when the setting is off. */
function runGate(argv) {
  const { flags } = parseArgs(argv, new Set(['root', 'phase', 'coverage', 'strategy', 'unit-floor', 'int-floor', 'battery']));
  const root = path.resolve(flags.root || process.cwd());
  if (!sunstoneEnabled(root)) return { enabled: false };
  const phase = Number(flags.phase);
  if (typeof flags.phase !== 'string' || !Number.isInteger(phase) || phase < 0 || typeof flags.coverage !== 'string') throw usageError(GATE_USAGE);
  let coverage;
  try {
    coverage = JSON.parse(flags.coverage);
  } catch (e) {
    throw new Error(`--coverage is not valid JSON: ${e.message}`);
  }
  // A floor may arrive as the constitution writes it (`60%`): the sign is dropped, never the floor.
  const num = (v) => {
    const t = typeof v === 'string' ? v.trim().replace(/%$/, '').trim() : '';
    return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null;
  };
  const g = qualityGate({
    phase,
    coverage,
    strategy: typeof flags.strategy === 'string' ? flags.strategy : undefined,
    floors: { unit: num(flags['unit-floor']), integration: num(flags['int-floor']) },
    batteryGreen: flags.battery === 'green',
  });
  return { enabled: true, passed: g.passed, line: g.line, commit: g.commitMessage };
}

const VERBS = {
  'req-status': { run: runReqStatus, usage: 'usage: sunstone-reqs.js req-status <trd> [--state-dir D] [--root R]' },
  write: { run: runWrite, usage: WRITE_USAGE },
  gate: { run: runGate, usage: GATE_USAGE },
};

function main(argv) {
  const [verb, ...rest] = argv;
  if (!Object.prototype.hasOwnProperty.call(VERBS, verb || '')) {
    process.stderr.write(`usage: sunstone-reqs.js <req-status|write|gate> ...\n`);
    process.exitCode = 2;
    return;
  }
  try {
    process.stdout.write(JSON.stringify(VERBS[verb].run(rest)) + '\n');
  } catch (e) {
    if (e.usage) {
      process.stderr.write(e.message + '\n');
      process.exitCode = 2;
      return;
    }
    process.stdout.write(JSON.stringify({ error: e.message }) + '\n');
    process.exitCode = 1;
  }
}

module.exports = {
  OFF,
  slugify,
  deriveSlug,
  sourcePrdRef,
  phaseTitle,
  gateLine,
  pct,
  extractPrdContext,
  extractReqPriorities,
  loadInputs,
  requirementStatus,
  reqStatus,
  buildChain,
  renderVerifyReport,
  resolveRunner,
  completionReport,
  qualityGate,
  isSelfTested,
  testTasksFor,
};

if (require.main === module) main(process.argv.slice(2));
