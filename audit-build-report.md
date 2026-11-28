VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no automated test proves that the browser tests never skip when CI is set (O2), or that only the "Executable doesn't exist" error counts as a missing browser (O1); one permission-denied test in status.test.js passes whether or not the read fails; the CI run on the PR and on main is not yet known

# Audit report: fix-jest-battery-red-on-clean-main

- Date: 2026-11-28
- Audited commit: 0cae2bf0c5aeca02d9c8a7f518ec18a118cfaf45
- TRD: docs/TRD/fix-jest-battery-red-on-clean-main.md
- PRD: none
- Findings: 3 · applied: 1 · rejected: 0 · still unverified: 2 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-jest-battery-red-on-clean-main.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no automated test proves that the browser tests never skip when CI is set (O2), or that only the "Executable doesn't exist" error counts as a missing browser (O1); one permission-denied test in status.test.js passes whether or not the read fails; the CI run on the PR and on main is not yet known

Audit coverage: all 5 verifiers reported. 8 requirements and 2 tasks were indexed. No PRD exists for this defect, so the delivered code was checked against the TRD only (traceability and verification). Validation against product requirements was not checked.

TRACEABILITY GAPS — implemented, no test proving it
- The rule that a missing Chromium never skips when CI is set (O2, FIX-002 acceptance (b)), and the CI-unset rule that only the "Executable doesn't exist" launch error counts as missing (O1, acceptance (a)). Both are built in /private/tmp/ensemble-vnext-feature-10-fix-jest-battery-red-on-clean-main/packages/core/lib/__fixtures__/chromium.js lines 18-30. I re-ran the grep myself: only the helper, the three design test files and the TRD mention `chromiumMissing`, and no test calls it with CI set. A regression would let a runner whose browser install failed (those ci.yml steps are continue-on-error) skip the browser tests and stay green. The behaviour is correct today; manual runs gave CI unset 56 passed / 32 skipped, CI=1 56 passed / 32 failed. FIX-002 covers this, so it goes to /implement-trd --reconcile.

UNTESTED-IN-PRACTICE
- The test "should handle unreadable directory in findImplementFiles" in packages/core/hooks/status.test.js (FIX-001) makes an EMPTY .trd-state unreadable and expects []. A readable empty folder also returns [], so the test passes whether or not the read fails. It hides no defect: findImplementFiles in status.js (lines 106-123) catches the error and returns the empty list. The gap was carried over unchanged from the mock-fs version. The fix is to put a subfolder holding implement.json inside before the chmod. FIX-001 covers it, so it goes to /implement-trd --reconcile.

REJECTED THESE FINDINGS
- none. I re-opened chromium.js, status.test.js and status.js, and both code findings hold.

NO ACTION
- The other 6 indexed requirements: implemented, tested, and traced to the brief.

Could Not Verify section rewritten in /private/tmp/ensemble-vnext-feature-10-fix-jest-battery-red-on-clean-main/docs/TRD/fix-jest-battery-red-on-clean-main.md. It keeps the CI-run row, which is unknown until the push and merge, and adds a row saying product-requirement validation was not checked because there is no PRD. No other TRD text changed.
