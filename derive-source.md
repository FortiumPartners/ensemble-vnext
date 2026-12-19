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
- `npx jest packages/core/commands/no-prd-objectives-prose.test.js` passes, and `verify-command-surface.test.js`, `functional-verification.test.js` and `verification-not-run-prose.test.js` still pass.
- A live derive in a fixture session (the `fixtures` environment), from a no-PRD TRD with one unmarked objective its section does not mention and one that cannot be tested, produces a criterion citing the first with a blank `Must pass` cell and an untestable note for the second.
