# Functional Verification Report: fix-publish-opt-in

**Source PRD**: docs/TRD/fix-publish-opt-in.md §Intended Change
**Success definition**: .trd-state/fix-publish-opt-in/success-definition.md
**Outcome**: Insufficient Coverage (no full-environment run declared)
**Reason**: proven ratio 2/17 (11.8%) is below the coverage floor 50% — 15 criterion/criteria uncovered; base cause: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap; must-pass criteria not proven: FS-1, FS-2, FS-4, FS-5, FS-6, FS-7, FS-8, FS-10, FS-11, FS-12
**Criteria**: 17 total — 2 met, 15 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 2 of 17 proven — uncovered: FS-1, FS-2, FS-4, FS-5, FS-6, FS-7, FS-8, FS-10, FS-11, FS-12, FS-13, FS-14, FS-15, FS-16, FS-17
**Must pass**: 2 of 12 proven — unproven: FS-1 (not met), FS-2 (not met), FS-4 (not met), FS-5 (not met), FS-6 (not met), FS-7 (not met), FS-8 (not met), FS-10 (not met), FS-11 (not met), FS-12 (not met)
**Diagnosis**: 15 open — 15 evidence gaps — 15 evidence missing
**Next**: the run limit is reached; the product PM rules on `ruling-request.md` (ship as is, fix one named thing, or drop it)

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-3 | A command that produces a publishable document publishes nothing when run without `--publish` under the shipped setting, and publishes when the same command is run with `--publish` | .trd-state/fix-publish-opt-in/evidence/live/FS-3.txt | 3 |
| FS-9 | A command other than a design command whose kind is off ends COMPLETE when its work is done, records the local path with an empty url, and raises no ISSUES line or STUCK about the missing link | .trd-state/fix-publish-opt-in/evidence/live/FS-9.txt | 3 |

## Not Met

| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |
|----|-----------|------|--------|--------|---------|----------|
| FS-1 | The publish decision answers off for every kind when the setting is absent, `true` or `{}`; answers on for a kind when the run requests it or the setting names that kind `true`; stays off when the setting is top-level `false` even with a request; and naming one kind (`prd`) does not turn on another (`trd`). This holds in both the packaged library and the vendored copy | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-2 | A run that requests publishing gets it for a kind the setting names `false`, while the same request under a top-level `false` is still refused | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-4 | A freshly scaffolded project holds `{}` as its publishing setting and answers `publish: off` for `trd` and `design` | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-5 | Refreshing a project whose settings file has no publishing setting fills in `{}` | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-6 | Refreshing a project whose setting is `true` leaves the value `true` in place, and the project then answers `publish: off` for `trd` and `design` | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-7 | Refreshing a project whose setting is `{"trd": true}` or `false` leaves that value unchanged | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-8 | A design command whose kind is off ends COMPLETE when its work is done, records the local path with an empty url, and raises no ISSUES line or STUCK about the missing link | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-10 | A design command whose kind is on, in a session with no Artifact tool, ends STUCK | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-11 | Each of the four design commands that publish accepts `--publish`, and the flag turns publishing on for that run | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-12 | `/sync-design` run with `--publish` hands the flag to the `/design-system` it chains, and does not hand it over when it was not given | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-13 | A canvas url already recorded for a design is still recorded after a run with publishing off | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: not_met: evidence-missing; iter 2: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-14 | Turning the kind on after one or more publishing-off runs updates the canvas already recorded, not a new one, and brings over the boards changed while publishing was off | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: not_met: evidence-missing; iter 2: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-15 | The docs and the command prompts say publishing is off unless asked for and say how to ask (`--publish`, or naming the kind `true` in the setting), and none still says publishing is on by default | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-16 | The changelog says publishing is off unless asked for, how to ask, and what changes for existing projects, including one whose setting is `true` | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |
| FS-17 | The Jest, pytest and BATS suites pass | evidence gap | fail | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. | no exercise lane: the declarations reach no environment that covers this criterion | iter 1: met; iter 3: not_met: evidence-missing (regression pass 1) |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 3)

Scope: full — re-checked 15: changes-unknown 15

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | changes-unknown |  |
| FS-2 | changes-unknown |  |
| FS-4 | changes-unknown |  |
| FS-5 | changes-unknown |  |
| FS-6 | changes-unknown |  |
| FS-7 | changes-unknown |  |
| FS-8 | changes-unknown |  |
| FS-10 | changes-unknown |  |
| FS-11 | changes-unknown |  |
| FS-12 | changes-unknown |  |
| FS-13 | changes-unknown |  |
| FS-14 | changes-unknown |  |
| FS-15 | changes-unknown |  |
| FS-16 | changes-unknown |  |
| FS-17 | changes-unknown |  |

Caught: _none._

Not re-walked (covered files unchanged): FS-3, FS-9

Changed files no criterion covers: _none._

Captures the pass could not make (recorded, not retried):

| ID | Statement | Reason |
|----|-----------|--------|
| FS-1 | The publish decision answers off for every kind when the setting is absent, `true` or `{}`; answers on for a kind when the run requests it or the setting names that kind `true`; stays off when the setting is top-level `false` even with a request; and naming one kind (`prd`) does not turn on another (`trd`). This holds in both the packaged library and the vendored copy | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-2 | A run that requests publishing gets it for a kind the setting names `false`, while the same request under a top-level `false` is still refused | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-4 | A freshly scaffolded project holds `{}` as its publishing setting and answers `publish: off` for `trd` and `design` | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-5 | Refreshing a project whose settings file has no publishing setting fills in `{}` | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-6 | Refreshing a project whose setting is `true` leaves the value `true` in place, and the project then answers `publish: off` for `trd` and `design` | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-7 | Refreshing a project whose setting is `{"trd": true}` or `false` leaves that value unchanged | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-8 | A design command whose kind is off ends COMPLETE when its work is done, records the local path with an empty url, and raises no ISSUES line or STUCK about the missing link | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-10 | A design command whose kind is on, in a session with no Artifact tool, ends STUCK | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-11 | Each of the four design commands that publish accepts `--publish`, and the flag turns publishing on for that run | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-12 | `/sync-design` run with `--publish` hands the flag to the `/design-system` it chains, and does not hand it over when it was not given | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-13 | A canvas url already recorded for a design is still recorded after a run with publishing off | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-14 | Turning the kind on after one or more publishing-off runs updates the canvas already recorded, not a new one, and brings over the boards changed while publishing was off | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-15 | The docs and the command prompts say publishing is off unless asked for and say how to ask (`--publish`, or naming the kind `true` in the setting), and none still says publishing is on by default | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-16 | The changelog says publishing is off unless asked for, how to ask, and what changes for existing projects, including one whose setting is `true` | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |
| FS-17 | The Jest, pytest and BATS suites pass | This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked. |

