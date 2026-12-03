<task>
  <id>BEADS-B003</id>
  <description>Write packages/core/lib/beads.js: beadsEnabled(root); the br runner and failure log (D10); the version gate (D9); the id map read/write (D11: extract and export featureDir(projectRoot) from ledgerPath() in hooks/lib/dispatch-ledger.js, make ledgerPath() and run-trace-writer.js featureOf() call it, and handle the no-feature case); and the CLI verbs enabled, scaffold (D8, including br init, label backfill, the D16 catch-up and startedAt) and failures. Mirror to .claude/lib/, symlink from packages/full/lib/.</description>
</task>

<context>
  <trd_file>docs/TRD/optional-beads-tracking.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>BEADS-P001, BEADS-B001, BEADS-B002</completed_tasks>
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
  <touches>packages/core/lib/beads.js, packages/core/lib/beads.test.js, packages/core/hooks/lib/dispatch-ledger.js, .claude/hooks/lib/dispatch-ledger.js, packages/core/hooks/dispatch-ledger.test.js, .claude/lib/beads.js, packages/full/lib/beads.js, ../../core/lib/beads.js, origin/main, beads*.js, packages/core/lib</touches>
  <reuse>- `deriveSlug(trdPath)` in `packages/core/lib/sunstone-reqs.js` (exported; lowercases, `[^a-z0-9]+` to `-`, trims) [read]. Do not re-slugify.
  - `parseTrd(markdown, {path})` in `packages/core/lib/trd-parser.js` returns `{tasks, phases, grounding, deferred, warnings, ...}`; a task is `{id, description, serves, skills, dependencies, acceptance, phase, live}` and `phases` is a plain object `{N: name|null}` [read: `tasks.push({ id, description, ...` in `parseMasterTaskList`]. `scaffold` calls it, then `buildPlan` from B001.
  - `implementState.load(file)` and `implementState.normalizeCoverage(raw)` in `packages/core/lib/implement-state.js` (`module.exports` lists both) [read]. `load` falls back to the records ref on ENOENT; `normalizeCoverage` returns `{unit, integration, reason}` with nulls for a bad figure.
  - `buildGraph(tasks, grounding)` in `packages/core/lib/task-graph.js` returns `waves` (Kahn levels, blockers first) [read: `const waves = []`, "Every task in waves[i] has all blockers in waves[0..i-1]"]. Use it for the D16 "close in dependency order, blockers first" instead of writing a second topological sort. It also adds file-ownership edges, so pass `grounding = {}` to get declared dependencies only.
  - Atomic write: copy the per-writer temp-name form of `save()` in `implement-state.js`: `` `${filePath}.tmp.${process.pid}.${Date.now()}` `` then `renameSync` [read]. That name also matches `TMP_FILE_RE = /\.tmp\.\d+\.\d+$/` in `record-ref.js`, so a leftover temp file is skipped when records are written to the ref [read]. `sunstone-mode.js` `writeAtomic` is NOT reusable: its `gate()` refuses anything outside `<root>/.ensemble/` and checks `sunstoneMetrics` [read].
  - Append-only log line pattern: `appendEvent` in `hooks/lib/dispatch-ledger.js` (one `appendFileSync` per line, under `MAX_LINE_BYTES` 2048 so concurrent O_APPEND writes from parallel hook processes do not interleave, `rotateIfLarge`) [read]. `beads-log.jsonl` is written by many hook processes at once, so keep each line under that bound.
  - Settings read: mirror `readSunstoneSetting` / `sunstoneEnabled` in `sunstone-mode.js` (literal `=== true` only) [read]; do not call it with a key argument (D3).
  - `br` runner: `spawnSync(cmd, args, {...})` with an argument array is the house form (`record-files.js` `run`, `custody.js`) [read]. `record-files.js` `run` has no `timeout` option, so write the runner here rather than reuse it.
  - Lazy cross-tree require, already done twice: `require('../hooks/lib/dispatch-ledger')` inside `implement-state.js` `ledgerTimes` and `run-trace-writer.js` `featureOf` [read].</reuse>
  <replaces>nothing is made unreachable; the verbs are new. One refactor is implied: once the feature-directory rule is extracted from `ledgerPath()`, `ledgerPath` must call the extracted function, and `run-trace-writer.js` `featureOf(root)` (which re-derives the same thing as `path.basename(path.dirname(ledgerPath(root)))` when the base name is `dispatch.jsonl`) can call it too [read]. Delete no tests; add one for the extracted function. — DELETE it and its tests in the same change.</replaces>
  <follow>- `packages/core/lib/sunstone-mode.js` bottom (`require.main === module`, `--root`, usage exit 2) and `sunstone-reqs.js` `VERBS` / `main` (one JSON line on stdout, `{enabled:false}` when off, `usageError` exit 2) for CLI shape [read]. Note `sunstone-mode.js enabled` prints text (`sunstoneMetrics: on`), `beads.js enabled` is specified to print JSON; implement-trd.md has no existing caller of `sunstone-mode.js enabled` to copy (only `sunstone-reqs.js gate` at the Step 5 checkpoint, line 1451) [read].
  - Test shape: a stub `br` executable on `PATH` that records argv has no precedent I found in `packages/core` tests [inferred from a grep for `PATH` stubbing, not exhaustive]; `dispatch-ledger.test.js` `makeProject()` is the temp-project fixture to copy [read].</follow>
  <careful>- **The shared rule is not an export yet.** B003 says to share "`ledgerPath()`'s `current.json` rule ... by exporting it there". `ledgerPath` is already exported and returns the dispatch FILE path (`<stateDir>/<feature>/dispatch.jsonl`, or `<stateDir>/_dispatch.jsonl` when `current.json` is absent or its `trd` is unusable); the feature-name rule (basename, strip `.md`, reject `.`, `..`, `/`, `\`) is inline inside it [read: `function ledgerPath`]. Extract it (for example `featureDir(projectRoot)` returning the directory or null), do not call `dirname(ledgerPath())`: in the shared case that gives `.trd-state/` itself.
  - **Two ways to find the feature directory.** `scaffold` receives `--state-dir`, but the CLI spec gives `claim`, `phase`, `close-epic` and the hook no such flag (`settle` has `--state <implement.json>`, which implies its directory). They must find `beads.json` by the `current.json` rule. `implement-trd.md` §1.3a records that three real runs left `current.json` all-null, and `--shipping` skips the write entirely [read: `### 1.3a Write the feature pointer`, `--shipping` bullet]. In that state the ledger writes `_dispatch.jsonl`, the hook finds no map, and every close becomes a late close. Decide and state where `beads.json` goes when no feature is resolvable (log a failure and skip is consistent with AC-F6.3).
  - **Label backfill and `settle` need the store's current state.** D8 adds a label to "each bead lacking the label" and D13/D16 close a bead "not closed"; both assume one `br list --all --limit 0 --json` entry carries `labels` and `status`. The TRD records that call as the idempotency read but never verifies those two fields appear in `br` 0.6.0's list JSON; see the finding. The stub in the test must model whatever the real shape is.
  - D16 catch-up and D13 late closes call `br close` on a bead whose blockers must already be closed; close in `waves` order and, for a phase, only after all its task beads.
  - `ensemble.beads` is read in one place only (AC-F1.2); keep `require('./sunstone-reqs')`, `./trd-parser`, `./implement-state` lazy inside the verbs that need them, so `beads-lifecycle.js` (B004, 5 s timeout, runs on every SubagentStop) pays only for `fs` and `path` when the mode is off.
  - **Collisions with other tasks.** BEADS-B004 edits `packages/core/lib/beads.js`, `packages/core/hooks/lib/dispatch-ledger.js` and their `.claude/` copies, so it serializes after this task (declared edge B004 -> B003, which is real). No other task names these files.
  - Verified, not assumed: `.trd-state/*` is gitignored (`.gitignore`: `.trd-state/*`) and `record-ref.js` `selectFolder` ships everything in a feature folder except `dispatch.jsonl`, `implement.lock`, `findings/` and temp files, so `beads.json` and `beads-log.jsonl` DO ride the records ref [read]. `beads-log.jsonl` has no size cap in the TRD; `dispatch.jsonl` rotates at 1 MB, and `MAX_FILE_BYTES`/`file-count-cap` skips are reported by the ref writer (`skipped`).</careful>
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
  <claim check="This audit did not re-fetch Sunstone.">Sunstone source read at c9a147fe (shallow, read-only fetch into a scratch directory): extractTitle, extractSummary, clampTitle, buildReferencesBlock, the Full title: rule and the scaffold-plan fixture's key order. Not read: estimate-actual.js, trd-cli.js counts and status, workstream-status.js, so the PRD's CNV-1 (for those files), CNV-2 and CNV-8 remain open.</claim>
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
beads.test.js, with a stub br on PATH that records each argv and answers from a small in-memory store: mode absent or false → every verb prints {"enabled":false} and the stub records nothing; sunstoneMetrics: true with beads absent records nothing, and beads: true with sunstoneMetrics absent mirrors; scaffold on the fixture TRD issues exactly one list --all --limit 0 --json, 7 creates, the plan's dep add … --type blocks calls, 7 label add <id> -l <slug> calls and ends with sync --flush-only --json; a second scaffold issues no create and no label add; a stub reporting br 0.7.6, or no br on PATH, gives versionError containing cargo install beads_rust --version 0.6.0 --locked and no other spawn; a stub that fails create for one task logs one line to beads-log.jsonl, finishes the rest and exits 0; with implement.json marking two tasks success and phase 1 checkpointed, scaffold closes those two task beads before phase 1's bead and comments then closes phase 1; beads.json maps every created id; with current.json absent or all-null, scaffold prints noFeature, the stub records nothing and one line lands in .trd-state/_beads-log.jsonl; every scaffold output carries startedAt; featureDir has its own case in dispatch-ledger.test.js and the existing ledgerPath cases pass unchanged; with phases 1 and 2 covered by one checkpoint whose phase is 2, the catch-up comments and closes both. .claude/lib/beads.js is identical to its source.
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
          foundBy: "BEADS-B003",
          phase: 3,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>
