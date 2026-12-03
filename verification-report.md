# Functional Verification Report: bead-title-backticks

**Source PRD**: docs/TRD/bead-title-backticks.md § Reproduction
**Success definition**: .trd-state/bead-title-backticks/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 2 total — 2 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 2 of 2 proven — uncovered: none
**Must pass**: 2 of 2 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Running the reproduction command on the fixture TRD prints the FIX-001 title exactly as the expected output has it, with the backticks kept around both `truncate(text, max)` and `src/text.js` | .trd-state/bead-title-backticks/evidence/repro-stdout.txt | 1 |
| FS-2 | Running the reproduction command on the fixture TRD prints the FIX-002 title exactly as the expected output has it, with the backticks kept around both `truncate` and `test/text.test.js` | .trd-state/bead-title-backticks/evidence/repro-stdout.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._