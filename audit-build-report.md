VERDICT: proceed with these caveats: planned, not built yet: CRSPLIT-T001 (the live run of both commands with their output put through /audit-trd and /audit-prd) -- [LIVE]-tagged: it needs headless model sessions in the fixtures environment and live /audit-trd and /audit-prd runs, and /implement-trd sets [LIVE] tasks aside unless run with --include-deferred. Until it runs, the must-pass objective O8 (each command's output is accepted by the TRD parser and by the existing audits) has no proof; three claims in Could Not Verify stay open (two outside this refactor's scope, one needing a live session)

# Audit report: split-create-trd-and-create-prd

- Date: 2026-12-21
- Audited commit: 0e6720bd346c0bbb73f3f5cf65ef023af6ee638d
- TRD: docs/TRD/split-create-trd-and-create-prd.md
- PRD: docs/plan/split-create-trd-and-create-prd.investigation.md
- Findings: 7 · applied: 2 · rejected: 1 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/split-create-trd-and-create-prd.md    PRD: docs/plan/split-create-trd-and-create-prd.investigation.md

VERDICT: proceed with these caveats: planned, not built yet: CRSPLIT-T001 (the live run of both commands with their output put through /audit-trd and /audit-prd) -- [LIVE]-tagged: it needs headless model sessions in the fixtures environment and live /audit-trd and /audit-prd runs, and /implement-trd sets [LIVE] tasks aside unless run with --include-deferred. Until it runs, the must-pass objective O8 (each command's output is accepted by the TRD parser and by the existing audits) has no proof; three claims in Could Not Verify stay open (two outside this refactor's scope, one needing a live session)

Audit coverage: 5 of 5 verifiers reported, the investigation document was supplied as the PRD, and 12 requirements and 8 tasks were indexed.

PLANNED, NOT BUILT YET
- O8: nothing yet shows that a headless run of each split command gives a document the parser and the audits accept. Three findings say this (traceability, verification and validation), and all three are accepted. The static checks are built: trd-run.sh calls parseTrd() and requires at least one task, and both scenarios check which step files the lead read. Both scenarios skip cleanly when the claude CLI is absent. But neither scenario has run with a model, and there is no folder at .trd-state/split-create-trd-and-create-prd/evidence/. The only task that covers this is CRSPLIT-T001, which the TRD defers for the reason in the verdict, and implement.json shows it as pending. The other seven tasks are done.
- The evidence paths CRSPLIT-T001 names (evidence/live/CRSPLIT-T001/ and live-manifest.jsonl) do not exist yet. They are files that task will write, not a broken reference.

REJECTED THESE FINDINGS
- "docs/PRD/smoke-csv.md has no source." Wrong: the TRD calls it trd-run's own fixture PRD, and test/smoke/scenarios/trd-run.sh line 74 writes it into the scaffolded project, which line 94 then passes to /create-trd. It is a runtime file in that project, as the TRD says, not a missing repository file.

NO ACTION
- All other references resolve: file paths, and the 17 task, decision and open-question ids.
- Every file on the branch uses the declared stack (Markdown, JavaScript, shell, JSON). No dependency changed, the test code has no unsafe shell calls, and no executable code was added to prompts.
- I checked these myself. Both command files are under the 20,000-byte limit (create-trd.md 19,862, create-prd.md 15,335). The split, size, command-surface and workflow suites pass (779 tests in 6 suites), and so do the six create-trd prose and wording suites (155 tests). The only JavaScript changed is test files, so the 60% unit-coverage floor (O11) does not apply.

Could Not Verify, rewritten: I removed four rows this audit confirmed. Both cores are under the size limit. No test outside packages/core/commands reads create-prd.md's text. The re-pointed prose tests pass, so the risk that a test's text search finds a step file before the core (TR2) did not happen. And fix-always-loaded-context did merge (2cbbf26b), which both inventories record. Three rows remain:
- authoring.md:91 may describe a verifier return contract that nothing uses any more. This is out of scope, and the row's line number is updated from 84.
- The stale sentence "Grounding still runs inside create", which moved word for word. Out of scope.
- The prd-run session-fidelity dispatch, which needs a live session (CRSPLIT-T001).

NEXT
1. Run the deferred live task once you can give it headless sessions in the fixtures environment:
```
/implement-trd docs/TRD/split-create-trd-and-create-prd.md --resume --include-deferred
```
