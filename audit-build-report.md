VERDICT: proceed with these caveats: chained `/refine-trd` has never printed its return line or its OWNER-CALL lines (decisions it takes in your absence) in a live `/plan` run, so O3 is only partly met; no live run has shown refine writing down a contradiction it found itself, and `/plan` needs that row to stop (O4, must-pass); `/plan`'s STUCK readout has not been run live since its wording was fixed; O7 is met only if you count "fewer open questions at build start" as better quality; whether `Skill()` is refused on a command carrying `disable-model-invocation: true` is still unchecked.

# Audit report: plan-runs-refine-trd

- Date: 2026-12-22
- Audited commit: 2613adf06687299255e0bf8e2c34d88db2414a18
- TRD: docs/TRD/plan-runs-refine-trd.md
- PRD: docs/plan/plan-runs-refine-trd.investigation.md
- Findings: 18 · applied: 3 · rejected: 3 · still unverified: 1 · verifiers reporting: 5/5

VERDICT: proceed with these caveats: chained `/refine-trd` has never printed its return line or its OWNER-CALL lines (decisions it takes in your absence) in a live `/plan` run, so O3 is only partly met; no live run has shown refine writing down a contradiction it found itself, and `/plan` needs that row to stop (O4, must-pass); `/plan`'s STUCK readout has not been run live since its wording was fixed; O7 is met only if you count "fewer open questions at build start" as better quality; whether `Skill()` is refused on a command carrying `disable-model-invocation: true` is still unchecked.

AUDIT-BUILD: docs/TRD/plan-runs-refine-trd.md    SOURCE: docs/plan/plan-runs-refine-trd.investigation.md

This was a re-audit. It covered only the last round's four defects and the files changed since commit 605e607d.

**Last round's four defects**
- **`/plan` built although a stop condition was met (O4): fixed.** `/plan` now builds only when the TRD's open-question count is zero. In a live run with two conflicting requirements it ended COMMAND STUCK and named the conflict, with no build and no commit.
- **No contradiction run through `/plan` (O4): done.** This is that same run.
- **Live-run checker ignored the missing lines (O3): fixed.** It now reports them as notes, as the later task AMEND-005 asks.
- **Refine's lines are not printed (O3): worked around, not fixed.** See the first decision below.

UNTESTED-IN-PRACTICE (both chain to /implement-trd --reconcile)
- **Run a contradiction that refine has to find itself (O4; AMEND-005).** In the live run, the prompt told `/plan` to write the conflict down as an open question, so it was there before refine ran. If refine finds one and skips the row, the count can reach zero and `/plan` builds. Only a wording test covers this.
- **Re-run `/plan`'s own STUCK readout (decision D9; REFCH-B004).** The live run opened DECISIONS with both decisions taken for you, but without their ids (OQ-2, OQ-3), so the checker failed it. The wording was then changed and has not been run. The normal build readout (O5) did pass live.

MISMATCH (chains to /implement-trd --reconcile; text only)
- **Correct two CHANGELOG statements (REFCH-T002).** "Still wrong" says the two decisions "are only in the TRD", but they were the first two DECISIONS bullets and only the ids were missing. "Proven live" also covers refine recording a contradiction itself, which no run has shown. `comparison.md` repeats the first error.

DECISIONS FOR YOU
1. **Accept O3 without the printed lines?** They were missing from every live `/plan` run that reached refine, even after a rewording. Nothing depends on them now: the decisions are in the TRD's Decided Questions table. The pipeline made that change for you. O3's text still promises the lines, and AMEND-001, the task to print them, is marked done although they still do not appear.
2. **Does "fewer open questions at build start" count as better quality (O7, question OQ-2)?** It is the only measure that improved: 0, was 2 to 5. Delivered code, time and tokens came out the same. If not, O7 is not met.
3. **Drop "STUCK on a missing return line" from REFCH-B004's acceptance criteria?** Amended decision D8 and AMEND-005 removed that stop, and the code follows them. I left the criterion alone because it is a requirement.

FIXED THE CITATION
- **TRD sections 2.1 and 3.3 (AMEND-005):** the flow diagram and step 4 still made the build wait for refine's return line. Both now say the recount decides.

REJECTED THESE FINDINGS
- **"O7 lacks 3 valid runs":** I re-ran the current `test/smoke/check-plan-refine.js` on the saved logs. new-1 and new-3 pass, as does the later normal run, which makes three. new-2 fails only for a missing artifact record. The normal run says `exercised: false` because `/plan` counted its two questions without the parser; its log shows refine being called and the build following. The only later edit to `plan-refine.md` concerns `/plan`'s own readout, which a built run never prints.
- **"The checker must fail on a missing return line" (AMEND-003):** AMEND-005 replaced that with a note, and `test/smoke/check-plan-refine.test.js` tests it.
- **REFCH-T002's contradiction criterion is out of date (part of one finding):** it describes the direct `/refine-trd` run, which did end on the STUCK return line, per `evidence/live/REFCH-T002/comparison.md`.

NO ACTION
- The four test files closest to these changes pass (95 tests). I did not run the full battery.
- Could Not Verify keeps its one row, the `Skill()` refusal. It was outside this re-audit, and nothing delivered depends on it.

Coverage: 5 of 5 verifiers reported. The TRD edits are uncommitted.
