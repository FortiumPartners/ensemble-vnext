VERDICT: proceed with these caveats: planned, not built yet: BEADS-T002 (the live end-to-end run against real `br` 0.6.0 and Sunstone's consumers) -- it needs `br` 0.6.0 and a working Rust toolchain, and this machine has neither (PRD R3); B005's files (create-trd.md, plan.md, trd-authoring.md, create-trd.js) have no test checking that the .claude/ copies match their sources; every `br`-facing test runs against the project's own stub, so its assumptions about real `br` output are unproven; the owner still has to decide whether `br` goes in stack.md (PRD OQ-13)

# Audit report: optional-beads-tracking

- Date: 2026-12-03
- Audited commit: 8d6dd344d686a6a3e094053539a4fcaec192ff74
- TRD: docs/TRD/optional-beads-tracking.md
- PRD: docs/PRD/optional-beads-tracking.md
- Findings: 9 · applied: 1 · rejected: 3 · still unverified: 9 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/optional-beads-tracking.md    PRD: docs/PRD/optional-beads-tracking.md

VERDICT: proceed with these caveats: planned, not built yet: BEADS-T002 (the live end-to-end run against real `br` 0.6.0 and Sunstone's consumers) -- it needs `br` 0.6.0 and a working Rust toolchain, and this machine has neither (PRD R3); B005's files (create-trd.md, plan.md, trd-authoring.md, create-trd.js) have no test checking that the .claude/ copies match their sources; every `br`-facing test runs against the project's own stub, so its assumptions about real `br` output are unproven; the owner still has to decide whether `br` goes in stack.md (PRD OQ-13)

Coverage: all 5 verifiers reported. PRD supplied. 47 requirements and 9 tasks indexed. 8 of the 9 tasks (P001, B001-B006, T001) are built and match their rows.

TRACEABILITY GAPS
- No test checks that the vendored copies of BEADS-B005's files match their sources (AC-N3). Today they are byte-identical: I ran cmp on create-trd.md, plan.md, trd-authoring.md and create-trd.js. But create-trd-beads-prose.test.js has no equality check, and the shared mirror test (test/integration/tests/runtime-integrity.test.sh:63) lists another TRD's files only. B005's acceptance asks for this test, so it chains to /implement-trd --reconcile.

UNTESTED-IN-PRACTICE
- The listing, idempotent re-run, label backfill and blocker-order tests (AC-F2.1, plus the B003/B004 suites) prove the code matches test/helpers/br-stub.js, not `br`. The stub's own header says the list output's `labels`/`status` fields are unverified. The proof is BEADS-T002's second run, which is deferred. Recorded here; nothing to build.

PLANNED, NOT BUILT YET
- BEADS-T002 [LIVE]: needs `br` 0.6.0 and a working Rust toolchain, and neither exists on this machine as of 2026-12-02 (PRD R3). It is the only live proof for AC-F2.10, AC-F3.1-3.3, AC-F3.5, AC-F4.4, AC-F4.5, AC-F7.2 (Sunstone's estimate-actual and trd-cli status over a real store), AC-F7.3 (consumers run from a fresh read-only clone at c9a147fe), AC-F7.4 (workstream-status) and AC-N2. Run it on a machine that has `br`.

REJECTED THESE FINDINGS
- The fix-citation finding on "docs/TRD/two-phase-four-task.md" was wrong. TRD line 752 names that as the destination inside the fixtures slot, "copied from test/fixtures/beads/". The source exists at test/fixtures/beads/two-phase-four-task.md (git ls-files). No edit made.
- The finding that the install command is untested in the docs (AC-F6.2) was wrong. The PRD's method for it is "Manual / doc test", and I confirmed the command is in docs/reference/hooks.md:534, hooks.manifest.json:73, and init-project.md:589 / rebase-project.md:256. The latter two are generated from the manifest and guarded by generate-hooks-artifacts.sh --check.
- The finding that `br` missing from stack.md is a MISMATCH (BEADS-T001/D8) was wrong as classified. The code does what the PRD requires. The PRD deliberately leaves stack.md alone (NG17, OQ-13, OWNER-CALL 2026-12-02) because stack.md is owner-governed, so no implement task can or should change it. It is passed on as a question for the owner, not as work.

NO ACTION
- The other indexed requirements are implemented and tested, or are covered by the items above.

Could Not Verify in docs/TRD/optional-beads-tracking.md was rewritten. It keeps 9 rows that no test here could settle: real `br` 0.6.0 behaviour, the lock wait against the hook's 5 s timeout, `.meta.json` timing, false late closes, the Sunstone consumers that were not read, and `cargo install`. Each row is marked out of scope because this machine has no `br` and does not run Sunstone's consumers.
