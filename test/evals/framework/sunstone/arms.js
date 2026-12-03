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
 * modified here (job building, leak checks and the runner requires dropped; resolveRepeats takes our runner's default repeat count):
 *   evals/lib/arms.js   (uplift, upliftLabel, summarizeEval)
 *   evals/lib/exec.js   (resolveRepeats, armStats, reliability)
 */
'use strict';

/**
 * With-skill and baseline arms: the numbers one eval yields. Per-arm counts, reliability (k of n), uplift and the eval-level
 * result, from per-run results. Pure functions: nothing here reads a file or starts a process.
 */

const results = require('./results');

const ARMS = ['with-skill', 'baseline'];

/** How each runtime's uplift is to be read (the Claude arm loads a whole package). */
const UPLIFT_LABELS = results.UPLIFT_LABELS;
const upliftLabel = (runtime, withSkillAdds) => results.upliftLabelFor(runtime, withSkillAdds);

/**
 * Repeats and bar for an eval: `--repeats` (flag) over the eval's `repeats` over the default count; `bar`
 * from the eval, else the default bar (limits.json) scaled to the repeat count when that differs from the default
 * (4 of 5 becomes 3 of 3, 8 of 10). Sources are reported: 'flag' | 'eval' | 'default' | 'scaled'.
 * Ours: the default count is `defaultRepeats` (our runner runs 1 when nothing says otherwise, D20), else `limits.repeats` as Sunstone does.
 * Throws a message naming the eval when the bar cannot be met.
 */
function resolveRepeats(ev, { flagRepeats, limits, defaultRepeats }) {
  const repeats = flagRepeats || ev.repeats || defaultRepeats || limits.repeats;
  const repeatsSource = flagRepeats ? 'flag' : ev.repeats ? 'eval' : 'default';
  let bar = ev.bar;
  let barSource = 'eval';
  if (bar === undefined) {
    bar = repeats === limits.repeats ? limits.bar : Math.ceil((limits.bar / limits.repeats) * repeats);
    barSource = repeats === limits.repeats ? 'default' : 'scaled';
  }
  if (bar > repeats) throw new Error(`eval "${ev.id}": bar ${bar} (${barSource}) exceeds repeats ${repeats} (${repeatsSource})`);
  return { repeats, bar, repeatsSource, barSource };
}

/** Counts for one arm. `planned` is the repeat count; runs that never started are `notRun`. */
function armStats(runs, planned) {
  const executed = runs.filter((r) => r.outcome !== 'incomplete' && r.outcome !== 'aborted' && r.outcome !== 'unverifiable');
  return {
    passes: executed.filter((r) => r.outcome === 'pass').length,
    runs: executed.length,
    timedOut: executed.filter((r) => r.outcome === 'timed_out').length,
    unverifiable: runs.filter((r) => r.outcome === 'unverifiable').length,
    // A run that never reached the agent because `setup` failed is as unmeasured as a provider error and is counted with it:
    // the eval is incomplete (exit 4, no baseline summary), never a clean pass that merely ran fewer times.
    providerErrors: runs.filter((r) => r.outcome === 'incomplete' && typeof r.incompleteReason === 'string' && (r.incompleteReason.startsWith('provider error') || r.incompleteReason.startsWith('setup failed'))).length,
    setupFailures: runs.filter((r) => r.outcome === 'incomplete' && typeof r.incompleteReason === 'string' && r.incompleteReason.startsWith('setup failed')).length,
    notRun: Math.max(0, planned - executed.length),
  };
}

/** Reliable when passes reach the bar; false when the bar can no longer be reached; null while undetermined. */
function reliability(stats, bar, planned) {
  if (stats.passes >= bar) return true;
  if (stats.passes + Math.max(0, planned - stats.runs) < bar) return false;
  return null;
}

/** Uplift as a fraction: with-skill pass rate minus baseline pass rate; null when either arm has no executed run. */
function uplift(withStats, baseStats) {
  if (!withStats.runs || !baseStats.runs) return null;
  return withStats.passes / withStats.runs - baseStats.passes / baseStats.runs;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Eval-level result from its per-run results. runs: { 'with-skill': [...], baseline: [...] } (executed runs only;
 * a run that never started is simply absent). plan: { repeats, bar, repeatsSource, barSource }.
 * `abort` (string) marks a leaked baseline: the baseline is not scored and the eval fails.
 */
function summarizeEval(ev, plan, runs, { runtime = 'claude', abort = null, copy = null } = {}) {
  const withRuns = runs['with-skill'] || [];
  const baseRuns = runs.baseline || [];
  const withStats = armStats(withRuns, plan.repeats);
  const baseStats = abort ? null : armStats(baseRuns, plan.repeats);
  const reliable = abort ? false : reliability(withStats, plan.bar, plan.repeats);
  const all = [...withRuns, ...baseRuns];
  const cost = all.reduce((sum, r) => sum + (r.costUsd || 0), 0);
  const invokedRuns = withRuns.filter((r) => r.invoked).length;
  const judged = withRuns.map((r) => r.judgedScore).filter((x) => typeof x === 'number');
  // A provider error leaves a run unmeasured and never counts. The verdict derives from with-skill reliability alone: already decided
  // (reached the bar, or can no longer reach it) it stands; only an undecided one is `incomplete`. A baseline-arm error never changes it.
  // Whatever the verdict, the arms did not both run `repeats` times: no baseline summary, and the uplift is undetermined.
  const providerErrors = withStats.providerErrors + (baseStats ? baseStats.providerErrors : 0);
  const setupFailures = withStats.setupFailures + (baseStats ? baseStats.setupFailures : 0); // included in providerErrors
  const outcome = reliable === true ? 'pass' : reliable === false ? 'fail' : 'incomplete';
  return {
    id: ev.id, type: 'agent', skill: ev.skill, runtime, arms: true,
    outcome, pass: outcome === 'incomplete' ? null : reliable, verdict: outcome === 'incomplete' ? null : reliable ? 'pass' : 'fail',
    repeats: plan.repeats, repeatsSource: plan.repeatsSource, bar: plan.bar, barSource: plan.barSource,
    reliable, invocationMode: ev.invocation,
    withSkill: withStats, baseline: baseStats,
    providerErrors,
    setupFailures,
    uplift: abort || providerErrors > 0 ? null : uplift(withStats, baseStats),
    withSkillAdds: (ev.sharedPackages || []).length > 0 ? [ev.package] : [],
    upliftLabel: upliftLabel(runtime, (ev.sharedPackages || []).length > 0 ? [ev.package] : []),
    expectInvoked: ev.expectInvoked === undefined ? null : ev.expectInvoked,
    invokedRuns,
    invokedAsExpected: ev.expectInvoked === undefined || !withRuns.length ? null : (ev.expectInvoked ? invokedRuns === withRuns.length : invokedRuns === 0),
    ...(abort && { abort }),
    evaluatedCopy: copy,
    judgedScore: mean(judged),
    judgeModel: (withRuns.find((r) => r.judgeModel) || {}).judgeModel || null,
    costUsd: cost,
    ...(all.some((r) => r.costEstimated) && { costEstimated: true }),
    graders: [],
    runs: all,
  };
}

module.exports = { ARMS, UPLIFT_LABELS, upliftLabel, resolveRepeats, armStats, reliability, uplift, summarizeEval };
