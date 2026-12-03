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

