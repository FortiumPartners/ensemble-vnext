VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no live run has used the current step-file wording, so the must-pass live proof (O4) is out of date; the hand-off test keeps a stored list instead of the short list of reasoned exceptions that AMEND-002 asks for, and the owner has not ruled on that

# Audit report: step-file-read-before-step

- Date: 2026-12-22
- Audited commit: 42db4e8c61e66e760af243720be372b76230f07d
- TRD: docs/TRD/step-file-read-before-step.md
- PRD: none
- Findings: 7 · applied: 1 · rejected: 2 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/step-file-read-before-step.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no live run has used the current step-file wording, so the must-pass live proof (O4) is out of date; the hand-off test keeps a stored list instead of the short list of reasoned exceptions that AMEND-002 asks for, and the owner has not ruled on that

## STATE

Round 2 of at most 3. No code defects. One test gap (the live proof is out of date) goes to a fix run (`/implement-trd --reconcile`), with no further audit round after it.

This was a limited re-audit: it checked the first audit's defects and the files changed since commit 059d9a10, with 5 of 5 verifiers reporting. It took no fresh sample of the other requirements. With no PRD, validation against product requirements is UNCHECKED.

UNTESTED-IN-PRACTICE
- **The live proof predates the final wording (objective O4, task FIX-003).** The last 6 live runs of `/implement-trd` read all 14 step files in order, but they used the files as of commit 059d9a10. Commits 4b933d09 and 42db4e8c then reworded a few lines in 6 of those files: preflight, environment, review/audit, both verification files and completion. No misbehaviour was seen. It still matters because order has changed with wording before: 11 of the 12 earlier runs, on earlier wordings, fail today's stricter order check. Chains to /implement-trd --reconcile: run plain `/implement-trd` 3 more times on the current files.

MISMATCH, for the owner to decide
- **The hand-off test is not built the way its task says (AMEND-002).** The task asks that every reference to another step without a file name fail, apart from a short exception list with reasons. The test instead accepts a stored list of 471 references (311 different sentences) with no reasons, and fails when a sentence is added, swapped or removed. The later task AMEND-005 told the builder to keep the stored list. That choice is recorded as an OWNER-CALL (made on the owner's behalf, for later review), not as the owner's approval. Either accept it and reword AMEND-002, or ask for the strict test.
- Three known pointers stay on that list: two in `implement-trd.md` ("see Step 1.2", "see §4.2") and one in `create-trd.md` ("see Design input"). They are cross-references, not step-to-step hand-offs. I searched the list for hand-off wording and found no real hand-off without a file, but did not read every sentence.

FIXED THE CITATION
- The TRD's Could Not Verify section said the last 6 live runs used the final wording. It now says which commit they used and what changed after. The section also gained two entries: the stored list was not read in full, and this audit's scope was limited.

REJECTED THESE FINDINGS
- None rejected outright. Two details in the AMEND-002 finding were wrong: the list holds 471 references, not 174 (`test/helpers/step-boundary-baseline.json`), and the third file-less pointer is in `create-trd.md`, not `verify-build.md`.

NO ACTION
- The first audit's named file-less hand-offs now name their files (AMEND-003, AMEND-004), and tests pin them.
- The hand-off test now catches both sentences that slipped past it before (AMEND-005).
- The live-run checker now has an order check for all 14 files, including the stuck-and-errors file and each early step's own first action (AMEND-006, AMEND-007).
- The two test suites for this fix pass (204 tests), and every `packages/core/contracts` file matches its `.claude` copy.

## DECISIONS

- Rerun scope: targeted. Round 1 never passed, so there is no passing commit to measure from; the changes since its audited commit 059d9a10 are a few readable step files, tests and the TRD, so only round 1's defects and those files were checked.

## ISSUES

- Yours to decide: whether the hand-off test's stored list is acceptable (and AMEND-002 reworded) or the strict test should be built.
- No PRD exists, so validation against product requirements was not checked.

## NEXT

The fix run has run; see below.

## After the audit: the fix run (not re-audited)

STATE
- The live proof is now current: 3 of 3 plain `/implement-trd` runs on the final wording (commit 97feeb57) read all 14 step files, none late. In one, the environment step's marker action never happened, so that file's order was not checked. This closes the verdict's second caveat.
- The fix run's code review found 10 problems, fixed 7 (commit b767843c) and recorded 2 as open (below); 1 cosmetic one was left.
- Runs on the reviewed wording: 2 of 3 passed; 1 read the verification step file after the run-limit check. The verification intro now orders the read first (commit 97feeb57), pinned by a test. That last edit was not code-reviewed.
- Phase gate on the final code: Jest and pytest passed, no failures. BATS was run by the review only, before the last edit (257 of 257 shell tests).
- All 11 tasks built. Closed by audit.
