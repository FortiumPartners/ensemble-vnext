VERDICT: do not proceed until every hand-off names its file (at least three still do not) and the hand-off test catches the ones that do not; caveats: no source supplied — fidelity and omission unchecked; the live-run order checker cannot catch every late read

# Audit report: step-file-read-before-step

- Date: 2026-12-22
- Audited commit: 059d9a10bfc35f3cba8e7fac993df97d89a03b36
- TRD: docs/TRD/step-file-read-before-step.md
- PRD: none
- Findings: 8 · applied: 1 · rejected: 2 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/step-file-read-before-step.md    PRD: none

VERDICT: do not proceed until every hand-off names its file (at least three still do not) and the hand-off test catches the ones that do not; caveats: no source supplied — fidelity and omission unchecked; the live-run order checker cannot catch every late read

## STATE

Round 1 of at most 3. Defects were found, so they go to a fix run (`/implement-trd --reconcile`). The feature stays open for now.

The main fix works in plain `/implement-trd`. In the 6 live runs on the final wording, all 14 step files were read, each before its step began. The audit re-ran the committed checker on all 6: 0 missing, 0 out of order. The `packages/core/commands` tests and the checker's own tests pass (1895). The blockers below are must-pass wording and test requirements, not a skip seen in those runs.

MISMATCH: chains to /implement-trd --reconcile
- **Some hand-offs still name no file (task FIX-001, the "name the next file" objective).**
  - `/verify-build` sends a run with no success definition to its derive step with only "See 3a." That step is in `verify-build-3-derive.md` (`verify-build-2-preflight-inputs.md:44-45`). `verify-build-chained.md:15` has the same bare "3a".
  - After a normal verification, `/implement-trd` §8.4 carries results "into Step 9" without naming `implement-trd-9-completion.md` (`implement-trd-8-verify.md:547`, `:588`). The live runs read that file anyway.
  - The last step of the `/verify-build` fix loop says "Emit the readout" without naming `verify-build-readout.md`.
- **The hand-off test lets some file-less hand-offs through (task AMEND-002).** The task asked for every file-less reference to fail, apart from a short list of exceptions with reasons. The test instead accepts a stored count of 466 existing ones, with no reasons, and fails only when a count changes. On a temporary copy, "Now go to 3a and derive it." passed, and so did "Now continue to Step 9." when it replaced an existing mention of Step 9.

UNTESTED-IN-PRACTICE: chains to /implement-trd --reconcile (task FIX-003, the live-run proof)
- **The live-run checker (`test/smoke/step-reads.js`) has no order check for the stuck-and-errors file.** Moving that read to the end of a real transcript still passed.
- **It checks five Step 1 and Step 3 files (preflight, parse, delegation, derive, environment) only against the start of the phase loop, not their own first action.** A stricter script did show the right order in 3 final-wording runs, but it sits with the run evidence, not in the test suite.

REJECTED THESE FINDINGS
- None rejected on the merits. Three findings about the hand-off test were the same defect and are reported once.

NO ACTION
- The rule to read a step's file first is in all five commands and tested. The six hand-offs named by task AMEND-001 are fixed and tested. The `packages/core` and `.claude` copies of the command and step files match.

## DECISIONS

- The audit rewrote the TRD's Could Not Verify section: the remaining chance of a skip, the other four commands never run live (a stated non-goal), and the missing PRD.

## ISSUES

- Yours to decide: the hand-off test's stored-count approach is recorded as an OWNER-CALL, because the literal rule flags about 287 sentences. Either have the test built as task AMEND-002 says, or accept the count and change the task. The two misses above still need fixing either way.
- No source was supplied, so fidelity to a PRD was not checked.

## NEXT

The fix run has now run; see below.

## After the audit: the fix run (not yet re-audited)

STATE
- All 5 gaps above were fixed (rows AMEND-003 to AMEND-007 in the TRD), and the code review of the branch fixed further problems, including one important one: a resumed verification could have been told to start building.
- Tests after the last edit: Jest 7932 passed, 2 skipped; pytest 187 passed. BATS and live model runs were not run.
- Commits 4b933d09 and 42db4e8c, pushed to feature/28-fix-step-file-read-before-step. No PR, and the feature stays open: these fixes need the second audit (round 2 of at most 3).
- Publishing is off for audit reports; this file is the report: .trd-state/step-file-read-before-step/audit-build-report.md

DECISIONS
- The hand-off test keeps its stored list of known file-less sentences (your recorded OWNER-CALL); it now fails on any new or swapped one.
- Rerun scope: none for the phase gate's test battery; it had already run on the same tree.

ISSUES
- The review reworded four step files after the recorded live runs, so those runs do not cover the final wording of the preflight, environment-check, review/audit and verification steps.
- Yours to decide, if you want more: the stored sentences carry no per-entry reason, and three pointers in two command files stay file-less because those files are within 27 and 3 bytes of the 20000-byte limit.
- Left unfixed, small: "read every step's file" sits beside "read a file again only after compaction" in three command files; one awkwardly placed parenthesis; the tool that copies findings into TRD rows ends their acceptance text with a confusing "no longer holds". The "all 14 files read in live runs" goal has no automated test.

NEXT
1. Run the second audit; it checks these fixes and closes the feature if they pass.

```
/audit-build docs/TRD/step-file-read-before-step.md
```
