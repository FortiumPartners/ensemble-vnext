# Investigation: plan-runs-refine-trd

**Kind**: change
**Weight**: medium
**Route**: plan

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With the implement flag, at medium weight, when open questions still stand in the TRD after audit-trd, /plan runs /refine-trd unattended (auto and chained flags) and chains /implement-trd only after it, for every kind (defect, change, refactor). Without the implement flag /plan keeps naming /refine-trd in NEXT. | owner brief, 2026-12-21 | yes |
| O2 | /refine-trd accepts the /plan investigation record as the source of a PRD-less TRD: Provenance and Omission are judged against that record plus changelog rulings, the readout names it as SOURCE, and a requirement the record sources is never struck. | owner brief; owner ruling 2026-12-22 | yes |
| O3 | /refine-trd has a chained mode: no banner, no notify-complete.sh, one return line (complete, or STUCK with the reason) plus its OWNER-CALL decisions, and it still records its artifact. | owner brief | |
| O4 | When refine returns STUCK in chained mode, /plan builds nothing and ends COMMAND STUCK naming the contradiction. | owner brief (default taken) | yes |
| O5 | The final readout of a chained build leads DECISIONS with refine's OWNER-CALL decisions, each named in words with its id. | owner brief | |
| O6 | autonomy.md (template and vendored copy) names the auto flag as the non-interactive mode of /refine-prd and /refine-trd and says a chained run ends on its caller's banner. | owner brief | |
| O7 | Live proof in the fixtures environment: at least 3 runs of /plan with the implement flag show refine before the build, questions closed, no sourced requirement struck, the build still passing gate and audit, OWNER-CALLs leading the readout; added wall time and tokens reported against the same change without refine. The change must be better in at least one of quality, time or tokens and worse in none. | owner brief; owner rulings 2026-12-21 | |

## Intended Change

Current behaviour (checked 2026-12-22 on this branch):
- [ran] `grep -c "non-interactive" packages/core/templates/claude-directory/rules/autonomy.md` prints 1.
- [ran] `grep -c "never invoked" packages/core/commands/plan.md` prints 1.
- [ran] `grep -c "chained" packages/core/commands/refine-trd.md` prints 0; `grep -c "investigation.md"` on it prints 0.
- [ran] `verification({kind:"defect",weight:"medium",openQuestionCount:3}).refineTrdRecommended` is false.
- [ran] `npx jest packages/core/lib/plan-weight.test.js packages/core/commands`: 53 suites, 1851 tests pass.

Decided outcome, checkable:
1. `verification()` reports refineTrdRecommended true for any kind at medium with openQuestionCount > 0.
2. /plan --implement invokes `Skill({skill:"refine-trd", args:"docs/TRD/<slug>.md --auto --chained --source docs/plan/<slug>.investigation.md"})` after audit-trd and before anything that reads the final TRD (the grounding report, Step 6a, Step 7).
3. The greps above print 0, 0, non-zero, non-zero.
4. A new prose test pins 1-3 and the ordering; it fails before and passes after.
5. The full battery stays green.

## Decision

- **/refine-trd becomes model-invocable.** [read] `packages/core/commands/refine-trd.md` carries `disable-model-invocation: true`, so the Skill() call the change needs would be refused (the reason /plan's prd route uses a workflow instead of Skill). The brief does not mention this. Follow the 4.13.7 precedent (CHANGELOG): remove the flag and move the accidental-selection guard into the description, which opens on the pipeline position, not on a user's phrasing. Rejected: /plan reading refine-trd.md and following it inline (a second way to run a command), and a new workflow (no need).
- **The open-question count is read by code**, `parseTrd(...).openQuestions.length`, both to decide and to confirm afterwards. After a chained refine returns complete, a non-zero count is a STUCK, the same as refine returning STUCK.
- **Refine closes a question by moving it**: the answer is written into the task or criterion it affects, the row leaves `## Open Questions`, and it is recorded in a `## Decided Questions` table (ID, question, decision, reasoning, verdict). The heading must not contain the words "Open Questions": [read] `trd-parser.js` findSection takes the LAST heading containing that phrase. That table is where OWNER-CALLs travel: it is committed with the TRD, survives a compaction, and the Step 9 readout reads it. So the readout leads with them on any build of a TRD that has them, which is a superset of "when chained from /plan".
- **A TRD's Objectives table with a `**Source spec**:` header is never edited by refine** (scope is locked on the spec path). Refine runs before Step 6a's render and check.
- **The sweep fold-back's second audit-trd** gets the same refine rule before render-objectives.
- **plan.md must not grow**: [read] `command-size.test.js` holds it at 80418 bytes and it is 80416. The refine procedure goes in a new contract file, `.claude/contracts/plan-refine.md` (source `packages/core/contracts/`), read only when the condition holds, with a short pointer in plan.md that replaces the old subsection.
- Ship path: merge to main plus a green ci.yml run.

Size: about 10 source files (plan.md, one new contract, refine-trd.md, autonomy.md and command-status.md templates, implement-trd-9-completion.md, plan-weight.js and its test, one new prose test, CHANGELOG), plus their vendored mirrors and a smoke scenario for the live proof.

Non-Goals: refine-prd; trivial and small weight (no audit, so no post-audit count); /create-trd and hand-run /implement-trd; the Stop judge prompt source (its "interactive by design and exempt" line needs a corpus re-score to change); renaming the auto flag.

Predecessors (merged 2026-12-19 to 12-21) provide command-size.test.js, the implement-trd and verify-build split tests, and the plan-medium-weight smoke fixture (14 route handlers, a change that sizes medium). Reuse the fixture as the base of the live proof. Nothing planned rebuilds them.

## Grounding

- `packages/core/commands/plan.md:1054-1072` [read]: "named, never invoked" subsection, after audit-trd. Replaces: the subsection and its "stays interactive precisely so a human..." sentence. Order around it: audit-trd, this subsection, grounding report, Step 6, Step 6a, Step 7 (plan() and the hand-off). Step 7a fold-back runs audit-trd again. Hazard: banner ownership; a chained refine must print no banner, and `notify-complete.sh` would switch off the autonomy judge mid-run. A STUCK ending must still record the TRD artifact and write the records ref.
- `packages/core/commands/refine-trd.md` [read]: 15646 bytes, budget 20000. Sites: frontmatter (description, argument-hint, disable flag), Phase 0 auto, Phase 1 Provenance/Omission, Phase 1b source definition, Phase 2 non-interactive (contradictions raise STUCK), Readout SOURCE line, Output discipline (banner, notify), Usage. Conventions: `refine-recommend-prose.test.js` pins the "Putting a question to the owner" block and requires the .claude mirror byte-identical.
- `packages/core/contracts/audit-build-chained.md` [read]: the pattern for a chained return line: `[STATUS: /audit-build] RETURN → …`, printed as reply text before returning to the caller's steps.
- `packages/core/lib/plan-weight.js:132` [read] and `plan-weight.test.js:105-135` [read]: 18-row truth table; rows defect/medium/1 and refactor/medium/1 flip to true.
- `packages/core/templates/claude-directory/rules/autonomy.md:61-69` [read], identical to `.claude/rules/autonomy.md` [ran]. `command-status.md:93-99` lists the chained commands that emit no banner.
- `packages/core/contracts/implement-trd-9-completion.md` [read]: the DECISIONS block of the Step 9 readout. /plan chains `implement-trd docs/TRD/<slug>.md --verify` (not chained), so this readout ends the run.
- `packages/core/contracts/trd-authoring.md:896` [read]: Open Questions is "consumed by /refine-trd". `trd-parser.js` parseOpenQuestions returns {id, question, assumed, ownerOnly} [read].
- `packages/full/contracts` is a symlink to `core/contracts` [ran]; scaffold-project.sh copy_contracts copies them into projects [read]. Whether a new contract needs a list entry elsewhere (shipped hashes, split tests) [inferred]: the battery will say.
- `test/smoke/scenarios/plan-medium-weight.sh` and `test/smoke/lib/project.sh` [read]: fixture scaffolding and headless invocation.

## Open Questions

none
