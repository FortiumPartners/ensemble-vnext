
## Compaction checkpoint — 2026-12-21T10:28:49.536Z

**Trigger:** auto
**TRD:** docs/TRD/split-implement-trd-core-and-steps.md
**Phase:** 1
**Strategy:** refactor
**Branch:** feature/10-split-implement-trd-into-a-core-and-step-files

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-10-split-implement-trd-into-a-core-and-step-files/522b36f6-ca97-4e1f-b5b8-07521e88cbdc.jsonl`

---

## Compaction checkpoint — 2026-12-21T12:37:13.124Z

**Trigger:** auto
**TRD:** docs/TRD/split-implement-trd-core-and-steps.md
**Phase:** 4
**Strategy:** refactor
**Branch:** feature/10-split-implement-trd-into-a-core-and-step-files

**In-flight tasks:**
- `SPLIT-B005` [complete] — Split guards. (1) Write packages/core/commands/implement-trd-split.test.js implementing D12 (a) and (b), reading the index through commandFiles. (2) Make --refresh deliver the step files (D18): in copy_contracts, key the absent-folder skip on .claude/commands/, update the comment above refresh_skips_absent, and add one case to packages/core/scripts/scaffold-project.test.sh
- `SPLIT-B006` [complete] — Write packages/core/commands/command-size.test.js implementing D11 with the 3.6 ceiling map
- `SPLIT-D001` [complete] — Update docs/reference/implement-trd.md to describe the core-plus-step-files layout: where the step files live, that the index is the only list of them, the re-read rule, and where retired history went

**Recently completed (last 5):**
- `SPLIT-B001` — Write test/helpers/command-text.js (commandText, commandFiles) as specified in 3.4, with its unit tests in test/helpers/command-text.test.js
- `SPLIT-B003` — Switch every existing test that reads implement-trd.md content to commandText('implement-trd'), and every byte-identity check of implement-trd.md to compare each path of commandFiles in both trees. Extend the directory walkers (command-heredocs.test.js, publish-switch-prose.test.js, records-ref-writers-prose.test.js, rm-shape.test.js) so that a split command's step files are checked as part of that command. The investigation's grounding lists the affected files (packages/core/commands/*-prose, -battery, -shipping, verify-command-surface, verify-build-criteria and others; packages/core/lib fix-template, owner-rules.wiring, task-graph; packages/core/workflows rm-shape, implement-phase, verify-functional-trd-sync). Re-grep before editing. One task because every edit is the same mechanical substitution, and splitting it would serialise on shared test files anyway
- `SPLIT-B004` — Perform the split. (1) Create the 17 step files of 3.1 from the old file's line ranges, verbatim, removing the 3.5 passages. (2) Rewrite packages/core/commands/implement-trd.md as the core of D4: frontmatter, Usage and User Input unchanged, Execution Model, ## Step files (3.2) with its four rules, the D6 re-read rule and the 3.3 current-step rule with its list of files per step, then Output discipline and Autonomy unchanged. (3) Write docs/rules-history/implement-trd.md (3.5). (4) Write docs/plans/prompt-size-reduction/implement-trd-inventory.md (D8): its rows, its flag-path section (3.7) and, in its header, the one-time diff of the old file against commandText('implement-trd') with each hunk matched to a row. (5) Re-anchor tests whose anchors were retired text (TR4). (6) Mirror every file to .claude/ (D16). (7) Before the final commit, apply D17. One task because the core shrinking and the step files appearing must land together for any test to be green

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-10-split-implement-trd-into-a-core-and-step-files/522b36f6-ca97-4e1f-b5b8-07521e88cbdc.jsonl`

---

## Compaction checkpoint — 2026-12-21T16:46:00.533Z

**Trigger:** auto
**TRD:** docs/TRD/split-implement-trd-core-and-steps.md
**Phase:** 6
**Strategy:** refactor
**Branch:** feature/10-split-implement-trd-into-a-core-and-step-files

**Recently completed (last 5):**
- `SPLIT-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh with the assertions of 3.8, run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/<feature>/evidence/live/SPLIT-T001/, listed in the live manifest
- `AMEND-001` — AMEND-001
- `AMEND-002` — AMEND-002
- `AMEND-003` — AMEND-003
- `AMEND-004` — AMEND-004

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-10-split-implement-trd-into-a-core-and-step-files/85738724-d814-44b1-b4b7-4ecf5b3ac9fe.jsonl`

---

## Compaction checkpoint — 2026-12-21T16:49:11.104Z

**Trigger:** auto
**TRD:** docs/TRD/split-implement-trd-core-and-steps.md
**Phase:** 6
**Strategy:** refactor
**Branch:** feature/10-split-implement-trd-into-a-core-and-step-files

**Recently completed (last 5):**
- `SPLIT-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh with the assertions of 3.8, run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/<feature>/evidence/live/SPLIT-T001/, listed in the live manifest
- `AMEND-001` — AMEND-001
- `AMEND-002` — AMEND-002
- `AMEND-003` — AMEND-003
- `AMEND-004` — AMEND-004

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-10-split-implement-trd-into-a-core-and-step-files/85738724-d814-44b1-b4b7-4ecf5b3ac9fe.jsonl`

---
