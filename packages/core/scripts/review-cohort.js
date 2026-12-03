#!/usr/bin/env node
'use strict';
/**
 * Review wall-time cohort documents, in the shape review-walltime.js reads (schema review-walltime-cohort/1).
 *
 *   node review-cohort.js current|baseline [--cwd <root>] [--base <ref>] [--before <ISO>] [--out <file>]
 *
 * `baseline`: one row per past end-of-run `/code-review`, from the `[review-pending]` and result rows of
 * `refs/ensemble/records/<slug>:discovered.jsonl`. `current`: one row per review run under
 * `.ensemble/pr-review/run/` (written by review-run-writer.js), made by review-walltime.js `rowFromTiming`
 * over review-timing.js `loadReviewTiming`. Where a row's PR, tier and round come from is specific to this
 * repository and lives here, so the port in review-walltime.js carries no change of ours.
 *
 * Read-only: git through spawnSync with array arguments, files only read; a file is written only at --out.
 * Not gated on ensemble.sunstoneMetrics (like review-timing.js and pr-metrics.js).
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseTrd } = require('../lib/trd-parser');
const { loadReviewTiming } = require('./review-timing');
const { SCHEMA, TIERS, ROUNDS, MINIMUMS, computeWalltimeCohort, rowFromTiming } = require('./review-walltime');

const RECORDS_PREFIX = 'refs/ensemble/records/';
const RUN_DIR = path.join('.ensemble', 'pr-review', 'run');
const TRACE_DIR = path.join('.ensemble', 'state', 'toolchain');
const PENDING = /^\[review-pending\] \/code-review on ([0-9a-f]{40})\b/;
const WALL_REASON = 'no row of discovered.jsonl between this review-pending row and the next resolves a review: the review reported no result';
const GATE_REASON = 'our records count no local-CI gate runs per review';
const SHIP_ROUND_REASON = "a /ship-build findings round includes the fix step's work; the baseline holds end-of-run reviews only";
const NO_HEAD_REASON = 'the review recorded no head, so no PR can be found for it';
const TIER_NOTE = 'tier from the size of the feature TRD (1-3 tasks low, 4-9 medium, 10+ high)';
const round3 = (value) => Math.round(value * 1000) / 1000;

// ---- git (read-only) ------------------------------------------------------------------------
function git(root, args) {
  const res = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return res.status === 0 && !res.error ? res.stdout : null;
}
const lines = (text) => (text === null ? [] : text.split('\n').filter((l) => l !== ''));

function prFromSubject(subject) {
  const merge = /^Merge pull request #(\d+)\b/.exec(subject);
  if (merge) return Number(merge[1]);
  const squash = /\(#(\d+)\)\s*$/.exec(subject);
  return squash ? Number(squash[1]) : null;
}

/** The first-parent line of `base`, newest first: [{hash, subject}]. */
function firstParentLine(root, base) {
  return lines(git(root, ['log', '--first-parent', '--format=%H%x09%s', base])).map((l) => {
    const i = l.indexOf('\t');
    return { hash: l.slice(0, i), subject: l.slice(i + 1) };
  });
}

/**
 * The PR that merged `head`: (2) the oldest commit of the base's first-parent line that contains the head,
 * (3) else for a squash merge the first-parent commit whose subject begins `<slug>:` and ends `(#N)`.
 * @returns {{pr: number, merge: string}|null}
 */
function resolvePr(ctx, head, slug) {
  const { root, base, line } = ctx;
  if (git(root, ['cat-file', '-e', `${head}^{commit}`]) !== null && !line.some((c) => c.hash === head)) {
    const ancestry = new Set(lines(git(root, ['rev-list', '--ancestry-path', `${head}..${base}`])));
    const through = lines(git(root, ['rev-list', '--first-parent', `${head}..${base}`])).filter((h) => ancestry.has(h));
    const oldest = through[through.length - 1];
    if (oldest) {
      const hit = line.find((c) => c.hash === oldest);
      const pr = hit ? prFromSubject(hit.subject) : null;
      if (pr) return { pr, merge: oldest };
    }
  }
  if (slug) {
    const hit = line.find((c) => c.subject.startsWith(`${slug}:`) && /\(#\d+\)\s*$/.test(c.subject));
    if (hit) return { pr: prFromSubject(hit.subject), merge: hit.hash };
  }
  return null;
}

/** Task count of the TRD for `slug` at the base, else the one TRD the PR's merge commit changed. */
function trdTaskCount(ctx, slug, merge) {
  const { root, base } = ctx;
  if (!merge && !slug) return { reason: 'no TRD found: the review names no feature and no merge commit was found' };
  const read = (file) => git(root, ['show', `${base}:${file}`]);
  let file = slug ? `docs/TRD/${slug}.md` : null;
  let md = file ? read(file) : null;
  if (md === null) {
    const changed = !merge ? [] : lines(git(root, ['diff', '--name-only', `${merge}^1`, merge, '--', 'docs/TRD/'])).filter((f) => /^docs\/TRD\/[^/]+\.md$/.test(f));
    if (changed.length !== 1) return { reason: `${changed.length === 0 ? 'no TRD' : 'more than one TRD'} found for ${slug || 'this review'} (${slug ? `docs/TRD/${slug}.md is not on ${base}` : 'the review names no feature'} and the merge commit changed ${changed.length})` };
    file = changed[0];
    md = read(file);
    if (md === null) return { reason: `${file} cannot be read at ${base}` };
  }
  const tasks = parseTrd(md).tasks.length;
  return tasks === 0 ? { reason: `${file} lists no tasks, so no tier can be read` } : { tasks, file };
}

const tierOf = (tasks) => (tasks <= 3 ? 'low' : tasks <= 9 ? 'medium' : 'high');

// ---- the shared assembly --------------------------------------------------------------------
/**
 * `reviews`: [{start (ms), head, slug, pr?, build(pr, tier, round, notes) -> {ok, row}|{ok:false,reason}, label}].
 * Resolves PR and tier (once per PR), orders each PR's reviews, builds the rows.
 */
function assemble(ctx, reviews, excluded) {
  const byPr = new Map();
  const unresolved = [];
  for (const r of reviews) {
    const known = r.pr ? ctx.line.find((c) => prFromSubject(c.subject) === r.pr) : null;
    if (r.pr && !known) { excluded.push({ what: r.label, reason: `PR #${r.pr} has no merge commit on ${ctx.base}` }); continue; }
    const found = r.pr ? { pr: r.pr, merge: known.hash } : resolvePr(ctx, r.head, r.slug);
    if (!found) { excluded.push({ what: r.label, reason: `no merged PR on ${ctx.base} contains head ${r.head}` }); unresolved.push(r); continue; }
    r.pr = found.pr;
    r.merge = found.merge;
    if (!byPr.has(r.pr)) byPr.set(r.pr, []);
    byPr.get(r.pr).push(r);
  }
  // A review whose head no longer resolves (rebased away) still happened: when its feature resolved to exactly one
  // PR, it keeps its place in that PR's order, so the review after it is not mislabelled `first`. It gives no row.
  const prsOfSlug = new Map();
  for (const [pr, group] of byPr) for (const r of group) if (r.slug) prsOfSlug.set(r.slug, (prsOfSlug.get(r.slug) || new Set()).add(pr));
  for (const r of unresolved) {
    const prs = r.slug ? prsOfSlug.get(r.slug) : undefined;
    if (prs && prs.size === 1) byPr.get([...prs][0]).push({ start: r.start, placeholder: true });
  }
  const runs = [];
  for (const [pr, group] of [...byPr].sort((a, b) => a[0] - b[0])) {
    group.sort((a, b) => a.start - b.start);
    let tier = null;
    let notes = null;
    const problems = [];
    for (const r of group) {
      if (r.placeholder) continue;
      const trd = trdTaskCount(ctx, r.slug, r.merge);
      if (trd.tasks) { tier = tierOf(trd.tasks); notes = `${TIER_NOTE}: ${trd.tasks} tasks in ${trd.file}`; break; }
      problems.push(trd.reason);
    }
    if (!tier) {
      for (const r of group) if (!r.placeholder) excluded.push({ what: r.label, reason: problems[0] });
      continue;
    }
    group.forEach((r, i) => {
      if (r.placeholder) return;
      const built = r.build(pr, tier, i === 0 ? 'first' : 're-review', notes);
      if (built.ok) runs.push({ start: r.start, row: built.row });
      else excluded.push({ what: r.label, reason: built.reason });
    });
  }
  runs.sort((a, b) => a.start - b.start || a.row.id.localeCompare(b.row.id));
  return runs;
}

function repositoryOf(root) {
  const url = (git(root, ['remote', 'get-url', 'origin']) || '').trim();
  const m = /[:/]([^/:]+\/[^/]+?)(?:\.git)?$/.exec(url);
  return m ? m[1] : null;
}

function document(root, kind, rows, starts, excluded, provenance, extra) {
  // Counted as computeWalltimeCohort counts: a wall time under the floor is listed there, never counted.
  const measured = rows.filter((r) => r.wall_min !== null && r.wall_min >= MINIMUMS.wallMin);
  const unmeasured = [];
  for (const tier of TIERS) {
    for (const round of ROUNDS) {
      if (!measured.some((r) => r.tier === tier && r.round === round)) {
        unmeasured.push({ stratum: `${tier}/${round}`, reason: `no ${tier}-tier ${round} review with a wall time among these ${kind} runs: a stratum with no data is null, not zero` });
      }
    }
  }
  const sorted = starts.slice().sort((a, b) => a - b);
  const doc = {
    schema: SCHEMA,
    captured_on: extra.today || new Date().toISOString().slice(0, 10),
    repository: repositoryOf(root),
    cohort: {
      definition: extra.definition,
      measured_between: sorted.length ? [new Date(sorted[0]).toISOString(), new Date(sorted[sorted.length - 1]).toISOString()] : [null, null],
      note: extra.note,
    },
    runs: rows,
    unmeasured,
    excluded,
    provenance,
  };
  const checked = computeWalltimeCohort(doc);
  if (!checked.ok) return { ok: false, reason: checked.reason };
  const { ok, ...metrics } = checked;
  return { ok: true, doc: { ...doc, metrics } };
}

/** A base that names no commit leaves the first-parent line empty, and every review would read as on no merged PR. */
const badBase = (ctx, reviews) => reviews.length > 0 && ctx.line.length === 0
  ? { ok: false, reason: `--base ${JSON.stringify(ctx.base)} names no commit in ${ctx.root}` } : null;

const startedBefore = (ms, before) => before === undefined || before === null || ms < Date.parse(before);
/** An unparseable --before would drop every run (any time < NaN is false) and print an empty cohort; refuse it. */
const badBefore = (before) => before !== undefined && before !== null && !Number.isFinite(Date.parse(before))
  ? { ok: false, reason: `--before ${JSON.stringify(before)} is not a date and time` } : null;

// ---- baseline -------------------------------------------------------------------------------
function baselineCohort(root, opts = {}) {
  const invalid = badBefore(opts.before);
  if (invalid) return invalid;
  const base = opts.base || 'origin/main';
  const ctx = { root, base, line: firstParentLine(root, base) };
  const excluded = [];
  const refs = lines(git(root, ['for-each-ref', '--format=%(refname)', RECORDS_PREFIX])).filter((r) => r !== `${RECORDS_PREFIX}_shared`);
  const reviews = [];
  for (const ref of refs) {
    const slug = ref.slice(RECORDS_PREFIX.length);
    const text = git(root, ['show', `${ref}:discovered.jsonl`]);
    if (text === null) continue;
    const rows = lines(text).map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((r) => r && typeof r.ts === 'string' && Number.isFinite(Date.parse(r.ts)));
    const pending = rows.filter((r) => typeof r.summary === 'string' && PENDING.test(r.summary)).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    pending.forEach((p, k) => {
      const start = Date.parse(p.ts);
      if (!startedBefore(start, opts.before)) return;
      const head = PENDING.exec(p.summary)[1];
      const named = new Set(pending.slice(0, k + 1).map((x) => x.ts));
      const upper = k + 1 < pending.length ? Date.parse(pending[k + 1].ts) : Infinity;
      const result = rows.filter((r) => typeof r.resolves === 'string' && named.has(r.resolves) && Date.parse(r.ts) > start && Date.parse(r.ts) < upper)
        .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))[0];
      reviews.push({
        start, head, slug,
        label: `review ${k + 1} of ${slug} on ${head}`,
        build(pr, tier, round, notes) {
          const wall = result ? round3((Date.parse(result.ts) - start) / 60000) : null;
          const row = {
            id: `pr${pr}-${round}-${slug}-${k + 1}`, pr, tier, round, origin: 'real',
            wall_min: wall > 0 ? wall : null,
            ...(wall > 0 ? {} : { wall_min_reason: result ? 'the result row is under 30 ms after the pending row, so the wall time rounds to zero minutes' : WALL_REASON }),
            chains: 1, gate_runs: null, gate_runs_reason: GATE_REASON,
            source: `${RECORDS_PREFIX}${slug}:discovered.jsonl, review-pending row ${p.ts}${result ? ` to result row ${result.ts}` : ', no result row'}`,
            notes,
          };
          return { ok: true, row };
        },
      });
    });
  }
  const noBase = badBase(ctx, reviews);
  if (noBase) return noBase;
  const runs = assemble(ctx, reviews, excluded);
  return document(root, 'baseline', runs.map((r) => r.row), runs.map((r) => r.start), excluded, { builder: 'packages/core/scripts/review-cohort.js baseline', base, refs: refs.length }, {
    today: opts.today,
    definition: 'End-of-run /code-review runs recorded before the review-run records existed: one row per [review-pending] row of a feature\'s discovered.jsonl on its records ref, measured to the result row it was answered by.',
    note: 'A baseline wall time runs from the pending row to the result row, so it includes the main session\'s few seconds before dispatch and after the result, which a current row (the agent\'s own span) does not.',
  });
}

// ---- current --------------------------------------------------------------------------------
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function currentCohort(root, opts = {}) {
  const invalid = badBefore(opts.before);
  if (invalid) return invalid;
  const base = opts.base || 'origin/main';
  const ctx = { root, base, line: firstParentLine(root, base) };
  const excluded = [];
  const reviews = [];
  const runDir = path.join(root, RUN_DIR);
  let ids = [];
  try { ids = fs.readdirSync(runDir).sort(); } catch { /* no runs */ }
  for (const runId of ids) {
    let isDir = false;
    try { isDir = fs.statSync(path.join(runDir, runId)).isDirectory(); } catch { /* vanished */ }
    if (!isDir) continue;
    const label = `review run ${runId}`;
    const final = readJson(path.join(runDir, runId, 'final.json'));
    if (!final) { excluded.push({ what: label, reason: 'the run has no readable final.json, so its head cannot be read' }); continue; }
    let traceText;
    try { traceText = fs.readFileSync(path.join(root, TRACE_DIR, `trace-${runId}.jsonl`), 'utf8'); } catch {
      excluded.push({ what: label, reason: 'the run has no trace file, so its wall time cannot be read' });
      continue;
    }
    const spans = lines(traceText).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((s) => s && s.type === 'span_start');
    const review = spans.find((s) => s.name === 'review');
    const start = review ? Date.parse(review.start_ts) : NaN;
    // A run that started after the cutoff is outside the cohort: it is neither a row nor an exclusion.
    if (Number.isFinite(start) && !startedBefore(start, opts.before)) continue;
    if (spans.some((s) => s.name === 'review.verdict')) { excluded.push({ what: label, reason: SHIP_ROUND_REASON }); continue; }
    if (!final.headSha) { excluded.push({ what: label, reason: NO_HEAD_REASON }); continue; }
    if (!Number.isFinite(start)) { excluded.push({ what: label, reason: 'the trace has no review span with a start' }); continue; }
    const prAttr = review.attrs && Number.isSafeInteger(review.attrs.pr) && review.attrs.pr > 0 ? review.attrs.pr : null;
    const m = /^(.*)-[0-9a-f]{12}-\d+$/.exec(runId);
    const slug = m && !/^pr\d+$/.test(m[1]) ? m[1] : null;
    reviews.push({
      start, head: final.headSha, slug, pr: prAttr, label,
      build(pr, tier, round, notes) {
        const timing = loadReviewTiming({ runId, projectRoot: root });
        return rowFromTiming({ timing, pr, tier, round, origin: 'real', source: `review-timing.js on run ${runId}`, notes });
      },
    });
  }
  const noBase = badBase(ctx, reviews);
  if (noBase) return noBase;
  const runs = assemble(ctx, reviews, excluded);
  return document(root, 'current', runs.map((r) => r.row), runs.map((r) => r.start), excluded, { builder: 'packages/core/scripts/review-cohort.js current', base, runDir: RUN_DIR }, {
    today: opts.today,
    definition: 'End-of-run /code-review runs measured from their review traces under .ensemble/pr-review/run/: the review agent\'s own span, one row per run.',
    note: 'A current wall time is the review trace\'s own span; /ship-build findings rounds are left out. No verdicts are carried across heads, so the 5x claim can never be met on this side.',
  });
}

// ---- CLI ------------------------------------------------------------------------------------
function main(argv, out = process.stdout) {
  const [kind, ...rest] = argv;
  const flags = { '--cwd': 'cwd', '--base': 'base', '--before': 'before', '--out': 'out' };
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!flags[rest[i]] || rest[i + 1] === undefined || rest[i + 1].startsWith('--')) {
      out.write(`${JSON.stringify({ error: `unknown or incomplete option ${JSON.stringify(rest[i])}. Usage: review-cohort <current|baseline> [--cwd <root>] [--base <ref>] [--before <ISO>] [--out <file>]` })}\n`);
      return 1;
    }
    opts[flags[rest[i]]] = rest[i + 1];
  }
  const build = { current: currentCohort, baseline: baselineCohort }[kind];
  if (!build) {
    out.write(`${JSON.stringify({ error: `Unknown subcommand ${JSON.stringify(kind)}. Usage: review-cohort <current|baseline> [options]` })}\n`);
    return 1;
  }
  const result = build(path.resolve(opts.cwd || process.cwd()), opts);
  if (!result.ok) {
    out.write(`${JSON.stringify({ error: result.reason })}\n`);
    return 1;
  }
  const text = `${JSON.stringify(result.doc, null, 2)}\n`;
  if (opts.out) {
    try { fs.writeFileSync(opts.out, text); } catch (error) {
      out.write(`${JSON.stringify({ error: `cannot write --out ${JSON.stringify(opts.out)}: ${error.message}` })}\n`);
      return 1;
    }
  } else out.write(text);
  return 0;
}

module.exports = { currentCohort, baselineCohort, resolvePr, main };

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
