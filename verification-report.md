# Functional Verification Report: eval-coverage-sunstone-readable

**Source PRD**: docs/TRD/eval-coverage-sunstone-readable.md § Reproduction
**Success definition**: .trd-state/eval-coverage-sunstone-readable/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 4 total — 4 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 4 of 4 proven — uncovered: none
**Must pass**: 2 of 2 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Sunstone's unchanged `computeCoverage` (the vendored file, byte-identical to Sunstone's at c9a147fe), run on this repository's shipped skills with `evals/skills` and `evals/exemptions.json`, returns the same counts (evaluated, exempt, missing, total) as `node test/evals/framework/sunstone-evals.js coverage --json`. It no longer returns all zeros. The run uses whatever `repoRoot` the project supplies for this, and the evidence records which one. | .trd-state/eval-coverage-sunstone-readable/evidence/FS-1-2-real-tree.txt | 1 |
| FS-2 | The result has one row for every shipped skill, no extra rows, no errors, and each skill has the same status as in `sunstone-evals.js coverage --json`. | .trd-state/eval-coverage-sunstone-readable/evidence/FS-2-rows-diff.txt | 1 |
| FS-3 | A skill that `sunstone-evals.js coverage` counts as evaluated is also counted as evaluated by `computeCoverage`. | .trd-state/eval-coverage-sunstone-readable/evidence/FS-3-evaluated.txt | 1 |
| FS-4 | A skill listed in the exemptions file is counted as exempt by both tools. | .trd-state/eval-coverage-sunstone-readable/evidence/FS-4-exempt.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

