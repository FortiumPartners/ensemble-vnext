<task>
  <id>BEADS-B004</id>
  <description>Add the lifecycle verbs claim, settle, phase and close-epic to beads.js (D13–D15, D17). Extract gateLine({passed, coverage, strategy, missing}) from sunstone-reqs.js qualityGate (which keeps passing 'n/a'). Move labelFromMeta from hooks/dispatch-ledger.js into hooks/lib/dispatch-ledger.js, export it and use it from both hooks. Write packages/core/hooks/beads-lifecycle.js (D12), register it in hooks.manifest.json on SubagentStop with the 5 s timeout of its siblings and a description that states the install command, and run generate-hooks-artifacts.sh so the three settings files and both command hook lists pick it up. Add its row to docs/reference/hooks.md, with a short ensemble.beads section there stating the install command. Split from BEADS-B003 for size: scaffold and lifecycle are separately verifiable. Mirror every file to .claude/, symlink new ones from packages/full/.</description>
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
  <touches>packages/core/lib/beads.js, packages/core/lib/beads.test.js, packages/core/lib/sunstone-reqs.js, .claude/lib/sunstone-reqs.js, packages/core/hooks/lib/dispatch-ledger.js, .claude/hooks/lib/dispatch-ledger.js, packages/core/hooks/dispatch-ledger.js, .claude/hooks/dispatch-ledger.js, packages/core/hooks/beads-lifecycle.js, #!/usr/bin/env node, beads-lifecycle.test.js, .claude/hooks/beads-lifecycle.js, packages/full/hooks/beads-lifecycle.js, packages/core/hooks/hooks.manifest.json, packages/core/templates/claude-directory/settings.json, packages/full/.claude/settings.json, .claude/settings.json, docs/reference/hooks.md, ensemble.beads, beads.json, beads-log.jsonl, generate-hooks-artifacts.sh, packages/core/commands/init-project.md, packages/core/commands/rebase-project.md, .claude/commands/init-project.md, .claude/commands/rebase-project.md, packages/full/commands/plugin-only/init-project.md, packages/full/commands/plugin-only/rebase-project.md, packages/core/scripts/rebase-engine.test.sh</touches>
  <reuse>- `qualityGate` in `sunstone-reqs.js` (`const fmt = (v) => (v === null ? 'n/a' : `${v}%`)` and the `Quality gate result: ${PASS|FAIL} | unit: .. | integration: .. | strategy: ..` template) is the thing `gateLine` is extracted from; keep `qualityGate`'s tests (`sunstone-reqs.test.js`) unchanged [read]. `implementState.normalizeCoverage` is called inside `qualityGate`; `gateLine` takes already-normalised coverage or normalises itself, because the `phase` verb receives raw `--coverage '<json>'`.
  - `labelFromMeta(transcriptPath)` as it stands in `packages/core/hooks/dispatch-ledger.js` (`.jsonl` suffix only, `MAX_META_BYTES = 4096` capped read, `description` sliced to 200, never throws) [read]. Move it verbatim.
  - Hook skeleton: `packages/core/hooks/dispatch-ledger.js` (`emit()` printing `{"continue": true}`, `main(hookData)` exported for tests, stdin loop in `require.main === module`, `resolveProjectRoot` from `./lib/resolve-project-root`) [read]. `usage-telemetry.js` is the precedent for a hook gated by a settings key [read: header of `packages/core/hooks/usage-telemetry.js`, requires `../lib/sunstone-mode`].
  - Hook test harness: `packages/core/hooks/dispatch-ledger.test.js` builds a temp project (`makeProject`), writes `agent-<id>.jsonl` plus `agent-<id>.meta.json`, and calls `hook.main(withRoot({...STOP_ALPHA, agent_transcript_path}, root))` [read: `describe('label from .meta.json')`]. Copy that for the two-payload cross-seam case.
  - Manifest entry shape: the existing `dispatch-ledger.js` / `SubagentStop` entry (`file, event, matcher "", order, timeout 5, registration "command", shippable true, description`) [read]. Existing SubagentStop orders are 1 (`status.js`) and 3 (`dispatch-ledger.js`); use 2 or 4.
  - Task states for `settle`: `state.tasks[ID].status` (`pending|in_progress|success|failed|blocked`) and `.phase`; `state.checkpoints[]` entries `{phase, commit, review, coverage:{unit,integration,reason}, timestamp}`; `state.strategy` [read: `### State File Schema` in `implement-trd.md` and `checkpoint()` in `implement-state.js`]. For a phase with more than one checkpoint record (a retried phase), take the last one.
  - Workflow label: `implement-phase.js` labels task agents `` `task:${id}` `` and the gate agent `gate:verify-app`; `gate.coverage` is always an object (nulls plus `reason` when the gate did not report) [read: `const opts = { label: `task:${id}``, `const gateCoverage`].</reuse>
  <replaces>- The local `labelFromMeta` and `MAX_META_BYTES` in `packages/core/hooks/dispatch-ledger.js` (and `.claude/hooks/dispatch-ledger.js`) become dead once the hook imports the lib copy. Delete them; `dispatch-ledger.test.js` exercises the label through `hook.main`, so it keeps working [read].
  - The inline `fmt` and the template string inside `qualityGate` are replaced by a `gateLine` call. Do not leave the template in two places. — DELETE it and its tests in the same change.</replaces>
  <follow>`.claude/rules` conventions for hooks: never block, always exit 0, kill switch read at call time not import time (`isDisabled()` in `dispatch-ledger.js`, comment "A kill switch latched at import is one that cannot be exercised by a test") [read]. The hook's mode-off exit is that same posture.</follow>
  <careful>- **Hook registration changes more than the TRD names.** Adding a hook registration changes the registration counts: `packages/core/scripts/rebase-engine.test.sh` lines 758 and 761 hardcode `plugin: 12 registrations, 1 prompt; merged: 11 registrations, 1 prompt` and `merged: 12 registrations, 0 prompt`, and the generated tables in `init-project.md` and `rebase-project.md` say `11 files, 12 event registrations` (core, `.claude/commands`, `packages/full/commands/plugin-only`, six files) plus `init-project.md:902` `11 hook scripts (12 event registrations)` [read]. The last hook added (usage telemetry, #246, `git show --stat 35e0a420`) changed exactly these files and bumped the `rebase-engine.test.sh` numbers by one. A new hook file also makes the count 12 files / 13 registrations. B004 says "both command hook lists"; it is six files.
  - **Settings files collide with BEADS-B002.** B002 adds `"beads": false` to the same three settings files the generator rewrites here; that is why B004 depends on B002 (a file collision, not something B004 consumes). Run the generator after B002's edit, never before.
  - **Hook cost.** It fires on every SubagentStop in every project that has the hook installed, within the 5 s manifest timeout, and spawns `br close` then `br sync` (two spawns). Give each `spawnSync` a timeout well under 5 s combined, and exit before requiring anything heavy when the mode is off (see B003 Careful on lazy requires).
  - **Parallel start of a later wave.** The claim (`br update --status in_progress`) is refused when a blocker is still open (D14, read in the crate per the TRD). A dependant that starts right after its blocker's SubagentStop races that blocker's hook close; I could not measure that gap. A refused claim is only a logged failure, so correctness holds, but expect `failures` counts in dependent waves [inferred].
  - **Resume and reconcile.** The hook closes every task agent's bead at stop, including a re-dispatch of a task whose bead was already closed (`--resume`, `--reconcile`); whether `br close` on a closed bead is an error or a no-op is unverified here, and an error would count as a failure in the readout [inferred, not run].
  - **Label source.** The ledger hook takes a label from the payload first (`hookData.label || agent_name || name || description`) and only then from `.meta.json`; the new hook reads only the meta file (D12). Probed payloads carry none of those keys [read: header of `lib/dispatch-ledger.js`], so they agree today.
  - `gateLine` defaults: `qualityGate` turns a blank strategy into `tdd` before formatting. If that default moves into `gateLine`, the beads comment will print `strategy: tdd` for an `implement.json` that lacks `strategy`, which AC-F4.2 says should be left empty. Keep the default in `qualityGate` and pass beads' `strategy` through untouched, or state the choice.
  - AC "dispatch-ledger.test.js still passes": the existing tests call `hook.main` and `lib.*`; none imports `labelFromMeta` by name (`grep labelFromMeta` finds only the hook, twice) [ran].
  - Not on this task: `implement-trd.md` edits (BEADS-B006). B004 and B005 share no file [read: compared both Touches sets], so the "parallel sessions 4A/4B" claim holds.</careful>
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

<unverified_claims>
  <claim check="Same: no br here.">Whether br close on an already-closed bead is a no-op or an error (a --resume or retry re-dispatch closes it again, BEADS-B004 grounding).</claim>
  <instruction>
    This task rests on a claim nobody verified. Check it first where you can. If it is false, stop and report — do not build on it. (br is not installed here; where a claim needs a real br, build to the TRD's stated behaviour behind the stub and record the assumption.)
  </instruction>
</unverified_claims>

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
Jest, stub br as in BEADS-B003, temp project with a scaffolded map: two SubagentStop payloads whose .meta.json say task:A and task:B, run at different moments, each produce close <id> --json then sync --flush-only --json for their own bead only (the cross-seam check from scaffold map to hook); a gate:verify-app label, no label, or an unknown task produce no spawn; mode off produces no spawn and {"continue":true}; settle reopens a task recorded failed with update <id> --status open --json and late-closes a success task the stub shows open, reporting it in lateCloses; settle --phase 1,2 and phase --phase 1,2 act on both phases' beads; phase --result PASS with coverage {unit: 87.5, integration: null} comments Quality gate result: PASS | unit: 87.5% | integration:  | strategy: tdd then closes; --result FAIL comments and does not close; qualityGate's existing tests pass unchanged; close-epic closes then syncs; no status other than open, in_progress, closed appears in any argv; dispatch-ledger.test.js still passes with labelFromMeta moved. npx jest green; vendored copies identical; generate-hooks-artifacts.sh --check (or its equivalent test) reports no drift.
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
          foundBy: "BEADS-B004",
          phase: 4,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>
