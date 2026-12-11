VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no `/cleanup-project` run with the new text has been recorded, so the main result (`CLAUDE.md` at or under 40960 bytes, Commands and Rules untouched) is unproven; the command never tells the readout to name each pruned learning; no test asserts the "never relay the library's sentence" instruction; whether the model stops when a Step 6 check fails is unproven

# Audit report: fix-cleanup-project-design-notes

- Date: 2026-12-10
- Audited commit: dcccd275eb3e8981cd2b8fe33cf84af347b06b4c
- TRD: docs/TRD/fix-cleanup-project-design-notes.md
- PRD: none
- Findings: 8 · applied: 1 · rejected: 4 · still unverified: 7 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-cleanup-project-design-notes.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no `/cleanup-project` run with the new text has been recorded, so the main result (`CLAUDE.md` at or under 40960 bytes, Commands and Rules untouched) is unproven; the command never tells the readout to name each pruned learning; no test asserts the "never relay the library's sentence" instruction; whether the model stops when a Step 6 check fails is unproven

All of CDN-001, the one task, is built: design notes move to `docs/claude-md-notes.md`. The 11 new tests pass, as does the command structure check. The run's recorded `npx jest` passed at dcccd275; I did not re-run it. All 5 verifiers reported, over 8 requirements and 1 task.

TRACEABILITY GAPS — implemented, no test proving it. Both are covered by CDN-001 and chain to /implement-trd --reconcile.
- "Still over" readout (E4): the command says never to relay the size library's sentence, which would tell the user to run `/cleanup-project` again (`packages/core/commands/cleanup-project.md`, line 47). No test asserts that line. Add one assertion to the prose test.
- Auto-run result (E1): Expected says the readout names any pruned learning. The command asks only for counts ("Entries removed: [X]"), and no test covers it. Add the instruction and an assertion. The rest of E1 needs a live run, which belongs to functional verification and not to reconcile; its criteria are written and no run is recorded.

REJECTED THESE FINDINGS
- Safe-move order never executed (O2): refuted. The phase gate ran all four by-hand checks and got the expected output (its session transcript, 2026-12-11 03:35 UTC). The commands changed in the later review, so I re-ran the final text from `cleanup-project.md` Step 6 on a sample with a table, blank lines and a notes file with no final newline. Nothing was falsely reported missing. A deleted moved line and a deleted rule line were each printed. A `CLAUDE.md` edited after the backup was left alone.
- Existing notes not shown to survive (E2): refuted by the same run. The earlier content was byte-identical at the start of the file.
- Test is text-only (CDN-001): true, but not a gap. The TRD chose a prose test plus by-hand shell checks, and both hold.
- `docs/claude-md-notes.md` does not exist (citation): expected. `cleanup-project.md` Step 6 creates it in the user's project.

NO ACTION
- Technology and prohibited-pattern scan: zero findings.
- No PRD (NO-PRD): validation against product requirements is UNCHECKED. The TRD's source is the brief `docs/plans/fix-cleanup-project-design-notes/brief.md`.

Could Not Verify was rewritten in the TRD. New there: no functional criterion covers a failed Step 6 check, and the last check compares line text only, so it misses a wrongly deleted line that also appears elsewhere.
