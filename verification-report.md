# Functional Verification Report: fix-dependabot-criticals

**Source PRD**: docs/TRD/fix-dependabot-criticals.md ## Reproduction
**Success definition**: .trd-state/fix-dependabot-criticals/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 6 total — 6 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 6 of 6 proven — uncovered: none
**Must pass**: 6 of 6 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | On the branch, `test/evals/analysis-archive/` no longer holds the vulnerable versions that raised the critical alerts in its lockfiles | .trd-state/fix-dependabot-criticals/evidence/FS-1.txt | 1 |
| FS-2 | On the branch, `packages/skills/flyio/examples/nodejs-nextjs-web/package.json` no longer pins a `next` version affected by a critical security advisory | .trd-state/fix-dependabot-criticals/evidence/FS-2.txt | 1 |
| FS-3 | On the branch, `packages/skills/flyio/examples/python-django-web/requirements.txt` no longer pins a `Django` version affected by a critical security advisory | .trd-state/fix-dependabot-criticals/evidence/FS-3.txt | 1 |
| FS-4 | Nothing that ships is changed: the branch leaves the shipped plugin under `packages/full/` untouched | .trd-state/fix-dependabot-criticals/evidence/FS-4.txt | 1 |
| FS-5 | `bats test/integration/tests/plan-command.test.sh` passes on the branch | .trd-state/fix-dependabot-criticals/evidence/FS-5.txt | 1 |
| FS-6 | `bash packages/core/scripts/check-test-suites.sh` passes on the branch | .trd-state/fix-dependabot-criticals/evidence/FS-6.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._