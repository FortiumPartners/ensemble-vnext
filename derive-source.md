## Intended Change

**Before** (read and run 2026-12-03): the review-runs feature (PR #258, merged today) writes one
Sunstone-form review run per review, `final.json` plus a review trace, and ported
`pr-review-timing.js` as `packages/core/scripts/review-timing.js` [read]. Nothing in this repository reads
review runs as a cohort: there is no port of `pr-review-walltime.js`, no cohort document and no baseline
[read: `grep -rn walltime packages/` finds nothing]. Every past end-of-run review left two measured rows in
its feature's `discovered.jsonl` on the records ref `refs/ensemble/records/<slug>`:
`[review-pending] /code-review on <40 hex>` (dispatched) and a row whose `resolves` names that row's `ts`
("review result arrived"). The `resolves` link is not reliable on its own: when a feature has a second
review, its result row often names the FIRST review's pending row (`deterministic-rebase-engine`: the
22:18:06 result of the 22:14:37 review resolves the 21:44:04 one), and closure rows written later
("review result arrived and was handled") resolve pending rows again [ran]. Over this repository's 61
records refs, 71 such reviews on 36 features [ran].

**After:**

### The port (`packages/core/scripts/review-walltime.js`)

`pr-review-walltime.js` line for line: `SCHEMA`, `TIERS`, `ROUNDS`, `ORIGINS`, `REQUIRED_STRATA`,
`MINIMUMS`, `SPEEDUP_TARGET`, `validateCohort`, `computeWalltimeCohort`, `carryEvidence`, `rowFromTiming`,
`compareWalltime` and every helper, with three requires swapped for ours, each already proven identical
[ran 2026-12-03: function source and `STAGES` compared equal]: `median` and `percentile` from
`pr-metrics.js` (the port of `pr-review-metrics.js`), `STAGES` from `review-timing.js`, and `isObjectId`
inlined with Sunstone's `OBJECT_ID` (`/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i`, `pr-review-scope.js:18`).

CLI, as `pr-review-cli.js walltime` (`:1047-1131`, `:1172-1219`): `node review-walltime.js walltime <
payload.json`, the payload `{action: 'summarize', cohort}` | `{action: 'row', pr, tier, round, origin,
runId, cwd? | timing, id?, source?, notes?, carry?}` | `{action: 'compare', baseline, current, cwd?,
targetFactors?}`. Same key checks (`requireKeys`, `optionalKeys`, the unknown-key refusal), same error
texts, output `JSON.stringify(redact(result)) + '\n'` (exit 0) or `{"error": ...}` (exit 1); `compare`
re-derives every real current row from `<cwd>/.ensemble/state/toolchain/trace-<run_id>.jsonl` through
`review-timing.js` `loadReviewTiming`, as Sunstone's `checkRowAgainstTrace` does. `redact` is
`pr-metrics.js`'s port of Sunstone's. An unknown subcommand prints Sunstone's usage error naming only
`walltime`.

### The cohort documents (`packages/core/scripts/review-cohort.js`)

`node review-cohort.js current|baseline [--cwd <root>] [--base <ref>] [--before <ISO>] [--out <file>]`
prints (or writes to `--out`) one document, `JSON.stringify(doc, null, 2) + '\n'`, with Sunstone's
top-level keys in its committed baseline's order: `schema` (`"review-walltime-cohort/1"`),
`captured_on` (today, `YYYY-MM-DD`), `repository` (`owner/name` from the `origin` remote URL, else
`null`), `cohort` `{definition, measured_between: [first ISO, last ISO], note}`, `runs`, `unmeasured`
(`[{stratum, reason}]` for each of the six strata with no counted run), `excluded`
(`[{what, reason}]`: every review left out, with why), `provenance` `{builder, base, refs | runDir}`,
`metrics` (= `computeWalltimeCohort(doc)` without `ok`, as Sunstone's committed baseline holds).
`--base` defaults to `origin/main`; `--before` keeps only reviews that started before it.

**Rows, current cohort.** One per end-of-run `/code-review` run: a `final.json` whose trace exists and
has no `review.verdict` span (the review-runs writer writes that span only for a `/ship-build` findings
round). A `/ship-build` round is left out and listed in `excluded` with "a /ship-build findings round
includes the fix step's work; the baseline holds end-of-run reviews only" (Sunstone's own baseline leaves
fix rounds out for the same reason). A run whose `final.json` `headSha` is `null` is left out with "the
review recorded no head, so no PR can be found for it". Otherwise: `rowFromTiming({ timing:
loadReviewTiming({runId, projectRoot}), pr, tier, round, origin: 'real', source: 'review-timing.js on run
<runId>' })`, so `id` is Sunstone's default `pr<N>-<round>-<runId>`, `wall_min` is the trace's `wall` in
minutes (3 decimals), `chains` the trace's rounds, `gate_runs` `null` with Sunstone's reason,
`review_gate_spans` 0 and `run_id` the run id. `notes` names the tier's source (below).

**Rows, baseline cohort.** One per `[review-pending] /code-review on <sha>` row of each
`refs/ensemble/records/<slug>:discovered.jsonl`, the feature's pending rows ordered by `ts` as P1, P2, …:
`id` `pr<N>-<round>-<slug>-<k>`. Review k's **result row** is the earliest row with `ts` after Pk's and
before P(k+1)'s (or with no upper bound for the last) whose `resolves` names the `ts` of any of P1…Pk; its
`wall_min` = (result `ts` − Pk `ts`) / 60000, rounded to 3 decimals. No such row gives `null` with
`wall_min_reason` "no row of discovered.jsonl between this review-pending row and the next resolves a
review: the review reported no result"; `chains` 1; `gate_runs` `null` with `gate_runs_reason` "our
records count no local-CI gate runs per review"; `source` naming the ref and both rows' `ts`. No `run_id`:
no trace exists for a past review.

**PR** (every row needs a positive integer): (1) the trace's `review` span `pr` attribute, when the review
was a `/ship-build` round; else (2) the first commit on the base's first-parent line that contains the
review's head (the oldest commit of `git rev-list --ancestry-path <sha>..<base>` intersected with
`git rev-list --first-parent <sha>..<base>`; skipped when the head is itself on the base's first-parent
line, which no PR merge contains), its subject
`Merge pull request #N …` or ending `(#N)`; else (3) for a squash merge, the base's first-parent commit whose
subject begins `<slug>:` and ends `(#N)`. None: the review is left out, `excluded` names it with "no merged
PR on <base> contains head <sha>". All git calls are `spawnSync('git', [...])`, read-only.

**Tier** — we have no review tiers, so the tier is mapped from the size of the feature's TRD (OWNER-CALL):
the number of tasks `trd-parser.js` `parseTrd` reads from `docs/TRD/<slug>.md` at the base ref.

| TRD tasks | Tier | Reading |
|---|---|---|
| 1 to 3 | `low` | a light `/plan` TRD at its smallest |
| 4 to 9 | `medium` | a light or phased TRD of a contained change |
| 10 or more | `high` | a phased TRD (`/plan` medium or the full pipeline) |

The head is the pending row's sha (baseline) or `final.json` `headSha` (current). The slug is the records
ref's name (baseline) or the run id's prefix before `-<12 hex>-<seconds>` (current); when `docs/TRD/<slug>.md` is not at the base, the one TRD the PR's merge commit changed
(`git diff --name-only <merge>^1 <merge> -- docs/TRD/`) is used. No TRD, or more than one: left out,
`excluded` names it. The tier is resolved once per PR, from the first of its reviews whose TRD resolves,
and every row of that PR takes it, so no PR lands in two tiers (Sunstone refuses the whole document if
one does). If `computeWalltimeCohort` still refuses the document, the CLI prints `{"error": <reason>}`,
writes nothing and exits 1.

**Round**: a PR's rows ordered by their start (pending row `ts`; the trace's `review` span start); the first
is `first`, the rest `re-review` (each later review re-reads the PR's code after fixes were pushed).

**Origin**: `real` for every row built from our records. **Carry**: never written; we carry no verdicts
across heads, so `fiveX.claim` can never be `met` on our side (Sunstone's rule), and the readout says so.

### The committed baseline

`docs/guides/review-walltime-baseline-2026-12-03.json`: `review-cohort.js baseline --before
<this feature's start>` over this repository's records refs, after `git fetch origin
'refs/ensemble/records/*:refs/ensemble/records/*'`. Its `cohort.note` states the one difference from the
current side: a baseline wall time runs from the pending row to the result row, so it includes the main
session's few seconds before dispatch and after the result, which a current row (the agent's own span)
does not.

