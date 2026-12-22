
## Compaction checkpoint — 2026-12-21T20:30:22.010Z

**Trigger:** auto
**TRD:** docs/TRD/split-create-trd-and-create-prd.md
**Phase:** 1
**Branch:** feature/30-split-create-trd-and-create-prd

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-30-split-create-trd-and-create-prd/93dd5e41-2db8-4149-b93b-4618ddad4974.jsonl`

---

## Compaction checkpoint — 2026-12-21T22:43:37.421Z

**Trigger:** auto
**TRD:** docs/TRD/split-create-trd-and-create-prd.md
**Phase:** 2
**Strategy:** refactor
**Branch:** feature/30-split-create-trd-and-create-prd

**Recently completed (last 5):**
- `CRSPLIT-B003` — Extend packages/core/commands/implement-trd-split.test.js per 3.4 (D12): discover split commands; generalise the mirror check and the predecessor's CORE_KEEPS/coreProblems, Read when, frontmatter and retired-passage checks to run per discovered command, with the create-trd and create-prd entries 3.4 lists; add the unindexed-file, $ARGUMENTS and name-citation checks; give each a failing temporary-copy case. Leave every existing implement-trd test case as it is
- `CRSPLIT-B004` — Extend test/smoke/scenarios/trd-run.sh and prd-run.sh per 3.5 (D17), and update their rows in test/smoke/README.md to say what they now assert
- `CRSPLIT-B005` — [absorbed blocker] Add release 4.17.19 to the shipped-file hash list: run packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19. The release on main did not append it, so two rebase-engine tests fail before this feature touches anything
- `CRSPLIT-I001` — Remove 'create-trd.md' and 'create-prd.md' from CEILINGS in packages/core/commands/command-size.test.js (D14). Check whether fix-always-loaded-context has merged to origin/main and, if it has, carry its citation changes into the new cores and step files (D15). Prove O3 by diff and run the battery O10 names
- `CRSPLIT-D001` — Update docs/reference/authoring.md for the new layout: its file table (line 79 says the authoring contracts are read by "Nobody at runtime ... instead of the full command file") now also lists the step files and who reads them. Each "Source" column entry that cites a moved section names the step file that holds it. Update docs/reference/README.md line 50 if its cited section moved. Then add the reference-doc check for create-trd and create-prd to packages/core/commands/implement-trd-split.test.js (D12(i)), in the form of the predecessor's "the reference docs describe the step files" block

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-30-split-create-trd-and-create-prd/93dd5e41-2db8-4149-b93b-4618ddad4974.jsonl`

---

## Compaction checkpoint — 2026-12-21T23:38:31.830Z

**Trigger:** auto
**TRD:** docs/TRD/split-create-trd-and-create-prd.md
**Phase:** 2
**Strategy:** refactor
**Branch:** feature/30-split-create-trd-and-create-prd

**Recently completed (last 5):**
- `CRSPLIT-B003` — Extend packages/core/commands/implement-trd-split.test.js per 3.4 (D12): discover split commands; generalise the mirror check and the predecessor's CORE_KEEPS/coreProblems, Read when, frontmatter and retired-passage checks to run per discovered command, with the create-trd and create-prd entries 3.4 lists; add the unindexed-file, $ARGUMENTS and name-citation checks; give each a failing temporary-copy case. Leave every existing implement-trd test case as it is
- `CRSPLIT-B004` — Extend test/smoke/scenarios/trd-run.sh and prd-run.sh per 3.5 (D17), and update their rows in test/smoke/README.md to say what they now assert
- `CRSPLIT-B005` — [absorbed blocker] Add release 4.17.19 to the shipped-file hash list: run packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19. The release on main did not append it, so two rebase-engine tests fail before this feature touches anything
- `CRSPLIT-I001` — Remove 'create-trd.md' and 'create-prd.md' from CEILINGS in packages/core/commands/command-size.test.js (D14). Check whether fix-always-loaded-context has merged to origin/main and, if it has, carry its citation changes into the new cores and step files (D15). Prove O3 by diff and run the battery O10 names
- `CRSPLIT-D001` — Update docs/reference/authoring.md for the new layout: its file table (line 79 says the authoring contracts are read by "Nobody at runtime ... instead of the full command file") now also lists the step files and who reads them. Each "Source" column entry that cites a moved section names the step file that holds it. Update docs/reference/README.md line 50 if its cited section moved. Then add the reference-doc check for create-trd and create-prd to packages/core/commands/implement-trd-split.test.js (D12(i)), in the form of the predecessor's "the reference docs describe the step files" block

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-30-split-create-trd-and-create-prd/93dd5e41-2db8-4149-b93b-4618ddad4974.jsonl`

---
