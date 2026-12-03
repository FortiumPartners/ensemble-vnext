<task>
  <id>BEADS-B001</id>
  <description>Write packages/core/lib/beads-plan.js (pure): buildPlan, operations, and the ported clampTitle, buildReferencesBlock, extractTitle, extractSummary, with an Apache-2.0 header naming each Sunstone source file and line range; reuse deriveSlug from sunstone-reqs.js. Add the fixture TRD test/fixtures/beads/two-phase-four-task.md (two phases, four tasks, one dependency inside a phase and one across phases, every Description ending (Nh)), copy cli-plan_scaffold_plan.json verbatim from a read-only clone at c9a147fe to test/fixtures/sunstone/beads/, add its recipe to test/fixtures/sunstone/README.md, and add beads-plan.js to the root NOTICE's list of ported code. Mirror to .claude/lib/, symlink from packages/full/lib/.</description>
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
  <touches>packages/core/lib/beads-plan.js, packages/core/lib/beads-plan.test.js, test/fixtures/beads/two-phase-four-task.md, test/fixtures/sunstone/beads/cli-plan_scaffold_plan.json, test/fixtures/sunstone/README.md, packages/core/lib/trd-parser.test.js, .claude/lib/beads-plan.js, packages/full/lib/beads-plan.js, trd-parser.test.js, origin/main</touches>
  <reuse>(a) `deriveSlug(trdPath)` in `packages/core/lib/sunstone-reqs.js` (`function deriveSlug`, ~line 65; exported) wraps `slugify` (exported too): do not write a third slug function. [read] (b) `parseTrd(markdown, {path})` in `packages/core/lib/trd-parser.js` already yields everything the plan needs: `tasks[]` with `id`, `description` (the Description cell with `**`, `~~` and backticks stripped; a trailing `(Nh)` stays in it), `serves`, `dependencies` (ID-shaped tokens, a range such as `A-P001..P004` is ONE token and unknown ids only warn), `acceptance`, `phase` (the field is `phase`, not `phaseN`), `deferred`; `phases` is an object `{N: name|null}`; `grounding[id].touches` is an array of backticked path-like spans only. [read] (c) For the "implicit phase" case reuse the rule already written in `phaseTitle(inputs, name)` in `sunstone-reqs.js` (~line 315): the parser gives `phases[1] = null` both for a TRD with no Phase heading and for an explicit `### Phase 1` with no name, so the only signal is a `parsed.warnings` entry that starts with `No "Phase <n>" heading found` (`NO_PHASE_WARNING`, ~line 45). Neither `phaseTitle` nor the constant is exported; export them from `sunstone-reqs.js` (or copy the one-line test) rather than re-scanning the markdown. [read] (d) `sourcePrdRef(markdown)` in `sunstone-reqs.js` (~line 161, unexported) is the existing reader of the `**Source PRD**:` header that D7 describes; whoever computes `prdPath` (the caller of `buildPlan`, BEADS-B003) should export and reuse it. `loadInputs` is exported but throws when `implement.json` is missing, so it cannot serve `scaffold` on a first run. [read] (e) `compareForm`/`expectSameForm` in `test/helpers/sunstone-form.js` for the conformance test. [read]</reuse>
  <replaces>nothing. This is a new module with no predecessor in this repo. [ran] `grep -rn "beads" packages .claude` at `origin/main` finds only the format notes in `sunstone-reqs.js` comments and `docs/plans/sunstone-metrics/`, no code. — DELETE it and its tests in the same change.</replaces>
  <follow>the header and layout of `packages/core/lib/sunstone-mode.js` (Apache-2.0 block, "Copyright 2026 Sunstone Partners", "reproduces behaviour of these Sunstone files at commit c9a147fe, and they were modified here", one file per line with the function in brackets). Vendoring: `.claude/lib/<name>.js` is a regular byte copy and `packages/full/lib/<name>.js` is a symlink `../../core/lib/<name>.js` (`sunstone-mode.js` is the model; `copy_libs` in `scaffold-project.sh` globs `*.js`, so no list needs editing). The three assertions at the end of `sunstone-mode.test.js` (full copy equals source, `.claude` copy equals source, `readlinkSync` equals `../../core/lib/...`) are the pattern for AC-N3. [read]</follow>
  <careful>(1) **Fixture shape.** [ran, fetched from the pinned commit via `gh api`, read only] `packages/development/tests/fixtures/implement-trd/cli-plan_scaffold_plan.json` exists at c9a147fe: 976,156 bytes, git blob 1bb54ef5866c9b281937db21db69879066768f42, sha256 44812d77511918b421f7258d23a21c9785da3b4ef25479fb23add53d9085bc4a, pretty (2-space) JSON with a trailing newline. It is a WRAPPER `{"exitCode":0,"json":{ok,slug,plan}}`, not the plan itself. Comparing the plan to it needs the plan wrapped the same way, or both sides reduced to `json` and re-serialised pretty plus `"\n"`. [ran] `compareForm(plan, wrapper)` reports `missing keys [exitCode,json]`. Key orders match D5 exactly: epic `titlePrefix,title,type,labels,priority,description,externalRef`; story `phaseN,...,externalRef,shippableState`; task `id,phaseN,titlePrefix,...,externalRef,isTest,dependsOn`; deps `type,blockerId,blockedId`; plan `label,epic,stories,tasks,synthesizedTests,deps,warnings`. (2) **`shippableState` is `null` for a phase-format story** (`phase.shippableState || null` in Sunstone `scaffold-planner.js` ~line 388; the parser sets it null unless the TRD uses `### PR N`), while all six stories in the fixture are PR-format and carry strings. [ran] `compareForm` on a plan whose stories have `shippableState: null` fails with `type null where fixture has string`, and on a plan that omits the key fails with `key order differs`; passing `{nullable: ['plan.stories[].shippableState']}` makes it ok (the path is `json.plan.stories[].shippableState` if the wrapper is compared). The fixture's story titles use `:pr:N` and `PR N:`; ours use `:phase:N`, which `compareForm` does not look at (it compares types, key order and ISO/duration forms only), so only the null case needs handling. (3) The new file will be picked up by `test/helpers/sunstone-form.test.js`, which walks all of `test/fixtures/sunstone/` for `*.json`/`*.jsonl`, so it is compared against itself and mutated by the "trailing newline removed or added" test with no change needed; keep it OUT of that file's `SKIP` list and out of the README's "Not outputs" list (it is an output of Sunstone code). (4) `TITLE_RE` is not importable: Sunstone `bead-refs.js` declares it (~line 145) but `module.exports` omits it (exports `buildReferencesBlock, parseReferencesBlock, parseTitlePrefix, kindFromTitle, kindFromRefs, splitAnchor, UNRESOLVED_SUFFIX`). Copy the literal `/^\s*\[trd:([^:\]]+)(?::(?:(pr|phase):(\d+)|task:([^\]]+)))?\]/` into the test (attributed), or port `parseTitlePrefix`. (5) Ported symbols to attribute, with the anchor to grep at c9a147fe: `clampTitle` and `MAX_TITLE_CHARS` (`scaffold-planner.js`, ~lines 56-70; Sunstone counts code points with `Array.from`), `epicPrefix`/`storyPrefix`/`taskPrefix` (~lines 146-156), `buildImplTaskDescription` (~lines 196-242, the source of D7's task-description section order), `buildReferencesBlock` with `toPosix`, `READ_FIRST_TEXT` (`bead-refs.js`, ~lines 25-78), `extractTitle` and `extractSummary` (`trd-parser.js`, ~lines 249-283). The line ranges in §3.2 drift by a few lines; name the function in the header. (6) The H1 of our TRDs is followed by `**Version**:` lines, which `extractSummary` does not skip (it skips only `Based on PRD:`, `PRD:`, blockquotes and rules), so an epic summary will read `**Version**: 1.0.0`; harmless to every metric (no consumer reads the body), but the test should not assert prose for it. (7) Parser `Touches` only keeps backticked path-like tokens, so `Target File:` built from `grounding[id].touches` is a list of paths, never prose. (8) Do not import `beads.js` or anything that spawns: the module requires `sunstone-reqs.js` for `deriveSlug`, which pulls in `fs` and `child_process` at load; it is pure when called, but [inferred] BEADS-B003's `beads.js` requires this module and the lifecycle hook requires `beads.js`, so it would load on every subagent stop; keep this module's own top-level free of work. (9) Other tasks that name the same files: none of BEADS-B002 to BEADS-T002 writes `beads-plan.js`, `NOTICE`, the fixtures README or `trd-parser.test.js`; BEADS-B003 reads `beads-plan.js` (so it waits, as declared); BEADS-B004 edits `sunstone-reqs.js`, which this task only reads.</careful>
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
beads-plan.test.js: the fixture TRD gives 1 epic, 2 stories, 4 tasks with the exact titles of AC-F2.2–F2.4 (Implement TRD: <H1 text>), labels [slug], types epic/feature/task, deps story-blocks-epic ×2, task-blocks-story ×4 and one task-depends per dependency; compareForm(output, fixture.json, {nullable: ['plan.stories[].shippableState']}) reports no problems, and every story's shippableState is null; every title matches Sunstone's TITLE_RE; each task title ends in the same (Nh) as its description, once; a description longer than the clamp gives a 480-code-point title ending … and a Full title:  description prefix; a TRD with no Phase heading gives Phase 1: Implementation; a range dependency and an unknown id each give one warning and no edge; a description with two hour figures gives a warning. A trd-parser.test.js case shows a TRD with (Nh) suffixes parses to the same tasks, phases and fields as the same TRD without them, apart from description. The vendored fixture is byte-identical to the clone's file; .claude/lib/beads-plan.js is identical to its source.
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
          foundBy: "BEADS-B001",
          phase: 2,
          summary: "one line, what it is",
          file: "path/to/file.js", // optional
          files: ["path/a.js"],    // optional
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and decides.
  </instruction>
</discovered>
