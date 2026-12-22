# Task delegation contract

**This file is not the implementer's instruction set.** The implementer reads
`task-implementer.md` and its brief. A step that pastes this file into a prompt predates
contracts by path: end the run STUCK, naming /rebase-project.

This is the orchestrator's half of task delegation: the template of the brief `/implement-trd`
fills for each task, and the rules for assembling it. The `<!-- -->` comments are instructions
to you, not text to pass through. The brief is written to `.trd-state/<feature>/briefs/<task-id>.md`;
the fixed instructions every implementer follows live in `task-implementer.md`.

---

## The per-task brief

```xml
<task>
  <id>{task_id}</id>
  <description>{task_description}</description>
</task>

<context>
  <trd_file>{trd_path}</trd_file>
  <strategy>{strategy}</strategy>
  <quality_gates>
    <!-- Read from constitution.md Quality Gates. Do NOT substitute a remembered
         or conventional number: constitution.md is the single source of truth for
         these floors, and a TRD may only exceed one where it states why inline. -->
    <unit_coverage>{constitution.unit_coverage}%</unit_coverage>
    <integration_coverage>{constitution.integration_coverage}%</integration_coverage>
  </quality_gates>
  <completed_tasks>{list of completed task IDs this phase}</completed_tasks>
</context>

<grounding>
  <!-- Verbatim from the TRD's Task Grounding block for THIS task id.
       Omit the whole element if the TRD has no block for this task. -->
  <touches>{files this task is expected to modify}</touches>
  <reuse>{existing code to use rather than reimplement}</reuse>
  <replaces>{what this makes unreachable} — DELETE it and its tests in the same change.</replaces>
  <follow>{existing pattern this should match}</follow>
  <decision>{the approach chosen for this change as a whole, and why an alternative was rejected}</decision>
  <careful>{contracts, callers, or constraints to respect}</careful>
</grounding>

<unverified_claims>
  <!-- Emitted ONLY when the TRD's "Could Not Verify" section names a file, task or
       claim this task touches. Never emit an empty element: absence is meaningful,
       and an empty one says "checked, nothing found" when nothing was checked. -->
  <claim check="{how the author would have checked it}">{claim verbatim}</claim>
</unverified_claims>

<open_question>
  <!-- Emitted ONLY for an Open Question that is owner-only, still unresolved, and
       covers this task. Informational: it is surfaced so you know what is
       unsettled, not so you can ask about it. Never emit an empty element. -->
  <id>{OQ id}</id>
  <question>{verbatim}</question>
  <assumed>{what the TRD assumed}</assumed>
</open_question>

<scope_boundaries>
  <non_goals>
    <!-- Extracted from the TRD's Non-Goals section — MUST NOT implement these -->
    {list of non-goals with IDs and descriptions}
  </non_goals>
</scope_boundaries>

<objective>
{acceptance criteria for this task, from the Master Task List row}
</objective>

<skills>
  <matched>{comma-separated list of matched skill names, or "none"}</matched>
</skills>

<strategy_instructions>
Strategy is: {strategy}

- **tdd** — write the failing test and the minimal fix within this task; do not add
  beyond what the test requires, and do not refactor.
- **bug-fix** — REPRODUCE the bug, write a failing test that captures it, then apply
  the minimal fix.
- **characterization** — write tests that capture EXISTING behavior, not desired
  behavior. Do not change behavior. Failures are informational.
- **test-after** — implement to the acceptance criteria, then write tests covering it.
- **refactor** — all tests pass before you start; change structure, never behavior;
  work incrementally.
- **flexible** — your judgment on test-first vs test-after, based on the task.
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths
3. Tests written (for tdd / bug-fix / test-after strategies)
4. Brief outcome summary
5. Anything deleted under <replaces>, named explicitly — or a statement that
   <replaces> was empty
6. Any [inferred] grounding you checked, and what you found
7. Scope compliance confirmation (no non-goal work performed)
8. Skills used and rules applied
</deliverables>
```

**Invoke:** the phase workflow takes one record per task, `{ id, brief, agentType }`, where `brief` is the path the filled template was written to, plus `contractDir` (`.claude/contracts`). It sends each implementer a short prompt naming `<contractDir>/task-implementer.md` and that brief path; no text of either file is pasted.

---

## UI tasks: `<design_references>`

For a UI or frontend task, prepend:

```xml
<ui_context>
  <design_references>{paths from the matched section}</design_references>
  <visual_capture>
    <screenshot_path>{from the TRD, or default tests/visual/__screenshots__/}</screenshot_path>
  </visual_capture>
  <instructions>
    1. Read the design documents listed above before building components
    2. Capture screenshots after implementation
    3. Include screenshot paths in your deliverables, and check them against the
       same design references before you report done
  </instructions>
</ui_context>
```

**Assembly — match the heading by TEXT, never by section number.** Authors renumber
sections; a number goes stale silently. Search the whole TRD, appendices included, for a
heading *containing* any of these three strings, first match wins in this order:

1. `Task Grounding` — the only one a TRD produced by `/create-trd` actually carries
2. `Design References`
3. `Reference Documents`

**If none matches, omit the whole `<ui_context>` element.** Do not guess a path and do not
emit an empty element.

---

## Role files

Each role reads the files below that name it in the second column. The orchestrator's half is this file; it is not read by the implementer.

| File | Read by |
|------|---------|
| `.claude/contracts/task-implementer.md` | implementer |
