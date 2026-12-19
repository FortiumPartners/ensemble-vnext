# TRD: fix-no-prd-objectives-criteria

**Source PRD**: None — defect; brief at `docs/plans/fix-no-prd-objectives-criteria/brief.md`

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | When the success definition is derived from a TRD section (no PRD), the deriver receives every objective as id and text only, with the must-pass ones told apart from the others | the reproduction below; brief, "Expected" | yes |
| O2 | Every objective ends with at least one criterion or an explicit untestable note naming its id and the reason; none is dropped silently; one criterion may prove several if it names each, and an objective is then a legitimate `Cites` source | brief, "Expected" | yes |
| O3 | Must-pass marks keep their meaning: a `Must pass` cell names only objectives the TRD marks, and a must-pass objective with only an untestable note still blocks `satisfied` | brief, "Expected" | yes |
| O4 | Untestable notes are named to the owner in the readout of both `/implement-trd` and `/verify-build` | brief, "Expected" | |
| O5 | The deriver still receives no Source column, plan, task list, TRD excerpt beyond the section, or TRD path | brief, "Expected" | yes |
| O6 | The PRD path (must-pass objectives only, used only to fill `Must pass`) and the spec path (criteria copied verbatim, no agent) are unchanged | brief, "Expected" | |

## Reproduction

### Steps
1. Take a TRD with `**Source PRD**: None` whose `## Objectives` table has rows not marked `Must pass` and whose source section does not mention one of them.
2. Derive its success definition (`/implement-trd` §3.6 steps 1, 2, 2a, or `/verify-build` step 3a).

### Actual
Only objectives with `mustPass: true` reach the deriver (`implement-trd.md` step 2a; `verify-build.md` 3a), and the contract (`functional-verification.md`, "A stated exception to the isolation rule") forbids writing a criterion its source does not support and forbids citing an objective. An unmarked objective the section does not restate gets no criterion and nothing reports it: `must-pass-coverage` lists only uncovered must-pass objectives. [read]

### Expected
When the source is a TRD section (`reproduction`, `intended-change` or `behaviour-preserved`):

- The deriver receives every row of the Objectives table as id and text only, in two labelled lists (must-pass and other). It receives no Source column, plan, task list, TRD excerpt beyond the section, or TRD path.
- Every objective ends with at least one criterion, or with a note in `success-definition.md` naming the id and why it is untestable. One criterion may prove several objectives if it names each.
- An objective is a legitimate `Cites` source on this path: a criterion for an objective the section does not restate cites the objective's id.
- A criterion's `Must pass` cell names only objectives the TRD marks; a criterion for an unmarked objective leaves it blank and names the objective in `Cites`. A must-pass objective with only an untestable note is still uncovered and still blocks `satisfied`.
- Untestable notes are named in the readout of both commands.
- The PRD path and the spec path are unchanged.
- `npx jest packages/core/commands/no-prd-objectives-prose.test.js` passes, and `verify-command-surface.test.js`, `packages/core/contracts/functional-verification.test.js` and `verification-not-run-prose.test.js` still pass.
- A live derive in a fixture session (the `fixtures` environment), from a no-PRD TRD with one unmarked objective its section does not mention and one that cannot be tested, produces a criterion citing the first with a blank `Must pass` cell and an untestable note for the second.

## Decision

Change the prose only: the contract (the text the deriver is given) and the two commands that dispatch it. On a section source both lists cross and an objective is citable; the PRD and spec paths keep their rules. This narrows decision D3 of `docs/TRD/verification-must-pass.md` for the no-PRD path only: objectives state outcomes, and the plan still never crosses, so verification does not become circular. Untestable notes go in a `## Untestable objectives` bullet list after the table, never a second table, because `readDefinitionRows` takes the first table with an `ID` column.

An untestable note for a must-pass objective is one ISSUES line, not two: it replaces the "no criterion" line for that id and keeps the fact that it blocks `satisfied`. The new contract rules sit inside the deriving section, so the exerciser and judge never read a note as a criterion.

No library change: `spec-scope.js objectives` already returns every row with `mustPass` (`spec-scope.js:403`). A code check for objective coverage was rejected for this change (owner's call, default taken, 2026-12-19), as was re-deriving existing definitions (same).

size: 8 files plus their mirrors (contract, implement-trd, verify-build, plan, trd-authoring, docs/reference/verification.md, docs/TRD/verification-must-pass.md, CHANGELOG.md) and one new prose test.

Accepted effects (from the second-opinion review): derives from no-PRD TRDs now yield more criteria, so a failing criterion for an unmarked objective can block `satisfied`, and the coverage floor and run limit are reached sooner. "Every objective gets a criterion or note" (O2) is instructed by the prompt, not enforced by code. The kind stays `defect` as the brief frames it, although the reviewer read it as a change of a recorded decision.

No recent predecessor: the last change to these three files landed 2026-12-13.

## Non-Goals
- No library or workflow code, no new report section, no change to `must-pass-coverage`.
- No change to the PRD path or the spec path.
- No re-derive of definitions already on disk.

## Verification Artifacts

None apply — the change is prompt text and tests; no screens, data flows or design boards.

## Verification Environment
**Environment**: fixtures
**Refresh**: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: nothing known

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Should code also check every objective has a criterion or note? | No; prose and prose tests only. A library check is the follow-up if live runs drop objectives | owner-only |
| OQ-2 | Should success definitions on disk be re-derived? | No; the new rule applies to the next derive | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Contract: objectives rule per source kind, untestable-note format, citation and Must pass rules; mirror copy | O1, O2, O3, O5, O6 | None | The contract states that a section source gets two labelled lists, that each objective gets a criterion or a `## Untestable objectives` note, that only listed must-pass ids go in `Must pass`, and that the PRD path keeps must-pass only and never cites an objective; existing contract tests pass; copy identical |
| FIX-002 | implement-trd: step 2a, dispatch prompt and surrounding text, §8.1 re-derive, readout ISSUES; mirror copy | O1, O3, O4, O5, O6 | None | Section sources pass every objective in two lists, PRD passes must-pass only, §8.1 re-derive carries the same block, the readout names each untestable note and no longer blames "nothing to cite" for one; copy identical |
| FIX-003 | verify-build: step 3a dispatch, readout ISSUES and `--chained` lines; mirror copy | O1, O3, O4, O5, O6 | None | 3a follows step 2a for both source kinds; the readout and the chained output name each untestable note; copy identical |
| FIX-004 | New `no-prd-objectives-prose.test.js`, reference doc, CHANGELOG, the D3 annotation, and the "behaves as it does today" sentence | O1, O2, O3, O4, O5, O6 | FIX-001, FIX-002, FIX-003 | The new test asserts the items in the brief's check 1 for both commands, the contract and every copy, and fails against the pre-change text; the three existing suites pass; `docs/reference/verification.md` describes the new `Cites` rule; CHANGELOG has an Unreleased entry; the D3 row of `docs/TRD/verification-must-pass.md` says it is amended for the no-PRD path; the sentence "verification then behaves as it does today" in `plan.md` (every template) and `trd-authoring.md`, and their copies, is corrected to say that a no-PRD derive still covers unmarked objectives |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/contracts/functional-verification.md`, `.claude/contracts/functional-verification.md`
- **Reuse:** the "stated exception to the isolation rule" paragraph (line 69), the "Deriving the success definition" intro (line 45), the citation and empty-definition rules, the Output template, and "Must pass" (line 259) [read]
- **Replaces:** the single must-pass-only rule in those places [read]
- **Follow:** split the exception paragraph into a PRD rule and a section-source rule; show the `## Untestable objectives` list in the Output template
- **Careful:** `packages/core/contracts/functional-verification.test.js:254` pins "stated exception to the isolation rule", "`{id, text}` only", "no Source column, no tasks, no TRD path", "never a `Cites` source" and "never writes a criterion to cover"; keep them as the PRD-path rule. The note must not be a table with an `ID` column [read]

### FIX-002
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`
- **Reuse:** step 2a's `spec-scope.js objectives --trd` call [read]
- **Replaces:** "Keep the entries with `mustPass: true`" as the only rule, at lines 896, 988, 1006, 1014 [read]
- **Follow:** name the two lists `Must-pass objectives` and `Other objectives`; readout entries sit beside the `mustPass.uncovered` ISSUES entry near line 2835
- **Careful:** `verify-command-surface.test.js:1867` requires "id and text only" [read]

### FIX-003
- **Touches:** `packages/core/commands/verify-build.md`, `.claude/commands/verify-build.md`
- **Reuse:** 3a's reference to `/implement-trd` §3.6 step 2a (line 290) [read]
- **Replaces:** the must-pass-only filter at lines 287-291 [read]
- **Follow:** "STATE and ISSUES for must-pass" paragraph; the `--chained` owner-rules-notice bullet for lines above RETURN
- **Careful:** the sweep path never derives; leave it alone [read]

### FIX-004
- **Touches:** `packages/core/commands/no-prd-objectives-prose.test.js`, `docs/reference/verification.md`, `CHANGELOG.md`, `docs/TRD/verification-must-pass.md`, `packages/core/commands/plan.md`, `.claude/commands/plan.md`, `packages/core/contracts/trd-authoring.md`, `.claude/contracts/trd-authoring.md`
- **Reuse:** the helpers and mirror-parity style of `verify-command-surface.test.js` [read]
- **Replaces:** nothing
- **Follow:** `docs/reference/verification.md` section 4, "Who writes it" and the `Cites` row (line 151)
- **Careful:** assert on whitespace-flattened text, as the existing suite does

## Could Not Verify
- Whether a real deriver obeys the new rule (criterion FS-11 in `success-definition.md`: a live derive in the `fixtures` environment). The audit of 2026-12-19 found no functional-verification run recorded (`implement.json` `functional_verification.runs` is empty, no `evidence/` folder), so the behaviour side of O1, O2 and O3 rests on the prose tests, which show only what the deriver is told. Closes when a verification run exercises FS-11.
- Validation against product requirements: no PRD exists for this defect (source is the brief), so the audit checked the delivered code against this TRD only; fidelity to the brief and omissions from it were not checked.
- The reported 11% of open findings across 101 stalled verifications (Forge's PM) was not re-measured; out of scope for an audit of the delivered code.
