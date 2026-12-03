
## Compaction checkpoint — 2026-12-03T06:57:44.107Z

**Trigger:** auto
**TRD:** docs/TRD/sunstone-mode-switch-and-conformance-kit.md
**Phase:** 1
**Strategy:** tdd
**Branch:** feature/40-sunstone-mode-switch-and-conformance-kit

**In-flight tasks:**
- `FIX-001` [complete] — Add "sunstoneMetrics": false to both template settings files and ensemble.setdefault("sunstoneMetrics", False) in stamp_ensemble_version(); add a BATS case to scaffold-project.test.sh beside the verificationRunLimit case (fresh scaffold stamps false; an owner's true survives --refresh; a deleted key comes back false) and one to rebase-engine.test.sh (key absent before a rebase reads false after; an owner's true survives)
- `FIX-002` [complete] — Write packages/core/lib/sunstone-mode.js (reader, root resolution, the two gitignore helpers, mkdirp/writeAtomic with modes, CLI); symlink packages/full/lib/sunstone-mode.js; copy to .claude/lib/; Jest tests in packages/core/lib/sunstone-mode.test.js
- `FIX-003` [complete] — Copy docs/plans/sunstone-metrics/samples/ into test/fixtures/sunstone/, renaming SUNSTONE-LICENSE/SUNSTONE-NOTICE to LICENSE/NOTICE; write test/fixtures/sunstone/README.md (commit, per-directory contents, capture recipe for each, Apache-2.0 provenance); write the root NOTICE attributing Sunstone Partners
- `FIX-004` [complete] — Write test/helpers/sunstone-form.js (compareForm, expectSameForm) and test/helpers/sunstone-form.test.js

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude/projects/-private-tmp-ensemble-vnext-feature-40-sunstone-mode-switch-and-conformance-kit/2338f3a0-8604-4a93-b0ae-28b3ce9ceee5.jsonl`

---
