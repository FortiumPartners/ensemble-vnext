# TRD: Split /create-trd and /create-prd into a core and step files

**Version**: 1.2.0
**Status**: Draft
**Created**: 2026-12-21
**Last Updated**: 2026-12-21
**Author**: @technical-architect
**Source PRD**: docs/plan/split-create-trd-and-create-prd.investigation.md (investigation record; its exit test decided no PRD). Parent roadmap: docs/plans/prompt-size-reduction/roadmap.md, item 3 ("### 3. Split create-trd and create-prd")
**Task ID Prefix**: CRSPLIT

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial TRD creation | @technical-architect |
| 1.1.0 | 2026-12-21 | Adversarial review applied. The authoring contracts leave both step indexes, because on both paths the author is a fresh subagent that reads its contract itself, and both contracts stay byte-identical to 35444848; command-only or fuller text stays in the fallback step file as `differs`. The cores keep the which-path sentence, create-trd's design trigger and Plan Mode's first sentence, and create-prd's session-fidelity heading. The split test generalises the predecessor's core-keeps, Read when, frontmatter, history and reference-doc checks per command instead of an author-contract check. The size fallback moves rationale paragraphs before Design approval. "Grounding still runs inside create" moves verbatim as `differs` | @technical-architect |
| 1.2.0 | 2026-12-21 | /audit-trd applied. CRSPLIT-T001 counts an audit's "do not proceed" verdict as rejection (O8 says the audits must accept; OQ-2 updated). D8's example of a cited section now names one that moves to a step file; "Grounding report" stays in the core. CRSPLIT-B001 quotes the design row's Read when cell exactly as 3.1 gives it. CRSPLIT-B004 runs `shellcheck -S warning`. The smoke-scenario edge moves from CRSPLIT-I001 to CRSPLIT-T001, and CRSPLIT-T001 no longer waits on CRSPLIT-D001 directly. The "author reads its contract itself" citation points at the workflow mandates. Could Not Verify rewritten | @technical-architect |

## Objectives

O1 to O8 are copied from the investigation's Objectives table with its ids, wording and Must-pass marks. O9 and O10 come from the investigation's "Behaviour Preserved" section, which is not in that table. O11 and O12 come from the constitution.

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | packages/core/commands/create-trd.md and create-prd.md are each 20,000 bytes or less, and both names are removed from CEILINGS in packages/core/commands/command-size.test.js | investigation O1 ("the instruction, 2026-12-21"); roadmap item 3, acceptance 1 | |
| O2 | A written inventory accounts for every instruction in the two old files, naming the contract section for each one kept there | investigation O2; roadmap item 3, acceptance 2 | |
| O3 | The author agents still receive every rule they receive today | investigation O3; roadmap item 3, acceptance 3 | yes |
| O4 | A rule stated in both a command and its contract is kept once, in the contract; where the two differ, both meanings are kept and the difference is recorded | investigation O4; roadmap item 3 brief | |
| O5 | What the main session needs only on one path (design input, plan mode, the fallback path when the workflow is unavailable, the session fidelity check) is in a step file read on that path; every flag and path still works | investigation O5; roadmap item 3 brief | yes |
| O6 | History is moved to docs/rules-history/ | investigation O6; roadmap item 3 brief | |
| O7 | No existing test is deleted or weakened; all suites pass; .claude/ matches packages/ | investigation O7; roadmap item 3, acceptance 4 | |
| O8 | A headless fixture run of each command produces a document that the TRD parser (packages/core/lib/trd-parser.js) and the existing audits accept | investigation O8; roadmap item 3, acceptance 5 | yes |
| O9 | The public surface does not move: the two command names, frontmatter (including disable-model-invocation), argument forms (--publish, --design, --boards), the workflow call arguments, the documents' structure, paths and state updates, the completion banners, and section names other commands cite (for example plan.md:1086 citing create-trd.md's "Grounding report" section) | investigation, "Behaviour Preserved: Public surface that must not move"; roadmap out-of-scope fence, "Any change to what a command does" | |
| O10 | After the change these pass: npx jest --runInBand, python -m pytest packages/router/tests -q, SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh, check-version-sync.sh, lint-command-structure.js over commands, contracts and rules, and generate-hooks-artifacts.sh --check | investigation, "Behaviour Preserved: Tests that pass AFTER this change" | |
| O11 | Any JavaScript this change adds or modifies outside test files has unit tests, with unit coverage at or above 60%. The plan adds none (see 6.1), so this binds only if an implementer finds one is needed | constitution.md Quality Gates (unit >= 60%) | |
| O12 | Documentation that describes the two commands' files is updated for the new layout | constitution.md Quality Gates, "Documentation updated" | |

## 1. Overview

### 1.1 Technical Summary

Two command files are too large to load cheaply and to survive a compaction whole. At 35444848, packages/core/commands/create-trd.md is 61,773 bytes and create-prd.md is 39,052 bytes (wc -c). Both are held at those sizes by the CEILINGS list in command-size.test.js, which the predecessor split added.

Most of each file is the document template and its writing rules. The author agent never reads that copy. Both workflows tell it to read the authoring contract and not the command: packages/core/workflows/create-trd.js lines 123-132 (the `MANDATE` constant) and create-prd.js line 318. Measured section sizes at 35444848:

| File | Text the author already reads in the contract | Text needed only on one path | Text needed every run |
|------|-----------------------------------------------|------------------------------|-----------------------|
| create-trd.md | typing rule (4,067 bytes) and document structure (21,975) | design input (about 3,500), the fallback path (the stage list 3,423, the verifier return contract and reconcile about 3,600, the fallback paragraph about 700), command-only author rules (PRD import 1,420, diagrams 626, validation checklist about 1,000, plan mode 671) | the rest |
| create-prd.md | "What a PRD may contain" (1,309) and document structure (11,759) | the brief from a conversation (about 3,700), session fidelity (3,232), the fallback path (verifier return contract and reconcile, about 3,300), command-only author rules (diagrams 730, validation checklist about 600) | the rest |

This change applies the layout the predecessor shipped (docs/TRD/split-implement-trd-core-and-steps.md). Each command keeps a core in packages/core/commands/. The core holds a "## Step files" table. The table names flat files in packages/core/contracts/, mirrored to .claude/contracts/, and says when each one is read. Text the contract already holds is removed from the command and kept once, in the contract. Text needed only on one path moves verbatim into a step file read on that path. Dated notes and maintainer rationale that carry no run rule move to docs/rules-history/. An inventory per command accounts for every paragraph of the old file.

Nothing the author agents read changes. On both the workflow path and the fallback path the author is a fresh subagent that reads its authoring contract itself, because its prompt says so (workflows/create-trd.js:129-131, workflows/create-prd.js:317-318; on the fallback path the session passes that mandate on). The workflow prompts and both contracts are not edited (D5, D18). So O3 holds by construction, and CRSPLIT-I001 proves it with a diff.

**A gap found while planning, recorded and not fixed here.** Some rules exist only in the commands: the TRD's "copy, not map" acceptance-criteria rule (PRD Import Requirements), the Validation Checklists and the diagram-type lists. The workflow authors are told not to read the commands, so these rules do not reach them today. This plan preserves that behaviour. The rules move to the fallback step file: the main session, which holds them today on every run, still reads them on the path where it runs the stages itself, and no author's input changes. Whether they belong in the contracts is OQ-1.

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | Mechanism | Reuse the predecessor's layout and machinery unchanged: a core with one "## Step files" table (columns Sections, File, Read when), step files flat in packages/core/contracts/ mirrored byte-identical to .claude/contracts/, test/helpers/command-text.js for prose tests, command-size.test.js for the budget, and scaffold-project.sh copy_contracts for delivery on --refresh. None of these is rebuilt | O1, O5, O7 | Investigation Decision ("Use the layout the predecessor shipped ... Not a new mechanism"; "rebuilds: none"). Inherits split-implement-trd D2, D5, D9, D11 and D18. copy_contracts already delivers contracts wherever commands are installed (scaffold-project.sh:350) | A new mechanism, such as a subfolder per command (rejected by the investigation; a file under .claude/commands/ registers as a slash command, per the roadmap). Inlining the path-only text behind "if" prose in the core (cannot reach 20,000 bytes) |
| D2 | Step file names | create-trd-design.md, create-trd-fallback.md; create-prd-brief.md, create-prd-session-fidelity.md, create-prd-fallback.md. Named after the command and the path that reads them, with no step number, because neither command has numbered steps | O5 | Follows split-implement-trd D2 (`<command>-<step>-<name>.md`), without the step number neither command has. The command prefix lets the split test (D12) find a step file that is missing from the index | One file per command holding all path-only text (read on paths that need only part of it). Reusing implement-trd's numbered form with invented numbers (gives the reader numbers that mean nothing) |
| D3 | The authoring contracts are not in the index | Each core's table lists only the command's own step files; neither trd-authoring.md nor prd-authoring.md is a row. The fallback step file carries the instruction to give the author the workflow's own mandate, "Read .claude/contracts/<x>-authoring.md first ... Do NOT read .claude/commands/<x>.md" (create-trd.js:129-131, create-prd.js:317-318). Where the moved "**Fallback.**" paragraph ("the content rules, mandates and readout format are identical either way") does not already say it, that sentence is added and recorded as `changed`. Tests that asserted template text in the command are re-anchored to the contract file (D13) | O3, O4, O5, O7 | On both paths the author is a fresh subagent that reads the contract itself: the stage list's "3. AUTHOR 1 subagent (technical-architect, fresh context)" (create-trd.md:948) and "### 2. Author", "One `product-manager` subagent, fresh context" (create-prd.md:643-647). The main session never needs the template, on the fallback path either. The index keeps the predecessor's shape, which lists only implement-trd-* files | List each contract as a row read on the fallback path (the main session would load 42 KB it never uses, and commandText() would splice the contract in ahead of the core's workflow call). Copy the template into the fallback step file (two copies, the drift O4 removes) |
| D4 | Where each kind of text goes | (a) Text the contract already states: removed from the command and kept once in the contract. Where the wordings differ, D5 applies. (b) Text that is in the command only, or fuller there than in the contract, and is an author rule (PRD Import Requirements, Diagram Requirements, Validation Checklist, Plan Mode's timing-and-install paragraph, create-prd's Appendix C guidance): moved to the command's fallback step file, recorded as `differs` where the contract has its own wording (D5). It does not go into the contract, so the author receives exactly what it receives today. (c) Text needed only on one path: moved to that path's step file (3.2, 3.3). (d) Dated notes and maintainer rationale with no run rule: moved to docs/rules-history/ (D11). (e) Everything else stays in the core. The full mapping is in 3.2 and 3.3 | O3, O4, O5, O6 | (b) keeps O3 exact on both paths: on each, the author is a fresh subagent that reads only the contract (D3). The main session, which holds these rules today on every run, reads them on the fallback path from the step file. Adding them to the contract would change what the author receives, which the roadmap's fence forbids ("Any change to what a command does") | Put command-only author rules in the contract (changes author input; it is OQ-1, not decided here). Keep them in the core (about 3,700 bytes over budget on create-trd) |
| D5 | Differences between a command and its contract | Each difference becomes a `differs` row in the inventory, quoting both wordings. Where the contract's wording contains the command's meaning, the command's copy is removed and the row says so. Where the command's wording is fuller, or the text is in the command only, it moves verbatim to the command's fallback step file and the row records the difference. Neither authoring contract gains or loses a line: `git diff 35444848 -- packages/core/contracts/trd-authoring.md packages/core/contracts/prd-authoring.md` is empty. Known cases: the phase table (the command's "Integration" against the contract's "Cross-seam integration + [LIVE]" and "each task ships its own unit tests": the contract is fuller); the command's summary 9a/9b against the contract's full sections (contract fuller); the contract's additions (Locked scope, unit tests are not tasks, Task Estimates, Design as a source, the two required sections: contract only); create-trd's Plan Mode paragraph at lines 84-89 against the contract's §5a and §6 (its sentence "Execution plans contain NO timing estimates or duration predictions, in either mode" is not in the contract, and create-trd-beads-prose.test.js asserts it: fallback file); and create-prd's Appendix C "DECIDE FIRST" guidance and four-column table (command only: fallback file). Nothing is resolved by picking one | O4, O3 | The roadmap's instruction ("keep both meanings and record the difference; do not pick one silently"). Leaving the contracts unedited changes nothing the author receives (D4b, NG2) and keeps O3 a one-line diff. The investigation read the diff only in part, so the inventory task does the full comparison | Put the fuller or command-only text into the contract beside the contract's own (changes what the author receives; that is OQ-1). Pick one wording silently (forbidden by the source). Keep both copies in place (no size gain, and the drift continues) |
| D6 | What each core keeps | Frontmatter and intro unchanged (O9). User Input with `$ARGUMENTS`; in create-trd it also keeps the paragraph at lines 27-29, which names the design's two triggers ("The design is `--design docs/ui/<slug>`, or a `docs/ui/<slug>` path the PRD names") and the flag-removal rule, with a pointer to the design step file. Agent Delegation. create-trd's "## Plan Mode" heading and its first sentence ("does NOT execute implementation", lines 81-82). The "## Step files" section, placed directly after User Input. Output Management (file location and state update). Where each "**Fallback.**" paragraph stood, a one-line pointer to the fallback step file followed by that paragraph's last sentence, "Say which path you took in the COMMAND COMPLETE summary, so a surprising result can be attributed." The workflow call and everything run after it on every run: for create-trd, assemble, wave profile, design approval (D7), grounding report and readout; for create-prd, source resolution and source package (§0, §1), then, between the workflow call and "## Readout", the heading "## Final step: session fidelity — did the PRD keep what you told it?" with its when-to-run paragraph (lines 736-739) and a line naming the session-fidelity step file, then the readout. Usage, Handoff, Output discipline and Autonomous-execution discipline unchanged. Every heading another file cites by name stays a heading in the core or in an indexed file | O1, O5, O9 | commandText() splices step files in right after "## Step files". Placing that section before the workflow call keeps the existing ordering assertions true, for example "design-map.js buildable before Workflow({ name: \"create-trd\"" in create-trd-design-prose.test.js. Source resolution in create-prd runs on every path, so it stays in the core. The which-path sentence feeds the readout on every path. The design trigger and the session-fidelity heading are what tell the session a step file applies, so they cannot sit inside the file they trigger; docs/reference/agents.md:57 cites "Final step: session fidelity" by name | Place the index at the end of the core (every step-file string would land after the workflow call and break order assertions). Move create-prd's §0 and §1 to a step file (they run every time, so they would be read every time). Move each trigger with its section (the session would have to open a file to learn whether to open it) |
| D7 | create-trd's Design approval section | Stays in the core. If, after every other planned move, the core is still over 20,000 bytes, the moves in 3.2 step (z) apply in their stated order: every remaining rationale paragraph leaves the core first, and the design approval move is last | O1, O9, O7 | create-trd-design-prose.test.js pins the order held < source commit < workflow call < approve < building. Approval runs after the workflow, so in the core it stays after the call with no test change. A design step file is spliced before the call | Move approval into create-trd-design.md and re-anchor the order test inside that file (keeps 1,244 bytes out of the core, but the test no longer sees approval after the core's workflow call; revisit only if the core does not fit) |
| D8 | Reading rules in each core | Adapted from implement-trd's "## Step files" rules, without its numbered-step parts. (1) Open a step file only with the Read tool, one at a time, and only when its path is taken in this run. (2) **Read when** governs only this command's own run, with its own flags; a session sent here by another command for a named section reads it in the core when the core still holds it (plan.md:1086 cites create-trd.md's "Grounding report", which stays in the core, D6 and 3.2); when the section has moved, as create-trd.md's "Design input" moves to create-trd-design.md, the session opens the file of the row whose Sections cell lists it, whatever that row's Read when says. (3) Do not act on a file's rules from memory. (4) After a compaction, re-read every step file this run's flags and path pulled in before acting. (5) A step file that cannot be read is STUCK: `═══ COMMAND STUCK: /<command> ═══` with a `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project` | O5 | The live runs of the predecessor (its changelog 1.3.0 and 1.4.0) found sessions using shell `cat` and reading ahead. The wording that fixed that is reused. Rule 2 is the predecessor's rule 2 (implement-trd.md "## Step files"); plan.md:1086 already sends a session to create-trd.md's "Grounding report", which the core keeps, and a later citation of a moved section must still resolve. Neither command has --chained, resume or numbered steps, so implement-trd's current-step rule does not apply | Copy implement-trd's rules whole (refers to steps and --chained modes these commands lack). No rules (the predecessor's runs show the session then loads every file at once) |
| D9 | How text moves | Verbatim, by paragraph. A path-only paragraph sits between every-run paragraphs (for example the "**Fallback.**" paragraph inside create-trd's Execution section), so a move unit is a paragraph, not a contiguous line range. The only edits allowed are the ones the inventory records as `changed` with a reason: an anchor such as "below" or "above" that now points into another file, a one-line pointer left where a moved block stood, a sentence kept in the core out of a moved paragraph (the which-path sentence, D6), fence lines around a block moved out of a fenced template or stage list, or the author-mandate sentence in a fallback step file (D3) | O2, O9 | Inherits split-implement-trd D1, which uses line ranges. A verbatim move can be checked against 35444848 by one diff, and a rewrite cannot | Line ranges only (would force every-run text into step files, or path-only text into the core). Rewording for brevity (out of the roadmap's fence; revisit as a separate, behaviour-reviewed change) |
| D10 | Inventory | Two documents, docs/plans/prompt-size-reduction/create-trd-inventory.md and create-prd-inventory.md, in the form of implement-trd-inventory.md: the one-time diff of the old file at 35444848 against commandText() of the new one, each hunk matched to a row, and one row per paragraph of the old file giving its destination (core, a step file, a named contract section, or docs/rules-history/<command>.md) and its kind (`kept`, `changed`, `differs`, `history`). The document also lists each test re-anchored under D13, with the old and new anchor. No code checks it | O2, O4, O7 | Same form as the predecessor (its D8), so a reader who knows one reads the other. Two files rather than one let the two split tasks run in parallel without sharing a file | One inventory for both commands (serialises CRSPLIT-B001 and CRSPLIT-B002 on one file). A checker script (the predecessor dropped its own as cost without benefit) |
| D11 | History | docs/rules-history/create-trd.md and docs/rules-history/create-prd.md, in the form of docs/rules-history/implement-trd.md, with text as at 35444848. Passages, each pinned by the split test (D12(h)) by a phrase from its story; the inventory may move more, never fewer: the story behind "Copy, not map" ("this verb was the defect"), while its rule ("The TRD carries its own requirements") stays with the rule in the fallback file; the dated PERSISTENCE note ("PERSISTENCE applies to BOTH paths as of 2026-09-20", create-trd.md:1027-1030), while the return-contract scoping after it stays; create-prd's "Scope note, 2026-09-20" and the P6 history it tells; "Three things the script gives you" and "Read it before changing any stage description" (maintainer rationale, both commands); and "Buildability is the cheapest check" (/audit-trd's rationale). Two passages are NOT history. "Grounding still runs inside create, sequentially and alone" contradicts the fan-out the same file describes and create-trd.js performs (GROUND_MAX_AGENTS = 6, line 527), but it also carries a live rule (side-effect findings are reported, not applied), so it moves verbatim to create-trd-fallback.md beside the stage list, with a `differs` row quoting both. The verifier return contracts stay in the fallback step files: docs/reference/authoring.md:84 names create-prd.md's copy as the one used on the fallback path, and audit-trd.md and audit-prd.md have none of their own; that claim may be stale (Could Not Verify), and retiring the sections is a behaviour change outside this refactor | O6, O2 | Investigation O6 and the roadmap ("Move history to docs/rules-history/"). Inherits split-implement-trd D7. A passage that still carries a live rule keeps that rule and moves only its history | CHANGELOG.md (the roadmap allows it, but the predecessor chose rules-history, and one place per command is easier to find). Deleting the passages (loses the reasoning the roadmap asks to keep) |
| D12 | Split test | Extend packages/core/commands/implement-trd-split.test.js in place; do not copy it. New describe blocks run over every command whose core has a "## Step files" section, found by scanning packages/core/commands/, so a later split is discovered without editing a list. Per command: (a) every indexed file exists in both trees and is byte-identical; (b) every `<command>-*.md` in packages/core/contracts/ and .claude/contracts/ is indexed; (c) no indexed step file contains `$ARGUMENTS`; (d) a citation of the form `<command>.md`'s "<Name>" section anywhere under packages/core resolves to a heading in one of commandFiles(<command>); (e) the core, read alone, holds its CORE_KEEPS texts: today's CORE_KEEPS and coreProblems() become keyed by command, implement-trd's entries unchanged, with the create-trd and create-prd entries 3.4 lists; (f) each step file's Read when matches its expected value, as READ_WHEN does for implement-trd; (g) the frontmatter equals the command's at 35444848; (h) each D11 passage is absent from commandText(<command>) and present in docs/rules-history/<command>.md; (i) every `<command>-*.md` a docs/reference page names is indexed, and the page names the rules-history file, added by CRSPLIT-D001 as the predecessor's SPLIT-D001 added implement-trd's. A discovered command with no entry for (e) to (h) fails, naming the missing entry. Each check is shown failing on a temporary copy, as the existing ones are. The implement-trd-only checks (section numbers, reading-rule wording) are unchanged | O5, O6, O7, O9, O12 | The investigation says to extend implement-trd-split.test.js, not copy it. Discovery means the two split tasks never edit this file, so they run in parallel with it. (e) to (i) are the predecessor's own checks generalised: a test that reads commandText() still passes when an every-run rule slides into a step file, and only a core-only check notices | A copy per command (forbidden by the investigation). A fixed command list (every future split edits the test). A check that the index names the authoring contract the workflow mandates (dropped: the contracts are not in the index, D3, and CRSPLIT-I001's diff proves O3). Keeping the file name: a rename to command-split.test.js was considered, and rejected because a renamed file reads as a deleted test in an audit of O7; revisit if a later split finds the name misleading |
| D13 | Existing prose tests | Tests that read create-trd.md or create-prd.md text directly switch to commandText(name) or commandText(name, { tree: 'claude' }), as the predecessor's did. Assertions of template text the command carried until now are re-anchored to trd-authoring.md, which holds the only copy (D3): verify-command-surface.test.js lines 1025-1032 (`live-manifest.jsonl`), 1118-1136 (the must-pass test), 1152-1154 (the four-column Objectives header) and 1169-1184 (Verification Environment), and waived-defect-wording.test.js's create-trd.md entry (`defect issue`). Each negative assertion in them (stale wording must not return) keeps running over commandText('create-trd'). An assertion whose anchors now sit in two different files is re-anchored inside one file, never relaxed, and listed in the inventory (D10). Known readers: create-trd-grounding-prose, create-trd-design-prose, create-trd-beads-prose, waived-defect-wording, verify-command-surface (lines 997-1210), and any create-prd equivalent the implementer finds | O7 | The investigation names these tests and the order hazard ("Re-anchor, never weaken"). Mirror assertions that compare .claude/commands/create-trd.md with packages/core keep comparing the core files, and D12(a) covers the step files | Leave the tests reading the core only (they would fail, or pass only because a string was left behind in the core). Drop the create-trd entries whose text moved to the contract (weakens them) |
| D14 | Removing the two CEILINGS entries | Done once in CRSPLIT-I001, after both splits, rather than inside each split task. Each split task proves its own size with wc -c | O1 | command-size.test.js is the one file both split tasks would otherwise share. Shared, it serialises them, and each split is too large to merge with the other | Each split task removes its own entry (serialises the two largest tasks on one line of one file) |
| D15 | The parallel fix-always-loaded-context plan | Keep today's citations. Before CRSPLIT-I001's final commit, check whether docs/plans/fix-always-loaded-context/ has merged to origin/main (origin/main was 35444848 on 2026-12-21). If it has, carry its citation changes into the new cores and step files | O9 | Investigation hazard. docs/plans/fix-always-loaded-context/brief.md:46 says it edits only citations in these commands and that whichever plan merges second repoints them. Inherits split-implement-trd D17 | Ignore it (its citations would be lost in moved text). Wait for it (blocks on an unrelated plan) |
| D16 | Mirroring | Every packages/core change is copied byte-identical to .claude/ in the same task | O7 | Inherited (implement-trd-rework, split-implement-trd D16). runtime-integrity.test.sh compares the trees | A mirror sweep at the end (leaves tasks red in between) |
| D17 | How O8 is proven | Extend the existing smoke scenarios test/smoke/scenarios/trd-run.sh and prd-run.sh. trd-run.sh parses the TRD with packages/core/lib/trd-parser.js and asserts at least one task. Both read the stream-json transcript and assert that the lead read no step file its default path does not need. Both keep the project when SMOKE_KEEP=1, as implement-one-task.sh does. The audits run once, in the [LIVE] task CRSPLIT-T001, on the documents those kept projects produce, rather than being added to the scenarios | O8, O5 | The scenarios already run each command headlessly in a scaffolded project. Extending them reuses that, as split-implement-trd D15 did. Adding an audit run to each scenario would make every future --with-llm smoke run spend two more model sessions | A new scenario per command (duplicates the fixtures and the run cost). Audits inside the scenarios (a permanent cost; revisit if audit acceptance of create output regresses) |
| D18 | What is not edited | The workflow scripts (packages/core/workflows/create-trd.js, create-prd.js), both authoring contracts (byte-identical to 35444848, D5), and every other command | O3, O9 | The author's input is the workflow prompt plus the contract. Leaving both untouched is what makes O3 provable by a diff | Edit the workflow prompts to name the step files (the author does not need them) |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Command, step and history files | Markdown | The prompt text | stack.md: prompts are Markdown |
| Tests | JavaScript (Node 18+), Jest ^29.7.0 | split test, size test, re-anchored prose tests | stack.md |
| Smoke and mirror checks | bash, jq, BATS ^1.9.0 | trd-run.sh, prd-run.sh, runtime-integrity.test.sh | stack.md; jq is optional in stack.md, and the smoke scenarios already need it |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| packages/core/workflows/create-trd.js, create-prd.js | Author and grounding prompts name .claude/contracts/trd-authoring.md / prd-authoring.md | In | Not edited (D18). The grounding prompt cites trd-authoring.md "Section 10: Task Grounding", which keeps that heading |
| packages/core/commands/plan.md:1086 | Prose citation of create-trd.md's "Grounding report" section | In | That section stays in the core under the same heading. D12(d) checks it. plan.md is at its ceiling and is not edited |
| packages/core/commands/plan.md:501 | Names create-prd.md's `disable-model-invocation: true` | In | Frontmatter unchanged (O9) |
| docs/reference/authoring.md | Cites sections of both commands by name | In | Updated by CRSPLIT-D001 |
| scaffold-project.sh copy_contracts | Copies contracts/*.md into projects | Out | Already delivers step files wherever commands are installed (predecessor D18). No change |
| test/integration/tests/runtime-integrity.test.sh | Mirror drift check | Both | Already pairs packages/core/contracts with .claude/contracts. No change |

**Size and scope notes (from /plan):** size: about 30 files (two commands, their new step files, the split test, the size test, prose tests, two smoke scripts, inventories, a rules-history note, reference docs, their .claude/ copies, and the hash list). Absorbed: the shipped-hash list is missing release 4.17.19 [BLOCKS the "all suites pass" requirement] (CRSPLIT-B005). Not absorbed: the umask-dependent rebase-engine assertion; run the suites under `umask 022`.

## 2. System Architecture

### 2.1 Architecture Overview

```mermaid
graph TB
    subgraph "Shipped (packages/core, mirrored to .claude)"
        TC["commands/create-trd.md (core)"]
        PC["commands/create-prd.md (core)"]
        TD["contracts/create-trd-design.md"]
        TF["contracts/create-trd-fallback.md"]
        PB["contracts/create-prd-brief.md"]
        PS["contracts/create-prd-session-fidelity.md"]
        PF["contracts/create-prd-fallback.md"]
        TA["contracts/trd-authoring.md (not edited)"]
        PA["contracts/prd-authoring.md (not edited)"]
        TC -->|"Step files: --design or a PRD-named docs/ui path"| TD
        TC -->|"Step files: workflow unavailable"| TF
        PC -->|"Step files: brief written"| PB
        PC -->|"Step files: no source document"| PS
        PC -->|"Step files: workflow unavailable"| PF
        TF -.->|"author mandate names it"| TA
        PF -.->|"author mandate names it"| PA
    end
    subgraph "Workflows (not edited)"
        WT["workflows/create-trd.js author + grounding"]
        WP["workflows/create-prd.js author"]
    end
    WT --> TA
    WP --> PA
    subgraph "Tests (not shipped)"
        H["test/helpers/command-text.js"]
        S["implement-trd-split.test.js (extended)"]
        Z["command-size.test.js"]
    end
    H --> TC
    H --> PC
    S --> TC
    S --> PC
    Z --> TC
    Z --> PC
```

### 2.2 Component Architecture

#### 2.2.1 The cores
**Responsibility**: Everything the main session does on every run, plus the step index.
**Interfaces**: the slash command's frontmatter and `$ARGUMENTS`; the "## Step files" table.
**Dependencies**: the step files it indexes; .claude/lib helpers it already calls.

#### 2.2.2 The step files
**Responsibility**: Text the main session needs only on one path, moved verbatim.
**Interfaces**: read with the Read tool when its row's Read when is met.
**Dependencies**: none. A step file never carries `$ARGUMENTS`, which Claude Code substitutes only in the command file (split-implement-trd changelog 1.5.0).

## 3. Technical Specifications

### 3.1 The "## Step files" section (both cores)

**Purpose**: The one place that declares a command's step files, their order and when each is read (D1, D8).

**Interface** (create-trd; create-prd has the same shape with its own rows):

| Sections | File | Read when |
|---|---|---|
| Design input (`--design docs/ui/<slug>`) | `.claude/contracts/create-trd-design.md` | with --design, or when the PRD names a docs/ui/<slug> path (--boards is valid only with --design) |
| Fallback: running the stages without the workflow, verifier return contract, reconcile, PRD import, diagrams, validation checklist, Plan Mode's timing-and-install paragraph, "Grounding still runs inside create" | `.claude/contracts/create-trd-fallback.md` | only when the Workflow tool is unavailable |

create-prd rows:

| Sections | File | Read when |
|---|---|---|
| 1a. Writing a brief from a long conversation | `.claude/contracts/create-prd-brief.md` | only when a brief is written: the source includes this session's conversation |
| Final step: session fidelity (the body; the heading and its first paragraph stay in the core) | `.claude/contracts/create-prd-session-fidelity.md` | at the final step, only when the PRD was sourced from this session (no verbatim source document) |
| Fallback: verifier return contract, reconcile, diagrams, validation checklist, Appendix C's "DECIDE FIRST" guidance | `.claude/contracts/create-prd-fallback.md` | only when the Workflow tool is unavailable |

The Sections cell lists the old section names each file now holds, so a citation by name finds its file. Neither authoring contract is a row (D3). The rows above are the planned split. The inventory may move a paragraph to another listed destination when it records why, and the table must then match.

**Behavior**: The rules in D8 sit directly above the table. The section sits directly after "## User Input" (D6).

**Error Handling**:
- An indexed file is missing or unreadable: STUCK with the D8 banner, naming the file. Never carry on from memory.

### 3.2 create-trd.md: where each section goes

Line numbers are packages/core/commands/create-trd.md at 35444848.

| Old lines | Section | Destination | Kind |
|-----------|---------|-------------|------|
| 1-14 | frontmatter, intro | core | kept |
| 15-24 | User Input | core | kept |
| 25-71 | Design input | the paragraph at lines 27-29 (the two triggers and the flag-removal rule): core, under User Input, with a pointer to the design file. The heading and lines 31-71: create-trd-design.md | kept / changed |
| 72-78 | Agent Delegation | core | kept |
| 79-92 | Plan Mode | the heading and lines 81-82 ("does NOT execute implementation"): core. The paragraph at lines 84-89 (no timing estimates "in either mode", the beads task-row exception, the `br` install sentence): create-trd-fallback.md, a `differs` row against the contract's §5a and §6 (D5) | kept / differs |
| 93-118 | PRD Import Requirements | rule: create-trd-fallback.md (D4b); the story of "this verb was the defect": rules-history | kept / history |
| 119-187 | typing rule | trd-authoring.md (the contract adds Locked scope) | kept once in contract / differs |
| 188-792 | TRD Document Structure | trd-authoring.md; every difference is a D5 row | kept once in contract / differs |
| 793-806 | Diagram Requirements | create-trd-fallback.md (the acceptable-types list is in the command only) | kept |
| 807-822 | Output Management: File Location, State Update | core | kept |
| 823-844 | Validation Checklist | create-trd-fallback.md (D4b) | kept |
| 845-929 | Execution: the workflow is the orchestrator | core, except the "**Fallback.**" paragraph (create-trd-fallback.md; its last sentence, "Say which path you took in the COMMAND COMPLETE summary, so a surprising result can be attributed.", stays in the core with the pointer, D6) and the maintainer rationale paragraphs (rules-history, D11) | kept / changed / history |
| 930-992 | Workflow (stage list, grounding fan-out) | stage 0 (source resolution, supersession marker): core. Stages 1-8 and the fan-out paragraphs: create-trd-fallback.md, as the description of "run the stages directly" | kept |
| 993-1024 | Verification is a separate command | the sentence that create does not verify: core. The two-sections table: removed, the contract's "Two sections you MUST emit" holds it. "Grounding still runs inside create" (line 1010): create-trd-fallback.md, verbatim, a `differs` row (D11). Other stale or rationale paragraphs, such as "Buildability is the cheapest check": rules-history (D11) | kept / differs / history |
| 1025-1091 | Verifier return contract, Reconcile | create-trd-fallback.md; dated notes only to rules-history | kept / history |
| 1092-1116 | Wave profile | core | kept |
| 1117-1139 | Design approval | core (D7) | kept |
| 1140-1160 | Grounding report | core (cited by plan.md:1086) | kept |
| 1161-1344 | Readout, Usage, Handoff, Output discipline, Autonomous-execution discipline | core | kept |

**(z) If the core is still over 20,000 bytes**, apply these moves in order until it fits, recording each one: (1) every remaining paragraph in the core, in any section, that gives reasoning, history or a measurement and states no run rule, to rules-history as a `history` row; text the split test pins in the core (3.4) is not a candidate; (2) only then Design approval, to create-trd-design.md, with create-trd-design-prose.test.js re-anchored under D13 and D7's revisit noted in the inventory. If it still does not fit, stop and report: do not cut the Readout, Output discipline or autonomy text.

Estimated core size after the planned moves: about 19,000 to 21,000 bytes (inferred from section sizes, not measured; see Could Not Verify).

### 3.3 create-prd.md: where each section goes

Line numbers are packages/core/commands/create-prd.md at 35444848.

| Old lines | Section | Destination | Kind |
|-----------|---------|-------------|------|
| 1-24 | frontmatter, intro, User Input | core | kept |
| 25-31 | Agent Delegation | core | kept |
| 32-55 | What a PRD may contain | prd-authoring.md "What a PRD may contain" | kept once in contract / differs |
| 56-403 | PRD Document Structure | prd-authoring.md; every difference is a D5 row. Appendix C's "DECIDE FIRST" guidance and its four-column table (lines 367-399, command only): create-prd-fallback.md | kept once in contract / differs |
| 404-423 | Diagram Requirements | create-prd-fallback.md (D4b) | kept |
| 424-443 | Output Management: File Location, naming, State Update | core | kept |
| 444-457 | Validation Checklist | create-prd-fallback.md (D4b) | kept |
| 458-497 | Usage, Handoff | core | kept |
| 498-546 | Execution: the workflow is the orchestrator | core, except the "**Fallback.**" paragraph (create-prd-fallback.md; its last sentence, the which-path sentence, stays in the core with the pointer, D6) and maintainer rationale (rules-history) | kept / changed / history |
| 547-579 | §0 Resolve the source, §1 Build the source package | core (every run) | kept |
| 580-642 | §1a Writing a brief from a long conversation | create-prd-brief.md | kept |
| 643-665 | §2 Author, §3 Verification is a separate command | core (short). The two-sections table: the contract's "Two sections you MUST emit" | kept / differs |
| 666-733 | Verifier return contract, §4 Reconcile | create-prd-fallback.md; the "Scope note, 2026-09-20" and its P6 history to rules-history | kept / history |
| 734-794 | Final step: session fidelity | the heading and its first paragraph (lines 734-739: when to run it, when to skip it): core, between the workflow call and "## Readout", with a line naming the step file. Lines 741-791: create-prd-session-fidelity.md | kept / changed |
| 795-913 | Readout, Output discipline, Autonomous-execution discipline | core | kept |

Estimated core size after the planned moves: about 17,000 bytes (inferred).

### 3.4 Split test additions (implement-trd-split.test.js)

**Purpose**: Catch the failures that reading commandText() cannot: a step file missing from one tree, an unindexed step file, a name citation that no longer lands, an every-run rule that slid out of the core, a changed Read when or frontmatter, and a history passage that came back (D12).

**Interface**:
```typescript
// Discovery: every packages/core/commands/<name>.md whose core has a level-2 "Step files" heading.
splitCommands(root: string): string[]
// For each command, using the existing commandFiles()/commandText() helpers:
mirrorProblems(root, name): string[]          // generalises today's implement-trd check
unindexedStepFiles(root, name): string[]      // <name>-*.md on disk, absent from the index
nameCitationProblems(root): string[]          // `<name>.md`'s "<Heading>" section, under packages/core
coreProblems(root, name): string[]            // generalises today's check over CORE_KEEPS[name]
// Tables keyed by command name: CORE_KEEPS, READ_WHEN, FRONTMATTER, HISTORY
```

**CORE_KEEPS entries for the two commands** (each is [the heading it sits under, texts that must be there], as today; texts are copied from the file at 35444848, except the step-file name the session-fidelity entry adds):

| Command | Entry | Heading | Texts |
|---|---|---|---|
| create-trd | the design trigger | `## User Input` | "The design is `--design docs/ui/<slug>`, or a" |
| create-trd | the workflow call, assemble and the which-path sentence | `## Execution: the workflow is the orchestrator` | `Workflow({ name: "create-trd"`, `trd-grounding.js assemble`, "Say which path you" |
| create-trd | Wave profile | `## Wave profile — run this before the readout` | the heading line |
| create-trd | Grounding report | `## Grounding report — run this just before the readout` | the heading line, `trd-grounding.js report` |
| create-trd | Readout | `## Readout` | the heading line |
| create-prd | the workflow call and the which-path sentence | `## Execution: the workflow is the orchestrator` | `Workflow({ name: "create-prd"`, "Say which path you" |
| create-prd | its first steps | `## Workflow: source, author, verify` | `### 0. Resolve the source`, `### 1. Build the source package` |
| create-prd | session fidelity | `## Final step: session fidelity — did the PRD keep what you told it?` | the heading line, `.claude/contracts/create-prd-session-fidelity.md` |
| create-prd | Readout | `## Readout` | the heading line |
| both | Output discipline | `` ## Output discipline (see `.claude/rules/command-status.md`) `` | the command's `═══ COMMAND COMPLETE: /<command> ═══` and `═══ COMMAND STUCK: /<command> ═══` banners and its `.claude/hooks/notify-complete.sh "<command>" "complete"` call |
| both | Autonomous-execution discipline | `` ## Autonomous-execution discipline (see `.claude/rules/autonomy.md`) `` | the four permitted `AskUserQuestion` cases, as the command words them |

The `### Artifact link` heading is not pinned: the unmerged fix-always-loaded-context branch rewrites it (D15).

**READ_WHEN**: each step file's Read when cell from 3.1, as an anchored pattern, as implement-trd's READ_WHEN is. **FRONTMATTER**: the lines from the first `---` to the second at 35444848, including the two `#` comment lines and `disable-model-invocation: true`. **HISTORY**: the D11 phrases. For create-trd: "this verb was the defect", "PERSISTENCE applies to BOTH paths as of 2026-09-20", "Three things the script gives you", "Read it before changing any stage description", "Buildability is the cheapest check". For create-prd: "Scope note, 2026-09-20", "Three things the script gives you", "Read it before changing any stage description".

**Behavior**:
- implement-trd keeps every existing test case as written; the keyed tables hold its existing entries unchanged.
- The new describe blocks run per discovered command. A discovered command with no CORE_KEEPS, READ_WHEN, FRONTMATTER or HISTORY entry fails, naming the missing table.
- Each new check has a temporary-copy case that shows it failing, as the existing checks do.
- The reference-doc check, D12(i), is added by CRSPLIT-D001 once the reference pages are updated.

**Error Handling**:
- A discovered command whose index has no File column fails with commandFiles()'s existing message.

### 3.5 Smoke assertions (trd-run.sh, prd-run.sh)

**Behavior**:
- trd-run.sh: `node -e` parses the produced TRD with parseTrd() from packages/core/lib/trd-parser.js and asserts `tasks.length >= 1`. It prints `warnings` as information and does not fail on them, because the parser reports warnings, not rejections (OQ-2).
- trd-run.sh: on the default path (no --design, workflow available), the lead's transcript shows no Read of create-trd-design.md, create-trd-fallback.md or trd-authoring.md.
- prd-run.sh: the fixture is a description, so a brief is written and the PRD is sourced from this session. The transcript shows a Read of create-prd-brief.md before the lead's Workflow call named create-prd, and, after that call, a Read of create-prd-session-fidelity.md followed by an Agent dispatch whose `description` is `session fidelity` (the fork). It shows no Read of create-prd-fallback.md or prd-authoring.md by the lead.
- Both: a `cat` of any indexed step file by the lead is a failure (D8 rule 1).
- Both: with SMOKE_KEEP=1, or on any failed assertion, the project folder is kept and its path printed, as implement-one-task.sh does.
- Both still skip, and do not fail, when the claude CLI or jq is missing.

## 4. Master Task List

### 4.1 Task ID Convention

`CRSPLIT-[CATEGORY][SEQ]`: B build, I integration, D documentation, T live verification.

### 4.2 Phase 1: The two splits and their tests

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| CRSPLIT-B001 | Split create-trd.md per 3.1 and 3.2: write the core with its "## Step files" section and the D8 rules; create create-trd-design.md and create-trd-fallback.md by verbatim paragraph moves (D9); compare the command's template and typing rule with trd-authoring.md and handle every difference per D5; write docs/rules-history/create-trd.md (D11) and docs/plans/prompt-size-reduction/create-trd-inventory.md (D10); switch the create-trd prose tests to commandText() and re-anchor per D13; mirror every packages/core file to .claude/ (D16). Kept as one task, though large: the inventory, the moves and the test re-anchoring are checked as one unit, because a test can only be judged re-anchored against the moves it follows | O1, O2, O4, O5, O6, D1-D11, D13 | `jest` | None | `wc -c packages/core/commands/create-trd.md` is 20,000 or less. Every `.claude/contracts/` file the index names exists in both trees, byte-identical, and the index has no trd-authoring.md row (D3). The design row's Read when is exactly the 3.1 cell, "with --design, or when the PRD names a docs/ui/<slug> path (--boards is valid only with --design)", and the core still holds, under "## User Input", "The design is `--design docs/ui/<slug>`, or a `docs/ui/<slug>` path the PRD names". The core also holds "does NOT execute implementation" under "## Plan Mode" and "Say which path you took in the COMMAND COMPLETE summary". create-trd-fallback.md holds the Plan Mode paragraph that begins "**IMPORTANT**: Execution plans contain NO timing estimates" (with its `br` install sentence), "Grounding still runs inside create" verbatim, and the instruction to give the author the workflow's mandate. The inventory's diff of create-trd.md at 35444848 against commandText('create-trd') has every hunk matched to a row, and every paragraph of the old file has a row. `git diff 35444848 -- packages/core/contracts/trd-authoring.md` is empty (D5). The create-trd grounding, design and beads prose tests pass through commandText(). The template-text assertions D13 names (verify-command-surface.test.js lines 1025-1032, 1118-1136, 1152-1154 and 1169-1184; waived-defect-wording.test.js) read trd-authoring.md, and their negative assertions still run over commandText('create-trd'). Each re-anchor is listed with its old and new anchor. "## Grounding report" is still a level-2 heading in the core. No step file contains `$ARGUMENTS`. `node packages/core/scripts/lint-command-structure.js` passes on every new and changed file |
| CRSPLIT-B002 | Split create-prd.md per 3.1 and 3.3: write the core with its "## Step files" section and the D8 rules; create create-prd-brief.md, create-prd-session-fidelity.md and create-prd-fallback.md by verbatim paragraph moves; compare with prd-authoring.md per D5; write docs/rules-history/create-prd.md and docs/plans/prompt-size-reduction/create-prd-inventory.md; switch any test that reads create-prd.md text to commandText() and re-anchor per D13; mirror to .claude/. Not merged with CRSPLIT-B001: each is a full split with its own inventory, and the two share no file (D10, D14), so they run in parallel | O1, O2, O4, O5, O6, D1-D6, D8-D11, D13 | `jest` | None | `wc -c packages/core/commands/create-prd.md` is 20,000 or less. Every indexed file exists in both trees, byte-identical, and the index has no prd-authoring.md row (D3). The core keeps the heading "## Final step: session fidelity — did the PRD keep what you told it?" after its `Workflow({ name: "create-prd"` call and before "## Readout", followed by the when-to-run paragraph and a line naming `.claude/contracts/create-prd-session-fidelity.md`. The core holds "Say which path you took in the COMMAND COMPLETE summary". create-prd-fallback.md holds Appendix C's "DECIDE FIRST" guidance and four-column table, recorded as `differs`, and the instruction to give the author the workflow's mandate. The inventory's diff against commandText('create-prd') has every hunk matched to a row. `git diff 35444848 -- packages/core/contracts/prd-authoring.md` is empty (D5). Frontmatter is byte-identical to 35444848 (`disable-model-invocation: true` included). Every test that read create-prd.md passes through commandText(), with each re-anchor listed. No step file contains `$ARGUMENTS`. lint-command-structure.js passes on every new and changed file |
| CRSPLIT-B003 | Extend packages/core/commands/implement-trd-split.test.js per 3.4 (D12): discover split commands; generalise the mirror check and the predecessor's CORE_KEEPS/coreProblems, Read when, frontmatter and retired-passage checks to run per discovered command, with the create-trd and create-prd entries 3.4 lists; add the unindexed-file, `$ARGUMENTS` and name-citation checks; give each a failing temporary-copy case. Leave every existing implement-trd test case as it is | O5, O6, O7, O9, D12 | `jest` | None | `npx jest packages/core/commands/implement-trd-split.test.js` passes on the tree as it stands when the task runs, split or not. Each new check has a case that fails on a temporary copy (a deleted step file, a differing copy, an unindexed `<name>-*.md`, a name citation to a missing heading, a CORE_KEEPS text moved from the core into a step file, a changed Read when, a changed frontmatter line, a HISTORY phrase put back into a step file, a discovered command with no entries). The CORE_KEEPS, READ_WHEN, FRONTMATTER and HISTORY entries for create-trd and create-prd are the ones 3.4 lists. The count of existing test cases does not fall |
| CRSPLIT-B004 | Extend test/smoke/scenarios/trd-run.sh and prd-run.sh per 3.5 (D17), and update their rows in test/smoke/README.md to say what they now assert | O8, O5, O12, D17 | | None | `bash -n` and `shellcheck -S warning` pass on both scripts (plain `shellcheck` already exits 1 on the unchanged scripts, with SC1091 info notes on the sourced libs). With the claude CLI absent, each scenario ends in a skip, not a failure. The README rows name the parser and transcript assertions and SMOKE_KEEP. The assertions name the step files exactly as D2 does. prd-run.sh asserts that the Read of create-prd-session-fidelity.md and the `session fidelity` Agent dispatch both come after the lead's Workflow call |
| CRSPLIT-B005 | [absorbed blocker] Add release 4.17.19 to the shipped-file hash list: run `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19`. The release on main did not append it, so two rebase-engine tests fail before this feature touches anything | O7 | | None | `packages/core/scripts/generate-shipped-hashes.sh --check` exits 0; `bats packages/core/scripts/rebase-engine.test.sh` passes under `umask 022` (its third failure is a shell umask of 002, not a code defect) |

### 4.3 Phase 2: Close-out

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| CRSPLIT-I001 | Remove 'create-trd.md' and 'create-prd.md' from CEILINGS in packages/core/commands/command-size.test.js (D14). Check whether fix-always-loaded-context has merged to origin/main and, if it has, carry its citation changes into the new cores and step files (D15). Prove O3 by diff and run the battery O10 names | O1, O3, O7, O9, O10, D14, D15 | `jest` | CRSPLIT-B001, CRSPLIT-B002, CRSPLIT-B003, CRSPLIT-D001 | CEILINGS no longer lists either file, and command-size.test.js passes. `git diff 35444848 -- packages/core/workflows/create-trd.js packages/core/workflows/create-prd.js` is empty, and the same diff of both authoring contracts is empty. implement-trd-split.test.js reports create-trd and create-prd among the discovered split commands, and passes. The fix-always-loaded-context check and its result are recorded in both inventories. Every command O10 lists exits 0, including bats test/integration/tests/runtime-integrity.test.sh, and the test counts are recorded beside the investigation's baseline (180 suites, 7,257 passed, 2 skipped; 175 pytest) |
| CRSPLIT-D001 | Update docs/reference/authoring.md for the new layout: its file table (line 79 says the authoring contracts are read by "Nobody at runtime ... instead of the full command file") now also lists the step files and who reads them. Each "Source" column entry that cites a moved section names the step file that holds it. Update docs/reference/README.md line 50 if its cited section moved. Then add the reference-doc check for create-trd and create-prd to packages/core/commands/implement-trd-split.test.js (D12(i)), in the form of the predecessor's "the reference docs describe the step files" block | O12, O7, D12 | `jest` | CRSPLIT-B001, CRSPLIT-B002, CRSPLIT-B003 | Every section docs/reference/authoring.md cites for /create-prd and /create-trd is a heading or bold paragraph in the file it names, checked by grep. The table lists all five new step files with the path that reads each, and the page links docs/rules-history/create-trd.md and create-prd.md. No other doc under docs/reference or docs/guides names a create-trd.md or create-prd.md section that now lives elsewhere (`grep -rn "create-trd.md\|create-prd.md" docs/reference docs/guides`, each hit checked). The new split-test check passes, and a temporary copy whose reference page names a `create-trd-*.md` or `create-prd-*.md` file absent from the index makes it fail |

### 4.4 Phase 3: Live verification

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| CRSPLIT-T001 | [LIVE] Run the trd-run and prd-run smoke scenarios with `--with-llm` and `SMOKE_KEEP=1` (fixtures environment). Then, in each kept project, run `/audit-trd` on the produced TRD and `/audit-prd` on the produced PRD headlessly. Record the transcripts, the parser output, both audit reports and their banners under .trd-state/split-create-trd-and-create-prd/evidence/live/CRSPLIT-T001/, and list them in live-manifest.jsonl | O8, O5 | | CRSPLIT-I001, CRSPLIT-B004 | Both scenarios pass every assertion in 3.5, including the parser asserting at least one task and no unneeded step file read by the lead. /audit-trd and /audit-prd each end with `═══ COMMAND COMPLETE`, write their audit report, and open it with a VERDICT line of "safe to proceed" or "proceed with these caveats". A finding about content does not count as rejection; a "VERDICT: do not proceed until" line, a STUCK banner, a parse failure or a missing report does (OQ-2). The evidence files exist at the recorded paths |

## Deferred by design

| Task ID | Why it cannot run now |
|---------|-----------------------|
| CRSPLIT-T001 | [LIVE]-tagged: needs headless model sessions in the fixtures environment and live /audit-trd and /audit-prd runs; /implement-trd sets [LIVE] tasks aside unless run with --include-deferred |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | The two splits, the split test and the smoke assertions (each task ships its own tests) | None | 1A, 1B, 1C, 1D all in parallel: no two tasks touch the same file (D10, D12, D14) |
| 2 | Close-out and reference docs | Phase 1 complete | 2B, then 2A: CRSPLIT-I001 runs the battery, which includes the reference-doc check CRSPLIT-D001 adds to the split test |
| 3 | [LIVE] end-to-end in the fixtures environment | Phase 2 complete | one session |

### 5.2 Session Details

#### Phase 1

**Session 1A**: CRSPLIT-B001, @backend-implementer
**Session 1B**: CRSPLIT-B002, @backend-implementer
**Session 1C**: CRSPLIT-B003, @backend-implementer
**Session 1D**: CRSPLIT-B004, @backend-implementer

#### Phase 2

**Session 2A**: CRSPLIT-I001, @backend-implementer (blocked by 1A, 1B, 1C and 2B)
**Session 2B**: CRSPLIT-D001, @backend-implementer (blocked by 1A, 1B and 1C)

#### Phase 3

**Session 3A**: CRSPLIT-T001, @verify-app (blocked by 2A and 1D)

### 5.3 Parallelization Map

```mermaid
gantt
    title Execution Plan (No time scale - dependency order only)
    dateFormat X
    axisFormat %s

    section Phase 1
    B001 create-trd split: b1, 0, 1
    B002 create-prd split: b2, 0, 1
    B003 split test: b3, 0, 1
    B004 smoke assertions: b4, 0, 1

    section Phase 2
    D001 reference docs: d1, after b1 b2 b3, 1
    I001 close-out: i1, after b1 b2 b3 d1, 1

    section Phase 3
    T001 live runs and audits: t1, after i1 b4, 1
```

### 5.4 Critical Path

CRSPLIT-B001 -> CRSPLIT-D001 -> CRSPLIT-I001 -> CRSPLIT-T001. CRSPLIT-B001 is the largest task: the longest file, the most prose tests, and the D5 comparison against a 42 KB contract.

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | constitution.md Quality Gates | Any JavaScript added or changed outside test files. None is planned: the split test and the smoke scripts are tests, and test/helpers/command-text.js is reused unchanged (it already resolves an indexed file by basename under contracts/) |
| Integration Tests | 50%, "when applicable" | constitution.md Quality Gates | Not applicable: no integration seam is added. The cross-file checks are CRSPLIT-B003's, and the end-to-end check is CRSPLIT-T001 |

End-to-end coverage is CRSPLIT-T001 ([LIVE], fixtures environment).

### 6.2 Code Quality Standards

lint-command-structure.js passes over commands, contracts and rules (O10, from the investigation).

### 6.3 Security Requirements

None. The change moves Markdown and edits tests. It handles no credential, personal data or external input.

## 7. Risk Assessment

### 7.1 Risks Imported from PRD

No PRD exists. The investigation records these hazards, and each is handled by a decision: ordering assertions in prose tests (D6, D13); plan.md:1086's name citation (D6, D12(d)); the fallback path's author needing the template (D3: it reads the contract itself); the parallel fix-always-loaded-context plan (D15).

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | create-trd's core is still over 20,000 bytes after the planned moves. The estimate is about 19,000 to 21,000 | Med | Med | The ordered moves (z) in 3.2: rationale paragraphs from any core section first, then D7's design approval move, then a stop-and-report instead of cutting run text |
| TR2 | Step files are spliced into commandText('create-trd') ahead of the core's workflow call. A test that takes the first occurrence of a string, such as `text.indexOf('beads.js enabled')` or `text.indexOf('trd-grounding.js assemble')`, could then match inside create-trd-fallback.md, which holds both | Med | Low | D13: re-anchor the search to start at the core's workflow call or a core-only heading, or read the core alone (commandFiles('create-trd')[0]), and record the re-anchor in the inventory. The check stays as strict as before |
| TR3 | Both split tasks turn out to need one shared test file (for example verify-command-surface.test.js, if it reads create-prd template text) | Low | Low | The Touches partition serialises them. The grounding pass names the file in Careful. No merge is needed, because each task is a full split (size) |

### 7.3 Contingency Plans

**TR1 Contingency**: If (z) is exhausted and the core is still over budget, CRSPLIT-B001 stops and reports the measured size and the remaining candidates. It does not cut Readout, Output discipline or autonomy text, and it does not raise the ceiling.

## 8. Non-Goals (Scope Boundaries)

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Any change to what either command does: its steps, flags, gates, banners or defaults | Roadmap out-of-scope fence |
| NG2 | Adding the command-only author rules (PRD import "copy, not map", validation checklists, diagram lists) to the authoring contracts | It would change what the workflow author receives (NG1, D4). Raised as OQ-1 |
| NG3 | Splitting other commands over 20,000 bytes (plan, init-project, rebase-project, refine-verification, refine-design, ship-build) and verify-build/audit-build | Roadmap fence; verify-build and audit-build are roadmap item 2 |
| NG4 | Passing subagent briefs and contracts by path | Roadmap item 4 |
| NG5 | Measuring bytes loaded per feature, start tokens, and behaviour after a compaction | Roadmap item 5 |
| NG6 | The always-loaded rules, CLAUDE.md and the router hint | Roadmap fence; docs/plans/fix-always-loaded-context/ |
| NG7 | Editing the workflow scripts or either authoring contract | D18; roadmap fence |
| NG8 | Changes to constitution.md, stack.md, verification.md, ship.md or design.md | Roadmap fence (owner-governed) |

## Verification Artifacts

None apply: this change has no UI design, no interaction diagram, and renders no data. It moves command prompt text between Markdown files.

## Verification Environment

**Environment**: local for every task except CRSPLIT-T001, which uses fixtures
**Refresh**: local: none declared. fixtures: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: `claude --remote` sessions and failures that occur only on the GitHub Actions runner (verification.md §5); the --design and fallback paths are not run live (no design fixture or unavailable-Workflow fixture exists), so they rest on the inventory and the prose tests

## 9. Task Grounding

### CRSPLIT-B001
- **Touches:** `packages/core/commands/create-trd.md`, `packages/core/contracts/create-trd-design.md` (new), `packages/core/contracts/create-trd-fallback.md` (new), the three `.claude/` mirrors of those, `docs/rules-history/create-trd.md` (new), `docs/plans/prompt-size-reduction/create-trd-inventory.md` (new), and in `packages/core/commands/`: `create-trd-grounding-prose.test.js`, `create-trd-design-prose.test.js`, `create-trd-beads-prose.test.js`, `waived-defect-wording.test.js`, `verify-command-surface.test.js`. [read]
- **Reuse:** `commandText()` / `commandFiles()` in `test/helpers/command-text.js`, unchanged: it splices the indexed files in right after the level-2 `## Step files` section, parses only the column headed `File`, and resolves each cell by basename under `contracts/`. [read] No delivery wiring is needed: `packages/full/contracts` is a directory symlink to `../core/contracts`. [ran]
- **Replaces:** the typing rule and TRD template inside `create-trd.md` (from `## The typing rule`, line 119, to the line before `## Diagram Requirements`, line 793) is deleted, not moved; `trd-authoring.md` holds it, and any wording only the command has goes to `create-trd-fallback.md` as a `differs` row (D5). [read] The direct `read('packages/core/commands/create-trd.md')` calls in the five test files are replaced by `commandText('create-trd')`, except the template-text assertions, which read `packages/core/contracts/trd-authoring.md` (D13). The `.claude` mirror comparisons keep comparing the core files. [read]
- **Follow:** the `## Step files` section of `packages/core/commands/implement-trd.md` (rules, then a `| Sections | File | Read when |` table); `docs/plans/prompt-size-reduction/implement-trd-inventory.md`; `docs/rules-history/implement-trd.md`. [read]
- **Careful:**
  - A simulated split (planned moves, contract spliced in, scratch copy, jest over commands, workflows and contracts) failed one prose assertion besides the expected size checks: `create-trd-beads-prose.test.js` "the two timing lines govern the execution plan" needs `Execution plans contain NO timing estimates or duration predictions, in either mode` (line 84). `trd-authoring.md` does not hold that sentence, so its paragraph (lines 84-89) moves to the fallback file as a `differs` row rather than being deleted. [ran]
  - That simulation spliced `trd-authoring.md` into `commandText()`. With the contract out of the index (D3), the template-text assertions also fail until re-anchored to the contract: `verify-command-surface.test.js` lines 1025-1032 (`live-manifest.jsonl`, create-trd.md line 414), 1118-1136 (the must-pass test, lines 241-244), 1152-1154 (the `Must pass` Objectives header, line 231) and 1169-1184 (`## Verification Environment`, lines 688-695), and `waived-defect-wording.test.js` (`defect issue`, line 244). `trd-authoring.md` holds each string once whitespace is flattened, as the tests flatten it. [read]
  - `**Grounding still runs inside create**, sequentially and alone` (line 1010) is stale, since `workflows/create-trd.js` fans out with `GROUND_MAX_AGENTS = 6` (line 527), but it is not retired: it moves verbatim to `create-trd-fallback.md` beside the stage list, with a `differs` row (D11). [read]
  - Step text is spliced BEFORE the core's `Workflow({ name: "create-trd"` call. `cmd.indexOf('beads.js enabled') < cmd.indexOf(WORKFLOW)` would then be satisfied by the `**Fallback.**` paragraph alone. Re-anchor that assertion on the core's own text (`commandFiles('create-trd')[0]`). [inferred]
  - A design can also come from `a docs/ui/<slug> path the PRD names` (lines 27-28). Lines 27-29 stay in the core (D6) and the design row's Read when names both triggers. [read]
  - The `## Workflow` stage list is ONE fenced block (starts line 932) holding stage 0 (stays in core) and stages 1-8 (move), so splitting it adds fence lines: record a `changed` row. `## Design approval` says "step 1 kept" and "step 3 recorded", which will point into the design file. `**Fallback.**` says "run the stages below": keep it above the stage list in the fallback file. Its last sentence ("Say which path you took ...") stays in the core with the pointer (D6). [read]
  - Size: the planned core segments measure 18,022 bytes before the `## Step files` section and any pointers, so the result lands close to 20,000; expect to need the (z) moves. Text this revision keeps in the core may not be in that figure: the design-trigger paragraph (350 bytes), Plan Mode's heading and first sentence (117), the which-path sentence (98) and D8's rule 2 (about 285); the dropped `trd-authoring.md` row saves about 150. Design approval is about 1,247 bytes. [ran]
  - `trd-authoring.md` is not spliced into `commandText()` (D3), so the inventory diff shows the typing rule and template (lines 119-792) as removed text; match those hunks to `kept once in contract` and `differs` rows. Each step file must end with a newline, because the helper joins with `''`. [read]
  - `verify-command-surface.test.js` also holds `create-prd` record cases (near line 1958); they read the core's Output discipline and need no change. CRSPLIT-B002 should not edit this file. `command-size.test.js` belongs to CRSPLIT-I001. [read]

### CRSPLIT-B002
- **Touches:** `packages/core/commands/create-prd.md`, `packages/core/contracts/create-prd-brief.md`, `create-prd-session-fidelity.md`, `create-prd-fallback.md` (all new), the `.claude/` mirrors of those four, `docs/rules-history/create-prd.md` (new), `docs/plans/prompt-size-reduction/create-prd-inventory.md` (new). [read]
- **Reuse:** `commandText()` in `test/helpers/command-text.js`, unchanged; `packages/full/contracts` already symlinks to core, so no delivery wiring. [ran]
- **Replaces:** the command's copy of `## What a PRD may contain` (lines 32-55) and `## PRD Document Structure` (lines 56-403) is deleted; `prd-authoring.md` holds them, except Appendix C below. [ran]
- **Follow:** the same three artifacts as CRSPLIT-B001: `implement-trd.md` `## Step files`, `implement-trd-inventory.md`, `docs/rules-history/implement-trd.md`. [read]
- **Careful:**
  - A diff of lines 32-403 against the contract shows one command-only block: Appendix C's `**DECIDE FIRST.**` guidance and its four-column table (`What I assumed`, `What breaks if that's wrong`). The contract has only `| Question | Status | Resolution |`. This is the D5 row that matters: the block moves verbatim to `create-prd-fallback.md` and the contract is not edited. It sits inside the template's fence (closed at line 400), so the moved block needs fence lines of its own, a `changed` row. [ran]
  - The heading `## Final step: session fidelity — did the PRD keep what you told it?` (line 734) stays in the core with its first paragraph (lines 736-739); `docs/reference/agents.md:57` and `authoring.md` cite it by name. Only lines 741-791 move. [read]
  - No existing prose test needs re-anchoring: a simulated split passed every commands, workflows and contracts jest test for create-prd apart from the size check. The one reader, `verify-command-surface.test.js` (`create-prd` record case), reads Output discipline, which stays in the core. Do not edit that file: CRSPLIT-B001 does. A grep of `packages/` and `test/` for `create-prd.md` readers finds no assertion of its template text, so leaving `prd-authoring.md` out of the index (D3) re-anchors nothing. [ran]
  - `notify-on-complete.test.sh` lists `create-prd` in `ARTIFACT_CMDS`, so keep the `### Artifact link` section in the core. [read]
  - The session-fidelity text cites `implement-trd-structure.test.sh:914`, a file that does not exist in `test/integration/tests/` or `packages/core/commands/`. It moves verbatim; note it in the inventory. [ran]
  - `docs/reference/authoring.md` cites section names that move (`Verifier return contract — FALLBACK PATH ONLY`, `1a`; `Final step: session fidelity` stays a core heading); CRSPLIT-D001 owns that file. [ran]

### CRSPLIT-B003
- **Touches:** `packages/core/commands/implement-trd-split.test.js` [read]
- **Reuse:** in that file: `mirrorProblems(root)`, `copyOfSplitCommand()`, `scratch()` with its `afterAll` cleanup, `markdownAndJs(dir)`, `indexRows(root)`, `stepText(root, name)`, `CORE_KEEPS`, `sectionRange()`, `coreProblems(root)`, the `READ_WHEN` map, the frontmatter test and the retired-passages test. From `test/helpers/command-text.js`: `commandFiles()`. From `packages/core/lib/trd-parser.js`: `maskFencedLines`, `findSection`. Do not write a second mirror check, index parser or core-keeps check. [read]
- **Replaces:** nothing is deleted. The helpers hard-wired to `const COMMAND = 'implement-trd'`, `coreProblems` among them, gain a name parameter defaulting to it, and `CORE_KEEPS`, `READ_WHEN`, the frontmatter lines and the retired passages become tables keyed by command, so existing cases stay as written. [inferred]
- **Follow:** the existing temporary-copy failing cases (`test.each(['packages/core', '.claude'])('fails when a file is deleted from %s'`), and its concatenated `cite()` fixtures so the real-tree scan does not read the test's own strings. [read]
- **Careful:**
  - `READ_WHEN` is read from index lines by a pattern hard-wired to `implement-trd-`, and the frontmatter test compares 7 hard-coded lines; generalise both by command name. Each command's frontmatter at 35444848 is 9 lines, `---` to `---`, including the two `#` comment lines. [read]
  - The only real citation of the quoted-name form is `packages/core/commands/plan.md:1086` (`create-trd.md`'s "Grounding report" section). `workflows/create-trd.js:706` says "create-trd.md's autonomy" with no quoted name and must not match. [ran]
  - Before CRSPLIT-B001/B002 land, only `implement-trd` is discovered. Jest rejects `test.each` over an empty array, and the failing-copy cases need a synthetic fixture command rather than the real split ones. [inferred]
  - `copyOfSplitCommand()` copies only implement-trd's files, so per-command copies must include the named command in both trees. [read]

### CRSPLIT-B004
- **Touches:** `test/smoke/scenarios/trd-run.sh`, `test/smoke/scenarios/prd-run.sh`, `test/smoke/README.md` (rows `prd-run` and `trd-run`, lines 34-35) [read]
- **Reuse:** the `cleanup()` with `SMOKE_KEEP` / `ASSERT_FAIL_COUNT` in `test/smoke/scenarios/implement-one-task.sh` (lines 48-55); `assert_pass_raw` / `assert_fail_raw` / `smoke_skip` from `lib/assert.sh`; `smoke_claude` from `lib/project.sh`; `parseTrd` exported by `packages/core/lib/trd-parser.js` (reach it through `$REPO_ROOT`). [read]
- **Replaces:** in `trd-run.sh`, the `CHECKBOX_TASKS` / `TABLE_TASKS` grep count and the long comment ending "Item 7 is where this gets resolved ... Tighten this assertion then" are superseded by the parser assertion: delete them. Keep the `Master Task List` section check. The one-line `cleanup() { rm -rf "$PROJECT_DIR"; }` in both scripts is replaced. [read]
- **Follow:** `implement-one-task.sh`'s `STEP_FILE_VERDICTS` block (lines 128-187): `jq -rs` over `grep '^{'`, lead records only (`.parent_tool_use_id == null`), reads matched by basename, an empty verdict list counted as a failure. [read]
- **Careful:**
  - The lead filter is what keeps the author subagent's Read of `trd-authoring.md` / `prd-authoring.md` from failing the assertion. [inferred]
  - `prd-run`'s prompt is a bare description, so the session-fidelity file is also expected to be read, and the fork dispatched, after the Workflow call (3.5); order is each lead record's position in the stream-json file. Only `create-prd-fallback.md` and `prd-authoring.md` are unneeded. [inferred]
  - `shellcheck` on the two unchanged scripts already exits 1 with SC1091 (info) on the sourced libs; `shellcheck -S warning` exits 0. [ran]
  - `run-smoke.sh` caps each scenario at 900s and the internal `smoke_claude` timeout is 840; post-run parsing must stay small. `smoke-registration.test.sh` needs no change: no scenario is added. [read]

### CRSPLIT-B005
- **Touches:** `packages/core/templates/shipped-hashes.json`
- **Reuse:** `packages/core/scripts/generate-shipped-hashes.sh --append` [read]
- **Replaces:** nothing
- **Follow:** the script appends and never removes; do not hand-edit the list
- **Careful:** `--check` fails today naming v4.17.19 as missing [ran]

### CRSPLIT-I001
- **Touches:** `packages/core/commands/command-size.test.js`, `docs/plans/prompt-size-reduction/create-trd-inventory.md`, `docs/plans/prompt-size-reduction/create-prd-inventory.md`
- **Reuse:** [read] `packages/core/scripts/check-test-suites.sh`, `check-version-sync.sh`, `lint-command-structure.js` and `generate-hooks-artifacts.sh --check` are the O10 battery as it exists; write no new runner. [read] `lint-command-structure.js` exits 2 with no file arguments; use the file list in the `Lint command/rule structure` step of `.github/workflows/ci.yml` (`packages/core/commands/*.md`, `packages/core/contracts/*.md`, `.claude/rules/*.md`, `packages/core/templates/claude-directory/rules/*.md`).
- **Replaces:** [read] the two entries `'create-trd.md': 61773,` and `'create-prd.md': 39052,` in `const CEILINGS` of `command-size.test.js`; delete both, after which the 20000-byte `BUDGET` applies. Keep the other entries.
- **Follow:** [read] the header comment of `command-size.test.js`: "A later split removes its own name from CEILINGS".
- **Careful:** [read] the `sizeFailure` unit cases use `plan.md` and `fixture.md`, so removing these two names breaks none of them. [ran] After `git fetch` on 2026-12-21, `origin/main` is 35444848, so fix-always-loaded-context has not merged; check again at task time. [ran] Its unmerged branch `origin/feature/27-fix-always-loaded-context` changes, in both command files, the heading `### Artifact link (see \`.claude/rules/command-status.md\`)` to point at `.claude/contracts/command-completion.md` (a new file there), and edits `verify-command-surface.test.js`, which CRSPLIT-B001 also re-anchors. If it has merged by then, merge `origin/main` first and expect conflicts in both cores, their `.claude/` copies and that test; the carried citation lines belong to the core's Output discipline, so re-run `wc -c` and add the hunks to both inventories. [ran] That branch's changed-file list holds neither authoring contract nor `workflows/create-trd.js` / `create-prd.js`, so the O3 diff against 35444848 still works. Both inventory files are created by CRSPLIT-B001 and CRSPLIT-B002 (declared dependencies). [read] The baseline counts are on lines 28-29 of `docs/plan/split-create-trd-and-create-prd.investigation.md` (`180 suites, 7257 passed, 2 skipped`; `175 passed`).

### CRSPLIT-D001
- **Touches:** `docs/reference/authoring.md`, `docs/reference/agents.md`, `docs/reference/design.md`, `docs/reference/verification.md`, `packages/core/commands/implement-trd-split.test.js`
- **Reuse:** [read] the citation form these pages already use: `file.md` followed by the quoted section name. Change the file name and keep the section name.
- **Replaces:** [read] citations that stop resolving once text moves. In `authoring.md`: `create-prd.md` "Verifier return contract — FALLBACK PATH ONLY" (line 84, to `create-prd-fallback.md`), "1a" (step 2 row, to `create-prd-brief.md`); `create-trd.md` "Design input" (step 1a row, to `create-trd-design.md`); the file-table row `Nobody at runtime (shipped)` (line 79). Outside `authoring.md`, which the task description does not name: `design.md:377` cites `commands/create-trd.md` "Design input"; `verification.md:178` cites `create-trd.md` "Section 9a", whose heading `### Section 9a: Verification Artifacts` is in `trd-authoring.md`. The citations of `create-prd.md` "Final step: session fidelity" (`authoring.md` step 9 row, `agents.md:57`) still resolve, because that heading stays in the core (D6); they need no repointing.
- **Follow:** [read] `authoring.md` "Files these commands read and write" for the new step-file rows. [read] For the split-test check, the predecessor's `describe('the reference docs describe the step files'` block in `implement-trd-split.test.js` (added by its SPLIT-D001), including its "every step file a reference page names exists" case.
- **Careful:** [read] `docs/reference/README.md:50` cites `create-prd.md` "Workflow: source, author, verify"; TRD 3.3 keeps §0 and §1 under that heading in the core, so it should need no edit [inferred]. [read] "Design approval" and "Grounding report" stay in the create-trd core unless CRSPLIT-B001 used move (z)(2), so read its inventory before repointing them. [read] `agents.md:234` cites `create-trd.md` "The workflow does not own every stage", a bold paragraph in the Execution section; check where CRSPLIT-B001 left it, since D11 sends that section's rationale paragraphs to rules-history. [ran] The unmerged fix-always-loaded-context branch also edits `docs/reference/README.md` and `design.md`, on other lines. The `docs/guides` hits for these two names are command names and file links, not section citations [read].

### CRSPLIT-T001
- **Touches:** `.trd-state/split-create-trd-and-create-prd/evidence/live/CRSPLIT-T001/`, `.trd-state/split-create-trd-and-create-prd/evidence/live-manifest.jsonl`
- **Reuse:** [read] `test/smoke/scenarios/trd-run.sh` and `prd-run.sh` (as extended by CRSPLIT-B004); `smoke_claude` and `smoke_final_text` in `test/smoke/lib/project.sh` for the two audit runs (source `lib/assert.sh` first, for `smoke_timeout`, and set `REPO_ROOT`); `node .claude/lib/live-evidence.js record --state-dir .trd-state/split-create-trd-and-create-prd --task CRSPLIT-T001 --artifact <file> --covers <files>` for the manifest.
- **Follow:** [read] `.claude/verification-notes.md`, the `SMOKE_KEEP=1 TMPDIR=<scratch> bash test/smoke/scenarios/implement-one-task.sh < /dev/null` entry: run the scenario script directly, then copy the transcript out of the kept folder.
- **Careful:** [read] Do NOT pass `--with-llm` to `run-smoke.sh` along with the two names: it appends every entry of `LLM_OPT_IN_SCENARIOS` to them, so all other LLM scenarios run and `trd-run` and `prd-run` run twice. Use `./test/smoke/run-smoke.sh trd-run prd-run` or the two scripts. [read] Both scenarios today delete the project on exit; `SMOKE_KEEP` exists only after CRSPLIT-B004. [read] The manifest path is fixed at `<state-dir>/evidence/live-manifest.jsonl`, not inside the task folder, and `--artifact` and every `--covers` entry must be existing files. [read] `.trd-state/**/evidence/` is gitignored. [read] `trd-run`'s source for `/audit-trd --source` is its `docs/PRD/smoke-csv.md`. `prd-run` has no source document, so pass `/audit-prd` the brief (`docs/PRD/<feature>.brief.md`) as `--source`; without one the verdict is capped at caveats, which still ends COMPLETE. [read] The audits write `.trd-state/<feature>/audit-trd-report.md` / `audit-prd-report.md` inside the kept project and edit the document in place, so copy the TRD and PRD before auditing. [inferred] Keep `TMPDIR` outside this checkout, so the headless session does not pick up this repository's `CLAUDE.md`. [read] `packages/full/contracts` is a symlink to `../core/contracts` and `copy_contracts` copies every `*.md`, so the new step files reach the scaffolded project with no delivery change.

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | Should the command-only author rules reach the workflow author? These are create-trd's "copy, not map" acceptance-criteria rule, both Validation Checklists, and the diagram-type lists. The author is told not to read the command, so today it never sees them | No. They move to the fallback step file, and the author's input is unchanged (D4, NG2) | The "copy, not map" rule exists because a TRD carried 41 acceptance criteria only as IDs. The workflow author, which writes almost every TRD, still does not receive it | One later edit adds them to the contracts. That is a behaviour change, to be planned outside this refactor |
| OQ-2 | What does "the existing audits accept" (O8) mean? | /audit-trd and /audit-prd run on the produced document, end with COMMAND COMPLETE and an audit report, and the report's VERDICT line is not "do not proceed until" (audit-trd.md:170-172, audit-prd.md:182-184 give its three forms). Individual content findings do not count as rejection; a "do not proceed" verdict is the audit refusing the document, so it does. The parser accepts a TRD when parseTrd() returns at least one task; its warnings are reported, not failed on | The audits always find something in a model-written document. A stricter reading would make O8 depend on output quality, not on the split | CRSPLIT-T001's acceptance tightens, for example to no finding of a named class |
| OQ-3 | Should a command's "## Step files" table also list the shared authoring contract? | No (D3). On both paths the author is a fresh subagent that reads its contract itself, because its prompt says so (workflows/create-trd.js:129-131, workflows/create-prd.js:317-318: "Read .claude/contracts/<x>-authoring.md first ... Do NOT read .claude/commands/<x>.md"; on the fallback path the session passes that mandate on), so the main session never needs it; the fallback step file tells the session to give the author the workflow's mandate | It is a convention later splits (verify-build, audit-build) will copy | Add the two rows. commandText() would then splice each contract in ahead of the core's workflow call, and the D13 re-anchors could read commandText() again |
| OQ-4 | Is a "## Step files" section in a command with no numbered steps the right shape, or should these smaller commands just say "read X when Y" inline? | The table, for one layout across all split commands (D1) and for discovery by the split test (D12) | Consistency against about 1.5 KB of index text per core | Inline pointers; D12's discovery then needs another anchor |

## Could Not Verify

/audit-trd ran on 2026-12-21 with all 5 verifiers reporting, against docs/plan/split-create-trd-and-create-prd.investigation.md. It checked and resolved the claims behind its seven findings (see Changelog 1.2.0); none of them was a row below. Every row below is still unverified, and the last column says why the audit left it.

| Claim | How I'd check it | Why the audit left it |
|-------|------------------|-----------------------|
| create-trd's core lands at about 19,000 to 21,000 bytes and create-prd's at about 17,000 after the planned moves | Do the moves and run wc -c (CRSPLIT-B001, CRSPLIT-B002) | Only measurable after the split is built; CRSPLIT-B001 and CRSPLIT-B002 prove their own size with wc -c |
| No test outside packages/core/commands reads create-prd.md template text (create-prd.test.js, sweep.test.js and the evals were listed by grep but not read) | Read each file grep lists for "create-prd" | No verifier finding touched it; reading every listed test is CRSPLIT-B002's grounding work |
| No step file holds a string that a first-occurrence search in a create-trd prose test would match ahead of the core (TR2) | Run the re-pointed tests and read any failure | Needs the step files, which do not exist until CRSPLIT-B001 |
| fix-always-loaded-context had not merged when this TRD was written (the local origin/main ref read 35444848, and may be stale) | `git fetch` then `git log origin/main -- docs/plans/fix-always-loaded-context` | Time-dependent: true when written, and CRSPLIT-I001 re-checks it at task time (D15) |
| docs/reference/authoring.md:84 says the per-verifier findings files exist only on the fallback path and cites create-prd.md's "Verifier return contract — FALLBACK PATH ONLY". That claim may be stale: audit-trd.md and audit-prd.md have no return contract of their own, and nothing was traced that still uses these sections. They stay in the fallback step files either way (D11) | Read audit-trd.md, audit-prd.md and their workflows for a fallback verifier contract; if nothing uses the sections, retiring them is a separate change | Out of this refactor's scope (the sections move unchanged); no verifier finding touched it |
| create-trd.md's sentence "Grounding still runs inside create, sequentially and alone" is stale | It contradicts the same file's stage list ("fans out to up to 6 agents") and create-trd.test.js's "create-trd grounding fan-out" suite. Read create-trd.js's grounding stage to confirm | The sentence moves verbatim as `differs` (D9) whatever the answer; no verifier finding touched it |
| A headless prd-run session dispatches the session-fidelity fork after the workflow call (3.5 asserts it; no prd-run transcript was read while planning) | Run prd-run.sh with SMOKE_KEEP=1 against the unsplit command and read the transcript before CRSPLIT-B004 adds the assertion | Needs a live model session (fixtures environment); the audit runs no headless session |
