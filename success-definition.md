# Functional Success Definition: per-task-start-and-end-times

**Source**: docs/TRD/per-task-start-and-end-times.md §Intended Change (as extracted to `.trd-state/per-task-start-and-end-times/derive-source.md`; line numbers below are that extract's)
**Source kind**: intended-change
**Derived**: 2026-12-03T06:03:23Z
**Criteria**: 5

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | Given a dispatch ledger holding start and stop rows for two agents labelled `task:A` and `task:B` with different times, calling `recordResult` for both tasks leaves each task's `started_at` equal to its own start row's `ts` and its `completed_at` equal to its own stop row's `ts`; the two tasks' stamps differ, and each task's `started_at` is earlier than its `completed_at` | §Intended Change lines 9-10 ("each task's `started_at` and `completed_at` are copied from the dispatch ledger's `start` and `stop` rows"); lines 24-26 (first checkable outcome); lines 3-7 (today every task of a phase gets nearly the same `completed_at` and nothing writes `started_at`) | Test-run transcript (e.g. `npx jest` on the implement-state tests) showing a passing case that builds this two-agent ledger, calls `recordResult` for both, and asserts the four stamps against the rows' `ts` values, their inequality across tasks, and `started_at < completed_at`; plus the resulting `implement.json` task entries printed | [read] | locator | | O1 |
| FS-2 | When a subagent stops, the stop row written to the dispatch ledger records a `label` read from the `description` of the `.meta.json` file beside that agent's transcript (e.g. `task:FIX-001`), and the start row for the same `agent_id` is the one used for that task's `started_at` | §Intended Change lines 12-21 (ledger has never carried a label; the sibling `<agent_transcript_path minus .jsonl>.meta.json` `description` is the workflow label; "the stop row will now also record `label` from that file, and the start row is joined to it by `agent_id`") | Test-run transcript showing a stop event handed to the ledger hook with an `agent_transcript_path` whose sibling `.meta.json` holds `"description": "task:FIX-001"`, and the appended `dispatch.jsonl` stop row containing `"label":"task:FIX-001"`; plus a case where the task's `started_at` equals the `ts` of the start row sharing that `agent_id` | [read] | locator | | O1 |
| FS-3 | A task whose subagent has no matching stop row in the ledger records `started_at: null` and `completed_at: null` after a successful `recordResult` — not the moment the result was recorded | §Intended Change lines 27-28 ("both `null` after a successful `recordResult` (today it would get `completed_at` = now)") | Test-run transcript showing a passing case: ledger with no stop row for the task, `recordResult` with a success result, assertion that both fields are `null` | [read] | locator | | O2 |
| FS-4 | A task with a stop row but no start row in the ledger records `completed_at` from the stop row and `started_at: null` | §Intended Change line 29 ("A task with a stop row but no start row: `completed_at` set, `started_at` `null`") | Test-run transcript showing a passing case: ledger holding only the stop row, `recordResult`, assertion that `completed_at` equals the stop row's `ts` and `started_at` is `null` | [read] | locator | | O2 |
| FS-5 | An `implement.json` written before this change — the existing fixture `packages/core/lib/__fixtures__/implement-trd-rework/implement.json`, which has no `dispatched_at` — still loads, and `recordResult` on it succeeds | §Intended Change lines 30-31 (fourth checkable outcome) | Test-run transcript showing a passing case that loads that fixture unmodified and calls `recordResult` on one of its tasks without error | [read] | locator | | O3 |

## Notes on coverage

- **O1 (stamp format).** The objective also asks for UTC ISO-8601 strings with milliseconds.
  The source does not state a format; it says the stamps are copied from the ledger rows' `ts`
  values (lines 9-10, 24-26). FS-1 proves the copy, so the format holds only as far as the
  ledger's own `ts` values carry it. No criterion was written for the format by itself,
  because the source gives no line to cite for one.
- **O3 (`--resume`).** The objective also says `--resume` continues from an old
  `implement.json`. The source names only loading the fixture and a successful `recordResult`
  on it (lines 30-31). FS-5 covers that part. No criterion was written for a `--resume` run,
  because the source does not mention one.
