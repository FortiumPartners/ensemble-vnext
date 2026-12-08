
## Compaction checkpoint — 2026-12-08T09:27:35.715Z

**Trigger:** auto
**TRD:** docs/TRD/fix-scaffold-relative-plugin-dir.md
**Phase:** 1
**Strategy:** bug-fix
**Branch:** feature/22-fix-scaffold-relative-plugin-dir

**In-flight tasks:**
- `FIX-001` [complete] — Resolve and validate --plugin-dir for every mode in scaffold-project.sh, with BATS tests written first and a CHANGELOG entry under Unreleased
- `FIX-002` [complete] — Add the v4.17.16 release to the shipped-file hash list with generate-shipped-hashes.sh --append v4.17.16

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/fortium/.claude/projects/-private-tmp-ensemble-vnext-feature-22-fix-scaffold-relative-plugin-dir/e9f0709b-eaf5-4f5c-8e33-01e2244af758.jsonl`

---

## Compaction checkpoint — 2026-12-08T10:23:40.184Z

**Trigger:** auto
**TRD:** docs/TRD/fix-scaffold-relative-plugin-dir.md
**Phase:** 1
**Strategy:** bug-fix
**Branch:** feature/22-fix-scaffold-relative-plugin-dir

**Recently completed (last 5):**
- `FIX-001` — Resolve and validate --plugin-dir for every mode in scaffold-project.sh, with BATS tests written first and a CHANGELOG entry under Unreleased
- `FIX-002` — Add the v4.17.16 release to the shipped-file hash list with generate-shipped-hashes.sh --append v4.17.16
- `AMEND-001` — [test-gap] No test covers a --plugin-dir holding only agents/, hooks/, commands/, skills/ or a ../core/commands sibling; removing any of those five entries from the holds-a-plugin list would leave the suites green — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.sh:291 loop; existing tests rely only on agents-lib or skills-lib; manual runs with each of the five alone exit 0)
- `AMEND-002` — [test-gap] The relative --plugin-dir test checks only the agent count and that hooks is non-empty, not commands or the full tree, so it does not prove 'same content as the absolute form' — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.test.sh:435-445; manual diff -rq of relative vs absolute scaffold targets showed no difference)
- `AMEND-003` — [test-gap] No test checks that a nonexistent or unreadable --plugin-dir under --rebase ends with a REBASE_RESULT error line; the only new rebase test uses an empty folder and already passed on main — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/rebase-engine.test.sh:160-164; plugin_dir_error at scaffold-project.sh:268; manual --rebase --plugin-dir /nonexistent exits 1 with a REBASE_RESULT error last)

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/fortium/.claude/projects/-private-tmp-ensemble-vnext-feature-22-fix-scaffold-relative-plugin-dir/e9f0709b-eaf5-4f5c-8e33-01e2244af758.jsonl`

---
