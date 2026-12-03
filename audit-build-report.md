VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this TRD has no PRD; it was planned from item 4 of docs/plans/sunstone-metrics/roadmap.md, so the code was checked only against the TRD); the requirement that a full Jest and BATS run leaves no `.ensemble/` folder at the repository root (O6) holds today, but nothing repeats that check

# Audit report: sunstone-mode-switch-and-conformance-kit

- Date: 2026-12-02
- Audited commit: ee02e9daeab356b96dbf735c136c0cc858a9044a
- TRD: docs/TRD/sunstone-mode-switch-and-conformance-kit.md
- PRD: none
- Findings: 8 · applied: 2 · rejected: 4 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/sunstone-mode-switch-and-conformance-kit.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this TRD has no PRD; it was planned from item 4 of docs/plans/sunstone-metrics/roadmap.md, so the code was checked only against the TRD); the requirement that a full Jest and BATS run leaves no `.ensemble/` folder at the repository root (O6) holds today, but nothing repeats that check

Coverage of this audit: 5 of 5 verifiers reported. 6 requirements and 4 tasks indexed. No PRD was supplied, so checking against product requirements did not run.

UNTESTED-IN-PRACTICE
- The no-`.ensemble/`-at-root requirement (O6). I confirmed there is no `.ensemble` at the repository root after the phase-1 test battery. Every Sunstone-mode test writes under a temp folder. No test, CI step or recorded run log asserts the root check, so a later suite that writes there would go unnoticed. The TRD deliberately makes this a one-off run check rather than a unit test. This stays in the TRD's Could Not Verify section and is not handed to reconcile: the task's own acceptance check is a run, and that run's result holds. Whether to add a repeatable guard is a design call for the owner.

FIXED THE CITATION
- TRD Decision line 47 cited `pr-review-results.js:377,401` with no repository. It now reads Sunstone `packages/development/lib/pr-review-results.js` at c9a147fe. The Sunstone directory comes from the path `docs/plans/sunstone-metrics/samples/capture/run-capture.js` loads that file from. No requirement text changed.

REJECTED THESE FINDINGS (paths checked against the wrong repository)
- Four citation findings say `review-run-cli.js`, `run-trace.js`, `toolchain/state-dir.js`, `lifecycle-claude/src/main.ts` and `telemetry/hooks/record.js` do not exist. They are not meant to exist here. The TRD cites them as files in the external Sunstone repository at commit c9a147fe:
  - TRD line 11 says "Sunstone ... at c9a147fe".
  - Task Grounding for the sunstone-mode library task (FIX-002) gives their full Sunstone paths, read from a shallow clone at that commit.
  - The header of `packages/core/lib/sunstone-mode.js` lists the same five Sunstone files.
- Re-reading those line numbers needs a Sunstone clone. That is now a Could Not Verify row, not a gap.

NO ACTION
- 5 of 6 requirements (O1 to O5) and all 4 tasks are implemented and tested.
- The Sunstone LICENSE and NOTICE check was a confirmation, not a finding.
- The no-PRD finding is carried in the verdict.

The Could Not Verify section of /private/tmp/ensemble-vnext-feature-40-sunstone-mode-switch-and-conformance-kit/docs/TRD/sunstone-mode-switch-and-conformance-kit.md has been rewritten. It now holds four rows:
- product-requirement checking was not run (no PRD);
- the O6 root check has no repeatable test;
- the Sunstone line citations were not re-read here;
- the form helper may prove too strict for later items' real output.
