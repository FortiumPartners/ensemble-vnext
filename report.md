# Review-run timing in a live build (feature F-2 of workplan fix-sunstone-conformance-followups)

**Result: FAIL for format 3 (review timing). Formats 6 to 9 pass.**

A full headless `/implement-trd` now runs its whole pipeline, including the end-of-run review. The review's timing
file was still not written, for a new reason: the writer recognises a review only by a label, and headless Claude
Code did not supply that label.

- **Code tested:** c1862ee1 (`origin/main`, with the pipeline fix merged). Claude Code 2.1.336, `br` 0.6.0.
- **Reference:** Sunstone-Partners/ensemble at c9a147fedb5b1ec25a51e6e3b29930bc99f701ac, a read-only clone with its
  remote removed. `git status` was clean and the commit unchanged after the run. `ajv` 8.17.1 and `js-yaml` 4.1.1
  came from a separate folder through `NODE_PATH`.
- **Fixture:** slot 1, a small Node project ("textkit") in its own git repository, with
  `ensemble.sunstoneMetrics: true` and `ensemble.beads: true`. Session environment variables from Claude, Forge and
  the notifier were cleared before each run.
- Evidence paths below are relative to `evidence/live/`.

## 1. The live build

| Run | Start to end (UTC, 2026-12-03) | Result |
|---|---|---|
| `/plan` | 21:39:18 to 21:41:15 | Plan with 2 tasks, the tests in a separate task. Exit 0 |
| `/implement-trd` | 21:41:24 to 21:48:24 (7 min) | COMMAND COMPLETE, exit 0, feature closed |

The main session made these calls, in order: phase workflow, `/code-review high --fix main...HEAD`, `/audit-build`,
verification workflow, then the close. `test/smoke/check-implement-pipeline.js` on the log prints
`{"applies":true,"ok":true,"problems":[]}`. 14 of 14 tests pass. Log: `implement.jsonl`.

## 2. Format 3, review run and review timing: FAIL

- **Expected:** `final.json` under `.ensemble/pr-review/run/` and a review trace.
- **Found:** no `.ensemble/pr-review` folder at all. The only traces are the two command traces (`slot-ensemble/`).
- **The review did run:** agent a3827418ab6f5e5c1, 21:43:05.159 to 21:43:31.841, 26.7 s, 3 minor findings.
- **Sunstone's timing tool:** not run on live output, because there was none.

### Cause
1. `packages/core/lib/review-run-writer.js` (`codeReviews`) finds a review only by a stop row in the agent log
   (`dispatch.jsonl`) whose label begins `/code-review`.
2. `packages/core/hooks/dispatch-ledger.js:104-108` takes that label from the hook payload, else from the
   `description` in the agent's `.meta.json`.
3. The review agent's `.meta.json` has no `description` (`review-agent.meta.json`), and its stop row has no label. The
   same session's other direct agent, "Derive success definition", has one. Claude Code did know the description: the
   session stream's `task_started` record for this agent says `"description":"/code-review"`.
4. Not a one-off: the four headless runs kept by the pipeline fix (feature 15, slots 1 to 4) each have one
   `general-purpose` stop row, also with no label. It was not checked that those rows are their review agents.

**Not known:** whether interactive sessions have the same gap. No `dispatch.jsonl` row with a `/code-review` label was
found on this machine, so there was nothing to compare with.

### Diagnostic, not a pass
On a scratch copy of the slot, the label `/code-review high --fix main...HEAD` was added by hand to that one stop row
and our real writer was run. It wrote `final.json` and the trace (`diagnostic/`). Sunstone's unchanged
`pr-review-cli.js timing` then exited 0:

| Figure | Sunstone's tool (diagnostic) | The session's own record |
|---|---|---|
| Review wall time | 26.682 s | 26.801 s in the agent's transcript (21:43:05.043 to 21:43:31.844); 27.455 s from the `/code-review` call to its result, which includes start-up |
| Reviewer time | 26.593 s | ends at the agent's last message, 89 ms before its stop |
| Tool calls / turns | 5 / 4 | 5 / 4 |
| Critical path | missing | no verifier or verdict step is recorded, as our writer maps a `/code-review` |
| Host load, retries | missing, with a reason | not measured |

So in this run the missing label was the only thing that stopped format 3. Two details seen in the diagnostic:
- `baseSha` is null, because the review range is `main...HEAD` and the writer accepts only a commit id as the base.
- The run id starts `implement-trd-`, not the feature name, because `current.json` is already cleared when the
  diagnostic ran the writer. Whether the live writer sees it cleared too was not tested.

## 3. Formats 6 to 9, with beads written by the live build

The live build created the store: 1 epic, 1 phase and 2 tasks, all closed, with no failed `br` call.

| # | Sunstone consumer | Exit | Figures | Result |
|---|---|---|---|---|
| 6 | `estimate-actual.js` | 0 | 2 tasks, 1 h estimated each, actual 0.01 h and 0.02 h; 2 without an estimate (the epic and the phase) | PASS |
| 7 | `trd-cli.js status`, `list` | 0, 0 | 3 beads, 3 closed, 100% complete | PASS |
| 8 | `trd-cli.js workstream-status` | 0 | 2 tasks, 2 closed | PASS |
| 9 | our `sunstone-reqs.js req-status` | 0 | 3 of 3 SATISFIED, though the tests are in a separate task | PASS |

- Actual hours match the store: 49.5 s and 60.9 s from bead creation to close.
- `status` and `list` show the plan's status as "Draft" because our plans carry no frontmatter.
- Format 9: Sunstone's own `req-status` on the same plan exits 0 with no requirements, because it reads only checklist
  lines and our plans use tables. That is as in the first conformance run.
- Bead titles keep their backticks, so that fix (item 5) also holds in a live build.
- `status` was first called with the plan's path and exited 1. It takes the plan's short name; the corrected call is
  the one reported.

## 4. Also found

The run's traceability report says **PARTIAL**, with O3 "fail", for a build whose 14 tests pass
(`req-traceability/`). `packages/core/lib/sunstone-reqs.js:407` always runs the tests with Jest, and this project uses
Node's built-in runner. O1 and O2 are PARTIAL because their separate test task is not counted there, although
`req-status` (format 9) counts it.

## Follow-ups (none acted on)

1. **Review label missing in headless runs:** give the review agent's log row a usable label, or let the writer find
   the review another way. Then repeat this check. This is what keeps format 3 failing.
2. **Traceability assumes Jest:** it reports a false failure in projects with another test runner.
3. **Traceability does not count tests held in a separate task,** unlike `req-status`.
4. **Review `baseSha` is null for a `main...HEAD` range.** Decide whether the writer should resolve it.
