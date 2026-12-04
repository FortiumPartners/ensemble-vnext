# TRD: fix-review-timing-live-followups

**Source PRD**: None — four defects found by the live review-timing check (owner's "Go", 2026-12-03, review item 2a2a7536)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A run with `ensemble.sunstoneMetrics: true` whose end-of-run `/code-review` agent carries no label (a headless run) still gets its review found, and `.ensemble/pr-review/run/<runId>/final.json` plus `.ensemble/state/toolchain/trace-<runId>.jsonl` are written; Sunstone's unchanged `pr-review-cli.js timing` (commit c9a147fe) reads them with exit 0 and figures that match the session's own record of the review agent. A labelled review is still found; a run with no `[review-pending]` row and no labelled agent writes nothing; no other agent is taken for the review | the reproduction below (ISSUE 1); owner, 2026-12-03 | yes |
| O2 | `final.json` `baseSha` is the full 40-hex commit the review range's base pointed to when the review was dispatched, also when the range base is a branch name (`main...HEAD`); `null` with its warning only when no such commit was recorded | the reproduction below (ISSUE 4); owner, 2026-12-03 | |
| O3 | The traceability report takes its test result from the runner the project declares (the `--suite-command` it is given, or the project's `package.json` test script), not always Jest: a `node --test` project whose suite passes reads `pass`; with no declared runner a row reads `not_run` and the report says why; the report says whether the result is the task's own test files or the whole declared suite. A Jest project's results are unchanged | the reproduction below (ISSUE 2); owner, 2026-12-03 | |
| O4 | The traceability chain and requirement status use one shared rule for which tasks test a requirement, so a test held in a separate dependent task that touches a test file is named as the requirement's test in both; every requirement that requirement status counts as tested has a test in the chain | the reproduction below (ISSUE 3); owner, 2026-12-03 | |

## Reproduction

_Line numbers cited in this section refer to the tree before this change, origin/main 784417a4._

### Steps

1. ISSUE 1 [read; reproduced by the owner's live check at origin/main 784417a4]: a headless `/implement-trd` with `ensemble.sunstoneMetrics: true` runs `Skill({ skill: "code-review", args: "high --fix {branch_base}...HEAD" })` (`packages/core/commands/implement-trd.md:1875`) and records `[review-pending] /code-review on <head>` in the feature's `discovered.jsonl` (`:1888`). After the run closes, `run-trace-writer.js` `writeRunRecords` calls `review-run-writer.js` `writeReviewRuns`.
2. ISSUE 4 [read]: same run; the range base `{branch_base}` is a branch name.
3. ISSUE 2 [read]: in a project whose `package.json` has `"test": "node --test test/"`, run `node .claude/lib/sunstone-reqs.js write --trd <trd> --run-tests --suite-result PASS --suite-command "npm test" --state-dir .trd-state/<feature>` (`implement-trd.md:2665`).
4. ISSUE 3 [read]: a TRD where FIX-001 builds the code (serves O1, O2) and FIX-002 depends on FIX-001, touches `test/text.test.js` and serves O3; both done.

### Actual

1. No `.ensemble/pr-review` folder. `codeReviews` (`review-run-writer.js:283-288`) keeps only an agent whose last ledger stop row has a label starting `/code-review`; the dispatch ledger (`packages/core/hooks/dispatch-ledger.js:104-108`) takes the label from the hook payload or the agent's `.meta.json` description, and in a headless run both are empty. `findReviews` returns 0 reviews; with the label added by hand to the one stop row it returns 1. Root cause [ran, by the owner's live check]: the writer's only identification of the review is a label Claude Code does not supply headless.
2. `baseSha` is `null` with the warning `baseSha is null: the label's base "main" is not a commit id`. Root cause [read]: `resolveBase` (`review-run-writer.js:228-247`) accepts only a 7-40 hex base, on purpose (a branch may have moved by write time), and the `[review-pending]` row records only the head, so the commit the base pointed to at review time is never recorded.
3. The report row reads `| O3 | PARTIAL | FIX-002 | FIX-002 | 1 | 0 | fail |` although `npm test` passes 14 of 14. Root cause [read]: `runJest` (`sunstone-reqs.js:407-417`) always runs `npx --no-install jest`; `--suite-command` reaches only the completion report (`runWrite`, `:788`).
4. Requirement status: 3 of 3 SATISFIED, each with test FIX-002. Traceability: O1 and O2 show Test `-`, Tests `not_run`, PARTIAL. Root cause [read]: two different rules — `requirementStatus` (`sunstone-reqs.js:330-357`, rule at `:344-354`, from PR #260) counts a dependent task touching a test file; `buildChain`'s `testByReq` (`:433-441`) counts only test tasks serving the requirement, `<id>-TEST` tasks and self-tested tasks.

### Expected

1. One review found; `final.json` and the review trace written, in headless and interactive runs.
2. `baseSha` is the 40-hex commit `main` pointed to when the review was dispatched.
3. The O3 row reads `pass` (VERIFIED once its implementing task is done); no Jest run in a `node --test` project.
4. `buildChain` names FIX-002 as the test of O1, O2 and O3; with issue 2 fixed, all three rows read VERIFIED.

## Decision

Built as one ordered change, in the owner's order: ISSUE 1, ISSUE 4, ISSUE 2, ISSUE 3 (FIX-001 to FIX-004, each depending on the one before).

- **ISSUE 1: the writer finds the review from the `[review-pending]` row, not only from a label.** `codeReviews` keeps today's labelled path unchanged. For each `[review-pending] /code-review` row inside the run window that no labelled review claimed, it takes **the first agent of the run's own session that started at or after that row** (before the next pending row, within 120 s of it, not already claimed) and accepts it **only if** it has a stop row and carries no label or a `/code-review` label; otherwise that row yields nothing. It never skips past the first agent to a later one, so a nested child of the review (which starts after it) and a later workflow agent (whose label can be missing when its `.meta.json` read fails) are never taken. No pending row means nothing is taken. `/implement-trd` §7.2 is changed to record the pending row in its own tool call, **before and never in the same message as** the `Skill` call, so the review agent starts after it. `shipRounds` also leaves out an agent claimed as a review by id, not only by label. Rejected: reading the label from the stream-json `task_started` record (not reachable from a hook or the writer); having `/implement-trd` record the review agent's id (the `Skill` call returns no agent id the command can rely on); matching on the forked agent's transcript content (what a forked `/code-review` transcript holds is unverified; recorded in Could Not Verify).
- **ISSUE 4: record the base when the review is dispatched.** The pending row's summary becomes `[review-pending] /code-review on <full head id> base <full id of the merge base of {branch_base} and HEAD>` (`git merge-base {branch_base} HEAD`, never `--short` and never the tip of `{branch_base}`: a three-dot review diffs from the merge base, and the tip can be a commit the review never started from — OWNER-CALL by Forge, 2026-12-04, after the end-of-run review found the tip recorded in this very run); when `{branch_base}` is unset (the `--shipping` path skips §1.3, which assigns it) or does not resolve, the row is written without ` base …`, never dropped. The summary carries the base because `discovered.record` keeps only known fields. `PENDING` gains an optional `base <40 hex>` group; the `on <40 hex>` prefix is unchanged, so `review-cohort.js`, `followup-rank.js` and the §7.2 pin still match. Order of resolution: the matched row's recorded base; else a label's hex base (today's rule); else `null` with a warning naming why. **No write-time resolution of a branch name:** the owner allowed it only when provably the same commit, and the candidate proof (branch tip equals the merge base with the head) is not proof — a fast-forward or reset after the review passes it with the wrong commit — and every new row carries the base anyway.
- **ISSUE 2: the result comes from the runner the project declares; the library still never runs a suite.** `runWrite` resolves the runner once from the `--suite-command` and the project's `package.json` `scripts.test` (npm's placeholder `no test specified` script counts as none), resolving `npm test`, `npm run <s>`, `yarn <s>` and `pnpm <s>` through `scripts`. **Jest** — either declared command invokes `jest` (this repository: `"test": "jest"`) — keeps today's `runJest` over the task's own runnable test files, unchanged. **Another declared runner** (the fixture's `node --test test/`): each row whose test task declares a test file takes the whole-suite result `/implement-trd` §9.0 already measured and passes as `--suite-result` (`PASS` → `pass`, `FAIL` → `fail`, `NONE` → `not_run`), so the two reports never disagree, nothing runs twice, and no shell string is built. **No declared runner:** `not_run`. The report gains one line under its header, written only when tests were asked for: `Tests run: <the task's own test files, with Jest | the whole declared suite, \`<command>\`, result <PASS|FAIL|NONE> | not run: <reason>>`. `buildChain` called with no `runner` keeps today's Jest behaviour, so existing library callers and tests are unchanged.
- **ISSUE 3: one function.** A new exported `testTasksFor(inputs, serves, req)` holds `requirementStatus`'s rule (a test task serving the requirement; else `<id>-TEST`; else a self-tested task; else each task that directly depends on the serving task and touches a test file), returning ids in TRD order. `requirementStatus` sorts its result as today; `buildChain` uses it for `testByReq`. The primary-test choice (`<impl>-TEST`, then the impl itself, then the first) is unchanged. Two side effects on the chain, accepted because one rule is the owner's call: an `<id>-TEST` task that exists but does not list the requirement in Serves now counts as its test (as requirement status already counts it), and when such a task exists the self-tested impl id is no longer also listed in `test_task_ids`.

size: 9 files touched (packages/core/lib/review-run-writer.js, packages/core/lib/review-run-writer.test.js, packages/core/commands/implement-trd.md, packages/core/commands/verify-command-surface.test.js, packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js, docs/TRD/review-runs-in-sunstone-form.md, plus the byte copies .claude/lib/review-run-writer.js, .claude/lib/sunstone-reqs.js and .claude/commands/implement-trd.md)

predecessor: requirement-status-counts-separate-test-tasks (#260, merged 2026-12-03) already provides the dependent-test rule and its tests in sunstone-reqs.test.js — reused as the single rule, not rebuilt. review-runs-in-sunstone-form (#258, merged 2026-12-03) provides review-run-writer.test.js's ledger and pending-row fixtures — reused for the new cases.

kind: defect for issues 1, 3 and 4; issue 2 also adds a small capability (a non-Jest result and the `Tests run:` line) — declared defect, noted.

the description asks for a live headless /plan + /implement-trd run in a fixture slot with Sunstone's pr-review-cli.js timing; kept - the owner marked it the acceptance for ISSUE 1, and only a live run shows what Claude Code writes headless.

## Non-Goals

- No change to the dispatch ledger hook or to how Claude Code labels agents.
- No change to ship-round reviews (`shipRounds`), to `buildReviewRun`'s output form, or to the Sunstone figures.
- No per-framework file targeting beyond Jest: a non-Jest runner runs the whole declared suite.
- Nothing is modified, pushed or opened on `Sunstone-Partners/ensemble`; it is read only from a clone with its remote removed.

## Verification Artifacts

None apply — the work is library code and command prose with no screens, data-rendering views, designed flows or design frames.

## Verification Environment

**Environment**: local (Jest over the libraries) and fixtures (a headless `claude --print` session in a scaffolded slot under `.trd-state/fix-review-timing-live-followups/evidence/live/work/slot-<n>`, with `ensemble.sunstoneMetrics: true`, a small `node --test` project, headless `/plan --implement` there; then Sunstone's unchanged `packages/development/bin/pr-review-cli.js timing` from a read-only clone of `Sunstone-Partners/ensemble` at c9a147fe with its remote removed, `git status` clean and the commit unchanged afterwards)
**Refresh**: fixtures: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`; local: none needed
**Cannot be checked there**: `claude --remote` sessions and failures that occur only on the GitHub Actions runner

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Where should the traceability report say which test run it did, given its form copies Sunstone's? | One `Tests run:` line under the header, only when tests were asked for; the table and summary keep Sunstone's form (OWNER-CALL by Forge) | |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | ISSUE 1: `review-run-writer.js` `codeReviews` also finds an unlabelled review agent from the `[review-pending]` row, per the Decision; `implement-trd.md` §7.2 records the pending row immediately before the `Skill` call; byte copies synced | O1 | None | New Jest cases in `review-run-writer.test.js`: (a) a ledger whose review agent's stop row has no label, beside a `[review-pending] /code-review on <sha>` row inside the run window, yields exactly one review from `findReviews` with that `headSha` and that agent (fails on the current code: 0); (b) the same with no pending row yields 0; (c) an unlabelled agent of another session, one started before the row, one started more than 120 s after it, and one labelled `task:FIX-001` are never taken; (d) two pending rows with two unlabelled agents give two reviews, each agent once; (e) a labelled review beside its pending row still gives one review, not two; `writeReviewRuns` on case (a) writes `final.json` and the trace. Every existing `review-run-writer.test.js` case passes; `.claude/lib/review-run-writer.js` and `.claude/commands/implement-trd.md` are byte-identical to `packages/core` |
| FIX-002 | ISSUE 4: the pending row records `base <full id of the merge base of {branch_base} and HEAD>`; `PENDING` reads it; base resolution order per the Decision (no write-time resolution of a branch-name label); `implement-trd.md` §7.2 and the `baseSha` row of `docs/TRD/review-runs-in-sunstone-form.md` updated; copies synced | O2 | FIX-001 | New Jest cases in a temp git repo: (a) a review whose pending row carries `base <40 hex>` and whose label's range base is `main` yields that 40-hex `baseSha` and no base warning (fails on the current code: null); (b) an unlabelled review with a base in its row yields it; (c) an old-form row (no base) with label `... main...HEAD` still yields `null` with the branch-name warning; (d) a cut label and no recorded base still give `null` and a warning. A `verify-command-surface.test.js` pin: §7.2 records the row in its own tool call before the `Skill` call, names `git merge-base {branch_base} HEAD` and says the row is written without the base when `{branch_base}` is unset; the existing §7.2 pin still passes; `review-cohort` tests still pass |
| FIX-003 | ISSUE 2: `sunstone-reqs.js` resolves the declared runner in `runWrite` and passes it with `--suite-result` to `buildChain` (`opts.runner`); Jest keeps `runJest`; another declared runner takes the suite result; none gives `not_run`; the report's `Tests run:` line; copy synced | O3 | FIX-002 | New Jest cases: (a) a unit fixture whose `package.json` test script is `node --test test/`, through the CLI `write --run-tests --suite-result PASS --suite-command "npm test"`, reports the test task's row as `pass` with no `npx jest` call, and the report contains `Tests run:` naming the whole declared suite (fails on the current code: `fail`); (b) the same with `--suite-result FAIL` reads `fail`, with `NONE` reads `not_run`; (c) no `--suite-command` and no test script gives `not_run` and a `Tests run: not run` line with the reason; (d) `--suite-command "npx jest"`, and `--suite-command "npm run smoke"` in a project whose `scripts.test` is `jest`, both run `npx --no-install jest` over the task's files, as today. Every existing `sunstone-reqs.test.js` case passes unchanged, including the capture comparison |
| FIX-004 | ISSUE 3: new exported `testTasksFor(inputs, serves, req)` holding the one rule; `requirementStatus` and `buildChain` both call it; copy synced | O4 | FIX-003 | New Jest cases on a fixture where FIX-001 serves O1 and O2 and FIX-002 depends on it, touches `test/text.test.js` and serves O3: `buildChain` names FIX-002 as `primary_test_task_id` for O1, O2 and O3 (fails on the current code: none for O1 and O2); for every requirement `requirementStatus` gives a non-empty `tests`, the chain row's `test_task_ids` is non-empty; with that fixture as a `node --test` project and both tasks done, the CLI `write --run-tests` report shows all three rows VERIFIED. Every existing `sunstone-reqs.test.js` case passes unchanged |
| AMEND-001 | [test-gap] No test runs Sunstone's timing reader (loadPinnedReviewTiming or review-timing.js) on final.json and the trace written for an unlabelled review found from its [review-pending] row; the live headless fixture run that is O1's acceptance has not been done — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/lib/review-run-writer.test.js: the '[review-pending] row' describe block (lines 512-580) checks only that the files exist; loadPinnedReviewTiming is used only at lines 221-227 and 368-379, on labelled fixtures; no .trd-state/fix-review-timing-live-followups/evidence/live directory) | amendment — no objective recorded | None | [test-gap] No test runs Sunstone's timing reader (loadPinnedReviewTiming or review-timing.js) on final.json and the trace written for an unlabelled review found from its [review-pending] row; the live headless fixture run that is O1's acceptance has not been done no longer holds |

## Task Grounding

_Line numbers cited in this section refer to the tree before this change, origin/main 784417a4._

### FIX-001
- **Touches:** `packages/core/lib/review-run-writer.js`, `packages/core/lib/review-run-writer.test.js`, `packages/core/commands/implement-trd.md`, `.claude/lib/review-run-writer.js`, `.claude/commands/implement-trd.md`
- **Reuse:** `pairAgents` (session filter, first start, last stop and its label), `readPendingRows`, `reviewAgent`, `strayStops`, the `win` window object, all in `review-run-writer.js` [read]; the test file's `row`, `pendingRow`, `writeLedger`, `writeDiscovered` and `runFor` helpers (`review-run-writer.test.js:62` onward) [read]
- **Replaces:** the label-only filter at `review-run-writer.js:287` becomes the labelled path plus the pending-row path; `shipRounds`'s label-only exclusion (`:368`) also excludes claimed review ids; the descriptor shape pushed per review is unchanged [read]
- **Follow:** the `## Decision` above; the file's failure posture (nothing exported throws); `packages/full/lib/review-run-writer.js` is a symlink to `packages/core/lib` and needs no edit [ran]; `.claude/` copies are byte copies of `packages/core` [ran: identical today]
- **Careful:** a workflow agent's label is read from `.meta.json` only at stop and can be missing (`packages/core/hooks/lib/dispatch-ledger.js:126-143`; real ledgers hold unlabelled workflow `code-reviewer` stop rows), so "no label" never by itself means "the review" — only "first agent after the row" does [read]. The `[review-pending]` §7.2 pin in `verify-command-surface.test.js:2425` must keep matching [read]

### FIX-002
- **Touches:** `packages/core/lib/review-run-writer.js`, `packages/core/lib/review-run-writer.test.js`, `packages/core/commands/implement-trd.md`, `packages/core/commands/verify-command-surface.test.js`, `docs/TRD/review-runs-in-sunstone-form.md`, `.claude/lib/review-run-writer.js`, `.claude/commands/implement-trd.md`
- **Reuse:** `resolveBase` (`review-run-writer.js:228-247`) unchanged for a label's hex base [read]; the existing hex-base test at `review-run-writer.test.js:181` and its temp git repo [read]
- **Replaces:** `PENDING` at `review-run-writer.js:55` (gains the optional base group); `readPendingRows` returns `{ms, head, base}` [read]
- **Follow:** the `## Decision` above; `packages/core/scripts/review-cohort.js:27` keeps its own `PENDING` and must still match the longer summary [read]; under `--shipping` `{branch_base}` is unset (`implement-trd.md:1207-1208`) and §7.2 still runs (`:1216-1218`) [read]
- **Careful:** `discovered.record` caps `summary` at 400 characters and keeps only known fields, which is why the base rides in the summary [read: `discovered.js:503`]

### FIX-003
- **Touches:** `packages/core/lib/sunstone-reqs.js`, `packages/core/lib/sunstone-reqs.test.js`, `.claude/lib/sunstone-reqs.js`
- **Reuse:** `runJest` and the `exec` seam (`sunstone-reqs.js:407-417`), `TEST_FILE_RE` (`:49`) for "declares a test file", the `--suite-result` value `runWrite` already validates, `selfTestedRoot()` and `cli()` in the test file [read]
- **Replaces:** the hard-wired `runJest` call in `buildChain` (`:479-485`) becomes a call through the resolved runner; `renderVerifyReport` gains the `Tests run:` line only when the result carries one [read]
- **Follow:** the `## Decision` above; the module's own rule "this module never runs the suite" (`sunstone-reqs.js:582-583`) holds; `buildChain` with no `opts.runner` behaves exactly as today [read]
- **Careful:** the capture test (`sunstone-reqs.test.js` "renderVerifyReport equals the capture") calls `buildChain` without tests, so no new line may appear there [read]

### FIX-004
- **Touches:** `packages/core/lib/sunstone-reqs.js`, `packages/core/lib/sunstone-reqs.test.js`, `.claude/lib/sunstone-reqs.js`
- **Reuse:** the loop body at `sunstone-reqs.js:344-354` (the rule as PR #260 wrote it), `isTestTask`, `isSelfTested`, `touchesOf`, `servingMap` [read]
- **Replaces:** the inline rule in `requirementStatus` and the `testByReq` build in `buildChain` (`:437-442`); `implByReq` is unchanged; see the Decision for the two accepted side effects on `test_task_ids` [read]
- **Follow:** the `## Decision` above; export `testTasksFor` beside `isSelfTested` [read]
- **Careful:** the test "a self-tested impl is its own primary test, ahead of another test task" pins `test_task_ids: ['T-1']` and must still pass [read]

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

State after the delivered-code audit of 2026-12-03 (five of five verifiers reported; Jest suites for the touched libraries pass).

- **No PRD was supplied**, so the delivered code was checked only against this TRD (traceability and task verification), never against product requirements: whether the four objectives say what the owner asked for, and whether anything was omitted, is unchecked. The TRD's source is the owner's live-check report (review item 2a2a7536), not a document this audit could read.
- **O1's live acceptance has not run.** No headless fixture run exists for this feature (no `.trd-state/fix-review-timing-live-followups/evidence/live/`), so three things stay unproven: that Claude Code starts the forked review agent after the pending row once §7.2 records the row first, in its own tool call (an instruction the model follows; if it is ignored the result is the old safe failure, no review found, not a wrong match); that Sunstone's unchanged `pr-review-cli.js timing` exits 0 on a headless run's output; and that its figures match the session's own record. Out of this audit's scope: it reads code and tests and runs no live session.
- **Sunstone's `packages/development/bin/pr-review-cli.js` and commit c9a147fe** live in the read-only `Sunstone-Partners/ensemble`, which this audit did not clone; only the vendored, hash-pinned reader in `test/helpers/sunstone-review-timing-reference.js` was available here.
- Whether a forked `/code-review` agent's transcript names the skill and its range, which would identify the review exactly: not checked (no live transcript to read).
- The live check's agent type and timing for the headless review agent were taken from the owner's report, not re-run here.
