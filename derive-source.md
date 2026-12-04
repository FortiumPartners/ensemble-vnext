## Reproduction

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

