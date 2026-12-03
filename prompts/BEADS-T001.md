<task>
  <id>BEADS-T001</id>
  <description>[LIVE] Headless /plan in a fixtures slot (verification.md "fixtures"), twice: once with ensemble.beads: true and once with it false, on the same small change request. Record both written TRDs and the slot settings as evidence under .trd-state/<feature>/evidence/live/BEADS-T001/ and list them in live-manifest.jsonl. Needs no br.</description>
</task>

<context>
  <trd_file>docs/TRD/optional-beads-tracking.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>BEADS-P001, BEADS-B001, BEADS-B002, BEADS-B003, BEADS-B004, BEADS-B005, BEADS-B006</completed_tasks>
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
  <touches>.trd-state/optional-beads-tracking/evidence/live/BEADS-T001/, settings.json, .trd-state/optional-beads-tracking/evidence/live/work/slot-<n>, verification.md, .trd-state/optional-beads-tracking/evidence/live-manifest.jsonl</touches>
  <reuse>- [read] `test/smoke/lib/project.sh` `smoke_scaffold_project <dir>` (runs `scaffold-project.sh --plugin-dir packages/full --force`, then writes minimal `constitution.md` and `stack.md`) and `smoke_claude <prompt> <secs> <project_dir> <session_file>` (the `--setting-sources project` headless call). Do not hand-roll the `claude` invocation.
  - [read] `node .claude/lib/live-evidence.js record --state-dir .trd-state/optional-beads-tracking --task BEADS-T001 --artifact <path> --covers <comma-separated existing source files> --shows "<one line>" --environment fixtures`. It appends to `<stateDir>/evidence/live-manifest.jsonl` (`manifestPath` in `packages/core/lib/live-evidence.js`) and rejects an empty `--covers` or a covered path that does not exist. The TRD's bare "list them in `live-manifest.jsonl`" means this call, not a hand-written line.
  - [inferred] To check "every Description cell ends with `(<N>h)`" use `parseTrd` on each written TRD and Sunstone's estimate pattern as ported in BEADS-B001's `beads-plan.js`, not by eye.</reuse>
  <replaces>none. — DELETE it and its tests in the same change.</replaces>
  <follow>the fixtures-slot recipe in `verification.md` §1a (create with `scaffold-project.sh --plugin-dir packages/full <slot>`, accept the folder-trust prompt once in tmux, `rm -rf` the slot afterwards). [read]</follow>
  <careful>- [read] `/plan` sizes the request first. `trivial` and `small` take `### 5a. Light TRD`, which the main agent fills from the template (`| Task ID | Description | Serves | Dependencies | Acceptance Criteria |`); only `medium` takes 5b's `Workflow(create-trd)`, the path D18 edits `create-trd.js` for. A "small change request" therefore proves the 5a conditional rule and does not exercise `args.beads` reaching the author prompt. See finding BEADS-T001 (path coverage).
  - [read] `/plan` without `--implement` stops after writing the TRD; do not pass `--implement` (it would start a build). `/plan` Step 1.1 can reject an over-large request and Step 3 can route to a PRD, so pick a request that is plainly one small change in code the slot actually contains (a bare scaffold has none).
  - [read] Step 3.5's `<check_battery>` and `task-delegation.md` ("When a check fails") tell an implementer never to start `claude` sessions. This task's deliverable is two headless `claude` sessions. See finding BEADS-T001 (conflicts with the check-battery rule).
  - [read] `ensemble.beads` is set by editing the slot's own `.claude/settings.json`; `beads.js enabled` is the only `br`-free verb `/plan` calls, so the task needs no `br`, as the TRD says.
  - [read] BEADS-T001 and BEADS-T002 both append to the same `live-manifest.jsonl` (see T002's block); name that if they are ever run in one wave.</careful>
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
With the mode on, every Master Task List Description cell in the written TRD ends with (<N>h) matching Sunstone's estimate pattern, once; with it off, no cell carries an hour figure. Both TRDs and the settings used are in the evidence manifest.
</objective>

<skills>
  <matched>none</matched>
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

<live_evidence>
  <instruction>
    Bring the environment to the CURRENT code before you capture anything: run the fast refresh §2 of the copy `node .claude/lib/owner-rules.js path verification.md` prints declares for the environment you are using (fixtures: packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>). Save each artifact under `.trd-state/optional-beads-tracking/evidence/live/BEADS-T001/`, then record each one:

      node .claude/lib/live-evidence.js record --state-dir .trd-state/optional-beads-tracking \
        --task BEADS-T001 --artifact <path to the artifact> \
        --covers <comma-separated source files whose behaviour this artifact exercises> \
        --shows "<what it proves, one line>" --environment <name from verification.md §1>

    --covers must name every source file the artifact depends on. record rejects an artifact that is not a file, an empty --covers, or a covered path that does not exist; fix the call, do not skip it.
  </instruction>
</live_evidence>

<discovered>
  <instruction>
    If you find work this task does not cover -- a bug outside your scope, grounding that is stale, a gap nobody planned for -- RECORD it and carry on with your own task. Do not fix it, do not expand your scope, and do not spawn an agent for it:

      node -e 'require("./.claude/lib/discovered").record(
        ".trd-state/optional-beads-tracking", {
          kind: "bug",            // bug | scope-conflict | stale-grounding | gap | risk
          foundBy: "BEADS-T001",
          phase: 6,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>

<live_override>
This task is itself [LIVE]: it exists to run two headless `/plan` sessions in the `fixtures` environment of `.claude/rules/verification.md` (a model-spending run that environment authorizes). The "NEVER run a live check" line in <check_battery> applies to incidental checks, NOT to this task's own two runs, which you MUST perform.

How: create two fixture slots exactly as verification.md §1a says (`packages/core/scripts/scaffold-project.sh --plugin-dir packages/full .trd-state/optional-beads-tracking/evidence/live/work/slot-<n>`, n = 1 and 2; accept the folder-trust prompt once per slot as described there). In slot 1 set `ensemble.beads: true` in `.claude/settings.json`; in slot 2 set it `false`. Put the same small change request into each (a tiny, self-contained change, e.g. add a `--json` flag to a small CLI script you create in the slot; commit the slot's starting files so `/plan` has a repo). Run headless `/plan "<request>"` in each with the pattern in `test/smoke/lib/project.sh` (`claude --print --plugin-dir packages/full --setting-sources project --permission-mode bypassPermissions`, run from the slot), in the background with a timeout of at least 30 minutes, waited on with Monitor. Do NOT pass --implement. Then check each written TRD (docs/TRD/*.md in the slot): with beads on, every Master Task List Description cell ends with `(<N>h)` once; with it off, no cell carries an hour figure. Save both TRDs and both settings files under `.trd-state/optional-beads-tracking/evidence/live/BEADS-T001/` and record each with live-evidence.js as <live_evidence> says (--environment fixtures). If /plan on the small request decides the work needs no TRD at all, choose a request that yields a TRD with at least two tasks and rerun. Report the observed result for both runs plainly; a run whose output does not meet the criterion is status "failed" with the evidence, never a pass.
</live_override>
