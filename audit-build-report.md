VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the case where a review's TRD cannot be found is built but no test proves it is left out with its reason (objective O5)

# Audit report: review-wall-time-cohort

- Date: 2026-12-03
- Audited commit: 6b136f78f614aaea10f46195feab28be988da869
- TRD: docs/TRD/review-wall-time-cohort.md
- PRD: none
- Findings: 4 · applied: 2 · rejected: 1 · still unverified: 6 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/review-wall-time-cohort.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the case where a review's TRD cannot be found is built but no test proves it is left out with its reason (objective O5)

Audit coverage: all 5 verifiers reported. 15 requirements and 4 tasks indexed. No PRD was supplied, so the build was never checked against product requirements. The audit only checked that the code matches the TRD.

TRACEABILITY GAPS — implemented, no test proving it
- Objective O5 says a review whose TRD cannot be found is left out, never guessed. The code does this: `trdTaskCount` returns one of four reasons (no TRD, more than one TRD, TRD unreadable, TRD lists no tasks), and `assemble()` puts the review into `excluded` (packages/core/scripts/review-cohort.js:81-96, 136-141). But the temp-repo fixture gives every feature a TRD, so none of these branches runs in packages/core/scripts/review-cohort.test.js. TRD-003 covers this, so it goes to /implement-trd --reconcile.

FIXED THE CITATION
- TRD-004's acceptance criteria require the baseline's build command and its row and exclusion counts to be recorded in the TRD's Could Not Verify. They were only in docs/reference/hooks.md. I re-ran `review-cohort.js baseline --before 2026-12-03T16:00:00Z` and it reproduced the committed file exactly: same `runs` and `metrics`, 71 rows on 38 PRs, 0 excluded. I then recorded the command and counts in that section. The requirement is unchanged; this only adds a record of what the build produced.

REJECTED THESE FINDINGS
- The citation finding on TRD-001 (two Sunstone paths "do not exist"): the TRD names them as paths in Sunstone-Partners/ensemble at c9a147fe (docs/TRD/review-wall-time-cohort.md:181, :191), not in this repository. The vendored copies exist in test/fixtures/sunstone/capture/inputs/, and their SHA-256 hashes match the TRD's pins (a509223d…, 93e8b553…).

NO ACTION
- The other 13 indexed requirements are implemented, tested and traced to the owner's instructions. The three suites pass: 50 tests.

Could Not Verify, rewritten in docs/TRD/review-wall-time-cohort.md (the only file changed):
- added: no PRD exists
- added: the baseline's build command and counts, and the audit's rebuild of it
- added: the vendored Sunstone inputs were not re-compared against a fresh clone
- kept: tier meaning (an owner call), the different measuring windows, and that there are no real current review runs yet

NEXT
1. Add tests for the TRD-not-found cases:
```
/implement-trd docs/TRD/review-wall-time-cohort.md --reconcile
```
