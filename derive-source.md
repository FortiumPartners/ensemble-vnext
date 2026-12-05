## Reproduction

### Steps
1. In a scratch git repository, write `.claude/settings.json` as `{"ensemble":{"sunstoneMetrics":true}}`.
2. `echo '{"session_id":"s1","hook_event_name":"PostToolUse","tool_name":"Skill","tool_input":{"skill":"jest"}}' | CLAUDE_PROJECT_DIR=<scratch> node packages/core/hooks/usage-telemetry.js`
3. `ls -a <scratch>/.ensemble/telemetry` and `git status -s -uall` in the scratch repository.

### Actual
[ran 2026-12-04] Hook exits 0; `.ensemble/telemetry` holds only `usage.jsonl`; `git status -s -uall` prints `?? .ensemble/telemetry/usage.jsonl`.

### Expected
`.ensemble/telemetry` holds `usage.jsonl` and `.gitignore` = `*\n`; `git status -s -uall` prints nothing under `.ensemble/telemetry/`.

**Root cause [ran]:** `packages/core/hooks/usage-telemetry.js` writes through `appendLine` (`packages/core/lib/sunstone-mode.js`), which only creates the parent folder and appends. No code path writes an ignore file for `.ensemble/telemetry/`. Sunstone's own `record.js` writes none either (`test/fixtures/sunstone/reference/telemetry/record.js`), so the gap came over in the port; every other `.ensemble/` folder this repository writes (`state/`, `lifecycle-state/`, `pr-review/`) carries its own.
