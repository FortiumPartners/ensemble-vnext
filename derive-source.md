## Reproduction

### Steps
1. Run `/plan --implement` on a documentation-only change (2026-11-21, feature "Document the graded merge and tell Storybook", commit aa802d8b).
2. Run `/audit-build`, then `/close-feature`.

### Actual
- That run's transcript shows no `plan-weight` or `fix-plan` call. It edited the two docs files itself, committed, wrote no TRD and no `.trd-state/<slug>/`, and ended COMMAND COMPLETE, saying it "wrote this as a light TRD in my head only" and "`--implement` was honoured by doing the edits directly". [read]
- `/audit-build` and `/close-feature` then ended STUCK: nothing named a TRD. [read]
- `plan({weight:"trivial", route:"plan", implement:true, slug:"no-such-trd"})` returns `chain: true, chainSkill: "implement-trd"` with no such file on disk. [ran 2026-11-28]

### Expected
`/plan` always leaves a record that can be closed.

**Root cause**: two parts.
1. [read, 2026-11-21 transcript] The mechanism that was hit: the run never reached Step 7. Nothing in the prose says `/plan` may not do the edits itself, and the weight table's "a light TRD, straight to implement" reads as licence to do so.
2. [ran] A gap behind it: `plan()` does not check that the TRD exists. In the Step 7 flow the only thing that stops a missing TRD today is `check-never-unattended`, which returns `invalid` (`cannot read TRD ...`), so the run ends COMMAND COMPLETE with a false reason ("the never-unattended list could not be read") and names a TRD that does not exist.
