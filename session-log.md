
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
