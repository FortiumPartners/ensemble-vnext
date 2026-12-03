VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD, so the code was checked against the TRD only); whether Sunstone also copies markup other than backticks unchanged is not confirmed; known limit: markup inside the hour figure, such as a backtick between "(" and the number, stops the title reading as an estimate.

# Audit report: bead-title-backticks

- Date: 2026-12-03
- Audited commit: 07da0d11cf371acc43c10d58b8288e7625357a9e
- TRD: docs/TRD/bead-title-backticks.md
- PRD: none
- Findings: 10 · applied: 1 · rejected: 3 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/bead-title-backticks.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD, so the code was checked against the TRD only); whether Sunstone also copies markup other than backticks unchanged is not confirmed; known limit: markup inside the hour figure, such as a backtick between "(" and the number, stops the title reading as an estimate.

All 5 verifiers reported. Validation against a PRD: UNCHECKED.

No gaps, mismatches or wrong citations were found.

REJECTED THESE FINDINGS
- Three "citation does not resolve" findings on FIX-001 (the backtick-title fix). None is a defect, and docs/TRD/bead-title-backticks.md itself shows why:
  - docs/TRD/add-truncate.md is a sample argument inside the Reproduction command (line 20). No file needs to exist.
  - test/text.test.js is part of the sample titles the command prints (lines 29 and 40).
  - The add-truncate-trd.md file is read with git from commit 441ab379 (line 16 says so). I ran the command and it worked.

NO ACTION
- FIX-001 (keep backticks in bead task titles) is built and tested; every acceptance criterion holds:
  - The Reproduction command prints exactly the Expected titles.
  - 180 of 180 tests pass in the three test files (baseline 176, plus 4 new).
  - With the old parser and planner restored, the new title test and all three parser tests fail, as they should.
  - Both .claude/lib copies are byte-identical to packages/core/lib.
- One existing parser test was edited to allow for the new field. Its old checks remain and two were added, so it is not weaker.
- The other 6 findings were confirmations, and they hold: file paths, line numbers, identical copies, tests, technology stack and prohibited patterns.

COULD NOT VERIFY (section rewritten in the TRD)
- Removed, now checked: the real `br` tool stores a backtick title exactly as given. I ran `br create` directly in a scratch store, not through beads.js.
- Narrowed: Sunstone's captured output keeps backticks in titles (cli-plan_scaffold_plan.json:475). Its own source was not re-read.
- Kept: the hour-figure limit, confirmed by running the pattern.
- Added: no PRD was supplied.
