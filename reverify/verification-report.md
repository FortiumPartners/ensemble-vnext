# Functional Verification Report: eval-results-in-sunstone-form

**Source PRD**: docs/TRD/eval-results-in-sunstone-form.md ## Intended Change
**Success definition**: .trd-state/eval-results-in-sunstone-form/success-definition.md
**Outcome**: Stuck (no full-environment run declared)
**Reason**: iteration cap (1) reached with 2 gap(s) still open
**Criteria**: 3 total — 1 met, 2 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 1 of 3 proven — uncovered: FS-8, FS-18
**Must pass**: 1 of 2 proven — unproven: FS-8 (not met)
**Diagnosis**: 2 open — 2 evidence gaps — 2 locator not found
**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-9 | Each per-eval results[] entry carries Sunstone arm stats for both arms, k-of-n reliability and uplift as a fraction (bar = sunstone.bar or ceil(0.8 x repeats); reliable true/false/null; uplift null when an arm has 0 runs or any provider error) | .trd-state/eval-results-in-sunstone-form/reverify/evidence/fs9-suite-log-run-b-provider-error.json | 1 |

## Not Met

| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |
|----|-----------|------|--------|--------|---------|----------|
| FS-8 | The suite log top level carries Sunstone keys in Sunstone order with the fixed values (requestedModel null, model "default", cache {reused:0, executed:N, stored:0, enabled:false}, replay null, env {allowlisted: [], homeMode: "passthrough"}, concurrency = --parallel) and totals passed, failed, incomplete, providerErrored, total that add up over the run records | evidence gap | fail | Tier 1 failed: the claimed locator (the compact cache object {"reused":0,"executed":10,"stored":0,"enabled":false}) does not occur in the cited transcript, so the claimed top-level form and fixed values are not shown by the artifact. The exerciser also reported that expectSameForm throws against the captured Sunstone log (value-type differences), which this run has not resolved. | The cited artifact does not contain the claimed locator; re-capture evidence that shows the claimed text | iter 1: not_met (locator-not-found) |
| FS-18 | With the setting on, the spend cap holds: no session starts whose reservation would exceed maxUsdPerSuite; runs not started get no suite-log record and are counted only in their arm notRun (eval incomplete), per Sunstone c9a147fe evals/run.js:644-649 (AMEND-009); the suite log reports maxUsd, totalCostUsd and peakCommittedUsd | evidence gap | fail | Tier 1 failed: the claimed locator 'Spend cap $10 reached: 4 run(s) never started' does not occur in the cited transcript, so the artifact does not show the stub invocation count, the missing records or the notRun counts claimed. | The cited artifact does not contain the claimed locator; re-capture evidence that shows the claimed text | iter 1: not_met (locator-not-found) |

## Not Verifiable

_None._

