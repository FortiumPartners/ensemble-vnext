# TRD: Split /implement-trd into a core and step files

**Version**: 1.5.0
**Status**: Draft
**Created**: 2026-12-21
**Last Updated**: 2026-12-21
**Author**: @technical-architect
**Source PRD**: docs/plan/split-implement-trd-core-and-steps.investigation.md (investigation; no PRD exists for this refactor). Parent roadmap: docs/plans/prompt-size-reduction/roadmap.md, item 1 ("### 1. Split implement-trd into a core and step files"; the investigation's header calls it feature F-1, a label the roadmap itself does not carry)
**Task ID Prefix**: SPLIT

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial TRD creation | @technical-architect |
| 1.1.0 | 2026-12-21 | Adversarial review applied. The current-step rule (3.3) counts `deferred` tasks as done, needs proof that the audit ran in this run, counts only this run's verification entries, and sends --resume --verify with an unfinished verification-state.json to §8.2. File 7 is read unless --chained, because §7.3 needs §3.6 step 1 under --no-verify. After a compaction the session re-reads the flag and setting files plus the current step's inputs; otherwise each step file is read once per run. Read when governs this command's own run only, and a missing step file ends as §10.1 does. 1.1 states the bytes each path reads. --refresh now delivers contracts with commands (D18, in SPLIT-B005). Removed: split-inventory.js and its task (SPLIT-B002), the flag-path evaluator, the condition vocabulary and `stepIndex`. The inventory gains `added` rows and is proven once by a diff | @technical-architect |
| 1.2.0 | 2026-12-21 | /audit-trd findings applied. §3.6a's file (8) is read unless --chained: --no-verify does not skip §3.6a today (3.2, 3.7, 1.1). The current-step rule (3.3) applies after a compaction only, since a --resume run walks Steps 1 to 3 as today; Step 1.0's all-pending start file sends the session to Step 1; unfinished tasks re-run Step 3 from §3.1 before Step 4; the audit is proven by a this-run verification entry or by an `audit.runId` that matches a this-run round, and never under --no-verify or --chained. D4 gains ordered moves (d) and (e) and keeps 3.3's field list out of the core, because the measured text did not fit; it also records where state-write-before-dispatch stays. 3.8 gains item 5, which checks that no step file is read before its step begins. Citations fixed: the roadmap has no F-1 label; runtime-refresh.sh is in packages/core/hooks/ | @technical-architect |
| 1.3.0 | 2026-12-21 | Live run finding (SPLIT-T001): file 11 (implement-trd-5-checkpoint.md) is read when Step 4 starts, as file 10 is, because Step 5 closes every phase inside Step 4's loop and the session reads it then. 3.2 rule 1, row 11 and 3.8 item 5 say so | @orchestrator |
| 1.4.0 | 2026-12-21 | Live run finding (SPLIT-T001, third run: the session loaded step files with shell `cat`, several ahead of their step): 3.2 rule 1 and D6 require the Read tool, one step file at a time, opened only when its step starts. 3.8 is unchanged (OWNER-CALL by the owner's delegate) | @orchestrator |
| 1.5.0 | 2026-12-21 | Code review: 3.3's Step 8 row re-reads file 7, because §8.1 re-derives a missing definition by §3.6 step 1. Step files no longer carry `$ARGUMENTS` (substituted only in the command file), and two "above" anchors that pointed into another file name it | @orchestrator |

## Objectives

O1 to O6 are copied from the investigation's Objectives table with its ids and Must-pass marks. O7 to O11 come from statements in the investigation and the roadmap that are not in that table. O12 and O13 come from the constitution.

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | packages/core/commands/implement-trd.md is 20,000 bytes or less (wc -c) and every step file it names exists in packages/core/contracts/ and .claude/contracts/ | investigation O1; roadmap item 1, acceptance 1 | yes |
| O2 | A written inventory accounts for every instruction of the old file: in the core, in a named step file, or moved to docs/rules-history/implement-trd.md because its step no longer exists. None is dropped silently | investigation O2; roadmap item 1, acceptance 2 | yes |
| O3 | Every flag path (resume, continue, reconcile, verify, no-verify, include-deferred, reset-state, chained) reaches the same instructions as before | investigation O3; roadmap item 1, acceptance 3 | yes |
| O4 | A size test in packages/core/commands/ fails when a command core exceeds 20,000 bytes; commands not yet split are listed by name with their size at c21a99d9 as a ceiling they may not exceed | investigation O4; roadmap item 1, acceptance 4 | yes |
| O5 | No existing test is deleted or weakened; Jest, pytest and BATS pass, including the test that .claude/ matches packages/ | investigation O5; roadmap item 1, acceptance 5 | yes |
| O6 | A headless fixture run of /implement-trd on a small TRD completes and its transcript shows each step file read at its step | investigation O6; roadmap item 1, acceptance 6 | yes |
| O7 | The public surface does not move: /implement-trd's name, frontmatter (argument-hint included), flags, steps, step numbers (other commands cite them as "implement-trd §8.1a" etc.), gates, banners, defaults, and the records it writes | investigation, "Behaviour Preserved: Public surface that must not move"; roadmap out-of-scope fence, "Any change to what a command does" | |
| O8 | The core tells the session to read each step's file when that step starts, and to read it again after a compaction or a resume, finding its current step from .trd-state/<feature>/implement.json | roadmap item 1 brief; investigation Decision, step-index bullet | |
| O9 | A step file that a flag or setting makes unnecessary is not read (for example the beads, chained and resume text) | roadmap item 1 brief | |
| O10 | Retired steps kept only for their reasoning are removed from the command (Step 7.1, the removed reviewPrompt text, the "Historical, kept for the reasoning" passage, and similar), and their history moves to docs/rules-history/implement-trd.md. A passage that still carries a live rule keeps that rule in its step file and moves only the history | roadmap source spec line 2 and item 1 brief; investigation Decision, last bullet | |
| O11 | Other commands that say "read /implement-trd §N and follow it" (verify-build.md, audit-build.md) keep working, and those files do not grow to make that happen | investigation Decision, step-index bullet | |
| O12 | New JavaScript (the test helper, test/helpers/command-text.js) has unit tests; the suites pass with unit coverage of it at or above 60% | constitution.md Quality Gates (unit >= 60%; integration >= 50% "when applicable", and no integration seam is added here, see 6.1) | |
| O13 | Documentation is updated for the new layout | constitution.md Quality Gates, "Documentation updated" | |

## 1. Overview

### 1.1 Technical Summary

packages/core/commands/implement-trd.md is 215,682 bytes and 3,326 lines (measured with wc -c and wc -l at c21a99d9). Claude Code loads all of it when the command is invoked. After a compaction it re-attaches only the first 60,000 characters (the roadmap's measurement over 241 compactions, Claude Code 2.1.347 to 2.1.353).

This change cuts the file into one core command file of 20,000 bytes or less plus 17 step files. The step files are flat files in packages/core/contracts/, mirrored to .claude/contracts/. The split is mechanical: text moves verbatim, and each step file is one unbroken stretch of the old file's lines. The core keeps the frontmatter, the usage text, the argument parsing, the execution model, the rules that apply at every step (output discipline and autonomy), and a new **step index**. The step index is a table. For every step and section number it gives the file that holds it and says, in plain words, when that file is read. The step index is the only place that declares the step files and their order. Every other part of the design reads it:

- the session, which opens a step file the first time its step starts in a run, and again only after a compaction;
- other commands that cite "implement-trd §8.1a", which find the right file through the index and open it whatever its Read when says;
- the shared test helper, which joins the core and the step files back together in the old order, so the existing prose tests keep checking the same rules;
- the split test, which checks that every named file exists in both trees and that every citation from another file resolves.

Three retired passages, and a fourth note in the Step 6 schema notes (all listed in 3.5), move to docs/rules-history/implement-trd.md. A written inventory accounts for every line range of the old file and every line of new text, and is proven once by a diff of the old file against the joined text. A size test holds every command core to 20,000 bytes, except the ten unsplit commands, which are held to their size at c21a99d9. A one-line change to scaffold-project.sh makes `--refresh` deliver the step files to a project that has commands but no .claude/contracts/ folder (D18).

**What the split buys.** On the default path most step files are still read: 14 of the 17. Over a run that reads each file once and does not compact, that is about 203,000 bytes against 215,682 today, so the default path does not read much less. The gain is in two other places. The first is a cheap start: invoking the command loads at most 20,000 bytes instead of 215,682, and the rest arrives at the step that needs it. The second is a core that survives compaction: the whole core is re-attached. Today only the first 60,000 characters come back, and they end at line 1016, inside §3.6, so after a compaction today nothing from Step 4 onward is in context. Paths that skip text read less:

| Path | Files read (3.1 numbers) | Bytes over a run |
|------|--------------------------|------------------|
| default | 1, 3, 4, 6-8, 10-17 | about 203,000 |
| --resume, --continue, --reconcile or --reset-state | default + 2 | about 208,000 |
| --no-verify | 1, 3, 4, 6-8, 10-14, 16, 17 | about 154,000 |
| --reconcile --chained (how callers start it) | 1-4, 6, 9-14, 16, 17 | about 138,000 |
| ensemble.beads on | any of the above + 5 | about 2,600 more |
| today, any path | the whole file, at invocation | 215,682 |

Each figure is the core at its 20,000-byte ceiling plus the 3.1 sizes of the files read, less the about 4,100 bytes of retired passages (3.5), with each file read once. A compaction adds the re-reads of D6: at Step 4 that is files 4, 6, 10, 11, 12 and 17, about 56,000 bytes, plus the run's flag and setting files. Measuring real runs is roadmap item 5 (Non-Goals).

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | How the text moves | Mechanical split by section: the existing text moves verbatim into step files. The only edits are the ones the inventory records as `changed` with a reason: an anchor such as "see Execution Model, above" that now points to another file, or a narrative paragraph moved under D4 | O2, O7 | Inherited from the investigation's Decision. A verbatim move can be checked line by line against the base commit, and a rewrite cannot | Rewording or shrinking the command in place (rejected by the investigation: it cannot be inventoried and would change behaviour; revisit only as a separate, behaviour-reviewed change after the split lands). Rewriting each step for brevity during the split (same reason) |
| D2 | Where step files live and their names | Flat files packages/core/contracts/implement-trd-<step>-<name>.md, mirrored to .claude/contracts/. The 17 names are in 3.1 | O1 | The roadmap's probe: the ship-primitive files already work this way, and copy_contracts (scaffold-project.sh:478), the shipped-hash list, rebase and the runtime-integrity drift test already cover the folder (`--refresh` needs D18's one-line change for a project with no contracts/ folder). The step number in the name helps a reader, but order comes from the index and never from sorting (implement-trd-10-… sorts before implement-trd-2-…) | A subfolder of .claude/commands/ (it would register as a slash command, per the roadmap). packages/skills/ (skills are model-invocable by description, and these files must be read only at their step). A new top-level folder (needs new scaffold, hash and rebase wiring; revisit only if contracts/ gains a reason not to hold command text) |
| D3 | Granularity | 17 files, each one unbroken line range of the old file (table in 3.1). A range is split where a flag or a setting decides whether its text is needed: resume flags (§2.1 to §2.2), beads (§3.1b), derive (§3.6), environment preflight (§3.6a), chained (§3.7), and the Step 8 body (§8.1 to §8.5) | O3, O9, O2 | Unbroken ranges mean that joining the files in index order gives back the old text, apart from the recorded removals. That keeps the inventory mechanical and the section-slicing tests valid | One file per Step (10 files): the beads, chained and resume-flag text would load on every run, which fails O9. One file per subsection (about 60 files): more reads per run, no objective served; revisit if a single step file turns out too large for one Read call (see TR6) |
| D4 | What the core keeps | In this order: frontmatter (unchanged), the Usage block, ## User Input (including the `$ARGUMENTS` block, which is substituted only in the command file), ## Execution Model, ## Step files (the new index, 3.2), then ## Output discipline and ## Autonomous-execution discipline unchanged. Measured at c21a99d9: lines 1-146 are 10,238 bytes and lines 3213-3326 are 6,500 bytes, leaving about 3,260 bytes for the index and its rules (3.2, 3.3). That is not enough: in this TRD's own wording the 17-row index is about 2,200 bytes, the four 3.2 rules about 1,100, the D6 re-read rule about 950 and 3.3's numbered lines and per-step table about 2,100, so about 6,400 in all. The core therefore carries 3.3's numbered lines and per-step table but not its field list, whose line citations are for the implementer and stay in this TRD and the inventory. These paragraphs move verbatim, in this order, until the core fits, each recorded in the inventory: (a) the "Task vs Agent" paragraph (lines 136-143, 738 bytes) to the Step 6 file, (b) the "per-task cycle" paragraph (lines 129-134, 472 bytes) to the Step 4 file, (c) the "`--resume` composition with an EXPLICIT `--verify`" paragraph at the end of the Execution Model block (lines 117-126, 862 bytes; the Usage text and §3.6 step 0 state the same rule, and 3.3 line 2 restates its effect) to the §3.6 file, (d) the "A default run (no `--chained`) audits its own delivered code" paragraph of ## User Input (lines 70-74, 380 bytes) to the Step 7 file, (e) the Execution Model's DERIVE (lines 88-92, 407 bytes), AUDIT (94-98, 432), FUNCTIONAL VERIFICATION (100-103, 325) and CLOSE (105-106, 186) blocks to the §3.6, Step 7, Step 8 introduction and Step 9 files, each kept in a fenced block. Together (a) to (e) free about 3,800 bytes, about 7,060 in all. If the core is still over 20,000 bytes after (e), SPLIT-B004 stops and reports it for /refine-trd; it does not reword text (D1). The Usage block, the Execution Model's one-line pipeline (line 81) and its Phase Loop block (lines 108-115) stay. The investigation names three every-step rules for the core. Output discipline and autonomy stay as sections. The third, state-write-before-dispatch, stays as the Phase Loop line "mark this phase GROUP's tasks in_progress (state-write-before-dispatch)" (line 109), which no move touches. Its procedure, §4.1 and the `markDispatched` call, moves with Step 4 to file 10, which is read before any implement-phase Workflow call (3.8 item 3). The old file states the rule only at lines 109 and 1250 (grep `state-write`) | O1, O7, O8 | The every-step rules and argument parsing must survive compaction, and the core is what gets re-attached. The roadmap's measured cut is 60,000 characters, so a 20,000-byte core comes back whole | Moving Output discipline and Autonomy into a step file (they apply at every step, so they would have to be re-read constantly, and they belong with what survives compaction). Moving the Usage block (it is the reader's first explanation of the flags; revisit if the index outgrows its budget) |
| D5 | Format of the step index | One section, `## Step files`, holding one Markdown table with three columns: `Sections` (every step and section number the file holds, listed one by one, e.g. `Step 8: §8.1, §8.1a, §8.1b, §8.2, §8.3, §8.4, §8.5`), `File` (the .claude/contracts/ path) and `Read when` (a short condition in plain words, 3.2). Rows are in the old file's order. This table is the only declaration of order and membership. Read when governs only this command's own run; a session sent here by another command opens the row's file regardless (3.2, rule 2) | O1, O3, O8, O9, O11 | One table serves the session, the other commands and the test helper, so they cannot disagree. Plain words are what the session reads, and the only code that reads the table (command-text.js) needs the File column alone | A JSON manifest beside the step files (a second source of truth that drifts from the prose the session actually follows). A list in frontmatter (frontmatter is public surface under O7). A fixed condition vocabulary in backticks, evaluated by a test per flag path (the 1.0.0 design; dropped on review: it needed a parser, an evaluator and tests of its own for text the session reads as prose, and the inventory's flag-path section records how each path reaches its instructions, D8). Prose "read X at step N" scattered through the core (no single place would list order and membership) |
| D6 | Reading and re-reading | The core states: open a step file only with the Read tool, one file at a time, the first time its step starts in a run; a file already read in this run is not read again at a later phase or step. After a compaction, before acting: (1) re-read .trd-state/<feature>/session-log.md (the existing §5.4 instruction, restated here because §5.4 leaves the core); (2) find the current step with the rule in 3.3; (3) re-read every file this run's flags and settings pulled in: file 2 with --reset-state, --reconcile, --resume or --continue, file 5 with ensemble.beads on, file 9 under --chained; (4) re-read the current step's files and the files it takes inputs from, as 3.3's list gives them (for Step 4: parse, delegation, phase loop, checkpoint, state and stuck/errors, that is files 4, 6, 10, 11, 12 and 17). A step file that cannot be read is a STUCK condition naming the file, ended as §10.1 ends one (3.2, rule 4); the session never carries on from memory | O8, O6, O9 | After a compaction only the core comes back. The session-log re-read moves into the core because packages/core/hooks/precompact.js:290-291 says that instruction "lives in implement-trd.md", and after the split only the core is certain to be in context. The flag and setting files are re-read because their text changes what later steps do (which tasks run under --reconcile, the beads mirror at each checkpoint, Steps 7 to 9 under --chained), and a compaction summary drops exactly that. Step 4 acts on the task graph of §3.1, the delegation prompts of §3.5 and the state schema, none of which is in file 10, so re-reading file 10 alone would leave it acting from memory. Reading each file once per run keeps the 20,251-byte Step 4 file from loading again at every phase. A run started with --resume or --continue needs no rule of its own: it starts at Step 1 like every run, and §2.2 and Step 4's `phase_cursor` find its place from implement.json, as today, which is the resume half of O8 | Relying on the session to remember which file it was in (a compaction summary drops exactly that). A hook that re-injects the step file (PreCompact rejects hookSpecificOutput, per precompact.js:290; revisit if Claude Code adds a post-compaction injection point). Re-reading the current step's file at every phase (no new instruction, about 20 KB a phase). Re-reading only the current step's own file and the Step 10 file after a compaction (the 1.0.0 design; dropped on review because Step 4 takes its inputs from four other files). Applying the current-step rule when a run starts with --resume or --continue (the 1.1.0 design; dropped on audit: it sent a resumed run past Steps 1 to 3, which run today) |
| D7 | Where retired passages go | A new file, docs/rules-history/implement-trd.md, in the same form as the three files already in docs/rules-history/. The four passages are listed in 3.5. The implementer may move another passage only if it describes a step that no longer exists and carries no live rule; each one is recorded in the inventory | O10, O2 | The roadmap names docs/rules-history as the place for this history, and O2 needs a named destination for every removed line | Delete and rely on git history (fails O2: no destination to account for). CHANGELOG.md (too short to hold the measured reasoning, such as the §7.1 head-to-head table) |
| D8 | The inventory and how it is proven | docs/plans/prompt-size-reduction/implement-trd-inventory.md, written in SPLIT-B004, in three parts. (1) Rows: one per unbroken line range of the old file at c21a99d9, with columns Lines, Heading, Destination, Disposition and Note. Disposition is `moved` (verbatim), `history` (to docs/rules-history/implement-trd.md), `changed` (edited; Note gives the reason) or `added` (new text with no old lines: the step index, its read and re-read rules, the current-step rule and the missing-file rule; Lines reads `none`). The old-line rows cover lines 1-3326 with no gap and no overlap. (2) Flag paths: for each path of 3.7, the index rows whose Read when holds on it and the sections each carries, so a reader sees how that path reaches every instruction it reached before, and which files it no longer opens. (3) Header: the proof, run once when the split is done. It records the command, `diff <(git show c21a99d9:packages/core/commands/implement-trd.md) <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('implement-trd'))")` run from the repository root, the commit it ran on, and each hunk of its output matched to the `history`, `changed` or `added` row that explains it. A hunk with no row is a defect, fixed before SPLIT-B004 completes. No code checks the inventory | O2, O3, O9 | commandText joins the step files back in index order (D9), so one diff of the old file against the joined text shows every line that did not move verbatim, which is exactly what the inventory must explain. Done once, it proves the split without a checker that outlives its use | A CLI checker with structure and verbatim modes and a permanent structure test (the 1.0.0 design; dropped on review: a tool built for one check, whose verbatim mode had to stay out of the suite anyway, and whose structure test guards a document nobody edits after the split). One row per sentence (no tool can check it, and the diff already shows every sentence that did not move verbatim). A permanent diff test (fails on every later edit of a step file, and needs c21a99d9 in the clone). An inventory inside rules-history (mixes the audit record with the history) |
| D9 | The shared test helper | test/helpers/command-text.js exports `commandText(name, {root})` and `commandFiles(name, {root})`, specified in 3.4. It reads only the files the core's step index names, parses only the index's File column, and returns the core file alone for a command with no index | O5, O12 | test/helpers/ already exists and is required by package tests (for example packages/core/hooks/beads-lifecycle.test.js). It is not shipped to projects and not part of the mirror pairs. Reading files through the index means an unrelated contract named implement-trd-*.md cannot be picked up. A command not yet split behaves exactly as today, so the next splits reuse the helper unchanged | packages/core/lib/ (would ship test-only code into every project's .claude/lib). A .js file in packages/core/commands/ (runtime-integrity pairs that folder with .claude/commands/, so it would need a mirror and could be copied into projects). A glob of contracts/<name>-*.md (rejected by the investigation: it can pick up unrelated contracts) |
| D10 | Order of the test migration | The existing tests switch to the helper in their own task, before the split. With no index present the helper returns the whole file, so the suite is green both before and after that task. The split task then only has to re-anchor the tests whose anchors were retired text (see TR4) | O5 | Keeps every task green on its own, and separates "tests read through the helper" from "the text moved", so a failure points at one of the two | Doing both in the split task (a red suite cannot tell a broken move from a broken test edit, and the task becomes too large for one pass) |
| D11 | The size test | packages/core/commands/command-size.test.js reads the byte size (fs.statSync(...).size, which equals wc -c) of every packages/core/commands/*.md. It allows 20,000 bytes, except for the ceiling map in 3.6 (ten commands, sizes at c21a99d9). The comparison is a pure function in the same file, tested with an input over budget and one at the budget | O4 | Fails any core over budget and stops the unsplit commands from growing, which is what the roadmap asks for. Later splits remove their own names from the map | A test that also fails a ceiling entry once it drops under budget, to force its removal (not asked for; leave it to the later splits). Measuring the .claude/ copies too (the runtime-integrity test already makes them byte-identical) |
| D12 | Tests for the split | packages/core/commands/implement-trd-split.test.js checks two things. (a) Every file the index names exists in packages/core/contracts/ and .claude/contracts/ and is byte-identical across the two. (b) Every citation of a section of this command in packages/core/**/*.md and *.js resolves. The citation forms are `implement-trd §8.1a`, `implement-trd.md §8.1a`, `/implement-trd §8.1a`, and the backticked `` `/implement-trd` §3.6a `` and `` `implement-trd` §8.1a ``. A number resolves when it appears as a whole token in the core's `## Step files` section (`§8.1a`, or `Step 8` for a bare `§8`) and is a heading (`## Step 8:` or `### 8.1a `) in one of `commandFiles('implement-trd')`. Delivery of the step files into a project is SPLIT-B005's scaffold case (D18) | O1, O11 | These are the two failures that reading the core cannot catch: a step file missing from one tree, and a citation from another command that no longer lands. The flag paths are proven once by the inventory (D8), and the default path live by SPLIT-T001 | A flag-path evaluator over a fixed Read-when vocabulary (the 1.0.0 design, D12(b); dropped on review with the vocabulary, D5). A permanent inventory structure test (dropped with its checker, D8). Relying on the live run alone (one path, not repeatable, spends model allocation) |
| D13 | Citations from other commands | Not edited. "implement-trd §8.1a" and the like keep resolving because the index maps every section number to its file, and D12(b) enforces that | O11, O7 | The roadmap holds verify-build.md (77,496 bytes) and audit-build.md (49,160) at their size until item 2 splits them. Repointing their citations would grow them and touch files that item 2 owns | Repoint every citation to its step file (grows the files under O4's ceiling and collides with roadmap item 2; revisit in item 2, which splits those commands) |
| D14 | Step 8 cut in two | implement-trd-8-verify-intro.md (the ## Step 8 heading and its introduction, lines 1977-2018) is read on every path. implement-trd-8-verify.md (§8.1 to §8.5, lines 2019-2672) is read only when verification runs | O3, O9 | The investigation found that Step 8's introduction and Step 9 define what a skipped run records, so the --no-verify and --chained paths must still reach that text, while the 49 KB body is not needed on those paths | One Step 8 file read on every path (loads 49 KB on paths that skip verification). Telling the session to read "only up to §8.1" of one file (not checkable, and easy to overrun) |
| D15 | How O6 is proven | Extend the existing smoke scenario test/smoke/scenarios/implement-one-task.sh (one trivial task, default flags) with transcript assertions, given in 3.8 | O6 | The scenario already runs /implement-trd headlessly against a small fixture TRD and keeps the stream-json transcript. Adding assertions reuses the fixture rather than building a second one | A new scenario (duplicates the fixture and the run cost). A manual transcript review (not repeatable) |
| D16 | Mirroring | Every packages/core change is copied to .claude/ in the same task (inherited from implement-trd-rework D17) | O5 | The runtime-integrity test compares packages/core/contracts and packages/core/commands with their .claude/ copies on every run | A mirror sweep at the end (leaves tasks red in between) |
| D17 | The parallel fix-always-loaded-context plan | Keep today's citations. Before the split task's final commit, check whether docs/plans/fix-always-loaded-context/ has merged to origin/main; if it has, carry its new citations into the core and step files (inherited from the investigation; origin/main was c21a99d9 on 2026-12-21) | O7 | That plan repoints commands at a new contracts file. Merging second, this change must keep both | Ignore it (its citations would be lost in the moved text). Wait for it (blocks on an unrelated plan) |
| D18 | Step files reach a project on refresh | In copy_contracts (packages/core/scripts/scaffold-project.sh:478-480), key `--refresh`'s absent-folder skip on .claude/commands/ instead of .claude/contracts/: where commands are installed, contracts are installed with them, and the function's existing `mkdir -p "$dest"` creates the folder. The comment above refresh_skips_absent (lines 332-347) records the exception. One new case in packages/core/scripts/scaffold-project.test.sh proves it | O3, O7 | refresh_skips_absent (line 349) skips a component whose folder is absent, and copy_commands and copy_contracts each check their own folder. A project scaffolded before contracts/ first shipped (47e27aec, 2026-08-14), or one whose contracts/ was removed, has .claude/commands/ and no .claude/contracts/. packages/core/hooks/runtime-refresh.sh runs `scaffold-project.sh --refresh` at session start (line 637), which would deliver the new core and none of the 17 files it depends on, so the first step would end STUCK on a missing file. The same reasoning already made refresh add new command files to a present folder (lines 343-345: it once delivered implement-trd.md without the audit-build.md it hands off to). `--rebase` is not affected: its engine adds every file absent from the target (lines 2835-2836) and creates its folder (os.makedirs, line 2903). A fresh scaffold creates .claude/contracts/ (line 2291) | Leave it (every split command breaks in such a project, and nothing says so until a step starts). On refresh, withhold implement-trd.md when contracts/ is absent (keeps the old full command, but special-cases one file and has to be repeated for every later split). Let refresh create every absent component folder (reverses the present-only rule that RUNTIME-T001 and ITR-B014 pin) |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Command and step files | Markdown | The prompt text | stack.md: prompts are Markdown |
| Test helpers and tests | JavaScript (Node 18+), Jest ^29.7.0 | command-text.js, the size and split tests | stack.md |
| Shell tests and smoke | BATS ^1.9.0, bash and jq | runtime-integrity, scaffold-project (including the D18 case), the implement-one-task smoke run | stack.md; jq is optional in stack.md and the smoke scenario already needs it |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| verify-build.md, audit-build.md, plan.md, packages/core/lib/*.js | Prose citations of "implement-trd §N" | In | Resolved through the step index (D13). Not edited |
| scaffold-project.sh copy_contracts / copy_commands | File copy into projects | Out | copy_contracts copies contracts/*.md (line 478). A fresh scaffold and `--rebase` deliver the step files unchanged; `--refresh` skips contracts/ when that folder is absent, so D18 keys the skip on commands/ |
| test/integration/tests/runtime-integrity.test.sh | Mirror drift test | Both | Already pairs packages/core/contracts with .claude/contracts and skips *.test.js |
| packages/core/hooks/precompact.js | Writes session-log.md before compaction | In | Its comment at line 291 says the re-read instruction lives in implement-trd.md. After D6 that is still true, in the core |

## 2. System Architecture

### 2.1 Architecture Overview

```mermaid
graph TB
    subgraph "Shipped (packages/core, mirrored to .claude)"
        Core["commands/implement-trd.md (core, at most 20,000 bytes)"]
        Index["## Step files (step index)"]
        Steps["contracts/implement-trd-*.md (17 step files)"]
        Core --> Index
        Index -->|"names, orders, gives Read when"| Steps
    end
    subgraph "Callers"
        VB["verify-build.md / audit-build.md: 'read implement-trd §8.1a'"]
    end
    VB --> Index
    subgraph "Tests (not shipped)"
        Helper["test/helpers/command-text.js"]
        Prose["existing prose tests"]
        Split["implement-trd-split.test.js"]
        Size["command-size.test.js"]
    end
    Prose --> Helper
    Helper --> Index
    Split --> Index
    Size --> Core
```

### 2.2 State Management

No state is added. The session finds its place from the existing .trd-state/<feature>/implement.json and session-log.md (3.3).

## 3. Technical Specifications

### 3.1 The partition

Line numbers are packages/core/commands/implement-trd.md at c21a99d9; byte sizes are wc -c of those lines before any removal. Each file is the verbatim text of its range, minus the retired passages listed in 3.5 and plus any D4 paragraph moved into it.

| # | File (packages/core/contracts/, mirrored to .claude/contracts/) | Old lines | Holds | Bytes |
|---|------|-----------|-------|-------|
| 1 | implement-trd-1-preflight.md | 147-333 | Step 1, §1.0-§1.6 | 10,684 |
| 2 | implement-trd-2-resume-flags.md | 334-435 | Step 2 heading, §2.1, §2.1a, §2.2 | 4,451 |
| 3 | implement-trd-2-state-check.md | 436-481 | §2.3, §2.4 | 1,897 |
| 4 | implement-trd-3-parse.md | 482-532 | Step 3 heading and introduction, §3.1 | 2,943 |
| 5 | implement-trd-3-beads.md | 533-571 | §3.1b | 2,577 |
| 6 | implement-trd-3-delegation.md | 572-809 | §3.2-§3.5 | 13,492 |
| 7 | implement-trd-3-derive.md | 810-1040 | §3.6 | 15,681 |
| 8 | implement-trd-3-environment.md | 1041-1176 | §3.6a | 8,992 |
| 9 | implement-trd-3-chained.md | 1177-1247 | §3.7 | 4,568 |
| 10 | implement-trd-4-phase-loop.md | 1248-1566 | Step 4, §4.0, §4.1, §4.1a, §4.2-§4.4 | 20,251 |
| 11 | implement-trd-5-checkpoint.md | 1567-1702 | Step 5, §5.1-§5.4 | 7,850 |
| 12 | implement-trd-6-state.md | 1703-1851 | Step 6 (schema, notes, beads mirror files, session vs persistent) | 8,081 |
| 13 | implement-trd-7-review-audit.md | 1852-1976 | Step 7, §7.2, §7.3 (§7.1 retired) | 8,580 |
| 14 | implement-trd-8-verify-intro.md | 1977-2018 | Step 8 heading and introduction | 2,694 |
| 15 | implement-trd-8-verify.md | 2019-2672 | §8.1, §8.1b, §8.2, §8.1a, §8.3, §8.4, §8.5 (in their existing order) | 49,339 |
| 16 | implement-trd-9-completion.md | 2673-3116 | Step 9, §9.0, §9.0a, §9.1 | 33,427 |
| 17 | implement-trd-10-stuck-errors.md | 3117-3212 | Step 10, §10.1, Error Handling, Task Priority, Task Timeout, Compatibility | 3,437 |

The core is lines 1-146 and 3213-3326 (the file has 3,326 lines), plus the step index. The "Beads mirror files" subsection (about 1 KB) stays inside file 12, because it is short and its heading already says "(only with ensemble.beads on)". Moving it out would break the unbroken-range rule of D3 for little saving.

### 3.2 The step index

**Placement**: in the core, as `## Step files`, directly after ## Execution Model and before ## Output discipline.

**Rule text** (the core states it once, above the table; every line of it is `added` in the inventory):

1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a time, and only when its step first starts in this run: never ahead of that step or its Read when. Do not act on a step from memory of its file. A file already read is read again only after a compaction (D6).
2. Read when governs only this command's own run, with its own flags and settings. A session sent here by another command, such as /verify-build or /audit-build saying "read /implement-trd §8.1a and follow it", opens the file of the row that lists the cited number, whatever that row's Read when says.
3. After a compaction: the re-read rule of D6 and the current-step rule of 3.3, with its list of files per step.
4. A step file that cannot be read is a STUCK condition naming the file, ended as §10.1 ends one. The core states the ending itself, because §10.1 is in a step file: under --chained, the line `[STATUS: /implement-trd] RETURN → STUCK: cannot read <file>` and no banner; otherwise `═══ COMMAND STUCK: /implement-trd ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with /rebase-project.

**Table**: columns `Sections | File | Read when`, one row per file of 3.1, in that order. `Sections` lists every step and section number the file holds one by one, never as a range, so a cited number is found by reading the row. `File` is the backticked path `.claude/contracts/<file>`, the path that exists both in a scaffolded project and in this repository. `Read when` is a short condition in plain words. It has no fixed vocabulary, and no code parses it (D5).

| # | Read when |
|---|-----------|
| 1 | always |
| 2 | only with --reset-state, --reconcile, --resume or --continue |
| 3 | always |
| 4 | always |
| 5 | only with ensemble.beads on (§3.1b: `node .claude/lib/beads.js enabled --text` reports it) |
| 6 | always |
| 7 | unless --chained. Under --no-verify it is read for §3.6 step 1's PRD resolution order, which §7.3 uses, and nothing in it is dispatched. On --resume --verify it holds §3.6 step 0's gate |
| 8 | unless --chained (--no-verify does not skip §3.6a: its owner-rules notices and needs-owner environments reach Step 9) |
| 9 | only with --chained (--shipping is valid only with --chained) |
| 10 | always |
| 11 | always, when Step 4 starts |
| 12 | always (read at §2.3, which validates against its schema) |
| 13 | always |
| 14 | always |
| 15 | unless --no-verify or --chained |
| 16 | always |
| 17 | always: when Step 4 starts, or at the first failure or STUCK condition if that comes earlier |

**Size**: the index and its rule text together, with 3.3's rule and list, fit within what D4 leaves of the 20,000-byte budget. They do not at c21a99d9's sizes (D4), so apply D4's ordered moves, (a) to (e), in order until they do, and record each one in the inventory. 3.3's field list stays out of the core.

### 3.3 Finding the current step after a compaction

The core states this rule (its numbered lines and the per-step table; the field list below is for the implementer, D4). It applies after a compaction only. A run started with --resume or --continue begins at Step 1 and finds its place through §2.2 and Step 4's `phase_cursor`, as today (D6). The first line that matches decides. It adds no field: each value it reads is written by the command today, checked against the command at c21a99d9:

- a task's `status` (Step 6 schema, line 1723), which §4.1a also sets to `deferred` (line 1296);
- `phase_cursor` and `checkpoints` (Step 6 schema);
- the start file of Step 1.0: every task `pending` and no checkpoint, which §2.3 reads as a fresh run (lines 158-159, 446-447);
- `state.run_started_at`, set only by §3.6 step 1 (line 944), which --no-verify and --chained skip (line 556; §3.7);
- the `audit` field that §7.3 writes after the last RETURN (lines 1966-1968), whose `runId` is the pending round's run id when the return is `passed, close deferred` and null otherwise, and which no step clears between runs;
- `functional_verification.runs[]`, each entry with `command`, `started_at` and `outcome` (Step 6 schema, lines 1762-1766; written only by verification-runs.js);
- the top-level `outcome` of .trd-state/<feature>/verification-state.json, which §3.6 step 0 reads (line 824);
- the `ts` and `runId` of each round in .trd-state/<feature>/audit-rounds.jsonl, which /audit-build appends through `audit-rounds.js record` before it chains its fix run (audit-build.md:326-339). A run id is the audit workflow's run id, or `fallback-<ts>` (audit-build.md:519-522).

1. No .trd-state/<feature>/implement.json: Step 1.
2. Started with --resume or --continue and an explicit --verify, and verification-state.json exists with a top-level `outcome` of `null`: Step 8, at §8.2. This is the path §3.6 step 0 opens; Steps 4 to 7 do not run on it.
3. Every task `pending` and no checkpoint (Step 1.0's start file): Step 1. Steps 1 to 3 run again.
4. A task whose status is neither `success` nor `deferred`: Step 3 from §3.1, then Step 4 at `phase_cursor`. Step 3 runs again, each file as its Read when holds, because Step 4 acts on §3.1's task graph and §3.5's prompts, and on the default path §3.6 step 1 sets this run's `run_started_at`, which lines 5 and 6 compare against. Steps 1 and 2 are not run again: what they did (the branch, the start file, a reset, a reconcile) is on disk. A task §4.1a set aside as `deferred` counts as done.
5. Step 7 not proven done in this run: Step 7. Under --no-verify or --chained this line always matches once every task is done, because `run_started_at` there is an earlier run's or absent and proves nothing; under --chained, which never runs §7.3, Step 7 runs §7.2 only. On every other path Step 7 is proven done by either (a) a `functional_verification.runs` entry whose `command` is `/implement-trd` and whose `started_at` is at or after `state.run_started_at` (Step 8 starts only after Step 7), or (b) an `audit` field whose `runId` is not null and equals the `runId` of a round in audit-rounds.jsonl whose `ts` is at or after `state.run_started_at`. An `audit` field beside a round of this run is not proof on its own: /audit-build records its round before it chains the fix run, and §7.3 writes the field only after the last RETURN, so in between the field is an earlier run's.
6. Verification runs on this path (neither --no-verify nor --chained), and of the `functional_verification.runs` entries whose `command` is `/implement-trd` and whose `started_at` is at or after `state.run_started_at`, the last is missing or has `outcome: null`: Step 8. Entries from earlier runs never count.
7. Otherwise: Step 9.

On the path of line 2 the run continues an earlier one (§8.3: `verification-runs.js start` prints `continued: true` for an interrupted run resumed), so once its loop has ended, that run's `run_started_at` and run entry count as this run's for lines 5 and 6, and the session goes to Step 9.

**Files to re-read for the current step** (D6, item 4; the flag and setting files of D6, item 3, come on top). Line 4 re-reads the Step 3 row and then the Step 4 row:

| Current step | Files (3.1 numbers) | Inputs taken from other files |
|--------------|---------------------|-------------------------------|
| Step 1 | 1 | none |
| Step 2 | 3, 12 | §2.3 validates against the Step 6 schema |
| Step 3 | 4, 6, 7, 8, each as its Read when holds | none |
| Step 4 or 5 | 4, 6, 10, 11, 12, 17 | the task graph (§3.1), the delegation prompts (§3.5), the state schema, the STUCK rules |
| Step 7 | 13, 7, 12, 17 | §7.3 resolves the PRD by §3.6 step 1's order and writes the schema's `audit` field. File 7 is not read under --chained, which skips §7.3 |
| Step 8 | 14, 15, 7, 8, 12, 17 | §8.1 re-derives a missing definition by §3.6 step 1's order; §8.1a and §8.2 use §3.6a's recorded environments, and on the line-2 path §8.2 runs its checks |
| Step 9 | 16, 14, 12, 17 | Step 8's introduction defines what a skipped verification records (D14); Step 9 reads the `audit` and `functional_verification` fields |

SPLIT-B004 checks each row against the cross-references in that step's own text and records any change in the inventory.

Errors: an implement.json that does not parse is handled by §2.3/§2.4 as it is today. This rule never repairs state.

**What the rule cannot place** (OQ-6): a compaction inside Steps 1 to 3 of a run that began with every task already done, before that run's §3.6 step 1, finds an earlier run's `run_started_at`, so lines 5 and 6 can read that run's audit and verification as this run's. A compaction inside Steps 1 or 2 of a run with unfinished tasks goes to Step 3 under line 4 and does not finish them.

### 3.4 test/helpers/command-text.js

```js
// commandText(name, {root = repo root, tree = 'packages'})
//   tree 'packages': core = packages/core/commands/<name>.md, steps under packages/core/contracts/
//   tree 'claude':   core = .claude/commands/<name>.md,      steps under .claude/contracts/
//   Returns: core text up to the end of its "## Step files" section
//          + each indexed step file's text, in index order
//          + the rest of the core.
//   No "## Step files" section: returns the core text unchanged.
//   An indexed file that is missing: throws an Error naming the file.
// commandFiles(name, {root, tree}) -> [corePath, ...stepPaths in index order]
```

Behaviour: only files that the index names are read, and only the index's `File` column is parsed; `Sections` and `Read when` are prose for the session (D5). Unit tests use temporary fixture trees: no index, an index with two files, a missing file, an unrelated contracts/<name>-x.md that must not be picked up, and a `Read when` cell of free prose, which changes nothing.

### 3.5 Retired passages to docs/rules-history/implement-trd.md

| Old lines (approx.) | Passage | Live rule kept in the step file |
|------|---------|------|
| 1375-1393 | "`reviewPrompt` — REMOVED 2026-08-28" and its reasoning | the `{last_checkpoint_commit_or_merge_base}` definition after it is live and stays in file 10 |
| 1395-1405 | "Historical (before 2026-08-28), kept for the reasoning" | none |
| 1817-1823 | "On the retired session-coordination map and the legacy pointer file" | the statement that Step 1.2 derives the active TRD from the branch or the single in-progress state file is already §1.2's rule; nothing is lost |
| 1858-1880 | §7.1 "Feature-scale hardening pass — REMOVED 2026-08-28", with the measured comparison table | the statement that §7.2 passes `high --fix` is §7.2's own rule; nothing is lost |

The history file gives each passage a heading naming its old step number and date, so "§7.1" can still be looked up.

### 3.6 The ceiling map for the size test

Sizes by wc -c in packages/core/commands/ at c21a99d9 (measured in this worktree, whose HEAD is c21a99d9): plan 80,418; verify-build 77,496; create-trd 61,773; audit-build 49,160; init-project 47,704; create-prd 39,052; rebase-project 32,285; refine-verification 23,781; refine-design 22,175; ship-build 21,437. implement-trd is not in the map. Every other command is already at or under 20,000 (the largest, cleanup-project, is 19,110).

### 3.7 Flag paths and the sections each must reach (recorded in the inventory)

This table is what the inventory's flag-path section records (D8), with the index rows that carry each section on each path. No test evaluates it (D12). SPLIT-B004 checks it once, by reading each row's Read when against it, and the diff of D8 shows that no section's text was lost. "Required" means the section's file is read on that path. "Excluded" means its file is not read on that path. Every other section's file follows its Read when. A range here is shorthand for a reader: §3.2-§3.5 does not include §3.1b.

| Path | Required | Excluded |
|------|----------|----------|
| default (no flags) | Step 1; §2.3, §2.4; §3.1; §3.2-§3.6a; Step 4 incl. §4.1a; Step 5; Step 6; §7.2, §7.3; Step 8 intro, §8.1-§8.5; Step 9; Step 10 | §2.1-§2.2, §3.1b, §3.7 |
| --resume / --continue | default + §2.2 | §3.1b, §3.7 |
| --resume --verify | default + §2.2 and §3.6 (step 0) | §3.1b, §3.7 |
| --reconcile | default + §2.1a | §3.1b, §3.7 |
| --reset-state | default + §2.1 | §3.1b, §3.7 |
| --verify alone | as default | §2.1-§2.2, §3.1b, §3.7 |
| --include-deferred | default (§4.1a is in file 10) | §2.1-§2.2, §3.1b, §3.7 |
| --no-verify | Step 1; §2.3, §2.4; §3.1; §3.2-§3.5; §3.6 (for step 1's PRD resolution order, which §7.3 uses; nothing is dispatched); §3.6a (today only --chained and the --resume --verify gate skip it: usage lines 38-39, §3.6a lines 1098-1099, §3.6 step 0); Step 4-6; §7.2, §7.3; Step 8 intro; Step 9; Step 10 | §8.1-§8.5 |
| --chained (also with --reconcile --shipping) | Step 1; §2.3, §2.4; §3.1; §3.2-§3.5; §3.7; Step 4-6; §7.2 (§7.3 is in the same file and says it is skipped); Step 8 intro; Step 9; Step 10; + §2.1a with --reconcile | §3.6, §3.6a, §8.1-§8.5 |
| ensemble.beads on | default + §3.1b | §2.1-§2.2, §3.7 |

### 3.8 Transcript assertions for the live run (SPLIT-T001)

Over the stream-json transcript, using jq as the scenario already does:

1. Every file whose condition holds on the default path (3.2; that is all except files 2, 5 and 9) is the `file_path` of at least one Read tool call.
2. Files 2, 5 and 9 are never read before the first Skill call whose skill is `audit-build`. After it, /audit-build may chain `/implement-trd --reconcile --chained` in the same session. That is a run of its own, whose flags read files 2 and 9 (3.2, rule 2), so later reads are not counted. File 5 is never read, because the fixture has ensemble.beads off.
3. The first Read of implement-trd-4-phase-loop.md comes before the first Workflow call whose name is implement-phase. If verification ran, the first Read of implement-trd-8-verify.md comes before the first Workflow call whose name is verify-functional.
4. The first Reads of files 1, 4, 10, 13 and 16 happen in that order.
5. No step file is first read before its step begins. The step boundaries are tool calls in the transcript: S1, the first Bash call whose command runs `implement-start.js` (Step 1.0, held in file 1, so file 1 is read before it); S3, the first Bash call whose command loads `trd-parser` (§3.1); S4, the first Workflow call whose name is implement-phase; S7, the first Skill call whose skill is `audit-build` (§7.3). The first Reads of files 3, 4, 6, 7, 8 and 12 come after S1; of files 10, 11 and 17, after S3 (Step 5 closes every phase inside Step 4's loop, so file 11's step begins when Step 4 begins); of file 13, after S4; of files 14, 15 and 16, after S7. A session that reads every step file at invocation fails this item, which items 1 to 4 alone would let pass.

## 4. Master Task List

### 4.1 Task ID Convention

`SPLIT-[CATEGORY][SEQ]`: B = build (here, test helpers, tests and Markdown), D = documentation, T = testing (live).

### 4.2 Phase 1: Helper

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SPLIT-B001 | Write test/helpers/command-text.js (commandText, commandFiles) as specified in 3.4, with its unit tests in test/helpers/command-text.test.js | D9 | `jest` | None | The unit tests cover: no index returns the core byte-for-byte; two indexed files come back joined in index order between the core's head and tail; a missing indexed file throws naming it; an unrelated contracts/<name>-x.md is never read; a free-prose Read when cell changes nothing; tree 'claude' reads .claude/. Coverage of command-text.js is at least 60% (O12). `npx jest test/helpers/command-text.test.js` passes |

### 4.3 Phase 2: Move the tests onto the helper

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SPLIT-B003 | Switch every existing test that reads implement-trd.md content to `commandText('implement-trd')`, and every byte-identity check of implement-trd.md to compare each path of `commandFiles` in both trees. Extend the directory walkers (command-heredocs.test.js, publish-switch-prose.test.js, records-ref-writers-prose.test.js, rm-shape.test.js) so that a split command's step files are checked as part of that command. The investigation's grounding lists the affected files (packages/core/commands/*-prose, -battery, -shipping, verify-command-surface, verify-build-criteria and others; packages/core/lib fix-template, owner-rules.wiring, task-graph; packages/core/workflows rm-shape, implement-phase, verify-functional-trd-sync). Re-grep before editing. One task because every edit is the same mechanical substitution, and splitting it would serialise on shared test files anyway | D10, O5 | `jest` | SPLIT-B001 | No assertion is deleted, and no expected value or regex is loosened. `git diff` on these files shows only how text is read, plus walker coverage that grows. The full `npx jest --no-watchman` passes with the same counts as the investigation's baseline (177 suites, 7,075 passed, 2 skipped) plus the B001 suite |

### 4.4 Phase 3: The split

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SPLIT-B004 | Perform the split. (1) Create the 17 step files of 3.1 from the old file's line ranges, verbatim, removing the 3.5 passages. (2) Rewrite packages/core/commands/implement-trd.md as the core of D4: frontmatter, Usage and User Input unchanged, Execution Model, `## Step files` (3.2) with its four rules, the D6 re-read rule and the 3.3 current-step rule with its list of files per step, then Output discipline and Autonomy unchanged. (3) Write docs/rules-history/implement-trd.md (3.5). (4) Write docs/plans/prompt-size-reduction/implement-trd-inventory.md (D8): its rows, its flag-path section (3.7) and, in its header, the one-time diff of the old file against `commandText('implement-trd')` with each hunk matched to a row. (5) Re-anchor tests whose anchors were retired text (TR4). (6) Mirror every file to .claude/ (D16). (7) Before the final commit, apply D17. One task because the core shrinking and the step files appearing must land together for any test to be green | O1, O2, O3, O7, O8, O9, O10, D1, D2, D3, D4, D5, D6, D7, D8, D14, D16, D17 | | SPLIT-B003 | `wc -c packages/core/commands/implement-trd.md` is at most 20,000. All 17 files exist in both trees and are byte-identical across them. Frontmatter is byte-identical to c21a99d9's (O7). The core states the four 3.2 rules, the D6 re-read rule and the 3.3 current-step rule with its list. The Execution Model's Phase Loop block, with its state-write-before-dispatch line, is in the core unchanged (D4). Each D4 move applied is recorded in the inventory as `changed`. The inventory's old-line rows cover lines 1-3326 with no gap or overlap, every `changed` row has a reason, every `added` row names its text, and its header records the diff with every hunk matched to a `history`, `changed` or `added` row. The retired passages appear in docs/rules-history/implement-trd.md and in no step file. `npx jest --no-watchman`, `pytest packages/router/tests` and `bats test/integration/tests/runtime-integrity.test.sh packages/core/scripts/scaffold-project.test.sh` pass with no test deleted |

### 4.5 Phase 4: Guards and documentation

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SPLIT-B005 | Split guards. (1) Write packages/core/commands/implement-trd-split.test.js implementing D12 (a) and (b), reading the index through `commandFiles`. (2) Make `--refresh` deliver the step files (D18): in copy_contracts, key the absent-folder skip on .claude/commands/, update the comment above refresh_skips_absent, and add one case to packages/core/scripts/scaffold-project.test.sh | O1, O11, O3, O7, D12, D18 | `jest` | SPLIT-B004 | The split test passes on the split tree. It fails, shown on temporary copies or in-test fixtures, when an indexed file is deleted from either tree and when a fixture command cites `implement-trd §9.9`; a fixture citation in the backticked form `` `/implement-trd` §3.6a `` resolves. The new BATS case passes: after a full scaffold and `rm -rf .claude/contracts`, `--refresh` leaves every step file the core's index names in .claude/contracts/. RUNTIME-T001 (no .claude/ at all: refresh creates nothing) and ITR-B014 pass unchanged. `npx jest packages/core/commands/implement-trd-split.test.js` and `bats packages/core/scripts/scaffold-project.test.sh` pass |
| SPLIT-B006 | Write packages/core/commands/command-size.test.js implementing D11 with the 3.6 ceiling map | O4, D11 | `jest` | SPLIT-B004 | Passes on the split tree. Its pure comparison function is shown to fail on a fixture core of 20,001 bytes, on a listed command over its ceiling, and to pass at exactly 20,000. Each ceiling value equals the byte length of `git show c21a99d9:packages/core/commands/<name>.md` (wc -c) |
| SPLIT-D001 | Update docs/reference/implement-trd.md to describe the core-plus-step-files layout: where the step files live, that the index is the only list of them, the re-read rule, and where retired history went | O13 | | SPLIT-B004 | The page names .claude/contracts/implement-trd-*.md, the `## Step files` index, and docs/rules-history/implement-trd.md, and makes no claim that the command's behaviour changed |

### 4.6 Phase 5: Live verification

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SPLIT-T001 | [LIVE] Extend test/smoke/scenarios/implement-one-task.sh with the assertions of 3.8, run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/<feature>/evidence/live/SPLIT-T001/, listed in the live manifest | O6, D15 | | SPLIT-B004, SPLIT-B005, SPLIT-B006, SPLIT-D001 | The scenario's existing assertions still pass (COMMAND COMPLETE or STUCK banner, src/greet.js, task `success`, the branch), and the new 3.8 assertions pass. The evidence files exist |
| AMEND-001 | [defect] SPLIT-B004: The inventory's one-time diff table misses hunks 152c189, 193c230, 1115c1171 and 2022c2055. Its rows 147-333, 1041-1176 and 2019-2672 overlap the changed rows 152, 193, 1115 and 2022. Six of the listed hunk numbers are one line off the current diff. Regenerate the table and split the parent rows so that 'every hunk matched, no gap or overlap' holds. Merges findings AC-B004 (traceability) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: diff of `git show c21a99d9:packages/core/commands/implement-trd.md` against commandText('implement-trd'), re-run in this reconcile step, against the 'Hunk \| Row' table of docs/plans/prompt-size-reduction/implement-trd-inventory.md) | amendment — no objective recorded |  | None | [defect] SPLIT-B004: The inventory's one-time diff table misses hunks 152c189, 193c230, 1115c1171 and 2022c2055. Its rows 147-333, 1041-1176 and 2019-2672 overlap the changed rows 152, 193, 1115 and 2022. Six of the listed hunk numbers are one line off the current diff. Regenerate the table and split the parent rows so that 'every hunk matched, no gap or overlap' holds. Merges findings AC-B004 (traceability) no longer holds |
| AMEND-002 | [test-gap] O8: No test asserts rule 3 ('After a compaction, follow Re-reading after a compaction') or items (3) and (4) of '### Re-reading after a compaction' (re-read the files the flags and settings pulled in, and re-read the current step's files and its input files). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/implement-trd-split.test.js:221-281 checks only the session-log item, the current-step lines and the '\| Step 8 \|' row. The text is under '### Re-reading after a compaction' in packages/core/commands/implement-trd.md) | amendment — no objective recorded |  | None | [test-gap] O8: No test asserts rule 3 ('After a compaction, follow Re-reading after a compaction') or items (3) and (4) of '### Re-reading after a compaction' (re-read the files the flags and settings pulled in, and re-read the current step's files and its input files). no longer holds |
| AMEND-003 | [test-gap] AC-B004: No test checks that the Phase Loop state-write-before-dispatch line, Output discipline and Autonomous-execution discipline stay in the core file itself. The tests that cover them read the core and step files joined. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: git grep for 'state-write' and 'mark this phase' finds no assertion in *.test.js; implement-trd-split.test.js:221-242 is the only check that reads the core alone) | amendment — no objective recorded |  | None | [test-gap] AC-B004: No test checks that the Phase Loop state-write-before-dispatch line, Output discipline and Autonomous-execution discipline stay in the core file itself. The tests that cover them read the core and step files joined. no longer holds |
| AMEND-004 | [test-gap] AC-D001: No test checks what docs/reference/implement-trd.md says about the step files: their paths, the '## Step files' index and the rules-history link. This also covers O13. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: The only tests that read the page are implement-trd-review-tests-prose.test.js:55 and run-limit-reference-docs.test.js:13, and neither mentions the step files) | amendment — no objective recorded |  | None | [test-gap] AC-D001: No test checks what docs/reference/implement-trd.md says about the step files: their paths, the '## Step files' index and the rules-history link. This also covers O13. no longer holds |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | Test helper, with its unit tests | None | single task |
| 2 | Move existing tests onto the helper | B001 | single task |
| 3 | The split | B003 | single task |
| 4 | Split guards (with the refresh fix), size guard, reference doc | B004 | B005, B006, D001 in parallel (different files) |
| 5 | [LIVE] headless run of the assembled feature | Phase 4 | single task |

### 5.2 Session Details

#### Phase 1: Helper

**Session 1A: Command text helper**
- Tasks: SPLIT-B001
- Agent: @backend-implementer

#### Phase 2: Tests onto the helper

**Session 2A: Test migration**
- Tasks: SPLIT-B003
- Agent: @backend-implementer
- Blocked by: Session 1A

#### Phase 3: The split

**Session 3A: Split**
- Tasks: SPLIT-B004
- Agent: @backend-implementer
- Blocked by: Session 2A

#### Phase 4: Guards and documentation

**Session 4A: Split guards**
- Tasks: SPLIT-B005
- Agent: @backend-implementer
- Can parallelize with: Sessions 4B, 4C

**Session 4B: Size test**
- Tasks: SPLIT-B006
- Agent: @backend-implementer
- Can parallelize with: Sessions 4A, 4C

**Session 4C: Reference doc**
- Tasks: SPLIT-D001
- Agent: @backend-implementer
- Can parallelize with: Sessions 4A, 4B

#### Phase 5: Live verification

**Session 5A: Headless run**
- Tasks: SPLIT-T001
- Agent: @verify-app
- Blocked by: Phase 4

### 5.3 Parallelization Map

```mermaid
gantt
    title Execution Plan (no time scale - dependency order only)
    dateFormat X
    axisFormat %s
    section Phase 1
    B001 helper: b1, 0, 1
    section Phase 2
    B003 tests to helper: b3, after b1, 1
    section Phase 3
    B004 split: b4, after b3, 1
    section Phase 4
    B005 split test: b5, after b4, 1
    B006 size test: b6, after b4, 1
    D001 reference doc: d1, after b4, 1
    section Phase 5
    T001 live run: t1, after b5 b6 d1, 1
```

### 5.4 Critical Path

SPLIT-B001 → SPLIT-B003 → SPLIT-B004 → SPLIT-B005 (or B006, D001) → SPLIT-T001.

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | constitution.md Quality Gates | test/helpers/command-text.js |
| Integration Tests | 50% when applicable | constitution.md Quality Gates | Not applicable as a coverage figure: no new code crosses a seam between components. The end-to-end proof is SPLIT-T001 [LIVE] (O6) |

Behaviour preserved (O5): the investigation's three baseline commands (`npx jest --no-watchman`, `pytest packages/router/tests`, `bats test/integration/tests/runtime-integrity.test.sh packages/core/scripts/scaffold-project.test.sh`) pass after the change, plus the new size and split tests and the new scaffold-project.test.sh case (D18).

### 6.2 Code Quality Standards

CLAUDE.md Security Considerations: command-text.js reads files and starts no subprocess, and the one-time diff of D8 is a shell command run once in SPLIT-B004, not code. The new scaffold-project.test.sh case quotes every variable (Shell Script Safety).

### 6.3 Security Requirements

None. The change moves prompt text and adds test-only helpers, and handles no credentials, personal data or external input.

## 7. Risk Assessment

### 7.1 Risks Imported from the investigation

| ID | Risk | Technical Mitigation |
|----|------|---------------------|
| R1 | The run that implements this is itself /implement-trd. If the session compacts mid-run, the old full text is needed | The old text is available as `git show c21a99d9:packages/core/commands/implement-trd.md`. SPLIT-B004 is one task, so the tree is never left half-split at a checkpoint |

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR2 | A session following "read implement-trd §8.1a and follow it" (from /verify-build) reads the core, stops at the index, and acts without opening implement-trd-8-verify.md | Med | High | Each index row lists every section number it holds, and the index's rule 2 (3.2) tells a session sent by another command to open the row's file whatever its Read when says. D12(b) proves that every cited number resolves. SPLIT-T001 shows the model following the index on the default path |
| TR3 | The core plus the index does not fit in 20,000 bytes (measured head plus tail is 16,738, leaving 3,262; the index, the 3.2 rules, the D6 re-read rule and 3.3's lines and table come to about 6,400 in this TRD's wording) | High | Med | D4's ordered moves, (a) to (e), free about 3,800 bytes, and 3.3's field list stays out of the core. Read when cells stay a short phrase, and 3.3's per-step list is one short row per step. Still over after (e): SPLIT-B004 stops for /refine-trd and does not reword |
| TR4 | Existing tests use retired text as slice anchors. Found: implement-trd-battery.test.js:12 ends its slice at the "reviewPrompt" marker. Removing the marker changes the slice silently rather than failing | High | Med | SPLIT-B004 re-anchors each such slice on the next live heading (for that slice, `{last_checkpoint_commit_or_merge_base}` or `### 4.4`), so it covers the same live text. The inventory records each re-anchor. Before editing, grep tests for every retired passage's opening words |
| TR5 | fix-always-loaded-context merges during this work and repoints citations inside implement-trd.md | Low | Med | D17 |
| TR6 | implement-trd-8-verify.md (49,339 bytes) is cut short by the Read tool | Low | High | Contingency below |

### 7.3 Contingency Plans

**TR6**: if SPLIT-T001's transcript shows a Read of file 15 returning a truncation notice, cut file 15 at §8.1a into two files with the same Read when, update the index and the inventory, and re-run B005 and T001.

## 8. Non-Goals (Scope Boundaries)

| Source ID | Non-Goal | Rationale |
|-----------|----------|-----------|
| roadmap item 2 | Splitting verify-build.md and audit-build.md | A later feature. This TRD only holds them at their ceiling (3.6) |
| roadmap item 3 | Splitting create-trd.md and create-prd.md | A later feature |
| roadmap item 4 | Passing subagent briefs and contracts by path, including splitting task-delegation.md and functional-verification.md | A later feature |
| roadmap item 5 | Measuring bytes loaded and subagent start tokens before and after, and the forced-compaction check of the re-attach limit | A later feature (a /task) |
| roadmap fence | Splitting plan, init-project, rebase-project, refine-verification, refine-design or ship-build | Owner call 2026-12-21: hold them at their current size; the size test stops growth |
| roadmap fence | The always-loaded rules, CLAUDE.md and the router hint | Covered by docs/plans/fix-always-loaded-context/ |
| roadmap fence | Pruning .claude/verification-notes.md | Separate job; no command prunes it today |
| roadmap fence; investigation Decision | Any change to what /implement-trd does: its steps, flags, gates, banners or defaults, including rewording for brevity | The request is to cut size without losing behaviour |
| roadmap fence | Improvements 4 to 10 of the comparison | Not requested |
| roadmap fence | Changes to constitution.md, stack.md, verification.md, ship.md or design.md | Owner-governed files |

## Verification Artifacts

None apply — This change has no UI design, no interaction diagram, and renders no data. The four `check` skills in packages/skills/framework-skills.txt are all design checks.

## Verification Environment

**Environment**: local
**Refresh**: none declared
**Cannot be checked there**: O6's headless /implement-trd run needs a live model session. That is the fixtures environment of verification.md §1 (refresh: scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>), where SPLIT-T001 runs. Failures that occur only on the GitHub Actions runner cannot be reproduced here (verification.md §5).

## 9. Task Grounding

### SPLIT-B001
- **Touches:** `test/helpers/command-text.js` (new), `test/helpers/command-text.test.js` (new)
- **Reuse:** `findSection()`, `findTables()` and `splitRowCells()`, all exported from `packages/core/lib/trd-parser.js` (`module.exports`), for the `## Step files` table; do not write another Markdown table splitter [read]. No command-text helper exists: each prose test defines its own local `read`/`flat` [read]
- **Follow:** the CommonJS `'use strict'` modules in `test/helpers/` with the test beside each (`sunstone-form.js` / `sunstone-form.test.js`); package tests require them by relative path, e.g. `require('../../../test/helpers/br-stub')` in `packages/core/hooks/beads-lifecycle.test.js` [read]. Jest's `testPathIgnorePatterns` in `package.json` does not exclude `test/helpers/` [read]
- **Careful:** the index's `File` cell is always `.claude/contracts/<file>` (3.2), so tree `packages` must take the basename and resolve it under `packages/core/contracts/` [inferred]. `findSection` returns `end` at the next heading of the same or higher level, so the core head keeps the `---` before `## Output discipline`; join without trimming or adding newlines, because tests slice on exact strings [read]. Parse only the `File` column: `Sections` and `Read when` are prose for the session, and SPLIT-B005 resolves citations against headings and the index text, not a parsed `Sections` list (D5, D12) [inferred]

### SPLIT-B003
- **Touches:** in `packages/core/commands/`: `agent-mention-prose`, `audit-first-order`, `command-heredocs`, `implement-trd-battery`, `implement-trd-beads-prose`, `implement-trd-review-tests-prose`, `implement-trd-run-limit-prose`, `implement-trd-shipping`, `implement-trd-start-prose`, `implement-trd-sunstone-prose`, `no-prd-objectives-prose`, `notes-commit-prose`, `owner-rules-wiring`, `publish-switch-prose`, `record-criteria-prose`, `records-ref-readers-prose`, `records-ref-writers-prose`, `verification-not-run-prose`, `verify-build-criteria`, `verify-command-surface`, `waived-defects-close-prose` (all `.test.js`); `packages/core/contracts/rerun-scope.test.js`; `packages/core/lib/fix-template.test.js`, `owner-rules.wiring.test.js`; `packages/core/workflows/rm-shape.test.js` [read]
- **Reuse:** `commandText` / `commandFiles` from SPLIT-B001; keep each file's own `flat`/`between`/`section` slicers and change only what feeds them [read]
- **Replaces:** the direct `fs.readFileSync(... 'implement-trd.md')` content reads (`raw`, `implement`, `impl`, `trd`, `COMMAND`, `read(CORE_IMPLEMENT)`) in those files
- **Follow:** for directory walkers, map each command file through `commandText(<basename>)`; a command with no index comes back unchanged [inferred]. Walkers over `packages/core/commands` only, which would lose the step files: `command-heredocs.test.js` (`COMMANDS_DIR`), `rm-shape.test.js` ('command bash blocks carry no dangerous rm shape'), `agent-mention-prose.test.js` (`targets()`), and `verify-command-surface.test.js` `HAND_EDIT` / `has no hand-edit instruction` (about line 1929). The TRD names only the first two of these [read]
- **Careful:**
  - `publish-switch-prose.test.js` 'the scan finds the publish sites' expects `packages/core/commands/implement-trd.md` among the sites. The only publish sites are in §9.0a, which moves to `contracts/implement-trd-9-completion.md`, so attribute step files to their command (scan `commandText` for commands and drop indexed step files from the contracts list) [read]
  - `records-ref-writers-prose.test.js` `WRITE_COUNTS` pins 3 for `commands/implement-trd.md`, and two of those lines move to step files: count over `commandText` [read]
  - Keep byte-identity checks on raw per-path reads. Several share a helper or constant with the content reads (`verify-command-surface.test.js` `expect(read(CLAUDE_IMPLEMENT)).toBe(raw)`; `records-ref-readers-prose` compares `.claude/commands` with `read(f)`), so switching the shared helper would compare a raw core with joined text [read]
  - `rerun-scope.test.js` ('%s reads the contract') requires `rerun-scope` in `implement-trd.md`; every mention is in Step 4. It does not match a grep for `implement-trd\.md` [read]
  - `task-graph.test.js` and `implement-phase.test.js` only mention the command in comments, and `verify-functional-trd-sync.test.js` reads only its frontmatter `argument-hint`: no change is required there [read]
  - `run-limit-reference-docs.test.js` and one case of `implement-trd-review-tests-prose.test.js` read `docs/reference/implement-trd.md`, not the command [read]
  - `test/integration/tests/runtime-integrity.test.sh` lists `implement-trd.md` by path for mirror parity; step files are covered by its 'every file mirrored into .claude/' case, which skips a file missing from `.claude/` [read]
  - SPLIT-B004 edits some of the same test files (re-anchoring); the declared order B003 then B004 serialises them

### SPLIT-B004
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`; 17 new `packages/core/contracts/implement-trd-*.md` and their 17 `.claude/contracts/` mirrors; `docs/rules-history/implement-trd.md` (new); `docs/plans/prompt-size-reduction/implement-trd-inventory.md` (new); `packages/core/commands/implement-trd-battery.test.js` and `verify-command-surface.test.js` (re-anchor); `packages/core/lib/implement-state.js` and `.claude/lib/implement-state.js` if the stale comment below is corrected
- **Reuse:** `copy_contracts()` in `packages/core/scripts/scaffold-project.sh` already copies every `contracts/*.md`, and `packages/full/contracts` is a symlink: no script change in this task; D18's refresh fix is SPLIT-B005's [read]. New files need no `shipped-hashes.json` entry for `--check`: its `cover` step only fails on a listed path that nothing ships [read]. `commandText` from SPLIT-B001 for the one-time diff of D8 [read TRD]
- **Replaces:** the single-file body of `implement-trd.md` (Step 1 to Compatibility leaves the core), and the four 3.5 passages, which are deleted from the command. The doc comment on `checkpoint()` in `implement-state.js` cites ``implement-trd.md "### State File Schema" (`:1541`)``; that schema moves to `implement-trd-6-state.md` [read]
- **Follow:** `docs/rules-history/async-discipline.md`, `autonomy.md`, `command-status.md` for the history file; the flat `ship-primitive-*.md` contracts for step files read on demand [read]
- **Careful:**
  - Retired tests anchors: `implement-trd-battery.test.js` `gate` ends at `` **`reviewPrompt` `` (silently widens), and `verify-command-surface.test.js` 'Step 7.2 still says it does not block' does `between(text, '## Step 7: End-of-Run Review', '### 7.1')` (fails). Re-anchor the second on `### 7.2 ` [read]
  - The live `{last_checkpoint_commit_or_merge_base}` definition (``is `state.checkpoints`'s last entry's `commit` ``, about lines 1392-1393) sits inside the TRD's 1375-1393 range and must stay in file 10. The reviewPrompt history ends about line 1390 [read]
  - The base file has 3,326 lines: the core tail is 3213-3326 [ran]
  - `--no-verify` also reads file 8: §3.6a is skipped only under `--chained` and on the §3.6 step 0 path (lines 38-39, 826, 1098-1099), and Step 9 reports its owner-rules notices and needs-owner environments (lines 2854, 2894) [read]
  - `--no-verify` reads file 7 for §3.6 step 1's PRD resolution order, which §7.3 uses ("by its step 1 order", lines 1938-1939); its Read when is "unless --chained" (3.2), and nothing in it is dispatched on that path [read]
  - 3.3 counts `deferred` (§4.1a, line 1296) as done. It proves this run's audit by a this-run verification entry, or by an `audit.runId` equal to a round in `audit-rounds.jsonl` whose `ts` is at or after `run_started_at` (§3.6 step 1, line 944), because nothing clears `implement.json`'s `audit` key between runs and /audit-build records its round before §7.3 writes the field (audit-build.md:326-339). `run_started_at` is not in the Step 6 schema block; it is written only by §3.6 step 1 [read]
  - `ensemble.beads`: §3.1b says the setting is read by `beads.js` and nowhere else; `node .claude/lib/beads.js enabled --text` already reports it [read]
  - Size: lines 1-146 are 10,238 bytes and the tail 6,500, leaving 3,262. The index, the four rules, the re-read rule and 3.3's lines and table come to about 6,400 bytes; expect to need D4's moves (a) to (e), which free about 3,800 bytes [ran sizes; fit inferred]
  - `$ARGUMENTS` in Step 1's prose is substituted today because it is in the command file; in a step file it stays literal. Leave it (verbatim), and `implement-trd-start-prose.test.js` pins the literal [read]
  - `runtime-integrity.test.sh`'s mirror case skips a file that is absent from `.claude/`, so it will not catch a step file you forgot to copy; check all 17 exist [read]
  - Index rows and new rule text now precede every step, so a first-occurrence search for a bare `§x.y` lands in the index; keep heading-style anchors (`### `, `## Step N:`) [inferred]

### SPLIT-B005
- **Touches:** `packages/core/commands/implement-trd-split.test.js` (new). No `.claude/commands/` copy: the drift test in `test/integration/tests/runtime-integrity.test.sh` skips `.test.js` (`SKIP = lambda f: f.endswith('.test.js')`) [read]. `packages/core/scripts/scaffold-project.sh` (`copy_contracts`, lines 478-480, and the comment above `refresh_skips_absent`, lines 332-347) and `packages/core/scripts/scaffold-project.test.sh` (one new case). The script has no `.claude/` copy: `.claude/scripts/` holds only `run-profile.js`, and `packages/full/scripts` is a symlink to `../core/scripts` [ran].
- **Reuse:** `commandFiles` from `test/helpers/command-text.js` (SPLIT-B001) for the indexed files; do not parse the index's File column a second time [read TRD]. In BATS, `_get_plugin_dir` and the scaffold-then-refresh shape of `ITR-B014: --refresh DOES update .claude/lib when already present` (`scaffold-project.test.sh`, about line 627) [read].
- **Follow:** the sibling prose tests in `packages/core/commands/` (`const REPO = path.resolve(__dirname, '../../..')`, as in `run-limit-reference-docs.test.js`) [read]. The present-only refresh cases `RUNTIME-T001: refresh performs no mkdir of absent directories` (about line 2165) and `ITR-B014: --refresh does not create .claude/lib when absent` (about line 608) must pass unchanged [read].
- **Careful:**
  - D12(b): of 93 citations found under `packages/core`, `docs/reference`, `docs/guides` and `test/smoke`, only 39 use the literal `implement-trd §N` / `implement-trd.md §N` form; 54 carry a backtick (`implement-trd` + backtick + ` §8.1a`, common in `verify-build.md` and `audit-build.md`). The pattern must accept an optional leading `/`, an optional `.md` and an optional closing backtick [ran]. All cited numbers match a heading of today's command: 1.2 10.1 2.1a 3 3.3 3.5 3.6 3.6a 3.7 4.1 4.1a 4.2 7.2 7.3 8 8.1 8.1a 8.1b 8.2 8.3 8.4 8.5 9 9.0a [ran].
  - Bare `§3`, `§8`, `§9` are cited, so a step number resolves as `Step 8` in the index and `## Step 8:` as a heading. Match whole tokens, so that `§3.6` is not found inside `§3.6a`. The `Sections` cells list each number one by one (3.2); a range such as table 3.1's `§1.0-§1.6` would not resolve [inferred].
  - The scan of `packages/core/**/*.js` includes this test file. Build the bad fixture citation by concatenation (`'implement-trd §' + '9.9'`), or the real-tree check fails on itself [inferred].
  - To show the failure cases, each check must take a root directory as a parameter and run against a temporary copy; never mutate the real tree (suites run in parallel) [inferred].
  - The refresh fix changes only which folder `copy_contracts` checks before skipping; refresh still never creates `.claude/commands/` or any other component folder [read]. In the new case, take the step-file names from the scaffolded core's `## Step files` section with grep, not from a glob of the plugin's contracts folder, so a file the index names but the plugin lacks fails the case [inferred].
  - `copy_contracts` under `--refresh` already runs `mkdir -p "$dest"` and prints "Added contract" for a file new to the project, so the fix is the one argument passed to `refresh_skips_absent` [read].

### SPLIT-B006
- **Touches:** `packages/core/commands/command-size.test.js` (new; not mirrored, same `.test.js` skip as above) [read].
- **Reuse:** nothing. No existing test checks command file size [ran: grep for `statSync(...).size`, `byteLength`, `wc -c` under `packages/core` tests and `runtime-integrity.test.sh`]. The byte-ceiling test there covers only rule files and CLAUDE.md [read].
- **Follow:** `@test "the rule files' and CLAUDE.md's byte ceilings hold, in both copies"` in `test/integration/tests/runtime-integrity.test.sh`: the failure names the file, its size and the ceiling, and a comment records why any ceiling was raised [read].
- **Careful:** all ten ceiling values in TRD 3.6 equal both `git show c21a99d9:...| wc -c` and the current files; the largest unlisted command is `cleanup-project.md` at 19,110 [ran]. The parallel `docs/plans/fix-always-loaded-context/brief.md` repoints citations inside `plan.md`, `verify-build.md`, `create-prd.md` and others that sit exactly at their ceiling [read]; if it merges first, re-check the sizes on the merged base.

### SPLIT-D001
- **Touches:** `docs/reference/implement-trd.md` [read].
- **Replaces:** two statements that become false: "Where a step is named (for example §4.4), it is a heading in the command file" (the `**Sources.**` paragraph, about line 9) and "the reasoning is in §7.1" (section "## 7. End-of-run review and audit", about line 282), which must point at `docs/rules-history/implement-trd.md` [read]. The `**Sources.**` table row "The command: a prompt that the lead session ... follows" needs the step files beside it [read].
- **Careful:** two tests read this page. `implement-trd-review-tests-prose.test.js` slices from "## 7. End-of-run review and audit" to "**Then the audit" and expects "a test-judging instruction after the range in `args`" plus three "every ..." phrases inside it. `run-limit-reference-docs.test.js` expects `ensemble.verificationRunLimit`, "default 2" (or equivalent) and `ruling-request.md` [read]. `docs/reference/README.md` (about lines 163-164) still points readers to `implement-trd.md` for "Step 1: Preflight" and §4.2; those now resolve through the step index [read].

### SPLIT-T001
- **Touches:** `test/smoke/scenarios/implement-one-task.sh`; `test/smoke/README.md` (the `implement-one-task` row lists what the scenario asserts) [read]; evidence under `.trd-state/split-implement-trd-core-and-steps/evidence/live/SPLIT-T001/`.
- **Reuse:** the scenario's `SESSION_FILE`; the `grep '^{' "$session_file" | jq` pattern of `smoke_agent_invoked` in `test/smoke/lib/project.sh` (the transcript has a non-JSON first line); `assert_pass_raw`/`assert_fail_raw` from `lib/assert.sh`; `node .claude/lib/live-evidence.js record` for the manifest [read]. The Workflow-name matching to copy is `isPhaseWorkflow` in `test/smoke/check-implement-pipeline.js` (name may be `implement-phase`, `ensemble-vnext:implement-phase` or a scriptPath; the function is not exported) [read].
- **Careful:**
  - The scenario's `cleanup` deletes the project, including `.session.jsonl`, when everything passes. Run with `SMOKE_KEEP=1` and copy the transcript out [read].
  - The run is bounded by `smoke_claude "$PROMPT" 840` (runner cap 900), longer than the Bash tool's 600s foreground limit; run it in the background [read].
  - Count only the lead's Read calls (drop records with `parent_tool_use_id`), and match `file_path` by basename: it will be an absolute path inside the scratch project [inferred].
  - The fixture TRD from `smoke_write_trd` has no `**Source PRD**`, `## Reproduction`, `## Intended Change` or `## Behaviour Preserved` [ran: grep], so verification should end `not run` at §8.1 and never call `verify-functional`; that half of 3.8 item 3 is then not exercised [inferred].
  - 3.8 item 2 counts only Reads before the first `audit-build` Skill call: /audit-build can chain `/implement-trd --reconcile --chained` in the same session, a run of its own that reads files 2 and 9 by its own flags (3.2, rule 2) [read]
  - A live-manifest line is capped at 2,048 bytes and stores an absolute path plus sha256 per covered file, so one record covering the core, 17 step files and the scenario will be rejected. Split into narrower artifacts, each with its own `--covers` [read cap; size inferred].

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-003

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-004

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | The investigation says "every instruction" must be accounted for. Is a line-range inventory fine-grained enough? | Yes: unbroken line ranges by heading, plus `added` rows for new text, proven once by a diff of the old file against the joined text (D8) | Decides the inventory's format and how it is proven | A per-sentence inventory would need its own checker. The diff already shows every sentence that did not move verbatim |
| OQ-2 | Which passages beyond the four named count as "similar" retired passages? | Only a passage that describes a step that no longer exists and carries no live rule. The implementer may add one only under that test, recorded in the inventory (D7) | Over-eager removal would drop live rules (fails O2/O7) | A reviewer finds a removed live rule: the inventory and its diff show where it went, and it moves back |
| OQ-3 | The current-step rule (3.3) is new text in the core. Does it place a compacted session correctly on every path? | It reads only values the command writes today (3.3 lists each with its line). These costs are accepted. A compaction in Step 3 or Step 4 re-runs Step 3 from §3.1; on the default path that dispatches the derive pass again, and the second definition, from the same source and objectives, replaces the first. A compaction between §7.2 and §7.3 re-runs §7.2. Where nothing can prove this run's audit (--no-verify, and --chained, which never audits), a compaction after the last task sends the session back to Step 7, re-running the review and, outside --chained, the audit. So does a compaction after an audit that did not pass (its `runId` is null) and before Step 8's run entry. A Step 8 that ended at §8.1 as `not run` records no run entry, so a compaction in Step 9 re-enters Step 8, which ends the same way at once | An off-by-one sends a session to the wrong step | Each doubtful case goes back a step rather than forward, so the cost is a repeated review or audit, never a skipped one. SPLIT-B004 confirms the values against implement-state.js, verification-runs.js and audit-rounds.js |
| OQ-4 | Should step files cite each other by .claude/contracts/ path, given that the old file cites task-delegation by packages/core/contracts/ path (line 659)? | New references use .claude/contracts/. The existing line 659 moves verbatim and unchanged | Consistency of paths inside a scaffolded project | Paths that are fine in this repository may fail in a project; this is already true of line 659 today and is outside this scope |
| OQ-6 | 3.3 cannot place two compactions (3.3, "What the rule cannot place"): one inside Steps 1 to 3 of a run that began with every task done, before §3.6 step 1, and one inside Steps 1 or 2 of a run with unfinished tasks. Should a run-start stamp be written on every path? | No. A stamp written at Step 1 on every path is the robust fix, but it adds a field to implement.json, and O7 holds the records the command writes. Both windows are a few tool calls long | The first can go forward to Step 8 or 9 on an earlier run's audit and verification records, and the second can skip the rest of a --reconcile or a branch switch | If a live run shows either, add the stamp as a separate, owner-approved change to the records (O7) |
| OQ-5 | Should the size test also cap the step files? | No. No source asks for it, and the roadmap budgets only the core | An oversized step file costs context but is never cut on re-attach | Add a cap in a later item if the measurement in item 5 shows a need |

## Could Not Verify

State after the second /audit-build of 2026-12-21 (5 of 5 verifiers reported; source: docs/plan/split-implement-trd-core-and-steps.investigation.md). That audit was a re-audit limited to the first round's defects and to the files changed since e90ec89b (this TRD, docs/plans/prompt-size-reduction/implement-trd-inventory.md and packages/core/commands/implement-trd-split.test.js); it took no fresh sample, so it confirms nothing about the requirements outside that scope. The first round (same date) settled seven of the eight rows the /audit-trd left here: the step files need no shipped-hashes entry; the Read tool returned all of implement-trd-8-verify.md in one call in SPLIT-T001's run4 transcript; no test still anchors on retired text and the full Jest run passed (180 suites, 7,210 passed, 2 skipped); verify-command-surface.test.js passes through the helper; the core is 19,981 bytes; and the run4 transcript makes every tool call 3.8 item 5 uses as a step boundary. What either audit found wrong is in its report, not here. The four rows below were outside what both audits checked, and stay open.

| Claim | Why it is unchecked | How I'd check it |
|-------|---------------------|------------------|
| /audit-build run ids are unique per call, so an earlier run's `audit.runId` never equals the `runId` of a round of this run (3.3 line 5 (b)) | Read in audit-build.md (a workflow run id, or `fallback-<ts>`); the Workflow runtime's id scheme was not read. Outside the re-audit's scope (no changed file touches it) | Read how the Workflow tool assigns run ids, or check audit-rounds.jsonl of a feature audited twice |
| The current-step rule (3.3) and the re-read rule (D6) place a compacted session at the right step and make it re-read the right files | The fixture run had no compaction; the rules are checked only as wording, in implement-trd-split.test.js (AMEND-002 added the wording checks for rule 3 and re-read items 3 and 4; no live compaction has been run) | A live run long enough to compact, or one compacted by hand mid-Step 4, with its transcript read for the re-reads 3.3 lists |
| A non-default flag path (--resume, --reconcile, --reset-state, --no-verify, --chained, ensemble.beads on) opens the files its Read when cells give, live | SPLIT-T001 runs the default path only; the other paths are checked as the inventory's flag table and the split test's Read when patterns, not in a session. Outside the re-audit's scope | Run implement-one-task.sh with each flag and apply 3.8's checks to its transcript |
| 3.8 item 3's second half: implement-trd-8-verify.md is read before the verify-functional Workflow call | The fixture's verification ended at §8.1 as `not run`, so no verify-functional call was made (run4/assertions.log notes it). Outside the re-audit's scope | A fixture whose TRD has a criterion verify-functional will exercise |
