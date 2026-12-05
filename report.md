# Spike: PreToolUse hooks and `onFailure: "block"`

Date: 2026-12-04 · Branch: `feature/32-spike-pretooluse-onfailure-block` (base `main` at f5bc4a2e, plugin 4.17.14) · Installed CLI: 2.1.337

## The question

Since Claude Code 2.1.329, when a `PreToolUse` hook fails (it crashes, exits with a code other than 0 or 2, or times out), a Code Mode script's tool call goes ahead, just as it does outside Code Mode. Before 2.1.329, Code Mode refused the call. A hook that must refuse now has to set `"onFailure": "block"` explicitly. The question is which of Ensemble's hooks need that setting.

## Answer

**Ensemble ships no `PreToolUse` hook at all, so 2.1.329 changes nothing for it today.** Nothing Ensemble registers exists to refuse a tool call. The two guards the prompt names as examples are not hooks:

- **The TRD-edit guard** is a code step inside `/audit-build`, run as `audit-rounds.js trd-guard` ("Guarding the TRD edit" in `packages/core/commands/audit-build.md`; `docs/reference/other-commands.md` row 5a). It compares the TRD's headings before and after the audit's edit, then restores the TRD and stops the run if a heading is gone. No hook event runs it, so a hook-failure policy cannot affect it.
- **No protected-path guard exists.** The last one was the `permitter` `PreToolUse` hook, retired and deleted in 4.1.0. The manifest says it must not be re-added. Its only remaining trace is a test fixture, `SAMPLE_PERMITTER_HOOK` in `test/integration/hooks/parse-hook-events.test.js`.

## Where I looked

| Source | `PreToolUse` entries |
|---|---|
| `packages/core/hooks/hooks.manifest.json` (the one declaration every generated hook block comes from) | 0 |
| `packages/core/templates/claude-directory/settings.json` (generated template a scaffolded project receives) | 0 |
| `packages/full/.claude/settings.json` | 0 |
| `.claude/settings.json` (this repo's vendored runtime) | 0 |
| `packages/full/hooks/hooks.json` (plugin hook file) | 0 (empty `hooks`) |
| `packages/router/hooks/hooks.json` | 0 (`UserPromptSubmit` only) |
| `packages/full/.claude-plugin/plugin.json` | no `hooks` key |
| `hooks:` frontmatter in shipped agents, commands and skills | none |
| `PreToolUse` anywhere else in the repo | only tests, docs and one rebase-engine fixture that shows a *user's own* `PreToolUse` registration being carried forward |

The registered events are `UserPromptSubmit`, `PostToolUse`, `SubagentStart`, `SubagentStop`, `Stop`, `SessionStart`, `SessionEnd` and `PreCompact`.

## The field, confirmed

From https://code.claude.com/docs/en/hooks, read verbatim:

- **Name:** `onFailure`, spelled exactly that way. The docs describe it as: "Whether the action that triggered the hook goes ahead when the hook fails: `"continue"` or `"block"`."
- **Where it goes:** on the individual hook *handler* object inside the `hooks` array, next to `type` and `command`. It does not go on the matcher group. The docs' example: `{ "type": "command", "command": "node", "args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/check-command.js"], "onFailure": "block" }`.
- **Values:** `"continue"` or `"block"`. When the field is unset, a failure lets the action proceed: "On most events, when a hook fails or times out, Claude Code still carries out the action." With `"block"`, a failure acts like exit code 2 on that event.
- **What counts as a failure under `"block"`:** the hook cannot start; it exits with a code other than 0 or 2; it times out; or its output is invalid. HTTP and MCP failures count too.
- **Applies to:** `command`, `http` and `mcp_tool` hooks. It requires v2.1.295 or later, and v2.1.328 or later on `mcp_tool` hooks. It is **not** listed for `prompt` or `agent` hooks. It has **no effect** on `Stop`, `SubagentStop`, `TaskCompleted` or `TeammateIdle`, or on async command hooks.
- **The installed 2.1.337 binary agrees.** Its strings include the handling for `onFailure`, and an unknown value is read as `"block"`: "a hook matcher's onFailure isn't \"continue\" or \"block\", so its callbacks are set to \"block\"".
- **Changelog:** 2.1.328 added `"onFailure": "block"` for `mcp_tool` hooks. 2.1.329 changed Code Mode so that "a PreToolUse hook that errors no longer refuses a script's tool call … set `"onFailure": "block"` on a command, HTTP or MCP tool hook that must refuse." *I did not read these two changelog lines verbatim.* They come from a summary of the very large changelog page. The hooks reference above was read directly and says the same thing.

## Per-hook recommendation (every hook the manifest registers)

None of these hooks needs `"block"`. "Leave unset" means unset, which behaves like `"continue"`.

| Hook (event) | Exists to refuse something? | Recommended `onFailure` | Why |
|---|---|---|---|
| `router.py` (UserPromptSubmit) | Only incidentally. It can relay a block from the command-lifecycle start handlers when `ensemble.sunstoneMetrics` is on. | leave unset (`continue`) | If it failed closed, a crashed or slow router would refuse **every prompt** in the session. Its main job is orientation text and the run-state marker. |
| `formatter.sh` (PostToolUse) | No, it formats files | leave unset | The tool has already run. Blocking would only add an error. |
| `usage-telemetry.js` (PostToolUse) | No, it writes telemetry | leave unset | Best-effort logging |
| `dispatch-ledger.js` (SubagentStart) | No, it writes the ledger | leave unset | Best-effort logging. Blocking would stop subagent launches. |
| `status.js`, `dispatch-ledger.js`, `beads-lifecycle.js` (SubagentStop) | No | leave unset | `onFailure` has no effect on SubagentStop |
| `discipline-stop` (Stop, prompt type) | Yes: it blocks unbacked async claims and mid-command pauses | none possible | Stop is excluded and prompt hooks do not take the field. Its failure policy is already "a judge error or timeout allows" (`async-discipline.md`). |
| `command-log.js`, `notify.sh` (Stop) | No | leave unset | No effect on Stop |
| `session-context.js`, `runtime-refresh.sh` (SessionStart) | No | leave unset | Context loading and refresh |
| `command-log.js` (SessionEnd) | No | leave unset | Closing the log on exit |
| `precompact.js` (PreCompact) | No | leave unset | Writes a checkpoint. Blocking would stop compaction. |
| `notify-complete.sh` | — | not applicable | Invoked by the model, not registered on any event |

## Follow-ups (recorded, not acted on)

1. **Teach the hook generator `onFailure`, so the first guard Ensemble adds fails closed by default.** Add an optional `onFailure` field (`"continue"` or `"block"`) to the `hooks.manifest.json` schema. Have `generate-hooks-artifacts.sh` emit it on the handler object, and only for `command`-type entries. Reject it on `prompt` entries and on `Stop`/`SubagentStop`, where it is a no-op. Add a generator test. Right now nothing would set the field, and a future `PreToolUse` guard would silently fail open under Code Mode. This is the "set it in the generator" fix the prompt anticipated. No current hook needs the value.
2. **Decide whether `router.py`'s lifecycle-start block (Sunstone metrics mode) should ever fail closed.** I recommend not: failing closed would turn a router crash into a session that refuses every prompt. The owner may decide otherwise for metrics mode.
