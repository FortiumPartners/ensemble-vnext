# TRD: Pass subagent briefs and contracts by path

**Version**: 1.2.0
**Status**: Draft
**Created**: 2026-12-21
**Last Updated**: 2026-12-21
**Author**: @technical-architect
**Source PRD**: docs/plan/pass-briefs-and-contracts-by-path.investigation.md (investigation; no PRD exists for this change). Parent roadmap: docs/plans/prompt-size-reduction/roadmap.md, item 4 ("### 4. Pass subagent briefs and contracts by path"), read with its Out-of-scope fence. Base commit: 35444848
**Task ID Prefix**: BYPATH

---

## Decision

size: about 42 files touched in packages/, docs/ and test/ (10 new, 32 edited), plus about 19 .claude/ mirrors.

Pass the contracts, the notes and the rules by path; split both contracts so each role reads only its own files; a mixed-version install stops with a message naming /rebase-project. Task briefs are written under .trd-state/<feature>/briefs/. Owner rulings travel in their own file. The notes file is searched by section, never pruned here. The TRD body holds the full decisions (D1 onward).

predecessor: the implement-trd core and step files split (PR #287) already provides: the flat contract folder, test/helpers/command-text.js, command-size.test.js - reused, not rebuilt.
absorbed: the v4.17.19 entry missing from shipped-hashes.json - two shell tests fail on main without it  [BLOCKS]
not absorbed: the design workflows that still paste design text - this works without it

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial TRD creation | @technical-architect |
| 1.2.0 | 2026-12-21 | /audit-trd findings applied: both derive dispatch texts name the deriver's role files again, as investigation IC-4 and IC-5 require, and D14 checks those lists against the table (D14, B010, 3.10 item 3); B008 and B009 each run `workflow-inputs.js check` on this repository's real workflows (IC-8 "today's gives 0"), so both depend on B003; the note on D1 to D8 says where this TRD re-decided the investigation; D2 and B006 name the four sentences the split makes false and allow rewording exactly those; D1 and B008 test `a\.contract\b`, since `a.contractDir` contains `a.contract`; T001 runs by default, since a `[LIVE]` mark alone does not defer a task; T001 no longer depends on B005 or D001, so D001 and T001 share the last wave of Phase 3 (D21); O15's source is marked unrecorded, for the owner to confirm | /audit-trd |
| 1.1.0 | 2026-12-21 | Adversarial-review decisions applied: the judge role file merged into the debug file in old order, `## Role files` as `\| File \| Read by \|`, two test slices bounded at the next heading (D2, D9); B007, B009, B010, D001 and T001 in one phase (D21); peak input tokens and before/after measurement (O15, D7, D17); one `ROLE_FILES` constant as the check's marker (D12); both STUCK forms and the core's `contractDir` line (3.5, D22); `task-delegation.md` opening line (D1); the OQ-2 probe (3.10); the window-check scope (D23); grounding corrections | @technical-architect |

## Objectives

O1 to O8 are copied from the investigation's Objectives table with their ids, wording and Must-pass marks (the investigation's "yes" reasons are kept there and not restated). O9 to O11 come from statements in the parent roadmap that are not in that table. O12 to O14 come from constitution.md. O15 comes from the adversarial review of this TRD (decision 3, 2026-12-21), given to its author as an instruction; that review is not recorded anywhere in the repository, so O15 awaits the owner's confirmation (Could Not Verify).

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | No Exercise, Debug, deriver or implementer prompt contains the text of a contract, the notes file or a rules file; each names the paths to read instead | investigation O1 (owner instruction, 2026-12-21); roadmap item 4, acceptance 1 | |
| O2 | Exercise and Debug prompt length no longer depends on the size of the contract, notes or rules files; the length before (about 406,000 characters at the longest) and after is recorded | investigation O2; roadmap item 4, acceptance 2 | |
| O3 | Every rule in the old task-delegation and functional-verification contracts is still read by the role it governs; a written table maps each rule to its role and its file | investigation O3; roadmap item 4, acceptance 3 | yes |
| O4 | Owner rulings still reach the agents | investigation O4; roadmap item 4, acceptance 4 | yes |
| O5 | The new workflows run by an old command file, or the reverse, fail with a clear message rather than running without their contract | investigation O5; roadmap item 4, acceptance 5 | yes |
| O6 | `packages/core/scripts/token-usage.js` prints starting tokens and prompt size per agent type, with tests | investigation O6; roadmap item 4, acceptance 6 | |
| O7 | No existing test is deleted or weakened; all suites pass and .claude/ matches packages/ | investigation O7; roadmap item 4, acceptance 7 | yes |
| O8 | A headless fixture run of /implement-trd, including the verification loop, completes with prompts passed by path | investigation O8; roadmap item 4, acceptance 8 | yes |
| O9 | The notes file is not read whole: the Exercise and Debug prompts tell each agent how to find the notes entries that matter to its criteria | roadmap item 4 brief: "The notes file is too large to read whole, so tell each agent how to find the entries that matter to its criteria" | |
| O10 | A task brief that cannot be read is a failed task with a stated reason, never a guess | roadmap item 4 brief: "A brief that cannot be read is a failed task with a stated reason, never a guess" | |
| O11 | What each command does does not change: its steps, flags, gates, banners and defaults stay as they are. The one addition is the refusal O5 requires (a COMMAND STUCK on a mixed-version project, or its `RETURN → STUCK` line under `--chained`) | roadmap Out-of-scope fence: "Any change to what a command does: its steps, flags, gates, banners or defaults" | |
| O12 | New and changed JavaScript (packages/core/lib/workflow-inputs.js, the --starts report in token-usage.js, the generalised test/helpers/command-text.js) has unit tests, with unit coverage of each at or above 60% | constitution.md Quality Gates (unit >= 60%; integration >= 50% "when applicable", and no new integration seam is added, see 6.1) | |
| O13 | Input validation is present on every new input: the workflows reject a path argument of the wrong type, and workflow-inputs.js rejects a workflow name that is not a plain file stem, and a `ROLE_FILES` entry that is not a plain file name | constitution.md Quality Gates, "Input validation present"; CLAUDE.md Security Considerations, "Path Traversal Prevention" | |
| O14 | Documentation is updated for the new inputs and files | constitution.md Quality Gates, "Documentation updated" | |
| O15 | `token-usage.js --starts` also reports peak input tokens per agent type, and both starting and peak input tokens are recorded before and after this change | adversarial review of this TRD, decision 3 (2026-12-21): "reading a path costs tokens too", so a starting figure alone shows that the paste moved, not that it was saved. Not recorded in the repository (a search of docs/ and .trd-state/ for the quoted words and "decision 3" finds only this TRD); the investigation and roadmap ask only for starting tokens and prompt size, so the peak figures await the owner's confirmation | |

## 1. Overview

### 1.1 Technical Summary

Two workflows paste whole files into subagent prompts today. `verify-functional.js` pastes the verification contract (52,521 bytes), the notes file `.claude/verification-notes.md` (307,350 bytes) and the stack hints (stack.md, CLAUDE.md and verification.md) into every Exercise and Debug prompt: measured at 396,514 and 396,408 characters with the real files and eight criteria, against 4,214 and 4,108 with those three inputs empty (investigation, [ran]). `implement-phase.js` sends each implementer a prompt assembled from `task-delegation.md` (11,980 bytes) plus the task's filled elements. The two success-definition derive dispatches (/implement-trd §3.6 and /verify-build step 3a) paste the whole verification contract.

This change passes all of them by path:

- **The verification contract is split by role.** `functional-verification.md` keeps the rules every role needs and gains a `## Role files` table. Four role files beside it hold the rest, moved verbatim. The deriver and the exerciser read the core plus two role files, the debugger the core plus one (3.1).
- **The task-delegation contract is split by audience.** `task-delegation.md` keeps what the orchestrator needs to fill a brief. A new `task-implementer.md` holds the fixed instructions the implementer reads (3.2).
- **Briefs are written to disk.** /implement-trd §3.5 writes each task's filled brief to `.trd-state/<feature>/briefs/<task-id>.md`. `implement-phase.js` sends a short prompt naming `<contractDir>/task-implementer.md` and that brief path (3.7).
- **The notes are searched, not read whole.** Exercise and Debug get the notes path plus a method for finding the sections that matter (3.6).
- **Owner rulings get their own file.** /verify-build writes the plan's ruling tables to `owner-rulings.md` and passes the path as `rulingsPath`. Exercise and Debug must read it in full (3.6).
- **Mixed versions are refused in both directions.** A new workflow called by an old command throws, because a required field is missing. A new command checks the installed workflows with a new library, `workflow-inputs.js`, before it dispatches, and ends COMMAND STUCK (under `--chained`, on its `RETURN → STUCK` line) if one is stale (3.5).
- **Start sizes are measurable.** `token-usage.js --starts` reports starting tokens, peak input tokens and prompt size per agent type (3.8).

The design workflows (`create-design.js`, `audit-design.js`, `sync-design.js`) still paste their rules, rubric and capture text; they are out of scope (NG10).

The design inherits its shape from the merged split of /implement-trd (docs/TRD/split-implement-trd-core-and-steps.md, PR #287). Text moves verbatim into flat files in `packages/core/contracts/`, mirrored to `.claude/contracts/`. An index table in the core names each file. The shared test helper joins the files back so the existing prose tests keep checking the same rules.

### 1.2 Key Technical Decisions

D1 to D8 start from the investigation's decisions of the same numbers. This TRD re-decided three of them, and where they differ the Choice cell here is the record, not the investigation: D1's check reads the `ROLE_FILES` map (D12), not a separate `INPUTS_BY_PATH` marker; D2 has no separate judge file (the vocabulary, keys and report shape join the debug file, and the debugger reads core and debug, not core, debug and judge); D7 also reports peak input tokens (O15). Otherwise the investigation's Decision section holds the fuller reasoning. D9 onward are this TRD's.

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | Refusing mixed versions | New workflow, old command: `verify-functional.js` requires `contractDir`, `notesPath`, `stackHintPaths` and `rulingsPath` in place of `contract`, `notes` and `stackHints` (34 fields become 35, each flat on one line). `implement-phase.js` requires `args.contractDir`, and each record carries `brief`, not `prompt`. A missing field throws naming the field, saying the dispatching command predates contracts by path, and naming /rebase-project. The workflows never mention `a.contract`, not even in a comment: no line matches `a\.contract\b` (the new `a.contractDir` does not match it, because the word runs on). New command, old workflow: the command runs `workflow-inputs.js check` before it dispatches (D12, 3.5) and ends STUCK in either of the two forms 3.5 gives. §4.4 reads "every task failed with 'no record with a prompt'" as a stale `implement-phase.js` and ends STUCK. Old step file, new contract: `task-delegation.md` opens with a line saying it is not the implementer's instruction set, and that a step pasting it into a prompt predates contracts by path and must end STUCK naming /rebase-project (3.2). The core verification contract's preamble tells each role which files to read, so an old derive step that pastes the core still gets a deriver that reads its role files | O5 | The old workflow reads `a.contract \|\| ''` without validating it, so no argument shape makes it refuse; the refusal has to sit on the command side. The trd-sync test counts every `a.<field>` in the source, comments included, and its extractor reads only flat `^name\s*[,:]` lines | A pointer string in `contract` (the old workflow would run, not fail). Misusing a validated field such as `criteria` to make the old workflow throw (its message names the wrong problem). Renaming the workflow (the name is cited across commands, tests, skills and records, and "not found" names no fix). A nested `inputs` object (miscounted by the field extractor). Revisit if the platform adds versioned workflow resolution |
| D2 | Split the contracts by role | Text moves verbatim into flat files in `packages/core/contracts/`, each `## ` section with its trailing `---` line. A rule whose role is unclear stays in the core, which every role reads. Verification contract: the core plus `-derive`, `-evidence`, `-exercise` and `-debug` role files (3.1). The deriver reads core, derive and evidence; the exerciser reads core, evidence and exercise; the debugger reads core and debug. The debug file holds the cause vocabulary, the cause keys, the debugger's brief and the report shape, in their old order: the brief cites "Cause keys above", and `functional-verification.test.js` requires vocabulary before keys before brief. The Judge reads no contract, as today. Task delegation: `task-delegation.md` keeps the orchestrator's half, and `task-implementer.md` takes the implementer's half (3.2). Instructions that apply only when an element is present are reworded "when your brief has `<x>`". Four sentences of the verification contract that the split makes false are the one exception to the verbatim move, and are reworded in place (B006): the preamble's "this file is the whole of what they need"; the four-statuses section's "see the cause vocabulary below" (the vocabulary moves to the debug file, which the deriver and exerciser do not read); the derive section's "See \"Check criteria,\" below" (now in the evidence file); and the notes section's "read at the start of every Exercise stage" (O9) | O1, O3 | A verbatim move can be inventoried rule by rule (3.1, 3.2), which is what O3 asks for. Every role reads about 21 KB to 28 KB of contract, against the full 52 KB today | Generating role files from an unchanged contract (the `build-judge-prompts.js` precedent): it keeps one source, but ships the text twice and needs a generator, a check and a refresh step for a one-time move. Keeping one contract and naming the sections to read (an agent handed a 52 KB file reads it all). A separate judge file (vocabulary, keys, report shape) read after the debug file (the keys would follow the brief that cites them "above", and the vocabulary-keys-brief order test would fail). Revisit if the role files start drifting from each other in a way a generator would prevent |
| D3 | Notes are found by section | The notes stay whole and are passed by path. The Exercise and Debug prompts, and the core's notes section, give the method in 3.6: list the headings with `grep -n '^## '`, read every section whose heading names this feature's slug, and grep for each path, command, library, check skill and environment name the agent's criteria and stack hints mention, reading the section around each hit. Writing appends a new section. Correcting a line edits only its section. The existing "re-read immediately before writing" sentence stays. The prompts carry the method's steps; the core's notes section states the same policy in its own words, so the two share no 120-character run (D23). `verify-app.md` Mode 2 points at the files the prompt names, not at `packages/core/contracts/functional-verification.md` | O1, O2, O9 | Headings carry subject, date, feature slug and iteration (186 sections, [ran]), so the heading index and a grep find the relevant entries. Criterion ids repeat across features and are not a search key | Pruning or restructuring the notes (excluded by the roadmap's owner call). Passing only the sections the command pre-selects (the command would need the agent's own judgment of relevance). Revisit if a fixture run shows agents missing a relevant section |
| D4 | Owner rulings travel in their own file | /verify-build writes the plan's tables verbatim under today's heading `## Owner rulings (verification-plan.md)` to `owner-rulings.md` in the directory of the run's state file (`.trd-state/<feature>/`, or the re-verify directory under `--criteria`), and passes that path as `rulingsPath` (`""` when the plan has no rows). /implement-trd always passes `""`. Exercise and Debug are told to read it in full and that it binds. Reach stays as today: Exercise and Debug only (OQ-1) | O4 | A ruling found by search can be missed, and a missed ruling re-fails a criterion the owner settled. Exercise and Debug are the only prompts that receive the notes today [read], so this keeps the reach exactly | Leaving the rulings folded into the notes text (there is no notes text any more). Appending them to the notes file on disk (mixes owner rulings into the agent-written notes, which are committed). Giving the Judge the rulings too (changes what a verdict is; OQ-1) |
| D5 | Briefs on disk | §3.5 writes each brief to `.trd-state/<feature>/briefs/<task-id>.md` before the phase dispatch, and again on a retry. The record carries `brief: "<that path>"`, and §4.2 adds `contractDir: ".claude/contracts"`. The workflow builds the prompt of 3.7. An implementer whose brief is missing, empty or carries another task's `<task><id>` changes nothing and returns `{ status: "failed", filesChanged: [], error: "brief unreadable: <path>: <reason>" }`. §4.4's existing retry, which rewrites the brief, then STUCK at 3, handles the rest | O1, O10 | The owner asked for briefs on disk: "write task briefs and contracts to files and pass paths" (the roadmap's conversation source) and "Step 3.5 writes each task's filled brief to a file under .trd-state/<feature>/" (roadmap item 4 brief). The workflow has no filesystem, so the command writes and the agent reads. `TASK_RESULT_SCHEMA` already carries status, filesChanged and error [read], so no schema change | Keeping the paste and only trimming fixed text (does not meet O1). Having the workflow pass the brief text through args (still pasted). Dropping the brief files once the fixed text is in `task-implementer.md` (raised in review; declined, the owner asked for them). Revisit if a platform workflow gains file access |
| D6 | Stack hints by path | `stackHintPaths` lists, in §8.3's current order, the stack.md copy `owner-rules.js path stack.md` prints, `CLAUDE.md`, and the verification.md copy `owner-rules.js path verification.md` prints | O1 | The path matters when `owner-rules.js` names the base copy rather than the branch copy. Subagents already load `.claude/rules/*.md` and CLAUDE.md, so the paste repeated text the agent had | Dropping stack hints because the agent already loads the rules (loses the base-copy case). Pasting only verification.md (still a paste) |
| D7 | `token-usage.js --starts` | Pure functions over one subagent transcript: prompt characters (the first user message's length), starting tokens (input plus cache-creation plus cache-read tokens on the first assistant message that carries usage) and peak input tokens (the largest such sum on any assistant message of the transcript), grouped by the existing `agentTypeOf`. It stays in `packages/core/scripts/`, not vendored | O6, O15 | The roadmap names token-usage.js, and dispatch.jsonl records no tokens. Reusing its scan and grouping keeps one transcript reader. A contract read by path moves its tokens from the start into a later turn, so only the peak shows whether they were saved or merely moved | A new script (a second transcript reader). Extending dispatch-ledger.js (records no usage). Total tokens per agent in place of the peak (counts re-sent context once per turn, so it rises with turn count, not with what was read). Revisit if Claude Code writes usage into the ledger |
| D8 | One joined-text helper for split contracts | Generalise `test/helpers/command-text.js` with `contractText(name, {root, tree})` and `contractFiles(name, {root, tree})`: the core `contracts/<name>.md` followed by each file its `## Role files` table names, in table order (3.9). The table has one row per file and two columns, File and Read by; only the File column is parsed, as for `## Step files`. Every test that reads `functional-verification.md` or `task-delegation.md` text reads through it | O3, O7 | Same mechanism as the merged split's `## Step files` index, with another heading. A contract with no `## Role files` section comes back unchanged, so tests can switch before the split | A glob of `contracts/<name>-*.md` (can pick up unrelated contracts). Each test reading its own list of files (the list would be copied into a dozen tests) |
| D9 | Where the `## Role files` table sits, file order, and two test slices | The table is the last section of the core. The core's preamble gains one sentence telling each role to read the files that table names for it. Role files are listed in the order derive, evidence, exercise, debug. The two slices in `functional-verification.test.js` that end at a fixed later heading (line 127, from `## The debugger's brief` to `## The notes file`; line 167, from `## S-3` to `## The report shape`) are changed to run from their start heading up to the next `## ` heading (BYPATH-B002) | O3, O7 | The join is core, then role files. With the table last, every cross-file position the tests compare holds: S-2 (core) before S-3 (exercise) before the report shape (debug); vocabulary, keys and brief in that order inside the debug file. The slice change is of equal strength: at 35444848 each slice's fixed end heading is the next `## ` heading after its start, with no fence between, so the new bound selects the same bytes there, and after the split it selects the same section; no matcher, positive or negative, changes. A simulated join of the real file in this order, with the two bounds changed, gives every position and slice the test reads exactly as at 35444848 [ran] | The table right after the preamble (the join would put role files before the core's later sections, so S-2 would land after S-3 and the order test would fail). Keeping the fixed end headings (`## The notes file` stays in the core, ahead of every role file, so the debugger's-brief slice would be empty). Interleaving files in the old section order inside the helper (a second index to maintain). Revisit if a position test spans files in an order this cannot keep |
| D10 | Order of the test migration | Existing tests switch to the helper in their own task, before either split. With no `## Role files` section the helper returns the whole file, so the suite is green before and after that task | O7 | Inherited from split-implement-trd-core-and-steps D10: a failure then points at either the move or the test edit, never both | Doing both in the split tasks (a red suite cannot tell a broken move from a broken test edit) |
| D11 | Mirroring | Every packages/core change is copied to .claude/ in the same task | O7 | Inherited from split-implement-trd-core-and-steps D16. The runtime-integrity folder-pair test compares `packages/core/contracts` and `packages/core/workflows` with their .claude/ copies on every run | A mirror sweep at the end (leaves tasks red in between) |
| D12 | `workflow-inputs.js` and its delivery | New `packages/core/lib/workflow-inputs.js` with CLI `check <workflow>...` (3.5). Each new workflow declares one `const ROLE_FILES = {...}`: the role-to-file map its prompts name, which is also the marker the check parses, as text. Every quoted string in it must be a plain file name, and the check never joins any other to a path. A per-file symlink `packages/full/lib/workflow-inputs.js -> ../../core/lib/workflow-inputs.js` delivers it, and `scaffold-delivery.test.sh` adds it to the modules it loads. /implement-trd runs it right after Step 1.0, in `implement-trd-1-preflight.md`, for `implement-phase` always and `verify-functional` unless verification is skipped; /verify-build runs it at step 2 | O5, O13 | Nearest owner: `implement-start.js` runs at Step 1.0, but it is /implement-trd's start record and /verify-build does not call it, so a check both commands share is cleaner as its own library. One constant for both jobs means the list the prompts use is the list the check verifies; a separate marker could drift from it. `copy_libs` copies `$PLUGIN_DIR/lib/*.js` with `cp -L`, so a library with no symlink never reaches a project [read]. The core command file has 19 bytes of headroom (19,981 of 20,000), so the call goes in the step file | Folding the check into `implement-start.js` (would not cover /verify-build). A check inside the workflow (the old workflow is the stale one and cannot be changed). A separate `INPUTS_BY_PATH` marker beside the role map (two lists to keep equal). Checking the plugin copy instead of `.claude/workflows/` (OQ-2: T001's probe settles which copy runs) |
| D13 | /verify-build.md stays within its size ceiling | Every edit to `verify-build.md` is offset in the same file: its own description of the inputs (step 3's list and the dispatch-block comments) is replaced with a citation of /implement-trd §8.3, which the file already cites ("see /implement-trd §8.3"). The size test decides | O7, O11 | `command-size.test.js` holds verify-build.md to 77,496 bytes, its size today. Splitting it is roadmap item 2 | Raising the ceiling (weakens a test, against O7). Splitting verify-build.md here (roadmap item 2's job) |
| D14 | The rule-to-role table, and its check | The table in 3.1 and 3.2 is the written map O3 asks for. Jest tests enforce it (BYPATH-B006 to B010): every `## ` line of the old verification contract, listed literally from 35444848, appears exactly once across the core and its role files. That is 18 real headings plus `## Untestable objectives`, which sits inside the fenced template of "Deriving the success definition" (lines 99-122) and moves with it as one contiguous block, so the test counts raw lines. Each workflow's `ROLE_FILES` equals its contract's `## Role files` rows; both derive dispatch texts name the core and the deriver's role files, and each text's list of role files equals the table's rows read by the deriver; every implementer-facing element of the old `task-delegation.md` is in `task-implementer.md`; every placeholder of the old per-task template is in the brief §3.5 writes; every new file exists, byte-identical, in both trees | O3, O7 | Investigation IC-5. A table with no check drifts the first time a role file is edited. The runtime-integrity folder-pair test skips a file missing on either side [read], so mirror parity of new files needs its own assertion | A table only (drifts). A permanent diff against the base commit (fails on every later edit, and needs 35444848 in the clone) |
| D15 | Evidence-key emission rule | The orchestrator rule "Emit the `<evidence_key>` whenever a `<grounding>` element is emitted" is retired: the key moves into `task-implementer.md`, which every implementer reads, worded "when your brief has `<grounding>`, weigh each line by this key". The orchestrator's companion rule "Omit the whole element if the TRD has no block for this task" stays with the brief template. 3.2 records the change | O3 | With the key in an always-read file, the emission rule has nothing left to govern; keeping it would instruct the orchestrator to paste text the implementer already reads | Copying the key into every brief as well (pastes fixed text, against O1) |
| D16 | How O8 is proven | A new smoke scenario, `test/smoke/scenarios/implement-by-path.sh`, reusing `test/smoke/lib/project.sh` and the transcript-reading pattern of `implement-one-task.sh`. Its fixture is a two-task TRD with a PRD that has at least one locally verifiable criterion, run with default flags so the verification loop runs. Its assertions are 3.10 items 1 to 5. The same task runs the OQ-2 probe (3.10 item 6) and one measurement run of the same fixture with the plugin at 35444848, for O15's before figures | O8, O1, O6, O15 | `implement-one-task.sh` has one task and pins its own assertions on that fixture. `verify-functional.sh` runs /implement-trd twice and pins a one-task fixture whose two criteria share one artifact. Changing either fixture changes what its own assertions prove | Extending `verify-functional.sh` (its fixture is pinned by its own assertions). A manual transcript review (not repeatable). Revisit if the smoke suite gains a shared multi-task fixture |
| D17 | Where O2's and O15's numbers are recorded | `docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md`, written by BYPATH-T001: Exercise and Debug prompt length before (396,514 and 396,408 characters at 35444848, investigation [ran]) and after (the same harness and the same eight criteria, with paths); and starting and peak input tokens per agent type from `token-usage.js --starts`, before (the T001 fixture run once with `--plugin-dir` at a worktree of 35444848) and after (the T001 run). /implement-trd's completion report cites the file | O2, O15 | The plan folder already holds the roadmap and the previous item's inventory, and roadmap item 5 reads from it. The same fixture under both versions is the only like-for-like comparison: earlier transcripts on this machine ran other features | The completion report only (written by the run, after the task, so no task can be held to it). The verification notes (agent-written project knowledge, not a measurement record). Earlier /implement-trd transcripts as the before figures (different work, so the difference would not be this change's) |
| D18 | Shipped-hash catch-up | Run `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19` and commit `packages/core/templates/shipped-hashes.json` | O7 | Two `rebase-engine.test.sh` tests fail at 35444848 because the hash file stops at v4.17.18 while 4.17.19 is released (investigation [ran]; the file has one `"v4.17.18"` entry and no `"v4.17.19"`, [ran] here). O7 requires every suite to pass | Leaving the two tests red (fails O7). Skipping them (weakens tests, against O7) |
| D19 | Parallel plans that edit the same text | Roadmap item 2 (split verify-build and audit-build) edits the step where /verify-build dispatches the workflow, and docs/plans/fix-always-loaded-context/ repoints citations in commands. Before the final commit of BYPATH-B010, check origin/main for either; whichever merges second keeps both changes | O7, O11 | Inherited from the roadmap ("whichever merges second keeps both changes") and from split-implement-trd-core-and-steps D17 | Waiting for item 2 (blocks on unrelated work). Ignoring it (loses one side's edits) |
| D20 | Input validation | `verify-functional.js` throws, in its existing guard style, when `contractDir` or `notesPath` is not a non-empty string, `rulingsPath` is not a string, or `stackHintPaths` is not an array of strings. `implement-phase.js` does the same for `contractDir`, and treats a record whose `brief` is not a non-empty string as a failed task (3.4). `workflow-inputs.js` accepts only workflow names matching `^[a-z0-9-]+$` and exits 2 with usage otherwise, and reports a `ROLE_FILES` entry that does not match `^[a-z0-9-]+\.md$` as stale (exit 1) without reading it | O13, O5 | The existing guards for `criteria`, `coverageFloor`, `checks` and `evidenceDir` set the style [read]. A name with `/` or `..` would read a file outside `.claude/workflows/` | Resolving and prefix-checking the path (CLAUDE.md's pattern) instead of a name pattern: workflow names are plain stems, so the pattern is the stricter check |
| D21 | Phase order for this repository's own run | BYPATH-B007, B009, B010, D001 and T001 make up Phase 3: B007, B009 and B010 as waves in that order, then D001 and T001 together in a last wave (neither reads what the other writes); B006 and B008 make up Phase 2. Once B010 has landed, the lead re-reads `implement-trd-3-delegation.md` and `implement-trd-4-phase-loop.md` from disk before any further `implement-phase` dispatch (a retry, or the `--reconcile` run the end-of-run audit can chain) | O7, O8 | This repository runs /implement-trd from its own `.claude/`, and the core's rule 1 reads a step file once per run [read]. A phase's prompts are assembled before its dispatch, and `implement-phase.js` is loaded when it is dispatched, so a phase that changes the task contract, the workflow and the step files runs wholly on the old versions. In separate phases, the next dispatch would send old-shape records to the new workflow (it throws) or assemble prompts from a split `task-delegation.md` that the old §3.5 calls complete. §4.0 merges only adjacent phases with no edge between them, and B010 depends on B008, so Phases 2 and 3 stay separate dispatches [read]. B006 and B008 can land earlier: the derive dispatch runs at Step 3, before any phase, and `verify-functional.js` is first dispatched at Step 8, whose file is read after B010 has landed [read] | Each task in its own phase (the mismatches above). B008 in Phase 3 as well (not needed: nothing dispatches it before Step 8). Building the change outside /implement-trd (loses the phase gate and the audit). Revisit once a run can pin the workflow and step-file versions it started with |
| D22 | The core's Phase Loop line names `contractDir` | Append `, contractDir` to `-> Workflow(implement-phase, {trd, phase: N, tasks, gate, project})` in `packages/core/commands/implement-trd.md` (line 84) and in the copy of that line `implement-trd-split.test.js:378` pins. If origin/main has by then merged a change that leaves the core fewer than 13 bytes under its 20,000-byte budget, write `-> Workflow(implement-phase, see §4.2)` there instead | O14 | The core's overview should name the arguments the dispatch now requires. origin/main is still 35444848, where the core is 19,981 bytes, so `, contractDir` fits at 19,994 [ran]. Open PR #288 edits the core but is based on b2626528, before the split, so its size once rebased is not known [ran]; D19's check before the final commit covers it | Leaving the line as it is (the core would name an argument list the workflow now refuses). Listing `brief` too (it sits inside `tasks.records`, which the line does not expand) |
| D23 | Scope of the no-paste window checks | A check that no prompt carries a 120-character run of a file covers named prompts against named files: Exercise and Debug prompts against the five verification contract files, the notes, `.claude/rules/*.md` and CLAUDE.md (B008); implementer prompts against `task-delegation.md` and `task-implementer.md` (B009); and in the live run (3.10) the implementer, deriver, Exercise and Debug first messages, each against its own role's contract files plus the notes, the rules and CLAUDE.md. Each check carries an exemption list naming every sentence another test pins in both a sampled file and a checked prompt, with the pinning test. New text written for this change (the notes method, the brief check) gets no exemption: it is worded so it shares no 120-character run with its contract | O1 | Sampling every contract against every prompt fails on sentences other tests require in both places: KS-1 and KS-2 are pinned in the contract and in the Judge prompt (`verify-functional.test.js:2596`), and the scratch-folder sentence in `task-delegation.md` and in `verify-functional.js` (`rm-shape.test.js` SITES) [read]. With empty contract, notes and stack-hint arguments, today's Exercise and Debug prompts share no 120-character run with the contract, the notes, the rules or CLAUDE.md, and the Judge prompt shares only KS-1 and KS-2 [ran] | Every contract against every prompt (fails on the pinned sentences). Exempting the new notes-method and brief-check wording (a pasted copy of exactly those rules would then pass). No window check (O1 unproven) |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Workflows | JavaScript (platform Workflow runtime) | `verify-functional.js`, `implement-phase.js` | No `require`, no filesystem, no `Date.now` (enforced by source tests) |
| Libraries and scripts | Node.js 18+ | `workflow-inputs.js`, `token-usage.js` | stack.md |
| Prompts | Markdown | contracts, step files, commands, agent | stack.md |
| Tests | Jest ^29.7.0, BATS ^1.9.0, pytest ^7.0.0 | unit, prose and integration tests | stack.md |
| Live proof | headless `claude` in a fixtures slot | BYPATH-T001 | verification.md §1 `fixtures` |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| Platform Workflow runtime | `Workflow({ name, args })` | Out (command to workflow) | Which copy a bare name resolves to is OQ-2, which T001's probe settles (3.10 item 6) |
| Subagent Read tool | file read by the agent | In (agent reads paths) | Replaces pasted text |
| `scaffold-project.sh` / `/rebase-project` | file delivery | Out | `copy_contracts` globs `*.md` and `copy_workflows` skips `*.test.js` [read]; `copy_libs` needs the D12 symlink |
| Records ref (`record-ref.js`) | git ref | Out | `.trd-state/<feature>/briefs/` and `owner-rulings.md` are folded like other run records (OQ-3) |

## 2. System Architecture

### 2.1 Architecture Overview

```mermaid
graph TB
    subgraph Commands
        IT[implement-trd step files]
        VB[verify-build.md]
    end
    WI[workflow-inputs.js check]
    subgraph Disk
        BR[".trd-state/feature/briefs/id.md"]
        OR[".trd-state/feature/owner-rulings.md"]
        NO[".claude/verification-notes.md"]
        FV["functional-verification.md + 4 role files"]
        TI["task-implementer.md"]
    end
    subgraph Workflows
        IP[implement-phase.js]
        VF[verify-functional.js]
    end
    IT -->|preflight| WI
    VB -->|step 2| WI
    WI -->|reads ROLE_FILES| IP
    WI -->|reads ROLE_FILES| VF
    IT -->|writes| BR
    VB -->|writes| OR
    IT -->|brief paths, contractDir| IP
    IT -->|paths| VF
    VB -->|paths, rulingsPath| VF
    IP -->|short prompt| Impl[implementer]
    VF -->|short prompt| Ex[Exercise / verify-app]
    VF -->|short prompt| Db[Debug / app-debugger]
    Impl -->|reads| TI
    Impl -->|reads| BR
    Ex -->|reads| FV
    Ex -->|searches| NO
    Ex -->|reads| OR
    Db -->|reads| FV
    Db -->|searches| NO
    Db -->|reads| OR
```

### 2.2 Component Architecture

#### 2.2.1 Verification contract (core plus role files)
**Responsibility**: the rules of the verification loop, split by the role each governs (3.1).
**Interfaces**: file paths named in prompts; the `## Role files` table.
**Dependencies**: none.

#### 2.2.2 Task contracts (`task-delegation.md`, `task-implementer.md`)
**Responsibility**: the orchestrator's brief template and assembly rules; the implementer's fixed instructions (3.2).

#### 2.2.3 `verify-functional.js`
**Responsibility**: unchanged loop; Exercise and Debug prompts name paths instead of carrying text (3.3, 3.6).

#### 2.2.4 `implement-phase.js`
**Responsibility**: unchanged wave dispatch; each implementer gets the short prompt of 3.7 (3.4).

#### 2.2.5 `workflow-inputs.js`
**Responsibility**: the command-side half of the version handshake (3.5).

#### 2.2.6 `token-usage.js --starts`
**Responsibility**: starting tokens, peak input tokens and prompt size per agent type (3.8).

### 2.3 Data Flow

```mermaid
sequenceDiagram
    participant Cmd as /implement-trd
    participant WI as workflow-inputs.js
    participant IP as implement-phase.js
    participant Impl as implementer
    participant VF as verify-functional.js
    participant Ex as Exercise agent
    Cmd->>WI: check implement-phase verify-functional
    WI-->>Cmd: exit 0 (or 1: STUCK, banner or RETURN line)
    Cmd->>Cmd: §3.5 write briefs/<id>.md
    Cmd->>IP: records {id, brief, agentType}, contractDir
    IP->>Impl: read task-implementer.md, then brief path
    Impl-->>IP: {status, filesChanged, error}
    Cmd->>VF: contractDir, notesPath, stackHintPaths, rulingsPath ""
    VF->>Ex: role file paths, notes path and method, stack-hint paths
    Ex-->>VF: evidence
```

## 3. Technical Specifications

### 3.1 Rule to role to file: functional-verification.md

Each row is one `## ` line of `packages/core/contracts/functional-verification.md` at 35444848, plus the preamble: 18 real section headings, and row 3, `## Untestable objectives`, which sits inside the fenced template of row 2 (lines 99-122) and moves with it as one contiguous block (sizes in bytes [ran]). Every row moves verbatim, with its trailing `---` line. "Read by" is the role the rule governs; every role in that column reads the file named. Role reads: deriver = core + derive + evidence; exerciser = core + evidence + exercise; debugger = core + debug. The Judge reads no contract file, as today: the debug file's vocabulary, keys and report shape are the source the workflow's inline Judge, Record and Render text must agree with.

| # | Section (old heading) | Bytes | Governs | New file | Read by |
|---|-----------------------|-------|---------|----------|---------|
| 0 | Preamble (title, three cross-stage properties) plus one new sentence: every role reads this file, then each file the `## Role files` table at its end lists for that role | — | all | `functional-verification.md` (core) | deriver, exerciser, debugger |
| 1 | Evidence markers — the key travels with the grounding | 728 | all | core | deriver, exerciser, debugger |
| 2 | Deriving the success definition | 5,548 | deriver | `functional-verification-derive.md` | deriver |
| 3 | Untestable objectives (inside row 2's fenced template; moves with it) | 3,942 | deriver | `-derive.md` | deriver |
| 4 | The four stack hint rows (D12) | 1,949 | exerciser | `functional-verification-exercise.md` | exerciser |
| 5 | What counts as an evidence artifact | 3,056 | deriver, exerciser | `functional-verification-evidence.md` | deriver, exerciser |
| 6 | The locator rule, and its limit | 1,205 | deriver, exerciser | `-evidence.md` | deriver, exerciser |
| 7 | Tier 1 — locator or judge-only (§3.8) | 1,016 | deriver, exerciser | `-evidence.md` | deriver, exerciser |
| 8 | Must pass — the objectives a criterion proves | 2,568 | deriver | `-derive.md` | deriver |
| 9 | Check criteria | 3,164 | deriver, exerciser | `-evidence.md` | deriver, exerciser |
| 10 | The exercise discipline | 1,884 | exerciser | `-exercise.md` | exerciser |
| 11 | The four judge statuses, and the unbuilt/misbehaving boundary (D14) | 2,315 | all (unclear role, so core) | core | deriver, exerciser, debugger |
| 12 | The cause vocabulary (D3, §3.1) | 4,338 | debugger; Judge via inline text | `functional-verification-debug.md` | debugger |
| 13 | Cause keys (D1-D4, D20) | 4,721 | debugger; Judge via inline text | `-debug.md` | debugger |
| 14 | The debugger's brief | 5,087 | debugger | `-debug.md` | debugger |
| 15 | The notes file — [read] / [ran] / [inferred], and correct-don't-work-around (gains D3's policy, in words of its own) | 1,054 | exerciser, debugger | core | deriver, exerciser, debugger |
| 16 | S-1 — the credential rule | 477 | all | core | deriver, exerciser, debugger |
| 17 | S-2 — the authorization rule | 1,718 | all | core | deriver, exerciser, debugger |
| 18 | S-3 — the image rule | 977 | exerciser | `-exercise.md` | exerciser |
| 19 | The report shape | 5,326 | Judge, Record, Render via inline text; debugger | `-debug.md` | debugger |
| new | `## Role files`, last section of the core (D9): one row per role file, two columns, File and Read by | — | all | core | deriver, exerciser, debugger |

Each role file keeps its sections in their old relative order, so the debug file runs vocabulary, keys, brief, report shape. The `## Role files` table, in this order (the File cell names the shipped path; the test helper keeps only its basename):

| File | Read by |
|------|---------|
| `.claude/contracts/functional-verification-derive.md` | deriver |
| `.claude/contracts/functional-verification-evidence.md` | deriver, exerciser |
| `.claude/contracts/functional-verification-exercise.md` | exerciser |
| `.claude/contracts/functional-verification-debug.md` | debugger |

Approximate sizes after the split, in characters, from a simulated split of the real file [ran]: core about 7.7 K plus the table; derive about 12.0 K; evidence about 8.4 K; exercise about 4.8 K; debug about 19.4 K. The deriver reads about 28 K, the exerciser about 21 K, the debugger about 27 K, against 52 K each today. These are counts, not targets.

### 3.2 Rule to role to file: task-delegation.md

Each row is one element of `packages/core/contracts/task-delegation.md` at 35444848. "Brief" means the element is filled by the orchestrator into `.trd-state/<feature>/briefs/<task-id>.md` (its template stays in `task-delegation.md`). "Implementer" means the fixed text moves to `task-implementer.md`, which every implementer reads.

| Element | Governs | Where it goes | Change |
|---------|---------|---------------|--------|
| Preamble ("Two audiences, one file") | orchestrator | `task-delegation.md` | replaced. Its first line after the title says this file is not the implementer's instruction set (the implementer reads `task-implementer.md` and its brief), and that a step pasting this file into a prompt predates contracts by path and must end STUCK naming /rebase-project (D1). `task-implementer.md` gets its own short header |
| `## Evidence markers` table and trust prose | implementer | `task-implementer.md` | verbatim |
| "Emit the `<evidence_key>` whenever a `<grounding>` element is emitted" | orchestrator | retired | D15: the key is in the always-read implementer file |
| `<task>` id and description | brief | brief | template stays in `task-delegation.md` |
| `<context>` (trd_file, strategy, quality_gates with its comment, completed_tasks) | brief | brief | the quality-gates comment stays an orchestrator instruction |
| `<grounding>` fields (touches, reuse, replaces, follow, decision, careful) and its "omit the whole element" comment | brief | brief | — |
| `<evidence_key>` block | implementer | `task-implementer.md` | "when your brief has `<grounding>`" |
| `<grounding><instruction>` (do not reimplement reuse, delete replaces, match follow, weigh markers, report stale grounding) | implementer | `task-implementer.md` | "when your brief has `<grounding>`" |
| `<decision>` "is NOT prior art" note and "If your task would contradict it, stop and report" | implementer | `task-implementer.md` | verbatim (`fix-template.test.js:265` follows it) |
| `<unverified_claims>` emission comment | orchestrator | `task-delegation.md` | — |
| `<claim>` lines | brief | brief | — |
| `<unverified_claims><instruction>` | implementer | `task-implementer.md` | "when your brief has `<unverified_claims>`" |
| `<open_question>` emission comment | orchestrator | `task-delegation.md` | — |
| `<open_question>` id, question, assumed | brief | brief | — |
| `<open_question><instruction>` | implementer | `task-implementer.md` | "when your brief has `<open_question>`" |
| `<scope_discipline>` | implementer | `task-implementer.md` | verbatim |
| `<scope_boundaries><non_goals>` | brief | brief | — |
| `<scope_boundaries><instruction>` | implementer | `task-implementer.md` | verbatim |
| `<objective>` | brief | brief | — |
| `<skills><matched>` | brief | brief | — |
| `<skills><instruction>` | implementer | `task-implementer.md` | verbatim |
| `<strategy_instructions>` | brief | brief | kept in the brief, per the investigation's D5 |
| `<scratch_folders>` sentence | implementer | `task-implementer.md` | verbatim (`rm-shape.test.js` SITES follows it) |
| `<deliverables>` | brief | brief | kept in the brief, per the investigation's D5 |
| `**Invoke:**` line | orchestrator | `task-delegation.md` | now describes the record `{ id, brief, agentType }` and `contractDir` |
| `## UI tasks` assembly rules (heading match by text, omit when none) | orchestrator | `task-delegation.md` | — |
| `<ui_context>` | brief | brief | — |
| `## When a check fails` | implementer | `task-implementer.md` | verbatim |
| `## Autonomy` | implementer | `task-implementer.md` | verbatim, "this prompt" becomes "your brief" |
| §3.5 appended `<check_battery>`, `<live_evidence>`, `<discovered>`, `<beads>` (in `implement-trd-3-delegation.md`) | brief | brief | — |
| new: brief check (3.7) | implementer | `task-implementer.md` | new text, O10, worded so it shares no 120-character run with the 3.7 prompt (D23) |
| new: `## Role files` (D8), last section | orchestrator | `task-delegation.md` | one row: File `.claude/contracts/task-implementer.md`, Read by `implementer` |

### 3.3 verify-functional.js arguments

```typescript
// Replaces contract, notes, stackHints at the same position in the dispatch list.
// Each on its own flat line in both dispatch blocks; 34 fields become 35.
contractDir: string      // ".claude/contracts"; required, non-empty
notesPath: string        // ".claude/verification-notes.md"; required, non-empty (the file may not exist yet)
stackHintPaths: string[] // [stack.md copy from owner-rules.js, "CLAUDE.md", verification.md copy]; required
rulingsPath: string      // path of owner-rulings.md, or "" when there are none; required
```

**Behaviour**:
- Absent `contractDir` (the old argument shape): throw `verify-functional: args.contractDir is required -- the command or step file that dispatched this workflow predates contracts by path; run /rebase-project` (same form for each missing field, naming it).
- `const ROLE_FILES = { exerciser: ['functional-verification.md', 'functional-verification-evidence.md', 'functional-verification-exercise.md'], debugger: ['functional-verification.md', 'functional-verification-debug.md'] }` (role keys bare, file names quoted) is the one list the prompts name and the marker `workflow-inputs.js` reads (D12). Each role's list is the core followed by the files whose `## Role files` Read by cell names that role, in table order (D14).
- When `project` is set, the `SCOPE` paragraph's list of the run's own paths that do not move gains the contract files, the rulings file and the stack-hint files: they belong to the orchestrating repository, as the notes path already does, and relative paths would otherwise be re-rooted under `project`. The sentence the existing test pins ("the checker CLI, the evidence directory, the state file") is extended after those words, not rewritten.
- `meta.whenToUse` stops mentioning "the contract text, project notes/stack hints".
- `docs/TRD/functional-verification.md` §3.3 `VerifyFunctionalArgs` changes to the same 35 fields; `verify-functional-trd-sync.test.js` expects 35.

### 3.4 implement-phase.js arguments

```typescript
args.contractDir: string // ".claude/contracts"; required
args.tasks.records: { id: string, brief: string, agentType?: string }[]
```

**Behaviour**:
- `contractDir` absent: throw, message as 3.3 naming `args.contractDir`. This is what an old /implement-trd (records with `prompt`, no `contractDir`) hits.
- A record with no `brief`: a failed task with error `no brief path for this task id in args.tasks.records`, not dispatched; the gate still runs (the existing missing-record path).
- `const ROLE_FILES = { implementer: ['task-implementer.md'] }`, equal to the `## Role files` rows of `task-delegation.md` (D14). The implementer does not read `task-delegation.md`, which is the orchestrator's.
- The `args` comment block and `whenToUse` describe briefs, not prompts.

### 3.5 workflow-inputs.js

```text
node .claude/lib/workflow-inputs.js check <workflow>... [--root <dir>]
  exit 0  every named workflow declares ROLE_FILES and every file it lists exists in <root>/.claude/contracts/
  exit 1  one line per stale workflow: "<name>: <reason> -- the installed workflow predates contracts by path; run /rebase-project"
          reasons: ".claude/workflows/<name>.js not found", "no ROLE_FILES marker",
                   "ROLE_FILES lists '<entry>', not a plain file name", "<file> missing from .claude/contracts/"
  exit 2  usage error, including a name not matching ^[a-z0-9-]+$
```

The marker is the text from `const ROLE_FILES = {` to its matching `}`, read with a regex, never executed. Every single- or double-quoted string inside it is a file name and must match `^[a-z0-9-]+\.md$`; one that does not is reported and never joined to a path (SR1). Role keys are bare identifiers. Exports pure functions for the tests.

Command side:

- `implement-trd-1-preflight.md`, right after 1.0, runs it for `implement-phase`, plus `verify-functional` unless `--no-verify` or `--chained` skips verification. `verify-build.md` step 2 runs it for `verify-functional`; when its fix loop chains /implement-trd, that command runs its own check for `implement-phase`.
- A non-zero exit ends the run STUCK, quoting the printed line, in the form the run is in:
  - not under `--chained`: `═══ COMMAND STUCK: /implement-trd ═══` (or `/verify-build`), `Reason:` the printed line, `Next:` run /rebase-project; then `notify-complete.sh "<command>" "stuck" ...`, as every STUCK ending does;
  - under `--chained`: the one line `[STATUS: /implement-trd] RETURN → STUCK: <the printed line>` (or `[STATUS: /verify-build] RETURN → STUCK: ...`) and no banner, as `implement-trd-3-beads.md:30` and `verify-build.md:383` already end a chained run.
- A missing `.claude/lib/workflow-inputs.js` also exits non-zero (Node's module-not-found); the Reason or RETURN line still names /rebase-project.
- `implement-trd-4-phase-loop.md` §4.4: every task of a phase failed with "no record with a prompt" means a stale `implement-phase.js`; end STUCK, in the same two forms, naming /rebase-project instead of retrying.

### 3.6 Exercise and Debug prompt contents

Both prompts lose the `Contract:`, `Project notes` and `Stack hints:` blocks and gain:
1. **Read first**: each file `ROLE_FILES` gives the role, under `<contractDir>`: the core `functional-verification.md`, then the exerciser's evidence and exercise files, or the debugger's debug file.
2. **Notes** at `<notesPath>`, with D3's method: `grep -n '^## ' <notesPath>` for the heading index; read every section whose heading names `<feature>`; grep for each file path, command, library, check skill and environment name your criteria and the stack-hint files mention, and read each hit's section (Read with offset and limit, heading to next heading). Writing (Exercise) appends a new `## Exercising <subject> (<date> run, <feature>, iteration N)` section with a shell append; correcting reads only that line's section, then edits it; re-read immediately before writing. With `feature` empty, the slug step is left out. These steps live in the prompts; the core's notes section states the policy in other words (D3, D23).
3. **Stack hints**: each path in `stackHintPaths`.
4. **Owner rulings**, only when `rulingsPath` is non-empty: "Read <rulingsPath> in full. These owner rulings are binding: a criterion the owner ruled on is not re-opened."
5. The Debug prompt's "contract below" wording names the debug file instead.
6. With `project` set, the `SCOPE` paragraph names the contract, rulings and stack-hint paths among the run's own paths that stay rooted in the orchestrating repository (3.3).

### 3.7 The task brief and the implementer prompt

Brief file `.trd-state/<feature>/briefs/<task-id>.md`: the filled "brief" rows of 3.2, beginning with `<task><id>`. Written by §3.5 before the phase dispatch; rewritten on a §4.4 retry.

Prompt built by `implement-phase.js`, no file text in it:

```text
You are implementing task <id> of <trd>. Read <contractDir>/task-implementer.md, then your brief <brief>.
If the brief is missing or empty, or its <task><id> is not <id>, change nothing and return
{ "status": "failed", "filesChanged": [], "error": "brief unreadable: <brief>: <reason>" }.
```

`task-implementer.md` states the same check in its own words, so the prompt and the file share no 120-character run (D23).

### 3.8 token-usage.js --starts

`node packages/core/scripts/token-usage.js --starts [--days N] [--root DIR] [--json]` prints, per agent type: count; median and maximum starting tokens (input + cache_creation_input_tokens + cache_read_input_tokens on the first assistant message that carries usage); median and maximum peak input tokens (the largest such sum on any assistant message of the transcript: the context the agent reached, which every file it reads by path adds to); median and maximum prompt characters (the first user message's content, string or joined text parts). Pure functions take one transcript's parsed lines; grouping reuses `agentTypeOf`. A transcript with no usage-bearing assistant message is counted under prompt size only.

`--root` is a directory of project folders, as `scanRoot` reads it: pointed at one project's own folder it finds nothing [ran]. Its default, `~/.claude/projects`, ignores `CLAUDE_CONFIG_DIR` [read]. To measure one project, point `--root` at a temporary directory holding a symlink to that project's folder under `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/`; `scanRoot` lists the root by name and reads each entry with `readdirSync`, which follows the link [read].

### 3.9 test/helpers/command-text.js generalisation

Adds `contractText(name, {root, tree})` and `contractFiles(name, {root, tree})`: core `contracts/<name>.md` in full, then each file in its `## Role files` table's File column (one row per file; the Read by column is prose for the session and not parsed), in table order. No such section: the core unchanged. A missing indexed file throws. `commandText` is unchanged. Because the table is the core's last section (D9), "core then role files" is the join.

### 3.10 Transcript assertions for the live run (BYPATH-T001)

1. The run ends with `═══ COMMAND COMPLETE: /implement-trd ═══` and the verification loop ran (a `Workflow` call to `verify-functional` and a verification report exist).
2. Each implementer's first message names `.trd-state/<feature>/briefs/<id>.md` and `.claude/contracts/task-implementer.md`, and both brief files exist.
3. At least one Exercise agent ran. Each Exercise first message (and Debug, if one runs) names the files `ROLE_FILES` gives its role and `.claude/verification-notes.md`. The deriver's first message names `.claude/contracts/functional-verification.md` and each file the core's `## Role files` table gives the deriver (O3: the derive rules, Must pass included, reach the role they govern).
4. The window check of D23: no implementer first message holds a 120-character run of `task-delegation.md` or `task-implementer.md`, and no deriver, Exercise or Debug first message holds one of the five verification contract files; none of these holds one of `.claude/verification-notes.md`, any `.claude/rules/*.md` file or the slot's CLAUDE.md. Sentences on the check's exemption list are skipped. Workflow-spawned prompts arrive indented two spaces per line; strip that first.
5. `token-usage.js --starts --json --root <tmp>`, where `<tmp>` is a temporary directory holding a symlink to the slot's project folder under `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/` (3.8), prints a row per agent type seen, with starting and peak input tokens; the output is saved as evidence.
6. Which copy a bare `Workflow({ name })` runs (OQ-2), in one check: a temporary copy of `packages/full` (made with `cp -RL`, never an edit of the repository) and the slot's `.claude/workflows/verify-functional.js` differ only by a marker in the first argument guard's message, `(plugin copy)` and `(slot copy)`. A headless session started with that copy as `--plugin-dir` calls `Workflow({ name: "verify-functional", args: {} })`; the error text it gets back names the copy that ran. The answer is recorded in the measurements file and closes OQ-2 (TR4). The slot's copy is restored before the main run.
7. Before figures for O15: the same fixture, run once with `--plugin-dir` set to a worktree of 35444848, gives the before `--starts` output. Only that output is taken from the run; items 2 to 4 are not applied to it.

## 4. Master Task List

### 4.1 Task ID Convention

`BYPATH-[CATEGORY][SEQ]`: B = build (libraries, workflows, Markdown contracts and commands, and their tests), D = documentation, T = testing (live).

### 4.2 Phase 1: Helpers, tooling and the red baseline

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BYPATH-B001 | Add `contractText` and `contractFiles` to test/helpers/command-text.js (3.9), with unit tests in test/helpers/command-text.test.js | D8, D9, O12 | `jest` | None | Tests cover: no `## Role files` returns the core byte for byte; two indexed files join after the core in table order; a missing indexed file throws naming it; an unrelated `contracts/<name>-x.md` is never read; `tree: 'claude'` reads .claude/; a two-column File / Read by table is read by its File column only. The existing `commandText` tests pass unchanged. Coverage of command-text.js at least 60% |
| BYPATH-B002 | Switch every test that reads `functional-verification.md` or `task-delegation.md` text to `contractText`, and every byte-identity check of them to compare each path of `contractFiles` in both trees. Known readers: contracts/functional-verification.test.js, commands/no-prd-objectives-prose, verify-command-surface, waived-defect-wording, owner-rules-wiring, lib/owner-rules.wiring, lib/fix-template, workflows/rm-shape, workflows/verify-functional (the KS-1/KS-2 test). Re-grep before editing. In contracts/functional-verification.test.js, change the two slices that end at a fixed later heading (line 127, `## The debugger's brief` to `## The notes file`; line 167, `## S-3` to `## The report shape`) to end at the next `## ` heading after their start (D9). List every assertion that compares positions of two headings, and confirm each holds under D9's join order | D9, D10, O7 | `jest` | BYPATH-B001 | No assertion is deleted and no matcher loosened; `git diff` on these files shows only how text is read and the two slice end bounds. On 35444848's contract text each changed slice returns the same string as before (shown once in the deliverables). The position-comparing assertions are listed in the task's deliverables with the files each spans. `npx jest --no-watchman` passes with no fewer tests than at 35444848 |
| BYPATH-B003 | Write packages/core/lib/workflow-inputs.js (3.5, D12, D20) with packages/core/lib/workflow-inputs.test.js; add the packages/full/lib symlink and the module to scaffold-delivery.test.sh's loaded list; mirror to .claude/lib | D12, D20, O5, O13, O12 | `jest` | None | Jest on temporary trees: a fixture of the base 35444848 workflow text gives exit 1 with one line naming the workflow, "no ROLE_FILES marker" and /rebase-project; a workflow whose `ROLE_FILES` spans several lines and lists files that exist gives 0; a removed listed file gives 1 naming the file; a `ROLE_FILES` entry of `../x.md` or `a/b.md` gives 1 naming the entry, and nothing outside `.claude/contracts/` is opened; a missing workflow file gives 1; a name with `/` or `..` gives 2. The test asserts that `.claude/lib/workflow-inputs.js` exists and is byte-identical to the packages/core copy, and that the packages/full/lib entry is a symlink resolving to it. Coverage at least 60%. `bats` on scaffold-delivery.test.sh passes and loads the new module |
| BYPATH-B004 | Add `--starts` to packages/core/scripts/token-usage.js (3.8, D7): starting tokens, peak input tokens and prompt characters per agent type; extend token-usage.test.js's temporary-tree tests | D7, O6, O15, O12 | `jest` | None | Tests on a temporary projects tree with two agent types check count, median and maximum of starting tokens, of peak input tokens (a transcript whose later turn carries more input than its first reports a peak above its start) and of prompt characters; the `--json` shape; a transcript with no usage; and a `--root` holding a symlink to one project folder. Existing token-usage tests pass unchanged. Coverage of the new functions at least 60% |
| BYPATH-B005 | Run `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19` and commit packages/core/templates/shipped-hashes.json (D18) | D18, O7 | | None | `bats -f "generate\|shipped-hashes" packages/core/scripts/rebase-engine.test.sh` passes all 13, where 2 fail at 35444848 |

### 4.3 Phase 2: Split the verification contract and pass it by path

B008 runs after B006, in a second wave. Nothing in /implement-trd dispatches either file before Step 8 (the derive pass runs at Step 3, before any phase), so this repository's own run is not affected by their landing here (D21).

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BYPATH-B006 | Split packages/core/contracts/functional-verification.md per 3.1 (D2, D9): the core keeps rows 0, 1, 11, 15, 16, 17 and gains the preamble sentence and the `## Role files` table (File, Read by) as its last section; four role files get their rows verbatim, the debug file holding rows 12, 13, 14 and 19 in that order. Add D3's notes policy to the core's notes section, in words that share no 120-character run with the prompts' method (D23). Change verify-app.md Mode 2 (packages/full/agents-lib/ and its .claude/agents/ mirror) to read the files its prompt names, and the notes as 3.6 says. Repoint packages/skills/verify-flow-as-built/SKILL.md:31 at the exercise file. Write the D14 heading test in contracts/functional-verification.test.js. Mirror | D2, D3, D9, D14, D23, O3, O9 | `jest` | BYPATH-B002 | Each of the 19 old `## ` lines (18 headings plus the fenced `## Untestable objectives`, listed literally in the test and counted as raw lines) appears exactly once across `contractFiles('functional-verification')`, and `## Untestable objectives` is still inside the same fence. The test asserts that each of the five files exists in both trees, byte-identical. `contractText` minus the added sentence, table and notes policy equals the old file's sections in the join order, apart from the four sentences D2 names as reworded, and no other (shown once in the deliverables by a diff). verify-app.md no longer names `packages/core/contracts/functional-verification.md`. `npx jest --no-watchman` passes |
| BYPATH-B008 | verify-functional.js takes paths (3.3, 3.6, D1, D3, D4, D6, D20): replace the three text arguments with the four path fields, add `ROLE_FILES` (D12), rebuild the Exercise and Debug prompts, extend `SCOPE`'s list of run-owned paths, update whenToUse. In the same change: verify-functional.test.js baseArgs; verify-functional-trd-sync.test.js and docs/TRD/functional-verification.md §3.3 to 35 fields; the D14 check that `ROLE_FILES` equals the `## Role files` rows; a new packages/core/workflows/inputs-by-path.test.js. Mirror. One task because the trd-sync test passes only when the workflow and the §3.3 interface change together | D1, D3, D4, D6, D12, D20, D23, O1, O2, O4, O5, O9, O13 | `jest` | BYPATH-B003, BYPATH-B006 | inputs-by-path.test.js, running the workflow through test-harness.js with `contractDir: ".claude/contracts"`, `notesPath: ".claude/verification-notes.md"`, three `stackHintPaths`, a `rulingsPath` and eight criteria through one Exercise and one Debug, asserts (investigation IC-1, IC-6, IC-7): every Exercise prompt names each file `ROLE_FILES.exerciser` lists, the notes path and each stack-hint path; every Debug prompt names the `ROLE_FILES.debugger` files and the notes path; no Exercise or Debug prompt contains a 120-character run of the five verification contract files, .claude/verification-notes.md, .claude/rules/*.md or CLAUDE.md, apart from the sentences on the test's exemption list, each named with the test that pins it (D23); every Exercise and Debug prompt is shorter than the notes file, its size read at test time; a non-empty rulingsPath appears with "binding" wording in every Exercise and Debug prompt, and none when it is ""; with `project` set, the PATH SCOPING paragraph names the contract, rulings and stack-hint paths among those that do not move, and the existing "checker CLI, the evidence directory, the state file" assertion still passes; today's argument shape throws an Error naming the missing field, "predates contracts by path" and /rebase-project; a non-string path argument throws. The workflow source has no match for `/a\.contract\b/` (`a.contractDir` is allowed). The same test runs `workflow-inputs.js check verify-functional --root <repository root>` against this repository's own `.claude/` and gets exit 0 (investigation IC-8, "today's gives 0"). `npx jest packages/core/workflows` passes |

### 4.4 Phase 3: Task contract, implement-phase, commands, docs and the live run

One phase, so one `implement-phase` dispatch whose prompts were all assembled, and whose workflow was loaded, before any of these tasks changed them (D21). Its waves run in this order: B007, then B009, then B010, then D001 and T001 together. **Once B010 has landed, the lead re-reads `implement-trd-3-delegation.md` and `implement-trd-4-phase-loop.md` from disk before any further `implement-phase` dispatch in this run**, including a §4.4 retry (TR5) and a `--reconcile` run the end-of-run audit chains. T001 is [LIVE] and is not deferred: a `[LIVE]` mark alone does not set a task aside (only a `Deferred by design` section does, `parseDeferred` in trd-parser.js, and this TRD has none), so a default run dispatches it. That is intended: O8 is must-pass and needs this run, and verification.md §1 authorizes the `fixtures` environment it uses.

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BYPATH-B007 | Split packages/core/contracts/task-delegation.md per 3.2 (D2, D15): the orchestrator's half stays and opens with the line 3.2 gives (not the implementer's instruction set; a step pasting this file into a prompt predates contracts by path and must end STUCK naming /rebase-project); the implementer's half moves to a new task-implementer.md with the 3.7 brief check. Add `## Role files` (File, Read by) to task-delegation.md naming task-implementer.md. Move fix-template.test.js:265 and rm-shape.test.js SITES to the new file with the same matchers. Add task-implementer.md to runtime-integrity.test.sh's named list. Write the D14 element test. Mirror | D1, D2, D14, D15, O3, O5, O10 | `jest` | BYPATH-B002 | Every implementer-facing element of the old file (3.2 rows marked implementer) is in task-implementer.md; every placeholder of the old per-task template is in task-delegation.md's brief template; the D15 retirement is the only rule not carried. A prose test finds the opening line before the file's first `## ` heading, naming `task-implementer.md`, "predates contracts by path", STUCK and /rebase-project. The test asserts both files exist in both trees, byte-identical. `npx jest --no-watchman` and `bats test/integration/tests/runtime-integrity.test.sh` pass |
| BYPATH-B009 | implement-phase.js takes briefs (3.4, 3.7, D1, D5, D20): require contractDir, read `rec.brief`, build the 3.7 prompt, add `ROLE_FILES` (D12), update the args comment and whenToUse. Move implement-phase.test.js baseArgs to `brief` plus contractDir. Add the IC-3 and IC-7 harness tests, and the D14 check that `ROLE_FILES` equals task-delegation.md's `## Role files` rows, in implement-phase.test.js. Mirror | D1, D5, D12, D14, D20, D23, O1, O5, O10, O13 | `jest` | BYPATH-B003, BYPATH-B007 | Harness tests: each implementer prompt names `<contractDir>/task-implementer.md` and its brief path, states the brief-unreadable return, and holds no 120-character run of task-delegation.md or task-implementer.md apart from the exemption list (D23); records carrying `prompt` with no contractDir throw naming `args.contractDir`, "predates contracts by path" and /rebase-project; a record with no brief is a failed task "no brief path for this task id in args.tasks.records", not dispatched, and the gate still runs; `ROLE_FILES` equals the `## Role files` rows; `workflow-inputs.js check implement-phase --root <repository root>` against this repository's own `.claude/` exits 0 (investigation IC-8). `npx jest packages/core/workflows/implement-phase.test.js` passes |
| BYPATH-B010 | Command side, both commands together (D1, D4, D5, D6, D12, D13, D19, D22). /implement-trd step files: 1-preflight (the check after 1.0, with the two STUCK forms of 3.5), 3-delegation §3.5 (write the brief, set `rec.brief`), 3-derive §3.6 step 2 (the deriver's prompt names `.claude/contracts/functional-verification.md` and the deriver's role files, `.claude/contracts/functional-verification-derive.md` and `.claude/contracts/functional-verification-evidence.md`, never their text; investigation IC-4), 4-phase-loop §4.2 (brief, contractDir) and §4.4 (stale fallback, same two forms), 8-verify §8.1 and §8.3 (paths, `rulingsPath: ""`). Core implement-trd.md: the Phase Loop line gains `, contractDir` (D22), and so does the copy implement-trd-split.test.js:378 pins. verify-build.md: step 2 check with the two STUCK forms, step 3 inputs, step 3a derive (core and the deriver's role files, as §3.6), step 4 dispatch block and its "34 fields" lines, the `--criteria` rulings fold and the fix loop step 0 fold to `owner-rulings.md` and `rulingsPath`, and step 0's "so the Judge applies them (D11)" corrected to name Exercise and Debug (OQ-1). Tests: verify-command-surface.test.js 34 to 35 throughout with a negative assertion for 34; verify-build-criteria.test.js 34 to 35 (:71, :77, :79, :120, :123); ship-primitives.test.js:799-812 "into `notes`" becomes "`rulingsPath`"; prose tests for IC-4, IC-6 (prose half), IC-8 (prose half) and the two STUCK forms; the D14 check on both derive texts. Before the final commit apply D19. Mirror. One task because verify-command-surface.test.js:276-335 requires both dispatch blocks to carry the same fields, so neither command can change alone | D1, D4, D5, D6, D12, D13, D14, D19, D22, O1, O4, O5, O11, O14 | `jest` | BYPATH-B003, BYPATH-B008, BYPATH-B009 | Neither derive text carries `<packages/core/contracts/functional-verification.md text>`; each names `.claude/contracts/functional-verification.md` and the deriver's two role files, and its list of role files equals the core's `## Role files` rows read by the deriver (D14; investigation IC-4, IC-5). Both dispatch blocks list the same 35 fields, each flat on one line. Prose tests show, for each command, that the preflight (or step 2) runs `workflow-inputs.js check` and that a non-zero exit ends on `═══ COMMAND STUCK: /<command> ═══` naming /rebase-project, or under `--chained` on `[STATUS: /<command>] RETURN → STUCK:` with no banner; §4.4 names /rebase-project for "no record with a prompt"; the fix loop and `--criteria` write `owner-rulings.md` beside the run's state file and pass its path. ship-primitives.test.js keeps its table-name and "whatever ... Written" assertions. `wc -c packages/core/commands/implement-trd.md` is at most 20,000 (19,994 with `, contractDir` at 35444848); verify-build.md within its 77,496 ceiling. `npx jest --no-watchman` passes |
| BYPATH-D001 | Update docs/reference/verification.md (line 82 "inside `stackHints`", and the contract sections cited at 150 and 208, to the role files and path fields) and docs/reference/implement-trd.md (briefs on disk under `.trd-state/<feature>/briefs/`, the preflight workflow check) | O14 | | BYPATH-B008, BYPATH-B010 | Neither page names `stackHints` or describes a pasted contract; each section it cites exists in the file it names; no claim that a command's behaviour changed beyond the O5 refusal |
| BYPATH-T001 | [LIVE] Write test/smoke/scenarios/implement-by-path.sh (D16) with the 3.10 assertions, run it in the `fixtures` environment, and save the transcript, assertion output and `--starts` JSON under .trd-state/<feature>/evidence/live/BYPATH-T001/, listed in the live manifest. Run the OQ-2 probe (3.10 item 6) and the before run against a worktree of 35444848 (3.10 item 7). Write docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md (D17): prompt length before (396,514 and 396,408 characters at 35444848) and after (the inputs-by-path harness with the real files and eight criteria); starting and peak input tokens per agent type, before and after; and which copy a bare `Workflow({ name })` ran | O8, O1, O2, O6, O15, D16, D17 | | BYPATH-B004, BYPATH-B010 | Assertions 1 to 5 of 3.10 pass on one run; the probe (item 6) and the before run (item 7) have run and their outputs are saved with the evidence. The evidence files exist and are in the manifest. The measurements file gives before and after figures for prompt length and for starting and peak input tokens, each with how it was measured, and names the copy the probe saw run |
| AMEND-001 | [test-gap] O3: no test pins each functional-verification heading to the role file that holds it (e.g. S-3 to exercise, cause vocabulary to debug); today's tests run on the joined text — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: functional-verification.test.js:396-402 checks only that each heading appears once across contractFiles; :169-176 checks S-3 position on joined text. BYPATH-B006 serves O3.) | O3 |  | None | [test-gap] O3: no test pins each functional-verification heading to the role file that holds it (e.g. S-3 to exercise, cause vocabulary to debug); today's tests run on the joined text no longer holds |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | Test helper, workflow check library, --starts report, hash catch-up (each with its own tests) | None | B001, B003, B004, B005 in parallel; B002 after B001 |
| 2 | Verification contract split, then verify-functional.js by path | B002, B003 | B006, then B008 |
| 3 | Task contract split, implement-phase.js, both commands, reference docs, [LIVE] run and measurements | Phase 2, B003, B004 | B007, B009 and B010 one wave each, in that order; then D001 and T001 in parallel (D21) |

### 5.2 Session Details

#### Phase 1
- **Session 1A**: BYPATH-B001 then BYPATH-B002 (@backend-implementer)
- **Session 1B**: BYPATH-B003 (@backend-implementer), parallel with 1A
- **Session 1C**: BYPATH-B004 (@backend-implementer), parallel with 1A
- **Session 1D**: BYPATH-B005 (@backend-implementer), parallel with 1A

#### Phase 2
- **Session 2A**: BYPATH-B006 then BYPATH-B008 (@backend-implementer), blocked by B002 and B003

#### Phase 3
- **Session 3A**: BYPATH-B007 then BYPATH-B009 then BYPATH-B010 then BYPATH-D001 (@backend-implementer), blocked by Phase 2 and B003
- **Session 3B**: BYPATH-T001 (@verify-app), blocked by B010 and B004, parallel with D001

After B010 lands, the lead re-reads `implement-trd-3-delegation.md` and `implement-trd-4-phase-loop.md` from disk before dispatching `implement-phase` again (D21, TR5).

### 5.3 Parallelization Map

```mermaid
gantt
    title Execution Plan (no time scale - dependency order only)
    dateFormat X
    axisFormat %s
    section Phase 1
    B001 helper: b1, 0, 1
    B002 tests to helper: b2, after b1, 1
    B003 workflow-inputs: b3, 0, 1
    B004 token-usage starts: b4, 0, 1
    B005 shipped hashes: b5, 0, 1
    section Phase 2
    B006 split verification contract: b6, after b2, 1
    B008 verify-functional paths: b8, after b6 b3, 1
    section Phase 3
    B007 split task delegation: b7, after b8 b3 b4 b5, 1
    B009 implement-phase briefs: b9, after b7, 1
    B010 commands: b10, after b9, 1
    D001 reference docs: d1, after b10, 1
    T001 live run: t1, after b10, 1
```

### 5.4 Critical Path

BYPATH-B001 → BYPATH-B002 → BYPATH-B006 → BYPATH-B008 → (Phase 3) BYPATH-B007 → BYPATH-B009 → BYPATH-B010 → BYPATH-T001 (BYPATH-D001 runs beside T001). B007 waits for Phase 2 by design (D21), not by dependency.

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | constitution.md Quality Gates | workflow-inputs.js, token-usage.js --starts functions, test/helpers/command-text.js |
| Integration Tests | 50% when applicable | constitution.md Quality Gates | Not applicable as a coverage figure: no new code crosses a seam between components. The workflow harness tests (B008, B009) and the [LIVE] run (BYPATH-T001) prove the command-to-workflow-to-agent path |

Behaviour preserved (O7): `npx jest --no-watchman`, `pytest packages/router/tests` and the BATS files `test/integration/tests/runtime-integrity.test.sh`, `packages/core/scripts/scaffold-project.test.sh`, `packages/core/scripts/rebase-engine.test.sh` and `scaffold-delivery.test.sh` pass; no test file is deleted and the test count is not below 35444848's (investigation IC-10).

### 6.2 Code Quality Standards

CLAUDE.md Security Considerations: workflow-inputs.js reads files and starts no subprocess, and validates its names (D20). The new smoke scenario quotes every variable and uses `set -uo pipefail` as its siblings do.

### 6.3 Security Requirements

| ID | Requirement | Source |
|----|-------------|--------|
| SR1 | workflow-inputs.js never reads outside `<root>/.claude/workflows/` and `<root>/.claude/contracts/` (O13, D20) | constitution.md "Input validation present"; CLAUDE.md "Path Traversal Prevention" |
| SR2 | S-1 (the credential rule) stays in the core, which every role reads, so no role loses it in the split (3.1 row 16) | domain-derived: the investigation names S-1 as a rule whose loss makes verification report on the wrong basis; a credential rule read by fewer roles is a weaker credential rule |

### 6.4 Performance Requirements

None asked for. O2 asks that prompt length stop depending on file sizes and that before and after be recorded, not that it reach a figure.

## 7. Risk Assessment

### 7.1 Risks Imported from the investigation

| ID | Risk | Technical Mitigation |
|----|------|---------------------|
| R1 | Mixed versions arise because /rebase-project keeps an owner-edited framework file as a conflict (investigation grounding, rebase-engine) | D1 both directions; BYPATH-B003 and B010 tests |
| R2 | Roadmap item 2 edits the same /verify-build dispatch step and is not merged at 35444848 | D19 |

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | A test compares positions of two headings that end up in files whose join order reverses them | Low | Med | D2 keeps vocabulary, keys, brief and report shape together in the debug file in their old order, and D9 fixes the table position, file order and the two slice bounds; a simulated join passes every position and slice the contract test reads [ran]. BYPATH-B002 still lists every position assertion first. A case the order cannot keep stops B006 for /refine-trd rather than loosening the test |
| TR2 | verify-build.md cannot absorb its edits within 77,496 bytes | Med | Med | D13 replaces its own description of the inputs with the existing §8.3 citation. If still over, BYPATH-B010 stops for /refine-trd; the ceiling is not raised |
| TR3 | An exerciser misses a relevant notes section because the search method finds nothing for its criteria | Med | Low | The feature-slug rule reads every section from this feature's earlier runs; T001 shows the method followed on one run |
| TR4 | A bare `Workflow({ name })` resolves to a plugin copy, so the preflight checks the wrong file | Low | Med | OQ-2; T001's probe (3.10 item 6) records which copy runs, and T001 runs in a scaffolded slot whose `.claude/workflows/` holds the new copies |
| TR5 | A retry of Phase 3 inside the same run, after B009 has replaced `implement-phase.js`, throws: the lead still holds the old §3.5 and §4.2 and sends old-shape records to the new workflow | Low (process.md: no retry across 279 tasks and 11 features) | Med | D21's re-read prevents it once B010 has landed. Otherwise the recovery is `/implement-trd --resume`, which reads the step files from disk. If B010 is itself the task that failed, the files on disk are still the old ones and the resumed dispatch throws the same way; finish B010 on the branch first (by hand or with /amend, which dispatches no `implement-phase`), then resume |

### 7.3 Contingency Plans

**TR1, TR2 Contingency**: the task stops and reports; /refine-trd decides between a different file order (TR1) or moving further text out of verify-build.md under roadmap item 2 (TR2).

**TR5 Contingency**: as its mitigation; the throw names the missing field and /rebase-project, which in this repository means the step files, not the plugin, are behind.

## 8. Non-Goals (Scope Boundaries)

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Pruning or restructuring the content of .claude/verification-notes.md | Roadmap fence and item 4 decision (owner call, 2026-12-21); investigation "not absorbed" |
| NG2 | Passing the `checks` argument (verification skills' SKILL.md text) by path | Investigation "not absorbed": not a contract, notes or rules file, and already sliced per criterion |
| NG3 | Giving the Judge the owner rulings, or any contract text | Investigation "not absorbed" and OQ-1: it would change what a verdict is |
| NG4 | The always-loaded rules, CLAUDE.md and the router hint | Roadmap fence; covered by docs/plans/fix-always-loaded-context/ |
| NG5 | Splitting any command file, including verify-build.md and audit-build.md | Roadmap fence and item 2 |
| NG6 | Any change to a command's steps, flags, gates, banners or defaults beyond O5's refusal | Roadmap fence (O11) |
| NG7 | Measuring bytes loaded per feature across the whole pipeline | Roadmap item 5 |
| NG8 | Changes to constitution.md, stack.md, verification.md, ship.md or design.md | Roadmap fence: owner-governed files |
| NG9 | Lowering ordinary implementer start tokens | Roadmap item 4 brief: that floor is rules, tools and skills, which this feature does not touch |
| NG10 | Passing the design workflows' inputs by path: `create-design.js`, `audit-design.js` and `sync-design.js` still paste rules, conventions, rubric and capture text (args such as `designRules`, `conventions`, `rubric`, `capture`) [read]. No new source test is added for them | Adversarial review of this TRD, decision 3 (2026-12-21); roadmap item 4 names the verification workflow, `implement-phase.js` and the derive dispatches only |

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram and renders no data; it moves prompt text and changes workflow arguments.

## Verification Environment

**Environment**: local (every build task); fixtures for BYPATH-T001
**Refresh**: local: none declared. fixtures: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: `claude --remote` sessions and failures that occur only on the GitHub Actions runner (verification.md §5). Locally: whether a bare `Workflow({ name })` resolves to the project's copy (OQ-2) is observable only in a fixtures slot; BYPATH-T001's probe observes it there.

## 9. Task Grounding

### BYPATH-B001
- **Touches:** `test/helpers/command-text.js`, `test/helpers/command-text.test.js` [read]
- **Reuse:** in the same helper, `TREES`, `REPO_ROOT`, the fence-masked index lookup (`findIndexSection`, `function findIndexSection(lines)`) and the table parse in `load()` (`headerCells.indexOf('File')`, `path.basename` of the cell). They use `maskFencedLines`, `findSection` and `findTables` from `packages/core/lib/trd-parser.js` [read]. Parameterise the heading and core path (`Step files` / `commands/` vs `Role files` / `contracts/`); do not write a second parser.
- **Follow:** `command-text.test.js`'s `put()` / `split()` temp-root cases, including "never reads an unrelated contracts/<name>-x.md" and "throws naming a missing indexed file" [read].
- **Careful:** `commandText` splices step files in at the end of the index section (`splitAt`); `contractText` is the whole core and then the files, with no splice. `findSection` matches loosely, so keep the exact level-2 narrowing loop [read]. The existing cases pin the error words `File column` and `unknown tree` [read]. The helper reads one file name per `File` cell, one row per file; 3.1's `## Role files` table (File, Read by; one row per role file) is that shape [read].

### BYPATH-B002
- **Touches:** under `packages/core/`: `contracts/functional-verification.test.js` (`CORE_PATH` / `MIRROR_PATH`, :7-8), `commands/no-prd-objectives-prose.test.js` (`MIRRORED`; `describe.each(['packages/core', '.claude'])` at :167; raw `read(...functional-verification.md)` at :195, :205), `commands/verify-command-surface.test.js` (`CORE_CONTRACT` :998 used at :1020; mirror `test.each` :1039; reads at :1139, :1732), `commands/waived-defect-wording.test.js` (`FILES` :12, mirror `test.each` :38), `commands/owner-rules-wiring.test.js` (`const contract = read(...)` :10), `lib/owner-rules.wiring.test.js` (`content()` / `bodies()` over `WIRED`), `lib/fix-template.test.js` (:265, `NOT prior art`), `workflows/rm-shape.test.js` (`readWhole` :17, `SITES` :150), `workflows/verify-functional.test.js` (KS-1/KS-2 test, :2597) [read]
- **Reuse:** `contractText` / `contractFiles` (B001). The file-by-file parity shape already used for commands in `lib/owner-rules.wiring.test.js` `bodies(f, tree)` [read].
- **Replaces:** the direct `fs.readFileSync` / `read()` calls of the two contracts listed above, and the single-path constants `CORE_PATH`, `MIRROR_PATH` and `CORE_CONTRACT` where nothing else uses them; delete what becomes unused. In `contracts/functional-verification.test.js`, the fixed end bounds `coreText.indexOf('## The notes file')` (:127) and `coreText.indexOf('## The report shape')` (:167) of the two section slices, which become "the next `## ` heading after the start" (D9) [read].
- **Careful:**
  - `lib/functional-verification.test.js` reads neither contract: its matches are PRD path strings and the module path [ran: grep]. Do not edit it.
  - Position-comparing assertions, all in `contracts/functional-verification.test.js` unless said: vocabulary < cause keys < debugger's brief; the slice from `## The debugger's brief` to `## The notes file`; S-2 < S-3 < `## The report shape`; the S-3 slice to the report shape; the screenshot-rule slice (evidence to locator); `## Tier 1` < `## Check criteria`; the `Parts` paragraph slice. In `no-prd-objectives-prose.test.js` the `between()` slices all stay inside the deriving section [read]. Under the revised D2 and D9 (vocabulary, keys, brief and report shape together in the debug file, in old order; the two slices bounded at the next `## ` heading) every one of them holds: a simulated join of the real file gives vocabulary 33182 < keys 37498 < brief 42219, S-2 5978 < S-3 32207 < report shape 47286, `## Tier 1` < `## Check criteria`, and the two re-bounded slices, the evidence-to-locator slice, the `Parts` paragraph and the `\n---\n`-bounded vocabulary and keys sections each equal their 35444848 text [ran: simulated join]. The original order failed the first two [ran]. Stop and report (TR1) if a re-grep finds another.
  - `no-prd-objectives-prose.test.js` names trees `'packages/core'` / `'.claude'`; the helper takes `'packages'` / `'claude'` [read].
  - `test/integration/tests/runtime-integrity.test.sh` only byte-compares `task-delegation.md` and cannot use the helper; B007 edits it [read].
  - Same files later: `contracts/functional-verification.test.js` (B006), `fix-template.test.js` and `rm-shape.test.js` (B007), `verify-functional.test.js` (B008), `verify-command-surface.test.js` (B010). All are downstream of this task, so they serialize after it.

### BYPATH-B003
- **Touches:** `packages/core/lib/workflow-inputs.js`, `packages/core/lib/workflow-inputs.test.js`, `packages/full/lib/workflow-inputs.js` (new symlink to `../../core/lib/workflow-inputs.js`), `.claude/lib/workflow-inputs.js`, `test/integration/tests/scaffold-delivery.test.sh` (the `for m in trd-parser task-graph ...` list in "delivered lib modules are real files that load") [read]
- **Reuse:** `copy_libs()` in `packages/core/scripts/scaffold-project.sh` already delivers every `$PLUGIN_DIR/lib/*.js` with `cp -L` and skips `*.test.js`; no scaffold edit [read].
- **Follow:** the CLI shape of `packages/core/lib/owner-rules.js` (`const USAGE`, `main(argv)` returning the exit code, `if (require.main === module) process.exit(main(...))`) [read]; the symlink assertion in `lib/owner-rules.wiring.test.js` (`isSymbolicLink` / `realpathSync`) [read].
- **Careful:**
  - Workflow files open with `export const meta`: read them as text, never `require` them [read]. The `ROLE_FILES` object spans lines (two roles and five names in verify-functional); take every quoted string between `const ROLE_FILES = {` and its matching `}`.
  - No workflow declares the marker today; B008 and B009 add it [ran: grep], and each runs this check against the repository's real workflow (their acceptance), so a `ROLE_FILES` text this parser cannot read fails a test rather than a live preflight. Tests need temp `--root` trees, and against this repo's current `.claude/` the check correctly exits 1.
  - SR1: the file names listed inside the marker also reach a path join, so only plain basenames are accepted (3.5, D20); test that `../x.md` is reported, not opened.
  - Keep the `require.main` guard: the scaffold test `require`s the delivered module [read].
  - The runtime-integrity folder-pair test skips a file absent from either side (`if not os.path.isfile(fa) or not os.path.isfile(fb) ...: continue`, :264), so a forgotten `.claude/lib` copy passes it. Assert existence and parity in this task's own test (acceptance) [read].
  - `implement-trd-split.test.js` resolves every `implement-trd §N` citation in `.js` and `.md` under `packages/core`; cite only real sections [read].

### BYPATH-B004
- **Touches:** `packages/core/scripts/token-usage.js`, `packages/core/scripts/token-usage.test.js` [read]
- **Reuse:** `agentTypeOf(file)`, `subagentFiles(dir)`, the project/session walk and `mtimeMs < since` pre-filter in `scanRoot(root, since)`, and the `arg()` flag parser in `main()` [read]. Add the pure functions to the existing `module.exports`.
- **Follow:** the temp-tree CLI tests, `describe('the CLI over a temp projects tree'` with `put()` / `run()` [read].
- **Careful:**
  - `readFile()` JSON-parses only lines containing `"usage"`, so the current scan never sees the first user message; `--starts` needs its own line parse [read].
  - In real subagent transcripts line 1 is `type: "user"` with string content (the prompt); later `user` lines with `isMeta: true` carry text-part arrays. Take the first user line only [ran: three transcripts].
  - `--root` is a projects directory holding project folders. Pointed at one project folder, the script reports 0 transcripts [ran].
  - `--days` defaults to 7. Main-session files are tagged `main` by `scanRoot`; TRD 3.8 and D7 speak of subagent transcripts only.
  - Not vendored into `.claude/` (D7); `packages/full/scripts` is a symlink to `../core/scripts` [read]. Update the header's `node token-usage.js [...]` usage line.
  - Peak input tokens (O15) need every usage row of a transcript, not only the first: `readFile()` already collects them for the other reports, but `--starts` keeps its own pass so it can pair the first user line with the usage rows of the same file [read].
  - `scanRoot` iterates `readdirSync(root)` by name and opens each entry with `readdirSync`, which follows a symlink, so a temporary root holding a symlink to one project folder measures that project alone (3.8) [read]. The default root is `path.join(os.homedir(), '.claude', 'projects')` (:238) and ignores `CLAUDE_CONFIG_DIR` [read].

### BYPATH-B005
- **Touches:** `packages/core/templates/shipped-hashes.json` [ran]
- **Reuse:** `packages/core/scripts/generate-shipped-hashes.sh`, mode `--append <tag>` (`do_append`). It renders the tag with that tag's own scaffold and only ever adds hashes. Do not edit the JSON by hand. [read]
- **Careful:**
  - Tag `v4.17.19` exists, is an ancestor of HEAD, and the clone is not shallow. [ran]
  - A dry run into a scratch copy (`--list <copy>`) added five file hashes and the tag `"v4.17.19"` (15 diff lines), and `--check --list <copy>` then exited 0 with `history: checked`. [ran]
  - At 35444848 the two failing tests are "generate --check: exits 0 on the committed files" and "generate --check: a retired entry covers a listed path no render ships"; the other 11 of 13 pass. [ran]
  - Run the acceptance filter as `bats -f 'generate|shipped-hashes' packages/core/scripts/rebase-engine.test.sh`. The TRD row's source text has `\|` (table escaping); passed literally it matches 0 tests and exits without proving anything (`bats -c`: 0 against 13). [ran]
  - No other task in this TRD writes this file. New contract and lib files from B003, B006 and B007 are not added here; the list only gains files from tagged releases. [read]

### BYPATH-B006
- **Touches:** `packages/core/contracts/functional-verification.md`; new `functional-verification-{derive,evidence,exercise,debug}.md` beside it; all five under `.claude/contracts/`; `packages/core/contracts/functional-verification.test.js`; `packages/full/agents-lib/verify-app.md` and `.claude/agents/verify-app.md`; `packages/skills/verify-flow-as-built/SKILL.md` and `.claude/skills/verify-flow-as-built/SKILL.md` [read]
- **Reuse:** `contractText` / `contractFiles` from B001 in `test/helpers/command-text.js` for the D14 test. Do not write a second joiner. [inferred]
- **Replaces:**
  - In `verify-app.md` Mode 2, the paragraph beginning `**Binding instructions**: read \`packages/core/contracts/functional-verification.md\` in` (source line 264, mirror 268), including "in full". [read]
  - In `verify-flow-as-built/SKILL.md:31`, the citation `(\`functional-verification.md\`, "The four stack hint rows")` moves to `functional-verification-exercise.md`. [read]
  - The moved sections leave the core entirely. Keep no copies or stubs. [inferred]
- **Follow:** the merged split's verbatim move and index table (`## Step files` in `implement-trd.md`, read by `commandText`). [read]
- **Careful:**
  - The order tests hold under the revised D2 and D9, once B002 has re-bounded the two slices: "the section sits after the cause vocabulary and before the debugger brief" holds inside the debug file, and the debugger's-brief and S-3 slices end at the next `## ` heading [ran: simulated join, see B002]. Keep each role file's sections in their old relative order, each with its trailing `---` line: the cause-vocabulary, cause-keys and `Parts` tests cut at `\n---\n` or `---` [read]. If a test still fails on order, stop for /refine-trd (TR1); do not loosen it.
  - The file has 18 real `## ` headings. `## Untestable objectives` (line 119) sits inside the `\`\`\`markdown` fence (lines 99-122) of "Deriving the success definition", so 3.1 rows 2 and 3 are one block: move them together, and have the D14 test count raw lines to reach 19. [read]
  - The runtime-integrity mirror test skips a file missing from either tree (`if not os.path.isfile(fa) or not os.path.isfile(fb) ...: continue`), so it does not prove the four new files were mirrored. Assert existence and byte equality of all five in the D14 test. [read]
  - `.claude/agents/verify-app.md` is not a byte copy of the source: it carries a generated `skills:` list and `ENSEMBLE:SKILLS` block. Apply the same edit to both; never `cp` over it. [ran]
  - Text that the verbatim move leaves wrong: the preamble's "this file is the whole of what they need" [read]; "see the cause vocabulary below" in the four-statuses section (core; the vocabulary goes to `-debug`, which the exerciser and deriver do not read) [read]; "See \"Check criteria,\" below" in the derive section (now in `-evidence`) [read]. Reword these three, and the notes section's "read at the start of every Exercise stage" (next bullet), and nothing else: D2 names them and the acceptance allows exactly these. "see Cause keys above" in the debugger's brief stays true: the keys precede the brief in the debug file. "see \"The exercise discipline\", below" (contract line 201) sits in the stack-hint rows, which move to `-exercise` ahead of the exercise discipline, so it stays true [read].
  - The notes section moves with "read at the start of every Exercise stage", and `verify-app.md` (`### The notes file`, source line 334) says the same. Both contradict O9 once D3's method is added; reconcile the wording there. [read]
  - B008's test rejects any 120-character run of a verification contract file in an Exercise or Debug prompt, and the new notes wording gets no exemption (D23). State D3's policy in the core in words of its own; the step-by-step method lives in the prompts (3.6). [inferred]
  - `implement-trd-8-verify.md:430` cites `contracts/functional-verification.md` for the `covers` hash rule, which moves to `-evidence`. That file belongs to B010; do not edit it here. [read]
  - `owner-rules-wiring.test.js` needs `owner-rules.js path stack.md` and `path verification.md` somewhere in the joined text; the move keeps both (hint rows, debugger's brief, S-2). [read]
  - `contracts/functional-verification.test.js` is also edited by B002 (serialized by the dependency). [read]

### BYPATH-B007
- **Touches:** `packages/core/contracts/task-delegation.md`, new `packages/core/contracts/task-implementer.md`, both under `.claude/contracts/`; `packages/core/lib/fix-template.test.js`; `packages/core/workflows/rm-shape.test.js`; `test/integration/tests/runtime-integrity.test.sh`; a test file for the D14 element check (none exists for this contract; `packages/core/contracts/task-delegation.test.js` would sit beside its siblings) [read]
- **Reuse:** `contractText` / `contractFiles` (B001); the existing `SENTENCE` and `SITES` table in `rm-shape.test.js` and the `/NOT prior art/` matcher in `fix-template.test.js` ("the contract warns <decision> is NOT prior art") [read]
- **Replaces:**
  - The "Two audiences, one file" preamble. [read]
  - "Emit the `<evidence_key>` whenever a `<grounding>` element is emitted." (D15), and the now-stale words "evidence key included" and "A key with nothing to key is noise" in the `<grounding>` comment. Keep "Omit the whole element". [read]
  - The `<evidence_key>` block and every fixed `<instruction>` leave the brief template. No copies stay behind. [inferred]
- **Follow:** the `## Role files` table shape B006 and the B001 parser use (File and Read by columns, one row per file), as the last section. [inferred]
- **Careful:**
  - The `SITES` entry is `'packages/core/contracts/task-delegation.md'` (rm-shape.test.js, line 150). The scratch-folder sentence must be verbatim in `task-implementer.md`. [read]
  - In `runtime-integrity.test.sh` add `task-implementer.md` to both parallel arrays (`core_files` and `claude_files`) at the same index. This named list, unlike the folder-pair test, fails on a missing mirror. `TASK_DELEGATION_MD` in `setup()` is defined and unused. [read]
  - Keep `## Autonomy` last in `task-implementer.md`: the `<open_question>` instruction says "see the autonomy note at the end of this file". [read]
  - `implement-trd-3-delegation.md` (line 88) still calls `packages/core/contracts/task-delegation.md` "the complete, binding per-task instruction set", and line 100 says "evidence key included". B010 owns that file. Until B010 lands, a lead that assembles prompts from the split file sends implementers none of the fixed instructions. For this repository's own run, D21 puts B007 in the same phase as B009 and B010, whose prompts were assembled from the unsplit file before dispatch; for any other project, the new opening line makes an old step file stop rather than paste the orchestrator's half. [read]
  - Write the opening line so a lead reading the file under the old §3.5 cannot miss it: first line after the title, before any `## ` heading, naming `task-implementer.md`, "predates contracts by path", STUCK and /rebase-project. [inferred]
  - `implement-trd-1-preflight.md:164` cites `task-delegation.md`'s `<strategy_instructions>`; that element stays, so the citation holds. [read]
  - `fix-template.test.js` and `rm-shape.test.js` are also edited by B002 (serialized by the dependency). No file is shared with B006. [read]

### BYPATH-B008
- **Touches:** `packages/core/workflows/verify-functional.js` and `.claude/workflows/verify-functional.js` (identical today [ran]); `verify-functional.test.js`; `verify-functional-trd-sync.test.js`; new `inputs-by-path.test.js`; `docs/TRD/functional-verification.md` [read]
- **Reuse:** `readScript`, `runWorkflow`, `makeAgentStub` in `packages/core/workflows/test-harness.js`; the throw style of the existing guards ("verify-functional: args.evidenceDir (the evidence directory) is required"); `FEATURE` (`const FEATURE = a.feature || ''`); `contractFiles` (B001) for the role-table check [read]
- **Replaces:**
  - `const CONTRACT`, `const NOTES`, `const STACK_HINTS` (lines 60-62) and the comment "same idiom as NOTES/STACK_HINTS above". [read]
  - The `Contract:` / `Project notes` / `Stack hints:` blocks in `buildExercisePrompt` (715-717) and `buildDebugPrompt` (1287-1289). [read]
  - "You own .claude/verification-notes.md (D6): read it before you start" (746), which contradicts D3. [read]
  - "in the contract below" (1281). [read]
  - In `verify-functional.test.js` `baseArgs` (line 29): `contract`, `notes`, `stackHints`. [read]
  - In the functional-verification TRD: the three interface fields, the comment "// args -- 28 fields" above the interface (already stale), and the `args.notes` / `args.stackHints` / `args.contract` bullets under "What the debugger receives" (near line 1115, amend inline as that document does). [read]
- **Follow:** `const KS_1` / `CAUSE_KEY_PATTERN_SOURCE`: a literal in the workflow that a test pins to the contract. [read]
- **Careful:**
  - The trd-sync test counts every `a.<name>` in the source, comments included (34 today, 35 after), and reads interface members at exactly two-space indent. It also requires the TRD's `**Version**` and `**Last Updated**` to match the newest changelog row. [read]
  - `SCOPE` (547-560) says every SOURCE and CONFIG path resolves against `args.project` and lists the exempt run artifacts. Add the contract, rulings and stack-hint paths to the exempt list (3.3), or a run with `project` set reads them from the target repo. The test "exempts the run-owned paths ..." (`verify-functional.test.js:854`) pins "checker CLI, the evidence directory, the state file": extend the sentence after those words. [read]
  - `feature` is optional. With `""`, "read every section whose heading names <feature>" means every section; omit that step then. [inferred]
  - `rm-shape.test.js` requires the scratch-folder sentence to remain in this file. That sentence reaches Debug prompts always and Exercise prompts when a lane has a `createCommand`, and it is verbatim in `task-delegation.md` (after B007, `task-implementer.md`) and `implement-trd-3-delegation.md`. Sample the 120-character runs from the five verification contract files, the notes, the rules and CLAUDE.md, as D23 says; sampling every contract fails. With empty contract, notes and stack-hint arguments, today's Exercise and Debug prompts share no 120-character run with any of those files [ran: harness run, both prompts].
  - The Judge prompt keeps `KS_1`, which is a contract sentence, so the no-window assertion applies to Exercise and Debug only. [ran]
  - The Judge prompt's "(which owns .claude/verification-notes.md, D6)" (line 1136) is not a read instruction and can stay. [read]
  - The commands still send the old 34-field shape until B010; `verify-command-surface.test.js` compares the two command dispatch blocks with each other, not with this workflow, so this task stays green. [read]
  - No file here is shared with B009, which runs in Phase 3 (D21). [read]

### BYPATH-B009
- **Touches:** `packages/core/workflows/implement-phase.js`, `packages/core/workflows/implement-phase.test.js`, `.claude/workflows/implement-phase.js` (mirror, identical today [ran `diff -q`])
- **Reuse:** `readArgs(args)` and `const a = readArgs(args)` (:67); the `throw new Error('implement-phase: args.<x> ... is required')` guard style from `if (!TRD)` (:75); the existing `missingRecord` path (`return Promise.resolve({ id, missingRecord: true })`, :170), which already records a failure, dispatches nothing for that id and still runs the gate; `TASK_RESULT_SCHEMA` (:146) already has `status`, `filesChanged`, `error` with `additionalProperties: false`, so the brief-unreadable return needs no schema change [read]. Tests: `readScript`/`runWorkflow`/`makeAgentStub`/`makeParallelStub` from `./test-harness` [read]
- **Replaces:** `!rec.prompt` (:166) and `agent(rec.prompt, opts)` (:192); the error literal `'no record with a prompt for this task id in args.tasks.records'` (:200); the header comment "each task's fully-assembled delegation prompt" (:22) and the `args:` comment `records: (Task & { prompt: string, agentType?: string })[]` (:28); "pre-assembled every prompt this script needs" in `meta.whenToUse` (:4). In the test file, every `prompt:` record (`baseArgs`, the wave-sequencing and agentType tests, the two `every record must appear in a wave` tests at :359 and :374) becomes `brief:` [read]
- **Follow:** the `agentType` default comment block and `opts.agentType = rec.agentType || 'backend-implementer'` stay as they are [read]
- **Careful:** put the `contractDir` check beside the other arg guards, before the `if (WAVES.length === 0)` early return (:116), or an old command's resume with nothing left would skip the refusal [read]. The old literal at :200 is what the new §4.4 matches to detect a stale workflow (B010), so do not keep it in the new file. Workflow-spawned agents receive the prompt inside a harness preamble with every line indented two spaces [ran: real transcripts]; harness tests see the unwrapped string. The 3.7 check also goes into `task-implementer.md` (B007), worded differently: no exemption covers it (D23) [inferred]. `ROLE_FILES` here is `{ implementer: ['task-implementer.md'] }`; the D14 check reads task-delegation.md's `## Role files` through `contractFiles` (B001) [inferred]. B008 edits sibling files in `packages/core/workflows/` but not these

### BYPATH-B010
- **Touches:** `packages/core/contracts/implement-trd-1-preflight.md`, `implement-trd-3-delegation.md`, `implement-trd-3-derive.md`, `implement-trd-4-phase-loop.md`, `implement-trd-8-verify.md`, `packages/core/commands/implement-trd.md` (the Phase Loop line, :84, D22), `packages/core/commands/implement-trd-split.test.js` (the pinned copy of that line, :378), `packages/core/commands/verify-build.md`, `packages/core/commands/verify-command-surface.test.js`, `packages/core/commands/verify-build-criteria.test.js` (34 fields at :71, :77, :79, :120, :123), `packages/core/contracts/ship-primitives.test.js`, new prose tests, and the `.claude/contracts/` and `.claude/commands/` mirrors [read]
- **Reuse:** `node .claude/lib/owner-rules.js path <file>` for the two rule paths (`pathFor` in `packages/core/lib/owner-rules.js` returns the copy to use) [read]; `workflow-inputs.js check` (B003); `commandText('implement-trd')` from `test/helpers/command-text.js` for prose tests; `extractDispatchFields` in `verify-command-surface.test.js` (one flat `name,` or `name: value,` per line) [read]
- **Replaces:** rewrite or delete each of these:
  - §3.5 (`### 3.5 Assemble each task's delegation prompt`, delegation file :86): the closing line "The assembled string is `rec.prompt`" (:237), and "prompt" wording for appended elements (`<check_battery>`, `<live_evidence>`, `<discovered>`, `<beads>`, the `tdd` corrective note) becomes brief wording; also :8 and :10
  - §4.2: `prompt: assembledPrompt(id)` in the `Workflow({ name: "implement-phase"` block
  - §3.6 (derive file): "the prompt already carries the contract" (:191), the `<packages/core/contracts/functional-verification.md text>` placeholder (:198), "the contract text passed in the prompt is the entire instruction set" (:241)
  - §8.1 (8-verify :36) "with the same contract"; §8.3 the "Read `.claude/verification-notes.md` ... as `contract`" paragraph (:404-410) and the `contract,` `notes,` `stackHints,` lines (:493-495)
  - verify-build.md: :202 inputs bullet; :283 "with the same contract text"; :287 placeholder; :310-313 "SAME contract ... Passing the contract"; :406 "All 34 fields"; :447-449; :490 and :763 "34 fields"; :749-752 and :832-834 "into `notes`"; :834 "so the Judge applies them (D11)" (false today: `NOTES` reaches only `buildExercisePrompt` and `buildDebugPrompt` [read])
- **Follow:** the STUCK-under-`--chained` convention in `implement-trd-3-beads.md` (:30, `RETURN → STUCK` with no banner) [read]; §3.6's existing "source goes by file path, never pasted" rule
- **Careful:**
  - `verify-build.md` is exactly 77,496 bytes, its ceiling in `command-size.test.js`: zero headroom [ran]. The dispatch block (:445-480) is about 5,200 bytes and is where the offset is [ran]
  - Keep the two-space indent in the dispatch block: `verify-build-criteria.test.js` extracts fields with `/^\s{2}([A-Za-z]+)/` [read]
  - `rm-shape.test.js` requires the scratch-folder sentence in `commandText('implement-trd')`; its only copy is the `<scratch_folders>` bullet at delegation :128 [ran grep]. TRD 3.2 moves the element to `task-implementer.md`; do not delete the sentence from §3.5 outright
  - The sweep file has no TRD and verify-build `--chained` (sweep file or `--criteria`) ends on a `RETURN` line, never a banner: a failed check there must too [read]
  - A missing `.claude/lib/workflow-inputs.js` also exits non-zero (Node module-not-found); the STUCK line should still name `/rebase-project` [inferred]
  - §4.4's retry goes back through Step 4.1, not §3.5, so say there that the brief is rewritten [read]
  - `--criteria` folds both ruling tables, the fix loop only `## Owner rulings`; the retry dispatch reuses the same `rulingsPath` (it is not in the "except" list at :763-766). Pass `""`, not a stale file, when the plan has no rows [read]
  - `verification.md` may not exist in a project (today passed as `""`); say what `stackHintPaths` holds then [inferred]
  - Core `implement-trd.md` changes in one line only (D22): line 84 gains `, contractDir`, 13 bytes, taking it from 19,981 to 19,994 of the 20,000 `command-size.test.js` allows (`BUDGET = 20000`) [ran]. `implement-trd-split.test.js` pins the whole Phase Loop block verbatim ("D4 keeps it unchanged", :378); update its copy of the line, nothing else in the block [read]
  - origin/main is still 35444848 [ran: `git fetch`, 2026-12-21]. Open PR #288 (fix-always-loaded-context, not merged) edits `verify-build.md`, `implement-trd.md` and `verify-command-surface.test.js`, but its branch is based on b2626528, before the split, and carries the unsplit 215,721-byte `implement-trd.md` [ran], so what it leaves of the core's 19 bytes is known only once it is rebased. An earlier estimate in this TRD put the core at 19,990 after it; there, 13 more bytes would not fit. At the D19 check, if fewer than 13 bytes remain, write `-> Workflow(implement-phase, see §4.2)` instead (D22). Roadmap item 2's branch is still at the base with only untracked docs [ran]
  - The two STUCK forms (3.5): `implement-trd.md`'s rule 4 already ends an unreadable step file in both forms, `RETURN → STUCK: cannot read <file>` under `--chained` and the banner otherwise; `verify-build.md:383` ends a chained run on `RETURN → STUCK: <reason>` [read]. Prose-test both forms for both commands
  - Both derive texts (§3.6 step 2 and verify-build.md step 3a) name the core path and the deriver's two role files, `functional-verification-derive.md` and `functional-verification-evidence.md` under `.claude/contracts/` (investigation IC-4). The D14 check compares each text's list of role files with the core's `## Role files` rows read by the deriver (IC-5), so a role file added to the deriver later fails the test until both texts name it. The two paths add bytes to verify-build.md, which has zero headroom; D13's offset covers them [inferred]
  - Serializes: `verify-command-surface.test.js` is also edited by B002 (already ordered through B008 and B006)

### BYPATH-D001
- **Touches:** `docs/reference/verification.md`, `docs/reference/implement-trd.md`
- **Reuse:** the pages' existing tables; do not add a new page
- **Replaces:** in `verification.md`: :19-20 the single "binding agent instructions" file (now core plus role files); :82 `inside \`stackHints\``; :92 notes "every Exercise and Debug prompt" (now the path); :126 "given the contract text"; :150 "Contract, \"Deriving the success definition\"" and :384 "contract, \"The four judge statuses\"" (name the role file); :208 "contract, \"Check criteria\"" (name whichever file B006 put it in); :686 "plan rulings into notes" and :704 "appended to `notes` for the Judge" (now `owner-rulings.md`, Exercise and Debug). In `implement-trd.md`: :72 and :178 "one prompt per task"/"Prompt assembly"; :196-198 "receives the verification contract"; :237-258 the sequence and `agent(rec.prompt, ...)` row; §11's file table needs a `briefs/` row [all read]
- **Follow:** each page's "every step names where it lives, as file + section or function" convention [read]
- **Careful:** `run-limit-reference-docs.test.js` and other tests read these pages; run Jest after editing [inferred]. No other task touches these two files

### BYPATH-T001
- **Touches:** `test/smoke/scenarios/implement-by-path.sh` (new), `test/smoke/run-smoke.sh` (add to `LLM_OPT_IN_SCENARIOS` and `SCENARIO_TIMEOUT`; the default is 300s), `test/smoke/README.md` (scenario table), `docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md` (new), `.trd-state/pass-briefs-and-contracts-by-path/evidence/live/BYPATH-T001/`
- **Reuse:** `smoke_scaffold_project`, `smoke_claude`, `smoke_final_text`, `smoke_agent_invoked` in `test/smoke/lib/project.sh`; `assert.sh`; `smoke_write_fv_prd`/`smoke_write_fv_trd` in `scenarios/verify-functional.sh` as the pattern for a PRD-backed fixture (`smoke_write_trd` writes one task and no `Source PRD`); `check-implement-pipeline.js`; `live-evidence.js record` [read]
- **Follow:** `implement-one-task.sh`'s keep-on-failure `cleanup` trap and jq verdict loop [read]
- **Careful:**
  - Workflow-spawned agents are not in the lead's stream-json; read `<config>/projects/<encoded cwd>/<session>/subagents/workflows/<wf>/agent-*.jsonl` (first `type: "user"` line) with the sibling `.meta.json` for `agentType` [ran]
  - `<config>` is `${CLAUDE_CONFIG_DIR:-$HOME/.claude}`; on this machine `CLAUDE_CONFIG_DIR` is set, and `token-usage.js` defaults to `~/.claude/projects` only [ran]
  - `scanRoot` expects the directory that CONTAINS project folders; pointed at one project's folder it reads 0 files [ran]. Pass `--root` a `mktemp -d` folder holding one symlink to `<config>/projects/<encoded slot cwd>` (3.8, 3.10 item 5); `readdirSync` follows the link [read]
  - Workflow agents' prompts arrive indented two spaces per line: strip that before comparing 120-character windows, or multi-line pastes are never matched [ran]
  - Scope the window check as D23 does: each prompt kind against its own role's contract files plus the notes, rules and CLAUDE.md, with the exemption list. The Judge carries KS-1 and KS-2 by design, and the Debug prompt the scratch-folder sentence that `task-implementer.md` also holds; checking every prompt against every contract fails on both [read]
  - The OQ-2 probe (3.10 item 6): copy `packages/full` with `cp -RL` (its `workflows` entry is a symlink to `../core/workflows` [read]) into a `mktemp -d` folder, mark that copy and the slot's copy differently, and never edit `packages/` itself. Restore the slot's copy (`scaffold-project.sh --refresh`) before the main run [inferred]
  - The before run (3.10 item 7): `git worktree add <tmp> 35444848` gives the old plugin at `<tmp>/packages/full`; scaffold a second slot from it, so the two runs share no `.claude/`, and remove the worktree afterwards [inferred]
  - Two smoke-suite facts for the fixture: `smoke_scaffold_project` writes only constitution, stack and process rules, so write a filled `verification.md` with a `local` environment, and assert at least one Exercise agent ran so assertion 3 cannot pass empty [inferred]
  - The `fixtures` environment is a slot under `.trd-state/<feature>/evidence/live/work/slot-<n>`, while smoke scenarios use `mktemp`; let the scenario take the slot path, or record which was used [read]
  - The brief's standard `<check_battery>` says never to start a live `claude` run as a check; this task's run is its deliverable [read]
  - A run with verification can exceed the 10-minute foreground limit; run it in the background (`verify-functional.sh` budgets 1500s per run) [read]

### AMEND-001

- **Touches:** `packages/core/contracts/functional-verification.test.js`
- **Reuse:** `contractFiles('functional-verification')` and the `## Role files` table read by `contractText` (B001, B006); the existing heading-uniqueness test at :396-402 [read]
- **Follow:** the D14 existence-and-parity tests B006 added in the same file [read]
- **Careful:** add tests only; delete or loosen nothing. Keep every heading in the file TRD §3.1 assigns it (the core keeps rows 0, 1, 11, 15, 16, 17; S-1 stays in the core; S-3 and the Cause vocabulary follow §3.1). The `.claude/contracts/` mirrors need no change. [inferred]

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | /verify-build's fix loop folds owner rulings into the notes "so the Judge applies them (D11)", but the Judge prompt never receives the notes; only Exercise and Debug do. Should the rulings reach the Judge as well? (owner-only, from the investigation's Q1) | No: today's reach (Exercise and Debug) is kept, and the sentence is corrected to say so (BYPATH-B010) | Giving the Judge rulings changes what a verdict is, which the roadmap fence excludes | A ruling the Judge should honour is re-judged; the fix is a follow-up that passes `rulingsPath` to the Judge too |
| OQ-2 | Does a bare `Workflow({ name })` resolve to the project's .claude/workflows/ copy before a plugin copy of the same name? (investigation Q2) | Yes; workflow-inputs.js checks .claude/workflows/. BYPATH-T001's probe (3.10 item 6) records the answer | The preflight must check the copy that runs | The preflight passes over a stale copy; the workflow-side throw (D1) still catches new-workflow-old-command, not the reverse. The probe's result then reopens D12's choice of copy |
| OQ-3 | Should task briefs go onto the records ref with the other run records? (investigation Q3) | Yes, like derive-source.md: `selectFolder` folds `.trd-state/<feature>/` except named folders, so `briefs/` and owner-rulings.md go with no code change | They record what each implementer was told | A records-ref fold grows by one file per task, well under its 1,000-file cap |
| OQ-4 | The investigation keeps `<deliverables>` and `<strategy_instructions>` in the brief although both are mostly fixed text. Should they move to task-implementer.md? | Kept in the brief, per the investigation's D5 | Each brief repeats about 1.5 KB of fixed text | Briefs are larger than needed; O1 still holds because the brief is passed by path |
| OQ-5 | Where should O2's numbers live? | docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md (D17), cited by the completion report | Roadmap item 5 reads before-and-after figures | Item 5 looks elsewhere; the file is easy to move |

## Could Not Verify

Audit of 2026-12-21 (/audit-build, 5 of 5 verifiers reporting, source: docs/plan/pass-briefs-and-contracts-by-path.investigation.md). Five of the six rows carried from /audit-trd were checked against the delivered code and removed:

- heading-position assertions hold under D9's join order: the 14 test files that read the contracts through `contractText`/`contractFiles`, plus token-usage.test.js and rm-shape.test.js, pass on the final tree (22 suites, 1,791 tests) [ran];
- a scaffolded project has no `packages/` folder, only `.claude/contracts/` with the five verification files and `task-implementer.md` [ran: scaffold-project.sh into a scratch folder];
- `selectFolder` in `.claude/lib/record-ref.js` (lines 274-303) excludes only `record.json`, `dispatch.jsonl`, `implement.lock`, `.DS_Store`, `findings/`, temp files and unreferenced `evidence/`, so `briefs/` and `owner-rulings.md` are folded with no change [read];
- verify-build.md is 77,439 bytes, under its 77,496 ceiling, on this branch and after a trial merge with `origin/main` [ran];
- PR #288 has merged into `main` (2cbbf26b); a trial merge of this branch with it leaves `implement-trd.md` at 19,962 bytes, under 20,000 [ran: `git merge-tree`].

Two rows remain. The first was carried forward; the audit added the second.

| Claim | How I'd check it |
|-------|------------------|
| The owner wants O15 (peak input tokens per agent type, measured before and after). Its only source, "adversarial review of this TRD, decision 3", is not recorded in docs/ or .trd-state/ [ran: grep for "reading a path costs" and "decision 3"], and NG10 cites the same review. The feature is built and tested (`--starts` in token-usage.js, token-usage.test.js, section 3 of docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md). Only an owner can confirm the source | the owner confirms O15, or strikes it along with the peak column of 3.8, B004 and the peak figures in D17 and T001 |
| A Debug agent in a live session gets its contract and notes by path (part of O1 and O8). The BYPATH-T001 run had no Debug pass because both criteria were met on the first pass, and the fixture had no `.claude/verification-notes.md`. Only inputs-by-path.test.js, which runs the workflow through the test harness, proves the Debug prompt and the notes path [read: assertions.txt, measurements section 3 and 4] | a fixture run with a criterion that fails on its first pass and a notes file present, checked with 3.10 assertion 3 |
