VERDICT: proceed with these caveats: planned, not built yet: the live headless proof (LCE-T002) -- the TRD sets it aside until the owner answers OQ-1, which asks how the live run gets a trust record in ~/.ensemble/trusted-hooks.json; no test stops the vendored .claude/hooks/router.py from drifting away from the package copy; no test pins the raised 60 s hook timeouts; the group-kill test is timing-sensitive and unproven on Linux; .claude/rules/constitution.md:139 is stale and needs the owner's edit

# Audit report: command-lifecycle-events-in-sunstone-form

- Date: 2026-12-03
- Audited commit: 0e2891da827f5b87ff2c794ae4403666ccc622cf
- TRD: docs/TRD/command-lifecycle-events-in-sunstone-form.md
- PRD: docs/plan/command-lifecycle-events-in-sunstone-form.investigation.md
- Findings: 4 · applied: 5 · rejected: 1 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/command-lifecycle-events-in-sunstone-form.md    PRD: docs/plan/command-lifecycle-events-in-sunstone-form.investigation.md

VERDICT: proceed with these caveats: planned, not built yet: the live headless proof (LCE-T002) -- the TRD sets it aside until the owner answers OQ-1, which asks how the live run gets a trust record in ~/.ensemble/trusted-hooks.json; no test stops the vendored .claude/hooks/router.py from drifting away from the package copy; no test pins the raised 60 s hook timeouts; the group-kill test is timing-sensitive and unproven on Linux; .claude/rules/constitution.md:139 is stale and needs the owner's edit

Coverage of this audit: all 5 verifiers reported, the source investigation was supplied, and 19 requirements and 7 tasks were indexed.

TRACEABILITY GAPS
- Nothing keeps the vendored router copy identical (finding NFR-SYNC-1, task LCE-B003 criterion e). The copy is identical today (`cmp` is silent). But no test asserts it: router.py is missing from the drift list in test/integration/tests/runtime-integrity.test.sh, while sunstone-lifecycle.js and command-log.js each have a byte-identity test. A task covers it, so this goes to /implement-trd --reconcile.
- Nothing pins the 60 s timeouts (LCE-P001). These are the router's UserPromptSubmit timeout and command-log.js's SessionEnd and Stop timeouts, and they are what lets the 45 s handler budget finish. The manifest and .claude/settings.json both say 60. The only timeout-60 assertion in the repo is for notify.sh (test/integration/hooks/notify-hook.test.sh:427), and `generate-hooks-artifacts.sh --check` only proves the two files agree with each other. A task covers it, so this goes to /implement-trd --reconcile.

UNTESTED-IN-PRACTICE
- The grandchild-kill test is flaky (LCE-B001 criterion e; this audit's own run, not one of the verifiers' findings). When run beside the seam suite it failed 1 time in 3, with ENOENT on the pid file: the 200 ms timeout killed the handler before it wrote its pid. Run alone it passed 3 of 3. The flake says nothing about whether the kill works, but it will flake in CI. It goes to /implement-trd --reconcile (the test should wait for the pid file).

PLANNED, NOT BUILT YET
- The live headless proof (LCE-T002) is deferred. It is the only check that the session id seen by notify-complete.sh matches the Stop payload's, and that Claude Code shows the Stop hook's systemMessage. The TRD sets it aside under OQ-1: a temporary HOME logs the session out, and tests must never write the real trust store. It stays open in Could Not Verify.

REJECTED THESE FINDINGS
- I rejected the stale constitution line as a MISMATCH, though the line is stale. The delivered code does what the TRD requires, and command-log.js has been on SessionEnd since the run log (#242), before this feature. The TRD deliberately gives no task the job of editing the owner-governed .claude/rules/constitution.md. The shipped templates are already corrected (packages/core/templates/constitution.md.template:170-171, CLAUDE.md.template:132), so /implement-trd --reconcile has nothing it may change. The owner needs to edit constitution.md:139-144, and that stays open as a row in Could Not Verify.

NO ACTION
- I counted 15 of 19 requirements as implemented, tested and traced to a source. The trust-store port is now confirmed: test (b) in lifecycle.seam.test.js passes, so I removed its Could Not Verify row.

TRD edits: only the ## Could Not Verify section of docs/TRD/command-lifecycle-events-in-sunstone-form.md was rewritten. It now has three open rows (the live session-id check, the group kill on Linux, the owner's constitution edit), each saying why this audit could not settle it.
