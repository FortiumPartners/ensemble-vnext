VERDICT: proceed with these caveats: EVSN-T002, the one real model eval run, is still planned, not built yet -- the TRD defers it because it spends real model cost, so whether the installed claude CLI really reports cost, turns and model under stream-json is unproven; the 4 live-run claims in Could Not Verify stay open until it runs.

# Audit report: eval-results-in-sunstone-form

- Date: 2026-12-03
- Audited commit: 21ac3253755671cc78df5234aa6eb38625e432ec
- TRD: docs/TRD/eval-results-in-sunstone-form.md
- PRD: docs/plan/eval-results-in-sunstone-form.investigation.md
- Findings: 0 · applied: 0 · rejected: 0 · still unverified: 6 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/eval-results-in-sunstone-form.md    PRD: docs/plan/eval-results-in-sunstone-form.investigation.md

VERDICT: proceed with these caveats: EVSN-T002, the one real model eval run, is still planned, not built yet -- the TRD defers it because it spends real model cost, so whether the installed claude CLI really reports cost, turns and model under stream-json is unproven; the 4 live-run claims in Could Not Verify stay open until it runs.

Round 2 of at most 3, a re-audit. It checked the six missing tests from round 1 and every file changed since commit dfb56b23. It took no fresh sample of anything else. 27 requirements and 19 tasks indexed.

NO ACTION -- round 1's six missing tests now exist and the re-audit found each one proves its requirement: Sunstone's own coverage code run on our files (AMEND-003), form checks on what run-eval.js wrote from a stub run (AMEND-004), the run-eval.js timeout, session id, --runs, exit-code and baseline rules (AMEND-005), full-workflow kept in sessions.json (AMEND-006), the --remote command line (AMEND-007), and the integration coverage target (AMEND-008, measured by the phase gate). The changed files raised no finding. The 14 eval-framework test suites (321 tests) pass under npm run test:evals.

PLANNED, NOT BUILT YET
- EVSN-T002 [LIVE]: one real model eval run in a fixtures slot. The TRD's reason: it spends real model cost, and /implement-trd sets [LIVE] tasks aside unless --include-deferred is passed.

NOTICED OUTSIDE THIS RE-AUDIT'S SCOPE (recorded, not findings)
- A full-repo Jest run had 6 failing tests in 4 suites. The visible cause is a permission error (EPERM) copying to /tmp in packages/core/lib/design-criteria.test.js:19. This feature did not change that file. The other three suites were not traced.

FIXED THE CITATION
- TRD Could Not Verify: removed the claim that the coverage half of D4 is unproven. sunstone-conformance.test.js:180-215 now runs Sunstone's vendored computeCoverage on a staged tree (AMEND-003). Still listed there: the 4 live-run claims that wait on EVSN-T002, and everything outside this re-audit's scope.
