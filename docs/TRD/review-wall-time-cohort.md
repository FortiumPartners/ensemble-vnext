# TRD: review-wall-time-cohort

**Source PRD**: None — small change decided in session (workplan sunstone-metrics, feature F-10,
roadmap item 10 in `docs/plans/sunstone-metrics/roadmap.md`; owner rulings of 2026-12-02)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | `packages/core/scripts/review-walltime.js`, a port of Sunstone's `pr-review-walltime.js` (Apache-2.0, attributed) with the `walltime` subcommand of `pr-review-cli.js`, gives for the same input the same answer as Sunstone's own module: `summarize` (`computeWalltimeCohort`), `row` (`rowFromTiming`) and `compare` (`compareWalltime`, with the CLI's trace checks), in the same key order, compact JSON with one trailing newline on the CLI | your instruction, 2026-12-03 (roadmap item 10 brief) | yes |
| O2 | Our port's `summarize` over Sunstone's committed fixture cohort (`review-walltime-baseline-2026-11-07.json`) equals the captured `walltime-summarize-baseline.json`, and its `compare` against Sunstone's `cohort-new-chosen.json` equals the captured `walltime-compare-v26-no-tracechecks.json` | your instruction, 2026-12-03 (acceptance) | yes |
| O3 | Grading is Sunstone's: a stratum (tier and round) is graded only with at least 3 distinct PRs with a wall time on each side, else `unknown`; `met` only when both the current median and p75 are at or below the baseline's divided by 5; `fiveX.claim` by Sunstone's rules | your instruction, 2026-12-03 (acceptance) | yes |
| O4 | `review-cohort.js` builds `review-walltime-cohort/1` documents from our own records: a **current** cohort from the review runs the review-runs feature writes (`.ensemble/pr-review/run/<runId>/final.json` and its trace), and a **baseline** cohort from our past end-of-run reviews (the records refs). Each row is `{id, pr, tier, round, origin, wall_min, chains, gate_runs, source}` plus Sunstone's optional keys, by the mapping in Intended Change. Sunstone's own `validateCohort` accepts each document, and Sunstone's own `computeWalltimeCohort` over it equals our port's output and the document's `metrics` block | your instruction, 2026-12-03 | yes |
| O5 | Nothing is invented: a review whose PR, TRD or wall time cannot be found from a record is left out of `runs` and listed with its reason (or kept with `wall_min: null` and `wall_min_reason`), never guessed; the baseline holds only our own runs, never Sunstone's numbers | your instruction, 2026-12-03; owner rulings 2026-12-02 | yes |
| O6 | A baseline of our own past runs is committed at Sunstone's path form, `docs/guides/review-walltime-baseline-<date>.json` | your instruction, 2026-12-03 ("the baseline is a cohort of our own past runs") | |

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

## Decision

Port the module line for line and reuse the predecessors' already-identical pieces (`median`,
`percentile`, `redact` from `pr-metrics.js`; `STAGES`, `loadReviewTiming` from `review-timing.js`), so the
output is identical for any input, and keep everything specific to us (where a row's PR, tier and round come
from) in a separate builder, so the port carries no change of ours. Rows of the current cohort are made by
the port's own `rowFromTiming`, exactly as Sunstone's `walltime row` makes them, so `compare`'s trace
re-derivation passes for them. Rejected: a per-run `pr`/`tier` input file (a person would type figures a
record already holds); reading `/plan`'s weight for the tier (no TRD records it in a parsable line); live
`gh` calls for the PR (git already holds the merge commit, and a builder that needs the network cannot run
in CI).

The two scripts print on demand and are not gated on `ensemble.sunstoneMetrics`, like `review-timing.js`
and `pr-metrics.js`: they write a file only when `--out` names one.

OWNER-CALLs taken by the planner, for the owner to review:
- The tier mapping is defined here from our own sizing (TRD task count: 1–3 low, 4–9 medium, 10+ high),
  since we have no review tiers. Sunstone's tier measures risk, ours size; the strata compare like with
  like only within our own cohorts.
- The 5x target is kept exactly as Sunstone grades it, without adopting it as a goal of ours.
- A PR's first review is `first`, every later one `re-review`.
- `/ship-build` findings rounds are left out of the current cohort, since they include fix work the
  baseline does not (as Sunstone's baseline leaves fix rounds out).
- The baseline is built from the `discovered.jsonl` pending and result rows of our past end-of-run
  reviews, the only measured review window those runs left.

## Non-Goals

- No change to `review-run-writer.js`, `review-timing.js`, `pr-metrics.js` or any command's prose.
- No carry evidence, no re-based target factors of our own, no gate-run counting.
- Not the conformance run of roadmap item 15, which runs Sunstone's consumers over everything at the end.
- No new setting.

## Verification Artifacts

None apply — the work is two Node scripts and a JSON file, checked by Jest differential tests against
Sunstone's own vendored module; no screen, flow or data store is involved.

## Verification Environment

**Environment**: local
**Refresh**: none declared (tests read the working tree)
**Cannot be checked there**: nothing known

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Is TRD task count the right stand-in for Sunstone's tier? | Yes, with the cut-offs above (recorded as an OWNER-CALL) | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| TRD-001 | Vendor, byte for byte from Sunstone-Partners/ensemble at c9a147fe: `packages/development/lib/pr-review-walltime.js` and `pr-review-metrics.js` into `test/fixtures/sunstone/reference/development/` (beside the vendored `pr-review-scope.js` and `pr-review-timing.js` they require), and `docs/guides/review-walltime-baseline-2026-11-07.json` and `docs/guides/review-speedup-v26-2026-11-11/cohort-new-chosen.json` into `test/fixtures/sunstone/capture/inputs/`. New `test/helpers/sunstone-walltime-reference.js` pins the two modules by SHA-256 and reuses the pins of `sunstone-review-timing-reference.js` and, for `pr-review-scope.js`, `sunstone-agent-stats-reference.js`, and loads `pr-review-walltime.js` only when all match. List the four files in the fixtures README | O1, O2 | None | Jest asserts the pins (`pr-review-walltime.js` `28d55a4994a93da6e6ebc86160e432dd6d173f565dfba1898a4316ba08e5b100`, `pr-review-metrics.js` `ca70cfef2e3847131b7b19398b3609445a578e931195636370639b56293771ac`, `review-walltime-baseline-2026-11-07.json` `a509223d0a68054b594078851f99693d691b1eac7b10a33bbacde789fc03be80`, `cohort-new-chosen.json` `93e8b55356a9c9f0dc38175757f6036e67e9358b089b71b714597315b1892e1b`) and that the loader throws naming the file when a temp copy is altered by one byte; the pinned module's `computeWalltimeCohort` over the vendored baseline input equals the captured `walltime-summarize-baseline.json` (so the vendored copy is the one that made the capture) |
| TRD-002 | Port into `packages/core/scripts/review-walltime.js` (Apache-2.0 header naming `pr-review-walltime.js`, `pr-review-cli.js` lines 378-419, 1040-1131 and 1172-1219, and `pr-review-scope.js:18`, the commit, and what was modified) the module and the CLI as Intended Change describes; root `NOTICE` lists the file | O1, O2, O3 | TRD-001 | Jest, `review-walltime.test.js`: (a) `JSON.stringify(computeWalltimeCohort(vendored baseline input))` equals the captured `walltime-summarize-baseline.json` re-serialised compact, byte for byte, and `compareWalltime({baseline, current: cohort-new-chosen})` equals `walltime-compare-v26-no-tracechecks.json` the same way; (b) differential against the pinned module over synthetic cohorts, each output `JSON.stringify`-equal: a stratum with 2 PRs on the baseline side and 5 on the current (`unknown`, reason `baseline-too-few-prs: 2 of the 3 needed`), the same with the sides swapped (`current-too-few-prs`), 3 runs from only 2 PRs (`unknown`), and 3 PRs of which one has only a row with `wall_min: null` (`unknown`); 3 PRs each side with current median and p75 at exactly baseline/5 (`met`), with the median 0.001 above (`not-met`, `median-above-target`), with only the p75 above (`p75-above-target`); `fiveX` `met` with a real carried high re-review, `unknown` without, `not-met` with one required stratum not met, `not-met` under a `targetFactors` re-base; refusals (wrong schema, unknown row key, a PR in two tiers, a duplicate `run_id`); excluded rows (`stand-in`, `wall_min` 0.5); `rowFromTiming` over the timing of a review trace written by `review-run-writer.js`; (c) the CLI `walltime` over the same payloads prints exactly `JSON.stringify(redact(<pinned module's answer>)) + '\n'` with exit 0, `compare` with traces in a temp `cwd` (one row matching its trace, one not) equal to the pinned module's answer given trace checks built with the pinned `loadReviewTiming` and `rowFromTiming`; an unknown action, an extra payload key and invalid JSON print the `{error}` texts with exit 1. The test fails if any key is renamed, reordered or added |
| TRD-003 | New `packages/core/scripts/review-cohort.js`: `currentCohort(root, opts)`, `baselineCohort(root, opts)`, the PR, TRD, tier and round resolution, the document assembly and the CLI, as Intended Change describes. Read-only: git through `spawnSync` with array arguments, files only read, a file written only at `--out` | O4, O5 | TRD-002 | Jest, `review-cohort.test.js`, in temp git repositories built by the test: a base with merge commits `Merge pull request #11 …` / `#12` / `#13` and one squash commit `<slug>: … (#14)`, TRDs of 2, 5 and 12 tasks, records refs whose `discovered.jsonl` hold pending and result rows, including the real two-review pattern (review 2's result row resolves review 1's pending row; a later "handled" row resolves review 1 again), one review with no result row, and one whose head is on no merged PR. Baseline: rows equal, key for key, the expected rows written out in the test (review 1 and review 2 of the two-review feature each measured to its own result row; tier `low`/`medium`/`high` by task count, `first` then `re-review` per PR, `wall_min` from the two `ts` values, `null` with its reason where no result row); the unmapped review is in `excluded` with "no merged PR on …"; the squash PR resolves to 14. Current: a ship round and a run with `headSha: null` are in `excluded` with their reasons; `/code-review` runs written by `review-run-writer.js` `buildReviewRun` into the temp project give rows equal to the pinned Sunstone `rowFromTiming` over the pinned `loadReviewTiming` with the same pr, tier and round. For both documents: the pinned `validateCohort` returns `ok: true`, the pinned `computeWalltimeCohort` equals our port's and the document's `metrics` (with `ok` added); our port's `compare` of the two grades a stratum with fewer than 3 PRs a side `unknown`; a document Sunstone would refuse (forced by an injected tier) makes the CLI exit 1 with `{error}` and write nothing. `--out` writes the printed bytes; no other file in the temp project changes |
| TRD-004 | Build and commit `docs/guides/review-walltime-baseline-2026-12-03.json` from this repository's records refs (fetched first) with `review-cohort.js baseline --before <this feature's start>`; add a "Review wall-time cohort" paragraph to `docs/reference/hooks.md` beside "Review runs" (the two commands, the tier table, the round rule, what is left out and why, that our side can never claim the 5x because we carry no verdicts) | O5, O6 | TRD-003 | Jest (offline, reads only the committed file): the pinned `validateCohort` accepts it; its `metrics` equals the pinned `computeWalltimeCohort` without `ok`; `repository` is `FortiumPartners/ensemble-vnext`; every row has `origin: "real"` and a `source` naming a `refs/ensemble/records/` ref; no row's `id` or `source` equals one of the vendored Sunstone baseline's rows. A second test feeds `baselineCohort` the real two-review rows of `deterministic-rebase-engine` and `optional-beads-tracking` (copied into a temp ref) and asserts 11.190 and 3.489, 8.813 and 1.800 minutes. The build command and its row and exclusion counts are recorded in the TRD's Could Not Verify, since CI has no records refs to rebuild it from |
| AMEND-001 | [test-gap] A review whose TRD cannot be found (no TRD, more than one, unreadable, or no tasks) is built to go to excluded with its reason, but no test exercises any of these branches — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/review-cohort.js:81-96, 136-141; packages/core/scripts/review-cohort.test.js gives every fixture feature a TRD and has no case for a missing, ambiguous or empty TRD) | amendment — no objective recorded | None | [test-gap] A review whose TRD cannot be found (no TRD, more than one, unreadable, or no tasks) is built to go to excluded with its reason, but no test exercises any of these branches no longer holds |

## Task Grounding

### TRD-001
- **Touches:** `test/fixtures/sunstone/reference/development/pr-review-walltime.js`, `test/fixtures/sunstone/reference/development/pr-review-metrics.js`, `test/fixtures/sunstone/capture/inputs/review-walltime-baseline-2026-11-07.json`, `test/fixtures/sunstone/capture/inputs/cohort-new-chosen.json`, `test/helpers/sunstone-walltime-reference.js`, `test/helpers/sunstone-walltime-reference.test.js`, `test/fixtures/sunstone/README.md`
- **Reuse:** `test/helpers/sunstone-review-timing-reference.js` (`REF`, `PINNED`, `pinMismatches` pattern, `loadPinnedReviewTiming`) and its test's alter-one-byte case [read]. `pr-review-walltime.js` requires `./pr-review-metrics`, `./pr-review-scope` and `./pr-review-timing`; `pr-review-metrics.js` and `pr-review-scope.js` require nothing [ran: grep]. The vendored `pr-review-scope.js` already matches Sunstone's (`4d61a6c9…3edf`) [ran]
- **Follow:** copy from a fresh shallow clone at the pinned commit outside this checkout (`git fetch --depth 1 origin c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`), never modified; the README's "Vendored references" list and capture recipes (`capture/cohort-capture.js` already names both inputs)
- **Careful:** the vendored `pr-review-scope.js` is already pinned in `test/helpers/sunstone-agent-stats-reference.js:22`; reuse that pin, do not re-copy or re-pin it

### TRD-002
- **Touches:** `packages/core/scripts/review-walltime.js`, `packages/core/scripts/review-walltime.test.js`, `NOTICE`
- **Reuse:** `packages/core/scripts/pr-metrics.js` exports `median`, `percentile`, `redact` [read]; `packages/core/scripts/review-timing.js` exports `STAGES`, `loadReviewTiming({runId, projectRoot})` [read]; `pr-metrics.js`'s `readStdinJson`, `main` and `process.exitCode` shape for the CLI [read]; `review-run-writer.js` `buildReviewRun` to make a review trace in a test [read]
- **Follow:** `pr-metrics.js`'s header form (Apache-2.0, "reproduces behaviour of these Sunstone files at commit c9a147fe, and they were modified here (...)", file and line list); the port is line for line, nothing tidied
- **Careful:** `summarize`'s `raw` property is non-enumerable and must stay so (grading reads it, output must not show it); `compare` reads `input.traceChecks[run.id]` only when `traceChecks` is given — keep Sunstone's exact branches

### TRD-003
- **Touches:** `packages/core/scripts/review-cohort.js`, `packages/core/scripts/review-cohort.test.js`
- **Reuse:** `review-walltime.js` (TRD-002) `rowFromTiming`, `computeWalltimeCohort`, `SCHEMA`; `review-timing.js` `loadReviewTiming`; `packages/core/lib/trd-parser.js` `parseTrd(md).tasks` [ran: 5 tasks for the review-runs TRD]; `review-run-writer.js` `RUN_DIR` layout `.ensemble/pr-review/run/<runId>/final.json` and the `review` span's `pr` start attribute [read]; the `PENDING` pattern `^\[review-pending\] \/code-review on ([0-9a-f]{40})\b` and the `resolves` link of `discovered.jsonl` rows [read]
- **Follow:** `spawnSync('git', [...], {encoding:'utf8'})` with array arguments (CLAUDE.md, Security); read a ref's file with `git show <ref>:<path>`; list refs with `git for-each-ref --format=%(refname) refs/ensemble/records/`
- **Careful:** `--first-parent` combined with `--ancestry-path` returns nothing for a merged feature head (the first-parent walk never passes through it) [ran]; intersect the two lists instead. A run id's slug may be cut to fit 128 characters; fall back to the PR's TRD

### TRD-004
- **Touches:** `docs/guides/review-walltime-baseline-2026-12-03.json`, `docs/reference/hooks.md`, `packages/core/scripts/review-cohort.test.js`
- **Reuse:** the "Review runs" paragraph of `docs/reference/hooks.md` §10a for placement and tone [read]
- **Follow:** Sunstone's committed baseline layout (2-space indent, trailing newline, `metrics` block last)
- **Careful:** fetching records refs into the local `refs/ensemble/records/*` writes refs only, never a branch; the build reads them read-only

### AMEND-001

- **Touches:** packages/core/scripts/review-cohort.test.js, packages/core/scripts/review-cohort.js
- **Reuse:** the temp-repository helpers at the top of `review-cohort.test.js` (`git`, `commit`, `write`, the records-ref writer) [read]
- **Follow:** the existing `baselineCohort` tests: build a temp repo, assert the `excluded` entry's exact `reason` text [read]
- **Careful:** `trdTaskCount` (`review-cohort.js:81-96`) has five exits — no slug and no merge, no TRD changed by the merge, more than one, the file unreadable at the base, a TRD with no tasks; `assemble` (`:136-141`) excludes every review of the PR with the first reason. Change `review-cohort.js` only if a test shows a branch is wrong [read]

## Could Not Verify

State after `/audit-build` on 2026-12-03.

- **No PRD exists for this work**, so the build was never checked against product requirements. The
  objectives come from owner instructions given in session (roadmap item 10, rulings of 2026-12-02); the
  audit checked only that the delivered code matches this TRD.
- **The committed baseline's build** (TRD-004): `node packages/core/scripts/review-cohort.js baseline
  --before 2026-12-03T16:00:00Z --out docs/guides/review-walltime-baseline-2026-12-03.json`, after `git
  fetch origin 'refs/ensemble/records/*:refs/ensemble/records/*'`. Result: 71 rows on 38 PRs (3 kept with
  `wall_min: null` because no result row exists), 0 excluded, built from 60 records refs. The audit re-ran
  the same command on 2026-12-03 against 61 local refs and got identical `runs` and `metrics`. CI holds no
  records refs, so CI checks the committed file only offline, against the pinned Sunstone validator, and
  never rebuilds it.
- **Whether Sunstone's tiers and ours mean the same thing** (not checked: an owner call, not a code
  question). They do not: Sunstone's tier measures risk, ours measures size. No record of ours can say what
  Sunstone's tier classifier would have assigned. Stated as an OWNER-CALL.
- **The two sides are measured over slightly different windows** (not checked: a stated limit of the
  method). A baseline row runs from the pending row to the result row; a current row is the agent's own
  span. The difference is the main session's time around the dispatch, seconds rather than minutes in the
  reviews read, and it is not corrected for.
- **No real current review runs exist yet.** `ensemble.sunstoneMetrics` is not on in this repository and
  there is no `.ensemble/pr-review/run/`, so `review-cohort.js current` gives an empty document here today.
  Every proof of the current side is synthetic (review runs written by the review-runs writer into temp
  projects).
- **The vendored Sunstone inputs were not re-compared against a fresh clone** of Sunstone-Partners/ensemble
  at c9a147fe. Their SHA-256 hashes match the pins in TRD-001, and the pinned module reproduces the
  captured output.
