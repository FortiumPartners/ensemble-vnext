# Functional Verification Report: usage-telemetry-in-sunstone-form

**Source PRD**: docs/TRD/usage-telemetry-in-sunstone-form.md § Intended Change
**Success definition**: .trd-state/usage-telemetry-in-sunstone-form/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 22 total — 22 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 22 of 22 proven — uncovered: none
**Must pass**: 13 of 13 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | The hook `usage-telemetry.js` exists at `packages/core/hooks/`, as a vendored copy at `.claude/hooks/`, and as a symlink at `packages/full/hooks/`, and the hooks manifest registers it on `PostToolUse` with matcher `Skill\|Task\|Agent` and timeout 5 | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs1.txt | 1 |
| FS-2 | Piping a `PostToolUse` payload for tool `Skill` into the hook, with recording on, appends exactly one line with `kind` `skill` and `name` taken from `tool_input.skill`, falling back to `tool_input.name` — the same line the reference `record.js` writes for that payload, `ts` aside | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs2.txt | 1 |
| FS-3 | Piping a `PostToolUse` payload for tool `Agent`, and one for tool `Task`, into the hook, with recording on, appends exactly one line each with `kind` `agent` and `name` from `tool_input.subagent_type` — the same lines the reference `record.js` writes, `ts` aside | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs3.txt | 1 |
| FS-4 | For edge-case payloads — a non-string `session_id`, a `session_id` longer than 100 characters, a `name` that fails the name pattern, a tool outside `Skill`/`Task`/`Agent`, a malformed payload — the hook writes exactly what the reference `record.js` writes (the same line, or no line), with the line serialised the same way (compact JSON, same key order, `\\n` terminated) | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs4.txt | 1 |
| FS-5 | The hook appends to `<project root>/.ensemble/telemetry/usage.jsonl`, where the project root is the one `resolveHookProjectRoot` resolves from the environment, the payload and the working directory — not a path relative to wherever the process happened to start | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs5.txt | 1 |
| FS-6 | With recording off (none of the O2 switches set), the hook writes nothing and creates no `.ensemble/` directory: the append is reached only after the recording decision says on | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs6.txt | 1 |
| FS-7 | With recording on — by each of the switches the O2 decision names, one at a time, including the predecessor's setting that `sunstoneEnabled` reads — the hook appends the line | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs7.txt | 1 |
| FS-8 | The hook never writes to stdout and always exits 0 — for a valid payload, for malformed or empty stdin, and when `../lib/sunstone-mode` cannot be loaded | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs8.txt | 1 |
| FS-9 | The hook's header carries the Apache-2.0 attribution and names `record.js` as the file it reproduces and modifies | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs9.txt | 1 |
| FS-10 | Typing a framework-owned slash command (one for which `_is_framework_owned_command` is true) through the router, in a scaffolded project with recording on, appends exactly one `command` line whose `name` is the command's first word | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs10-13.txt | 1 |
| FS-11 | A prompt that is not a slash command, or a slash command that is not framework-owned, produces no telemetry line from the router | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs10-13.txt | 1 |
| FS-12 | The router records a framework command even when the session id is missing or unsafe — the recording does not depend on `resolve_marker_fields` succeeding; a non-string session id is not passed on, so the line carries `""` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs10-13.txt | 1 |
| FS-13 | The router passes only the prompt's first word to the telemetry process; the command's arguments never reach it or the usage file | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs13-14.txt | 1 |
| FS-14 | A telemetry failure never disturbs the router: if `usage-telemetry.js` is missing, errors, or hangs past 3 s, the router still exits normally and emits the same output it would have emitted without the telemetry call | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs13-14.txt | 1 |
| FS-15 | `.claude/hooks/router.py` is byte-identical to `packages/router/hooks/router.py`, and `.claude/hooks/usage-telemetry.js` to `packages/core/hooks/usage-telemetry.js` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs15.txt | 1 |
| FS-16 | Over the same usage file, with an inventory holding the same names, `usage-stats.js` prints the same text table as the reference `ensemble-stats.js`, byte for byte; over the captured conformance sample `usage.jsonl` that output equals the captured `ensemble-stats-inventory.txt` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs16-17.txt | 1 |
| FS-17 | With `--json`, `usage-stats.js` prints the same JSON as the reference `ensemble-stats.js` for the same inputs, byte for byte, and over the captured sample equals the captured `ensemble-stats-inventory.json` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs16-17.txt | 1 |
| FS-18 | `usage-stats.js` accepts the same arguments as the reference `ensemble-stats.js` (`--dir`, `--inventory`, `--repo`, `--json`) and counts, normalises names and orders rows the same way — including on a usage file with mixed-case and duplicate names, blank lines and malformed lines | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs18.txt | 1 |
| FS-19 | With `--repo`, the zero-use inventory comes from this repository: command names from `packages/core/commands/*.md`, agent names from `packages/full/agents-lib/*.md` (frontmatter `name:`, else the file's base name), and skill names from the first word of each non-blank, non-`#` line of `packages/skills/framework-skills.txt`, all normalised; a repo with no `packages/` directory fails with the reference's error text | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs19.txt | 1 |
| FS-20 | `usage-stats.js`'s help line and its error prefix name `usage-stats` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs20.txt | 1 |
| FS-21 | `test/fixtures/sunstone/reference/telemetry/` holds byte-for-byte copies of Sunstone's `hooks/record.js` and `bin/ensemble-stats.js` at c9a147fe; a test pins each file's SHA-256 and fails if either changes; the fixtures README lists both under "Not outputs"; the differential tests run with no network | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs21.txt | 1 |
| FS-22 | Running `generate-hooks-artifacts.sh` on the committed tree produces no change: the three `settings.json` files and the three `init-project.md` hook tables already carry the new hook as the manifest describes it, and `docs/reference/hooks.md` names `usage-telemetry.js` | .trd-state/usage-telemetry-in-sunstone-form/evidence/fs22.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

