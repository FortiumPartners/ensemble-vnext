<task>
  <id>BEADS-B006</id>
  <description>Edit packages/core/commands/implement-trd.md per §3.4: new Step 3.1b (scaffold, versionError → STUCK before dispatch, noFeature → one ISSUES line, keep startedAt), the Step 3.5 claim line, Step 4.4's beads-mode save() then settle and FAIL comment over the group's phases, Step 5.1 .beads exclusion, Step 5.2 PASS comment and close, Step 9 epic close, and the readout's ISSUES lines; state that every one of these is skipped when beads.js reports enabled: false. Document beads.json and beads-log.jsonl beside the State File Schema. Keep .claude/commands/implement-trd.md in step.</description>
</task>

<context>
  <trd_file>docs/TRD/optional-beads-tracking.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>BEADS-P001, BEADS-B001, BEADS-B002, BEADS-B003, BEADS-B004, BEADS-B005</completed_tasks>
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
  <touches>packages/core/commands/implement-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd-beads-prose.test.js, .claude/, packages/full/commands/core, ../../core/commands, origin/main, implement-trd.md</touches>
  <reuse>- [read] The "Sunstone quality gate (only with `ensemble.sunstoneMetrics` on)" paragraph at the top of `### 5.1 Git Checkpoint — product code only` and the "Sunstone completion reports (only with `ensemble.sunstoneMetrics` on, not under `--chained`)" paragraph in `### 9.0 Final push` are the shape to copy: call the lib, read one JSON line, a failed call is "one ISSUES line and never blocks". Do not restate `br` argv in the command; the verbs in `.claude/lib/beads.js` (BEADS-B003/B004) own it.
  - [read] Step 3.5 appends per-task XML elements after the contract's placeholders (`<check_battery>`, `<live_evidence>`, `<discovered>`). The claim line should be one more appended element in that style, not a rewrite of the contract (`packages/core/contracts/task-delegation.md` is not a touched file).
  - [read] `packages/core/commands/implement-trd-sunstone-prose.test.js` is the test to model: it slices the command by heading (`raw.slice(raw.indexOf('### 5.1 Git Checkpoint'), raw.indexOf('### 5.2'))`, `### 5.2 Update State` to `### 5.3`, `### 9.0 Final push` to `**The held-back close.**`), collapses whitespace, and ends with a byte-identity check of the `.claude/` copy.</reuse>
  <replaces>nothing becomes unreachable; this is additive prose. In particular the mode-off line `git add -A -- . ':(exclude).trd-state'` in 5.1 must stay as written for mode off (`records-ref-writers-prose.test.js` asserts its shape, and the sunstone prose test asserts the `git commit -m "chore(phase {N}): checkpoint (...)"` line). [read] — DELETE it and its tests in the same change.</replaces>
  <follow>the two Sunstone paragraphs above for gating and the "report, never STUCK" rule; Step 3.7's `[STATUS: /implement-trd] RETURN → STUCK: <reason>` form for a STUCK reached under `--chained`.</follow>
  <careful>- [read] Existing tests slice this file by heading text, so do not rename or renumber `### 5.1`, `### 5.2`, `### 9.0`, or move `**The held-back close.**`. Put the epic close after the `closed; PR <opened|updated|skipped|failed>: …` branch, outside `audit-first-order.test.js`'s Step 9 slice expectations (`closed; PR`, `stale: the TRD changed since the audit`, `nothing to close`, `STUCK: close refused:`). Run every `implement-trd*.test.js`, `audit-first-order.test.js`, `records-ref-writers-prose.test.js` and `run-limit-reference-docs.test.js` after the edit.
  - [read] Step 4.4 never saves after the `recordResult` loop; the first `implement-state.save()` after it is the one in `### 5.2 Update State`. `beads.js settle --state <implement.json>` reads the file from disk, which at that point still holds the rows `markDispatched` wrote at Step 4.1 (`in_progress`). Read that way, `settle` would reopen every task the hook just closed. The prose must say the `recordResult` results and `cycle_position` are saved before `settle` runs. See finding BEADS-B006 (persist-before-settle).
  - [read] `/implement-trd` batches adjacent phases into one `Workflow`, one gate and one checkpoint (`### 4.0 Dispatch by PHASE GROUP`); `### 4.2` passes `phase: N` and `### 5.2` calls `checkpoint(state, Number(process.argv[2]), …)`. The command text never says which `N` a group's checkpoint carries. `settle --phase <N>`, `phase --phase <N>` and D16's "each phase with a checkpoint" are all single-phase, so a group needs one `settle`/`phase` call per phase bead, with the one checkpoint's coverage, and the prose has to say so. See finding BEADS-B006 (phase groups).
  - [read] "Failures since the run start" has no defined source: `state.run_started_at` is set only in `### 3.6` step 1's mutation, and 3.6 is skipped entirely by `--no-verify`. State where `--since` comes from (for example a timestamp taken at Step 3.1b) in the prose. See finding BEADS-B006 (`--since`).
  - [read] Step 3.1b runs on every start: fresh (no `implement.json` yet; Step 3.6 creates it, so the catch-up has nothing to read), `--resume`, `--reconcile`, and the nested `--reconcile --chained` fix run that `/audit-build` starts (`Step 7.3` and the lock note in 1.5). `--reconcile` reopens tasks in `implement.json` but their beads stay closed; only the claim line reopens them when they are re-dispatched, and the hook recloses. The `--resume --verify` path skips 3.6 through Step 7 but not Step 3.1; say whether 3.1b runs there. A `versionError` STUCK under `--chained` ends with the RETURN line, no banner, and `### 9.1`'s records write still runs first.
  - [read] Retry branch of 4.4 re-dispatches the whole phase through 4.1, including tasks that already succeeded and whose beads are closed. [inferred] the claim line then reopens them and the hook recloses, moving `closed_at` to the retry's finish; each failed attempt also gets its own FAIL comment on the phase bead.
  - [read] D19's `':(exclude).beads'` keeps `.beads/` out of the checkpoint commit, but `.beads/` stays untracked (`br init`'s own ignore covers only the database files, per the TRD). `/ship-build`'s readout lists every `git status --porcelain` change outside the state directory as an ISSUES line, and Step 1.3.3 asks for a clean working directory on the next start. [inferred] both will see `?? .beads/` in every beads-mode feature.
  - [inferred] The claim and the stop hook's close are separate processes. If the workflow returns before the last stop hook finishes, `settle` can see an open bead for a task whose close is in flight and report a false late close. Not established either way; BEADS-T002 would show it.
  - [read] `docs/reference/implement-trd.md` carries step tables (§5.1 "`git add -A`, then `git commit …`", §9 push) that describe the command; it is not in the TRD's file list. Leave it to `/audit-docs` unless the owner wants it edited here.
  - Collisions: no other task in this TRD touches `implement-trd.md`. BEADS-B004 (`docs/reference/hooks.md`, manifest) and BEADS-B005 (`create-trd.md`, `plan.md`) are disjoint, so B006 can share a wave with B005 once its own dependency is met.</careful>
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
  <claim check="br is not installed on this machine (which br prints nothing), so it cannot be run here.">br 0.6.0 behaviours this design leans on were read in the crate source (downloaded from crates.io 2026-12-03, beads_rust-0.6.0.crate), not run: close takes no time argument; update --status open on a closed bead clears closed_at (update.rs:1822-1824); claiming a bead with an open blocker is refused (update.rs:1266-1272); closing a bead with an open blocks blocker is refused without --force (close.rs:1088-1110); --version prints br 0.6.0; init with no prefix derives one from the directory name; writers wait on a write lock.</claim>
  <claim check="Same: no br here, and no verifier read that source path.">That br dep add on an edge that already exists is a no-op or a recognisable refusal (formats-beads.md §1.1 says no-op; the source path was not read).</claim>
  <claim check="Same: no br here.">That br list --all --limit 0 --json entries carry labels and status, which D8's label backfill and D13/D16's "not closed" test both read.</claim>
  <claim check="Same: no br here.">Whether br close on an already-closed bead is a no-op or an error (a --resume or retry re-dispatch closes it again, BEADS-B004 grounding).</claim>
  <claim check="No br here, and config::lock_timeout_from_layer was not read.">br's default write-lock wait versus the hook's 5 s timeout in a wide parallel wave (TR1). A verifier raised this as a risk to close-at-return. D12 now states the spawn budget and the late-close fallback, but the number itself is still unknown.</claim>
  <claim check="No verifier re-measured it; it needs instrumentation of a live session.">The .meta.json is created after the SubagentStart hook row in every case: measured 31 of 31 (17 to 226 ms later) in the sibling worktrees' ledgers on 2026-12-03; whether Claude Code writes it only after the start hook returns was not established.</claim>
  <claim check="Live timing; not reachable without br and a headless build.">Whether settle can see a task's bead still open while its stop-hook close is in flight (the workflow returning before the last hook finishes), which would report a false late close.</claim>
  <claim check="This audit did not re-fetch Sunstone.">Sunstone source read at c9a147fe (shallow, read-only fetch into a scratch directory): extractTitle, extractSummary, clampTitle, buildReferencesBlock, the Full title: rule and the scaffold-plan fixture's key order. Not read: estimate-actual.js, trd-cli.js counts and status, workstream-status.js, so the PRD's CNV-1 (for those files), CNV-2 and CNV-8 remain open.</claim>
  <claim check="This machine's Rust toolchain is broken (PRD R3).">CNV-7 from the PRD: cargo install beads_rust --version 0.6.0 --locked succeeds on a working toolchain.</claim>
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
A prompt-surface Jest test (implement-trd-beads-prose.test.js, modelled on implement-trd-sunstone-prose.test.js): Step 3.1b calls beads.js scaffold and ends STUCK on versionError before Step 3.6; Step 3.5 adds the claim line only in beads mode; Step 4.4 saves implement.json before settle in beads mode, and settle and the FAIL phase call name the group's phases; Step 5.1 carries ':(exclude).beads' only in beads mode; Step 5.2 calls phase --result PASS after save; Step 9 calls close-epic after the held-back close and not under --chained; the readout names beads-log.jsonl and takes --since from the scaffold's startedAt; the prose says no br call is made with the mode off. Vendored copy identical.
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
          foundBy: "BEADS-B006",
          phase: 5,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>
