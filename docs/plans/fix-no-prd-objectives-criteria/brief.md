# Brief: With no PRD, every objective in the TRD gets a success criterion

## Steps

1. Take a TRD with no PRD (`**Source PRD**: None`) whose `## Objectives` table has rows not marked
   `Must pass`. Example: `docs/TRD/ship-build-live-fixes.md`, source section `## Reproduction`,
   8 objectives, of which O1, O2 and O5 are marked.
2. Read how the success definition is derived for it: `/implement-trd` §3.6 steps 1, 2 and 2a, and
   `/verify-build` step 3a. The deriver (a `product-manager` agent) gets the extracted section, the
   contract text, and the objectives filtered to `mustPass: true`.
3. Read what the contract tells the deriver to do with an objective its section does not mention.

## Expected

When the source is a TRD section (`reproduction`, `intended-change` or `behaviour-preserved`):

- The deriver receives every row of the Objectives table, as id and text only, with the must-pass
  ones told apart from the others (for example two labelled lists). It still receives no Source
  column, no plan, no task list, no TRD excerpt beyond the section, and no TRD path.
- Every objective ends with at least one criterion, or with an explicit note in
  `success-definition.md` naming the objective id and why it is untestable. One criterion may prove
  several objectives if it names each. An objective is never dropped silently.
- On this path an objective is a legitimate `Cites` source, so a criterion for an objective the
  section does not restate cites the objective's id.
- Must-pass marks are unchanged: a criterion's `Must pass` cell names only objectives the TRD marks.
  A criterion for an unmarked objective leaves the cell blank and names the objective in `Cites`
  (`must-pass-coverage` reports any unmarked id in that cell as `unknown`). A must-pass objective
  with only an untestable note is still uncovered and still blocks `satisfied`.
- Untestable notes are named in the readout of both commands, so the owner sees them.

Unchanged: the PRD path (must-pass objectives only, used only to fill the `Must pass` cell) and the
spec path (criteria copied verbatim by `spec-scope.js`, no agent).

## Actual

Only must-pass objectives reach the deriver, and the contract forbids it from writing a criterion for
one its section does not support. An unmarked objective not restated in the section gets no
criterion and nothing reports it: `must-pass-coverage` lists only uncovered must-pass objectives.

- Reported by Forge's PM: across 101 stalled verifications, 11% of open findings had this cause.
  Example: scope-enforcement-for-pm-tokens, objectives O9 and O10. Not re-measured here; that
  feature is not in this repository.
- Measured here with `spec-scope.js`: in the 105 TRDs under `docs/TRD/` with no PRD, a source
  section and an Objectives table, 216 of 452 objectives are unmarked, in 95 of the 105 TRDs. These
  are the objectives at risk, not proven misses: the section may restate some of them.

## Where

The cause, in the two commands and the contract they both pass to the deriver:

- `packages/core/commands/implement-trd.md:1006`: "Keep the entries with `mustPass: true`" (step 2a).
  The same rule is restated at `:896`, in the dispatch prompt at `:988`, and at `:1014`.
- `packages/core/commands/verify-build.md:287` (dispatch prompt) and `:290` (the same filter).
- `packages/core/contracts/functional-verification.md:69`: the isolation exception covers must-pass
  objectives only, "never writes a criterion to cover an objective the source does not support", and
  "never a `Cites` source". Also `:45` and the Must pass section at `:259`. Changing the commands
  without this file has no effect, because the deriver is given this text as its instructions.

Also affected:

- The `.claude/` copies of all three files, byte-identical today; keep them identical.
- `/implement-trd` §8.1's foreground re-derive (`implement-trd.md:2036`) reuses the same dispatch, so
  it must carry the same objectives.
- `docs/reference/verification.md:151`, which documents the `Cites` column.
- Existing tests that pin the old rule: `packages/core/contracts/functional-verification.test.js:254`
  and `packages/core/commands/verify-command-surface.test.js:1866`. Keep their PRD-path meaning.

No library change is needed: `node .claude/lib/spec-scope.js objectives` already returns every row
with its `mustPass` value (`packages/core/lib/spec-scope.js:403`).

This changes a recorded decision, D3 of `docs/TRD/verification-must-pass.md`, for the no-PRD path
only. D3 kept the task plan away from the deriver so that verification is not circular. That holds:
objectives state outcomes, and the plan still never crosses.

## How to check

1. `npx jest packages/core/commands/no-prd-objectives-prose.test.js`. Fails now (no such test, exit
   1). The fix adds it. It asserts, for both commands and their `.claude` copies, that the no-PRD path
   passes every objective as id and text only with the must-pass ones told apart, that the PRD path
   still passes must-pass only, and that the prompt carries no TRD path, plan or task list; and, for
   the contract and its copy, the one-criterion-or-untestable-note rule and the `Must pass` cell rule.
2. The three existing suites still pass (516 tests today):
   `npx jest packages/core/commands/verify-command-surface.test.js packages/core/contracts/functional-verification.test.js packages/core/commands/verification-not-run-prose.test.js`
3. One live derive in a fixture session (the `fixtures` environment of `verification.md`), from a
   no-PRD TRD with an unmarked objective its section does not mention and one that cannot be tested.
   The definition has a criterion citing the first with a blank `Must pass` cell, and an untestable
   note for the second.

## Open questions

- Should code, not only the prompt, check that every objective has a criterion or a note? Owner's
  call, default taken: no. The request asks for prose and prose tests. If live runs still drop
  objectives, a library check is the follow-up.
- Should success definitions already on disk be re-derived? Owner's call, default taken: no. The new
  rule applies to the next derive.

Decisions: code check for objective coverage: not in this change (owner's call, default taken, 2026-12-19)
Decisions: re-derive existing success definitions: no (owner's call, default taken, 2026-12-19)
