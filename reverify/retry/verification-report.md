# Functional Verification Report: eval-results-in-sunstone-form

**Source PRD**: docs/TRD/eval-results-in-sunstone-form.md ## Intended Change
**Success definition**: .trd-state/eval-results-in-sunstone-form/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 2 total — 2 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 2 of 2 proven — uncovered: none
**Must pass**: 1 of 1 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-8 | The suite log's top level carries Sunstone's keys in Sunstone's order with the values the source fixes: `requestedModel` null, `model` "default", `cache` `{reused:0, executed:N, stored:0, enabled:false}`, `replay` null, `env` `{allowlisted: [], homeMode: "passthrough"}`, `concurrency` equal to `--parallel`, and totals `passed`, `failed`, `incomplete`, `providerErrored`, `total` that add up over the run's records | .trd-state/eval-results-in-sunstone-form/reverify/retry/evidence/fs8-transcript.txt | 1 |
| FS-18 | With the setting on, the spend cap holds: no session starts whose reservation would take spent + reserved + its own reservation over `maxUsdPerSuite`; runs not started get no suite-log record and are counted only in their arm's `notRun` (the eval is `incomplete`), as Sunstone c9a147fe `evals/run.js:644-649` does (AMEND-009); the suite log reports `maxUsd`, `totalCostUsd` and `peakCommittedUsd` | .trd-state/eval-results-in-sunstone-form/reverify/retry/evidence/fs18-transcript.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

