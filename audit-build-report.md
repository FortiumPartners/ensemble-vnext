VERDICT: do not proceed until a full-suite run that crashed can no longer be cleared by a narrowed rerun (O2, must pass; built by FIX-003), and the three close and Sunstone text conflicts listed below are fixed. Caveats: no source supplied — fidelity and omission unchecked; a phase re-gate after a crash can pass without rerunning the crashed suite; the gate's reason for its test scope never reaches the owner; the new prompt text has not been watched in a real multi-phase run.

# Audit report: phase-gate-narrow

- Date: 2026-12-27
- Audited commit: e64332e935b056cb3ac9fb1a59194fa9a1ee4a35
- TRD: docs/TRD/phase-gate-narrow.md
- PRD: none
- Findings: 10 · applied: 2 · rejected: 2 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/phase-gate-narrow.md    PRD: none

VERDICT: do not proceed until a full-suite run that crashed can no longer be cleared by a narrowed rerun (O2, must pass; built by FIX-003), and the three close and Sunstone text conflicts listed below are fixed. Caveats: no source supplied — fidelity and omission unchecked; a phase re-gate after a crash can pass without rerunning the crashed suite; the gate's reason for its test scope never reaches the owner; the new prompt text has not been watched in a real multi-phase run.

All five verifiers reported. No PRD was supplied, so validation is UNCHECKED. In this step I ran the six Jest files covering this change: 307 tests passed. The command and contract tests among them check wording, so they pass despite the conflicts below.

**MISMATCH — built, but does something other than what was required.** All five chain to `/implement-trd --reconcile`.
1. **A crashed full run can stop blocking the close (FIX-003, blocker).** The TRD says a crashed or killed full run is red and the suite is run again. `implement-trd-7-review-audit.md` §7.1a step 4 reruns only "the failing tests plus related tests", and a crash names no failing tests. `audit-build-4-close.md` orders a full rerun after a crash only when no file has changed since. After any edit, a green related run can close the feature although the suite never completed in full.
2. **The full-suite check is missing from what a deferred close skips (FIX-003).** The skip lists in `audit-build-4-close.md` and `audit-build-defer-close.md` name the waived-defect gate, close step, boards check and PR, but not the new check. Read literally, it runs during the audit, before verification. A red suite there ends STUCK with no deferred close for Step 9 to perform.
3. **The Sunstone step gives two conflicting refresh rules (FIX-003).** `implement-trd-9-completion.md` §9.0 says to follow §7.1a, which reruns everything after any change and fixes failures. It also says to follow step 4 of the close, which reruns related tests and fixes nothing. The first reading can commit unverified fixes after verification.
4. **The close step cannot reuse the Sunstone recheck as promised (FIX-003).** Reuse needs an unchanged tree, but §9.0 commits two `docs/` reports in between whenever it writes them. The same tests then run again.
5. **A re-gate has no rule for a crashed suite (FIX-002, O3; lower severity).** With no failing test ids, the re-gate runs only tests related to later changes and can pass. The §7.1a run before review still runs the suite in full, so this alone does not reach a close.

**UNTESTED-IN-PRACTICE**
- The crash test in `implement-trd-battery.test.js` ("a suite that failed without naming a test is red, not green") only looks for a phrase, so it passes with mismatch 1 present. Fix it with that item.

**FIXED THE CITATION**
- `docs/TRD/phase-gate-narrow.md`, FIX-003 grounding: `implement-trd.md` "is 19,973 bytes" now reads "was 19,973 bytes before this change (19,993 as built)". The cap is 20,000.

**REJECTED THESE FINDINGS**
- **Commit c245fd72 names the wrong fix:** git history refutes it. It is the merge of PR #162, titled "phase-gate battery reruns (#156)", dated 2026-11-16, and it contains 7e8bd158. The TRD cites it as the merge.
- **O1 mismatch, the gate's `notes` are dropped:** O1 asks the gate agent to say what it ran and why, and it is told to, in a field that `implement-phase.js` declares (line 274). The workflow does drop that field, and the TRD rules out changing that file. Whether the reason should reach the owner is the owner's call.

**Could Not Verify, rewritten in the TRD.** It now holds four rows: the wall-clock saving, real multi-phase behaviour, the owner's brief (cited for O1 to O4 but not in the repository), and the missing PRD. I removed the `/close-feature` row: that command is unchanged and has no such check, as the TRD intends.

**NO ACTION**
- 2 of 4 objectives (O1, O4) and 1 of 3 tasks (FIX-001) have no accepted defect.
