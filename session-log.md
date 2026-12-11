
## Compaction checkpoint — 2026-12-11T03:36:06.339Z

**Trigger:** auto
**TRD:** docs/TRD/fix-cleanup-project-design-notes.md
**Phase:** 1
**Strategy:** bug-fix
**Branch:** feature/24-fix-cleanup-project-design-notes

**In-flight tasks:**
- `CDN-001` [complete] — Backend prose: teach cleanup-project.md to move design notes to docs/claude-md-notes.md (Steps 1, 3, 4, 5, 6 and 7, the Readout, and every goal, expected output, error row, example and note that contradicts it); refresh the .claude/ copy; add the Jest prose test; update the three docs and the changelog

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/islaygold/.claude/projects/-private-tmp-ensemble-vnext-feature-24-fix-cleanup-project-design-notes/007abe0c-ffdb-46c0-935a-9e5679a1d276.jsonl`

---

## Compaction checkpoint — 2026-12-11T03:57:08.270Z

**Trigger:** auto
**TRD:** docs/TRD/fix-cleanup-project-design-notes.md
**Phase:** 2
**Strategy:** bug-fix
**Branch:** feature/24-fix-cleanup-project-design-notes

**In-flight tasks:**
- `AMEND-001` [complete] — [test-gap] Add an assertion to cleanup-project-notes-prose.test.js that the Readout section says never to relay the size library's sentence, which tells the user to run /cleanup-project again — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/cleanup-project.md:47 has the instruction; the Readout test in packages/core/commands/cleanup-project-notes-prose.test.js asserts only 'before and after in bytes', 'claude-md-size.js' and 'still over')
- `AMEND-002` [complete] — [test-gap] Expected says the readout names each pruned learning, but the command asks only for counts: add that instruction to the Readout section (and the .claude/ copy) with a prose assertion. The live auto-run outcome itself is for functional verification, not this fix — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/TRD/fix-cleanup-project-design-notes.md Expected, first bullet ('a pruned learning the readout names'); packages/core/commands/cleanup-project.md Readout section does not mention pruned learnings, and the Step 6 and Step 7 reports give only 'Entries removed: [X]'; implement.json functional_verification.runs is empty)

**Recently completed (last 5):**
- `CDN-001` — Backend prose: teach cleanup-project.md to move design notes to docs/claude-md-notes.md (Steps 1, 3, 4, 5, 6 and 7, the Readout, and every goal, expected output, error row, example and note that contradicts it); refresh the .claude/ copy; add the Jest prose test; update the three docs and the changelog

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/islaygold/.claude/projects/-private-tmp-ensemble-vnext-feature-24-fix-cleanup-project-design-notes/007abe0c-ffdb-46c0-935a-9e5679a1d276.jsonl`

---
