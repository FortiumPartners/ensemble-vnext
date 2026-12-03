<task>
  <id>BEADS-B005</id>
  <description>Estimates in beads mode only (D18): add the §3.5 section to packages/core/contracts/trd-authoring.md; make packages/core/workflows/create-trd.js append BEADS MODE: on to the author prompt only when args.beads === true; in packages/core/commands/create-trd.md, resolve and pass beads to the Workflow call and reword line 84 and the line-837 checklist item so they govern the execution plan and name the beads-mode task-row exception; in packages/core/commands/plan.md, pass beads to 5b's Workflow(create-trd) and add the conditional rule beside 5a's Master Task List template; add the beads-mode sentence to create-trd.md's Fallback. paragraph; reword packages/full/agents-lib/technical-architect.md lines 162 and 186 the same way. Keep .claude/ copies in step; bring .claude/agents/technical-architect.md in step with scaffold-project.sh --refresh, not cp (D18).</description>
</task>

<context>
  <trd_file>docs/TRD/optional-beads-tracking.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>BEADS-P001, BEADS-B001, BEADS-B002, BEADS-B003</completed_tasks>
  <working_directory>/private/tmp/ensemble-vnext-feature-140-optional-beads-tracking (a git worktree on branch feature/140-optional-beads-tracking; work only here; do not commit — the orchestrator commits at the phase checkpoint)</working_directory>
</context>

<grounding>
  <evidence_key>
    [ran]      Someone executed this and read the output. Trust it most.
    [read]     Someone opened the file and verified the claim. Trust it.
    [inferred] Deduced, not checked. VERIFY IT BEFORE YOU RELY ON IT.
               If it turns out to be wrong, say so in your deliverables —
               the next task's grounding is probably wrong the same way.
  </evidence_key>
  <touches>packages/core/contracts/trd-authoring.md, .claude/contracts/trd-authoring.md, packages/full/contracts, ../core/contracts, packages/core/workflows/create-trd.js, .claude/workflows/create-trd.js, packages/full/workflows, ls -la packages/full, packages/core/workflows/create-trd.test.js, packages/core/commands/create-trd.md, .claude/commands/create-trd.md, packages/core/commands/plan.md, .claude/commands/plan.md, packages/full/agents-lib/technical-architect.md, .claude/agents/technical-architect.md, packages/core/commands/create-trd-design-prose.test.js</touches>
  <reuse>- The `DESIGN` splice in `create-trd.js` (`const DESIGN = a.design && Array.isArray(...) ? `\nDESIGN SOURCE: ...` : ''`, spliced into `SOURCES`) is the exact pattern for `BEADS MODE: on` ("a design is plain optional input, spliced in only when set: without args.design the prompt is unchanged") [read]. `SOURCES` reaches both the Author and the Ground stage prompts, so a BEADS line placed there also reaches the grounding agents; put it in the author prompt only (the `You are the technical-architect authoring...` template near `label: 'author:technical-architect'`) if grounding must not see it.
  - Test pattern: `create-trd.test.js` already asserts `expect(call(agent, 'author:technical-architect').prompt).not.toContain('DESIGN SOURCE')` (lines near 632 and 637) and uses `runWorkflow`, `makeAgentStub` from `./test-harness`; add the `beads` cases beside them [read].
  - Prose test pattern: `packages/core/commands/create-trd-design-prose.test.js`, `plan-design-prose.test.js` [read: file names; not opened].
  - The contract placement: `trd-authoring.md` has `### Section 5: Master Task List` (line 297) and the template `## 4. Master Task List` (line 302) [read]; the new section sits there. The author reads only this file (`MANDATE` in `create-trd.js`: "Read .claude/contracts/trd-authoring.md first ... Do NOT read .claude/commands/create-trd.md") [read], which is why the rule must live in the contract.
  - `beads.js enabled` (B003) as the single resolver; do not read `ensemble.beads` in prose.</reuse>
  <replaces>nothing is deleted; four unscoped sentences are reworded, none removed: `create-trd.md:84` ("**IMPORTANT**: Execution plans contain NO timing estimates or duration predictions.") [read], `create-trd.md:837` ("- [ ] No timing estimates in execution plan") [read], `technical-architect.md:162` ("Include NO timing estimates - plans show dependency order only") and `:186` ("No timing estimates in execution plan (dependency order only)") [read]. Lines 84, 837 and 186 already say "execution plan"; line 162 does not, and is the one that would contradict the contract in beads mode. `spec-planner.md:150,228` carry the same rule but spec-planner is not referenced by `create-trd.md`, `plan.md` or `create-trd.js` (0 matches each) [ran: `grep -c`], so leaving it is correct (OQ-T6). — DELETE it and its tests in the same change.</replaces>
  <follow>`packages/core/commands/plan.md` Step 5b (`#### Author and ground: Workflow(create-trd)`, args block `prd, trd, feature, design, project, grounding_dir`) and `create-trd.md` `## Execution: the workflow is the orchestrator` (same args block) are the two `Workflow({ name: "create-trd", args: {...} })` call sites; add `beads: true|false` to both with a comment in the style of the `design:` line ("only with --design") [read]. `plan.md` 5a's light-TRD template ends at `## Master Task List` / `## Task Grounding` inside one fenced block [read: lines ~726-760].</follow>
  <careful>- **The vendored agent copy cannot be byte-identical.** `diff packages/full/agents-lib/technical-architect.md .claude/agents/technical-architect.md` shows the vendored file carries an extra generated `ENSEMBLE:SKILLS:BEGIN ... END` block ("generated by scaffold-project.sh; edits are overwritten") [ran]. "Keep `.claude/` copies in step" must be done by re-running the scaffold refresh for that agent (`copy_agents`, `normhash` strips the preload), not by `cp`, which would delete the block. The acceptance line "Vendored copies identical" is true for the contract, workflow and two commands only. `packages/core/agents/agent-validation.test.js` reads `packages/full/agents-lib/*.md` (`AGENTS_DIR`) and must still pass [read].
  - **The no-workflow fallback.** `create-trd.md` has a `**Fallback.**` paragraph (`If the workflow is unavailable, run the stages below directly`) [read]; only `create-trd.js` appends `BEADS MODE: on`. The fallback author prompt would get no beads line unless the command prose says to add it. One sentence in the fallback paragraph covers it.
  - **Other task-row writers.** `/amend` and `/refine-trd` also write Master Task List rows; the PRD's AC-F5.1 names only `/create-trd` and `/plan`, so those rows get no estimate (and `estimate-actual`'s `withoutEstimate` would count them). Out of scope as written; named so the audit does not read it as a miss.
  - `create-trd.js` line ~751 ("This is NOT a timing estimate -- never predict minutes or hours; judge the text, not a clock") belongs to the sizing-stage prompt about splitting long tasks. It forbids that stage from predicting time, which is still right in beads mode; leave it.
  - Collisions: no other task names these files; BEADS-B004 (parallel) touches `.claude/commands/init-project.md` and `rebase-project.md` through the generator, which this task does not touch [read]. BEADS-T001 consumes the output, hence its edge.
  - The mode must be resolved once and passed as a boolean: `args.beads === true` only (D18). `readArgs(args)` in `create-trd.js` accepts a JSON string or an object [read: `const a = readArgs(args)`], so a stringified `"true"` must not enable it.</careful>
  <instruction>
    This grounding was established by reading the codebase during TRD authoring.
    Treat it as findings you already own, not as suggestions:
    - Do NOT reimplement anything named in <reuse>. Import and use it. If it genuinely does not fit, say so in your deliverables and explain why.
    - If <replaces> names something, DELETE it and its tests in the same change.
    - <follow> names an existing pattern in this repository. Match it.
    - Weigh each line by its evidence marker. An [inferred] claim must be checked first.
    - If the grounding turns out to be wrong or stale, report the discrepancy in your deliverables.
  </instruction>
</grounding>

<decision>
The TRD's ## Decision section (1.2 Key Technical Decisions) — the approach chosen for this change as a whole. It is NOT prior art: it may describe behaviour the task next to yours is creating. Follow it as a constraint; if your task would contradict it, stop and report.

READ IT NOW, before writing code: the table under "### 1.2 Key Technical Decisions" in docs/TRD/optional-beads-tracking.md (decisions D1-D20). Your task's Serves column names the decisions that bind it most directly; all of them bind.
</decision>

<scope_discipline>
  <instruction>
    Implement what the task asks for. Do NOT add delivery machinery — feature flags, rollout phases, migration scaffolding, guard infrastructure, eval gates, config toggles — unless the task or the TRD explicitly calls for it and names the objective it serves. If you believe such machinery is genuinely needed, report it as a finding; do not build it.
  </instruction>
</scope_discipline>

<scope_boundaries>
  <non_goals>
## 8. Non-Goals (Scope Boundaries)

The following are explicitly out of scope per the PRD. Implementation agents MUST reject
requests that fall into these categories.

| PRD ID | Non-Goal | Rationale |
|--------|----------|-----------|
| NG1 | Driving the build from beads: beads as the source of truth, scheduling from the store, or running Sunstone's `ensemble-beads-build` / `ensemble-beads-build-wave` skills here | Roadmap fence: beads mirror the TRD; the TRD and `implement.json` stay authoritative |
| NG2 | Hour estimates on TRD tasks outside beads mode | Roadmap fence, owner's words |
| NG3 | Any change to what is written when `ensemble.beads` is off | Roadmap fence |
| NG4 | Modifying, pushing to or opening anything on Sunstone-Partners/ensemble | Roadmap fence; CLAUDE.md "Baseline Reference" |
| NG5 | Building any other sunstone-metrics item | Session brief: item 14 only (items 1, 2, 4 and 12 are consumed as merged, not built) |
| NG6 | Replacing our own records with the store | Roadmap fence |
| NG7 | Any hosted dashboard or metrics service | Roadmap fence |
| NG8 | Installing `br` automatically | Roadmap item 14: check and stop with the install command |
| NG9 | Sunstone's synthesized test beads (`[trd:<slug>:task:<ID>-TEST-S<k>]`) | Not in item 14; `synthesizedTests` is always `[]` |
| NG10 | Sunstone's PR-format story beads | Not in item 14; our TRDs group by Phase |
| NG11 | Sunstone's TRD checkbox sync at epic closure | Not in item 14; our TRDs have no checkbox lines |
| NG12 | The `context-read:` and `blocked:missing-references` comments, epic `req-verified:` tokens, and stale inter-phase edge removal | Not in item 14's lifecycle list; requirement status is item 12's, from our own records |
| NG13 | Propagating a task's changed text to its existing bead, or deleting beads for removed tasks | Sunstone's scaffold does neither |
| NG14 | Setting `br`'s `priority`, `external_ref` or `estimated_minutes` fields | Sunstone sets none of them |
| NG15 | Sunstone's "flag 8h+ tasks for breakdown" rule | Not asked for |
| NG16 | Installing or integrating `bv` (beads_viewer) | Not in item 14 |
| NG17 | Editing the owner-governed rule files (constitution.md, stack.md, verification.md, ship.md, design.md) | Roadmap fence (PRD OQ-13 stays the owner's) |
  </non_goals>
  <instruction>
    If the task requirements or your implementation approach would address any non-goal item, STOP and report the scope conflict.
  </instruction>
</scope_boundaries>

<objective>
Prompt-surface Jest tests: the contract states the rule and its BEADS MODE: on condition; create-trd.js run through the workflow test harness with beads: true puts BEADS MODE: on in the author prompt and with beads absent or false does not; create-trd.md and plan.md call beads.js enabled and pass beads; create-trd.md's two lines and the agent's two lines still forbid timing in the execution plan and no longer forbid a beads-mode task estimate; with the mode off, no text instructs an estimate; the Fallback. paragraph names BEADS MODE: on. The contract, workflow and two command copies are byte-identical to their sources; .claude/agents/technical-architect.md equals its source apart from the generated ENSEMBLE:SKILLS block (still present), and agent-validation.test.js passes.
</objective>

<skills>
  <matched>jest</matched>
  <instruction>
    You MUST invoke each listed skill using the Skill tool BEFORE writing code (if a listed skill is not available, say so). In your deliverables report SKILLS_USED and RULES_APPLIED (1-2 concrete rules per skill).
  </instruction>
</skills>

<strategy_instructions>
Strategy is: tdd — write the failing test and the minimal fix within this task; do not add beyond what the test requires, and do not refactor. NOTE: no separate RED stage runs before you; write the failing test yourself, in this same task, before the fix.
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths (and every file deleted, separately, as filesDeleted)
3. Tests written
4. Brief outcome summary
5. Anything deleted under <replaces>, named explicitly — or a statement that <replaces> was empty
6. Any [inferred] grounding you checked, and what you found
7. Scope compliance confirmation (no non-goal work performed)
8. Skills used and rules applied
</deliverables>

<check_battery>
  <unit>npx jest {paths this task touches that Jest can run}</unit>
  <shell>shellcheck {changed .sh files, if any}; bats {changed *.test.sh files, if any}</shell>
  <!-- typecheck and lint are empty for this project. Do not invent commands for them. -->
  <instruction>
    Run the commands above against files you changed. On failure, debug it yourself (5 Whys, fix, re-run) before returning — do NOT return status "failed" on the first red run. Only report "failed" if the battery is still red after you've genuinely tried to fix it. No separate debugging agent is spawned for this task.

    NEVER run a live, model-spending check — anything that starts `claude` sessions, e.g. `test/smoke/run-smoke.sh` or `claude -p`. If a check would need one, report it "not run"; do not start it, wait on it, or poll it.
  </instruction>
</check_battery>

<discovered>
  <instruction>
    If you find work this task does not cover -- a bug outside your scope, grounding that is stale, a gap nobody planned for -- RECORD it and carry on with your own task. Do not fix it, do not expand your scope, and do not spawn an agent for it:

      node -e 'require("./.claude/lib/discovered").record(
        ".trd-state/optional-beads-tracking", {
          kind: "bug",            // bug | scope-conflict | stale-grounding | gap | risk
          foundBy: "BEADS-B005",
          phase: 4,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>

<retry_note attempt="2">
Your previous attempt at this task is ALREADY ON DISK (all its files are changed and its own tests pass). Do not redo it. One defect failed the phase gate:

`packages/core/lib/fix-template.test.js` > "the /plan TRD template the fill actually SUBSTITUTED — no placeholder angle bracket remains" now receives `["<N>"]`. Cause: the beads-mode paragraph you added to `packages/core/commands/plan.md` (around line 743, inside the TRD template block) writes the estimate placeholder as ` (<N>h)`. That test treats any `<...>` left in the template as an unfilled placeholder.

Fix: write that placeholder without angle brackets (for example `(Nh)` or a concrete example such as `(2h)`), keeping the rule's meaning; make sure no `create-trd-beads-prose.test.js` assertion you wrote depends on the old spelling. Re-copy `.claude/commands/plan.md` so it is byte-identical to its source. Then run `npx jest packages/core/lib/fix-template.test.js packages/core/commands/create-trd-beads-prose.test.js packages/core/workflows/create-trd.test.js` and confirm green. Return filesChanged for this attempt.
</retry_note>
