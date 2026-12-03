# Functional Verification Report: phase-coverage-in-the-checkpoint

**Source PRD**: docs/TRD/phase-coverage-in-the-checkpoint.md § Intended Change
**Success definition**: .trd-state/phase-coverage-in-the-checkpoint/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 7 total — 7 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 7 of 7 proven — uncovered: none
**Must pass**: 7 of 7 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Calling `checkpoint(state, 1, {commit, review, coverage: {unit: 87.5, integration: 62, reason: null}})` leaves `state.checkpoints[0].coverage` equal to `{unit: 87.5, integration: 62, reason: null}`, alongside the record's existing `phase`, `commit`, `review` and `timestamp` | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs1.txt | 1 |
| FS-2 | The phase-gate (verify-app) agent's return schema requires a `coverage` object with `unit`, `integration` and `reason`: a gate return with no `coverage` is rejected; `unit`/`integration` are accepted as a number from 0 to 100 or `null` and rejected outside that range; `reason` is accepted as a string or `null` | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs2.txt | 1 |
| FS-3 | When the gate agent returns coverage figures, the phase workflow's result carries them unchanged as `gate.coverage` | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs34.txt | 1 |
| FS-4 | When the gate agent dies (returns nothing), the phase workflow's result carries `gate.coverage` = `{unit: null, integration: null, reason: "gate agent returned nothing"}` — not zeros and not an absent key | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs34.txt | 1 |
| FS-5 | `/implement-trd` §5.2 passes the phase workflow's `gate.coverage` into `checkpoint()` when it checkpoints a phase | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs5.txt | 1 |
| FS-6 | When the gate reports no figures — `{unit: null, integration: null, reason: "<text>"}`, or the dead-gate value of FS-4 — `checkpoint()` stores `unit` and `integration` as `null` (never `0`) with the reason text on the checkpoint record | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs6.txt | 1 |
| FS-7 | An `implement.json` written before this change — checkpoints with no `coverage` key — still loads, a new checkpoint can be added onto it, and the old checkpoints are left as they were (still with no `coverage` key; the file is never rewritten to add one) | .trd-state/phase-coverage-in-the-checkpoint/evidence/fs7.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

