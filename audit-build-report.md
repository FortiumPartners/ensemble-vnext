VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; this re-audit covered only the previous round's defect and the files changed since c1757937; no design command was run in a live session, so their behaviour rests on tests of the prompt text; the whole BATS suite has not been re-run since before the phase 1 checkpoint (d2e2db74), though the three BATS files changed since then pass

# Audit report: fix-publish-opt-in

- Date: 2027-01-02
- Audited commit: 7dc31329e6225f60b4f60a20fcc5f6f82ecc3886
- TRD: docs/TRD/fix-publish-opt-in.md
- PRD: none
- Findings: 1 · applied: 1 · rejected: 0 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-publish-opt-in.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; this re-audit covered only the previous round's defect and the files changed since c1757937; no design command was run in a live session, so their behaviour rests on tests of the prompt text; the whole BATS suite has not been re-run since before the phase 1 checkpoint (d2e2db74), though the three BATS files changed since then pass

STATE
The audit passes, but the feature is NOT closed and no pull request was opened.
- No code or test changed since the last audit (at 7dc31329), so its verdict above stands and no verifiers ran. One caveat in it is out of date: the whole BATS suite (shell tests) has since passed, during verification, skipping tests that need a model session.
- Full Jest and pytest, run now at d5d9a0d9: 8,351 Jest passed (2 skipped) and 187 pytest passed. BATS was not run again; only documents changed since its last full pass.
- I corrected two out-of-date notes in the TRD's "Could Not Verify" section and committed that (d5d9a0d9).
- Report (local, publishing is off): .trd-state/fix-publish-opt-in/audit-build-report.md

DECISIONS
- Rerun scope: none. Since 7dc31329 only the audit's own TRD note and the verification notes had changed.
- I did not file issues by hand or add a tracker to stack.md; that file changes only with your approval.

ISSUES
- Closing is blocked. The 2027-01-02 "ship as is" ruling needs one defect issue per unproven success criterion, and stack.md declares no issue tracker. The 15, each failing with "no tracker declared in stack.md":
  - what gets published: FS-1, FS-2
  - the setting on new and refreshed projects: FS-4, FS-5, FS-6, FS-7
  - design commands: FS-8, FS-10, FS-11, FS-12, FS-13, FS-14
  - docs and changelog: FS-15, FS-16
  - test suites pass: FS-17
- These are missing evidence, not observed failures: the last verification pass had no way to exercise them. FS-17 in particular is contradicted by the test results above, so its issue could be closed once filed.
- Still open from earlier code reviews, not blocking: should a run without --publish keep a document's stored link, and should rebuilding a design system with publishing off keep its "out of date" mark?

NEXT
1. Choose how the 15 issues get filed. I recommend approving this section in .claude/rules/stack.md, so the audit files them itself: a heading "## Issue Tracker" with the lines "Tracker: github" and "Project: FortiumPartners/ensemble-vnext". The other way is to file each one by hand with the label defect and record each with: node .claude/lib/waived-defects.js record-filed --state-dir .trd-state/fix-publish-opt-in --ref <FS id> --url <issue url>
2. Then run the audit again; it closes the feature.
```
/audit-build docs/TRD/fix-publish-opt-in.md
```
