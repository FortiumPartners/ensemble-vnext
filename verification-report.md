# Functional Verification Report: per-task-start-and-end-times

**Source PRD**: docs/TRD/per-task-start-and-end-times.md § Intended Change
**Success definition**: .trd-state/per-task-start-and-end-times/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 5 total — 5 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 5 of 5 proven — uncovered: none
**Must pass**: 5 of 5 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Given a dispatch ledger holding start and stop rows for two agents labelled `task:A` and `task:B` with different times, calling `recordResult` for both tasks leaves each task's `started_at` equal to its own start row's `ts` and its `completed_at` equal to its own stop row's `ts`; the two tasks' stamps differ, and each task's `started_at` is earlier than its `completed_at` | .trd-state/per-task-start-and-end-times/evidence/iter1-recordresult-demo.txt | 1 |
| FS-2 | When a subagent stops, the stop row written to the dispatch ledger records a `label` read from the `description` of the `.meta.json` file beside that agent's transcript (e.g. `task:FIX-001`), and the start row for the same `agent_id` is the one used for that task's `started_at` | .trd-state/per-task-start-and-end-times/evidence/iter1-jest-test-names.txt | 1 |
| FS-3 | A task whose subagent has no matching stop row in the ledger records `started_at: null` and `completed_at: null` after a successful `recordResult` — not the moment the result was recorded | .trd-state/per-task-start-and-end-times/evidence/iter1-recordresult-demo.txt | 1 |
| FS-4 | A task with a stop row but no start row in the ledger records `completed_at` from the stop row and `started_at: null` | .trd-state/per-task-start-and-end-times/evidence/iter1-recordresult-demo.txt | 1 |
| FS-5 | An `implement.json` written before this change — the existing fixture `packages/core/lib/__fixtures__/implement-trd-rework/implement.json`, which has no `dispatched_at` — still loads, and `recordResult` on it succeeds | .trd-state/per-task-start-and-end-times/evidence/iter1-recordresult-demo.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

