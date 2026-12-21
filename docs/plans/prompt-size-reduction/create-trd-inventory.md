# Inventory: /create-trd split into a core and step files

TRD: `docs/TRD/split-create-trd-and-create-prd.md` (D10). Old file:
`packages/core/commands/create-trd.md` at 35444848 (1,344 lines, 61,773 bytes). New core: 19,872
bytes; `create-trd-design.md` and `create-trd-fallback.md` under `packages/core/contracts/`,
mirrored to `.claude/contracts/`. `trd-authoring.md` is unchanged and is not a step file. Written by
CRSPLIT-B001; no code checks it.

## The one-time diff

Run from the repository root:

```bash
diff <(git show 35444848:packages/core/commands/create-trd.md) \
     <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('create-trd'))")
```

Every hunk of its output, matched to the rows below (rows are named by their old lines). `diff` pairs
unrelated lines where a block moved far, so one hunk can show the old block leaving and another
arriving.

| Hunk | Row |
|------|-----|
| `25,26d24` | 24-26 |
| `30a29,57` | none (pointer, Step files); 24-26 and 30-59 arriving in the design file |
| `60c87` | 60 |
| `66c93` | 66-68 |
| `68a96,103` | 918-929 (arrival) |
| `70c105` | 918-929 (added mandate lead-in) |
| `72c107,110` | 918-929 (added mandate); 72-78 removed here |
| `74,75c112,115` | 940-976 (arrival) |
| `77c117,119` | 940-976 |
| `79c121,124` | 940-976 |
| `81,82c126,133` | 940-976; 79-83 removed here |
| `84,89c135,136` | 940-976; 84-89 removed here |
| `91c138` | 940-976 |
| `93c140,141` | 940-976; 93-103 removed here |
| `95c143,144` | 940-976 |
| `97,102c146,148` | 940-976 |
| `104,108c150,159` | 977-992 (arrival); 104-113 |
| `110,112c161,162` | 977-992 |
| `114,115c164,168` | 1010-1015; 114-118 removed here |
| `117c170,171` | 1016-1019 |
| `119c173` | 1025-1026 |
| `121c175,178` | 1032-1091 |
| `123d179` | 119-187 |
| `125,129c181` | 1032-1091; 119-187 |
| `131,133c183,185` | 1032-1091; 119-187 |
| `135,136c187` | 1032-1091; 119-187 |
| `138c189,192` | 1032-1091; 119-187 |
| `140,143c194,195` | 1032-1091; 119-187 |
| `145c197` | 1032-1091; 119-187 |
| `147,213c199,206` | 1032-1091; 119-187; 188-215 |
| `216c209` | 1032-1091; 216-225 |
| `218,219c211,214` | 1032-1091; 216-225 |
| `221,224c216,219` | 1032-1091; 216-225 |
| `226c221,227` | 1032-1091; 226-248 |
| `228,229c229,231` | 1032-1091; 226-248 |
| `231,234c233` | 226-248 |
| `236,239c235,240` | 84-89 (arrival); 226-248 |
| `241,245c242` | 93-103 (arrival); 226-248 |
| `247c244` | 93-103; 226-248 |
| `249,499c246,251` | 93-103; 249-501 template rows |
| `501,770c253,254` | 114-118 (arrival); 501-771 template rows |
| `772,792d255` | 772-792 |
| `805,822d267` | 793-806 context; 807-822 moved below |
| `842a288,300` | none (added heading), 226-248 and 419-445 sentences |
| `844a303,327` | 72-83 and 807-822 (arrival in the core after the step files) |
| `851c334` | 851-852 |
| `889,894d371` | 889-894 |
| `904,907c381,382` | 904-917; 918-929 (pointer and which-path sentence) |
| `909,927d383` | 904-917; 918-929 |
| `939,974d394` | 940-976 |
| `977,990d396` | 977-992 |
| `1000,1089d405` | 1000-1091 |
| `1111,1116d426` | 1111-1116 |
| `1119c429` | 1119-1120 |

## Rows

Kinds: `kept` (verbatim), `changed` (edited, with the reason), `differs` (the command and another
text say different things; both are kept), `history` (to `docs/rules-history/create-trd.md`),
`added`.

| Lines | Section | Destination | Kind | Note |
|-------|---------|-------------|------|------|
| 1-23 | Frontmatter, intro, User Input | core | kept |  |
| 24-26 | Design input heading | `create-trd-design.md` (heading) | changed | The heading moved to the design file; lines 27-29 stay under User Input without it |
| 27-29 | Design input: the two triggers and flag removal | core | changed | Verbatim, followed by a new two-line pointer to `create-trd-design.md` |
| 30-59 | Design input: invocation is approval, steps 1-3, `--boards` | `create-trd-design.md` | kept |  |
| 60 | Design input step 4 | `create-trd-design.md` | changed | "below" is now "in create-trd.md" |
| 61-65 | Design input step 4 | `create-trd-design.md` | kept |  |
| 66-68 | Design input step 5 | `create-trd-design.md` | changed | "below" is now "in create-trd.md" |
| 69-71 | separator | core | kept |  |
| 72-78 | Agent Delegation | core | kept |  |
| 79-83 | Plan Mode heading and first sentence | core | kept |  |
| 84-89 | Plan Mode: timing estimates, beads exception, `br` install | `create-trd-fallback.md` | differs | The command says "Execution plans contain NO timing estimates or duration predictions, in either mode" and names the `br` install line. The contract (5a, Section 6) says "The Execution Plan (Section 6) carries no timing estimates or duration predictions in either mode" and has no install line |
| 90-92 | separator | `create-trd-fallback.md` / removed | kept | Separators |
| 93-103 | PRD Import Requirements: heading and table | `create-trd-fallback.md` | kept | Command only (the contract's Section 9 says only "Copy from PRD" for non-goals) |
| 104-113 | PRD Import Requirements: why "Copy", not "map" | `docs/rules-history/create-trd.md` | history |  |
| 114-118 | "The TRD carries its own requirements" | `create-trd-fallback.md` | kept | Command only |
| 119-187 | The typing rule | `trd-authoring.md` "The typing rule" | kept once in contract / differs | Wording identical; the contract adds "Locked scope" |
| 188-199 | TRD Document Structure (introduction) | `trd-authoring.md` "TRD Document Structure" | kept once in contract / differs | Contract adds "**`CLAUDE.md` is not a design record.**" |
| 200-215 | Document Header | `trd-authoring.md` "Document Header" | kept once in contract |  |
| 216-225 | Section 1: Changelog | `trd-authoring.md` "Section 1: Changelog" | kept once in contract |  |
| 226-248 | Section 1a: Objectives | `trd-authoring.md` "Section 1a: Objectives" | kept once in contract / differs | The command says of a TRD with no must-pass mark: "A TRD with none marked is valid, and verification then behaves as it does today." The contract says: "A TRD with none marked is valid; a no-PRD derive still covers every objective, marked or not, with a criterion or an untestable note." The command's sentence moved verbatim to `create-trd-fallback.md` (end of file). The contract also adds the Off-host proof column (contract only) |
| 249-253 | Section 2: Overview | `trd-authoring.md` "Section 2: Overview" | kept once in contract |  |
| 254-256 | 1.1 Technical Summary | `trd-authoring.md` "1.1 Technical Summary" | kept once in contract |  |
| 257-271 | 1.2 Key Technical Decisions | `trd-authoring.md` "1.2 Key Technical Decisions" | kept once in contract |  |
| 272-279 | 1.3 Technology Stack | `trd-authoring.md` "1.3 Technology Stack" | kept once in contract |  |
| 280-286 | 1.4 Integration Points | `trd-authoring.md` "1.4 Integration Points" | kept once in contract |  |
| 287-294 | Section 3: System Architecture | `trd-authoring.md` "Section 3: System Architecture" | kept once in contract |  |
| 295-308 | 2.1 Architecture Overview | `trd-authoring.md` "2.1 Architecture Overview" | kept once in contract |  |
| 309-315 | 2.2 Component Architecture | `trd-authoring.md` "2.2 Component Architecture" | kept once in contract |  |
| 316-334 | 2.3 Data Flow | `trd-authoring.md` "2.3 Data Flow" | kept once in contract |  |
| 335-339 | 2.4 State Management (if applicable) | `trd-authoring.md` "2.4 State Management (if applicable)" | kept once in contract |  |
| 340-346 | Section 4: Technical Specifications | `trd-authoring.md` "Section 4: Technical Specifications" | kept once in contract |  |
| 347-365 | 3.1 [Component/Feature Name] | `trd-authoring.md` "3.1 [Component/Feature Name]" | kept once in contract |  |
| 366-369 | 3.2 [Next Component] | `trd-authoring.md` "3.2 [Next Component]" | kept once in contract |  |
| 370-376 | Section 5: Master Task List | `trd-authoring.md` "Section 5: Master Task List" | kept once in contract |  |
| 377-395 | 4.1 Task ID Convention | `trd-authoring.md` "4.1 Task ID Convention" | kept once in contract |  |
| 396-418 | 4.1.1 Live Verification Marker | `trd-authoring.md` "4.1.1 Live Verification Marker" | kept once in contract / differs | Contract fuller: it adds the rule that a criterion needing a live model-spending run is its own `[LIVE]` task |
| 419-445 | 4.1.2 Skill Hints | `trd-authoring.md` "4.1.2 Skill Hints" | kept once in contract / differs | The command says "**Do NOT read a `skills:` key from the agent frontmatter: no agent has one.** Hardcoded `skills:` preloads were removed from all 13 agents in 4.1.1 (`c4962d0`) in favour of deterministic per-project assignment". The contract says "Source agents ship without a `skills:` key [...] `scaffold-project.sh` writes a deterministic per-project `skills:` list into each vendored agent under `.claude/agents/`. Read that list". The two contradict each other. The command's sentence moved to `create-trd-fallback.md`; the contract is unchanged |
| 446-452 | 4.2 Phase 1: [Phase Name] | `trd-authoring.md` "4.2 Phase 1: [Phase Name]" | kept once in contract |  |
| 453-465 | 4.3 Phase 2: [Phase Name] | `trd-authoring.md` "4.3 Phase 2: [Phase Name]" | kept once in contract / differs | Contract adds "TWO TASKS THAT TOUCH THE SAME FILE WILL SERIALIZE" and "EVERY TASK PRODUCES A DURABLE CHANGE" (contract only) |
| 466-469 | 4.4 Phase 3: [Phase Name] | `trd-authoring.md` "4.4 Phase 3: [Phase Name]" | kept once in contract / differs | Contract adds "Section 5a: Task Estimates (beads mode only)" after the task list (contract only) |
| 470-476 | Section 6: Execution Plan | `trd-authoring.md` "Section 6: Execution Plan" | kept once in contract |  |
| 477-484 | 5.1 Phase Overview | `trd-authoring.md` "5.1 Phase Overview" | kept once in contract / differs | Command's phase rows: "Foundation", "Implementation", "Integration". Contract: the first two add "(each task ships its own unit tests)", the third is "Cross-seam integration + `[LIVE]` end-to-end", and it adds the "UNIT TESTS ARE NOT TASKS" rules. Contract fuller |
| 485-511 | 5.2 Session Details | `trd-authoring.md` "5.2 Session Details" | kept once in contract |  |
| 512-534 | 5.3 Parallelization Map | `trd-authoring.md` "5.3 Parallelization Map" | kept once in contract |  |
| 535-538 | 5.4 Critical Path | `trd-authoring.md` "5.4 Critical Path" | kept once in contract |  |
| 539-547 | 5.5 Offload Recommendations (optional) | `trd-authoring.md` "5.5 Offload Recommendations (optional)" | kept once in contract |  |
| 548-555 | Section 7: Quality Requirements | `trd-authoring.md` "Section 7: Quality Requirements" | kept once in contract |  |
| 556-573 | 6.1 Testing Requirements | `trd-authoring.md` "6.1 Testing Requirements" | kept once in contract |  |
| 574-577 | 6.2 Code Quality Standards (only if the PRD or constitution names any) | `trd-authoring.md` "6.2 Code Quality Standards (only if the PRD or constitution names any)" | kept once in contract |  |
| 578-586 | 6.3 Security Requirements (only if the feature has any) | `trd-authoring.md` "6.3 Security Requirements (only if the feature has any)" | kept once in contract |  |
| 587-605 | 6.4 Performance Requirements (only if someone asked) | `trd-authoring.md` "6.4 Performance Requirements (only if someone asked)" | kept once in contract |  |
| 606-613 | Section 8: Risk Assessment | `trd-authoring.md` "Section 8: Risk Assessment" | kept once in contract |  |
| 614-619 | 7.1 Risks Imported from PRD | `trd-authoring.md` "7.1 Risks Imported from PRD" | kept once in contract |  |
| 620-637 | 7.2 Technical Risks (only real ones) | `trd-authoring.md` "7.2 Technical Risks (only real ones)" | kept once in contract |  |
| 638-644 | 7.3 Contingency Plans | `trd-authoring.md` "7.3 Contingency Plans" | kept once in contract |  |
| 645-660 | Section 9: Non-Goals (Imported from PRD) | `trd-authoring.md` "Section 9: Non-Goals (Imported from PRD)" | kept once in contract |  |
| 661-685 | Section 9a: Verification Artifacts | `trd-authoring.md` "Section 9a: Verification Artifacts" | kept once in contract / differs | The command has a summary that says "The full rule is Section 9a of `packages/core/contracts/trd-authoring.md`", "Required in every TRD", and placeholder examples ("`docs/design/<feature>/screens/png/`", "[reason]", "[one reason covering every check]"). The contract states the full rule ("REQUIRED in every TRD written from now on") with concrete examples. Contract fuller |
| 686-701 | Section 9b: Verification Environment | `trd-authoring.md` "Section 9b: Verification Environment" | kept once in contract / differs | Command summary: "`verification.md` stays authoritative" and bracketed placeholders. Contract: "`verification.md` always wins", the three fields explained, a worked example, then "Design as a source" (contract only). Contract fuller |
| 702-758 | Section 10: Task Grounding | `trd-authoring.md` "Section 10: Task Grounding" | kept once in contract / differs | Contract adds "List `CLAUDE.md` under Touches only when the task changes a rule or command every session needs." |
| 759-763 | Section 11: Appendices (optional) | `trd-authoring.md` "Section 11: Appendices (optional)" | kept once in contract | The contract then adds "Two sections you MUST emit" (contract only; see lines 993-1008 below) |
| 764-771 | Appendix A: File Structure (optional) | `trd-authoring.md` "Appendix A: File Structure (optional)" | kept once in contract |  |
| 772-779 | Appendix B: Database Schema (optional) | `trd-authoring.md` "Appendix B: Database Schema (optional)" | kept once in contract |  |
| 780-783 | Appendix C: API Contracts (optional) | `trd-authoring.md` "Appendix C: API Contracts (optional)" | kept once in contract |  |
| 784-792 | Appendix D: Glossary (optional) | `trd-authoring.md` "Appendix D: Glossary (optional)" | kept once in contract |  |
| 793-806 | Diagram Requirements | `create-trd-fallback.md` | kept | Command only (the contract has its own shorter diagram notes) |
| 807-822 | Output Management: File Location, State Update | core | kept |  |
| 823-844 | Validation Checklist | `create-trd-fallback.md` | kept | Command only |
| 845-850 | Execution: resolve beads mode | core | kept |  |
| 851-852 | "The stages below run as a saved workflow" | core | changed | "The stages below run" is now "The stages run": the stage list moved |
| 853-888 | Workflow call, assemble | core | kept |  |
| 889-894 | `project` is not optional decoration | `docs/rules-history/create-trd.md` | history | Size step (z)(1): reasoning and a measurement. The rule stays in the call's `project` comment ("REQUIRED when the TRD designs a codebase other than the repo this session runs in") |
| 895-903 | The workflow does not own every stage; the script does not verify | core | kept |  |
| 904-917 | The script is maintained with this prose; three things the script gives you | `docs/rules-history/create-trd.md` | history | Maintainer rationale |
| 918-929 | **Fallback.** | `create-trd-fallback.md`; which-path sentence in core | changed | The last sentence ("Say which path you took ...") stays in the core after a new one-line pointer. The fallback file adds the author mandate, quoted from `workflows/create-trd.js` `MANDATE` (the paragraph did not say it) |
| 930-939 | Workflow stage 0 | core | changed | A closing fence line added where the fenced stage list was cut |
| 940-976 | Workflow stages 1-8 | `create-trd-fallback.md` | changed | An opening fence line added |
| 977-992 | Grounding fan-out; "Fan out for verification" | `create-trd-fallback.md` | kept |  |
| 993-999 | Verification is a separate command | core | kept |  |
| 1000-1006 | The two-sections table | `trd-authoring.md` "Two sections you MUST emit" | kept once in contract | The contract states both sections and their consumers in full |
| 1007-1009 | "Both are required output ..." | `docs/rules-history/create-trd.md` | history | Reasoning; "required" is stated by the contract |
| 1010-1015 | "Grounding still runs inside create" | `create-trd-fallback.md` | differs | It says grounding runs "sequentially and alone ... fan-out is for verification only". Lines 977-987 of the same command say grounding "is not always one agent" and fans out to up to 6, and `workflows/create-trd.js` does (`GROUND_MAX_AGENTS = 6`). Kept verbatim beside the stage list for its live rule: side-effect findings are reported, not applied |
| 1016-1019 | "Fan out for verification" (second copy) | `create-trd-fallback.md` | kept |  |
| 1020-1024 | Buildability is the cheapest check | `docs/rules-history/create-trd.md` | history |  |
| 1025-1026 | Verifier return contract heading | `create-trd-fallback.md` | kept |  |
| 1027-1031 | PERSISTENCE note, 2026-09-20 | `docs/rules-history/create-trd.md` | history |  |
| 1032-1091 | Return-contract scoping, findings format, Reconcile | `create-trd-fallback.md` | kept |  |
| 1092-1110 | Wave profile | core | kept |  |
| 1111-1116 | Why the wave profile runs here | `docs/rules-history/create-trd.md` | history | Size step (z)(1): reasoning and a measurement |
| 1117-1118 | Design approval heading | core | kept |  |
| 1119-1120 | Design approval | core | changed | "step 1 kept" and "step 3 recorded" now name `create-trd-design.md` |
| 1121-1344 | Design approval (rest), Grounding report, Readout, Usage, Handoff, Output discipline, Autonomous-execution discipline | core | kept |  |
| none | `## Step files`: rules and table | core | added | TRD 3.1, D8 |
| none | `## Where the command's wording differed from the authoring contract` (fallback file) | `create-trd-fallback.md` | added | Heading over the two differing sentences (rows 226-248 and 419-445) |

## Size step (z)

After the planned moves the core was 20,755 bytes. Step (z)(1) moved two reasoning paragraphs (lines
889-894 and 1111-1116) to the history note, giving 19,872. Design approval stays in the core; D7 is
not revisited.

## Tests re-anchored

| Test | Old anchor | New anchor |
|------|------------|------------|
| `create-trd-grounding-prose.test.js`, all create-trd.md cases | `packages/core/commands/create-trd.md` | `commandText('create-trd')` |
| `create-trd-design-prose.test.js`, all create-trd.md cases | the same file | `commandText('create-trd')` |
| `create-trd-beads-prose.test.js`, create-trd.md cases | the same file | `commandText('create-trd')` |
| same file, "resolves the mode with beads.js enabled ... before the Workflow call" | the command file | the core alone, `commandFiles('create-trd')[0]` (step text is spliced before the core's call, so the joined text would pass on the fallback paragraph) |
| `waived-defect-wording.test.js`, "says a waived failure is filed as a defect issue" (create-trd.md entry) | `create-trd.md` | `trd-authoring.md` |
| same file, "no longer calls it a follow-up" | `create-trd.md` | `commandText('create-trd')` |
| `verify-command-surface.test.js`, "[LIVE] tasks record evidence" (create-trd.md row) | `live-manifest.jsonl` and the negative claim, both in `create-trd.md` | `live-manifest.jsonl` in `trd-authoring.md`; the negative claim over `commandText('create-trd')` |
| same file, "every authoring surface carries the test for marking must-pass" (`createTrd`) | `create-trd.md` | `trd-authoring.md` |
| same file, "create-trd.md carries the same section" (now "the contract /create-trd authors from carries the same section") | the four-column header in `create-trd.md` | the same header in `trd-authoring.md` |
| same file, Verification Environment surfaces (`createTrd`) | `create-trd.md` | `trd-authoring.md` |
| same file, "prd/trd/audit-build commands record through artifacts.js" (the `create-trd` row; the loop also serves unsplit commands) | `packages/core/commands/<cmd>.md` | `commandText(cmd)`; every assertion unchanged |

The `.claude/` mirror comparisons in these files still compare the core files.

## fix-always-loaded-context check (CRSPLIT-I001, D15)

Checked 2026-12-21 after `git fetch`: it HAS merged. `origin/main` is 2cbbf26b ("fix-always-loaded-context: shrink what Ensemble loads into every session and prompt (#288)"), one squash commit past 35444848. The grounding's "not merged" was true when written and stale at task time.

Carried by merging `origin/main` into this branch (clean, no conflicts). In `create-trd.md` (core and `.claude/` copy) the one hunk is the heading `### Artifact link (see \`command-completion.md\`)`, which merged into the core's Output discipline section; no step file cites `command-status.md`, so no step file needed the hunk. `verify-command-surface.test.js` merged with the re-anchors above intact. After the merge: `wc -c` create-trd.md = 19,862 bytes (budget 20,000); the 4-line delta against the inventory's figure is the citation change only.

Battery after the merge (baseline at 35444848: 180 suites, 7,257 passed, 2 skipped; 175 pytest): the six command suites touching these files, 6 suites, 745 passed; pytest packages/router/tests, 187 passed (175 plus the 12 router tests the merged feature added); check-version-sync.sh, generate-hooks-artifacts.sh --check and lint-command-structure.js over 87 files, all exit 0; bats runtime-integrity.test.sh, 25 ok, 0 not ok. The full `npx jest --runInBand` count and check-test-suites.sh were left to the phase gate (machine load; check-test-suites.sh was still running after 17 minutes).
