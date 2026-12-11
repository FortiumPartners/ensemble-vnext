VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the owner has not confirmed that "40 KB" means 40960 bytes (open question OQ-1); no live `/rebase-project` or `/update-project` readout was seen, only the script's output and the command text; `/cleanup-project`, which the warning recommends, prunes only learning entries, so the warning can repeat after it runs; whether the new rule changes what TRD authors plan is unproven

# Audit report: fix-claude-md-growth

- Date: 2026-12-10
- Audited commit: 255212d29620c4722024ef2b21be420735edfd3f
- TRD: docs/TRD/fix-claude-md-growth.md
- PRD: none
- Findings: 2 · applied: 3 · rejected: 0 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-claude-md-growth.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the owner has not confirmed that "40 KB" means 40960 bytes (open question OQ-1); no live `/rebase-project` or `/update-project` readout was seen, only the script's output and the command text; `/cleanup-project`, which the warning recommends, prunes only learning entries, so the warning can repeat after it runs; whether the new rule changes what TRD authors plan is unproven

No missing code, missing tests or mismatches were found. All 5 verifiers reported.

NOT CHECKED — validation against product requirements (NO-PRD)
- No PRD was supplied, so validation is UNCHECKED. This is a small change planned from `docs/plans/fix-claude-md-growth/brief.md`, not a PRD. No code work follows from this.

OWNER TO CONFIRM — what "40 KB" means (OQ-1)
- The code warns only above 40960 bytes (40 x 1024) of file size. It is built and tested at 40959, 40960 and 40961 bytes. The brief records this as a default taken, not as your answer. If you want another limit, the code changes in one place, `LIMIT_BYTES` in `packages/core/lib/claude-md-size.js`; its tests, the message check and the changelog also state 40960.

FIXED THE CITATION — in `docs/TRD/fix-claude-md-growth.md`
- The file count and the prose task's file list (CMG-003) left out one delivered file, `packages/full/commands/plugin-only/rebase-project.md`, a generated copy that matches its source. The count now says 18 files, was 17, and the list names it. No objective, acceptance criterion or task changed.
- "Could Not Verify" is rewritten to the state after this audit. The three old entries stay, each with its reason. Two are new: no PRD, and no live readout.

REJECTED THESE FINDINGS — none. Both findings match the files.

NO ACTION — all 3 objectives and all 3 tasks are implemented, and their tests pass
- Re-run in this audit: 12 library tests, 8 command-text tests and 6 rebase-script tests, all passing. The full test suites were not re-run.
- I rebased two identical scratch projects, one with a 40961-byte `CLAUDE.md` and one with 40960. Only the first gave the warning. Afterwards the projects differed only in `CLAUDE.md` itself and the refresh timestamp.
- The new tests do not guard this repository's own `.claude/lib/claude-md-size.js` against drifting from its source. The two are byte-identical today, which is all the task requires.
