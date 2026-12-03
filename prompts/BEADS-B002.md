<task>
  <id>BEADS-B002</id>
  <description>Add "beads": false to ensemble in packages/core/templates/claude-directory/settings.json and packages/full/.claude/settings.json (not this repository's .claude/settings.json, D4), and ensemble.setdefault("beads", False) beside sunstoneMetrics in stamp_ensemble_version() of packages/core/scripts/scaffold-project.sh.</description>
</task>

<context>
  <trd_file>docs/TRD/optional-beads-tracking.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>BEADS-P001</completed_tasks>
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
  <touches>packages/core/templates/claude-directory/settings.json, packages/full/.claude/settings.json, packages/core/scripts/scaffold-project.sh, packages/core/lib/sunstone-mode.test.js, packages/core/scripts/scaffold-project.test.sh, packages/core/scripts/rebase-engine.test.sh</touches>
  <reuse>the item-4 pattern for `sunstoneMetrics`, all at `origin/main`: in `stamp_ensemble_version()` of `scaffold-project.sh` the line `ensemble.setdefault("sunstoneMetrics", False)` (~line 1804) with its comment block above it; the BATS case `@test "sunstoneMetrics: scaffold stamps false; an owner's true survives --refresh; an absent key gains false"` in `scaffold-project.test.sh` (~line 3038); the rebase case `@test "sunstoneMetrics: absent before a rebase reads false after; an owner's true survives"` in `rebase-engine.test.sh` (~line 704, uses `_make_target`, `_edit`, `_rebase`, `_sget`); and the `describe('template settings')` `test.each` over the two template files in `packages/core/lib/sunstone-mode.test.js` (~line 26). `--stamp-version` (the rebase path) and `--refresh` and the first scaffold all call the same `stamp_ensemble_version`, so one `setdefault` covers all three. [read]</reuse>
  <replaces>nothing. — DELETE it and its tests in the same change.</replaces>
  <follow>the two template files are byte-identical regular files, not symlinks (same git blob 7cb10a34 at `origin/main`), and `sunstoneMetrics` is the LAST key of their `ensemble` object, so adding `"beads": false` means adding a comma to that line; keep them identical. [read]</follow>
  <careful>(1) **The repository's own `.claude/settings.json` does not carry `sunstoneMetrics` at `origin/main`** [read: its `ensemble` block has `publishArtifacts`, `openPullRequest: "auto"`, `records`, `version: "4.17.7"`, `refreshed_at`, `rebased_at`, `previous_version` and no `sunstoneMetrics` or `verificationRunLimit`]; item 4 added the key to the two templates and to `scaffold-project.sh` only. So "exactly item 4's pattern" does not cover this file, and AC-F1.1 names only the two templates. It is a stamped runtime copy; a `--refresh` of this repo would add the key anyway. Adding it by hand is harmless but is a third edit nobody asked for in AC-F1.1. [Resolved in v1.0.1: D4 and the task row no longer edit it.] (2) The same three settings files are also rewritten by `packages/core/scripts/generate-hooks-artifacts.sh` (it replaces only the `hooks` key; `SETTINGS_TEMPLATE` lists the template, `.claude/settings.json` and `packages/full/.claude/settings.json`), which BEADS-B004 runs; that file-level overlap is why BEADS-B004 is declared after this task. (3) A fresh-scaffold BATS case passes even if a template lacks the key, because `stamp_ensemble_version` backfills it; so only a Jest `template settings` check proves AC-F1.1's "present with the value false in both template settings files". [Resolved in v1.0.1: the acceptance now has that check.] (4) The merge in BEADS-P001 changes all of these files (+22/+25/+25 lines), so edit after it. (5) No other task writes `scaffold-project.sh`, its test or `rebase-engine.test.sh`.</careful>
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
A Jest template-settings check, modelled on the describe('template settings') test.each in sunstone-mode.test.js: both template files carry ensemble.beads === false. A BATS case in scaffold-project.test.sh, modelled on the sunstoneMetrics case: a fresh scaffold stamps False; an owner's True survives --refresh; a removed key comes back as False; the existing sunstoneMetrics case still passes.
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
          foundBy: "BEADS-B002",
          phase: 2,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>
