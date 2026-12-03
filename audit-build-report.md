VERDICT: do not proceed until the different-path case of the served-checkout rule (FIX-001, criterion c) is settled: either the code is changed so ancestry does not turn the build to `matches` when the declared checkout is wrong, or the owner rewords criterion (c). Caveats besides that: no source supplied — fidelity and omission unchecked; the step-7 `servedFrom` prose in /implement-trd has no test pinning it; no live Forge run was done (Could Not Verify).

# Audit report: fix-setup-check-served-checkout

- Date: 2026-12-03
- Audited commit: d2ef6ed8af9919e4a99431697aa4153e405100ae
- TRD: docs/TRD/fix-setup-check-served-checkout.md
- PRD: none
- Findings: 3 · applied: 1 · rejected: 0 · still unverified: 2 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-setup-check-served-checkout.md    PRD: none

VERDICT: do not proceed until the different-path case of the served-checkout rule (FIX-001, criterion c) is settled: either the code is changed so ancestry does not turn the build to `matches` when the declared checkout is wrong, or the owner rewords criterion (c). Caveats besides that: no source supplied — fidelity and omission unchecked; the step-7 `servedFrom` prose in /implement-trd has no test pinning it; no live Forge run was done (Could Not Verify).

Coverage: 5 of 5 verifiers reported. 18 requirements and 3 tasks indexed. No PRD was supplied, so checking the build against product requirements did not happen; only the TRD-to-code tracing was checked.

MISMATCH
- Wrong declared checkout plus a reported ancestry exit 0 (FIX-001 criterion c). The criterion says that setting `servedFrom` to a different path gives "exactly the pre-fix result (ancestry ignored)", meaning `differs` + `other-checkout` with two problems. The code ignores ancestry only when `servedFrom` is empty (packages/core/lib/functional-verification.js lines 739-743). I re-ran it on the Forge payload with `servedFrom: "/somewhere/else"` and got `build: matches`, `holder: other-checkout`, 1 problem, `setup-failure`. The action is still the safe one, but the build reading is not what (c) requires. The test "servedFrom set to a different path" (functional-verification.test.js ~4477) checks only holder and action, so it does not catch this. A pure function cannot tell that a declared path is wrong. In a real run, the agent's `git -C /somewhere/else merge-base` would exit 128, which already gives `differs`. So the fix may be to reword (c), which is the owner's call. This goes to /implement-trd --reconcile, where the FIX-001 implementer can tighten the code and the test, or escalate the wording.

TRACEABILITY GAPS
- The step-7 `servedFrom` prose (FIX-003 criterion a): the entry shape, "copied, never inferred", and `""` when none. It is implemented in packages/core/commands/implement-trd.md ~2158-2175 and in its .claude copy, which I checked is byte-identical. But no test pins it: verify-command-surface.test.js:2160 matches only the step-7 heading. FIX-003 covers it, so this goes to /implement-trd --reconcile.

REJECTED THESE FINDINGS
- none

NO ACTION
- 16 of 18 indexed requirements are implemented and tested. This includes O1-O4's other criteria, the workflow validation and the prompt tests (verify-functional.test.js 3158-3256), and the three .claude runtime copies, all of which I checked match packages/core.

Could Not Verify (rewritten in the TRD): the live Forge run is still unchecked, and product fidelity was not checked because there is no PRD.

DECISIONS
- I did not change the wording of criterion (c). It states a requirement, so changing it is the owner's decision.

NEXT
1. Run /implement-trd --reconcile on this TRD to settle the different-path case and add a prose test for step 7.
```
/implement-trd docs/TRD/fix-setup-check-served-checkout.md --reconcile
```