# Investigation: split-create-trd-and-create-prd

**Kind**: refactor
**Weight**: medium
**Route**: plan

Source: workplan prompt-size-reduction, feature F-3 (docs/plans/prompt-size-reduction/roadmap.md item 3), and the owner's /plan instruction of 2026-12-21.

Exit test: a PRD would only restate this intent (what to split and how is already decided), so no PRD.

size: about 35 files (two commands, about ten new step files, two authoring contracts, their .claude/ copies, the size test, about eight prose tests, an inventory, a rules-history note, smoke coverage). [inferred]

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | packages/core/commands/create-trd.md and create-prd.md are each 20,000 bytes or less, and both names are removed from CEILINGS in packages/core/commands/command-size.test.js | the instruction, 2026-12-21 | |
| O2 | A written inventory accounts for every instruction in the two old files, naming the contract section for each one kept there | the instruction | |
| O3 | The author agents still receive every rule they receive today | the instruction | yes |
| O4 | A rule stated in both a command and its contract is kept once, in the contract; where the two differ, both meanings are kept and the difference is recorded | the instruction | |
| O5 | What the main session needs only on one path (design input, plan mode, the fallback path when the workflow is unavailable, the session fidelity check) is in a step file read on that path; every flag and path still works | the instruction | yes |
| O6 | History is moved to docs/rules-history/ | the instruction | |
| O7 | No existing test is deleted or weakened; all suites pass; .claude/ matches packages/ | the instruction | |
| O8 | A headless fixture run of each command produces a document that the TRD parser (packages/core/lib/trd-parser.js) and the existing audits accept | the instruction | yes |

## Behaviour Preserved

Tests that pass BEFORE this change (at 35444848):
  npx jest --runInBand                                   [ran 2026-12-21: 180 suites, 7257 passed, 2 skipped]
  python -m pytest packages/router/tests -q              [ran 2026-12-21: 175 passed]
  SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh   [still running when this record was written]

Tests that pass AFTER this change:
  the same three, plus check-version-sync.sh, lint-command-structure.js over commands, contracts and rules, and generate-hooks-artifacts.sh --check

Public surface that must not move:
  the two command names, frontmatter (including disable-model-invocation), argument forms (--publish, --design, --boards), the workflow call arguments, the documents' structure, paths and state updates, the completion banners, and section names other commands cite

## Decision
Use the layout the predecessor shipped: a core with a "## Step files" table naming files in .claude/contracts/. Not a new mechanism.

predecessor: split-implement-trd-core-and-steps (merged 2026-12-21, 35444848) already provides: test/helpers/command-text.js, command-size.test.js, the step-index layout and its read and re-read rules, refresh delivery of step files into projects (scaffold-project.sh copy_contracts), and implement-trd-split.test.js (step files present in both trees, section citations resolve).
rebuilds: none of those is to be rebuilt. Where a check in implement-trd-split.test.js is needed for the two new splits, extend it to cover them rather than copying it.

absorbed: none.

## Grounding
- packages/core/commands/create-trd.md (61,773 bytes) [read]. Lines 1-118 input, design input, plan mode, PRD import; 119-806 typing rule, document template, diagram rules; 807-844 output and validation checklist; 845-1027 workflow call and verification hand-off; 1028-1091 fallback verifier contract; 1092-1247 wave profile, design approval, grounding report, readout, usage; 1248-end handoff, output and autonomy discipline.
- packages/core/contracts/trd-authoring.md (42,324 bytes) [read]. Already holds the typing rule and the template, and is AHEAD of the command: it adds "unit tests are not tasks", task estimates, "Design as a source", fuller 9a/9b, and two required sections. Differences seen [ran: diff]: the command's phase table says "Integration" where the contract says "Cross-seam integration + [LIVE]" and marks each phase "ships its own unit tests"; the command's 9a and 9b are summaries pointing at the contract. The diff was read only in part: the full comparison is the implementer's inventory work.
- packages/core/commands/create-prd.md (39,052 bytes) and contracts/prd-authoring.md (13,980) [read in part]. The same template and writing rules appear in both.
- The author agents [ran: grep]: workflows/create-trd.js (lines 123-132, 568) and create-prd.js (line 318) tell the author to read the contract and NOT the command. So a rule that exists only in the command today reaches the author only through the workflow's own prompt, and moving text out of the command cannot lose a rule for the author unless the contract or the workflow prompt is cut.
- Hazard [read]: packages/core/commands/plan.md:1086 cites create-trd.md's "Grounding report" section by name. plan.md is held at its size ceiling and cannot grow, so the name must keep resolving.
- Hazard [ran: grep]: these tests read the command text directly and will need to read through commandText(): create-trd-grounding-prose, create-trd-design-prose, create-trd-beads-prose, plan-design-prose (cross-check), verify-command-surface (lines 997-1210, 1958-1960), waived-defect-wording, and any create-prd equivalents. Several assert ORDER (for example "design-map.js buildable" before the workflow call); commandText splices step files after the "## Step files" section, so order can change. Re-anchor, never weaken.
- Hazard [inferred]: the fallback path (workflow unavailable) writes the document in the main session, so it needs the template. Listing the authoring contract in the step table with "read when the workflow is unavailable" may serve it without a second copy.
- Hazard [read]: the parallel plan fix-always-loaded-context edits citations in commands. If it has merged to origin/main before the last commit, carry its citations into the new files.
- Conventions [read]: every packages/core change is copied to .claude/ in the same task; lint-command-structure.js must pass; history goes to docs/rules-history/.
- Fixtures environment [read: verification.md]: headless claude --print in a scaffolded slot under .trd-state/split-create-trd-and-create-prd/evidence/live/work/slot-<n>; test/smoke/scenarios/ has the predecessor's implement-one-task.sh as the pattern.

## Open Questions
none
