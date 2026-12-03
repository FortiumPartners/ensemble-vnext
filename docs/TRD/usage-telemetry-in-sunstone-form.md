# TRD: usage-telemetry-in-sunstone-form

**Source PRD**: None — small change decided in the owner's plan: item 5 of `docs/plans/sunstone-metrics/roadmap.md` (workplan sunstone-metrics, feature F-5), 2026-12-02

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | When recording is on, each use appends exactly one line to `<project root>/.ensemble/telemetry/usage.jsonl` in the form Sunstone's `packages/telemetry/hooks/record.js` (c9a147fe) writes: `JSON.stringify({ts, session_id, kind, name})` compact, keys in that order, `\n` after every line; `ts` from `new Date().toISOString()`; `session_id` the payload's string cut to 100 characters, `""` when it is not a string (never null); `kind` `skill` from a PostToolUse on `Skill` (`tool_input.skill`, else `tool_input.name`), `agent` from a PostToolUse on `Agent` or `Task` (`tool_input.subagent_type`), `command` from a typed framework slash command; `name` verbatim and matching `^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$`, else no line | roadmap item 5 brief and acceptance, 2026-12-02 | yes |
| O2 | Recording is on when `ensemble.sunstoneMetrics` is `true`, OR the environment has `ENSEMBLE_TELEMETRY` exactly `1`, OR `<project root>/.ensemble/telemetry/enabled` exists (Sunstone's own switches, `record.js:68`). With none of the three, nothing is written and no `.ensemble/` directory is created | roadmap item 5 brief, acceptance and its OWNER-CALL; out-of-scope fence "no change to what is written when ensemble.sunstoneMetrics ... off" | yes |
| O3 | `command` lines come only from router.py's framework-command check (a prompt whose first word names a `.claude/commands/<name>.md` that this framework owns); a non-framework slash command or a plain prompt writes no line; a missing or unsafe session id still records (with `session_id` `""` or the raw id cut to 100). The router's own output (the run-state marker, the run-state file, the command run log) is unchanged, and a telemetry failure never blocks the prompt | roadmap item 5 brief ("router.py's slash-command branch"); related item "Persistent command run log" | |
| O4 | `packages/core/scripts/usage-stats.js` prints what Sunstone's `packages/telemetry/bin/ensemble-stats.js` prints: same arguments (`--dir`, `--inventory`, `--repo`, `--json`), same text table and JSON shape, same counting, name normalisation and ordering; the zero-use inventory comes from this repository's commands (`packages/core/commands/*.md`), agents (`packages/full/agents-lib/*.md`, where the 13 agent definitions live) and `packages/skills/framework-skills.txt`. Over Sunstone's captured `usage.jsonl`, with an inventory holding the same names as the capture's, its text and JSON output equal Sunstone's captured `ensemble-stats-inventory.txt` and `.json` byte for byte | roadmap item 5 brief and acceptance | yes |
| O5 | Sunstone's own `ensemble-stats.js`, run unchanged over a `usage.jsonl` our hooks wrote, reports the same per-kind counts as `usage-stats.js` over that file | roadmap item 5 acceptance | |

## Intended Change

Today [ran]: nothing in this repository writes `.ensemble/telemetry/` (`grep -rn "telemetry/usage" packages .claude` finds only the format notes and fixtures). There is no PostToolUse hook on `Skill`, `Agent` or `Task` (the one PostToolUse registration is `formatter.sh` on `Edit|Write|MultiEdit`, `packages/core/hooks/hooks.manifest.json`). No `usage-stats.js` exists. The predecessor, "Sunstone mode switch and conformance kit" (#243, merged 2026-12-02, f9b47ffc), already provides the setting, `sunstone-mode.js` (`sunstoneEnabled`, `resolveHookProjectRoot`, `appendLine` with an `allow` override, the `.ensemble/` containment and symlink guard), the captured fixtures under `test/fixtures/sunstone/conformance-samples/`, and the Jest form helper `test/helpers/sunstone-form.js`.

After:

- **A new hook, `packages/core/hooks/usage-telemetry.js`** (vendored copy `.claude/hooks/usage-telemetry.js`, symlink `packages/full/hooks/usage-telemetry.js`), registered in the manifest on `PostToolUse` with matcher `Skill|Task|Agent`, timeout 5. It reads a hook payload on stdin and keeps `record.js`'s `extract()` rules word for word: `UserPromptSubmit` → regex `/^\s*\/([^\s]+)/` on `prompt` → `command`; `PostToolUse` + `Skill` / `Task` / `Agent` as in O1. The project root is `resolveHookProjectRoot({ env: process.env, payload, cwd: process.cwd() })` (Sunstone's hook rule). Recording is on per O2. The line is built exactly as `record.js:74-75` builds it and appended through `sunstone-mode.appendLine(root, '.ensemble/telemetry/usage.jsonl', line, { allow: true })`, which is reached only after the O2 decision. The hook never writes stdout and always exits 0. Its `require('../lib/sunstone-mode')` sits inside the top-level `try`, as `session-context.js` does, so a missing lib still exits 0. The header carries the Apache-2.0 attribution and names `record.js` as the file reproduced and modified.
- **router.py** (`packages/router/hooks/router.py`, byte-identical copy `.claude/hooks/router.py`): a new `record_command_usage(cwd, raw_session_id, prompt)` runs in `main()` after the existing empty-prompt / unscaffolded short-circuit and independently of `resolve_marker_fields` (that function returns early on a missing or unsafe session id, while Sunstone records those with `""` or the raw id). When the prompt is a slash command and `_is_framework_owned_command(first word, cwd)` is true, it runs `node <root>/.claude/hooks/usage-telemetry.js` with stdin `{"hook_event_name":"UserPromptSubmit","session_id":<raw id, only if a string>,"cwd":<cwd>,"prompt":<the first word only>}`, output captured, 3 s timeout, every exception swallowed: the same pattern as `log_command_start`. Only the first word travels, so the prompt's arguments never reach the telemetry process.
- **`packages/core/scripts/usage-stats.js`**: a port of `ensemble-stats.js` (`parseArgs`, `normalize`, `readUsage`, `ranking`, `build`, `render` unchanged in behaviour). Only `readInventory(repo)` differs: it still requires `<repo>/packages/` (same error text), then reads command names from `packages/core/commands/*.md` and agent names from `packages/full/agents-lib/*.md` (frontmatter `name:`, else the file's base name), and skill names from the first word of each non-blank, non-`#` line of `packages/skills/framework-skills.txt`; all normalised. The help line and error prefix name `usage-stats`.
- **`test/fixtures/sunstone/reference/telemetry/`**: byte-for-byte copies of Sunstone's `hooks/record.js` and `bin/ensemble-stats.js` at c9a147fe, so the differential tests run in CI with no network. A test pins each file's SHA-256, so "unchanged" is checked, not assumed. The fixtures README lists them under "Not outputs".
- The generated hook artifacts (three `settings.json`, three `init-project.md` hook tables) are regenerated from the manifest by `generate-hooks-artifacts.sh`, and `docs/reference/hooks.md` gains the new hook.

## Decision

Decision: one Node writer, `usage-telemetry.js`, makes every line, including `command` lines: router.py hands it the first word of the prompt rather than writing JSON itself. Python's `json.dumps` and an ISO timestamp from `datetime` can be made to match `JSON.stringify` and `toISOString`, but two serialisers are two places to drift; one port of `record.js` cannot disagree with itself.

Recording is on when the setting is `true` OR either Sunstone switch is set (OWNER-CALL taken by the planner, in the roadmap item: "a shared setup instruction works on both frameworks"). The combined decision is passed to `appendLine` as `allow: true`; the switch check is not left to `appendLine`'s default, which reads only the setting.

`command` lines are recorded only for framework commands, by reusing `_is_framework_owned_command` rather than a new list. Sunstone's `record.js` records any slash command, but the brief names router.py's framework-command branch, and the zero-use inventory is built from this framework's commands.

The recording call sits in `main()` beside, not inside, `resolve_marker_fields`, so a missing session id still records (`""`), as Sunstone does. The router's run-state behaviour is untouched.

`usage-stats.js` keeps Sunstone's CLI, counting and rendering unchanged and changes only where the inventory comes from, because this repository has no `packages/*/commands/*.yaml`. The byte-for-byte check (O4) therefore builds a small repository in our layout with the same names as Sunstone's capture (`create-prd`; `jest`, `pytest`; `backend-developer`, `frontend-developer`): it proves the counting and the rendering, while the inventory source is ours by design.

The hook is registered in the default state too, so with recording off every Skill or Agent call in a scaffolded project starts one `bash` and one `node` that write nothing. Sunstone registers its recorder the same way; the cost is accepted.

Sunstone's two files are vendored as test references rather than fetched at test time: CI has no clone, and a pinned hash keeps them provably unchanged.

size: 24 files touched (new: packages/core/hooks/usage-telemetry.js, packages/core/hooks/usage-telemetry.test.js, .claude/hooks/usage-telemetry.js, packages/full/hooks/usage-telemetry.js (symlink), packages/core/scripts/usage-stats.js, packages/core/scripts/usage-stats.test.js, test/fixtures/sunstone/reference/telemetry/record.js, test/fixtures/sunstone/reference/telemetry/ensemble-stats.js; changed: packages/core/hooks/hooks.manifest.json, packages/router/hooks/router.py, .claude/hooks/router.py, packages/router/tests/test_router.py, test/fixtures/sunstone/README.md, docs/reference/hooks.md, packages/core/scripts/rebase-engine.test.sh; regenerated: .claude/settings.json, packages/core/templates/claude-directory/settings.json, packages/full/.claude/settings.json, packages/core/commands/init-project.md, .claude/commands/init-project.md, packages/full/commands/plugin-only/init-project.md, packages/core/commands/rebase-project.md, .claude/commands/rebase-project.md, packages/full/commands/plugin-only/rebase-project.md)

predecessor: Sunstone mode switch and conformance kit (merged 2026-12-02, f9b47ffc) already provides: `sunstoneEnabled`, `resolveHookProjectRoot`, `appendLine` with its `.ensemble/` guard, the captured `usage.jsonl` and `ensemble-stats-inventory.*` fixtures, and `expectSameForm`. None is rebuilt; all are reused.
predecessor: Persistent command run log (merged 2026-12-02, 33f67b5a) already provides: the router's subprocess hand-off pattern (`log_command_start`) and the tmp-project test helpers in `test_router.py`. The new call follows that pattern and sits beside it; nothing is rebuilt.

the description asks for a differential run of Sunstone's own ensemble-stats.js over our file beyond the change; kept - the owner marked it as acceptance ("Acceptance: ... Sunstone's own ensemble-stats.js, run unchanged over our file, gives the same counts")
the description asks for a byte-for-byte match of usage-stats.js against Sunstone's captured output beyond the change; kept - the owner marked it as acceptance

absorbed: none
not absorbed: the 4.17.14 shipped-hashes entry missing (rebase-engine.test.sh "generate --check" cases) - a release step; this change works without it

## Non-Goals

- No change to anything written when recording is off (O2), and no `.gitignore` written for `.ensemble/telemetry/` (Sunstone writes none).
- No `UserPromptSubmit` registration of `usage-telemetry.js`: command lines come through router.py only.
- Sunstone's own inventory layout (`packages/<pkg>/commands/*.yaml`) is not supported by `usage-stats.js`.
- The other roadmap items (command lifecycle events, traces, per-agent stats, the end-to-end conformance run) are built separately.
- Sunstone-Partners/ensemble is never modified; its files are copied, unchanged, with attribution.

## Verification Artifacts

None apply — this change writes a local JSONL file and prints a text/JSON report; it renders no screen, follows no design and shows no data from an API. Its proof is the Jest and pytest suites named in the task acceptance criteria.

## Verification Environment

**Environment**: local (`npx jest`, `pytest packages/router/tests`, `node <script>`)
**Refresh**: nothing — tests read the working tree
**Cannot be checked there**: a live Claude Code session firing the PostToolUse hook for real (the fixtures environment could, but the hook's input is the documented payload, driven directly by the tests)

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Should `command` lines also be written for slash commands this framework does not own (Sunstone records every slash command)? | No: the brief names router.py's framework-command branch | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Usage telemetry hook `usage-telemetry.js` (port of Sunstone `record.js` extract + line), registered on PostToolUse `Skill\|Task\|Agent` through the manifest; regenerate hook artifacts; vendor Sunstone's `record.js` and `ensemble-stats.js` as pinned test references | O1, O2 | None | (a) Jest: for each of the three kinds, the hook run on the documented payload with recording on appends exactly one line, and that line equals, field for field with `ts` masked, the line the vendored Sunstone `record.js` writes for the same payload; the file passes `expectSameForm` against `test/fixtures/sunstone/conformance-samples/usage.jsonl`. (b) a 150-character session id is cut to 100; a missing or non-string one gives `""`; a name failing the regex, a non-matching tool and malformed stdin write nothing; stdout is empty and exit is 0 in every case. (c) each of the three switches alone turns recording on; with none of them (setting absent, `false`, or `"true"` as a string; `ENSEMBLE_TELEMETRY` `0` or `true`) nothing is written and no `.ensemble/` directory exists afterwards. (d) the vendored references' SHA-256 equal the recorded values. (e) `generate-hooks-artifacts.sh --check` exits 0 and `.claude/settings.json` has a PostToolUse group with matcher `Skill\|Task\|Agent` running `usage-telemetry.js`; `.claude/hooks/usage-telemetry.js` is byte-identical to the package copy. (f) the vendored copy works where it runs: in a tmp project holding only `.claude/hooks/usage-telemetry.js` and `.claude/lib/sunstone-mode.js`, running it the way the generated command does (`bash -c 'cd <tmp> && .claude/hooks/usage-telemetry.js'`, payload on stdin, `ENSEMBLE_TELEMETRY=1`) appends a line; with `.claude/lib/sunstone-mode.js` removed it exits 0 and writes nothing; `git ls-files -s` shows mode `100755` for both hook copies |
| FIX-002 | router.py records a `command` use for a typed framework slash command through `usage-telemetry.js` | O1, O3 | FIX-001 | pytest, in a tmp scaffolded project with the hook installed and `ENSEMBLE_TELEMETRY=1`: `/implement-trd foo` (framework) writes one line `kind:"command", name:"implement-trd"`; `/ensemble-vnext:implement-trd` writes `name:"ensemble-vnext:implement-trd"`; `/code-review` (not framework) and a plain prompt write none; session id `None` writes `session_id:""`; the returned marker fields and the run-state file are identical with the hook present and absent; recording off writes nothing; a failing `node` leaves the router's output unchanged. `.claude/hooks/router.py` stays byte-identical to the package copy |
| FIX-003 | `packages/core/scripts/usage-stats.js`: port of `ensemble-stats.js`, inventory from this repository | O4, O5 | FIX-001 | Jest: (a) over the fixture `usage.jsonl` with a tmp repository in our layout holding `create-prd`, `jest`/`pytest`, `backend-developer`/`frontend-developer`, `--inventory --repo <tmp>` prints exactly `ensemble-stats-inventory.txt` and with `--json` exactly `ensemble-stats-inventory.json` (byte comparison); (b) over a `usage.jsonl` written by `usage-telemetry.js` (all three kinds, a repeated name, a namespaced name), the vendored Sunstone `ensemble-stats.js --json` and `usage-stats.js --json` give equal `usage`; (c) `--inventory` against this repository with an empty usage file reports 28 zero-use commands, 13 zero-use agents and one zero-use skill per name in `framework-skills.txt` (counts read from disk in the test, and each asserted non-zero); (d) an unknown argument exits 1 with `usage-stats: Unknown argument: X` on stderr; a repo with no `packages/` exits 1 |
| FIX-004 | Documentation: `docs/reference/hooks.md` gains the hook; the fixtures README lists the two vendored references under "Not outputs" with their source paths and commit; the rebase-engine guard counts move by the one new registration | O1 | FIX-001, FIX-002, FIX-003 | `docs/reference/hooks.md` names `usage-telemetry.js`, its event and matcher, the three switches and the file it writes; the README names both references; `bats packages/core/scripts/rebase-engine.test.sh` has no new failure (the two shipped-hashes cases that fail on `main` before this change excepted) |
| AMEND-001 | [test-gap] The hook's Task tool branch (agent kind) and its tool_input.name skill fallback are implemented but no test sends tool_name 'Task' or a Skill payload with only tool_input.name — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/hooks/usage-telemetry.js:46-54 implements both; packages/core/hooks/usage-telemetry.test.js:37-38 and packages/core/scripts/usage-stats.test.js:67-69 use only Agent and tool_input.skill; grep of all three telemetry test files finds no Task or tool_input.name case) | amendment — no objective recorded | None | [test-gap] The hook's Task tool branch (agent kind) and its tool_input.name skill fallback are implemented but no test sends tool_name 'Task' or a Skill payload with only tool_input.name no longer holds |
| AMEND-002 | [test-gap] An unsafe session id (one sanitize_session_id rejects, e.g. '../x') should still produce a command line with the raw id cut to 100; implemented, but no router test feeds such an id — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/router/hooks/router.py:931 calls record_command_usage before resolve_marker_fields; :430-431 forwards any str id; packages/router/tests/test_router.py:1352-1440 (TestRecordCommandUsage) uses only session_id None and 'sess-1') | amendment — no objective recorded | None | [test-gap] An unsafe session id (one sanitize_session_id rejects, e.g. '../x') should still produce a command line with the raw id cut to 100; implemented, but no router test feeds such an id no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/hooks/usage-telemetry.js`, `packages/core/hooks/usage-telemetry.test.js`, `.claude/hooks/usage-telemetry.js`, `packages/full/hooks/usage-telemetry.js`, `packages/core/hooks/hooks.manifest.json`, `.claude/settings.json`, `packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`, `packages/core/commands/init-project.md`, `.claude/commands/init-project.md`, `packages/full/commands/plugin-only/init-project.md`, `packages/core/commands/rebase-project.md`, `.claude/commands/rebase-project.md`, `packages/full/commands/plugin-only/rebase-project.md`, `test/fixtures/sunstone/reference/telemetry/record.js`, `test/fixtures/sunstone/reference/telemetry/ensemble-stats.js`
- **Reuse:** `packages/core/lib/sunstone-mode.js` `sunstoneEnabled`, `resolveHookProjectRoot`, `appendLine(root, file, line, { allow })` [read]; `test/helpers/sunstone-form.js` `expectSameForm` [read]; Sunstone `packages/telemetry/hooks/record.js:18-77` at c9a147fe (extract, NAME_RE, session slice, line shape) [read, clone in the session scratchpad]
- **Replaces:** nothing; no telemetry writer exists [ran]
- **Follow:** hook entry shape of `packages/core/hooks/command-log.js` (stdin JSON, never stdout, exit 0, `module.exports` for tests) [read]; hooks require shared libs as `require('../lib/<module>')` (`status.js`, `session-context.js`) [read]; manifest entry fields as `command-log.js`'s (`file`, `event`, `matcher`, `order`, `timeout`, `registration: "command"`, `shippable: true`, `description`) [read]; regenerate with `packages/core/scripts/generate-hooks-artifacts.sh`, never hand-edit generated blocks [read]; `packages/full/hooks/*.js` are relative symlinks to `../../core/hooks/` [ran]; the new hook must be executable (`chmod +x`), as the generated command runs `.claude/hooks/<file>` directly [inferred from the command-log.js registration]
- **Careful:** Sunstone's `ENSEMBLE_TELEMETRY` check is `=== '1'` exactly; `sunstoneEnabled` reads `true` only for a literal `true`; `appendLine`'s default `allow` reads only the setting, so the combined decision must be passed explicitly. Tests must set `CLAUDE_PROJECT_DIR` or delete it, since it takes precedence over `payload.cwd` [read]. The vendored Sunstone files keep their original bytes: no attribution header is added inside them (the fixtures directory's LICENSE/NOTICE cover them) [inferred]

### FIX-002
- **Touches:** `packages/router/hooks/router.py`, `.claude/hooks/router.py`, `packages/router/tests/test_router.py`
- **Reuse:** `is_slash_command`, `_is_framework_owned_command(command, cwd)` (`router.py:188`, `:347`) [read]; `log_command_start`'s subprocess pattern (`router.py:376-404`) [read]; test helpers `scaffolded_project`, `add_framework_command`, `install_command_log` (`test_router.py:74-86`, `:714-722`) [read]
- **Replaces:** nothing [read]
- **Follow:** call site in `main()` after the `is_empty_prompt(prompt) or not is_scaffolded(cwd)` exit (`router.py:924-927`), before `resolve_marker_fields`; pass the RAW `session_id` (only when it is a `str`), not `sanitize_session_id`'s output [read]; `.claude/hooks/router.py` is a byte-identical copy, not a symlink [ran]
- **Careful:** `resolve_marker_fields` returns before its framework branch when the session id fails `_SESSION_ID_RE` (`router.py:871-872`), which is why the call must not live inside it [read]. The router's stdout must stay untouched: capture the subprocess output [read]. `/ensemble-vnext:implement-trd` resolves to the bare command file (`rsplit(":", 1)[-1]`) while the recorded name keeps the namespace, as Sunstone does [read]

### FIX-003
- **Touches:** `packages/core/scripts/usage-stats.js`, `packages/core/scripts/usage-stats.test.js`
- **Reuse:** Sunstone `packages/telemetry/bin/ensemble-stats.js:13-159` at c9a147fe (ported; `readInventory` replaced) [read]; `test/fixtures/sunstone/conformance-samples/usage.jsonl`, `ensemble-stats-inventory.txt`, `ensemble-stats-inventory.json` [read]; the vendored `ensemble-stats.js` from FIX-001 [inferred]
- **Replaces:** nothing [ran]
- **Follow:** `packages/core/scripts/token-usage.js` and its test as the local shape for a script with a Jest test beside it [read]; command and agent files carry YAML frontmatter with `name:` (`packages/core/commands/plan.md:1-3`, `packages/full/agents-lib/*.md`) [read]; `packages/core/agents/` holds no agent definitions, only a test and `skill-affinity.json` [ran]; `framework-skills.txt` lines are `<name> <role>`, `#` comments [read]
- **Careful:** `packages/core/commands/` also holds `*.test.js` and `__fixtures__/`, and `packages/full/agents-lib/` holds `skill-affinity.json`: read `*.md` only [ran]. Keep `ranking`'s `localeCompare` and the zero-use `.sort()` exactly as Sunstone has them; they differ on purpose [read]. Apache-2.0 header naming the file ported and that it was modified [read: `sunstone-mode.js` header as the pattern]

### FIX-004
- **Touches:** `docs/reference/hooks.md`, `test/fixtures/sunstone/README.md`, `packages/core/scripts/rebase-engine.test.sh`
- **Reuse:** the command-log.js entry added to `docs/reference/hooks.md` by #242 as the pattern [read]
- **Replaces:** nothing [read]
- **Follow:** `rebase-engine.test.sh:745-761` hardcodes plugin and merged registration counts (#242 moved them 10→11 for one new registration) [read]
- **Careful:** `rebase-engine.test.sh` "generate --check" cases 375 and 380 already fail on `main` in this checkout (missing 4.17.14 shipped-hashes entry); do not fix them here [ran]

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

State after `/audit-build` (2026-12-03, 5 of 5 verifiers reporting). Two untested branches it found (the `Task` tool and the `tool_input.name` fallback in the hook, O1; an unsafe session id reaching the router, O3) are findings for the next build pass, not entries here.

- **Product requirements were not checked.** No PRD was supplied to the audit (this TRD's source is roadmap item 5 of `docs/plans/sunstone-metrics/roadmap.md`), so it checked only that the code matches this TRD, not that this TRD matches what the owner asked for. Whether anything in the roadmap item was dropped or narrowed is unchecked.
- A live Claude Code session firing the new PostToolUse hook: out of scope for a local-only audit. The tests drive the hook with the documented payload shape (Sunstone's own capture recipe does the same), not a real session.
- Whether Claude Code delivers a PostToolUse event for `Agent` when the agent runs in the background: assumed to fire on dispatch (one line per use). Needs a live session; not checked.
- `/init-project` and `/rebase-project` are plugin-only (`scaffold-project.sh:632-636` does not vendor them), so in a scaffolded project the router's framework-command check never finds their files and they are never recorded, while the inventory, read from `packages/core/commands/`, still lists them: they always appear as zero-use there. In this repository they record normally. Not exercised in a scaffolded project by this audit.
- CI (`.github/workflows/ci.yml`) runs Jest and BATS but not pytest (re-read 2026-12-03), so the router criteria (FIX-002) are enforced locally only.
