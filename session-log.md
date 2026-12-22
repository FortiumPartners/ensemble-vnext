
## Compaction checkpoint — 2026-12-21T21:43:25.345Z

**Trigger:** auto
**TRD:** docs/TRD/split-verify-build-and-audit-build.md
**Phase:** 1
**Strategy:** refactor
**Branch:** feature/20-split-verify-build-and-audit-build

**In-flight tasks:**
- `SVA-P001` [checks] — Append release v4.17.19 to the shipped-hash list: run packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19 and commit packages/core/templates/shipped-hashes.json
- `SVA-B001` [checks] — Add stepIndex(name, {root, tree}) to test/helpers/command-text.js as specified in 3.7, with unit tests in test/helpers/command-text.test.js
- `SVA-B002` [checks] — Switch every test that reads verify-build.md or audit-build.md content to commandText, and every byte-identity check of either file to every path of commandFiles in both trees (3.7, "Switching the readers"). One task because every edit is the same mechanical substitution across shared test files

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-20-split-verify-build-and-audit-build/0e5950ca-d242-4342-b261-324bf2120bea.jsonl`

---

## Compaction checkpoint — 2026-12-22T01:07:07.412Z

**Trigger:** auto
**TRD:** docs/TRD/split-verify-build-and-audit-build.md
**Phase:** 4
**Strategy:** refactor
**Branch:** feature/20-split-verify-build-and-audit-build

**Recently completed (last 5):**
- `SVA-B003` — Split verify-build. (1) Create the 11 step files of 3.1 from the old file's line ranges at 35444848, verbatim, less the 3.5 passages. (2) Rewrite packages/core/commands/verify-build.md as the core of D5: frontmatter unchanged; ## User Input unchanged but for one D1 changed anchor, old line 22's "Pass it on to every /implement-trd chain below", whose chains (old lines 852 and 891) now sit in fix-loop and which names no section, becoming "every /implement-trd chain the fix loop makes"; ## Why this exists separately less lines 38-56, then ## Step files with the 3.3 rules, the 3.1 rows, "Re-reading after a compaction" and the verify-build rule of 3.4 with its re-read rows, then old lines 966-1037 unchanged. (3) Write docs/rules-history/verify-build.md (3.5). (4) Run the D10 comparison against implement-trd's step files and record it. (5) Write docs/plans/prompt-size-reduction/verify-build-inventory.md (D9) with its rows, the 3.6 flag-path section, the sharing section and, in its header, the one-time diff with every hunk matched to a row, generated from the diff output. (6) Mirror every file to .claude/ (D15). (7) Before the final commit, apply D17. One task because the core shrinking and the step files appearing must land together for any test to be green
- `SVA-B004` — Split audit-build. The same six steps as SVA-B003, for 3.2: 9 step files; the core of D5 (frontmatter keys and values unchanged; the YAML comment and the flag-history sentence of lines 48-50 moved to history; lines 168-174 kept, 3.5); docs/rules-history/audit-build.md; docs/plans/prompt-size-reduction/audit-build-inventory.md with its rows, the 3.6 flag-path section and the one-time diff; mirror; D17. Separate from SVA-B003 for size: merged, the task would move about 127 KB and write two inventories in one pass; the two touch no file in common
- `SVA-B005` — Split guards (3.7): parameterize implement-trd-split.test.js's four generic checks over the three commands; write packages/core/commands/verify-build-split.test.js and audit-build-split.test.js; remove 'verify-build.md' and 'audit-build.md' from CEILINGS in command-size.test.js. One task because all three files test the same new structure and the size change is one line
- `SVA-D001` — Update docs/reference/verification.md, docs/reference/other-commands.md, docs/reference/README.md and docs/reference/agents.md: where the two commands' step files live, that each core's ## Step files is the only list of them, the re-read rule, where history went; and repoint any "Source: verify-build.md / audit-build.md <section>" cell, or agents.md's Step cell (line 171, "verify-build.md §3a"), whose section now lives in a step file to that file. In other-commands.md's /audit-build section, also correct what contradicts audit-build.md at 35444848: row 6's audited commit is git rev-parse HEAD, the full id (old line 272), not --short; row 7a and the sequence diagram's "git commit the report" say the report and close record are committed, but only the TRD is, and the records go to the records ref (old line 429, "Commit the TRD only")
- `SVA-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh as D14 says: give its fixture a success-definition source (a one-requirement PRD whose requirement id is AC-1, the id the fixture task already serves, named by a Source PRD: line that smoke_write_trd's new optional fourth argument writes; and the fixture's own verification.md whose local row runs the working tree's tests), raise its internal timeout to 1500 s and SCENARIO_TIMEOUT[implement-one-task] in test/smoke/run-smoke.sh to 1600 s together, and add the assertions of 3.8. Run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/, listed in the live manifest

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-20-split-verify-build-and-audit-build/0e5950ca-d242-4342-b261-324bf2120bea.jsonl`

---

## Compaction checkpoint — 2026-12-22T01:27:38.198Z

**Trigger:** auto
**TRD:** docs/TRD/split-verify-build-and-audit-build.md
**Phase:** 4
**Strategy:** refactor
**Branch:** feature/20-split-verify-build-and-audit-build

**Recently completed (last 5):**
- `SVA-B004` — Split audit-build. The same six steps as SVA-B003, for 3.2: 9 step files; the core of D5 (frontmatter keys and values unchanged; the YAML comment and the flag-history sentence of lines 48-50 moved to history; lines 168-174 kept, 3.5); docs/rules-history/audit-build.md; docs/plans/prompt-size-reduction/audit-build-inventory.md with its rows, the 3.6 flag-path section and the one-time diff; mirror; D17. Separate from SVA-B003 for size: merged, the task would move about 127 KB and write two inventories in one pass; the two touch no file in common
- `SVA-B005` — Split guards (3.7): parameterize implement-trd-split.test.js's four generic checks over the three commands; write packages/core/commands/verify-build-split.test.js and audit-build-split.test.js; remove 'verify-build.md' and 'audit-build.md' from CEILINGS in command-size.test.js. One task because all three files test the same new structure and the size change is one line
- `SVA-D001` — Update docs/reference/verification.md, docs/reference/other-commands.md, docs/reference/README.md and docs/reference/agents.md: where the two commands' step files live, that each core's ## Step files is the only list of them, the re-read rule, where history went; and repoint any "Source: verify-build.md / audit-build.md <section>" cell, or agents.md's Step cell (line 171, "verify-build.md §3a"), whose section now lives in a step file to that file. In other-commands.md's /audit-build section, also correct what contradicts audit-build.md at 35444848: row 6's audited commit is git rev-parse HEAD, the full id (old line 272), not --short; row 7a and the sequence diagram's "git commit the report" say the report and close record are committed, but only the TRD is, and the records go to the records ref (old line 429, "Commit the TRD only")
- `SVA-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh as D14 says: give its fixture a success-definition source (a one-requirement PRD whose requirement id is AC-1, the id the fixture task already serves, named by a Source PRD: line that smoke_write_trd's new optional fourth argument writes; and the fixture's own verification.md whose local row runs the working tree's tests), raise its internal timeout to 1500 s and SCENARIO_TIMEOUT[implement-one-task] in test/smoke/run-smoke.sh to 1600 s together, and add the assertions of 3.8. Run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/, listed in the live manifest
- `AMEND-001` — AMEND-001 test-gap: reference-page assertions in the two split tests

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-20-split-verify-build-and-audit-build/0e5950ca-d242-4342-b261-324bf2120bea.jsonl`

---

## Compaction checkpoint — 2026-12-22T02:15:31.613Z

**Trigger:** auto
**TRD:** docs/TRD/split-verify-build-and-audit-build.md
**Phase:** 4
**Strategy:** refactor
**Branch:** feature/20-split-verify-build-and-audit-build

**Recently completed (last 5):**
- `SVA-B004` — Split audit-build. The same six steps as SVA-B003, for 3.2: 9 step files; the core of D5 (frontmatter keys and values unchanged; the YAML comment and the flag-history sentence of lines 48-50 moved to history; lines 168-174 kept, 3.5); docs/rules-history/audit-build.md; docs/plans/prompt-size-reduction/audit-build-inventory.md with its rows, the 3.6 flag-path section and the one-time diff; mirror; D17. Separate from SVA-B003 for size: merged, the task would move about 127 KB and write two inventories in one pass; the two touch no file in common
- `SVA-B005` — Split guards (3.7): parameterize implement-trd-split.test.js's four generic checks over the three commands; write packages/core/commands/verify-build-split.test.js and audit-build-split.test.js; remove 'verify-build.md' and 'audit-build.md' from CEILINGS in command-size.test.js. One task because all three files test the same new structure and the size change is one line
- `SVA-D001` — Update docs/reference/verification.md, docs/reference/other-commands.md, docs/reference/README.md and docs/reference/agents.md: where the two commands' step files live, that each core's ## Step files is the only list of them, the re-read rule, where history went; and repoint any "Source: verify-build.md / audit-build.md <section>" cell, or agents.md's Step cell (line 171, "verify-build.md §3a"), whose section now lives in a step file to that file. In other-commands.md's /audit-build section, also correct what contradicts audit-build.md at 35444848: row 6's audited commit is git rev-parse HEAD, the full id (old line 272), not --short; row 7a and the sequence diagram's "git commit the report" say the report and close record are committed, but only the TRD is, and the records go to the records ref (old line 429, "Commit the TRD only")
- `SVA-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh as D14 says: give its fixture a success-definition source (a one-requirement PRD whose requirement id is AC-1, the id the fixture task already serves, named by a Source PRD: line that smoke_write_trd's new optional fourth argument writes; and the fixture's own verification.md whose local row runs the working tree's tests), raise its internal timeout to 1500 s and SCENARIO_TIMEOUT[implement-one-task] in test/smoke/run-smoke.sh to 1600 s together, and add the assertions of 3.8. Run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/, listed in the live manifest
- `AMEND-001` — AMEND-001 test-gap: reference-page assertions in the two split tests

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-20-split-verify-build-and-audit-build/0e5950ca-d242-4342-b261-324bf2120bea.jsonl`

---

## Compaction checkpoint — 2026-12-22T02:22:07.367Z

**Trigger:** auto
**TRD:** docs/TRD/split-verify-build-and-audit-build.md
**Phase:** 4
**Strategy:** refactor
**Branch:** feature/20-split-verify-build-and-audit-build

**Recently completed (last 5):**
- `SVA-B004` — Split audit-build. The same six steps as SVA-B003, for 3.2: 9 step files; the core of D5 (frontmatter keys and values unchanged; the YAML comment and the flag-history sentence of lines 48-50 moved to history; lines 168-174 kept, 3.5); docs/rules-history/audit-build.md; docs/plans/prompt-size-reduction/audit-build-inventory.md with its rows, the 3.6 flag-path section and the one-time diff; mirror; D17. Separate from SVA-B003 for size: merged, the task would move about 127 KB and write two inventories in one pass; the two touch no file in common
- `SVA-B005` — Split guards (3.7): parameterize implement-trd-split.test.js's four generic checks over the three commands; write packages/core/commands/verify-build-split.test.js and audit-build-split.test.js; remove 'verify-build.md' and 'audit-build.md' from CEILINGS in command-size.test.js. One task because all three files test the same new structure and the size change is one line
- `SVA-D001` — Update docs/reference/verification.md, docs/reference/other-commands.md, docs/reference/README.md and docs/reference/agents.md: where the two commands' step files live, that each core's ## Step files is the only list of them, the re-read rule, where history went; and repoint any "Source: verify-build.md / audit-build.md <section>" cell, or agents.md's Step cell (line 171, "verify-build.md §3a"), whose section now lives in a step file to that file. In other-commands.md's /audit-build section, also correct what contradicts audit-build.md at 35444848: row 6's audited commit is git rev-parse HEAD, the full id (old line 272), not --short; row 7a and the sequence diagram's "git commit the report" say the report and close record are committed, but only the TRD is, and the records go to the records ref (old line 429, "Commit the TRD only")
- `SVA-T001` — [LIVE] Extend test/smoke/scenarios/implement-one-task.sh as D14 says: give its fixture a success-definition source (a one-requirement PRD whose requirement id is AC-1, the id the fixture task already serves, named by a Source PRD: line that smoke_write_trd's new optional fourth argument writes; and the fixture's own verification.md whose local row runs the working tree's tests), raise its internal timeout to 1500 s and SCENARIO_TIMEOUT[implement-one-task] in test/smoke/run-smoke.sh to 1600 s together, and add the assertions of 3.8. Run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/split-verify-build-and-audit-build/evidence/live/SVA-T001/, listed in the live manifest
- `AMEND-001` — AMEND-001 test-gap: reference-page assertions in the two split tests

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-20-split-verify-build-and-audit-build/0e5950ca-d242-4342-b261-324bf2120bea.jsonl`

---
