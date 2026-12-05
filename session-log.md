
## Compaction checkpoint — 2026-12-05T05:50:03.557Z

**Trigger:** auto
**TRD:** docs/TRD/fix-telemetry-gitignore.md
**Phase:** 2
**Strategy:** bug-fix
**Branch:** feature/19-fix-telemetry-gitignore

**Recently completed (last 5):**
- `FIX-001` — In packages/core/hooks/usage-telemetry.js, add writeOnce to the require('../lib/sunstone-mode') destructure and call writeOnce(root, path.join('.ensemble','telemetry','.gitignore'), '*\n', { allow: true }) immediately after the appendLine call; update the file's header comment to say it also creates the folder's .gitignore; add Jest cases in packages/core/hooks/usage-telemetry.test.js; regenerate/copy .claude/hooks/usage-telemetry.js

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/dart/.claude/projects/-private-tmp-ensemble-vnext-feature-19-fix-telemetry-gitignore/36958a1d-f7aa-4c54-b880-e404772d4932.jsonl`

---
