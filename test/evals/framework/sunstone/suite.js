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
 * modified here (an adapter from our eval runner's run directory to Sunstone's objects; the
 * stream scan, the record and suite-log shapes and the baseline write rules are Sunstone's,
 * the arm mapping, outcome mapping and judge mapping are ours):
 *   evals/run.js                  (suite log assembly and write, baseline write rules, exit codes)
 *   evals/lib/runners/claude.js   (createStreamScanner, summarizeTranscript, providerErrorOf)
 *   evals/lib/runners/provider-error.js (via ./provider-error.js)
 *   evals/lib/results.js          (evaluatedCopy)
 */
'use strict';

/**
 * The adapter. It turns what our runner leaves in a run directory (`sessions.json`, one directory per session with
 * `session.jsonl`, `stderr.log`, `metadata.json` and optional judge scores) into Sunstone's records, per-eval results and suite
 * log, applies Sunstone's baseline write rules and picks Sunstone's exit code. Pure apart from reads of the run directory and
 * of git, and the writes `produce` is asked to make.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const results = require('./results');
const hash = require('./hash');
const arms = require('./arms');
const { specSkill, isSkillName } = require('./coverage');
const { isProviderErrorText } = require('./provider-error');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const WITH = 'with-skill';
const BASE = 'baseline';
const MAX_STREAM_BYTES = 256 * 1024 * 1024;
const BUDGET_EXHAUSTED = 'budget exhausted';

class SuiteError extends Error {
  constructor(message) { super(message); this.name = 'SuiteError'; }
}

// ---------------------------------------------------------------------------------------------------------------
// Paths (D8)
// ---------------------------------------------------------------------------------------------------------------

const isUnder = (root, p) => {
  const rel = path.relative(path.resolve(root), path.resolve(p));
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
};

/**
 * Where Sunstone's files live. `EVALS_REPO_ROOT` is the repository being evaluated (an existing directory holding `packages/`;
 * default this repository), `EVALS_RESULTS_DIR` redirects the suite logs (and, alone, puts baselines in its sibling `baselines/`),
 * `EVALS_BASELINES_DIR` overrides that: Sunstone's own names, meanings and sibling rule (run.js:44-61).
 */
function sunstonePaths(env = process.env, defaultRoot = REPO_ROOT) {
  const root = env.EVALS_REPO_ROOT ? path.resolve(env.EVALS_REPO_ROOT) : defaultRoot;
  if (env.EVALS_REPO_ROOT) {
    let ok = false;
    try { ok = fs.statSync(root).isDirectory() && fs.statSync(path.join(root, 'packages')).isDirectory(); } catch { ok = false; }
    if (!ok) throw new SuiteError(`EVALS_REPO_ROOT ${root} must be an existing directory containing packages/`);
  }
  const resultsDir = env.EVALS_RESULTS_DIR ? path.resolve(env.EVALS_RESULTS_DIR) : path.join(root, 'evals', 'results');
  const baselinesDir = env.EVALS_BASELINES_DIR ? path.resolve(env.EVALS_BASELINES_DIR)
    : env.EVALS_RESULTS_DIR ? path.join(path.dirname(resultsDir), 'baselines') : path.join(root, 'evals', 'baselines');
  return { root, resultsDir, baselinesDir, limitsFile: path.join(root, 'evals', 'limits.json'), exemptionsFile: path.join(root, 'evals', 'exemptions.json') };
}

// ---------------------------------------------------------------------------------------------------------------
// Arm mapping (D5, section 3.2)
// ---------------------------------------------------------------------------------------------------------------

/** The Sunstone arm of one of our variants, or null for none. */
function armOf(variant) {
  const explicit = variant && variant.sunstone_arm;
  if (explicit !== undefined && explicit !== null) {
    if (explicit === 'none') return null;
    if (explicit === BASE || explicit === WITH) return explicit;
    throw new SuiteError(`variant "${variant.id}": sunstone_arm must be baseline, with-skill or none (got "${String(explicit).slice(0, 40)}")`);
  }
  if (variant.is_baseline === true || variant.id === 'baseline' || variant.id === 'without_skill') return BASE;
  if (variant.id === 'framework' || variant.id === 'with_skill') return WITH;
  return null;
}

/** `{ ok: true, baseline, withSkill }` (variant ids) when the spec yields exactly one of each arm, else `{ ok: false, reason }`. */
function planArms(spec) {
  const mapped = (spec.variants || []).map((v) => ({ id: v.id, arm: armOf(v) }));
  const b = mapped.filter((m) => m.arm === BASE);
  const w = mapped.filter((m) => m.arm === WITH);
  if (b.length === 1 && w.length === 1) return { ok: true, baseline: b[0].id, withSkill: w[0].id };
  return { ok: false, reason: `spec "${spec.name}" maps to ${b.length} baseline and ${w.length} with-skill variant(s); Sunstone needs exactly one of each, so no Sunstone files were written` };
}

// ---------------------------------------------------------------------------------------------------------------
// Reading a session
// ---------------------------------------------------------------------------------------------------------------

// A result that stopped the agent on purpose (turn or budget limit, or the run crashing mid-work) is an agent outcome, never a provider error.
const AGENT_STOP_SUBTYPE_RE = /max_turns|max_budget|during_execution/;

/** Sunstone's providerErrorOf, on the last `result` line: the raw error text when it failed with provider-error text, else null (D22). */
function providerErrorTextOf(last) {
  if (!last || typeof last.result !== 'string') return null;
  const failed = last.is_error === true || (typeof last.subtype === 'string' && last.subtype.startsWith('error'));
  if (!failed || AGENT_STOP_SUBTYPE_RE.test(String(last.subtype || ''))) return null;
  return isProviderErrorText(last.result) ? last.result : null;
}

/**
 * What claude's stream-json reports (Sunstone's createStreamScanner and summarizeTranscript): the model and skills from the
 * `system/init` event, the names passed to the `Skill` tool, and whether a `result` line exists. `{ present: false }` when
 * there is no readable stream.
 */
function parseStream(file) {
  let text;
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size > MAX_STREAM_BYTES) return { present: false };
    text = fs.readFileSync(file, 'utf8');
  } catch { return { present: false }; }
  let model = null;
  let startupSkills = null;
  const plugins = [];
  const invoked = [];
  let hasResult = false;
  let lastResult = null;
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!o || typeof o !== 'object') continue;
    if (o.type === 'system' && o.subtype === 'init') {
      if (model === null && typeof o.model === 'string' && o.model.trim() && o.model.length <= 200) model = o.model.trim();
      if (Array.isArray(o.skills)) startupSkills = [...new Set([...(startupSkills || []), ...o.skills.filter((s) => typeof s === 'string')])];
      if (Array.isArray(o.plugins)) for (const p of o.plugins) if (p && typeof p.path === 'string' && p.path !== 'builtin') plugins.push({ name: p.name, path: p.path });
      continue;
    }
    if (o.type === 'result') { hasResult = true; lastResult = o; }
    const content = o.message && Array.isArray(o.message.content) ? o.message.content : [];
    for (const b of content) {
      if (b && b.type === 'tool_use' && b.name === 'Skill' && b.input) {
        const name = b.input.skill || b.input.name;
        if (typeof name === 'string' && name && invoked.length < 500) invoked.push(name);
      }
    }
  }
  const invokedSkills = [...new Set(invoked)].sort();
  return {
    present: true, model, hasResult, providerErrorText: providerErrorTextOf(lastResult), plugins, invokedSkills,
    loadedSkills: [...new Set([...(startupSkills || []), ...invokedSkills])].sort(),
    loadedSource: startupSkills ? 'startup-event' : 'transcript-scan',
  };
}

/** The first non-blank line of `stderr.log`, shortened and redacted as Sunstone's `shortReason`; '' when there is none. */
function firstStderrLine(sessionDir, secrets) {
  let text = '';
  try { text = fs.readFileSync(path.join(sessionDir, 'stderr.log'), 'utf8'); } catch { return ''; }
  const line = text.split('\n').find((l) => l.trim() !== '');
  return line ? results.shortReason(line, secrets) : '';
}

/**
 * Judged graders from `<sessionDir>/scores/<rubric>.json`, in the spec's `metrics` order (D6): our 1-5 `scores.overall`
 * becomes Sunstone's 0-1 score, `(overall - 1) / 4` clamped to [0, 1]; `pass` is score >= 0.5. A judge never decides an outcome.
 */
function judgeGraders(sessionDir, spec) {
  const out = [];
  // judge.js writes one file per rubric, so two metrics sharing a rubric (dev-loop-fastapi lists code-quality.md twice) are one score.
  const seen = new Set();
  for (const m of spec.metrics || []) {
    if (!m || typeof m.rubric !== 'string' || m.rubric === '') continue;
    const name = m.rubric.replace(/\.md$/, '');
    if (!/^[A-Za-z0-9._-]+$/.test(name) || seen.has(name)) continue;
    seen.add(name);
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(sessionDir, 'scores', `${name}.json`), 'utf8')); } catch { continue; }
    const overall = doc && doc.scores && doc.scores.overall;
    if (typeof overall !== 'number' || !Number.isFinite(overall)) continue;
    const score = Math.min(1, Math.max(0, (overall - 1) / 4));
    const model = typeof doc.model === 'string' && doc.model ? doc.model : 'unknown';
    out.push({ type: 'judge', pass: score >= 0.5, judged: true, score, detail: `judged ${score} by ${model}: ${name} ${overall}/5`, judgeModel: model });
  }
  return out;
}

/**
 * The outcome of one session (section 3.3), decided from how it ended first, never from an empty check list:
 * `timed_out` (exit 124, or a signal kill); `incomplete` with a named reason (provider error, setup failure); `fail`; `unverifiable`
 * (the pre-storage name Sunstone's arm counts use; stored as `incomplete` + "unverifiable"); `pass`.
 */
function decideOutcome(entry, spec, stream, sessionDir, secrets) {
  const code = entry.exit_code === undefined ? (entry.status === 'completed' ? 0 : 1) : entry.exit_code;
  if (entry.setup_error) return { outcome: 'incomplete', incompleteReason: `setup failed: ${results.shortReason(entry.setup_error, secrets)}` };
  if (code === 124 || code === null) return { outcome: 'timed_out' };
  if (stream.present && stream.providerErrorText !== null && stream.providerErrorText !== undefined) {
    return { outcome: 'incomplete', incompleteReason: `provider error: ${results.shortReason(stream.providerErrorText, secrets) || 'API error'}` };
  }
  if (code !== 0) {
    if (stream.present && stream.hasResult) return { outcome: 'fail' };
    const why = firstStderrLine(sessionDir, secrets) || `claude exited with code ${code}`;
    return { outcome: 'incomplete', incompleteReason: `provider error: ${why}` };
  }
  const checks = Array.isArray(entry.binary_checks) ? entry.binary_checks : [];
  if (!(spec.binary_checks || []).length || checks.length === 0) return { outcome: 'unverifiable' };
  return { outcome: checks.every((c) => c.passed) ? 'pass' : 'fail' };
}

// ---------------------------------------------------------------------------------------------------------------
// Identity and the evaluated copy (D17)
// ---------------------------------------------------------------------------------------------------------------

/** git status limited to `packages/`: at most 20 repo-relative paths; both fields null/empty when git cannot be read. */
function workingTree(root) {
  const git = (args) => spawnSync('git', ['-c', 'core.fsmonitor=', '-c', 'core.hooksPath=/dev/null', '-C', root, ...args], { encoding: 'utf8' });
  const inside = git(['rev-parse', '--is-inside-work-tree']);
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') return { workingTreeDiffers: null, changedFiles: [] };
  const st = git(['status', '--porcelain', '--untracked-files=all', '--', 'packages']);
  if (st.status !== 0) return { workingTreeDiffers: null, changedFiles: [] };
  const files = st.stdout.split('\n').filter(Boolean).map((l) => l.slice(3));
  return { workingTreeDiffers: files.length > 0, changedFiles: files.slice(0, 20) };
}

/** True when `s` is a stored identity (AMEND-002): the hashes, version and working-tree state captured when the run started. */
function isStoredIdentity(s) {
  return !!s && typeof s === 'object' && typeof s.packageHash === 'string' && typeof s.skillHash === 'string' && typeof s.evalVersion === 'string'
    && !!s.workingTree && Array.isArray(s.workingTree.changedFiles);
}

/**
 * `{ evalId, skill, skillVersion, skillHash, packageHash, evalVersion, evaluatedCopy }` for a spec (D17). With `stored` (the
 * identity `run-eval.js` saved in `sessions.json` when the sessions ran, D2), the hashes and working-tree state come from it, not
 * from the tree and spec as they are now; absent, they are computed now.
 */
function identityFor(root, spec, specPath, stored) {
  const skill = specSkill(spec);
  if (!isSkillName(skill)) throw new SuiteError(`spec "${spec.name}": skill name "${String(skill).slice(0, 60)}" is not valid (letters, digits, ".", "_" and "-" only); set sunstone.skill`);
  if (isStoredIdentity(stored)) {
    const { packageHash, skillHash, evalVersion, workingTree: wt } = stored;
    const skillVersion = typeof stored.skillVersion === 'string' ? stored.skillVersion : null;
    const copy = { packagePath: 'packages', packageHash, skillHash, skillVersion, workingTreeDiffers: wt.workingTreeDiffers === undefined ? null : wt.workingTreeDiffers, changedFiles: wt.changedFiles.slice(0, 20) };
    return { evalId: spec.name, skill, skillVersion, skillHash, packageHash, evalVersion, evaluatedCopy: copy };
  }
  let packageHash;
  try { packageHash = hash.packagesHash(root); } catch (e) { throw new SuiteError(`cannot hash packages/ under ${root}: ${e.message}`); }
  let skillHash = packageHash;
  let skillVersion = null;
  const skillDir = path.join(root, 'packages', 'skills', skill);
  if (fs.existsSync(skillDir)) {
    try { skillHash = hash.skillHash(skillDir); skillVersion = hash.skillVersion(skillDir); } catch { skillHash = packageHash; skillVersion = null; }
  }
  let bytes;
  try { bytes = fs.readFileSync(specPath); } catch (e) { throw new SuiteError(`cannot read the spec ${path.basename(String(specPath))}: ${e.code || e.message}`); }
  const evalVersion = hash.specVersion(bytes);
  const copy = { packagePath: 'packages', packageHash, skillHash, skillVersion, ...workingTree(root) };
  return { evalId: spec.name, skill, skillVersion, skillHash, packageHash, evalVersion, evaluatedCopy: copy };
}

// ---------------------------------------------------------------------------------------------------------------
// Building the log
// ---------------------------------------------------------------------------------------------------------------

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** A spec's `sunstone.bar`, when set, must be a positive integer; throws SuiteError. */
function validateBar(spec) {
  const sb = spec.sunstone && typeof spec.sunstone === 'object' ? spec.sunstone : {};
  if (sb.bar !== undefined && !(Number.isInteger(sb.bar) && sb.bar >= 1)) throw new SuiteError(`spec "${spec.name}": sunstone.bar must be a positive integer`);
  return sb.bar;
}

/** Repeats and bar for a spec run `repeats` times (`repeatsSource` 'flag' | 'eval' | 'default'); throws SuiteError when the bar cannot be met. */
function repeatsPlanFor(spec, { repeats, repeatsSource }, limits) {
  const bar = validateBar(spec);
  try {
    return arms.resolveRepeats(
      { id: spec.name, repeats: repeatsSource === 'eval' ? repeats : undefined, bar },
      { flagRepeats: repeatsSource === 'flag' ? repeats : undefined, limits, defaultRepeats: 1 },
    );
  } catch (e) { throw new SuiteError(e.message); }
}

/**
 * Everything about a spec that would stop the log from being built, checked before any session starts so a paid run never ends
 * in "file not written": the bar against the repeats, the skill name, and the hashes of `packages/` and the skill. Returns the identity it computed, which `run-eval.js` stores in `sessions.json` (AMEND-002). Throws SuiteError.
 */
function precheck({ spec, specPath, root, limits, repeats, repeatsSource }) {
  repeatsPlanFor(spec, { repeats, repeatsSource }, limits);
  return identityFor(root, spec, specPath);
}

/** One run-level object (section 3.4) in Sunstone's key order, from one `sessions.json` entry. */
function buildRun({ entry, arm, spec, ident, runDir, secrets, reserveUsd }) {
  const sessionDir = entry.session_id ? path.join(runDir, entry.session_id) : null;
  const stream = sessionDir ? parseStream(path.join(sessionDir, 'session.jsonl')) : { present: false };
  const { outcome, incompleteReason } = decideOutcome(entry, spec, stream, sessionDir || '', secrets);
  const binary = (Array.isArray(entry.binary_checks) ? entry.binary_checks : [])
    .map((c) => ({ type: 'binaryCheck', pass: c.passed === true, detail: String(c.name) }));
  const judged = arm === WITH && sessionDir ? judgeGraders(sessionDir, spec) : [];
  const scores = judged.map((g) => g.score);
  let costUsd = typeof entry.cost_usd === 'number' ? entry.cost_usd : null;
  let costEstimated = false;
  if (entry.cost_estimated) { costUsd = Math.max(costUsd || 0, reserveUsd); costEstimated = true; }
  const pass = outcome === 'pass' ? true : (outcome === 'fail' || outcome === 'timed_out') ? false : null;
  return {
    id: ident.evalId, type: 'agent', skill: ident.skill, runtime: 'claude',
    invoked: stream.present ? stream.invokedSkills.length > 0 : null,
    loadedSkills: stream.present ? stream.loadedSkills : [],
    invokedSkills: stream.present ? stream.invokedSkills : [],
    loadedPlugins: stream.present ? stream.plugins : [],
    loadedSource: stream.present ? stream.loadedSource : null,
    turns: typeof entry.num_turns === 'number' ? entry.num_turns : null,
    claudeExitCode: entry.exit_code === undefined ? null : entry.exit_code,
    timedOut: outcome === 'timed_out',
    pass,
    outcome,
    verdict: pass === null ? null : pass ? 'pass' : 'fail',
    judgedScore: mean(scores),
    judgeModel: (judged[0] && judged[0].judgeModel) || null,
    graders: [...binary, ...judged],
    ...(incompleteReason && { incompleteReason }),
    costUsd,
    ...(costEstimated && { costEstimated: true }),
    durationMs: typeof entry.duration_ms === 'number' ? entry.duration_ms : null,
    evalId: ident.evalId, arm, run: entry.run_index + 1,
    model: stream.present && stream.model ? stream.model : results.UNKNOWN_MODEL,
    invocationMode: 'plain',
  };
}

/**
 * The run-level shape of a run the spend cap never started (section 3.3): `incomplete` with `incompleteReason` "budget exhausted",
 * no cost, no duration, no graders. It becomes a record only; Sunstone's per-eval `runs[]` and arm counts take executed runs, so
 * it is left out of them and counted there as `notRun` (exec.js:292), exactly as when it had no record at all.
 */
function unstartedRun({ arm, run, ident }) {
  return {
    id: ident.evalId, type: 'agent', skill: ident.skill, runtime: 'claude',
    invoked: null, loadedSkills: [], invokedSkills: [], loadedPlugins: [], loadedSource: null,
    turns: null, claudeExitCode: null, timedOut: false, pass: null,
    outcome: 'incomplete', verdict: null, judgedScore: null, judgeModel: null, graders: [],
    incompleteReason: BUDGET_EXHAUSTED,
    costUsd: null, durationMs: null,
    evalId: ident.evalId, arm, run,
    model: results.UNKNOWN_MODEL,
    invocationMode: 'plain',
  };
}

/** `<modelTag>-<stamp>.json` as Sunstone's run.js (717-720); `modelTag` is always `default` (we pass no `--model`). */
function logFileName(now = new Date()) {
  return `default-${now.toISOString().replace(/[:.]/g, '-')}.json`;
}

/**
 * The suite log for one finished run. `sessions` is the parsed `sessions.json` (it must carry D2's `sunstone` object), `spec` the
 * parsed spec read from `specPath`. Returns `{ skip: reason }` when the spec's variants do not map to Sunstone's two arms,
 * else `{ log, fileName, evalResult, ident, ctx }`. Throws SuiteError for what cannot be built (a bar above the repeats, a bad name).
 */
function buildSuite({ spec, specPath, sessions, runDir, root, limits, secrets = [], now = new Date() }) {
  const plan = planArms(spec);
  if (!plan.ok) return { skip: plan.reason };
  const meta = sessions.sunstone;
  if (!meta || typeof meta !== 'object') throw new SuiteError('sessions.json has no "sunstone" object: the run was made with ensemble.sunstoneMetrics off');
  validateBar(spec);
  const ident = identityFor(root, spec, specPath, meta.identity);
  const capUsd = typeof meta.max_usd === 'number' ? meta.max_usd : limits.maxUsdPerSuite;
  const reserveUsd = Math.min(limits.runReserveUsd, capUsd);
  const repeatsPlan = repeatsPlanFor(spec, { repeats: meta.repeats, repeatsSource: meta.repeats_source }, limits);

  const runsByArm = { [WITH]: [], [BASE]: [] };
  // Every planned run of an arm, in run order: the executed ones, and an `incomplete` "budget exhausted" record for each repeat
  // the spend cap never started (it has no sessions.json entry). Only the executed ones feed the per-eval result.
  const recordRuns = [];
  const variants = Array.isArray(sessions.variants) ? sessions.variants : [];
  for (const [arm, id] of [[WITH, plan.withSkill], [BASE, plan.baseline]]) {
    const mine = variants.filter((v) => v.variant_id === id).sort((a, b) => a.run_index - b.run_index);
    for (const entry of mine) runsByArm[arm].push(buildRun({ entry, arm, spec, ident, runDir, secrets, reserveUsd }));
    const started = new Set(runsByArm[arm].map((r) => r.run));
    const unstarted = [];
    for (let run = 1; run <= repeatsPlan.repeats; run++) if (!started.has(run)) unstarted.push(unstartedRun({ arm, run, ident }));
    recordRuns.push(...[...runsByArm[arm], ...unstarted].sort((a, b) => a.run - b.run));
  }

  const ev = { id: ident.evalId, skill: ident.skill, invocation: 'plain' };
  const evalResult = arms.summarizeEval(ev, repeatsPlan, runsByArm, { runtime: 'claude', copy: ident.evaluatedCopy });
  const ctx = {
    skill: ident.skill, skillVersion: ident.skillVersion, skillHash: ident.skillHash, packageHash: ident.packageHash, evalVersion: ident.evalVersion,
    replay: { model: null, settings: { maxTurns: null, allowedTools: null, timeoutSec: meta.timeout_sec, runUsd: limits.runReserveUsd } },
  };
  const records = recordRuns.map((r) => results.buildResult(r, ctx));
  const total = evalResult.runs.reduce((s, r) => s + (r.costUsd || 0), 0);
  const log = {
    requestedModel: null,
    model: 'default',
    runtime: 'claude',
    startedAt: now.toISOString(),
    maxUsd: capUsd,
    cache: { reused: 0, executed: variants.length, stored: 0, enabled: false },
    replay: null,
    timeoutSec: meta.timeout_sec,
    concurrency: meta.parallel,
    totalCostUsd: total,
    peakCommittedUsd: typeof meta.peak_committed_usd === 'number' ? meta.peak_committed_usd : total,
    env: { allowlisted: [], homeMode: 'passthrough' },
    passed: evalResult.outcome === 'pass' ? 1 : 0,
    failed: evalResult.outcome === 'fail' || evalResult.outcome === 'timed_out' ? 1 : 0,
    incomplete: evalResult.outcome === 'incomplete' ? 1 : 0,
    providerErrored: evalResult.outcome !== 'incomplete' && evalResult.providerErrors > 0 ? 1 : 0,
    total: 1,
    results: [evalResult],
    records,
  };
  return { log, fileName: logFileName(now), evalResult, ident, ctx };
}

// ---------------------------------------------------------------------------------------------------------------
// Baselines (D10, section 3.7; run.js:684-693)
// ---------------------------------------------------------------------------------------------------------------

/**
 * The regression check and the baseline write for one finished eval, by Sunstone's rules: a summary is written only when the
 * status is `no-baseline` or `ok` and the model is known, or with `updateBaselines`; never for an eval that cannot be
 * summarized (incomplete, or a provider error). Returns `{ status, written, regression, storeError, lines }`.
 */
function applyBaselines({ evalResult, ctx, baselinesDir, root, secrets = [], updateBaselines = false }) {
  const lines = [];
  const bctx = { ...ctx, model: results.evalModel(evalResult.runs) };
  let candidate;
  try { candidate = results.toBaselineSummary(evalResult, bctx); } catch (e) {
    if (!(e instanceof results.BaselineError)) throw e;
    lines.push(`baseline summary not written: ${e.message}`);
    let regression = false;
    let status = 'incomplete';
    // A determined with-skill fail still meets the regression check; it is never a write.
    if (evalResult.providerErrors > 0 && evalResult.reliable === false) {
      const probe = results.checkAgainstBaseline(baselinesDir, evalResult, bctx);
      status = probe.status;
      lines.push(`regression check vs committed summary: ${probe.status}${probe.reasons.length ? ` (${results.stripControl(probe.reasons.join('; '))})` : ''}`);
      regression = probe.status === 'regression';
    }
    return { status, written: null, regression, storeError: null, lines };
  }
  const check = results.checkAgainstBaseline(baselinesDir, evalResult, bctx);
  lines.push(`regression check vs committed summary: ${check.status}${check.reasons.length ? ` (${results.stripControl(check.reasons.join('; '))})` : ''}`);
  for (const n of check.notes || []) lines.push(`  note: ${results.stripControl(n)}`);
  const unknownModel = candidate.model === results.UNKNOWN_MODEL;
  const mayWrite = updateBaselines || (!unknownModel && (check.status === 'no-baseline' || check.status === 'ok'));
  if (!mayWrite) {
    const why = unknownModel ? 'the runtime reported no (or no single) model id, recorded as "unknown"' : check.status === 'regression' ? 'a regression against a reliable committed summary' : `the result is ${check.status}`;
    lines.push(`baseline summary NOT written (${why}); the committed file is unchanged. Pass --update-baselines to replace it deliberately.`);
    return { status: check.status, written: null, regression: check.status === 'regression', storeError: null, lines };
  }
  const writeRoot = root && isUnder(root, baselinesDir) ? root : undefined;
  const written = results.writeBaseline(baselinesDir, candidate, { secrets, repoRoot: root, root: writeRoot });
  lines.push(`baseline summary: ${written}`);
  return { status: check.status, written, regression: check.status === 'regression', storeError: null, lines };
}

/** Sunstone run.js's exit code: 2 (a file not stored) outranks 1 (a failing eval, a regression), which outranks 4 (incomplete or provider-errored). */
function exitCodeFor({ log, regressions = 0, storeErrors = 0 }) {
  if (storeErrors > 0) return 2;
  if (log.failed > 0 || regressions > 0) return 1;
  return log.incomplete > 0 || log.providerErrored > 0 ? 4 : 0;
}

/**
 * Everything after the sessions ran: build the log, write it, and (with `baselines`) check and write the baseline.
 * `say` and `warn` receive one line each. Returns `{ skip }`, or `{ file, log, exit, regression, written }`.
 * A log that cannot be built or written throws SuiteError/ResultError (the caller reports exit 2).
 */
function produce({ spec, specPath, sessions, runDir, paths, limits, secrets = [], baselines = false, updateBaselines = false, now = new Date(), say = () => {}, warn = () => {} }) {
  const built = buildSuite({ spec, specPath, sessions, runDir, root: paths.root, limits, secrets, now });
  if (built.skip) { warn(built.skip); return { skip: built.skip }; }
  const guardRoot = isUnder(paths.root, paths.resultsDir) ? paths.root : undefined;
  const file = results.writeSuiteLog(paths.resultsDir, built.fileName, built.log, { secrets, repoRoot: paths.root, root: guardRoot });
  say(`results: ${file}`);
  let regression = false;
  let written = null;
  let storeErrors = 0;
  if (baselines) {
    try {
      const b = applyBaselines({ evalResult: built.evalResult, ctx: built.ctx, baselinesDir: paths.baselinesDir, root: paths.root, secrets, updateBaselines });
      for (const l of b.lines) say(`  ${l}`);
      regression = b.regression;
      written = b.written;
      if (regression) warn(`REGRESSION ${built.evalResult.id} [claude]: see the regression check above`);
    } catch (e) {
      storeErrors += 1;
      warn(`RESULT NOT STORED for eval "${built.evalResult.id}": ${e.message}`);
    }
  }
  return { file, log: built.log, exit: exitCodeFor({ log: built.log, regressions: regression ? 1 : 0, storeErrors }), regression, written };
}

module.exports = {
  SuiteError, REPO_ROOT, WITH, BASE, sunstonePaths, armOf, planArms, parseStream, firstStderrLine, judgeGraders, decideOutcome,
  workingTree, isStoredIdentity, identityFor, buildRun, unstartedRun, BUDGET_EXHAUSTED, logFileName, buildSuite, applyBaselines, exitCodeFor, produce, isUnder,
  validateBar, repeatsPlanFor, precheck,
};
