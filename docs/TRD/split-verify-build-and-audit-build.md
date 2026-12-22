# TRD: Split /verify-build and /audit-build into cores and step files

**Version**: 1.2.0
**Status**: Draft
**Created**: 2026-12-21
**Last Updated**: 2026-12-21
**Author**: @technical-architect
**Source PRD**: docs/plan/split-verify-build-and-audit-build.investigation.md (investigation; no PRD exists for this refactor, which is a plan-route item). Parent roadmap: docs/plans/prompt-size-reduction/roadmap.md, item 2 ("### 2. Split verify-build and audit-build")
**Task ID Prefix**: SVA

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial TRD creation | @technical-architect |
| 1.1.0 | 2026-12-21 | Applied an adversarial review's nine findings, each checked against the code at 35444848. (1) 3.4: verify-build's state file counts only when modified after the last `/verify-build` run entry's `started_at`; runs `start` never counts fall to Step 1; both rules first check for a Workflow call still outstanding (D7, TR2). (2) D2: a step file's name carries a number only where it is the step number other files cite; files are named by name throughout, not row number; split-test check (9). (3) `audit` is read under `--chained --close-deferred` for the `trd-hash` form (3.2, 3.3, 3.6). (4) `readout` is read before the audit report is written, `--chained --defer-close` included. (5) Re-read table: `2-preflight-inputs` for the fix loop, `3-derive` for sweep runs. (6) D14, 3.8, SVA-T001: the live fixture gets a success-definition source so Step 9 calls `--chained --close-deferred`, asserted; TR5. (7) audit-build's rule no longer waits for a workflow never dispatched; 3.2 states Execution's order (snapshot, scope, call). (8) 3.5: lines 168-174 stay; the lines 48-50 flag history moves. (9) Ranges end at 1037 and 713. Byte counts re-measured with wc -c, and 1.1's estimates redone: `--chained --defer-close` now reads about 1,900 bytes more than today | @technical-architect |
| 1.2.0 | 2026-12-21 | Applied the TRD audit's findings, each checked against the code at 35444848. D10 and OQ-2 now cover both identical runs with /implement-trd: the eight-line `record-nonblocking` passage (the longer) and the five-line red-proof passage, and say why neither is shared. 3.2: `close-deferred`'s cell reads "its steps 1 to 4", so only `4-close` lists `step 4`; split-test check (8) asserts that for audit-build. Check (3) states its heading-matching rule. SVA-B003: User Input's "every `/implement-trd` chain below" is a D1 `changed` anchor. SVA-T001 no longer waits for SVA-B005 or SVA-D001 (it reads neither's output). SVA-D001 adds docs/reference/agents.md and corrects two stale `/audit-build` rows in other-commands.md. A test path written in full in SVA-B002's grounding. Could Not Verify rewritten | @technical-architect |

## Objectives

O1 to O7 are copied from the investigation's Objectives table with its ids, wording and Must-pass marks. O8 to O10 come from statements elsewhere in the investigation and the roadmap that are not in that table. O11 and O12 come from the constitution.

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | verify-build.md and audit-build.md are each 20,000 bytes or less (wc -c), and their names are removed from CEILINGS in packages/core/commands/command-size.test.js | investigation O1 ("your instruction, 2026-12-21"); roadmap item 2, acceptance 1 | yes |
| O2 | Every mode and flag of both commands reaches the same instructions as before, including when /implement-trd or /verify-build invokes them chained | investigation O2; roadmap item 2, acceptance 3 | yes |
| O3 | Step files in packages/core/contracts/ are read at their step and again after a compaction; text only one mode needs (criteria, chained, defer-close, close-deferred, no-fix, the fix loop) is in a file read only in that mode | investigation O3; roadmap item 2 brief | yes |
| O4 | A written inventory accounts for every instruction in the two old files | investigation O4; roadmap item 2, acceptance 2 | |
| O5 | Where verify-build and /implement-trd's verification step give truly the same instruction, one step file holds it, not two copies | investigation O5; roadmap item 2 brief | |
| O6 | History (rationale for past decisions, retired behaviour) is in docs/rules-history/, not in the commands | investigation O6; roadmap item 2 brief ("Move history to docs/rules-history/") | |
| O7 | No existing test is deleted or weakened; all suites pass; .claude/ matches packages/ | investigation O7; roadmap item 2, acceptance 4. "All suites pass" is measured as the investigation's Behaviour Preserved section states it: the same three commands as the baseline at 35444848, with 0 failures, BATS run under umask 022 | yes |
| O8 | The public surface does not move: both commands' frontmatter fields (name, description, argument-hint), flags, gates, banners, RETURN lines (the `[STATUS: /audit-build] RETURN` and `[STATUS: /verify-build] RETURN` lines callers branch on), the Workflow argument names and values passed to audit-build and verify-functional, and the state files and report files written | investigation, "Behaviour Preserved: Public surface that must not move"; investigation Decision 5 ("The split is moves only: no change to any step, flag, gate, banner or default"); roadmap out-of-scope fence, "Any change to what a command does" | |
| O9 | Citations into the two commands from other files (implement-trd step files, close-feature.md, contracts, lib comments, smoke scenarios, reference docs) still resolve after the move; a citation such as "verify-build step 3" or "audit-build step 4" is findable through the new index | investigation Grounding, "Citations INTO these commands" bullet | |
| O10 | One headless fixture run of /audit-build shows, in its transcript, each step file read at its step | roadmap item 2, "How it will be checked" ("one headless fixture run of /audit-build"); investigation Decision 9 | |
| O11 | New JavaScript (the test-helper extension in SVA-B001) has unit tests, with unit coverage of the changed helper at or above 60% | constitution.md Quality Gates (unit >= 60%; integration >= 50% "when applicable", and no integration coverage figure applies here, see 6.1) | |
| O12 | Documentation is updated for the new layout | constitution.md Quality Gates, "Documentation updated" | |

## 1. Overview

### 1.1 Technical Summary

At 35444848, packages/core/commands/verify-build.md is 77,496 bytes (1,037 lines) and packages/core/commands/audit-build.md is 49,160 bytes (713 lines), both measured with wc -c and wc -l. Both are held at those sizes by the ceiling list in command-size.test.js. Claude Code loads the whole file when the command is invoked and re-attaches only the first 60,000 characters after a compaction (the roadmap's measurement), so verify-build loses its last quarter after a compaction today.

This change applies the pattern that split /implement-trd (docs/TRD/split-implement-trd-core-and-steps.md, pull request #287) to both commands, and reuses everything that change built: the step-file layout in packages/core/contracts/, the `## Step files` index with its Sections | File | Read when table, the core's reading rules, test/helpers/command-text.js, command-size.test.js, implement-trd-split.test.js, and the delivery of contracts by `scaffold-project.sh --refresh`. Nothing new is invented where the predecessor already decided; this TRD inherits its decisions D1 (verbatim move), D2 (flat contracts/ layout), D5 (index format), D6 (reading and re-reading), D8 (inventory proven once by a diff), D10 (tests move to the helper before the split) and D16 (mirroring in the same task), and says where it departs.

- **verify-build** becomes a core of about 16,000 bytes and 11 step files (3.1). The core keeps the frontmatter, the `## User Input` block with `$ARGUMENTS`, the `## Why this exists separately` section's two live rules, the new index, and the tail: Output discipline, the Artifact link section and Autonomy.
- **audit-build** becomes a core of about 14,500 bytes and 9 step files (3.2). The core keeps the frontmatter fields, `## User Input` (argument parsing, the No TRD exit, the caller-mode parsing), `## What this command is for`, the index, and the tail: Output discipline and Autonomy.
- Text that only one mode needs moves into a file read only in that mode: verify-build's `--chained`, `--criteria` and fix-loop sections, and its derive step; audit-build's caller-mode introduction, `--defer-close` and `--close-deferred`, each in its own file, and its re-audit scope. A mode also reads, at the step that needs it, an always-read file holding something it uses: `--chained --close-deferred` reads `audit` for the `trd-hash` form and `readout` for the unsynced-boards check, and every run that writes the audit report reads `readout` first (3.2).
- Instruction-free history (seven passages, 3.5, about 3,600 bytes) moves to two new pages, docs/rules-history/verify-build.md and docs/rules-history/audit-build.md.
- Two inventories, one per command, account for every line of the old files and are proven once by a diff of the old file against `commandText(<name>)` (D9).
- No text is shared into a new file with /implement-trd unless it is identical in words and in the conditions around it (D10). The existing citations ("Identical to `/implement-trd` §3.6a — read that section and follow it") stay and keep resolving through implement-trd's index.

**What the split buys** (estimates from the 3.1 and 3.2 byte counts, each file read once, no compaction; measuring real runs is roadmap item 5):

| Command and path | Read over a run, after | Today |
|------------------|------------------------|-------|
| verify-build, default (no plan in force, definition present) | about 57,000 bytes | 77,496 |
| verify-build, with the fix loop | about 70,000 | 77,496 |
| verify-build, `--criteria --no-fix --chained` (`/ship-build`'s re-proof) | about 55,000 | 77,496 |
| audit-build, standalone | about 47,000 (plus 1,463 on a re-audit) | 49,160 |
| audit-build, `--chained --defer-close` (`/implement-trd` §7.3) | about 51,000 | 49,160 |
| audit-build, `--chained --close-deferred` (`/implement-trd` Step 9, `/verify-build`'s held-back close) | about 46,000 | 49,160 |

The larger gain is the one the predecessor measured: invocation loads at most 20,000 bytes, and the whole core comes back after a compaction. For audit-build it is the only gain: the per-run saving is small, and `--chained --defer-close` reads about 1,900 bytes more than today, because it reads `readout` before writing the report (3.2) and the core gains the index.

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | How the text moves | Inherited from the predecessor's D1: each step file is one unbroken line range of the old file at 35444848, moved verbatim. The only edits are those the inventory records: a `history` removal (3.5), an `added` index and its rules, and a `changed` anchor only where "above"/"below" now points into another file AND names no section the index can resolve (an anchor that names a section, such as 'see "`--chained`" below', stays: the index finds it) | O2, O4, O8 | Investigation Decisions 1 and 5. A verbatim move is checked by one diff; a rewrite cannot be inventoried | Rewording for brevity during the split (rejected by the investigation: changes behaviour and breaks the inventory; revisit only as a separate, behaviour-reviewed change after this lands). Repointing every "below" anchor to its file name (grows the cores and edits text the index already resolves; revisit if a live run shows a session failing to find an anchored section) |
| D2 | Where step files live and their names | Inherited from the predecessor's D2: flat files in packages/core/contracts/, mirrored to .claude/contracts/, named `verify-build-<name>.md` and `audit-build-<name>.md` as listed in 3.1 and 3.2. A name carries a number only where that number is the step number other files cite: verify-build's Steps 1 to 5 (`1-resolve` to `5-report`; Step 3's two files both start `3-`) and audit-build's step 4, the close (`4-close`, cited as "`/audit-build` step 4"). Every other name is unnumbered (`fix-loop`, `readout`, `rounds`). Order always comes from the index, never from sorting | O1, O3, O9 | Investigation Decision 1 ("Follow the predecessor's layout exactly"), whose names keep one rule: the number in a name is the step number (`implement-trd-6-state` is Step 6, `implement-trd-10-stuck-errors` Step 10). copy_contracts, the shipped-hash list, rebase and runtime-integrity already cover the folder, and --refresh delivers it where commands are installed (predecessor D18, scaffold-project.sh:484-487) | Numbering every file by its place in the old file (1.0.0's choice; rejected: "`/audit-build` step 4" would live in a file numbered 3 beside a different file numbered 4, and "verify-build step 6", which means the fix loop's step 6, would read as the readout file numbered 6). A subfolder per command (new scaffold, hash and rebase wiring for no objective; revisit if contracts/ passes about 100 files and listing it becomes a problem) |
| D3 | verify-build granularity | 11 files (3.1). A boundary is placed where a flag or an input decides whether the text is needed: the derive step (3a: only when no definition exists, or the input is a sweep file), `--chained`, `--criteria`, the fix loop, the readout (not under an honoured `--chained`). The `--fix`/`--no-fix`/`--resume` section is one file read on every run, because it is what decides, before Step 1, whether the fix loop runs and whether `--fix` with `--resume` is refused. The paragraph "Record the success definition" (old lines 341-345), which closes step 3a but applies on every path, starts the 3b/3c file instead of ending the derive file | O3, O2, O4 | Unbroken ranges keep the inventory a single diff. Moving the boundary by five lines, instead of the paragraph, keeps the rule that applies on every path on every path | One file per top-level section (the derive step's 8 KB and the fix loop's 12 KB would load on every run). Splitting the `--resume` subsection out (978 bytes; step 1a.1 sends every restarted run to it, so it is needed whenever a state file reads `outcome: null`, which the session learns only at step 1a; revisit if that subsection grows) |
| D4 | audit-build granularity | 9 files (3.2). The `## Caller-only modes` section becomes three files: its introduction (the RETURN lines, needed by both modes), `--chained --defer-close` and `--chained --close-deferred`, so each mode reads only its own text (O3 names them separately). The 16.4 KB "After the workflow returns" section becomes four files cut at its own seams: steps 0-3, step 4 (the close, which `--close-deferred` runs), the re-audit scope (read only on a re-audit, and before the workflow call), and the finishing steps (notes, the TRD commit, publish, records, the pull request). The command-wide sections from `## What it checks` to `## Writing the audit report` form the first file | O3, O2, O1 | `--close-deferred` dispatches no workflow and needs step 4's close branch, the pull request, the unsynced-boards check and Execution's `trd-hash` form, so the cuts let it skip `rounds`, `reaudit` and `defer-close` (about 9 KB). The re-audit text must be read before the workflow call, so it cannot stay inside a file read after the workflow returns | One caller-modes file (fails O3: each mode would read the other's text). Keeping `## What it checks` to `## Could Not Verify` in the core (about 6.3 KB; the core would sit near 19,500 bytes, inside the budget by too little to absorb the index; revisit if the index shrinks or a live run shows the session needing those rules after a compaction without re-reading `audit`) |
| D5 | What each core keeps | verify-build: old lines 1-68 less the history passage 38-56, then `## Step files`, then old lines 966-1037 (Output discipline, Artifact link, Autonomy) unchanged. audit-build: old lines 1-75 less the frontmatter comment (lines 6-12) and the flag-history sentence ending at line 50 (3.5), then `## Step files`, then old lines 650-713 (Output discipline, Autonomy) unchanged. Argument parsing and `$ARGUMENTS` stay in each core (investigation Decision 4: `$ARGUMENTS` is substituted only in the command file). The Artifact link section stays in verify-build's core because step 1b's refusal, Step 5 and the fix loop all use it | O1, O8, O3 | The rules every step needs, and the argument values, must survive compaction, and only the core is re-attached. Both cores land well under 20,000 bytes (3.1, 3.2), so no fallback moves are planned, unlike the predecessor's D4 | Moving the Artifact link section into the Step 5 file (three steps use it, so it would be read by cross-reference from three places; revisit if the verify-build core nears the budget) |
| D6 | The index and the reading rules | The predecessor's D5 and D6, applied per command: one `## Step files` section in each core, placed where the step files' text begins, holding the four reading rules, the table, "Re-reading after a compaction" and "Finding the current step after a compaction" (3.3, 3.4). One extension to rule 2: a step of this command that cites another of its sections ("the `--resume` section below", "the fix loop's step 2", the readout's "Unsynced boards") opens the file holding that section, whatever its Read when, exactly as a citation from another command does | O3, O9, O2 | The rules were proven by the predecessor's live run (its changelog 1.4.0: sessions loaded step files with shell `cat`, ahead of their step, until the core said otherwise). The extension is needed because these commands cite their own sections across the new file boundaries (step 2 and `--chained` cite the fix loop's step 2; `--close-deferred` cites step 4, the pull request and the unsynced-boards check) | A shared reading-rules contract all split commands cite (one more file to read at the start of every run, and the predecessor's tests pin the rule text in implement-trd's core; revisit when the third and fourth splits, roadmap item 3, land) |
| D7 | Finding the current step after a compaction | Each core states a rule read from disk (investigation Decision 2), given in 3.4 and tied to the current run. verify-build reads `implement.json` (`functional_verification.fix` and `.runs`) and the run's `verification-state.json`, and counts the state file as this run's only when it was modified after the `started_at` of the last `/verify-build` run entry, which `verification-runs.js start` writes immediately before the first dispatch; a run `start` never counts (a sweep file, `--criteria`) therefore falls to Step 1. audit-build reads the TRD snapshot `trd-before-audit.md`, the first thing Execution writes, as this run's start, then `audit-build-report.md`, `audit-rounds.jsonl` and `closed.json` against it. One fact comes from the session, not the disk: whether a Workflow call it made has not returned. No file shows a dispatch before the workflow's first write (verify-functional persists its state from inside an agent, verify-functional.js:1031; audit-build writes nothing until it returns), so each rule checks that first and never dispatches a second time. Each rule adds no field and writes nothing | O3, O8 | A compaction summary drops exactly which step the session was in. Each value the rules read is written by the command today; `started_at` plays the part the predecessor's `run_started_at` plays | A rule keyed on `outcome: null` alone (1.0.0's: a state file left by a run that stopped, or the window before the workflow's first write, sent a session to wait for a workflow never sent, or to Step 5 on the previous run's outcome and a `finish` that miscounts the run limit). A new "current step" field written by each command (adds state and changes what the command writes, against O8; revisit if a live run shows the rules misplacing a session). Re-reading every step file after any compaction (about 57-70 KB for verify-build each time) |
| D8 | Where history goes | Two new pages in the form of the four already in docs/rules-history/: verify-build.md and audit-build.md, holding the passages of 3.5. A further passage may move only if it instructs nothing a step does not already state; each move is an inventory row | O6, O4 | The roadmap names docs/rules-history/ as the place; the inventory needs a named destination for every removed line | Deleting and relying on git history (no destination for the inventory). CHANGELOG.md (holds releases, not reasoning) |
| D9 | The inventories and how they are proven | docs/plans/prompt-size-reduction/verify-build-inventory.md and audit-build-inventory.md, each in the format of implement-trd-inventory.md: (1) rows covering every line of the old file at 35444848 with no gap or overlap, each `moved`, `history`, `changed` (with its reason) or `added`; (2) a flag-path section from 3.6; (3) a header recording the one-time diff `diff <(git show 35444848:packages/core/commands/<name>.md) <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('<name>'))")`, run from the repository root, with each hunk matched to a row. verify-build's inventory adds (4) the sharing comparison of D10 | O4, O2, O5 | Inherited from the predecessor's D8: one diff shows every line that did not move verbatim. The predecessor's audit found its hunk table one line off and missing four hunks (its AMEND-001), so here the table is generated from the diff output, not written by hand | A permanent diff test (fails on every later edit and needs 35444848 in the clone). One inventory for both commands (two independent proofs in one file, harder to check) |
| D10 | Sharing with /implement-trd's verification step | Keep sharing by citation: verify-build's "Identical to `/implement-trd` §3.6a / §8.1a / §8.1b — read that section and follow it" lines stay verbatim and keep resolving through implement-trd's index (checked by implement-trd-split.test.js, whose scan covers packages/core/contracts/). A new shared step file is created only for a block identical in words AND in the conditions around it (investigation Decision 3). The comparison is re-run at implementation over both files and recorded in the verification inventory. Expected result, from a diff of both files at 35444848: no block qualifies. Two identical runs exist. The longer is eight lines, blank lines included: the `nonBlocking` payload paragraph and its `record-nonblocking` command (verify-build lines 536-543, implement-trd-8-verify.md lines 603-610). It sits mid-paragraph, between a lead-in and a tail whose conditions differ: verify-build records after every workflow return (the first dispatch, each fix round's step 4, the re-proof retry), whatever the outcome; implement-trd records once, only when `outcome` is `satisfied`, and never promotes the entry to a task. The shorter is the five-line "A red proof is re-run, never started over" passage (verify-build lines 425-429, implement-trd-8-verify.md lines 477-481, about 480 bytes); it ends a paragraph whose conditions differ (implement-trd: end of run, HEAD usually local, the fresh and `--resume` paths; verify-build: the first dispatch and each fix round, the `--criteria` restriction). The remaining shared lines are single commands or Workflow-argument comments inside dispatch blocks whose values differ | O5, O8 | Investigation Decision 3 sets the test and forbids rewording either command to make text match. Extracting either run would add a citation and a Read to both commands at the same step, which costs more than it saves. The eight-line run is also mid-paragraph: extracting it would leave each command's differing lead-in and tail on either side of a pointer | Extract the red-proof passage, or the `record-nonblocking` passage, into a shared contract cited by both (edits both commands, so it is a `changed` row in each; revisit if OQ-2 is answered "share it"). Replace verify-build's copy with "as `/implement-trd` §8.3 says" (forces a 49 KB read for five lines) |
| D11 | Order of the test migration | Inherited from the predecessor's D10: the tests that read either command raw switch to `commandText` / `commandFiles` in their own task, before either split. With no index present the helper returns the whole file, so the suite is green before and after | O7 | Separates "tests read through the helper" from "the text moved", so a failure points at one | Doing it inside each split task (a red suite cannot tell a broken move from a broken test edit) |
| D12 | Guards for the split | (a) test/helpers/command-text.js gains `stepIndex(name, {root, tree})`, returning the index's rows as `{sections, file, readWhen}`, parsed with the same table lookup `load` already uses (3.7). (b) implement-trd-split.test.js's four command-generic checks (every indexed file in both trees and byte-identical; the index rows equal the files; no `<name>-*.md` in contracts/ left out of the index; no step file carries `$ARGUMENTS`) become a `describe.each` over `implement-trd`, `verify-build` and `audit-build`, with implement-trd's assertions unchanged. (c) New packages/core/commands/verify-build-split.test.js and audit-build-split.test.js hold each command's own checks: the reading-rule sentences, the expected Read when per file, what the core keeps, the frontmatter fields, the history passages, every `##`/`###` heading of a step file listed in its row, citations into the command resolving, and each numbered file name matching a step its row lists (3.7) | O1, O3, O9, O7, O11 | The investigation: "Extend or parameterize for the two new commands", and "write no second helper". Extending the one helper with what it already parses is not a second helper; the per-command assertions differ too much to parameterize | Copying the predecessor's local `indexRows` and mirror functions into each new test (duplicated test code, which the investigation's rejection of a second helper argues against). One parameterized file for all three commands' specific checks (implement-trd's § citation rules and CORE_KEEPS do not fit the other two; revisit when roadmap item 3 adds two more commands) |
| D13 | The size test | Remove `'verify-build.md'` and `'audit-build.md'` from CEILINGS in command-size.test.js; change nothing else in it | O1 | Inherited from the predecessor's D11 ("A later split removes its own name from CEILINGS"). The generic budget of 20,000 then applies | A per-command size test (rejected by the investigation) |
| D14 | How O10 is proven | Extend test/smoke/scenarios/implement-one-task.sh with the audit-build transcript assertions of 3.8, and give its fixture a success-definition source so verification can end `satisfied` and Step 9 calls `--chained --close-deferred`: a one-requirement fixture PRD named by a `**Source PRD**:` line in the fixture TRD (`smoke_write_trd` gains an optional fourth argument for it; called with three, its output is unchanged, so debug-path.sh's fixture does not move), and the fixture's own verification.md whose `local` row runs the working tree's tests. The run then invokes /audit-build in-session twice, `--chained --defer-close` at `/implement-trd` §7.3 (its "S7" boundary) and `--chained --close-deferred` at Step 9 (S9), and 3.8 asserts both. The scenario's internal timeout and the runner's cap rise together, 840 to 1500 s and 900 to 1600 s | O10, O3 | Reuses the fixture and the predecessor's jq harness, and covers both caller modes: the paths most changed by D4, and the ones holding 3.2's cross-file reads (`audit` for the `trd-hash` form, `readout` before the report). Without a source, Step 3.6 records `not run: no success definition derivable` and Step 9 closes nothing (implement-trd-3-derive.md step 4, implement-trd-9-completion.md), so `--close-deferred` would go unexercised. The PRD route is the one verify-functional.sh already drives through Step 3.6, and 1500 s is that scenario's budget for the same derive and verification loop (its `TIMEOUT_ON`). The roadmap asks for one run of /audit-build | An `## Intended Change` section in the fixture TRD instead of a PRD (also a source, implement-trd-3-derive.md step 3b; no scenario drives it yet). Proving `--close-deferred` by tests alone (leaves the path with the most cross-file reads unproven live). A new scenario running `/audit-build` standalone on a scaffolded fixture (covers the standalone path, at the cost of a second fixture and run; revisit if OQ-3 asks for it) |
| D15 | Mirroring | Inherited from the predecessor's D16: every packages/core change is copied to .claude/ in the same task | O7 | runtime-integrity.test.sh compares the two trees on every run | A mirror sweep at the end (leaves tasks red in between) |
| D16 | The stale shipped-hash list | Run `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19`, which adds release v4.17.19's hashes to packages/core/templates/shipped-hashes.json (investigation Decision 8, "absorbed [BLOCKS]") | O7 | Two tests in rebase-engine.test.sh fail on a full clone without it, so "all suites pass" cannot be met. The third failure there is the umask, an environment matter (Non-Goals) | Leave it to the next release step (O7 could not be met by this feature) |
| D17 | The related unmerged features | Keep the verify-functional arguments and every citation as they are today. "Pass subagent briefs and contracts by path" (roadmap item 4) and docs/plans/fix-always-loaded-context/ have not merged; whichever merges second keeps both changes. Before each split task's final commit, check origin/main for either and carry its changes into the moved text | O8 | Investigation Decisions 6 and 7; roadmap item 2, "Related" | Wait for them (blocks on unrelated plans). Ignore them (their edits would be lost in the moved text) |
| D18 | Mode-specific sentences inside an always-read step | A short passage about one mode that sits inside a step every path needs stays where it is, and the inventory lists it as embedded. Known cases: step 4's paragraph "Under `--chained --defer-close` the close above is not performed" (audit-build lines 382-386); the PR paragraph's last sentence on the two modes (line 485); verify-build step 3b's "Under `--criteria`, skip this step entirely" and its fix-loop sentence (lines 356-362), step 3c's `--criteria` overrides (396-402), Step 4's (483-490), and step 2's sentence on the fix loop and `--chained` (172-176) | O3, O4, O8 | Each is a pointer or an override at the point where the step acts; cutting it out would break the unbroken range (D1), reorder text and change what the always-read step says. O3 is met at the level of each mode's own sections, which do move | Cutting each passage into its mode's file (reorders the old text, so every move is a `changed` hunk, and leaves the always-read step silent where it must act differently; revisit if OQ-1 is answered "every sentence") |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Command and step files | Markdown | The prompt text | stack.md: prompts are Markdown |
| Test helper and tests | JavaScript (Node 18+), Jest ^29.7.0 | command-text.js, the split and size tests, the switched prose tests | stack.md |
| Shell tests and smoke | BATS ^1.9.0, bash, jq | runtime-integrity, rebase-engine, the implement-one-task smoke run | stack.md; jq is optional in stack.md and the smoke scenario already needs it |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| `/implement-trd` §7.3 and Step 9 (implement-trd-7-review-audit.md, implement-trd-9-completion.md) | `Skill(audit-build, "--chained --defer-close")` and `"--chained --close-deferred [--verified]"` | In | Branch on the `[STATUS: /audit-build] RETURN` lines, which move into audit-build-chained.md unchanged (O8) |
| `/plan --implement` (sweep chain), `/ship-build` re-proof | `Skill(verify-build, "<sweep> --chained")`, `"--criteria <ids> --no-fix --chained"` | In | Read `[STATUS: /verify-build] RETURN → …`, which moves into verify-build-chained.md unchanged |
| verify-build's fix loop and held-back close | `Skill(implement-trd, "--reconcile --chained")`, `Skill(audit-build, "--chained --close-deferred --verified")` | Out | Unchanged text, now in verify-build-fix-loop.md and verify-build-readout.md |
| verify-build's citations of `/implement-trd` §3.6, §3.6a, §8.1, §8.1a, §8.1b, §8.2, §8.3, §8.5 | Prose citation | Out | Resolved through implement-trd's index; guarded by implement-trd-split.test.js (D10) |
| Workflows verify-functional and audit-build | Workflow arguments | Out | Argument names and values unchanged (O8, D17) |
| scaffold-project.sh copy_contracts | File copy into projects | Out | Delivers contracts/*.md on scaffold, refresh (keyed on commands/, predecessor D18) and rebase; no change |
| test/integration/tests/runtime-integrity.test.sh | Mirror drift test | Both | Pairs packages/core/contracts with .claude/contracts; names audit-build.md (line 71), which stays as the core |

## 2. System Architecture

### 2.1 Architecture Overview

```mermaid
graph TB
    subgraph "Shipped (packages/core, mirrored to .claude)"
        VB["commands/verify-build.md (core)"] --> VBI["## Step files"]
        VBI --> VBS["contracts/verify-build-*.md (11)"]
        AB["commands/audit-build.md (core)"] --> ABI["## Step files"]
        ABI --> ABS["contracts/audit-build-*.md (9)"]
        VBS -->|"'Identical to /implement-trd §8.1a'"| ITI["implement-trd.md ## Step files"]
    end
    subgraph "Callers"
        IT["/implement-trd §7.3, Step 9"] -->|"--chained --defer-close / --close-deferred"| ABI
        PL["/plan sweep chain, /ship-build re-proof"] -->|"--chained, --criteria"| VBI
    end
    subgraph "Tests (not shipped)"
        H["test/helpers/command-text.js (commandText, commandFiles, stepIndex)"]
        SP["implement-trd-split.test.js (generic checks x3)"]
        VS["verify-build-split.test.js / audit-build-split.test.js"]
        SZ["command-size.test.js"]
        H --> VBI
        H --> ABI
        SP --> H
        VS --> H
        SZ --> VB
        SZ --> AB
    end
```

### 2.2 State Management

No state is added. The current-step rules (3.4) read files each command already writes, and one fact the session holds: whether a Workflow call it made has not returned yet.

## 3. Technical Specifications

### 3.1 verify-build: the partition

Line numbers and byte counts are packages/core/commands/verify-build.md at 35444848, which has 1,037 lines (wc -c of the lines, before any removal). Each step file is `packages/core/contracts/verify-build-<name>.md`, mirrored to `.claude/contracts/verify-build-<name>.md`, and holds the verbatim text of its range less the 3.5 passages in it. The rest of this TRD names a step file by its `<name>` alone, as the predecessor's core does ("each name is `.claude/contracts/implement-trd-<name>.md`"); a name carries a number only where it is the step number other files cite (D2).

| Name | Old lines | Holds | Bytes |
|------|-----------|-------|-------|
| core (commands/verify-build.md) | 1-68, 966-1037 | frontmatter; `## User Input`; `## Why this exists separately` (lines 57-65 only, 3.5); the new `## Step files`; Output discipline; Artifact link; Autonomy | 9,226 old, less 1,364 history, plus the index and its rules (about 8,100): about 16,000 |
| `1-resolve` | 69-156 | `## Steps`, Step 1, Step 1a, Step 1b | 5,350 |
| `2-preflight-inputs` | 157-221 | Step 2, Step 3 | 4,717 |
| `3-derive` | 222-340 | Step 3a, without its last paragraph | 8,022 (less 304 history) |
| `3-checks-lanes` | 341-403 | 3a's last paragraph ("Record the success definition", which applies on every path, D3), Step 3b, Step 3c | 4,826 |
| `4-dispatch` | 404-491 | Step 4 | 8,757 |
| `5-report` | 492-573 | Step 5 | 5,294 |
| `readout` | 574-694 | `## Readout` | 9,327 |
| `chained` | 695-734 | `## `--chained`` | 2,737 |
| `criteria` | 735-781 | `## `--criteria <ids>`` | 3,999 |
| `fix-flags` | 782-824 | `## `--fix [plan-path]`, `--no-fix`, and `--resume``, `### `--resume`` | 2,957 |
| `fix-loop` | 825-965 | `### The fix loop`, its steps 0 to 6 | 12,284 |

The `## Step files` section sits between old line 68 and old line 69, so `commandText('verify-build')` gives back the old order with the index inserted.

**Index rows**, in the core's own column order (Sections | File | Read when). Each File cell is `` `.claude/contracts/verify-build-<name>.md` ``, shown here by its name. Every `##`/`###` heading and every numbered step a file holds is listed in its Sections cell, one by one, so a cited step or section name is found by reading the row:

| Sections | File | Read when |
|----------|------|-----------|
| Steps: Step 1, Step 1a, Step 1b | `1-resolve` | always, when Step 1 starts |
| Step 2, Step 3 | `2-preflight-inputs` | always |
| Step 3a | `3-derive` | only when step 3 finds no success definition at the run's definition path, or the input is a sweep file (its sweep paragraphs apply whenever it is one) |
| Record the success definition, Step 3b, Step 3c | `3-checks-lanes` | always |
| Step 4 | `4-dispatch` | always |
| Step 5 | `5-report` | always |
| Readout | `readout` | at the end of the run, unless `--chained` is honoured |
| `--chained` | `chained` | only when `--chained` is honoured (a sweep file, or a TRD with `--criteria`); read once Step 1 has resolved the input |
| `--criteria <ids>` | `criteria` | only with `--criteria` on a TRD; read once Step 1 has resolved the input |
| `--fix [plan-path]`, `--no-fix`, `--resume` | `fix-flags` | always, before Step 1 (it refuses `--fix` with `--resume` before step 1, and step 1a.1 sends a restarted run to its `--resume` section) |
| The fix loop: step 0, step 1, step 2, step 3, step 4, step 5, step 6 | `fix-loop` | only when the fix loop runs: a plan in force (`fix-flags` decides), and none of `--no-fix`, `--resume` (step 1a.1's automatic resume included), `--criteria` or a sweep file. Read after step 1a and before step 2, because its step 0 changes steps 2 to 3c |

The Read when wording is the session's instruction; the implementer may tighten its words but not its meaning, and the split test pins each row's opening words (3.7).

### 3.2 audit-build: the partition

Line numbers and bytes are packages/core/commands/audit-build.md at 35444848, which has 713 lines. Each step file is `packages/core/contracts/audit-build-<name>.md`, mirrored to `.claude/contracts/`, and is named below by its `<name>`. Only `4-close` carries a number: it holds "After the workflow returns" step 4, the step other files cite as "`/audit-build` step 4" (D2).

| Name | Old lines | Holds | Bytes |
|------|-----------|-------|-------|
| core (commands/audit-build.md) | 1-75, 650-713 | frontmatter fields (the YAML comment, lines 6-12, and the flag-history sentence ending at line 50 go to history: 3.5); intro; `## User Input`; `## What this command is for` (lines 61-75; 76-89 go to history); the new `## Step files`; Output discipline; Autonomy | 1-89 and 650-713 are 8,603 old, less the history in them (1,656), plus the index and its rules (about 7,600): about 14,500 |
| `audit` | 90-296 | `## What it checks`, `## How traceability decides…`, `## What it may NOT do`, `### But it DOES close the loop`, `## Rejecting a bad finding…`, `## `## Could Not Verify`…`, `## Execution: the workflow is the orchestrator`, `## Guarding the TRD edit`, `## Writing the audit report` | 12,477 (less 318 history) |
| `rounds` | 297-343 | `## After the workflow returns`: introduction, step 0, step 1, step 2, step 3 | 5,043 |
| `4-close` | 344-397 | After the workflow returns: step 4 | 4,997 |
| `reaudit` | 398-414 | After the workflow returns: "Before a re-audit, choose its scope", "On a re-audit" | 1,463 |
| `finish` | 415-486 | After the workflow returns: notes and deferrals, out-of-scope items, test findings, the TRD commit, publish, the report record, the records write, the pull request | 4,958 |
| `chained` | 487-511 | `## Caller-only modes` introduction and its RETURN lines | 1,650 |
| `defer-close` | 512-545 | `### `--chained --defer-close`` | 2,481 |
| `close-deferred` | 546-575 | `### `--chained --close-deferred``, its steps 1 to 4 | 2,224 |
| `readout` | 576-649 | `## Readout` (including the "Unsynced boards" check) | 5,264 |

The `## Step files` section sits between old line 89 and old line 90 (after the history removals, the core's head ends at old line 75).

**Execution's order, as the old text has it.** The TRD snapshot comes first on every run that reaches Execution ("Snapshot the TRD first, on every run including `--report-only`", old line 193). On a re-audit the scope choice follows it (`reaudit`, old lines 398-406), then `trdHash` (205-213), the deferred list (220-227) and the `Workflow` call (202), which a scope of `none` never makes ("the workflow is not dispatched", old line 402). So a snapshot on disk shows that Execution began, never that the workflow was dispatched; 3.4 rules accordingly.

**Index rows**, in the core's column order; each File cell is `` `.claude/contracts/audit-build-<name>.md` ``, shown here by its name:

| Sections | File | Read when |
|----------|------|-----------|
| What it checks, How traceability decides, What it may NOT do, But it DOES close the loop, Rejecting a bad finding, Could Not Verify, Execution, Guarding the TRD edit, Writing the audit report | `audit` | when the run starts, after User Input; under `--chained --close-deferred`, only at that mode's step 2, for the argument form of `trd-hash` that Execution gives (`trd-hash '{"trd":"<trd-path>"}'`), which that step names without it |
| After the workflow returns: step 0, step 1, step 2, step 3 | `rounds` | unless `--chained --close-deferred`; when the workflow returns, or when a re-audit's scope is `none` (no workflow runs) |
| After the workflow returns: step 4 | `4-close` | unless `--report-only`: after step 2's `decide`; under `--chained --close-deferred`, at that mode's step 3, which runs step 4's close branch |
| Before a re-audit, choose its scope; On a re-audit | `reaudit` | only on a re-audit (the ledger already has a round), after Execution's snapshot and before its workflow call; never under `--chained --close-deferred` |
| Notes and deferrals, Out-of-scope items, Test findings, Commit the TRD, Publish, record the report, Write the records, Open the pull request | `finish` | always: after step 4 (after step 2 under `--report-only`); under `--chained --close-deferred`, at that mode's step 3, for the pull request |
| Caller-only modes | `chained` | only with `--chained` and one caller mode; read when User Input parses the mode |
| `--chained --defer-close` | `defer-close` | only with `--chained --defer-close`; read when User Input parses the mode |
| `--chained --close-deferred`: its steps 1 to 4 | `close-deferred` | only with `--chained --close-deferred`; read when User Input parses the mode |
| Readout, Unsynced boards | `readout` | when the workflow returns, before the audit report is written, on every path that writes one (`--report-only` and `--chained --defer-close` included): the report holds the readout verbatim and this file sets its wording. Otherwise at the end of a run without `--chained`. Under `--chained --close-deferred`, at that mode's step 3, for the "Unsynced boards" check it cites |

`close-deferred`'s own steps are listed as "its steps 1 to 4", never one by one, so its cell holds no `step <n>` token: only `rounds` lists `step 0` to `step 3` and only `4-close` lists `step 4`. A citation of "audit-build step 4" therefore resolves to `4-close` alone, the file whose name carries that number, and rule 2 sends a session to that one file. Check (8) of 3.7 asserts this uniqueness for audit-build.

### 3.3 The reading rules in each core

Each core states, above its table, the predecessor's four rules (implement-trd.md, `## Step files`), with the command name substituted and rule 2 extended (D6):

1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a time, and only when its step first starts in this run: never ahead of that step or its Read when. Do not act on a step from memory of its file. A file already read is read again only after a compaction (rule 3).
2. **Read when** governs only this command's own run, with its own flags and settings. A session sent to a section of this command, by another command ("`/audit-build` step 4") or by a step of this command ("the fix loop's step 2", "the `--resume` section below"), opens the file of the row that lists it, whatever that row's Read when says.
3. After a compaction, follow **Re-reading after a compaction**, below, before acting.
4. A step file that cannot be read is a STUCK condition naming the file. verify-build: under an honoured `--chained`, `[STATUS: /verify-build] RETURN → STUCK: cannot read <file>` and no banner; otherwise `═══ COMMAND STUCK: /verify-build ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`, then `notify-complete.sh "verify-build" "stuck"`. audit-build: under `--chained`, `[STATUS: /audit-build] RETURN → STUCK: cannot read <file>`; otherwise the same banner, Reason and Next for `/audit-build`. Both RETURN forms already exist (verify-build step 3c's `RETURN → STUCK: <reason>`; audit-build's `RETURN → STUCK: <why>`), so callers need no change.

**Re-reading after a compaction** (each core): before acting, (1) find the current step with the rule of 3.4; (2) re-read every file this run's flags and inputs pulled in (verify-build: `fix-flags` always; `chained`, `criteria` and `fix-loop` when their Read when holds; `3-derive` when the input is a sweep file, for the sweep's dispatch values in Step 4 and its evidence copy after Step 5; audit-build: `chained` and `defer-close`, or `chained` and `close-deferred`, under `--chained`); (3) re-read the current step's files and the files it takes inputs from, per the table below; a file that cannot be read is STUCK (rule 4).

| Command | Current step | Files | Why the others |
|---------|--------------|-------|----------------|
| verify-build | Step 1 | `1-resolve` | |
| verify-build | Step 2 or 3 | `2-preflight-inputs`, and `3-derive` when its Read when holds | |
| verify-build | Step 3b or 3c | `3-checks-lanes`, `2-preflight-inputs` | step 3's input list |
| verify-build | Step 4 | `4-dispatch`, `3-checks-lanes`, `2-preflight-inputs` | the 34 fields come from steps 3 to 3c |
| verify-build | Step 5 | `5-report` | |
| verify-build | the fix loop | `fix-loop`, `2-preflight-inputs`, `3-checks-lanes`, `4-dispatch`, `5-report` | before its step 4 the session redoes steps 3 to 3c's resolution (3.4, line 2); its steps 4 and 6 run Step 4's dispatch and Step 5's report again |
| audit-build | Execution | `audit`, and `reaudit` on a re-audit | |
| audit-build | steps 0 to 3 | `rounds`, `audit`, and `readout` when `audit-build-report.md` is not newer than the snapshot | the chaining rules and the report section; the readout wording the unwritten report must hold |
| audit-build | step 4 | `4-close`, `rounds` | `decide` and the counts |
| audit-build | the finishing steps | `finish`, `4-close` | the close record and the `anchorCommit` rule |
| audit-build | `--chained --close-deferred` | `close-deferred`, `4-close`, `finish`, `readout`, `audit` | the close branch, the pull request, the unsynced-boards check, the `trd-hash` form |

Each command's `readout` is otherwise re-read when its Read when next holds, after the current step.

### 3.4 Finding the current step after a compaction

These apply after a compaction only; a run started with `--resume` begins at Step 1 as today. The first line that matches decides. Neither rule writes anything or repairs state. Both are tied to the current run: a file an earlier run left behind never places the session.

**verify-build.** The run's state file is the `statePath` Step 1 and the mode files set: `.trd-state/<feature>/verification-state.json`; `.trd-state/<slug>-sweep/verification-state.json` for a sweep file; `.trd-state/<feature>/reverify/verification-state.json` under `--criteria` (`reverify/retry/` once its retry was dispatched). "The last entry" is the last `functional_verification.runs` entry in `implement.json` whose `command` is `/verify-build`. Step 4's `verification-runs.js start` writes it, with `started_at` and `outcome: null`, immediately before the first dispatch (old lines 431-436; `start` in verification-runs.js), and `finish` closes it. **The state file is this run's** only when the last entry has `outcome: null` and the file was modified after that entry's `started_at`. Two things make the plain `outcome` unsafe to read: the workflow first writes the file from inside an agent (verify-functional.js:1031, "STEP 4: persist the run's state"), so until then it holds an earlier run's outcome; and a file left with `outcome: null` by a run that stopped is exactly what step 1a.1 continues (old lines 94-98). A run `start` never counts (a sweep file, `--criteria`; old lines 438-439) has no entry of its own, so lines 4 and 5 never match it.

1. This session has a `verify-functional` Workflow call that has not returned: wait for it, and never dispatch it a second time. When it returns, carry on from the step that made it (Step 4's dispatch or the `--criteria` retry, then Step 5; the fix loop's step 4, then its step 5). No file shows a dispatch before the workflow's first write, so only the session can tell.
2. The fix loop runs in this run and `functional_verification.fix.stopped` is `false`: the fix loop, in the round after the last `fix.rounds` entry (round 0 when there is none), at the first of that round's steps whose result is not on disk: its recorded discoveries (step 1 or 2), the chained build (step 3: its promoted tasks not yet `success` or `deferred` in `implement.json`), a state file whose `outcome` is set and that is newer than the build (step 4), the round's `fix.rounds` entry (step 5). Before its step 4 dispatch, redo steps 3 to 3c's resolution in memory with step 0's three additions; step 3a does not derive again, because the definition is on disk.
3. The fix loop runs, `fix.stopped` is `true` and the last entry has `outcome: null`: the fix loop's step 6.
4. The state file is this run's and has an outcome: Step 5 (the workflow returned; `finish` has not run).
5. The last entry has `outcome: null` and the state file is not this run's (absent, or not modified since `started_at`): `start` ran and the call was never made. Step 4, at its `Workflow` call: redo steps 3 to 3c's resolution in memory (step 3a does not derive again; the definition is on disk) and make the call without running `start` again, which would close this run's entry as `abandoned` and count a second run.
6. Otherwise: Step 1. Steps 1 to 3c run again; step 3a does not derive again when the definition is on disk; a state file with `outcome: null` (a dispatch that stopped without an outcome) is continued by step 1a.1 as today, and `start` then continues its entry without counting it again; where this run had already finished, step 1a reads no change since its report and takes scope `none`, so nothing is re-run or counted twice. A run `start` never counts lands here whenever no call is outstanding (TR2).

**audit-build.** The snapshot `.trd-state/<feature>/trd-before-audit.md` is the first thing Execution writes, on every run that reaches it (`audit-rounds.js trd-snapshot`; 3.2, "Execution's order"), so a file newer than it was written in this run. It shows that Execution began, not that the workflow was dispatched.

1. `--chained --close-deferred`: that mode's steps. If the ledger holds the `consume-close` line for `audit.runId` (`closeConsumedAt`): its step 3 after `consume-close` (the unsynced-boards check, the pull request), then its step 4. Else, if `closed.json` is newer than the pending round's `ts`: its step 3 at `consume-close`. Else: its step 1.
2. This session has an `audit-build` Workflow call that has not returned: Execution, waiting for it. Never dispatch it a second time.
3. `audit-build-report.md` is not newer than the snapshot and no ledger round has `ts` at or after it: if this session's `audit-build` Workflow call has returned, "Guarding the TRD edit", then the report; otherwise Execution after the snapshot, which is not taken again: the scope choice on a re-audit, then `trdHash`, the deferred list and the `Workflow` call, which a scope of `none` does not make.
4. `--report-only`: the finishing steps (`finish`'s report record and records write), then the readout.
5. No ledger round has `ts` at or after the snapshot: "After the workflow returns", step 1.
6. A round of this run is recorded, no deferred-close line for its run id exists, and `closed.json` is not newer than the round: run `decide` again (it reads only the ledger, so it returns the same answer). With `chain` true and the chained fix run not yet returned (a task it was given still `pending` or `in_progress` in `implement.json`): step 3, at the wait for its RETURN line. Otherwise: step 4.
7. Otherwise: the finishing steps, then the readout or, under `--chained`, the RETURN line.

### 3.5 History that leaves the commands (O6, D8)

Each passage instructs nothing a step does not already state. The implementer re-reads each before moving it; one found to carry a live rule stays, and the inventory says why.

| Command | Old lines | Passage | To |
|---------|-----------|---------|----|
| verify-build | 38-56 | "The loop is the same loop …" through "… a subtle path to rely on for the ordinary act of 'verify what is already built.'" (why the command exists beside `/implement-trd`; the operative rules are step 1a.1's automatic resume and the Readout's NEXT) | docs/rules-history/verify-build.md |
| verify-build | 336-340 | "**Reported from the field, 2026-08-23.** …" | docs/rules-history/verify-build.md |
| audit-build | 6-12 | the YAML comment "# MODEL-INVOCABLE as of 2026-10-21 …" inside the frontmatter (the frontmatter's keys and values stay byte-identical, O8) | docs/rules-history/audit-build.md |
| audit-build | 48-50 | "The flag was documented at §"`--report-only` suppresses the chain" before any step parsed it, so a user who typed it got a full implementation run anyway." (why the parse step exists; the sentence before it states the rule, and line 48 up to "chain below applies." stays) | docs/rules-history/audit-build.md |
| audit-build | 76-81 | "This command **replaces the per-task acceptance-criteria job** …" | docs/rules-history/audit-build.md |
| audit-build | 82-89 | `## The measured case this exists to catch` (the `sanitize_error_detail()` case) | docs/rules-history/audit-build.md |
| audit-build | 135-139 | "Reporting a gap and leaving the owner to carry it into the TRD by hand was measured costing …" | docs/rules-history/audit-build.md |

Together 1,668 bytes of verify-build and 1,974 of audit-build. No test anchors on any of these passages (grep over packages/ and test/ at 35444848 finds them only in the workflows' own prompt text, and the lines 48-50 sentence nowhere).

**Kept: audit-build lines 168-174**, "**Why this does not violate the command-scope rule.**" It reads as history but carries a live rule: it is the only text that squares the automatic chain to `/implement-trd --reconcile` with `autonomy.md`'s rule that a command's authorization does not reach a successor command. `autonomy.md` is loaded in every session, so a session without this passage may refuse to chain. It moves verbatim into `audit`, and its inventory row says why it stays.

### 3.6 Flag paths (for each inventory's flag-path section)

"Reads" lists the 3.1/3.2 step files a path opens under the Read when rules, by name, in the order they are first read; every other file is not opened on that path. Each inventory turns each row into the sections it carries, so a reader sees that the path reaches every instruction it reached before.

| Command | Path | Reads |
|---------|------|-------|
| verify-build | TRD, no plan in force (incl. `--chained` on a TRD alone, which is ignored; `--publish`, `--cap`) | `fix-flags`, `1-resolve`, `2-preflight-inputs`, (`3-derive`), `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` |
| verify-build | TRD, plan in force, or `--fix <plan>` | `fix-flags`, `1-resolve`, `fix-loop`, `2-preflight-inputs`, (`3-derive`), `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` |
| verify-build | `--no-fix` | `fix-flags`, `1-resolve`, `2-preflight-inputs`, (`3-derive`), `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` |
| verify-build | `--resume`, or step 1a.1's automatic resume | `fix-flags`, `1-resolve`, `2-preflight-inputs`, (`3-derive`), `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` |
| verify-build | `--fix` with `--resume` | `fix-flags` (refused before step 1) |
| verify-build | run limit refused at step 1b | `fix-flags`, `1-resolve` (the Artifact link section is in the core) |
| verify-build | sweep file | `fix-flags`, `1-resolve`, `2-preflight-inputs`, `3-derive`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` |
| verify-build | sweep file `--chained` (`/plan --implement`) | `fix-flags`, `1-resolve`, `chained`, `2-preflight-inputs`, `3-derive`, `3-checks-lanes`, `4-dispatch`, `5-report` |
| verify-build | `--criteria <ids> --no-fix --chained` (`/ship-build`) | `fix-flags`, `1-resolve`, `chained`, `criteria`, `2-preflight-inputs`, (`3-derive`), `3-checks-lanes`, `4-dispatch`, `5-report` |
| verify-build | `--criteria` naming an unknown id | `fix-flags`, `1-resolve`, `chained`, `criteria` (ends `RETURN → not run: unknown criterion <id>`) |
| audit-build | standalone | `audit`, `readout`, `rounds`, `4-close`, `finish` |
| audit-build | standalone re-audit | `audit`, `reaudit`, `readout`, `rounds`, `4-close`, `finish` |
| audit-build | `--report-only` | `audit`, `readout`, `rounds`, `finish` (and `reaudit` on a re-audit) |
| audit-build | `--chained --defer-close` (`/implement-trd` §7.3) | `chained`, `defer-close`, `audit`, (`reaudit`), `readout`, `rounds`, `4-close`, `finish` |
| audit-build | `--chained --close-deferred [--verified]` (`/implement-trd` Step 9, `/verify-build`'s held-back close) | `chained`, `close-deferred`, `audit` (at its step 2, for the `trd-hash` form), `4-close`, `finish`, `readout` |
| audit-build | No TRD exit | core only |

"(`3-derive`)" and "(`reaudit`)" mean "when its Read when holds".

### 3.7 Test changes

**The helper (SVA-B001).** `stepIndex(name, {root, tree})` returns `[]` for a command with no index, else one `{sections, file, readWhen}` per table row, in index order: `file` the basename (as `commandFiles` resolves it), `sections` and `readWhen` the cells' text, trimmed. It uses the table `load` already finds (column lookup by header name `Sections`, `File`, `Read when`); a missing `Sections` or `Read when` column throws, naming the core. `commandText` and `commandFiles` do not change.

**Switching the readers (SVA-B002).** Every test that reads verify-build.md or audit-build.md content reads `commandText(<name>)` (and `{tree: 'claude'}` for the .claude copy); every byte-identity check of either file compares each path of `commandFiles(<name>)` across both trees. The investigation's list (re-grep before editing): packages/core/commands/{audit-first-order, verify-command-surface, verify-build-run-limit-prose, verify-build-criteria, no-prd-objectives-prose, records-ref-readers-prose, records-ref-writers-prose, notes-commit-prose, publish-switch-prose, waived-defects-close-prose, sync-design-prose, owner-rules-wiring, verification-not-run-prose, record-criteria-prose}.test.js, packages/core/contracts/{ship-primitives, rerun-scope}.test.js, packages/core/lib/{functional-verification, owner-rules.wiring}.test.js; also check sync-design-chained.test.js, ship-build.seam.test.js and the hooks tests that name the commands. A test that slices between two headings keeps working because `commandText` returns the old order.

**The split guards (SVA-B005).**
- implement-trd-split.test.js: its four generic checks (D12 b) run for `implement-trd`, `verify-build` and `audit-build`; every existing implement-trd assertion stays as written.
- verify-build-split.test.js and audit-build-split.test.js, each: (1) the core states the 3.3 rules and the 3.4 rule, sentence by sentence, as implement-trd-split.test.js pins its own; (2) each file's Read when matches its 3.1/3.2 opening words, and the rows are exactly the files of 3.1/3.2 in that order; (3) every `##` and `###` heading of a step file (fenced blocks masked) is named in its row's Sections cell, by this rule: split the cell at commas into entries, strip backticks, and split an entry holding `: ` at the first one into two entries ("Steps: Step 1" gives "Steps" and "Step 1"); strip the heading's `#` marker and backticks; the heading is named when some entry is contained in its text, or, for a numbered heading (`### 3a. …`), when some entry is `Step <that number>` (case-insensitive). So "Rejecting a bad finding" names `## Rejecting a bad finding is part of the job`, "Could Not Verify" names the `## Could Not Verify` heading that opens with a quoted `## `, "The fix loop" names `### The fix loop (default when a plan exists; …)`, and "Step 3a" names `### 3a. Absent definition …`; (4) the core, read alone, keeps `## User Input` with `$ARGUMENTS` and its flag parsing, Output discipline with its banners and RETURN rule, Autonomy, and for verify-build the Artifact link section, each shown to fail when moved to a step file (the predecessor's `CORE_KEEPS` pattern); (5) the frontmatter keys and values equal those at 35444848 (audit-build's YAML comment lines excepted); (6) each 3.5 passage is in its rules-history page and not in `commandText(<name>)`; (7) every `<name>-*.md` step file a docs/reference page names exists; (8) citations into the command resolve: every match under packages/core and test/smoke of `<name>(\.md)?`, an optional closing backtick and possessive, then `§`, `Step ` or `step ` and a step id (`3`, `3a`, `1a.1` read as `1a`), resolves when some row's Sections cell lists `Step <id>` or `step <id>` as a whole token (case-insensitive); for audit-build it must also be the only row that does, so a cited step names one file (3.2). verify-build is exempt from that clause: its `fix-loop` row lists the fix loop's own `step 0` to `step 6` beside the rows for Steps 1 to 5, and a bare "verify-build step 6" means the fix loop's (the list below). (9) a step file whose name carries a number (`<name>-<n>-…`) lists `Step <n>` or `step <n>`, or a lettered step under it (`Step 3b`), in its row's Sections cell, so a name's number is always a step number (D2); an unnumbered name is not checked. Each of (1) to (9) is shown to fail on a temporary copy or an in-test fixture, as the predecessor's tests do.
- command-size.test.js: the two names leave CEILINGS (D13).

Today's citations this check must accept, found by grep at 35444848: `verify-build step 2` (implement-trd-3-chained.md, owner-rules-wiring.test.js, verification-artifacts.sh), `verify-build §2` / `§4` / `Step 4` / `§5` / `step 5` / `step 3` / `§3a` (tests, smoke scenarios), `verify-build step 1a.1` (verification-runs.js:173), `verify-build step 6` (functional-verification.js:2307, 2374, 2392, verify-command-surface.test.js:1930: the fix loop's step 6, which `fix-loop`'s Sections cell lists), `audit-build step 4` (implement-trd-9-completion.md:88, verify-build.md:629).

### 3.8 Transcript assertions for the live run (SVA-T001)

Added to implement-one-task.sh's jq block beside the predecessor's 3.8 assertions, over the lead session's tool calls only (subagent records ignored), files matched by basename (`audit-build-<name>.md`, named below by `<name>`). Boundaries: S7 is the first Skill call whose skill matches `(^|:)audit-build$` (the scenario's existing `$s7`); S9 is the second such call; AW is the first Workflow call named `audit-build`. The fixture's success-definition source (D14) is what makes S9 happen: verification ends `satisfied`, so Step 9 makes the held-back close.

1. No `audit-build-*` step file is first read before S7.
2. `chained`, `defer-close`, `audit`, `readout`, `rounds`, `4-close` and `finish` are each the `file_path` of a Read call after S7 (the `--chained --defer-close` path; `finish` is read on every path).
3. The first Read of `audit` comes before AW. The first Read of `readout` comes after AW and before the first tool call after AW whose input names `audit-build-report.md` (the report holds the readout verbatim, so its wording rules come first).
4. S9 exists and its `args` contain `--chained --close-deferred`. `close-deferred` is first read after S9. `reaudit` is never read (the fixture's first audit has an empty ledger).
5. No Bash call's command names `.claude/contracts/audit-build-` or `.claude/contracts/verify-build-` (no shell `cat` of a step file).
6. No `verify-build-*` step file is read (this run never invokes `/verify-build`).

If the audit chains `/implement-trd --reconcile --chained`, that is a run of its own; the predecessor's assertion that implement-trd files 2 and 9 are read only after S7 already allows it. With verification now running in this fixture, the predecessor's 3.8.3 check (`implement-trd-8-verify.md` read before Workflow verify-functional) applies too, where until now the scenario printed a note that it was not exercised.

## 4. Master Task List

### 4.1 Task ID Convention

`SVA-[CATEGORY][SEQ]`: P = infrastructure, B = build (Markdown, test helper, tests), D = documentation, T = live verification.

### 4.2 Phase 1: Groundwork

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SVA-P001 | Append release v4.17.19 to the shipped-hash list: run `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19` and commit packages/core/templates/shipped-hashes.json | D16, O7 | | None | `generate-shipped-hashes.sh --check` passes. `bats packages/core/scripts/rebase-engine.test.sh` under umask 022 has 0 failures on a full clone (it had 3 at 35444848, 2 from the missing tag, 1 from umask 002) |
| SVA-B001 | Add `stepIndex(name, {root, tree})` to test/helpers/command-text.js as specified in 3.7, with unit tests in test/helpers/command-text.test.js | D12, O11 | `jest` | None | Unit tests cover: no index returns `[]`; two rows come back in index order with `sections`, `file` (basename) and `readWhen`; a table missing the `Sections` or `Read when` column throws naming the core; a table quoted in a fenced block is ignored; tree `claude` reads .claude/. Existing command-text tests unchanged and passing. Unit coverage of command-text.js at least 60% (O11). `npx jest test/helpers/command-text.test.js` passes |
| SVA-B002 | Switch every test that reads verify-build.md or audit-build.md content to `commandText`, and every byte-identity check of either file to every path of `commandFiles` in both trees (3.7, "Switching the readers"). One task because every edit is the same mechanical substitution across shared test files | D11, O7 | `jest` | None | No assertion deleted; no expected value or regex loosened; `git diff` on these files shows only how text is read. `npx jest --runInBand` passes with the baseline counts (180 suites, 7,257 passed, 2 skipped at 35444848) plus SVA-B001's added tests if it landed first |

### 4.3 Phase 2: The splits

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SVA-B003 | Split verify-build. (1) Create the 11 step files of 3.1 from the old file's line ranges at 35444848, verbatim, less the 3.5 passages. (2) Rewrite packages/core/commands/verify-build.md as the core of D5: frontmatter unchanged; `## User Input` unchanged but for one D1 `changed` anchor, old line 22's "Pass it on to every `/implement-trd` chain below", whose chains (old lines 852 and 891) now sit in `fix-loop` and which names no section, becoming "every `/implement-trd` chain the fix loop makes"; `## Why this exists separately` less lines 38-56, then `## Step files` with the 3.3 rules, the 3.1 rows, "Re-reading after a compaction" and the verify-build rule of 3.4 with its re-read rows, then old lines 966-1037 unchanged. (3) Write docs/rules-history/verify-build.md (3.5). (4) Run the D10 comparison against implement-trd's step files and record it. (5) Write docs/plans/prompt-size-reduction/verify-build-inventory.md (D9) with its rows, the 3.6 flag-path section, the sharing section and, in its header, the one-time diff with every hunk matched to a row, generated from the diff output. (6) Mirror every file to .claude/ (D15). (7) Before the final commit, apply D17. One task because the core shrinking and the step files appearing must land together for any test to be green | O1, O2, O3, O4, O5, O6, O8, D1, D3, D5, D6, D7, D8, D9, D10, D15, D17, D18 | | SVA-B002 | `wc -c packages/core/commands/verify-build.md` is at most 20,000. All 11 files exist in both trees, byte-identical across them, and no step file contains `$ARGUMENTS`. Frontmatter byte-identical to 35444848's (O8). The core states the 3.3 rules and the 3.4 rule. The inventory's rows cover old lines 1-1037 with no gap or overlap; every `changed` row has a reason; every `added` row names its text; every diff hunk is matched to a `history`, `changed` or `added` row. Every implement-trd citation in the moved text still resolves (implement-trd-split.test.js passes). `npx jest --runInBand`, `pytest packages/router/tests` and `bats test/integration/tests/runtime-integrity.test.sh` pass with no test deleted |
| SVA-B004 | Split audit-build. The same six steps as SVA-B003, for 3.2: 9 step files; the core of D5 (frontmatter keys and values unchanged; the YAML comment and the flag-history sentence of lines 48-50 moved to history; lines 168-174 kept, 3.5); docs/rules-history/audit-build.md; docs/plans/prompt-size-reduction/audit-build-inventory.md with its rows, the 3.6 flag-path section and the one-time diff; mirror; D17. Separate from SVA-B003 for size: merged, the task would move about 127 KB and write two inventories in one pass; the two touch no file in common | O1, O2, O3, O4, O6, O8, D1, D4, D5, D6, D7, D8, D9, D15, D17, D18 | | SVA-B002 | `wc -c packages/core/commands/audit-build.md` is at most 20,000. All 9 files exist in both trees, byte-identical, none with `$ARGUMENTS`. The frontmatter's `name`, `description`, `version` and `argument-hint` lines are byte-identical to 35444848's. Every RETURN line of the old `## Caller-only modes` section appears unchanged in audit-build-chained.md. The inventory covers old lines 1-713 with no gap or overlap, and every diff hunk is matched to a row. The same suites as SVA-B003 pass |

### 4.4 Phase 3: Guards and documentation

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SVA-B005 | Split guards (3.7): parameterize implement-trd-split.test.js's four generic checks over the three commands; write packages/core/commands/verify-build-split.test.js and audit-build-split.test.js; remove `'verify-build.md'` and `'audit-build.md'` from CEILINGS in command-size.test.js. One task because all three files test the same new structure and the size change is one line | D2, D12, D13, O1, O3, O9, O7 | `jest` | SVA-B001, SVA-B003, SVA-B004 | All three tests pass on the split tree, and every implement-trd assertion of implement-trd-split.test.js is still present. Each new check is shown to fail on a temporary copy or fixture: a step file deleted from either tree; a row's Read when changed; a step-file heading missing from its row; a `CORE_KEEPS` item moved to a step file; a step file renamed to carry a number its row's Sections cell does not list (check 9); a fixture citing `verify-build step 9` or `audit-build step 7` (does not resolve), while `verify-build step 6` and `audit-build step 4` resolve; an audit-build index with `step 4` removed from `4-close`'s row, or added to a second row, fails check (8). command-size.test.js passes with both names gone from CEILINGS |
| SVA-D001 | Update docs/reference/verification.md, docs/reference/other-commands.md, docs/reference/README.md and docs/reference/agents.md: where the two commands' step files live, that each core's `## Step files` is the only list of them, the re-read rule, where history went; and repoint any "Source: `verify-build.md` / `audit-build.md` <section>" cell, or agents.md's Step cell (line 171, "`verify-build.md` §3a"), whose section now lives in a step file to that file. In other-commands.md's `/audit-build` section, also correct what contradicts audit-build.md at 35444848: row 6's audited commit is `git rev-parse HEAD`, the full id (old line 272), not `--short`; row 7a and the sequence diagram's "git commit the report" say the report and close record are committed, but only the TRD is, and the records go to the records ref (old line 429, "Commit the TRD only") | O12, O9 | | SVA-B003, SVA-B004 | Each page names `.claude/contracts/verify-build-*.md` or `audit-build-*.md` as relevant, the `## Step files` index and the rules-history page, and claims no change of behaviour. agents.md line 171 names `verify-build-3-derive.md`. other-commands.md's `/audit-build` row 6, row 7a and sequence diagram agree with audit-build's text on the audited commit and on what is committed. Every `verify-build-*` or `audit-build-*` step file a reference page names exists (SVA-B005's split tests check this, whatever order the two tasks land in) |

### 4.5 Phase 4: Live verification

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| SVA-T001 | [LIVE] Extend test/smoke/scenarios/implement-one-task.sh as D14 says: give its fixture a success-definition source (a one-requirement PRD whose requirement id is `AC-1`, the id the fixture task already serves, named by a `**Source PRD**:` line that `smoke_write_trd`'s new optional fourth argument writes; and the fixture's own verification.md whose `local` row runs the working tree's tests), raise its internal timeout to 1500 s and `SCENARIO_TIMEOUT[implement-one-task]` in test/smoke/run-smoke.sh to 1600 s together, and add the assertions of 3.8. Run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/, listed in the live manifest | O10, O3, D14 | | SVA-B003, SVA-B004 | The scenario's existing assertions (the predecessor's 3.8 included, its 3.8.3 verify-functional check now applying) still pass, and the six 3.8 assertions pass, assertion 4 included: verification ended `satisfied` and Step 9 called `/audit-build --chained --close-deferred`. `smoke_write_trd` called with three arguments writes the same bytes as before. The evidence files exist and are listed in .trd-state/split-verify-build-and-audit-build/evidence/live-manifest.jsonl |
| AMEND-001 | [test-gap] No test checks what the reference pages say about the /verify-build and /audit-build split. The untested points are: the index is the only list of step files; the re-read rule; the history link; and the corrections in other-commands.md (row 6's full commit id, and row 7a plus the sequence diagram saying only the TRD is committed). The text itself is correct. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/reference/verification.md:26-33 and docs/reference/other-commands.md:282-288, 319, 337, 339 hold the text. The only docs check is unindexedReferences in packages/core/commands/verify-build-split.test.js:225 and audit-build-split.test.js:214, which checks only that named step files exist. The model to copy is the 'the reference docs describe the step files' block in packages/core/commands/implement-trd-split.test.js) | amendment — no objective recorded |  | None | [test-gap] No test checks what the reference pages say about the /verify-build and /audit-build split. The untested points are: the index is the only list of step files; the re-read rule; the history link; and the corrections in other-commands.md (row 6's full commit id, and row 7a plus the sequence diagram saying only the TRD is committed). The text itself is correct. Each new assertion fails when its phrase, or the step-file section a page cites, is broken; the three split test files pass |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | Groundwork: hash list, helper extension, tests onto the helper | None | 1A, 1B, 1C in parallel |
| 2 | The two splits | SVA-B002 | 2A, 2B in parallel |
| 3 | Guards and reference docs | Phase 2 (and SVA-B001 for 3A) | 3A, 3B in parallel |
| 4 | Live run of /audit-build | Phase 2 (it may run beside Phase 3) | 4A |

### 5.2 Session Details

- **1A**: SVA-P001 (backend-implementer). **1B**: SVA-B001 (backend-implementer). **1C**: SVA-B002 (backend-implementer). No two touch the same file.
- **2A**: SVA-B003. **2B**: SVA-B004. Both backend-implementer, blocked by 1C. They share no file: separate commands, step files, history pages and inventories.
- **3A**: SVA-B005, blocked by 1B, 2A, 2B. **3B**: SVA-D001, blocked by 2A, 2B.
- **4A**: SVA-T001 (verify-app), blocked by 2A and 2B. It reads none of SVA-B005's Jest files or SVA-D001's reference pages: the fixture is refreshed from packages/full and needs only the step files.

### 5.3 Parallelization Map

```mermaid
gantt
    title Execution Plan (No time scale - dependency order only)
    dateFormat X
    axisFormat %s

    section Phase 1
    1A SVA-P001: p1a, 0, 1
    1B SVA-B001: p1b, 0, 1
    1C SVA-B002: p1c, 0, 1

    section Phase 2
    2A SVA-B003: p2a, after p1c, 1
    2B SVA-B004: p2b, after p1c, 1

    section Phase 3
    3A SVA-B005: p3a, after p1b p2a p2b, 1
    3B SVA-D001: p3b, after p2a p2b, 1

    section Phase 4
    4A SVA-T001: p4a, after p2a p2b, 1
```

### 5.4 Critical Path

SVA-B002 → SVA-B003 (the larger split), then SVA-B005, SVA-D001 and SVA-T001 in parallel.

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | constitution.md Quality Gates | test/helpers/command-text.js after SVA-B001 (the only new JavaScript that is not itself a test) |
| Integration Tests | none applies | constitution.md Quality Gates ("when applicable") | No integration seam is added; the assembled change is exercised end to end by SVA-T001's live run, which has no coverage figure |

Plus O7's gate: the baseline commands at 35444848 (`npx jest --runInBand`: 180 suites, 7,257 passed, 2 skipped; `pytest packages/router/tests`: 175 passed; `SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh`: 688 passed, 3 failed) pass with 0 failures after the change, BATS under umask 022, no test deleted and no assertion weakened. The roadmap's check commands (`npx jest packages/core/commands packages/core/contracts packages/core/workflows`, `bats test/integration/tests/runtime-integrity.test.sh`, `wc -c` on both files) are subsets of these.

### 6.2 Code Quality Standards

None beyond the constitution's.

### 6.3 Security Requirements

None: the change moves prompt text and edits tests; it handles no credential, personal data or external input.

## 7. Risk Assessment

### 7.1 Risks Imported from PRD

The investigation names none.

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | A session reaches an instruction in a file whose Read when did not hold, through a cross-reference the index does not list (for example step 2's "as the fix loop's step 2 records one" on a sweep run, where the fix loop file is otherwise not read) | Med | Med | Rule 2 (3.3) opens the cited file whatever its Read when. Each inventory's flag-path section lists the cross-file citations each path makes; SVA-B005's heading check makes every cited section findable in a row |
| TR2 | The verify-build current-step rule (3.4) has no run entry for a run `start` never counts (a sweep file, `--criteria`), so after a compaction late in such a run, with no Workflow call outstanding, it re-enters at Step 1. Separately, a run that follows one which stopped between `start` and its `Workflow` call reads that run's open entry as its own (3.4 line 5) | Low | Low | Step 1a then reads the change since the report; with none it takes scope `none` and runs nothing. Worst case one cap-1 re-proof runs again; it is not counted. Recorded as OQ-4. In the second case the dispatch is made under the open entry, which the next `start` would have closed as `abandoned` and counted anyway, so the run count does not change; only Steps 1 to 2's checks are skipped, and only after a compaction in that sequence |
| TR3 | audit-build's "After the workflow returns" step 1 needs the workflow's returned `handoff`, which lives only in the session's context; a compaction between the workflow's return and step 2's `record` can lose it | Low | Med | This exists today and the split does not change it; the rule (3.4, audit-build lines 3 and 5) sends the session to the step after the return, where a lost readout or handoff is visible. Recorded as OQ-5, not fixed here (O8) |
| TR4 | A moved paragraph's "below"/"above" anchor now points into another file and a session does not find the section | Low | Low | D1: such an anchor names its section, which the index lists; only an anchor naming no section is a `changed` edit. The live run (SVA-T001) shows whether the defer-close path finds its sections |
| TR5 | The fixture's verification does not end `satisfied`, or its audit does not pass, so Step 9 makes no `--close-deferred` call and 3.8 assertion 4 fails | Med | Low | The fixture's one requirement is the trivially checkable `greet()` return value, its verification.md authorizes the working tree, and the PRD's requirement carries the id the TRD's task serves (`AC-1`), so the audit traces it. A failure is read from the kept transcript (`SMOKE_KEEP=1`), and the remedy is the fixture, never a looser assertion |

### 7.3 Contingency Plans

**TR1 Contingency**: if SVA-T001 or a later live run shows a session acting without a file it cites, add that file to the citing row's Read when through /refine-trd; do not copy text between files.

## 8. Non-Goals (Scope Boundaries)

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Any change to what either command does: its steps, flags, gates, banners, RETURN lines or defaults | Investigation Decision 5; roadmap out-of-scope fence |
| NG2 | Rewriting text to be shorter instead of moving it | Investigation, "Rejected": changes behaviour and breaks the inventory |
| NG3 | A second test helper or a per-command size test | Investigation, "Rejected"; D12 extends the existing helper |
| NG4 | Changing the verify-functional arguments (passing contracts and notes by path) | Roadmap item 4, not merged; investigation Decision 6 (D17) |
| NG5 | Repointing citations for the fix-always-loaded-context plan | Not merged; investigation Decision 7 (D17) |
| NG6 | The BATS failure in rebase-engine.test.sh that assumes umask 022 | Investigation Decision 8, "not absorbed": an environment matter; O7 is measured under umask 022 |
| NG7 | Splitting create-trd, create-prd or any other command over budget | Roadmap items 3 onward and its fence; the size test holds the others at their ceilings |
| NG8 | A live run of /verify-build | The roadmap's check names one run of /audit-build only; verify-build's paths are proven by its inventory and tests (OQ-3) |
| NG9 | Measuring bytes loaded per real run | Roadmap item 5 |
| NG10 | Changes to constitution.md, stack.md, verification.md, ship.md or design.md | Roadmap fence; owner-governed files |

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram and renders no data; it moves command prose between files.

## Verification Environment

**Environment**: local (SVA-T001 alone runs in fixtures)
**Refresh**: none declared for local; fixtures: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: whether a session follows the reading rules on any path other than the implement-one-task fixture's (the standalone /audit-build path and every /verify-build path are proven by tests and inventories, not live); failures that occur only on the GitHub Actions runner (verification.md §5)

## 9. Task Grounding

### SVA-P001
- **Touches:** `packages/core/templates/shipped-hashes.json` only. `packages/full/templates` is a symlink to `../core/templates` [ran], and grep found no `.claude/` copy of the list [ran].
- **Reuse:** `generate-shipped-hashes.sh --append v4.17.19` (`do_append`) [read]; do not hand-edit the JSON.
- **Careful:**
  - Today `--check` exits 1 with "newest v* tag merged into HEAD is v4.17.19, but the list's newest is v4.17.18" [ran].
  - A trial `--append v4.17.19 --list <scratch copy>` added 5 file hashes and the one tag entry, nothing else, and `--check --list` on that copy exited 0 [ran].
  - With that list, `rebase-engine.test.sh` under `umask 022` passed 68 of 68, on a scratch clone that also carried a simulated verify-build/audit-build split [ran]. This shell's umask is 002 [ran], so set 022 for the run. The suite runs longer than the 595 s foreground limit [ran]; run it in the background.
  - Needs `python3` and the local `v4.17.19` tag [read].

### SVA-B001
- **Touches:** `test/helpers/command-text.js`, `test/helpers/command-text.test.js`.
- **Reuse:** `load(name, {root, tree})` in `command-text.js` already finds the section (`findIndexSection`), masks fences (`maskFencedLines`) and takes the first table (`findTables`) [read]. Have it return that table (header cells and rows) and build `stepIndex` on it; do not add a second parser. In the test, reuse the `index()`, `put()` and `split()` fixtures [read].
- **Follow:** the existing error form `${corePath}: "## Step files" has no table with a File column` [read].
- **Careful:**
  - Only `stepIndex` may require the `Sections` and `Read when` columns; `commandText`/`commandFiles` must keep working on a table with just `File` [inferred from TRD 3.7 "do not change"].
  - The file's header comment "only its `File` column is parsed; the other columns are prose" becomes false; update it [read].
  - Baseline coverage of the helper is 100% statements, 94.73% branches, 11 tests [ran]: `npx jest test/helpers/command-text.test.js --coverage --collectCoverageFrom=test/helpers/command-text.js`.

### SVA-B002
- **Touches:** these 14 suites failed when I simulated both splits on a scratch clone, so each needs its reads switched [ran]:
  - `packages/core/commands/`: `verify-command-surface`, `no-prd-objectives-prose`, `publish-switch-prose`, `verify-build-criteria`, `verify-build-run-limit-prose`, `sync-design-prose`, `sync-design-chained`, `waived-defects-close-prose`, `record-criteria-prose`, `owner-rules-wiring`, `notes-commit-prose` (all `.test.js`)
  - `packages/core/contracts/`: `ship-primitives`, `rerun-scope`
  - `packages/core/lib/functional-verification.test.js` (the "shape verify-build.md step 5 documents" test)
- **Already on the helper, no edit needed** though TRD 3.7 lists them: `audit-first-order`, `records-ref-readers-prose`, `records-ref-writers-prose`, `verification-not-run-prose`, `packages/core/lib/owner-rules.wiring.test.js` [read; none failed in the simulation]. `ship-build.seam.test.js` and the hooks tests never read either file [ran: read-logging over a full Jest run]. `design-map.test.js`, `agent-mention-prose` and `implement-trd-split` read them raw through a tree walk or `commandFiles` and need no change [read/ran].
- **Reuse:** `commandText`/`commandFiles` from `test/helpers/command-text.js`.
- **Follow:** the per-file mirror comparison `commandFiles(n, {tree:'claude'}).map(read)` against `commandFiles(n).map(read)` in `records-ref-writers-prose.test.js` (`describe('.claude/commands copies'`) [read].
- **Careful:**
  - Some raw reads keep passing after the split while checking only the core: byte-identity checks and `not.toContain`/`not.toMatch` assertions. Switch every read of the two files, not only the ones that would go red. Byte-identity sites seen: `verify-command-surface` ("verify-build.md is byte-identical to its mirror" and the audit-build one near line 975), `sync-design-prose`, `sync-design-chained`, `verify-build-criteria`, `verify-build-run-limit-prose`, `waived-defects-close-prose` (`['audit-build', 'close-feature']`) [read].
  - `verify-command-surface.test.js` reads through constants (`CORE_VERIFY_BUILD`, `CLAUDE_VERIFY_BUILD`), inline `path.join` reads of `audit-build.md`, and a `readText` that special-cases only implement-trd [read].
  - With the split simulated and reads of the two files redirected to `commandText`, all 14 suites passed, so no assertion or expected value needs changing [ran].
  - A clean clone at 35444848 gave 180 suites, 7,257 passed, 2 skipped [ran], matching the acceptance baseline.
  - Do not edit `implement-trd-split.test.js` or `command-size.test.js`; SVA-B005 owns them.

### SVA-B003
- **Touches:** `packages/core/commands/verify-build.md`, `.claude/commands/verify-build.md`, the 11 `verify-build-*.md` files of TRD 3.1 in both `packages/core/contracts/` and `.claude/contracts/`, `docs/rules-history/verify-build.md` (new), `docs/plans/prompt-size-reduction/verify-build-inventory.md` (new).
- **Reuse:** the `## Step files` section of `packages/core/commands/implement-trd.md` (four rules, table, "Re-reading after a compaction") as the wording to adapt; `scaffold-project.sh` `copy_contracts` already delivers new `contracts/*.md`, so no script change [read].
- **Replaces:** old lines 69-965 leave the command file (moved, not deleted); 38-56 and 336-340 go to history. The `'verify-build.md': 77496` ceiling in `command-size.test.js` becomes dead; SVA-B005 removes it, not this task.
- **Follow:** `implement-trd-inventory.md` headings ("The one-time diff" with a hunk table, "Rows", "Flag paths", "Departures from the TRD's text", "Tests re-anchored") and the preamble of `docs/rules-history/implement-trd.md` [read].
- **Careful:**
  - The old file is 1,037 lines [ran: `wc -l`, `awk`]. The core's tail range and the inventory's last row end at 1037, as TRD 1.1.0's ranges do.
  - In the core, the index table must be the first table under `## Step files`: `load()` takes the first one. Putting the re-read table above it throws "has no table with a File column" [ran].
  - Write full file names in the core's File cells (`.claude/contracts/verify-build-<name>.md`), as the predecessor's index does. TRD 1.1.0 names step files by `<name>` (3.1); 1.0.0's row numbers ("file 10" meaning `verify-build-9-fix-flags.md`) are gone, and so are the numbers that did not match a step [read].
  - `commandText` puts the index ahead of all step text, so a phrase quoted in a table cell or rule becomes its first match. Do not quote `record-ref.js write` (`records-ref-writers-prose` pins 2 in verify-build) or a full heading line such as "## `--chained`" (tests slice on those) [read].
  - Anchors needing a look under D1: "NEXT follows O4, above" (old lines 792 and 949) points at a decision id defined in the Readout (line 581), which no index row lists; "the no-plan branch under the section above" (old line 855) moves to a different file from its target [read].
  - D10 comparison: the longest identical block is 8 lines, not 5: old lines 536-543 (the `record-nonblocking` payload paragraph and command) match `implement-trd-8-verify.md` 603-610. The red-proof passage starts at line 425 and at 477 there [ran]. Record both with the differing conditions.
  - TRD 1.0.0's verify-build rules 3-5 did not hold before the workflow's first state write. TRD 1.1.0's 3.4 settles it: the state file counts only when modified after the last `/verify-build` entry's `started_at` (`start` writes it, `verification-runs.js`), and a Workflow call still outstanding is checked first, because verify-functional writes the state file from inside an agent (verify-functional.js:1031) [read].
  - Depends on SVA-B002 for real: without it the split fails 14 suites (180 tests) [ran].
  - Simulated split with an approximate index [ran]: core 14,452 bytes; step files 2,737 to 12,284 bytes; no step file holds `$ARGUMENTS`; `runtime-integrity.test.sh` had no failure; the one-time diff was three hunks (the two history removals and the added index).
  - `origin/main` had no commit beyond this branch's HEAD at grounding time [ran], so D17 had nothing to carry yet.
  - No file shared with SVA-B004.

### SVA-B004
- **Touches:** `packages/core/commands/audit-build.md` (becomes the core) and `.claude/commands/audit-build.md`; new `packages/core/contracts/audit-build-{audit,rounds,4-close,reaudit,finish,chained,defer-close,close-deferred,readout}.md` with byte-identical copies in `.claude/contracts/`; new `docs/rules-history/audit-build.md` and `docs/plans/prompt-size-reduction/audit-build-inventory.md`. `packages/full` needs no edit: `packages/full/contracts` and `packages/full/commands/core` are symlinks into `packages/core` [ran: ls -la]. No contract file with an `audit-build-` prefix exists today [ran].
- **Reuse:** the index section of `packages/core/commands/implement-trd.md`: `## Step files` (line 94), the four numbered rules, the table, `### Re-reading after a compaction`, `### Finding the current step after a compaction` [read]. The header form of `docs/rules-history/implement-trd.md` and the "## The one-time diff" plus hunk table form of `docs/plans/prompt-size-reduction/implement-trd-inventory.md` [read]. `load()` in `test/helpers/command-text.js` already reads this layout; write no new reader [read].
- **Replaces:** in both `commands/audit-build.md` copies, delete old lines 90-649 (they move to the step files), the YAML comment at lines 6-12, the flag-history sentence from line 48's "The flag was documented" to line 50's end (line 48's first part stays) and lines 76-89 (to history). Delete lines 135-139 from the moved `audit` text (to history); lines 168-174 stay in it (TRD 3.5). The `'audit-build.md': 49160` ceiling goes in SVA-B005, not here.
- **Follow:** verbatim line ranges, one file per row of TRD 3.2. All nine ranges as cut today pass `node packages/core/scripts/lint-command-structure.js`, which CI runs over `packages/core/contracts/*.md` (`.github/workflows/ci.yml`) [ran on temporary copies]. The core without the new index is 7,103 bytes [ran], 6,947 once TRD 1.1.0 also moves the lines 48-50 sentence, so the 20,000 budget has wide headroom.
- **Careful:**
  - `load()` ends the index section at the next `##` heading and takes the FIRST table in it [read]. Use only `###` sub-headings inside `## Step files`, keep the index above the re-read table, and give it header cells exactly `Sections`, `File`, `Read when` (TRD 3.2's index table shows the File cells by name only). File cells are `\`.claude/contracts/<file>.md\``.
  - `commandText` joins files with an empty string [read]: end every step file with its newline and keep the old blank lines, or the one-time diff shows extra hunks.
  - Anchors that cross a file boundary and name no section (D1 makes these `changed` rows): line 48 "chain below applies" (core to `audit`), line 223 "every `audit-rounds.js` call below", line 388 "`previous` and `trdHash`, below" (`4-close` to `reaudit`). Check line 366 "open the PR as below" and line 570 "as above" too [read].
  - `--chained --close-deferred`'s step 2 says only "Run `audit-rounds.js trd-hash`"; the full argument form (`trd-hash '{"trd":"<trd-path>"}'`) is in `audit`'s "Execution" section alone [read]. TRD 1.1.0 extends `audit`'s Read when to open it at that step.
  - The 3.4 rule's two unverified premises hold: `fs.copyFileSync` gives the TRD snapshot a fresh mtime [ran on macOS], and `consumeClose` in `packages/core/lib/audit-rounds.js` records `closeConsumedAt` [read, line 205].
  - Several tests still read `commands/audit-build.md` raw (`records-ref-readers-prose`, `sync-design-prose`, `sync-design-chained`, `waived-defects-close-prose`, `audit-first-order`, `publish-switch-prose`, `verify-command-surface`) [ran: grep]. They fail unless SVA-B002 switched every one of them, `sync-design-chained.test.js` included.

### SVA-B005
- **Touches:** `packages/core/commands/implement-trd-split.test.js`; new `packages/core/commands/verify-build-split.test.js` and `audit-build-split.test.js`; `packages/core/commands/command-size.test.js`. None is mirrored: `runtime-integrity.test.sh` skips `.test.js` [read].
- **Reuse:** from `implement-trd-split.test.js`: `mirrorProblems(root)`, `copyOfSplitCommand()`/`scratch()`, `stepText`, `markdownAndJs`, `citations`, `CORE_KEEPS` with `sectionRange`/`coreProblems` [read]; `maskFencedLines` from `../lib/trd-parser`; `commandText`, `commandFiles` and SVA-B001's `stepIndex` from `test/helpers/command-text.js`.
- **Replaces:** the single-command binding (`const COMMAND = 'implement-trd'`) inside the four generic checks: "implement-trd step files are in both trees", "has a row for every step file", "no step file in %s/contracts is left out of it", "no step file relies on $ARGUMENTS" [read]. In `CEILINGS`, delete the `'verify-build.md': 77496` and `'audit-build.md': 49160` entries [read].
- **Follow:** `implement-trd-split.test.js`: each check takes a root and is shown to fail on a temporary copy; core sentences are matched after `.replace(/\s+/g, ' ')` [read].
- **Careful:**
  - The new files sit under `packages/core`, so both the implement-trd citation scan and their own scan read them. Build bad-citation fixtures by concatenation, as the existing "Built by concatenation" comment does [read].
  - Every citation of the two commands under `packages/core` and `test/smoke` today is one of steps 1a.1, 2, 3, 3a, 4, 5, 6 (verify-build) or step 4 (audit-build) [ran: rg -U]. Some wrap across lines (`verify-build.md:629`, `implement-trd-9-completion.md:88`), so match with `\s+`.
  - Check (8): the audit-build uniqueness clause is what makes dropping `step 4` from row `4-close` fail; `close-deferred`'s cell reads "its steps 1 to 4" (3.2), so it lists no `step <n>` token. The cell as TRD 1.1.0 had it ("its step 1, step 2, step 3, step 4") listed a bare `step 4` [read].
  - Check (3): TRD 3.1/3.2 cells shorten headings ("Rejecting a bad finding" for "## Rejecting a bad finding is part of the job"; `--resume` heading carries "and"). A literal whole-heading comparison fails; use the matching rule check (3) states.
  - `sizeFailure`'s own unit tests use `plan.md`'s ceiling and are unaffected [read].

### SVA-D001
- **Touches:** `docs/reference/verification.md`, `docs/reference/other-commands.md`, `docs/reference/README.md`; and `docs/reference/agents.md` (line 171 cites "`verify-build.md` §3a", which moves to `verify-build-3-derive.md`) [ran: grep].
- **Reuse:** the wording pattern `docs/reference/implement-trd.md` uses for its step files (where they live, "the index is the only list", the re-read rule, the history page), pinned in `implement-trd-split.test.js` "the reference docs describe the step files" [read].
- **Replaces:** section citations that now name a step file [ran: grep]. verification.md: lines 30-31 (Steps 1-5 span `verify-build-1-resolve` through `verify-build-5-report`; `--resume` is `verify-build-fix-flags`; "The fix loop" is `verify-build-fix-loop`), line 32 (Step 1 and 3a: `1-resolve`, `3-derive`), 37 (§4: `4-dispatch`), 102 and 118 (Step 2: `2-preflight-inputs`), 217 (§3c: `3-checks-lanes`), 629 (fix loop step 4: `fix-loop`). other-commands.md `/audit-build` step table: rows 1a, 5a, 6 to `audit-build-audit`; 7 to `audit-build-rounds` and `audit-build-4-close`; 7a, 8, 8a to `audit-build-finish`; 8b to `audit-build-readout`. Rows citing "User Input" (lines 317, 495) stay: it remains in the core. README.md line 61 "`audit-build.md` ... Unsynced boards" to `audit-build-readout.md`. agents.md line 171 "`verify-build.md` §3a" to `verify-build-3-derive.md`.
- **Follow:** `contracts/<file>.md` plus the heading or section, as README.md cites implement-trd's step files [read in the split test].
- **Careful:**
  - other-commands.md is already stale on `/audit-build`: row 6 says `git rev-parse --short HEAD` (the command says full id), and row 7a plus the sequence diagram (line 306) say the report and close record are committed (the command commits the TRD only) [read]. This task corrects them (TRD 1.2.0), so repointed rows do not carry false text.
  - Tests pin text in these pages: `run-limit-reference-docs`, `no-prd-objectives-prose`, `waived-defect-wording`, `core-boards-reference-docs`, and `verify-command-surface` (other-commands `anchorCommit ... nullable`) [read/ran].

### SVA-T001
- **Touches:** `test/smoke/scenarios/implement-one-task.sh` (the fixture PRD and verification.md, the `smoke_write_trd` call's fourth argument, the timeout, the assertions); `test/smoke/lib/project.sh` (`smoke_write_trd` gains an optional fourth argument, the PRD path, written as a `**Source PRD**:` line under the title); `test/smoke/run-smoke.sh` (`SCENARIO_TIMEOUT[implement-one-task]`, 900 to 1600); `test/smoke/README.md` (the `implement-one-task` row, line 33, says what the scenario asserts); evidence under `.trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/`.
- **Reuse:** the existing `STEP_FILE_VERDICTS` jq block: `$uses` (lead calls only), `first_i`, `wf_i`, `$s7`, `verdict`/`before`/`shown`, and the `ok|fail` read loop [read]. `read_i($n)` is bound to implement-trd names through `file($n)`, so add a by-basename variant rather than a second jq program. `node .claude/lib/live-evidence.js record --state-dir D --task T --artifact P --covers ...` for the manifest [read]. For the fixture: `smoke_write_fv_prd` and `smoke_write_fv_trd` in `verify-functional.sh` (a PRD named by a bare-backticked `**Source PRD**:` path, driven through `/implement-trd` Step 3.6) and `smoke_write_regression_verification_md` in `verify-regression-pass.sh` (the current template with the `local` row narrowed to the working tree) [read]. Do not copy this repository's verification.md into the fixture.
- **Replaces:** nothing; the predecessor's assertions stay. `smoke_write_trd` called with three arguments must write the same bytes as today: `debug-path.sh` calls it that way [ran: grep].
- **Follow:** the `3.8.n` verdict-line form; give the new ones a distinct label so they are not confused with the existing `3.8.x` lines [read].
- **Careful:**
  - The jq program is inside single quotes: no apostrophes in descriptions [read].
  - `cleanup` deletes the project, `.session.jsonl` included, when all assertions pass: run with `SMOKE_KEEP=1` and copy the transcript out [read].
  - The run was bounded at 840s (runner cap 900s); with the derive pass and Step 8's loop added it gets 1500s and 1600s, verify-functional.sh's `TIMEOUT_ON` for the same work, raised together as the comment above `smoke_claude` requires [read]. Either way it outlasts a 600s foreground Bash call; run it in the background.
  - As written today the fixture has no success-definition source, so verification is `not run` and Step 9 closes nothing [read: `implement-trd-3-derive.md` step 4, `implement-trd-9-completion.md`; the predecessor's TRD records the same live result]. D14 adds the source. The PRD's one requirement must carry the id the fixture task's Serves cell already cites, `AC-1`, with the text of the TRD's §6 line, or the audit finds a requirement no task serves and nothing closes [read: `smoke_write_trd`'s Serves cell; the audit outcome is inferred].
  - SVA-B005's citation check scans `test/smoke`: do not write "audit-build step N" or "verify-build step N" for a step that no index row lists.

### AMEND-001

- **Touches:** `packages/core/commands/verify-build-split.test.js`, `packages/core/commands/audit-build-split.test.js`
- **Reuse:** the "the reference docs describe the step files" block in `packages/core/commands/implement-trd-split.test.js` (around line 509) is the model: copy its shape for each command, using `fs.readFileSync` on `docs/reference/verification.md` and `docs/reference/other-commands.md`, and the helpers already imported in each split test (`stepIndex`, `commandText`) [read]
- **Follow:** the same block's assertions, one `it` per untested point: (1) the reference pages say the index is the only list of step files; (2) they state the re-read rule after a compaction; (3) they link the history page `docs/rules-history/<name>.md`; (4) in `other-commands.md`, the `/audit-build` row 6 uses the full `git rev-parse HEAD`, and row 7a and the sequence diagram say only the TRD is committed and records go to the records ref. Assert on short distinctive phrases the pages hold today, never on whole paragraphs [read]
- **Careful:** TEST-ONLY. The reference pages are correct today (the audit says so): do not edit `docs/reference/*.md`, a command, a contract or the inventories. Each new assertion must be able to FAIL: prove it by temporarily breaking the phrase in a scratch copy or by reading that the phrase is present in exactly the place asserted. Do not delete or weaken any existing assertion. Keep `.claude/` untouched (tests are not mirrored). Run `npx jest packages/core/commands/verify-build-split.test.js packages/core/commands/audit-build-split.test.js packages/core/commands/implement-trd-split.test.js`. NEVER start a live `claude` session. List each instance fixed in your deliverables [inferred]

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | O3 says text only one mode needs is in a file read only in that mode. Does that cover single sentences embedded in a step every path runs (D18's list), or each mode's own sections? | Sections. Embedded sentences stay, listed in the inventory (D18) | Cutting every sentence out reorders text and breaks the verbatim, unbroken-range rule of investigation Decisions 1 and 5 | Each embedded passage becomes a `changed` move into its mode's file, plus a pointer left behind; about 2 KB of edits across both commands |
| OQ-2 | Is either identical run of D10, the eight-line `record-nonblocking` passage or the five-line "A red proof is re-run, never started over" passage, "truly the same instruction" under O5? | No shared file for either: identical words, different conditions around them (D10) | O5 asks for one file where the instruction is truly the same | Extract the passage so answered into a small shared contract, cited from verify-build Step 4 and implement-trd §8.3 (the red-proof passage) or from both commands' `nonBlocking` paragraphs (the `record-nonblocking` passage); a `changed` row in each inventory |
| OQ-3 | The roadmap names one live run of /audit-build. Is the chained run inside implement-one-task.sh that run, or is a standalone /audit-build run wanted too? | The chained run (D14): it exercises both caller modes. The standalone path and the readout file are proven by tests | The standalone path is the one an owner types | Add a standalone scenario (a second fixture and run) |
| OQ-4 | Should verify-build's after-compaction rule distinguish this run's finished state for uncounted runs (sweep, `--criteria`)? | No: no state may be added (O8); the fallback is safe (TR2) | A late compaction could repeat one cap-1 re-proof | Add a per-run marker, which is a behaviour change for a separate TRD |
| OQ-5 | Should audit-build recover the workflow's `handoff` after a compaction before step 2? | Not in scope: pre-existing, unchanged (TR3) | A lost handoff means no round is recorded for that audit | A separate change to persist the handoff |

## Could Not Verify

Updated by the delivered-code audit (/audit-build) of 2026-12-21: five of five verifiers reported, 30 requirements and 8 tasks indexed. There is no PRD for this feature; the requirements were taken from this TRD's Objectives and its source, `docs/plan/split-verify-build-and-audit-build.investigation.md`.

Removed because this audit confirmed them:
- The byte sizes in 1.1, 3.1 and 3.2. `wc -c` on the split tree gives `packages/core/commands/verify-build.md` 16,020 bytes against the estimate of about 16,000, and `audit-build.md` 14,569 bytes against the estimate of about 14,500.
- No test anchors on a 3.5 passage beyond the grep reported there. The full battery passed on the split tree. `.trd-state/split-verify-build-and-audit-build/test-battery.json` records unit and integration `pass` at 067466c0, and phase 3's gate passed at a5e1fe59.
- The fixture's verification ends `satisfied`, its audit passes and Step 9 happens (D14, TR5). In SVA-T001's live run, `evidence/live/SVA-T001/assertions.log` shows "SVA-3.8.4 the second audit-build call is --chained --close-deferred" passing, with 62 passed and 0 failed.

| Claim | How I'd check it | Why this audit did not |
|-------|------------------|------------------------|
| `fs.copyFileSync` also gives the TRD snapshot a fresh modification time on Linux, where a `claude --remote` session runs (the audit-build rule of 3.4 compares against it) | run the same copy-and-stat check on a Linux host | only macOS was available; verification.md §5 lists remote sessions as not reproducible here |
| The fix loop's step 3 leaves its promoted tasks in `implement.json` with a status other than `success` or `deferred` until the chained build returns (3.4 verify-build line 2) | read `packages/core/contracts/verify-build-fix-loop.md` (formerly verify-build.md lines 857-899) and implement-trd's `--reconcile` handling | outside this feature's requirements: the split moved that text verbatim, and no verifier examined the behaviour |
| A session can tell, after a compaction, whether a Workflow call it made has not returned yet (3.4: verify-build line 1, audit-build lines 2 and 3) | a run compacted while its workflow is in flight, read from its transcript | needs a live, compacted session; SVA-T001's transcript has no compaction boundary (0 `compact_boundary` entries) |
