# Functional Verification Report: fix-setup-check-served-checkout

**Source PRD**: docs/TRD/fix-setup-check-served-checkout.md § Reproduction
**Success definition**: .trd-state/fix-setup-check-served-checkout/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 6 total — 6 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 6 of 6 proven — uncovered: none
**Must pass**: 5 of 5 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | On the step-1 payload, the setup check decides to proceed and reports no problems | .trd-state/fix-setup-check-served-checkout/evidence/out-step1.json | 1 |
| FS-2 | When the running build's identity is not a prefix of HEAD but the recorded ancestry shows it contains HEAD (the step-1 payload: identity `930b2d23…`, ancestry exit 0), the build is read as `matches`, not `differs` | .trd-state/fix-setup-check-served-checkout/evidence/out-step1.json | 1 |
| FS-3 | A port listener whose git top-level is the environment's declared serving checkout (`servedFrom`) is accepted: holder is `declared-checkout` and no "held by a process in another checkout" problem is raised for it | .trd-state/fix-setup-check-served-checkout/evidence/out-step1.json | 1 |
| FS-4 | A listener whose git top-level is neither this checkout nor the declared serving checkout is still reported as `other-checkout` and raised as a problem, even when `servedFrom` is declared | .trd-state/fix-setup-check-served-checkout/evidence/out-fs4.json | 1 |
| FS-5 | An environment with no declared serving checkout behaves as it did before the fix: on the step-1 payload with `servedFrom` removed, the result is the line-9 result (`setup-failure`, build `differs`, holder `other-checkout`, both problems) | .trd-state/fix-setup-check-served-checkout/evidence/out-fs5.json | 1 |
| FS-6 | A running build whose ancestry check shows it does NOT contain HEAD (ancestry exit code non-zero) is still read as `differs` and raised as a problem, even with `servedFrom` declared | .trd-state/fix-setup-check-served-checkout/evidence/out-fs6.json | 1 |

## Not Met

_None._

## Not Verifiable

_None._

