VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this defect has no PRD, only the brief, so the code was checked against this TRD only); no live run yet shows a real deriver following the new objectives rule (the live derive, criterion FS-11 in the success definition, has not run).

# Audit report: fix-no-prd-objectives-criteria

- Date: 2026-12-19
- Audited commit: 0304768843142e25c7cc05e08c953bd55e7e5829
- TRD: docs/TRD/fix-no-prd-objectives-criteria.md
- PRD: none
- Findings: 6 · applied: 3 · rejected: 0 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-no-prd-objectives-criteria.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this defect has no PRD, only the brief, so the code was checked against this TRD only); no live run yet shows a real deriver following the new objectives rule (the live derive, criterion FS-11 in the success definition, has not run).

Coverage of this audit: 5 of 5 verifiers reported. 14 requirements and 4 tasks were indexed. Validation against product requirements was not checked because there is no PRD.

TRACEABILITY GAPS — built, but no test proves it works
- Whether the deriver actually follows the new rule has not been tested in a live run. When there is no PRD, the agent that writes the success definition (the deriver) is now told to give every objective a criterion or an "untestable" note, to cite unmarked objectives, and to leave their `Must pass` cell blank. The prompt and contract text that tells it this is in place, and the new prose test (packages/core/commands/no-prd-objectives-prose.test.js) checks that text. But no live derive has run: implement.json shows `functional_verification.runs` is empty, and `.trd-state/fix-no-prd-objectives-criteria/` has no `evidence/` folder. So the behaviour side of O1–O3 is still unproven: the deriver gets every objective in two lists (O1), every objective ends with a criterion or a note (O2), and must-pass marks keep their meaning (O3). Tasks FIX-001 to FIX-003 cover these objectives, so this goes to /implement-trd --reconcile, where the verification run needs to run FS-11 in the `fixtures` environment.

FIXED THE CITATION (in docs/TRD/fix-no-prd-objectives-criteria.md)
- FIX-001 Careful note and the Expected section: the bare `functional-verification.test.js` now reads `packages/core/contracts/functional-verification.test.js`. The test is there, and its line 254 is the D3 isolation-exception test. No file exists at `packages/core/commands/`.
- FIX-002 Careful note: `verify-command-surface.test.js:1866` is now `:1867`, which is where the `/id and text only/` assertion is. Line 1866 is the test's title line.

REJECTED THESE FINDINGS
- None.

NO ACTION
- All 21 other cited paths and quoted phrases resolve in this repository.
- The change stays within stack.md and constitution.md: it is only Markdown, a Jest test and docs, with no new technology and no changes to hooks or commit behaviour.
- The old sentence "verification then behaves as it does today" has been removed from plan.md and trd-authoring.md and their copies, as FIX-004 required. It still appears in docs/TRD/block-only-on-material-failures.md:85, but that is a different feature's TRD and outside this one's scope. Nothing to do here.
- The 4 Jest suites named in the TRD, plus packages/core/contracts/functional-verification.test.js, pass: 1,120 and 46 tests.

Could Not Verify, rewritten in the TRD, now has 3 entries:
- the live derive (FS-11), until a verification run exercises it;
- the missing PRD, so the build was never validated against the brief;
- the unmeasured figure of 11% of open findings across 101 stalled verifications, which this audit did not re-measure.
