# Functional Success Definition: fix-review-timing-live-followups

**Source**: .trd-state/fix-review-timing-live-followups/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-04T01:53:01.812Z
**Criteria**: 9

Line numbers in `Cites` are lines of the source file above. The source numbers its Steps,
Actual and Expected lists by position, not by issue: item 1 is the unlabelled-review defect
(ISSUE 1), item 2 the branch-name base (ISSUE 4), item 3 the hard-wired Jest run (ISSUE 2),
item 4 the two disagreeing test rules (ISSUE 3). In FS-6 to FS-9, "O1", "O2" and "O3" are the
requirement ids of the reproduction's own fixture TRD (Steps 3-4), not this feature's
objectives.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | In a headless `/implement-trd` run with `ensemble.sunstoneMetrics: true`, whose dispatch ledger stop rows for the end-of-run `/code-review` agent carry no label, the run-records writer still finds the review and writes `final.json` and the review trace under `.ensemble/pr-review` | Expected 1 (line 19: "One review found; `final.json` and the review trace written, in headless ... runs"); Actual 1 (line 12); Steps 1 (line 5) | The ledger (`dispatch.jsonl`) of a headless run showing the review agent's stop row with an empty label, beside the writer's output reporting one review found, and a listing of `.ensemble/pr-review/` showing `final.json` and the review trace file for that run (the run id in both paths matching the run) | [read] | locator | | O1 |
| FS-2 | A run whose review agent's stop row DOES carry a `/code-review` label (an interactive run) still has its review found and `final.json` and the review trace written, exactly as before | Expected 1 (line 19: "... in headless and interactive runs"); Actual 1 (line 12: the label rule the interactive path relies on) | Same writer run over a ledger whose review stop row is labelled `/code-review ...`: writer output reporting one review found, and the listing of `.ensemble/pr-review/` showing `final.json` and the trace file | [read] | locator | | O1 |
| FS-3 | When the ledger holds other agents besides the review (implementers, verify-app and the like), exactly one review is found and it is the agent that ran `/code-review`; no other agent is recorded as the review | Expected 1 (line 19: "One review found"); Actual 1 (line 12: `codeReviews` selects the review agent by its ledger stop row) | The written `final.json` (or the writer's output) naming the review's agent id, set beside the session's own record of which agent ran the `code-review` skill (its transcript or subagent metadata): the two ids equal, and the review count is 1 although the ledger lists several agents | [read] | locator | | O1 |
| FS-4 | A run that has no `[review-pending]` row in `discovered.jsonl` and no agent labelled `/code-review` gets no `.ensemble/pr-review` records written | domain-derived: Steps 1 (line 5) makes the `[review-pending]` row the run's own statement that a review was dispatched; once the writer stops requiring a label, it must still not manufacture a review for a run that dispatched none, or the metrics carry review timing for a review that never happened | Writer run over a feature whose `discovered.jsonl` has no `[review-pending]` row and whose ledger has no labelled review: writer output reporting 0 reviews, and a listing showing no `.ensemble/pr-review/run/` entry for that run | domain-derived | locator | | O1 |
| FS-5 | When the review range base is a branch name (`{branch_base}` = `main`), the written review record's `baseSha` is the 40-hex commit `main` pointed to when the review was dispatched, not `null` | Expected 2 (line 20); Actual 2 (line 13); Steps 2 (line 6) | The written review record showing `baseSha` as a 40-hex id equal to `git rev-parse main` captured at dispatch time (recorded before `main` is moved, so a later move proves the value was not resolved at write time), and the writer output carrying no `baseSha is null` warning | [read] | locator | | |
| FS-6 | In a project whose `package.json` test script is `node --test test/`, `sunstone-reqs.js write --run-tests --suite-result PASS --suite-command "npm test"` writes the fixture's O3 row as `pass` (VERIFIED once its implementing task is done), when `npm test` passes | Expected 3 (line 21); Actual 3 (line 14: the row read `fail` though `npm test` passed 14 of 14); Steps 3 (line 7) | The report file `sunstone-reqs.js write` produces, showing the O3 row with `pass` in its test-result cell and VERIFIED status, beside the `npm test` output showing it passed | [read] | locator | | |
| FS-7 | The same `sunstone-reqs.js write --run-tests --suite-command "npm test"` run in a `node --test` project runs the given suite command and does not run Jest | Expected 3 (line 21: "no Jest run in a `node --test` project"); Actual 3 (line 14: `runJest` always ran `npx --no-install jest`) | The command's own output or trace naming `npm test` as the suite it ran, with no `npx --no-install jest` invocation recorded (e.g. a process trace or a PATH shim for `npx` that logs any call, showing none) | [read] | locator | | |
| FS-8 | For a fixture TRD where FIX-001 builds the code (serving O1, O2) and FIX-002 depends on FIX-001, touches `test/text.test.js` and serves O3, both done, the traceability chain names FIX-002 as the test of each of the 3 requirements O1, O2 and O3 | Expected 4 (line 22: "`buildChain` names FIX-002 as the test of O1, O2 and O3"); Actual 4 (line 15); Steps 4 (line 8) | The traceability section of the written report showing FIX-002 in the Test column of the O1, O2 and O3 rows (none showing `-` or `not_run`) | [read] | locator | 3 | |
| FS-9 | With the suite-command defect fixed (FS-6), all 3 traceability rows O1, O2 and O3 of that fixture read VERIFIED, agreeing with the requirement-status section (3 of 3 SATISFIED with test FIX-002) | Expected 4 (line 22: "with issue 2 fixed, all three rows read VERIFIED"); Actual 4 (line 15: the two sections disagreed) | The written report showing VERIFIED on each of the O1, O2 and O3 traceability rows, and the requirement-status section in the same report naming FIX-002 as the test of all three | [read] | locator | 3 | |

A criterion carrying a `Parts` count cannot pass incrementally: FS-8 and FS-9 each resolve
`met` only when all 3 rows are proven; 2 of 3 is `not_met` with the shortfall named.

**Objective O1 is only partly covered by the source.** FS-1 to FS-4 carry O1's clauses that the
source supports: the unlabelled review found and its files written, a labelled review still
found, no other agent taken (from "One review found"), and nothing written for a run with no
review (domain-derived). O1 also asks that Sunstone's unchanged `pr-review-cli.js timing`
(commit c9a147fe) read the written files with exit 0 and figures matching the session's own
record of the review agent. No line of the source mentions Sunstone, `pr-review-cli.js` or
the timing figures, so no criterion was written for that clause; the run will mark O1 covered
by FS-1 to FS-4 although that clause is checked by none of them.
