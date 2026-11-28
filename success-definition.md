# Functional Success Definition: fix-plan-docs-only-closable

**Source**: .trd-state/fix-plan-docs-only-closable/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-11-28T21:56:00Z
**Criteria**: 8

Every row below cites a line of the reproduction: its Steps, its Actual bullets (numbered 1-3 in
order), its Expected line, or its two-part Root cause. The defect is that `/plan --implement` on
a documentation-only change did the edits itself and left no TRD, so `/audit-build` and
`/close-feature` had nothing to work from; the expected behaviour is "`/plan` always leaves a
record that can be closed."

**One gap in coverage, stated rather than filled.** Must-pass objective O1 also covers a sweep
list (`docs/plan/<slug>.sweep.md`). The reproduction says nothing about sweep lists, so no
criterion here checks that half. FS-5 and FS-6 cover the core-TRD half of O1 only. Whether the
sweep-list refusal works is not proven by this definition.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | After `/plan --implement` on a documentation-only change (for example, a README-only edit), `docs/TRD/<slug>.md` exists on disk | Expected ("`/plan` always leaves a record that can be closed"); Actual 1 ("wrote no TRD"); Steps 1 | Headless `/plan --implement` run in a fixture repo on a README-only change, then a listing of `docs/TRD/` showing the slug's file, plus the first lines of that file | [read] | locator | | O2, O3 |
| FS-2 | After that same run, `.trd-state/current.json` names the TRD that run wrote, so a later command can find it | Actual 2 ("`/audit-build` and `/close-feature` then ended STUCK: nothing named a TRD"); Actual 1 ("no `.trd-state/<slug>/`") | Contents of `.trd-state/current.json` in the fixture after the run, showing the `trd` field set to the `docs/TRD/<slug>.md` path from FS-1 | [read] | locator | | O3 |
| FS-3 | `/close-feature` run after that `/plan --implement` does not end STUCK, and writes `.trd-state/<slug>/closed.json` | Steps 2; Actual 2 (`/close-feature` "ended STUCK: nothing named a TRD"); Expected ("a record that can be closed") | Transcript of the headless `/close-feature` run ending in `COMMAND COMPLETE`, and a listing or the contents of `.trd-state/<slug>/closed.json` | [read] | locator | | O3 |
| FS-4 | `/audit-build` run after that `/plan --implement` finds the TRD and does not end STUCK for want of one | Steps 2; Actual 2 (`/audit-build` "ended STUCK: nothing named a TRD") | Transcript of the headless `/audit-build` run naming `docs/TRD/<slug>.md` as its TRD and not ending with a STUCK reason about a missing TRD | [read] | locator | | |
| FS-5 | `plan()` called with `implement: true` for a slug whose `docs/TRD/<slug>.md` does not exist does not hand off to `implement-trd`: it returns no `chain: true` and gives a STUCK reason naming the missing file | Actual 3 (`plan({weight:"trivial", route:"plan", implement:true, slug:"no-such-trd"})` "returns `chain: true, chainSkill: "implement-trd"` with no such file on disk"); Root cause 2 ("`plan()` does not check that the TRD exists") | Output of the same `plan({weight:"trivial", route:"plan", implement:true, slug:"no-such-trd"})` call through the library's CLI or a unit test, showing no `chain: true` and a reason containing `docs/TRD/no-such-trd.md` | [read] | locator | | O1 |
| FS-6 | In the real Step 7 flow, a missing TRD ends the run STUCK with a reason naming that TRD, not COMMAND COMPLETE with the reason "the never-unattended list could not be read" | Root cause 2 ("the run ends COMMAND COMPLETE with a false reason ('the never-unattended list could not be read') and names a TRD that does not exist"; `check-never-unattended` "returns `invalid` (`cannot read TRD ...`)") | Transcript or scripted replay of the Step 7 sequence (`check-never-unattended` then the `plan()` hand-off) with the TRD absent, showing a `COMMAND STUCK` banner whose reason names `docs/TRD/<slug>.md` | [read] | locator | | O1 |
| FS-7 | A `/plan --implement` run on a documentation-only change goes through the planning steps and hands the edits to the implementation stage: its transcript shows the `plan-weight` and `fix-plan` calls, and `/plan` itself makes no edit to the documentation files | Actual 1 ("no `plan-weight` or `fix-plan` call. It edited the two docs files itself"; "`--implement` was honoured by doing the edits directly"); Root cause 1 ("the run never reached Step 7") | Session transcript of the headless run from FS-1, showing the `plan-weight` and `fix-plan` calls and the hand-off to `implement-trd` before any edit to the README | [read] | locator | | O2 |
| FS-8 | `plan.md` states that `/plan` never makes the implementation edits itself and that the TRD is written before Step 7 at every weight, including the "a light TRD, straight to implement" row | Root cause 1 ("Nothing in the prose says `/plan` may not do the edits itself, and the weight table's 'a light TRD, straight to implement' reads as licence to do so") | The lines of the shipped `plan.md` that say this, quoted from the file (for example a grep of the command prompt), including the weight-table row | [read] | locator | | O2 |
