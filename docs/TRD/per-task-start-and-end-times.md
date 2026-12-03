# TRD: per-task-start-and-end-times

**Source PRD**: None — small change from roadmap item 1 of `docs/plans/sunstone-metrics/roadmap.md` (feature F-1 of workplan sunstone-metrics), decided by the owner 2026-12-02

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | After a phase, each task in `implement.json` carries its own `started_at` (when its implementer subagent started) and `completed_at` (when it returned), as UTC ISO-8601 strings with milliseconds, taken from measured hook rows; two tasks of one phase get different stamps and each task's `started_at` is earlier than its `completed_at` | your instruction, 2026-12-02 (roadmap item 1 acceptance) | yes |
| O2 | A task whose start or stop cannot be found in the ledger records `null` for the missing time — never the moment the result was recorded, never an estimate | your instruction, 2026-12-02 | yes |
| O3 | An `implement.json` written before this change still loads, and `--resume` continues from it | your instruction, 2026-12-02 | yes |
| O4 | The vendored copies under `.claude/` match their `packages/core/` sources | your instruction, 2026-12-02 | |

## Intended Change

**Today** [read]: `recordResult()` (`packages/core/lib/implement-state.js:353`) stamps
`completed_at = new Date().toISOString()` on success, and `/implement-trd` Step 4.4
(`packages/core/commands/implement-trd.md:1312`) calls it for every task only after the whole
phase workflow has returned — so every task of a phase gets nearly the same `completed_at`, and
no code ever writes `started_at` (it appears only in the schema doc, `implement-trd.md:1556`).

**After**: each task's `started_at` and `completed_at` are copied from the dispatch ledger's
`start` and `stop` rows for the subagent that ran that task.

How a ledger row is matched to a task [ran 2026-12-02]: the ledger has never captured a task
label — 0 of the ledger rows across `~/dev/fortium/ensemble-vnext/.trd-state/*/dispatch.jsonl`
carry `label`, because the SubagentStart/SubagentStop payloads have no label key. But Claude Code
writes a sibling file next to every subagent transcript, `<agent_transcript_path minus
.jsonl>.meta.json`, whose `description` is exactly the workflow label: `"task:FIX-001"` for a
task agent, `"gate:verify-app"` for the gate (measured on session bb24a341…, workflow
wf_f194ce66-7d9, nine agents). That file is written when the agent is spawned (its mtime equals
the start row's second), so it exists when SubagentStop fires. The stop row already records
`agent_transcript_path`; the stop row will now also record `label` from that file, and the start
row is joined to it by `agent_id`.

Checkable outcomes:
- A ledger holding start/stop rows for two agents labelled `task:A` and `task:B` with different
  times, then `recordResult` for both: each task's `started_at`/`completed_at` equal its own rows'
  `ts` values, differ between the two tasks, and `started_at < completed_at`.
- A task with no matching stop row: `started_at` and `completed_at` are both `null` after a
  successful `recordResult` (today it would get `completed_at` = now).
- A task with a stop row but no start row: `completed_at` set, `started_at` `null`.
- The existing fixture `packages/core/lib/__fixtures__/implement-trd-rework/implement.json`
  (written before this change, no `dispatched_at`) loads, and `recordResult` on it succeeds.

## Decision

Times come from the dispatch ledger's measured hook rows (`ts`, written by the hook process's
clock at SubagentStart and SubagentStop), never from a figure a model wrote or estimated
(OWNER-CALL: a model-written elapsed time is what the Sunstone gap report faults). The match key
is the workflow label `task:<id>`, which the stop hook reads from the subagent's `.meta.json`.

`recordResult()` does the lookup itself (it is the one choke point every task result passes
through and already reads the filesystem for attestation), so the command's Step 4.4 loop does
not change shape. The lookup is bounded below by a per-task `dispatched_at`, stamped by node's
clock when Step 4.1 marks the task `in_progress`; rows older than that belong to an earlier
attempt and are ignored, so a missing row yields `null` instead of a previous attempt's time.
Within the window the LATEST stop row for the label wins (a phase retry re-dispatches the task),
and `started_at` is that same agent's start row.

`completed_at` keeps today's meaning — set on a successful result only, and now from the stop
row rather than the clock. A failed result records `started_at` only.

**The ledger is consulted only for a task that carries `dispatched_at`.** `/task` and `/amend`
also call `recordResult` (`task.md:115-124`, `amend.md:178`) for steps that run inline with no
subagent and so no ledger row; `/task` sets `started_at` by hand. For a task without
`dispatched_at` (those callers, deferred tasks, and every task in an `implement.json` written
before this change) `recordResult` behaves exactly as today: `started_at` untouched,
`completed_at` = now on success. Without a lower bound the lookup could also match an earlier
run's rows, which O2 forbids.

**`markDispatched` is the only writer of `dispatched_at`, and it runs before every dispatch** —
over the whole phase group (Step 4.0 dispatches several phases in one workflow call), and again
before a phase retry re-dispatches. It also resets `started_at` and `completed_at` to `null`, so a
retry never carries a failed attempt's `started_at` (the runtime-refresh guard reads
`started_at` of an `in_progress` task to judge staleness, `runtime-refresh.sh:516`).

The ledger library is required lazily inside the lookup's catch-all, and its `taskTimes` is
checked to be a function: `implement-state.js` is loaded by `status.js` and every command, and
a missing or older `.claude/hooks/lib` copy must degrade to nulls, never break `load()`.

Rejected: reading the first and last `timestamp` of each subagent transcript. Same clock, but it
means opening multi-megabyte files, and the transcript would still need the meta file to know
which task it ran. Rejected: having the workflow return times — it cannot read the clock
(`implement-phase.js:19-20`).

## Non-Goals

- No span traces, beads mirror, Sunstone-form output or `ensemble.*` setting — later items of
  the sunstone-metrics plan build those and read these fields.
- No change to how tasks are dispatched, retried or gated, and no new field on the workflow's
  return value.
- No backfill of times into existing `implement.json` files.
- No capture on SubagentStart beyond what is written today (the label is joined from the stop row).

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram and renders no data; it is a
library, a hook and a command-prose change verified by Jest.

## Verification Environment

**Environment**: local (Jest against the working tree); fixtures (a headless `/implement-trd` on a two-task fixture TRD) for the end-to-end stamp check
**Refresh**: local — nothing; fixtures — `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: nothing known

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Dispatch ledger: the SubagentStop row records `label` read from the subagent's sibling `.meta.json` `description` when the payload carries none; the ledger library gains a lookup `taskTimes(projectRoot, taskId, {since})` returning `{started_at, completed_at}` for the latest `task:<taskId>` stop row at or after `since` (reading the current ledger and its rotated `.1`), each `null` when not found. Update `docs/reference/hooks.md`'s ledger row; copy both files to `.claude/hooks/` | O1, O2, O4 | None | A stop payload whose `agent_transcript_path` has a `.meta.json` with `description: "task:X"` writes a row with `label: "task:X"`; a missing, unreadable or oversized meta file writes the row without a label and never throws; `taskTimes` returns the matching rows' `ts`, ignores rows before `since`, picks the latest stop when two exist, finds rows in the rotated file, and returns nulls for an unknown task; `dispatch-ledger.test.js` green; `.claude/hooks/dispatch-ledger.js` and `.claude/hooks/lib/dispatch-ledger.js` identical to their sources |
| FIX-002 | `implement-state.js`: add `markDispatched(state, ids)` (status `in_progress`, cycle_position `implement`, `dispatched_at` = now, `started_at` and `completed_at` reset to `null`); for a task carrying `dispatched_at`, `recordResult` sets `started_at` (any recorded result) and, on success, `completed_at` from `taskTimes(projectRoot, id, {since: task.dispatched_at})` instead of the clock, `null` when not found; a task without `dispatched_at` keeps today's behaviour exactly; the ledger module is required lazily and every lookup error yields nulls; copy to `.claude/lib/` | O1, O2, O3, O4 | FIX-001 | New Jest cases: two dispatched tasks with distinct ledger rows get their own distinct stamps with `started_at < completed_at`; a dispatched task with no ledger row gets `null` for both after a successful result; a stop row older than `dispatched_at` is ignored (null); `markDispatched` nulls a prior `started_at`; a task with no `dispatched_at` and a hand-set `started_at` keeps it and gets `completed_at` = now (the `/task` and `/amend` path); the pre-change fixture implement.json loads and `recordResult` succeeds on it; `implement-state.test.js` green; `.claude/lib/implement-state.js` identical to its source |
| FIX-003 | `implement-trd.md`: Step 4.1 marks every not-yet-successful task of the phase GROUP through `markDispatched` before the `Workflow` call, and Step 4.4's retry branch says a re-dispatch goes back through Step 4.1; Step 4.4 says `recordResult` takes each task's times from the ledger (pass `projectRoot`); the State File Schema documents `dispatched_at`, `started_at` and `completed_at` and where each comes from; copy to `.claude/commands/` | O1, O4 | FIX-002 | Step 4.1's code block calls `implement-state.markDispatched`; the schema block lists `dispatched_at`; `.claude/commands/implement-trd.md` identical to its source; `npx jest` green (including any command-structure lint) |
| AMEND-001 | [test-gap] the ledger-measured task times in `implement-state.js` (FIX-002): tighten the pre-change fixture test to a SUCCESS recordResult asserting started_at untouched and completed_at set (no dispatched_at path); add a test that ledgerTimes yields nulls when the ledger module is missing, taskTimes is not a function, or taskTimes throws (jest mock of hooks/lib/dispatch-ledger) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/lib/implement-state.test.js loads the pre-change fixture and records a result on it uses status failed + not.toThrow; no jest.mock of the ledger in that file) | amendment — no objective recorded | None | `implement-state.test.js` has a pre-change fixture case that records a SUCCESS with no `dispatched_at`, asserts `started_at` untouched, `completed_at` set to now, and the mocked ledger `taskTimes` never called; and cases with `hooks/lib/dispatch-ledger` mocked to fail loading, export a non-function `taskTimes`, and throw from `taskTimes`, each yielding `null` for both times without throwing; `npx jest` green |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/hooks/dispatch-ledger.js`, `packages/core/hooks/lib/dispatch-ledger.js`, `packages/core/hooks/dispatch-ledger.test.js`, `docs/reference/hooks.md`, `.claude/hooks/dispatch-ledger.js`, `.claude/hooks/lib/dispatch-ledger.js`
- **Reuse:** `readRows()` and `ledgerPath()` in the ledger library [read]; `main()` already builds `fields.label` from payload keys and sets `fields.agent_transcript_path` on stop (`dispatch-ledger.js:104-140`) — fill `label` from the meta file only when no payload key supplied one [read]; `appendEvent()` already sheds fields to stay under `MAX_LINE_BYTES` [read]
- **Replaces:** nothing — the "whether a label reaches a hook is unknown" comment in `main()` is now answered (it does not; the meta file carries it) and should say so [ran]
- **Follow:** never throw and never block (the hook's documented failure posture); read the meta file only when `agent_transcript_path` ends in `.jsonl`, and cap the read (a few KB) since the path comes from a payload; `packages/full/hooks/*` are symlinks to `packages/core/hooks/*` and need no edit [ran]
- **Careful:** `readRows()` today reads only the current file; `openAgents()` must keep that behaviour (a rotated file is history, not open state) — add the rotated read to the new lookup only. The meta file is written by Claude Code, not this project; its `description` is the workflow `opts.label` (`implement-phase.js:169`) [ran]. `appendEvent()`'s last-resort trim keeps only `ts, event, agent_id, agent_type, session_id` (`hooks/lib/dispatch-ledger.js:186-187`): add `label` to the kept fields, or an oversized stop row silently loses the task's times [read]. Correct two stale comments in `dispatch-ledger.js` while there: `:98-101` (live rows show the real agent type, not `workflow-subagent`) and `:115-116` (the ledger is gitignored, `.gitignore:98-99`, not git-tracked) [read]

### FIX-002
- **Touches:** `packages/core/lib/implement-state.js`, `packages/core/lib/implement-state.test.js`, `.claude/lib/implement-state.js`
- **Reuse:** `require('../hooks/lib/dispatch-ledger')` resolves in both layouts (`packages/core/lib` → `packages/core/hooks/lib`; `.claude/lib` → `.claude/hooks/lib`), and `packages/full/lib/implement-state.js` is a symlink Node resolves to the real path [ran]; `opts.projectRoot` already exists on `recordResult` [read]; fixture `packages/core/lib/__fixtures__/implement-trd-rework/implement.json` for the old-file case [read]
- **Replaces:** `task.completed_at = new Date().toISOString()` in `recordResult` (`implement-state.js:353`) [read]
- **Follow:** the module's own tests build temp project roots; give every new test its own temp root with its own `.trd-state` so no test reads this checkout's real ledger [read]
- **Also called by:** `/task` (`packages/core/commands/task.md:115-124`) and `/amend` (`packages/core/commands/amend.md:178`) for inline steps — the no-`dispatched_at` path must leave them unchanged [read]
- **Careful:** without `opts.projectRoot`, `recordResult` resolves against `process.cwd()`; the lookup must swallow every ledger error and yield nulls, never throw — a state write must not fail over bookkeeping. `reconcile()` nulls `completed_at` on reopen; leave that as is [read]

### FIX-003
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`
- **Reuse:** Step 4.1 (`implement-trd.md:1157-1170`), Step 4.4 (`:1307-1335`), State File Schema (`:1540-1560`) [read]
- **Replaces:** the hand-written `task.status = "in_progress"; task.cycle_position = "implement";` block in Step 4.1 [read]
- **Follow:** the command is shipped verbatim to every project (`packages/full/commands/core` is a symlink to `packages/core/commands`); keep the prose short and in the file's existing voice [ran]
- **Careful:** do not touch other steps; the dispatch ledger path follows `.trd-state/current.json`, which Step 1.3a already writes before any dispatch [read]

### AMEND-001

- **Touches:** `packages/core/lib/implement-state.test.js`, `packages/core/hooks/dispatch-ledger.test.js` (filled in by hand after the build: the discovery recorded no `file`, so none was written when it was promoted)

## Could Not Verify

Updated by `/audit-build` 2026-12-02 (5 of 5 verifiers reported; 8 requirements and 3 tasks checked against the delivered code and tests). The three tasks are built and their Jest cases pass; what follows is what that audit did not or could not settle.

- **Fidelity to a product source is unchecked.** This TRD has no PRD (it comes from roadmap item 1 of `docs/plans/sunstone-metrics/roadmap.md`), so the audit checked only that the code matches this TRD, never that this TRD matches what was wanted.
- That the `.meta.json` sibling file is written for every subagent on every Claude Code version: out of scope for a code audit (it is Claude Code's behaviour, not this project's). Observed on the version in use 2026-11-07 and in files from 2026-12-02; if a future version stops writing it, labels go missing and times record `null` (the safe failure), not wrong values.
- `ENSEMBLE_DISPATCH_LEDGER_DISABLE=1` turns the ledger off, and with it every time records `null` — the safe failure, stated here so a run with nulls is not mistaken for a defect. Not a claim the audit could test; kept as an operating note.
- That a headless `/implement-trd` run end to end produces distinct stamps: out of scope for a code audit, which reads code and runs Jest only; left to the functional-verification loop in the fixtures environment.
