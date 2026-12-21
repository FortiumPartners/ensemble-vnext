VERDICT: proceed with these caveats: no test pins the credential rule (S-1, requirement SR2) to the core verification contract that every role reads; no test pins each verification-contract rule to the file its role reads (O3, the functional-verification half); O15 (peak input tokens per agent type) is built and tested, but its only source is an adversarial review that is not recorded in the repo, so it needs the owner's confirmation; no live session has yet run a Debug pass, so only the harness test proves the Debug prompt passes its files by path.

# Audit report: pass-briefs-and-contracts-by-path

- Date: 2026-12-21
- Audited commit: 5cad7240eadf191d4f6ed40a24eed8a58594f289
- TRD: docs/TRD/pass-briefs-and-contracts-by-path.md
- PRD: docs/plan/pass-briefs-and-contracts-by-path.investigation.md
- Findings: 3 · applied: 4 · rejected: 0 · still unverified: 2 · verifiers reporting: 5/5

VERDICT: proceed with these caveats: no test pins the credential rule (S-1, requirement SR2) to the core verification contract that every role reads; no test pins each verification-contract rule to the file its role reads (O3, the functional-verification half); O15 (peak input tokens per agent type) is built and tested, but its only source is an adversarial review that is not recorded in the repo, so it needs the owner's confirmation; no live session has yet run a Debug pass, so only the harness test proves the Debug prompt passes its files by path.

Coverage of this audit: 5 of 5 verifiers reported. Source: docs/plan/pass-briefs-and-contracts-by-path.investigation.md. 20 requirements and 12 tasks indexed.

TRACEABILITY GAPS — built, but no test proves it
- The credential rule sits in the core file (SR2). S-1 is at packages/core/contracts/functional-verification.md:101, as the TRD's §3.1 row 16 requires. But the test at functional-verification.test.js:154-157 reads `coreText`, which is the core joined with all four role files. It would still pass if S-1 moved into the debug file. No task lists SR2 under Serves, so it is recorded and reported here, not closed. Choosing which task covers it is a design decision this command does not make.
- Each verification-contract rule sits in the file its role reads (O3). Today every rule is in the right file. The tests only check that each of the 19 old headings appears exactly once across the five files, and the S-3 position test also runs on the joined text. The task-delegation half is already pinned file by file: task-delegation.test.js checks which elements are in task-implementer.md and which are absent from the orchestrator file. So the finding is narrowed to functional-verification. BYPATH-B006 serves O3, so this goes to /implement-trd --reconcile.

OWNER QUESTION
- O15. The code is done: token-usage.js `--starts` has tests, and the before and after figures are in section 3 of the measurements doc. The open point is that its source, "adversarial review of this TRD, decision 3", is not recorded anywhere in the repo. This stays as a Could Not Verify row for the owner.

REJECTED THESE FINDINGS
- None.

COULD NOT VERIFY: rewritten in docs/TRD/pass-briefs-and-contracts-by-path.md
- 5 of the 6 carried rows were checked and removed:
  - The 16 test files that read the contracts pass (1,791 tests).
  - A scaffolded project has no packages/ folder.
  - record-ref.js `selectFolder` already includes briefs/ and owner-rulings.md when it saves run records.
  - verify-build.md is 77,439 bytes, under its 77,496 ceiling.
  - After a trial merge with main, which now includes PR #288, implement-trd.md is 19,962 bytes, under its 20,000 ceiling.
- Still open: the O15 row, and one new row for the live Debug pass described in the verdict.

NO ACTION — 16 of the 20 requirements are built, tested and sourced. Not counted there: SR2, O3, O15, and O12. O12 is the 60% unit-coverage floor; the phase gate's measured figure decides it.

NEXT
1. Run /implement-trd --reconcile to add the per-file placement test for O3.
```
/implement-trd --reconcile docs/TRD/pass-briefs-and-contracts-by-path.md
```
2. Owner: decide whether a task covers SR2 (most naturally BYPATH-B006), and confirm or strike O15.
