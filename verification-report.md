# Functional Verification Report: phase-gate-narrow

**Source PRD**: docs/TRD/phase-gate-narrow.md §Intended Change
**Success definition**: .trd-state/phase-gate-narrow/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 13 total — 13 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 13 of 13 proven — uncovered: none
**Must pass**: 10 of 10 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | A phase gate whose changed files touch only part of the project runs the unit suites in full and only the integration and e2e tests those files reach, not the whole integration or e2e suite | .trd-state/phase-gate-narrow/evidence/live/s1-fs1-narrowed-gate.txt | 1 |
| FS-2 | A phase gate runs the integration and e2e suites in full when the phase changed shared code, config, fixtures, or a manifest or lockfile, when the rerun scope is full, or when the runner cannot narrow; each of these triggers on its own is enough | .trd-state/phase-gate-narrow/evidence/live/s1-fs2-triggers.txt | 1 |
| FS-3 | The phase gate result says, for each suite, whether it ran in full or narrowed, and why | .trd-state/phase-gate-narrow/evidence/live/s1-fs3-gate-results.txt | 1 |
| FS-4 | After the last phase and before the end-of-run review and audit start, every suite is run in full and the result is recorded for the feature | .trd-state/phase-gate-narrow/evidence/live/s1-fs4-full-record.txt | 1 |
| FS-5 | When the exact same content has already been run in full, the point after the last phase and the audited close both reuse that record and do not run the full suites again | .trd-state/phase-gate-narrow/evidence/it1-fs589/FS-5-reuse.txt | 1 |
| FS-6 | An audited close is refused while the feature has no record of a full run of every suite, including when the record covers only some suites or only narrowed runs | .trd-state/phase-gate-narrow/evidence/live/s1-fs6-close-check.txt | 1 |
| FS-7 | An audited close is refused while the full record is red on a new failure, and is not refused for a failure that already exists on the base branch | .trd-state/phase-gate-narrow/evidence/exercise-s3/fs7-close-check.txt | 1 |
| FS-8 | An audited close is refused while code has changed since the full record and has not been rechecked; once those changes are rechecked and pass, the close goes ahead without another full run | .trd-state/phase-gate-narrow/evidence/it2-fs89/FS-8-summary.txt | 2 |
| FS-9 | The full run after the last phase and the close refusals behave the same whether `ensemble.sunstoneMetrics` is on, off or not set | .trd-state/phase-gate-narrow/evidence/it2-fs89/FS-9-summary.txt | 2 |
| FS-10 | A regression in an integration or e2e test that a narrowed phase gate did not select is caught by the full run after the last phase, before the feature can close | .trd-state/phase-gate-narrow/evidence/exercise-s3/it2-fs10-narrowed-gate-then-refusal.txt | 2 |
| FS-11 | A gate run again after a failed phase or a one-task fix reruns the integration and e2e tests that failed at the previous gate plus those related to the files changed since that gate's tree, and not the rest of those suites; unit suites still run in full | .trd-state/phase-gate-narrow/evidence/exercise-s3/fs11-regate.txt | 1 |
| FS-12 | A gate agent running inside a workflow is told a way to wait for a long-running suite that works there: using it, the agent stays in its turn until the suite ends and returns that suite's real result | .trd-state/phase-gate-narrow/evidence/exercise-s3/fs12-gate-slow.txt | 1 |
| FS-13 | Closing a feature on the owner's say-so with `/close-feature` still works without a full-run record; the new close check applies to the audited close only | .trd-state/phase-gate-narrow/evidence/exercise-s3/fs13-close-feature.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._