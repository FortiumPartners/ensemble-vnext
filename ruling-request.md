# Ruling request: fix-publish-opt-in

For the product PM, who may escalate to the owner. This feature has had 2 of 2 verification runs, so no further run or plan will start until you rule. The framework does not choose; you do.

## Runs

| Run | Command | Started | Outcome |
|---|---|---|---|
| 1 | `/implement-trd` | 2027-01-02T10:19:20.354Z | must-pass-unproven |
| 2 | `/implement-trd` | 2027-01-02T10:44:34.179Z | insufficient-coverage |

## Still open

- **FS-1** — The publish decision answers off for every kind when the setting is absent, `true` or `{}`; answers on for a kind when the run requests it or the setting names that kind `true`; stays off when the setting is top-level `false` even with a request; and naming one kind (`prd`) does not turn on another (`trd`). This holds in both the packaged library and the vendored copy
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-2** — A run that requests publishing gets it for a kind the setting names `false`, while the same request under a top-level `false` is still refused
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-4** — A freshly scaffolded project holds `{}` as its publishing setting and answers `publish: off` for `trd` and `design`
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-5** — Refreshing a project whose settings file has no publishing setting fills in `{}`
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-6** — Refreshing a project whose setting is `true` leaves the value `true` in place, and the project then answers `publish: off` for `trd` and `design`
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-7** — Refreshing a project whose setting is `{"trd": true}` or `false` leaves that value unchanged
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-8** — A design command whose kind is off ends COMPLETE when its work is done, records the local path with an empty url, and raises no ISSUES line or STUCK about the missing link
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-10** — A design command whose kind is on, in a session with no Artifact tool, ends STUCK
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-11** — Each of the four design commands that publish accepts `--publish`, and the flag turns publishing on for that run
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-12** — `/sync-design` run with `--publish` hands the flag to the `/design-system` it chains, and does not hand it over when it was not given
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-13** — A canvas url already recorded for a design is still recorded after a run with publishing off
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-14** — Turning the kind on after one or more publishing-off runs updates the canvas already recorded, not a new one, and brings over the boards changed while publishing was off
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-15** — The docs and the command prompts say publishing is off unless asked for and say how to ask (`--publish`, or naming the kind `true` in the setting), and none still says publishing is on by default
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-16** — The changelog says publishing is off unless asked for, how to ask, and what changes for existing projects, including one whose setting is `true`
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs
- **FS-17** — The Jest, pytest and BATS suites pass
  - kind: evidence gap; cause: evidence missing; settled: regression unchecked
  - last reason: This regression pass captured no evidence: no exercise lane: the declarations reach no environment that covers this criterion. Tier 1 failed with no-artifact. Nothing seen shows the build misbehaving; whether this still holds after the last change is unchecked.
  - open in 1 of 2 runs

## The three outcomes

Pick exactly one. Each step is run by a person; the framework never runs `record-ruling` itself.

1. **Ship as is.** Everything open is shipped and filed as a defect issue.
   1. `node .claude/lib/verification-runs.js record-ruling --state-dir .trd-state/fix-publish-opt-in --outcome ship --by <who>`
   2. `/audit-build`

2. **Fix one named thing.** The named criterion is built; the rest are shipped and filed as defect issues.
   1. `node .claude/lib/verification-runs.js record-ruling --state-dir .trd-state/fix-publish-opt-in --outcome fix --criterion <id> --by <who>`
   2. `/amend "<the criterion in words>"`
   3. `/audit-build`

3. **Drop it.** Everything open is dropped from this feature and filed as a defect issue.
   1. `node .claude/lib/verification-runs.js record-ruling --state-dir .trd-state/fix-publish-opt-in --outcome drop --by <who>`
   2. `/audit-build`

## Recorded ruling

ship, by Forge PM (owner delegate), 2027-01-02T10:50:45.852Z
