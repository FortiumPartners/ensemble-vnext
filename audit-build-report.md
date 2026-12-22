VERDICT: do not proceed until a chained `/refine-trd` prints its return line and `/plan --implement` stops when that line is missing (O3, O4). In all three live runs the line was never printed and `/plan` built anyway.

# Audit report: plan-runs-refine-trd

- Date: 2026-12-22
- Audited commit: 605e607d1638ab47f69d7f13f8eb551499920089
- TRD: docs/TRD/plan-runs-refine-trd.md
- PRD: docs/plan/plan-runs-refine-trd.investigation.md
- Findings: 10 · applied: 2 · rejected: 2 · still unverified: 1 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/plan-runs-refine-trd.md    PRD: docs/plan/plan-runs-refine-trd.investigation.md

VERDICT: do not proceed until a chained `/refine-trd` prints its return line and `/plan --implement` stops when that line is missing (O3, O4). In all three live runs the line was never printed and `/plan` built anyway.

What did work in those three runs: refine ran between the audit and the build, the recount read 0 open questions before each build, and the final readout led with the decisions taken for you. No build started over an open question. What is unproven is the stop.

MISMATCH (both go to /implement-trd --reconcile)
- **Make chained refine print its return line and its OWNER-CALL lines (O3; tasks REFCH-B002, REFCH-B004).** OWNER-CALLs are the decisions it takes in your absence. new-1, new-2 and new-3 printed neither, though each TRD holds two such decisions. new-2 also skipped refine's own artifact record; the only TRD record there is `/plan`'s. `/audit-build` uses the same print-a-line pattern and did print its line in all three runs. Decision D7 says to revisit the design if the line gets dropped, and it was.
- **Make `/plan` stop when refine gives no return line (O4, must-pass; task REFCH-B004).** `plan-refine.md` step 5 says to end COMMAND STUCK with nothing built. All three runs had no line and went on to `/implement-trd`. Fix the printing first: a strict stop alone would have ended these three good runs STUCK.

UNTESTED-IN-PRACTICE (both go to /implement-trd --reconcile)
- **Add a return-line check to the live-run checker (O3; REFCH-T001).** `test/smoke/check-plan-refine.js` never looks for the line, so it passed all three runs. `comparison.md` and the CHANGELOG do not mention the drop either.
- **Run `/plan --implement` live against a contradiction (O4; REFCH-T002).** The only contradiction run called `/refine-trd` directly; it ended correctly on STUCK, naming both sides. `/plan`'s half rests on wording tests. REFCH-T002's own criteria ask only for the direct run, so this goes beyond them.

DECISION FOR YOU
- **Does "fewer open questions at build start" count as better quality (O7, open question OQ-2)?** It is the only measure that improved (0, against 2 to 5), and refine lowers it by design. Delivered code, time and tokens came out the same; median estimated cost was $17.78 against $16.74. If you say no, O7 is not met. No code change follows from this item.

FIXED THE CITATION
- **REFCH-B001:** the task grounding quoted a `plan-weight.js` line this change replaced. The Task Grounding section now says its quotes and line numbers refer to the code before the change (commit f6a784e1).

REJECTED THESE FINDINGS
- **"No sourced requirement struck" is untested (O7):** the checker is narrow, as described, but it does what TRD section 3.6 asks. The saved `trd.md` and investigation record of all three runs also show every objective still present with its wording intact, and the X-Error-Retry task standing.
- **The REFCH-T002 evidence path has no source:** `.trd-state/plan-runs-refine-trd/evidence/live-manifest.jsonl` and `evidence/live/REFCH-T002/` both exist on disk. The TRD says they are never committed.

NO ACTION
- No finding was raised against the other 9 of 13 indexed requirements. The 6 test files closest to this change pass (151 tests); I did not run the full battery.
- **Could Not Verify, now 1 row (was 3).** Two were settled by the live runs: all 6 audited runs left questions open, and 6 of 7 runs sized medium (control-1 sized small and was replaced). Still open: whether `Skill()` is really refused while a command carries `disable-model-invocation: true`. No live run tried it, and nothing delivered depends on it.

Coverage: 5 of 5 verifiers reported, judged against the investigation record, since there is no PRD. The TRD edits are uncommitted.
