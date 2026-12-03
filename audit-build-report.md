VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (the TRD comes from a brief, not a PRD, so nothing checked it against product requirements); a live Forge setup run was never exercised (only the recorded payload and the prompt text prove it); this was a limited re-audit, so code unchanged since d2ef6ed8 rests on the previous round alone

# Audit report: fix-setup-check-served-checkout

- Date: 2026-12-03
- Audited commit: 725d337a3fc1bad83203de6d2b087590eb7a90d0
- TRD: docs/TRD/fix-setup-check-served-checkout.md
- PRD: none
- Findings: 1 · applied: 1 · rejected: 0 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-setup-check-served-checkout.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (the TRD comes from a brief, not a PRD, so nothing checked it against product requirements); a live Forge setup run was never exercised (only the recorded payload and the prompt text prove it); this was a limited re-audit, so code unchanged since d2ef6ed8 rests on the previous round alone

REJECTED THESE FINDINGS
none. The only finding was the no-PRD caveat (NO-PRD), and it is carried in the verdict, not treated as a gap.

NO ACTION — implemented, tested, sourced
Both defects from the previous round are fixed and tested. I reopened the files myself to check:
- The wrong-checkout defect (AMEND-001): a `servedFrom` naming the wrong checkout used to read `matches`. In packages/core/lib/functional-verification.js, `decideSetup` now computes `others` once, and ancestry is honoured only when `declaredServed` holds (no listener sits in a third checkout). The test for the different path now asserts the pre-fix result: `differs` plus `other-checkout`, 2 problems, and the "rebuild or restart" fix. There are new cases for "declared listener plus a third-checkout listener" and for a holder check that does not apply.
- The untested step-7 prose (AMEND-002): packages/core/commands/verify-command-surface.test.js:2166 now checks that the §8.1a step-7 `servedFrom` text is copied, never inferred, and is `""` when the owner wrote none.
- The `.claude/` copies of all three runtime files are byte-identical to `packages/core`.
- The targeted `decideSetup` and §8.1a tests pass: 81 passed, 0 failed.

COULD NOT VERIFY (rewritten in docs/TRD/fix-setup-check-served-checkout.md)
- The section was rewritten to describe this re-audit. Its scope line said 18 requirements and 3 tasks, which were the previous round's figures.
- Both fixes are recorded as confirmed.
- Kept: the live Forge run that was not done, and the missing product-fidelity check (no PRD).
- Added: code unchanged since d2ef6ed8 was not re-read in this round.

Coverage of this audit: 5/5 verifiers reported. 4 requirements and 5 tasks were indexed. No PRD was supplied, so validation is UNCHECKED.