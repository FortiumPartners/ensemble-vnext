# Brief: four follow-ups from the live review-timing check (review run never found; traceability report disagrees with the build)

The owner's list, verbatim (flag tokens rewritten, as a brief must carry none):

> Four follow-ups from the live review-timing check (task report: .trd-state/task-review-run-timing-live-build/report.md on the records ref refs/ensemble/records/task-review-run-timing-live-build; https://claude.ai/artifact/BmkyQjfU5DzFXYd8cSsn1u). Order: (1) first. (1) A headless /implement-trd writes no review final.json or review trace: the end-of-run review agent's dispatch-ledger row carries no /code-review label (evidence/live/review-agent.meta.json has no description; stop row of agent a3827418ab6f5e5c1 in evidence/live/truncate-text-state/dispatch.jsonl has no label), and review-run-writer.js finds reviews only by that label. Adding the label in a scratch copy made the writer write final.json and Sunstone's pr-review-timing.js exit 0. Fix so the end-of-run review is found, then repeat the live check of Sunstone format #3 (review run final.json read by pr-review-cli.js timing, Sunstone commit c9a147fe). (2) The traceability report always runs tests with Jest (packages/core/lib/sunstone-reqs.js:407), so in a project using another test runner it reports a false failure (evidence/live/req-traceability shows O3 fail while 14 of 14 tests pass). Use the project's own test runner. (3) The traceability report does not count tests held in a separate task, although requirement status (req-status) now does (PR #260): O1 and O2 PARTIAL vs req-status 3 of 3 SATISFIED. Make them agree. (4) final.json baseSha is null when the review range is main...HEAD, because the writer accepts only a commit id; resolve the range's base to a commit. Sunstone-Partners/ensemble is read-only: never modify, push to or open anything on it.

**Shape: one ordered change, not a list.** The owner fixed the order ("(1) first") and issue 1 ends with a live re-check that issue 4 also shows up in (the same `final.json`), so the four land as one change, built in the order 1, 4, 2, 3, through `/plan` at bug-fix rigor. Issues 1 and 4 share one file (`packages/core/lib/review-run-writer.js`); issues 2 and 3 share another (`packages/core/lib/sunstone-reqs.js`).

**Background.** With `ensemble.sunstoneMetrics: true`, our framework writes records in the formats of Sunstone-Partners/ensemble (a read-only reference repository) so Sunstone's own tools can read them. Format 3 is a review run: `.ensemble/pr-review/run/<runId>/final.json` plus a trace `.ensemble/state/toolchain/trace-<runId>.jsonl`, read by Sunstone's `pr-review-cli.js timing` (in `packages/development/lib/`). The task `task-review-run-timing-live-build` ran a full headless `/plan` then `/implement-trd` in a fixture project ("textkit", a small Node project whose tests run with `node with its test flag`), at our commit c1862ee1, against Sunstone at c9a147fedb5b1ec25a51e6e3b29930bc99f701ac. Its report, on the records ref named above, is the source for everything here.

**The live evidence lives in a temporary folder** that will not survive a reboot: `/private/tmp/ensemble-vnext-feature-16-fix-sunstone-conformance-followups-2/.trd-state/task-review-run-timing-live-build/evidence/live/` (the fixture project is `work/slot-1/`). Every fact a fix needs from it is quoted below, so a session can work without it; where it still exists, a scratch copy of `work/slot-1` is the quickest reproduction (copy it, never edit it in place).

* * *

## 1. The end-of-run review is never found, so no review run is written

### Steps
1. In a project with `ensemble.sunstoneMetrics: true`, run a headless `/implement-trd` to completion. Its end-of-run review is `Skill({ skill: "code-review", args: "high <double-dash>fix {branch_base}...HEAD" })` (`packages/core/commands/implement-trd.md:1875`), which Claude Code runs as one `general-purpose` agent.
2. After the run closes, `packages/core/lib/run-trace-writer.js` `writeRunRecords` hands the run to `packages/core/lib/review-run-writer.js` `writeReviewRuns`.
3. Look for `.ensemble/pr-review/run/`.

The live run's records for the review agent, quoted (session `d82b6dac-8ba3-4c67-abee-9a53fe7d767d`):

- ledger start row: `{"ts":"2026-12-03T21:43:05.159Z","event":"start","agent_id":"a3827418ab6f5e5c1","agent_type":"general-purpose","session_id":"d82b6dac-…","prompt_id":"b6706b60-eb92-4920-8f18-602e7c28f3d4"}`
- ledger stop row: the same fields at `21:43:31.841Z` plus `agent_transcript_path`, and **no `label`**.
- the agent's `.meta.json`: `{"agentType":"general-purpose","isBuiltIn":true,"spawnDepth":1,"requestShape":"foreground","requestNonInteractive":true,"model":"claude-opus-5-5",…}`, **no `description`**.
- the session's stream-json log: the `task_started` record for this agent carries `"description":"/code-review"`, so Claude Code knew it; it did not reach the hook payload or the meta file.
- `discovered.jsonl` of the feature holds the `[review-pending] /code-review on e27d28ff43ddab86e5508eb720e3277d461a60c7` row that `/implement-trd` writes at dispatch (`implement-trd.md:1888`).
- The same session's other direct agent ("Derive success definition") does have a label. The four headless runs kept by the earlier pipeline fix each show one unlabelled `general-purpose` stop row too (not checked to be their review agents).

### Expected
The end-of-run review is found, and `final.json` plus the review trace are written for it, in headless runs as well as interactive ones.

### Actual
No `.ensemble/pr-review` folder. `codeReviews` (`review-run-writer.js:283-288`) keeps only an agent whose last stop row has a `label` starting `/code-review`; the dispatch ledger (`packages/core/hooks/dispatch-ledger.js:104-108`) takes the label from the hook payload's `label`/`agent_name`/`name`/`description`, else from the `description` in the agent's `.meta.json`, and here both are empty. Reproduced at `origin/main` 784417a4 on a scratch copy of the slot: `findReviews` returns **0** reviews; with the label `/code-review high <double-dash>fix main...HEAD` added by hand to that one stop row it returns **1** (headSha `e27d28ff…`). In the task's diagnostic, the hand-labelled copy then produced a `final.json` that Sunstone's unchanged `pr-review-cli.js timing` read with exit 0 (review wall time 26.682 s against 26.801 s in the agent's own transcript; 5 tool calls, 4 turns, matching).

### Where
- `packages/core/lib/review-run-writer.js:283` (`codeReviews`, the label-only match at :287)
- `packages/core/hooks/dispatch-ledger.js:104` (where a stop row's label comes from)
- `packages/core/commands/implement-trd.md:1875` and `:1888` (the review call and its `[review-pending]` row)

### How to check
- Unit: a ledger whose review agent's stop row has no label, beside a `[review-pending] /code-review on <sha>` row inside the run window, yields one review from `findReviews` (fails today: 0).
- Live (the owner's acceptance for this item): repeat the check of Sunstone format 3. In a fixture slot (`verification.md` §1, "fixtures"), run headless `/plan` then `/implement-trd` on a small project with `ensemble.sunstoneMetrics: true`; confirm `.ensemble/pr-review/run/<runId>/final.json` and the review trace exist with no hand edit; then run Sunstone's unchanged `pr-review-cli.js timing` on that output from a read-only clone of Sunstone-Partners/ensemble at c9a147fe (remote removed; `git status` clean and the commit unchanged afterwards) and confirm exit 0 and figures that match the session's own record of the review agent.

### Open questions
- How the review is found is a design choice for `/plan`. **Owner's call, default taken:** find it without depending on Claude Code supplying a label. Either the ledger gets the label from another place Claude Code does write it, or the writer also accepts the one agent whose span holds the review (for example the agent started after, and nearest to, the `[review-pending]` row of that run, in the run's own session), or `/implement-trd` records the review agent so the writer can match it. Whatever is chosen must not mistake another agent for the review; a run with no `[review-pending]` row and no labelled agent still writes nothing.
- Whether interactive sessions have the same gap is not known (no labelled `/code-review` ledger row exists on this machine to compare). The fix must work whether or not the label is present.

* * *

## 4. `baseSha` is null when the review range is `main...HEAD`

### Steps
1. With issue 1 fixed (or the label added by hand as above), let the writer build the review run for the live build, whose review range is `main...HEAD`.
2. Read `baseSha` in `final.json`.

### Expected
`baseSha` is the full 40-character commit the range's base pointed to when the review ran.

### Actual
`baseSha: null`, with the warning `baseSha is null: the label's base "main" is not a commit id (a branch name may have moved since the review)`. `resolveBase` (`review-run-writer.js:228-247`) accepts only a 7-40 hex id and refuses a branch name on purpose, because by the time the writer runs the branch may have moved. Reproduced on the scratch copy (the same `findReviews` result shows `baseSha: null` and that warning).

### Where
- `packages/core/lib/review-run-writer.js:236` (the hex-only test in `resolveBase`)
- `packages/core/commands/implement-trd.md:1875` (`{branch_base}` is a branch name) and `:1888` (the `[review-pending]` row records only the head)

### How to check
Unit: a review whose range base is a branch name yields the commit that branch pointed to at review time, not null (fails today). On the live re-check of item 1, `final.json` `baseSha` is a 40-hex id equal to the base branch's commit when the review ran.

### Open questions
- **Owner's call, default taken:** resolve the base when the review is dispatched, not when the writer runs, so a branch that moves later cannot change the answer: `/implement-trd` records the base commit beside the head (in the `[review-pending]` row, or by passing a commit id as the range base). Resolving a branch name at write time is the fallback only when it is still provably the same commit (for example the merge base of the branch and the recorded head); otherwise `baseSha` stays null with its warning.

* * *

## 2. The traceability report always runs tests with Jest

### Steps
1. In a project whose tests do not run with Jest (the fixture uses `"test": "node with its test flag test/"`), close a feature with `ensemble.sunstoneMetrics: true`. `/implement-trd` runs `node .claude/lib/sunstone-reqs.js write <double-dash>trd <trd> <double-dash>run-tests <double-dash>suite-result <PASS|FAIL|NONE> <double-dash>suite-command "<battery command>" <double-dash>state-dir .trd-state/<feature>` (`implement-trd.md:2665`).
2. Read `docs/req-traceability/<slug>-<date>.md`.

### Expected
The report runs the primary test task's tests with the project's own test runner, so a requirement whose tests pass shows them passing.

### Actual
`runJest` (`packages/core/lib/sunstone-reqs.js:407-417`) runs `npx <double-dash>no-install jest` over the test files, whatever the project uses, so it fails here and the row reads `fail`. Reproduced at 784417a4 on the scratch copy: `npm test` gives 14 of 14 passing, while the report shows `| O3 | PARTIAL | FIX-002 | FIX-002 | 1 | 0 | fail |` and overall `PARTIAL`. The command already receives the battery command as `suite-command` (used today only by the completion report), and `RUNNABLE_TEST_RE` (`sunstone-reqs.js:51`) also limits runnable files to `.test/.spec .js/.ts` and `__tests__/`.

### Where
- `packages/core/lib/sunstone-reqs.js:407` (`runJest`) and `:479-485` (its one caller in `buildChain`)
- `packages/core/lib/sunstone-reqs.js:788` (`runWrite`, which holds `suite-command`)

### How to check
On a copy of the fixture project (or a unit fixture with a `node with its test flag` suite), `sunstone-reqs.js write` with test running on reports the test task's tests as `pass` (fails today: `fail`). A Jest project is unchanged (the existing `sunstone-reqs.test.js` cases still pass).

### Open questions
- **Owner's call, default taken:** take the runner from what the project already declares (the battery or suite command the command is given, or the project's test script) rather than guessing per framework; when no runner can be determined, report `not_run` with the reason instead of `fail`. When the runner cannot be pointed at the task's own test files, running the whole declared suite is an acceptable fallback, and the report says which of the two it did.

* * *

## 3. The traceability report and requirement status disagree about separate test tasks

### Steps
1. Use a TRD whose tests sit in a separate task: in the fixture, FIX-001 builds `truncate` (serves O1 and O2) and FIX-002, which depends on FIX-001 and touches `test/text.test.js`, holds the tests (serves O3).
2. Run `sunstone-reqs.js req-status` and `sunstone-reqs.js write` on the same plan and state.

### Expected
Both name the same tests for each requirement: O1 and O2 are covered by FIX-002 in the traceability report as they are in requirement status.

### Actual
Requirement status (`requirementStatus`, `sunstone-reqs.js:330-357`, changed in PR #260) counts a test task that directly depends on the implementing task and touches a test file: 3 of 3 SATISFIED, each with test FIX-002. The traceability chain (`buildChain`, `sunstone-reqs.js:433-441`) only counts a test task that itself serves the requirement, a `<id>-TEST` task, or a self-tested task, so O1 and O2 show Test `-`, Tests `not_run`, `PARTIAL`. Reproduced at 784417a4 on the scratch copy.

### Where
- `packages/core/lib/sunstone-reqs.js:433` (`testByReq` in `buildChain`)
- `packages/core/lib/sunstone-reqs.js:340` (the rule in `requirementStatus` to share)

### How to check
Unit: on a fixture where tests sit in a dependent task that touches a test file, `buildChain` names that task as the requirement's test (fails today: none), and every requirement that requirement status counts as tested has a test in the chain. On the fixture with item 2 also fixed, all three rows read `VERIFIED`.

### Open questions
- **Owner's call, default taken:** one rule, used by both: move the "which tasks test this requirement" rule into one function both call, so they cannot drift apart again.

* * *

## Constraints for all four

- Sunstone-Partners/ensemble is read-only: never modify, push to, or open anything on it. Read it from a clone with its remote removed.
- Live checks only in the environments `.claude/rules/verification.md` lists (here "local" and "fixtures").
- Ship path: `CLAUDE.md`'s Forge "Shipped" paragraph names `.github/workflows/ci.yml` on the push to `main`; the file exists and references no secrets. Nothing here touches migrations.

Decisions: build order: 1, 4, 2, 3 in one change, as the owner ordered (owner's call, default taken under unattended planning, 2026-12-03).
Decisions: how the review is found: without depending on a Claude Code label; never mistake another agent for the review (owner's call, default taken, 2026-12-03).
Decisions: review base commit: resolved at dispatch, write-time resolution only when provably the same commit (owner's call, default taken, 2026-12-03).
Decisions: traceability test runner: the project's declared runner; `not_run` with a reason when none is known (owner's call, default taken, 2026-12-03).
Decisions: tests in a separate task: one shared rule for requirement status and the traceability report (owner's call, default taken, 2026-12-03).
