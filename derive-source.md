## Reproduction

### Steps
1. Scaffold a fixture repo with `ensemble.beads` and `ensemble.sunstoneMetrics` on, holding the recorded TRD (`docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md`, commit 441ab379).
2. Run `/implement-trd docs/TRD/add-truncate.md` with `claude --print --verbose --output-format stream-json --plugin-dir <repo>/packages/full --setting-sources project --permission-mode bypassPermissions`.
3. Read the session log and the saved transcript's attachments.

### Actual
Three of three runs on the unchanged command made one `Agent(agent-implementer)` call for both tasks and no `Workflow` call [ran 2026-12-03]. Each transcript holds an `agent_mention` attachment for `agent-implementer`, although the prompt names no agent.

**Root cause [ran]:** the example at `packages/core/commands/implement-trd.md:567` reads `- Agent: @agent-implementer`. Claude Code treats `@agent-<name>` in an expanded slash command as the user asking for that agent, and tells the model so. Removing only the `@` in an otherwise identical plugin copy: three of three runs followed Steps 1 to 3 with no `agent_mention` attachment and no direct agent call. They then stopped correctly at Step 3.1b, because `br` on this machine is 0.7.6 and beads mode needs 0.6.0.

The brief's hypotheses: (a) size of the command and (b) no deterministic first step are ruled out as the cause of the first wrong step, since only one character changed between the two sets and both still held in the second. The untrusted-workspace line appeared in both sets, so it is ruled out too. (c) the Workflow tool's opt-in wording is NOT yet tested: every run without the `@` stopped before any Workflow call. The live runs over the finished fix settle it, using `br` 0.6.0 found at `/Users/james/.cargo/bin/br`, put first on PATH.

### Expected
The phase loop as one `Workflow(implement-phase, ...)` call per phase, the end-of-run `Skill(code-review)`, `Skill(audit-build ... --chained --defer-close)`, and `Workflow(verify-functional, ...)` or a recorded `not-run`. No per-task agent called directly.
