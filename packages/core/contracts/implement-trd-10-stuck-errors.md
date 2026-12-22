## Step 10: Pause Conditions (NOT phase boundaries)

The command runs **uninterrupted** through every phase from start to completion — phase
checkpoints emit the PHASE banner and immediately spawn the next phase
(Step 4, `.claude/contracts/implement-trd-4-phase-loop.md`). The ONLY
conditions under which the command pauses for user input are below. Routine phase
transitions, /compact recommendations, and successful checkpoint commits are NOT pause
conditions.

### 10.1 STUCK (retry count >= 3, or a cycle in the task graph)

```
===============================================================================
                    IMPLEMENTATION PAUSED
===============================================================================

Task: {task_id}
Stage: {cycle_position}
Problem: {current_problem}
Retry attempts: {retry_count}/3

{If problem matches documented risk:}
RISK MATCH DETECTED:
- Risk ID: {risk_id}
- Documented Mitigation: {mitigation}
- Contingency Plan: {plan or "None"}

OPTIONS:
1. "fix <guidance>" - Provide specific guidance
2. "skip" - Skip this task (mark blocked)
3. "retry" - Reset retry count
4. "abort" - Stop and save state
{If contingency exists:}
5. "contingency" - Apply documented contingency plan

Waiting for input...
===============================================================================
```

A cycle detected at Step 3.1 uses the same banner shape, with `Stage` replaced by "graph
cycle" and `Problem` naming every participating task ID.

**Under `--chained` (§3.7), this box is never shown and nothing waits for input** — retry
exhaustion instead emits `[STATUS: /implement-trd] RETURN → STUCK: <reason>` with no banner,
and the caller (`/verify-build`) is the one that ends the run.

---

## Error Handling

| Error | Response |
|-------|----------|
| No TRD found | List available in `docs/TRD/`, suggest `/create-trd` |
| TRD parses to zero tasks | STUCK — check Master Task List is a table (Step 3.1) |
| Cycle in task graph | STUCK — name participants (Step 3.1) |
| Git branch conflict | Suggest `git stash` or `git commit` |
| Phase failure (3+ retries) | Pause for user (Step 10) |
| Resolved battery red at phase gate | Treated as phase failure (Step 4.4) |
| No battery resolvable for the project | SKIPPED, reported in the banner — never a failure (Step 4.4) |
| State file corrupted | Attempt git reconstruction, offer `--reset-state` |
| Network error (git push) | Retry 3x with backoff, then pause |

---

## Task Priority (within a wave)

`task-graph.js`'s `waves` already fix the eligibility order across waves. Within one wave,
tasks run concurrently via `parallel()` inside `implement-phase.js`, so priority only affects
narration order in banners, not execution:

1. **Critical path first** — tasks on `graph.criticalPath` narrated first
2. **Deterministic fallback** — alphabetical by task ID

---

## Task Timeout

If a dispatched `Workflow(implement-phase, …)` call has not returned within 30 minutes:

1. Log timeout to state file's `recovery` section
2. Mark the phase as `stalled` in persistent state
3. Present user options:
   - "wait" - Continue waiting
   - "restart" - Restart the phase from current tasks
   - "skip" - Mark as blocked and continue

---

## Compatibility

- Works with/without `.claude/rules/constitution.md`
- Standard TRD task format supported (table-based Master Task List; see Step 3.1, `.claude/contracts/implement-trd-3-parse.md`)
- State files git-tracked for coordination
- Local CLI and Claude Code web supported

---

