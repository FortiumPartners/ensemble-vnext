# Functional Verification Report: pass-briefs-and-contracts-by-path

**Source PRD**: docs/plan/pass-briefs-and-contracts-by-path.investigation.md
**Success definition**: .trd-state/pass-briefs-and-contracts-by-path/success-definition.md
**Outcome**: Satisfied (1 evidence gap — definition problem) (no full-environment run declared)
**Reason**: 22 of 23 criteria met, every must-pass criterion among them; the one left, the completion-report prompt-size figures (FS-4), is settled as an evidence gap the build does not produce in the named place.
**Criteria**: 23 total — 22 met, 1 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 22 of 23 proven — uncovered: FS-4
**Must pass**: 15 of 15 proven
**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Every Exercise prompt the verify-functional workflow sends names the core functional-verification contract, the exerciser's role files, the notes path and each stack-hint path, and every Debug prompt names the debugger's role files and the notes path | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-inputs-by-path.txt | 1 |
| FS-2 | No Exercise or Debug prompt contains any 120-character window sampled from the real contract files, `.claude/verification-notes.md`, `.claude/rules/*.md` or `CLAUDE.md` | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-inputs-by-path.txt | 1 |
| FS-3 | Every Exercise and Debug prompt is shorter than the notes file it names, with the notes file's size read at test time | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-inputs-by-path.txt | 1 |
| FS-5 | Each implementer prompt `implement-phase.js` sends names `<contractDir>/task-implementer.md` and the task's brief path, states the unreadable-brief return, and contains no 120-character window of `task-delegation.md` or `task-implementer.md` | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-workflows.txt | 1 |
| FS-6 | The deriver's Agent prompt in `implement-trd-3-derive.md` §3.6 step 2 and in `verify-build.md` step 3a names `.claude/contracts/functional-verification.md` and the deriver's role files, and no longer carries the `<packages/core/contracts/functional-verification.md text>` placeholder | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-full.txt | 1 |
| FS-7 | Each of the old functional-verification contract's 19 `## ` headings (from base 35444848) appears exactly once across the core contract and its role files, and the core contract carries a `## Role files` table of role and files to read | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-contracts.txt | 1 |
| FS-8 | The workflow's role-to-file constant and the file lists in the two derive dispatch texts equal the rows of the core contract's `## Role files` table | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-inputs-by-path.txt | 1 |
| FS-9 | Every implementer-facing element of the old `task-delegation.md` is in `task-implementer.md`, and every placeholder of the old per-task template is in the brief §3.5 writes | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-contracts.txt | 1 |
| FS-10 | A written table maps each rule of the old task-delegation and functional-verification contracts to the role it governs and the file that role reads | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/iter2/fs10-table-pairing.txt | 2 |
| FS-11 | `verify-functional.js` requires `rulingsPath` (a string, `""` when there are none); every Exercise and Debug prompt carries the non-empty path with "binding" wording, and none carries it when the value is `""` | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-workflows.txt | 1 |
| FS-12 | The fix loop's step 0 and the `--criteria` section of `verify-build.md` write the verification plan's tables (fix loop: `## Owner rulings`; `--criteria`: that and `## Accepted as not verifiable`) to `owner-rulings.md` beside the run's state file and pass its path; `ship-primitives.test.js` keeps its table-name and "whatever ... Written" assertions with "into `notes`" swapped for "`rulingsPath`" | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-full.txt | 1 |
| FS-13 | `verify-functional.js` called with the old argument shape (`contract`, `notes`, `stackHints`, no `contractDir`) throws an Error naming the missing field, saying the dispatching command predates contracts by path, and naming `/rebase-project` | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-workflows.txt | 1 |
| FS-14 | `implement-phase.js` called with records carrying `prompt` and no `contractDir` throws the same way; a record with no `brief` becomes a failed task, "no brief path for this task id in args.tasks.records", and is not dispatched | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-workflows.txt | 1 |
| FS-15 | `node .claude/lib/workflow-inputs.js check verify-functional implement-phase` exits 1 with one line per stale workflow when `.claude/workflows/<name>.js` lacks the `INPUTS_BY_PATH` marker or a role file the marker names is missing from `.claude/contracts/`, and exits 0 otherwise (base workflow fixture gives 1, today's gives 0, a removed role file gives 1) | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/workflow-inputs-cli.txt | 1 |
| FS-16 | `implement-trd-1-preflight.md` (right after 1.0) and `verify-build.md` step 2 run the workflow-inputs check and end COMMAND STUCK with its message on a non-zero exit, and `implement-trd-4-phase-loop.md` §4.4 reads every task failing with "no record with a prompt" as a stale `implement-phase.js` and ends STUCK naming `/rebase-project` | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-full.txt | 1 |
| FS-17 | `token-usage.js --starts` (with `--json`) prints, per agent type, the count, median and maximum starting tokens (input + cache creation + cache read on the first assistant message carrying usage) and median and maximum prompt characters (the first user message's content) | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/jest-token-usage.txt | 1 |
| FS-18 | `npx jest --no-watchman`, `pytest packages/router/tests` and the BATS files `runtime-integrity.test.sh`, `scaffold-project.test.sh` and `rebase-engine.test.sh` all pass, including the two `rebase-engine.test.sh` tests that fail on base | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/iter2/bats.txt | 2 |
| FS-19 | No test file is deleted, the test count is not below base, and every assertion that read old contract text now reads it through the joined-text helper with an equal or stronger matcher | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/iter2/test-diff.txt | 2 |
| FS-20 | `.claude/` matches `packages/` for every changed and new file, including each new contract and its mirror | .trd-state/pass-briefs-and-contracts-by-path/evidence/exercise/iter2/jest-byte-identity.txt | 2 |
| FS-21 | In a `fixtures` slot, `/implement-trd` on a two-task TRD with at least one locally verifiable criterion reaches COMMAND COMPLETE with the verification loop run | .trd-state/pass-briefs-and-contracts-by-path/evidence/live/BYPATH-T001/final-text-after.txt | 1 |
| FS-22 | In that fixture run, implementer prompts name `.trd-state/<feature>/briefs/<id>.md` and `.claude/contracts/task-implementer.md`, Exercise (and Debug, if one runs) prompts name role files and the notes path, and no subagent first message holds a 120-character window of a contract, the notes or a rules file | .trd-state/pass-briefs-and-contracts-by-path/evidence/live/BYPATH-T001/transcript-after.jsonl | 1 |
| FS-23 | `token-usage.js --starts` over the fixture project records prompt characters and starting tokens per agent type | .trd-state/pass-briefs-and-contracts-by-path/evidence/live/BYPATH-T001/starts-after.json | 1 |

## Not Met

_None._

## Not Verifiable

_None._

## Evidence gaps (definition problems)

The criterion asks for evidence the build does not produce — change the criterion or the build's outputs.

| ID | Statement | Reason |
|----|-----------|--------|
| FS-4 | The completion report records Exercise and Debug prompt length before (396,514 and 396,408 characters with the real files and eight criteria) and after (the same harness with paths), measured the same way | No completion report under .trd-state/pass-briefs-and-contracts-by-path/ records the before figures (396,514 and 396,408 characters) and the after figures. Tier 1 failed with no artifact. This was its one re-capture and it is still an evidence gap: the build does not produce this report in the named place. The only file with after-figures is docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md, which is outside that directory. |