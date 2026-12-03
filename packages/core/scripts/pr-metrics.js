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
 * modified here (leaving out sameNumber and checkAgainstBaseline; the CLI reduced to the
 * subcommands below, with the exit code set through process.exitCode):
 *   packages/development/lib/pr-review-metrics.js   lines 40-318 and 383-596
 *                                                   (computeMetrics, compareCohorts and helpers)
 *   packages/development/lib/pr-review-state.js     lines 48-117 (redact and its patterns)
 *   packages/development/lib/pr-review-cli.js       lines 411-419 and 1172-1219
 *                                                   (stdin read, output, error and exit behaviour)
 *
 * PR cohort review metrics: the numbers Sunstone's `metrics` and `metrics-compare` print, from
 * the same merged-PR records (`gh pr view --json number,title,author,createdAt,mergedAt,reviews,
 * comments,commits`). The port is line for line on purpose: the output must be identical for
 * any input, so nothing is tidied. Run `node pr-metrics.js metrics < payload.json`.
 *
 * Two of Sunstone's input quirks are kept, not fixed (OWNER-CALL, roadmap item 11):
 *   1. `botLogins` is ignored. Only a `bots` key is read, so a payload carrying `botLogins`
 *      gets the default bot list.
 *   2. A committed baseline file's `metrics.noise_rate_by_author_response_class` is not read;
 *      only `metrics.noise_rate` is. Sunstone's committed baselines carry the former, so their
 *      noise-rate target is always `baseline-value-unavailable`. `fromBaselineFile` likewise
 *      reads a `by_tier` key those files lack, giving `byTier.baseline: []`.
 * Also kept: the `createdAt` earliest/latest are a lexical sort of the strings, not a date sort.
 *
 * Two more subcommands print the runbook's per-PR figures in the form of its own record files, as
 * lines rather than one JSON object (docs/guides/pr-review-cycle-time-pilot.md at c9a147fe, section
 * 3.3 `counted_reviews` / `first_review_hours` and 3.1; written fresh here, not ported):
 *   first-review-latency  one `{"number":N,"hours":H}` line per PR with a counted review, in input
 *                         order (the runbook's /tmp/first-review-latency.jsonl)
 *   open-to-merge         one hours-to-merge number per merged PR, sorted numerically (the runbook's
 *                         /tmp/open-to-merge-hours.txt)
 * A counted review has a submittedAt and, when the PR has an author login, a different author login;
 * bots count (unlike waitOnHumanHours, which is human only, on purpose). The cohort median and p75 are
 * the runbook's own jq/awk lines over those files; no percentile rule is written here.
 *
 * A fifth subcommand, `collect`, fetches the input read-only (written fresh here, following the
 * capture recipe in docs/guides/pr-review-metrics.md sections 2.1, 2.2 and 2.5 at c9a147fe):
 *   collect [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--repo owner/name]
 * It runs `gh repo view` (only when `--repo` is not given), `gh pr list`, one `gh pr view` per PR,
 * `git remote get-url origin` and `git log`, and prints `{"prs":[...],"revertCommitsOnDefaultBranch":N}`, which `metrics` reads unchanged. It
 * writes no file and no `gh` write verb is used.
 *
 * The output of `metrics` and `metrics-compare` goes through `redact`, as Sunstone's CLI does, so a
 * credential-shaped string in an input field prints as [REDACTED]. The other three are not redacted:
 * `first-review-latency` and `open-to-merge` print only numbers, and `collect` prints the raw
 * `gh pr view` records (titles and comment bodies included) unchanged, because `metrics` reads them;
 * treat its output as you would the PRs themselves. This script writes only to stdout; it writes no file, so
 * the `ensemble.sunstoneMetrics` switch (which governs files under `.ensemble/`) is not consulted.
 */
'use strict';

const fs = require('fs');
const { spawnSync } = require('child_process');

/** The default bot list, matching the runbook's `bots` definition. A caller may pass its own. */
const DEFAULT_BOTS = Object.freeze([
  'github-actions',
  'coderabbitai',
  'dependabot',
  'copilot-pull-request-reviewer',
  'renovate',
]);

/** The author-response classes that count as noise (AC-019-2). */
const NOISE_CLASSES = Object.freeze(['wrong', 'intentional', 'unimportant']);
const RESPONSE_CLASSES = Object.freeze(['fixed', ...NOISE_CLASSES]);

/** A cohort must be at least this big and this long to be reportable (REQ-019 cohort rule). */
const COHORT_MINIMUMS = Object.freeze({ prs: 20, days: 30 });

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

function failure(reason) {
  return { ok: false, reason, cohort: null, metrics: null };
}

/** An ISO timestamp as epoch seconds, or null when it cannot be read. */
function seconds(value) {
  if (!isText(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed / 1000 : null;
}

/** The runbook's definition of a human: not in the bot list, no `[bot]` suffix, no `app/` prefix. */
function isHuman(login, bots) {
  if (!isText(login)) return false;
  const name = login.trim();
  return !bots.includes(name) && !name.endsWith('[bot]') && !name.startsWith('app/');
}

/** The median of the readable numbers, or null when there are none. The runbook's `median`. */
function median(values) {
  const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = sorted.length / 2;
  return sorted.length % 2 === 1 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The nearest-rank percentile the runbook uses: ceil(p * n / 100), 1-indexed. */
function percentile(values, p) {
  const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const rank = Math.floor((p * sorted.length + 99) / 100) - 1;
  return sorted[Math.min(Math.max(rank, 0), sorted.length - 1)];
}

function mean(values) {
  const readable = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (readable.length === 0) return null;
  return readable.reduce((sum, value) => sum + value, 0) / readable.length;
}

/** The author's login, however the record spells it. */
function authorLogin(record) {
  return isObject(record) && isObject(record.author) && isText(record.author.login) ? record.author.login : null;
}

const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);

/** Reviews by a human who is not the PR's author. */
function humanReviews(pr, bots) {
  const author = authorLogin(pr);
  return listOf(pr.reviews).filter((review) => {
    const login = authorLogin(review);
    return isHuman(login, bots) && login !== author;
  });
}

/**
 * Human comments: non-empty issue comments plus non-empty review bodies, by
 * anyone but the author.
 */
function humanCommentCount(pr, bots) {
  const author = authorLogin(pr);
  const comments = listOf(pr.comments).filter((comment) => {
    const login = authorLogin(comment);
    return isHuman(login, bots) && login !== author && isText(comment.body);
  });
  const reviewBodies = humanReviews(pr, bots).filter((review) => isText(review.body));
  return comments.length + reviewBodies.length;
}

/** Hours from PR creation to the first human response, or null when none ever came. */
function waitOnHumanHours(pr, bots) {
  const opened = seconds(pr.createdAt);
  if (opened === null) return null;
  const author = authorLogin(pr);

  const responses = [
    ...humanReviews(pr, bots)
      .filter((review) => isText(review.submittedAt))
      .map((review) => seconds(review.submittedAt)),
    ...listOf(pr.comments)
      .filter((comment) => {
        const login = authorLogin(comment);
        return isHuman(login, bots) && login !== author;
      })
      .map((comment) => seconds(comment.createdAt)),
  ].filter((value) => value !== null);

  if (responses.length === 0) return null;
  return (Math.min(...responses) - opened) / 3600;
}

/**
 * Fix rounds: a review that was acted on -- a review with at least one commit
 * after it and before the next review (or the merge, for the last review).
 * Bot reviews count here, unlike the human-only metrics: a round is work the
 * author did, whoever asked for it.
 */
function fixRounds(pr) {
  const author = authorLogin(pr);
  const mergedAt = seconds(pr.mergedAt);
  const reviews = listOf(pr.reviews)
    .filter((review) => isText(review.submittedAt) && (author === null || authorLogin(review) !== author))
    .map((review) => seconds(review.submittedAt))
    .filter((value) => value !== null)
    .sort((a, b) => a - b);
  const commits = listOf(pr.commits)
    .map((commit) => seconds(commit.committedDate))
    .filter((value) => value !== null);

  return reviews.filter((review, index) => {
    const until = index + 1 < reviews.length ? reviews[index + 1] : mergedAt;
    return commits.some((commit) => commit > review && (until === null || commit < until));
  }).length;
}

/**
 * The noise rate (AC-019-2): (wrong + intentional + unimportant) / presented.
 *
 * `null` with a reason when no response records were supplied -- historical
 * PRs carry none, and a hand-classified estimate is not a measurement.
 */
function noiseRate(responses) {
  if (responses === undefined || responses === null) {
    return {
      value: null,
      reason: 'no per-finding author-response records were supplied; the noise rate is not estimated',
      counts: null,
      presented: 0,
    };
  }
  if (!Array.isArray(responses) || !responses.every(isObject)) {
    return { value: null, reason: 'author-response records must be an array of objects', counts: null, presented: 0 };
  }

  const counts = { fixed: 0, wrong: 0, intentional: 0, unimportant: 0, unclassified: 0 };
  for (const record of responses) {
    const response = isText(record.response) ? record.response.trim().toLowerCase() : null;
    if (response !== null && RESPONSE_CLASSES.includes(response)) counts[response] += 1;
    else counts.unclassified += 1;
  }

  const presented = responses.length;
  if (presented === 0) {
    return { value: null, reason: 'no findings were presented in this cohort', counts, presented };
  }
  // An unclassified response is NOT quietly treated as a real finding or as
  // noise: it is counted and named, and the rate says how many it covers.
  const noisy = NOISE_CLASSES.reduce((sum, name) => sum + counts[name], 0);
  const result = { value: noisy / presented, reason: null, counts, presented };
  if (counts.unclassified > 0) {
    result.reason = `${counts.unclassified} of ${presented} responses carry no recognised class and are counted as neither fixed nor noise`;
  }
  return result;
}

/** The per-tier breakdown: records with no tier are grouped as `untiered`, and nothing fails. */
function tierOf(pr) {
  return isText(pr.tier) ? pr.tier.trim().toLowerCase() : 'untiered';
}

/**
 * Computes the review metrics for one cohort of merged PRs (AC-019-1,
 * AC-019-2).
 *
 * @param {Object} input
 * @param {Object[]} input.prs        `gh pr view` records for the cohort.
 * @param {string[]} [input.bots]     Bot logins; defaults to the runbook's list.
 * @param {Object[]} [input.findingResponses]  `[{ findingId?, response }]` with
 *   `response` in fixed | wrong | intentional | unimportant.
 * @param {number} [input.revertCommitsOnDefaultBranch]  Counted outside this module (git log).
 * @param {number} [input.incidents]  From an incident tracker; omitted means none exists.
 * @returns {{ok:boolean, reason?:string, cohort:Object|null, metrics:Object|null}}
 */
function computeMetrics(input) {
  if (!isObject(input)) return failure('invalid-input');
  const { prs } = input;
  if (!Array.isArray(prs)) return failure('prs must be an array');
  if (!prs.every(isObject)) return failure('prs must contain only PR records');

  const bots = Array.isArray(input.bots) && input.bots.every(isText)
    ? input.bots.map((login) => login.trim())
    : DEFAULT_BOTS.slice();

  const created = prs.map((pr) => seconds(pr.createdAt));
  if (created.some((value) => value === null)) return failure('every PR record needs a readable createdAt');

  const approvals = prs.map((pr) => humanReviews(pr, bots).filter((review) => review.state === 'APPROVED').length);
  const comments = prs.map((pr) => humanCommentCount(pr, bots));
  const waits = prs.map((pr) => waitOnHumanHours(pr, bots));
  const rounds = prs.map((pr) => fixRounds(pr));
  const answered = waits.filter((wait) => wait !== null);

  const spanDays = prs.length === 0 ? 0 : Math.floor((Math.max(...created) - Math.min(...created)) / 86400);
  const fivePlus = rounds.filter((count) => count >= 5).length;

  const byTier = new Map();
  prs.forEach((pr, index) => {
    const tier = tierOf(pr);
    if (!byTier.has(tier)) byTier.set(tier, { tier, prs: 0, approvals: [], rounds: [], waits: [] });
    const bucket = byTier.get(tier);
    bucket.prs += 1;
    bucket.approvals.push(approvals[index]);
    bucket.rounds.push(rounds[index]);
    bucket.waits.push(waits[index]);
  });

  const cohort = {
    prCount: prs.length,
    earliestCreatedAt: prs.length === 0 ? null : prs.map((pr) => pr.createdAt).sort()[0],
    latestCreatedAt: prs.length === 0 ? null : prs.map((pr) => pr.createdAt).sort()[prs.length - 1],
    spanDays,
    meetsMinPrs: prs.length >= COHORT_MINIMUMS.prs,
    meetsMinSpanDays: spanDays >= COHORT_MINIMUMS.days,
    bots,
  };

  const metrics = {
    humanApprovalsPerPr: { median: median(approvals), p95: percentile(approvals, 95), prsWithAny: approvals.filter((count) => count > 0).length },
    humanComments: {
      total: comments.reduce((sum, count) => sum + count, 0),
      medianPerPr: median(comments),
      p95PerPr: percentile(comments, 95),
      prsWithAny: comments.filter((count) => count > 0).length,
    },
    waitOnHumanHours: {
      median: median(answered),
      p95: percentile(answered, 95),
      prsWithHumanResponse: answered.length,
      prsWithNoHumanResponse: waits.length - answered.length,
    },
    roundsToPass: {
      median: median(rounds),
      p95: percentile(rounds, 95),
      mean: mean(rounds),
      max: rounds.length === 0 ? null : Math.max(...rounds),
      prsCommitDataTruncated: prs.filter((pr) => listOf(pr.commits).length >= 100).map((pr) => pr.number),
    },
    shareNeeding5PlusRounds: { count: fivePlus, share: prs.length === 0 ? null : fivePlus / prs.length },
    noiseRate: noiseRate(input.findingResponses),
    reverts: {
      revertPrsInCohort: prs.filter((pr) => isText(pr.title) && pr.title.trim().startsWith('Revert')).length,
      revertCommitsOnDefaultBranch: Number.isInteger(input.revertCommitsOnDefaultBranch) ? input.revertCommitsOnDefaultBranch : null,
    },
    incidents: Number.isInteger(input.incidents)
      ? { value: input.incidents, reason: null }
      : { value: null, reason: 'no incident count was supplied; it is never asserted' },
    byTier: [...byTier.values()]
      .sort((a, b) => (a.tier < b.tier ? -1 : a.tier > b.tier ? 1 : 0))
      .map((bucket) => ({
        tier: bucket.tier,
        prs: bucket.prs,
        humanApprovalsMedian: median(bucket.approvals),
        roundsMedian: median(bucket.rounds),
        waitHoursMedian: median(bucket.waits.filter((wait) => wait !== null)),
      })),
  };

  return { ok: true, cohort, metrics };
}

// ---------------------------------------------------------------------------
// TRD-042 -- cohort comparison and the revert/incident guardrail (AC-019-3,
// AC-019-4).
// ---------------------------------------------------------------------------

/**
 * The targets REQ-019 states, each relative to the baseline. `requiredReduction`
 * is the share of the baseline value that must be removed; `null` means the
 * target only asks for a lower number, with no size attached.
 */
const TARGETS = Object.freeze([
  { id: 'rounds-to-pass', metric: 'roundsToPass.median', requiredReduction: 0.3 },
  { id: 'prs-needing-5-plus-rounds', metric: 'shareNeeding5PlusRounds.share', requiredReduction: 0.5 },
  { id: 'noise-rate', metric: 'noiseRate.value', requiredReduction: 0.3 },
  { id: 'human-approvals-median', metric: 'humanApprovalsPerPr.median', requiredReduction: null },
  { id: 'wait-on-human-p95', metric: 'waitOnHumanHours.p95', requiredReduction: null },
]);

/** The counts the guardrail watches. An increase in any of them fails the cohort (AC-019-4). */
const GUARDRAIL_METRICS = Object.freeze([
  { metric: 'revertPrsInCohort', path: 'reverts.revertPrsInCohort' },
  { metric: 'revertCommitsOnDefaultBranch', path: 'reverts.revertCommitsOnDefaultBranch' },
  { metric: 'incidents', path: 'incidents.value' },
]);

function comparisonFailure(reason) {
  return {
    ok: false,
    reason,
    cohortOk: false,
    insufficient: [],
    targets: [],
    targetsMet: false,
    guardrail: 'unknown',
    guardrailBreaches: [],
    guardrailUnknown: [],
    byTier: { baseline: [], current: [] },
    met: false,
  };
}

/** Reads `a.b.c` off a metrics object; anything that is not a finite number reads as null. */
function numberAt(metrics, dotted) {
  let value = metrics;
  for (const key of dotted.split('.')) {
    if (!isObject(value)) return null;
    value = value[key];
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The snake_case metric names a committed baseline file uses -> the camelCase ones this module computes. */
function fromBaselineFile(file) {
  const b = file.metrics;
  const cohortBlock = file.cohort;
  const pick = (block, key) => (isObject(block) && typeof block[key] === 'number' ? block[key] : null);
  return {
    cohort: {
      prCount: pick(cohortBlock, 'pr_count'),
      spanDays: pick(cohortBlock, 'span_days'),
      earliestCreatedAt: isText(cohortBlock.earliest_created_at) ? cohortBlock.earliest_created_at : null,
      latestCreatedAt: isText(cohortBlock.latest_created_at) ? cohortBlock.latest_created_at : null,
    },
    metrics: {
      humanApprovalsPerPr: { median: pick(b.human_approvals_per_pr, 'median'), p95: pick(b.human_approvals_per_pr, 'p95') },
      waitOnHumanHours: { median: pick(b.wait_on_human_hours, 'median'), p95: pick(b.wait_on_human_hours, 'p95') },
      roundsToPass: { median: pick(b.rounds_to_pass, 'median'), p95: pick(b.rounds_to_pass, 'p95') },
      shareNeeding5PlusRounds: { count: pick(b.share_needing_5plus_rounds, 'count'), share: pick(b.share_needing_5plus_rounds, 'share') },
      noiseRate: { value: isObject(b.noise_rate) && typeof b.noise_rate.value === 'number' ? b.noise_rate.value : null },
      reverts: {
        revertPrsInCohort: pick(b.reverts, 'revert_prs_in_cohort'),
        revertCommitsOnDefaultBranch: pick(b.reverts, 'revert_commits_on_default_branch'),
      },
      incidents: { value: isObject(b.incidents) ? (Number.isInteger(b.incidents.value) ? b.incidents.value : null) : null },
      byTier: Array.isArray(b.by_tier) ? b.by_tier : [],
    },
  };
}

/**
 * One side of the comparison, whatever shape it arrived in: a raw cohort
 * input (`{ prs }`, computed here), a `computeMetrics` result, or a parsed
 * committed baseline file (snake_case). A side this function cannot read is
 * refused by name -- it is never treated as a cohort of zeros.
 */
function sideOf(value, name) {
  if (!isObject(value)) return { ok: false, reason: `${name} must be a cohort input, a metrics result or a baseline file` };

  if (Array.isArray(value.prs)) {
    const computed = computeMetrics(value);
    if (!computed.ok) return { ok: false, reason: `${name}: ${computed.reason}` };
    return { ok: true, cohort: computed.cohort, metrics: computed.metrics };
  }

  if (isObject(value.metrics) && isObject(value.cohort)) {
    if (isObject(value.metrics.humanApprovalsPerPr)) return { ok: true, cohort: value.cohort, metrics: value.metrics };
    if (isObject(value.metrics.human_approvals_per_pr)) return { ok: true, ...fromBaselineFile(value) };
    return { ok: false, reason: `${name}: metrics carries neither the computed nor the baseline-file field names` };
  }

  return { ok: false, reason: `${name} must be a cohort input, a metrics result or a baseline file` };
}

/** Why a cohort is too thin to compare, or null when it is big enough and long enough. */
function insufficiencyOf(cohort) {
  const prCount = Number.isInteger(cohort.prCount) ? cohort.prCount : null;
  const spanDays = Number.isInteger(cohort.spanDays) ? cohort.spanDays : null;
  if (prCount === null || spanDays === null) return { reason: 'cohort size or span was not recorded', prCount, spanDays };
  if (prCount < COHORT_MINIMUMS.prs) return { reason: `fewer-than-${COHORT_MINIMUMS.prs}-prs`, prCount, spanDays };
  if (spanDays < COHORT_MINIMUMS.days) return { reason: `shorter-than-${COHORT_MINIMUMS.days}-days`, prCount, spanDays };
  return null;
}

/**
 * Grades one target against the baseline. Every unmeasurable case is NOT MET
 * with the reason attached: a target nobody can evaluate is never evidence
 * that the change worked.
 */
function gradeTarget(target, baselineMetrics, currentMetrics) {
  const baselineValue = numberAt(baselineMetrics, target.metric);
  const currentValue = numberAt(currentMetrics, target.metric);
  const entry = {
    id: target.id,
    metric: target.metric,
    requiredReduction: target.requiredReduction,
    baseline: baselineValue,
    current: currentValue,
    achievedReduction: null,
    met: false,
  };

  if (baselineValue === null) return { ...entry, reason: 'baseline-value-unavailable' };
  if (currentValue === null) return { ...entry, reason: 'current-value-unavailable' };

  if (baselineValue === 0) {
    // Nothing can be reduced by a share of zero. Holding at zero is the only
    // outcome that is not worse than the baseline.
    return currentValue === 0
      ? { ...entry, met: true, reason: 'baseline-is-zero-held-at-zero' }
      : { ...entry, met: false, reason: 'baseline-is-zero-current-is-higher' };
  }

  const achievedReduction = (baselineValue - currentValue) / baselineValue;
  const met = target.requiredReduction === null ? currentValue < baselineValue : achievedReduction >= target.requiredReduction;
  return { ...entry, achievedReduction, met };
}

/**
 * Compares a post-change cohort with the baseline (AC-019-3, AC-019-4).
 *
 * @param {Object} input
 * @param {Object} input.baseline  A cohort input, a `computeMetrics` result or
 *   a parsed `docs/guides/review-baseline-<date>.json`.
 * @param {Object} input.current   The post-change cohort, in any of the same shapes.
 * @returns {{ok:boolean, reason?:string, cohortOk:boolean,
 *   insufficient:Array<{side:string, reason:string, prCount:?number, spanDays:?number}>,
 *   targets:Array<{id:string, metric:string, requiredReduction:?number, baseline:?number,
 *     current:?number, achievedReduction:?number, met:boolean, reason?:string}>,
 *   targetsMet:boolean, guardrail:'passed'|'failed'|'unknown',
 *   guardrailBreaches:Array<{metric:string, baseline:number, current:number}>,
 *   guardrailUnknown:Array<{metric:string, baseline:?number, current:?number}>,
 *   byTier:{baseline:Object[], current:Object[]}, met:boolean}}
 *   `met` is true only when the cohorts are big enough, every target is met
 *   AND the guardrail passed.
 */
function compareCohorts(input) {
  if (!isObject(input)) return comparisonFailure('invalid-input');

  const baseline = sideOf(input.baseline, 'baseline');
  if (!baseline.ok) return comparisonFailure(baseline.reason);
  const current = sideOf(input.current, 'current');
  if (!current.ok) return comparisonFailure(current.reason);

  const insufficient = [];
  for (const [side, value] of [['baseline', baseline], ['current', current]]) {
    const problem = insufficiencyOf(value.cohort);
    if (problem !== null) insufficient.push({ side, ...problem });
  }
  const cohortOk = insufficient.length === 0;

  // The guardrail is a matter of fact (a revert happened or it did not), so it
  // is evaluated even for a cohort too thin to certify a target.
  const guardrailBreaches = [];
  const guardrailUnknown = [];
  for (const { metric, path: dotted } of GUARDRAIL_METRICS) {
    const baselineValue = numberAt(baseline.metrics, dotted);
    const currentValue = numberAt(current.metrics, dotted);
    if (baselineValue === null || currentValue === null) {
      guardrailUnknown.push({ metric, baseline: baselineValue, current: currentValue });
    } else if (currentValue > baselineValue) {
      guardrailBreaches.push({ metric, baseline: baselineValue, current: currentValue });
    }
  }
  const guardrail = guardrailBreaches.length > 0 ? 'failed' : guardrailUnknown.length > 0 ? 'unknown' : 'passed';

  const targets = cohortOk ? TARGETS.map((target) => gradeTarget(target, baseline.metrics, current.metrics)) : [];
  const targetsMet = cohortOk && targets.every((target) => target.met);

  return {
    ok: true,
    cohortOk,
    insufficient,
    targets,
    targetsMet,
    guardrail,
    guardrailBreaches,
    guardrailUnknown,
    byTier: {
      baseline: Array.isArray(baseline.metrics.byTier) ? baseline.metrics.byTier : [],
      current: Array.isArray(current.metrics.byTier) ? current.metrics.byTier : [],
    },
    met: cohortOk && targetsMet && guardrail === 'passed',
  };
}

// ---------------------------------------------------------------------------
// redact (pr-review-state.js:48-117)
// ---------------------------------------------------------------------------

const TOKEN_PATTERNS = [
  /-----BEGIN [^\n-]*PRIVATE KEY-----(?:[\s\S]*?-----END [^\n-]*PRIVATE KEY-----|(?:(?:\r?\n|\\(?:r\\)?n)[ \t]*[A-Za-z0-9+/=]{16,}[ \t]*(?=\r?\n|\\(?:r\\)?n|$))*)/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{22,}/g,
  /sk-[A-Za-z0-9]{20,}/g,
  /xox[baprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA|ABIA|ACCA|A3T[A-Z0-9])[A-Z0-9]{16}\b/g,
  /\bAuthorization:[ \t]*(?:(?:Digest|AWS4-HMAC-SHA256)[ \t]+[^\n]+|[A-Za-z][A-Za-z0-9._~+/-]*[ \t]+[A-Za-z0-9\-._~+/]{8,}=*|[A-Za-z0-9\-._~+/]{20,}=*)/gi,
  /\bBearer\s+(?=[A-Za-z0-9\-._~+/]*\d)[A-Za-z0-9\-._~+/]{16,}=*/gi,
  // After the header patterns, which take a whole `Authorization:` or `Bearer` credential. A JSON web token: three base64url
  // segments, the first two of which are JSON (`eyJ` is `{"`); an unsigned one ends in a dot.
  /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
  // Stripe live secret and restricted keys, Google API keys, GitLab personal access tokens.
  /\b[sr]k_live_[A-Za-z0-9]{16,}/g,
  /\bAIza[0-9A-Za-z_-]{35}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
];

/**
 * `name = value` / `name: "value"`. The NAME is a whole secret-ish identifier:
 * secret, token, password, passwd, pwd, api key (api_key/api-key/apikey), access
 * key or private key, optionally prefixed (`db.`, `AWS_`, `client_`, `github`)
 * and optionally followed by `_`/`.`/`-` segments, but never continued
 * mid-word (`tokenBudget`, `monkeyPatch` and bare `key` are not names). Name
 * and separator are kept; the VALUE is replaced. The VALUE is either quoted
 * (4+ characters) or one unquoted token of 6+ chars of
 * `[A-Za-z0-9+/=_\-!@#$%^&*]` that contains a digit and a letter, is not
 * followed by `.`+non-space, `(` or more token chars, so `api_key =
 * process.env.API_KEY` (code) and `password: required` (prose) are kept.
 * The floor: `password=hunter2` (7 chars) is redacted; `password=abc12` is not. An
 * unquoted value that is only letters (`password=correcthorsebatterystaple`) is not
 * recognised either: it cannot be told from a word or an identifier (`token:
 * authentication`, `secret = generateSecret`), so redacting it would rewrite prose
 * and code again. Quote it and 4+ characters are redacted.
 */
const GENERIC_SECRET_PATTERN =
  /([\w.-]*(?:secret|token|password|passwd|pwd|api[-_]?key|access[-_]?key|private[-_]?key)(?:[_.-][\w.-]*)?\\?["']?[ \t]*[:=][ \t]*)(?:"[^"\n]{4,}"|'[^'\n]{4,}'|(?=[A-Za-z0-9+/=_\-!@#$%^&*]*\d)(?=[A-Za-z0-9+/=_\-!@#$%^&*]*[A-Za-z])[A-Za-z0-9+/=_\-!@#$%^&*]{6,}(?![A-Za-z0-9+/=_\-!@#$%^&*(]|\.\S))/gi;

const SENSITIVE_KEY_PATTERN = /token|secret|password|api[-_]?key|authorization/i;

function redactString(value) {
  return TOKEN_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, '[REDACTED]'), value)
    .replace(GENERIC_SECRET_PATTERN, (match, prefix) => `${prefix}[REDACTED]`);
}

/** Deep-redacts credential-shaped values (tokens, keys, Authorization headers). */
function redact(value) {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (typeof val === 'string' && SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redact(val);
      }
    }
    return out;
  }
  return value;
}

// ---------------------------------------------------------------------------
// The runbook's per-PR figures (pr-review-cycle-time-pilot.md sections 3.1 and 3.3)
// ---------------------------------------------------------------------------

/** The PR list of a payload: a bare array, or `{ prs: [...] }` (the shape `metrics` reads). */
function prList(payload) {
  const prs = Array.isArray(payload) ? payload : isObject(payload) ? payload.prs : undefined;
  if (!Array.isArray(prs)) throw new Error('payload must be an array of PRs or an object with a prs array');
  return prs;
}

/** Whole seconds since the epoch, as jq's `fromdateiso8601` reads the `Z` timestamps `gh` returns. */
function epochSeconds(value, pr, field) {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  if (Number.isNaN(ms)) throw new Error(`PR #${pr && pr.number}: ${field} is not a timestamp`);
  return ms / 1000;
}

/** The runbook's `counted_reviews`: submitted, and not written by the PR author when it has one. */
function countedReviews(pr) {
  const author = pr.author && pr.author.login != null ? pr.author.login : null;
  return (Array.isArray(pr.reviews) ? pr.reviews : []).filter(
    (review) => review && review.submittedAt != null && (author === null || !(review.author && review.author.login === author))
  );
}

/** One `{"number":N,"hours":H}` line per PR that has a counted review (the runbook's section 3.3). */
function firstReviewLatencyLines(payload) {
  const lines = [];
  for (const pr of prList(payload)) {
    const reviews = countedReviews(pr);
    const opened = epochSeconds(pr.createdAt, pr, 'createdAt');
    const submitted = reviews.map((review) => epochSeconds(review.submittedAt, pr, 'submittedAt'));
    if (submitted.length === 0) continue;
    // jq's `{number: $n, ...}` always carries the key; a PR with no number prints it as null, not dropped.
    lines.push(JSON.stringify({ number: pr.number === undefined ? null : pr.number, hours: (Math.min(...submitted) - opened) / 3600 }));
  }
  return lines;
}

/** Hours from creation to merge, one per merged PR, sorted numerically (the runbook's section 3.1). */
function openToMergeLines(payload) {
  return prList(payload)
    .filter((pr) => pr.mergedAt != null)
    .map((pr) => (epochSeconds(pr.mergedAt, pr, 'mergedAt') - epochSeconds(pr.createdAt, pr, 'createdAt')) / 3600)
    .sort((a, b) => a - b)
    .map(String);
}

// ---------------------------------------------------------------------------
// collect: the read-only capture (written fresh; recipe at docs/guides/pr-review-metrics.md 2.1, 2.2, 2.5)
// ---------------------------------------------------------------------------

const PR_LIMIT = 1000;
const PR_VIEW_FIELDS = 'number,title,author,createdAt,mergedAt,reviews,comments,commits';
const DEFAULT_WINDOW_DAYS = 30;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;

/** The real command runner: an argument array, never a shell string. */
function runCommand(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error };
}

/** True for a `YYYY-MM-DD` that is a real calendar date. */
function isCalendarDate(text) {
  if (!DATE_PATTERN.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

const dayText = (date) => date.toISOString().slice(0, 10);

/** `owner/name` from an origin URL (https, scp-style ssh or ssh://), or null. */
function repoFromRemote(url) {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/]+\/|[^/@\s]+@[^:/\s]+:|[^/\s]+:)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return match ? match[1] : null;
}

/**
 * Fetches the merged PRs of a window, read only. Both the command runner and the clock are
 * injected so a test runs no real `gh`.
 *
 * @param {{since?: string, until?: string, repo?: string}} opts
 * @param {{run?: Function, now?: Function}} [deps]  run(cmd, args) -> {status, stdout, stderr, error}
 * @returns {{code: number, stdout: string, stderr: string[]}}
 */
function collect(opts, deps = {}) {
  const run = deps.run || runCommand;
  const now = deps.now || (() => new Date());
  const options = opts || {};
  const stderr = [];
  const stop = (code, message) => ({ code, stdout: '', stderr: [...stderr, `pr-metrics collect: ${message}`] });

  const until = options.until !== undefined ? options.until : dayText(now());
  if (!isCalendarDate(until)) return stop(2, `--until must be a calendar date YYYY-MM-DD, got ${shown(until)}`);
  let since = options.since;
  if (since === undefined) {
    const start = new Date(`${until}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - DEFAULT_WINDOW_DAYS);
    since = dayText(start);
  }
  if (!isCalendarDate(since)) return stop(2, `--since must be a calendar date YYYY-MM-DD, got ${shown(since)}`);
  if (since > until) return stop(2, `--since ${since} is later than --until ${until}`);
  if (options.repo !== undefined && !REPO_PATTERN.test(options.repo)) {
    return stop(2, `--repo must look like owner/name, got ${shown(options.repo)}`);
  }

  /** Runs one command; a failure becomes `{ failure }` naming it. */
  const attempt = (cmd, args) => {
    const line = [cmd, ...args].join(' ');
    const r = run(cmd, args);
    if (r.error || r.status !== 0) {
      const why = r.error ? r.error.message : String(r.stderr || '').trim() || `exit status ${r.status}`;
      return { failure: `command failed: ${line} (${why})` };
    }
    return { line, stdout: String(r.stdout) };
  };
  const attemptJson = (cmd, args) => {
    const r = attempt(cmd, args);
    if (r.failure) return r;
    try {
      return { value: JSON.parse(r.stdout) };
    } catch (err) {
      return { failure: `command did not print JSON: ${r.line}` };
    }
  };

  let repo = options.repo;
  if (repo === undefined) {
    const r = attempt('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']);
    if (r.failure) return stop(1, r.failure);
    repo = r.stdout.trim();
    if (!REPO_PATTERN.test(repo)) return stop(1, `gh repo view printed ${shown(repo)}, not owner/name`);
  }

  const listed = attemptJson('gh', ['pr', 'list', '--repo', repo, '--state', 'merged', '--limit', String(PR_LIMIT), '--search', `merged:${since}..${until}`, '--json', 'number']);
  if (listed.failure) return stop(1, listed.failure);
  if (!Array.isArray(listed.value) || listed.value.some((entry) => !entry || !Number.isInteger(entry.number))) {
    return stop(1, 'gh pr list did not print an array of {number}');
  }
  const numbers = listed.value.map((entry) => entry.number);
  if (numbers.length >= PR_LIMIT) {
    stderr.push(`pr-metrics collect: WARNING: the list holds ${numbers.length} PRs, equal to --limit ${PR_LIMIT}: the cohort is truncated`);
  }

  const prs = [];
  for (const number of numbers) {
    const viewed = attemptJson('gh', ['pr', 'view', String(number), '--repo', repo, '--json', PR_VIEW_FIELDS]);
    if (viewed.failure) return stop(1, viewed.failure);
    prs.push(viewed.value);
  }

  const result = { prs };
  const omit = (reason) => stderr.push(`pr-metrics collect: revertCommitsOnDefaultBranch omitted: ${reason}`);
  const origin = attempt('git', ['remote', 'get-url', 'origin']);
  if (origin.failure) {
    omit(`cannot read the origin remote (${origin.failure})`);
  } else {
    const originRepo = repoFromRemote(origin.stdout);
    if (originRepo === null || originRepo.toLowerCase() !== repo.toLowerCase()) {
      // An origin URL can carry a credential (`https://user:token@host/...`): drop the user part and redact the rest.
      const originShown = originRepo === null ? shown(redactString(origin.stdout.trim().replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]*@/i, '$1'))) : originRepo;
      omit(`--repo ${repo} is not the origin remote (${originShown}), so a local revert count would describe another repository`);
    } else {
      const log = attempt('git', ['log', '--format=%s', 'origin/HEAD']);
      if (log.failure) omit(`cannot read origin/HEAD (${log.failure})`);
      else result.revertCommitsOnDefaultBranch = log.stdout.split('\n').filter((subject) => subject.startsWith('Revert')).length;
    }
  }
  return { code: 0, stdout: JSON.stringify(result) + '\n', stderr };
}

/** Reads `collect`'s flags (`--flag value` or `--flag=value`). Returns `{ opts }` or `{ error }`. */
function parseCollectArgs(args) {
  const opts = {};
  for (let i = 0; i < args.length; i += 1) {
    const eq = args[i].indexOf('=');
    const flag = eq === -1 ? args[i] : args[i].slice(0, eq);
    const key = { '--since': 'since', '--until': 'until', '--repo': 'repo' }[flag];
    if (key === undefined) return { error: `unknown argument ${shown(args[i])}. Usage: pr-metrics collect [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--repo owner/name]` };
    const value = eq === -1 ? args[(i += 1)] : args[i].slice(eq + 1);
    if (value === undefined) return { error: `${flag} needs a value` };
    opts[key] = value;
  }
  return { opts };
}

// ---------------------------------------------------------------------------
// CLI (pr-review-cli.js:411-419, 1172-1219, reduced to this script's subcommands)
// ---------------------------------------------------------------------------

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** A name as shown in an error: quoted text, or the JSON of whatever else was sent. */
function shown(name) {
  return typeof name === 'string' ? `'${name}'` : String(JSON.stringify(name));
}

/** Reads and parses the entire stdin as JSON. Throws on empty/invalid input. */
function readStdinJson() {
  const raw = fs.readFileSync(0, 'utf8');
  return JSON.parse(raw);
}

const HANDLERS = Object.freeze({
  metrics: (payload) => computeMetrics(payload),
  'metrics-compare': (payload) => compareCohorts(payload),
});

/** Subcommands that print lines, not one JSON object: each returns an array of lines. */
const LINE_HANDLERS = Object.freeze({
  'first-review-latency': firstReviewLatencyLines,
  'open-to-merge': openToMergeLines,
});

const SUBCOMMANDS = Object.freeze([...Object.keys(HANDLERS), ...Object.keys(LINE_HANDLERS), 'collect']);

/** `collect`: no stdin; prints the payload, warnings and failures go to stderr. */
function mainCollect(args) {
  const parsed = parseCollectArgs(args);
  if (parsed.error) {
    process.stderr.write(`pr-metrics collect: ${parsed.error}\n`);
    return 2;
  }
  const result = collect(parsed.opts);
  for (const line of result.stderr) process.stderr.write(line + '\n');
  process.stdout.write(result.stdout);
  return result.code;
}

/**
 * Entry point. Reads one JSON payload from stdin, dispatches to the matching handler and
 * prints exactly one JSON object to stdout. Returns the exit code (0 success, 1 failure); an
 * `ok: false` result is still a success. The caller sets `process.exitCode` with it and never
 * calls `process.exit()`: on macOS that right after a large write to a pipe delivers only the
 * first 64 KiB of the output.
 *
 * @param {string[]} argv  process.argv.slice(2)
 * @returns {number}
 */
function main(argv) {
  const subcommand = Array.isArray(argv) ? argv[0] : undefined;
  if (subcommand === 'collect') return mainCollect(argv.slice(1));
  const known = typeof subcommand === 'string';
  const lineHandler = known && hasOwn(LINE_HANDLERS, subcommand) ? LINE_HANDLERS[subcommand] : undefined;
  const handler = known && hasOwn(HANDLERS, subcommand) ? HANDLERS[subcommand] : lineHandler;

  if (handler === undefined) {
    process.stdout.write(
      JSON.stringify({
        error: `Unknown subcommand ${shown(subcommand)}. Usage: pr-metrics <${SUBCOMMANDS.join('|')}> < payload.json`,
      }) + '\n'
    );
    return 1;
  }

  let payload;
  try {
    payload = readStdinJson();
  } catch (err) {
    process.stdout.write(JSON.stringify({ error: `invalid JSON on stdin: ${err.message}` }) + '\n');
    return 1;
  }

  try {
    const result = handler(payload);
    if (lineHandler !== undefined) {
      process.stdout.write(result.map((line) => `${line}\n`).join(''));
      return 0;
    }
    const json = JSON.stringify(redact(result));
    if (typeof json !== 'string') {
      throw new Error('Result was not JSON-serializable');
    }
    process.stdout.write(json + '\n');
    return 0;
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    process.stdout.write(JSON.stringify({ error: redact(message) }) + '\n');
    return 1;
  }
}

module.exports = {
  computeMetrics,
  compareCohorts,
  redact,
  median,
  percentile,
  DEFAULT_BOTS,
  NOISE_CLASSES,
  RESPONSE_CLASSES,
  COHORT_MINIMUMS,
  TARGETS,
  GUARDRAIL_METRICS,
  firstReviewLatencyLines,
  openToMergeLines,
  collect,
  HANDLERS,
  LINE_HANDLERS,
  main,
};

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
