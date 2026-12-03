# TRD: persistent-command-run-log

**Source PRD**: None — small change decided in the sunstone-metrics plan (feature F-3; `docs/plans/sunstone-metrics/roadmap.md` item 3)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A framework slash command run leaves exactly one `start` line and one `end` line in `.trd-state/_command-log.jsonl`, both carrying the same run id (a v4 UUID); the end line has status `complete` and a whole-millisecond `duration_ms` | roadmap item 3 brief and acceptance, 2026-12-02 | yes |
| O2 | A run that ends with `COMMAND STUCK` (notify-complete.sh called with `stuck`) records status `stuck` | roadmap item 3 acceptance | |
| O3 | A run still open when the next framework command starts in the same session, or when the session ends (a SessionEnd hook), gets an end line with status `cancelled` | roadmap item 3 brief and acceptance | |
| O4 | The per-session state file `.trd-state/_command-runs/<session>.json` and the `ENSEMBLE_COMMAND` marker the Stop judge reads behave exactly as before | roadmap item 3 brief and acceptance | yes |
| O5 | Command arguments (and the end summary) are stored with credentials redacted, by the same rules Sunstone uses for its lifecycle payload (`password=hunter2` → `password=[REDACTED]`) | roadmap item 3 brief; OWNER-CALL "Arguments are stored redacted" | |
| O6 | The log is local and gitignored like the dispatch ledger, has a size cap, and rotates | roadmap item 3 brief; OWNER-CALL "The log stays local" | |
| O7 | A failure to write the log never changes router.py's output, notify-complete.sh's exit status, or the session's end | constitution "No blocking hooks"; notify-complete.sh's own contract (exit status belongs to `NOTIFY_ON_COMPLETE`) | |

## Intended Change

Today there is no history of command runs. `router.py` overwrites one state file per session
(`packages/router/hooks/router.py:243-254`, writer `:583`, slash-command branch `:841-859`) and
`notify-complete.sh` overwrites it with `{"state":"none"}` for COMPLETE and STUCK alike
(`packages/core/hooks/notify-complete.sh:85-130`). After this change, an append-only log
`.trd-state/_command-log.jsonl` holds one compact JSON line per event:

- **start** — written by router.py when it sees a framework-owned slash command (the same
  `_is_framework_owned_command` test that opens the state file):
  `{"event":"start","run_id":"<v4 uuid>","command":"<name>","arguments":"<redacted>","session_id":"<id>","cwd":"<abs path>","ts":"<ISO toISOString>"}`
- **end** — written when notify-complete.sh fires, or when a run is cancelled:
  `{"event":"end","run_id":"<same>","command":"<name of the run that started>","session_id":"<id>","status":"complete|stuck|cancelled","ts":"<ISO>","duration_ms":<int>}`,
  plus `"summary":"<redacted, max 200 chars>"` when notify-complete.sh supplied one, and for
  `cancelled`: `"reason":"next-command"` with `"next_command":"<name>"`, or `"reason":"session-end"`.

`command` is the bare name: leading `/` and any plugin namespace removed (`/ensemble-vnext:plan` → `plan`),
the same normalisation `_is_framework_owned_command` already applies.

Checkable: in a scaffolded fixture, `/plan <x>` run headless leaves two lines with one run id
and an integer duration; `notify-complete.sh plan stuck "..."` leaves status `stuck`; a second
framework command in the same session cancels the first; a SessionEnd payload cancels an open
run; `pytest packages/router/tests` and the existing notify-on-complete BATS cases pass with no
edits to their existing assertions.

## Decision

**One implementation, in Node, under `packages/core/hooks/lib/command-log.js`, with a thin
entry `packages/core/hooks/command-log.js`** — the dispatch ledger's layout
(`hooks/dispatch-ledger.js` + `hooks/lib/dispatch-ledger.js`). The entry has three modes:
`start` (JSON on stdin: `cwd`, `session_id`, `command`, `arguments`), `end` (JSON on stdin:
`status`, `summary`; session from `CLAUDE_SESSION_ID`, root from `CLAUDE_PROJECT_DIR` or the
process cwd), and no subcommand = a hook payload on stdin (SessionEnd → cancel the open run).
Every mode prints nothing on stdout and exits 0 (unlike the dispatch ledger's `{"continue":true}`:
SessionEnd ignores stdout, and router.py's stdout is its own JSON).
router.py calls `node <root>/.claude/hooks/command-log.js start` with `subprocess.run` (list
args, JSON on stdin so arguments never appear on a command line, timeout 3s, all errors
swallowed); notify-complete.sh pipes `{"status","summary"}` (built with `jq` when present, else a
`node -e` encoder, never string concatenation) into `node "$(dirname "$0")/command-log.js" end` next to its
existing state-file close, before the `NOTIFY_ON_COMPLETE` early exit, output and status
discarded. Rejected: writing the start line natively in Python — it would duplicate redaction,
rotation and the open-run pointer in two languages.

**Pairing uses an open-run pointer, not a log scan:** `.trd-state/_command-log-open/<session>.json`
= `{"run_id","command","started_at":<epoch ms>}`, written on start, deleted on end. `end` with
no pointer writes nothing (nothing to pair; e.g. a command whose run was never opened).
`duration_ms = max(0, Date.now() - started_at)`. `start` with a pointer present first writes the
`cancelled` / `next-command` end line for it. The pointer lives in its own directory, not in
`_command-runs/`, so the state file's directory is untouched (O4). The end line's `command` is
the run that started, so `/plan --implement` (closed by `/implement-trd`'s notify-complete call)
closes the `/plan` run.

**Session id and root:** the session id must match `^[A-Za-z0-9_.-]+$` and not be `unknown`
(the rule both existing writers apply), else nothing is logged. The project root is resolved
with `hooks/lib/resolve-project-root.js` (`CLAUDE_PROJECT_DIR` first, then walking up from the
given directory to `.claude/` or `.trd-state/`). In hooks `CLAUDE_PROJECT_DIR` is set; in the
Bash tool, where notify-complete.sh runs, it is not (checked in this session), so the end
walks up from its cwd. That agrees with the start whenever the Bash cwd is the project or a
subdirectory of it; a cwd inside a different checkout (another worktree) misses the pointer and
the run stays open — the same limit the state file has today, recorded under Could Not Verify.

**Redaction is a port of Sunstone's `redactText`** (`packages/agent-core/src/lifecycle-hooks/payload.ts`
at Sunstone-Partners/ensemble commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac, lines 20-162:
`REDACTION_MARKER`, `SECRET_PATTERNS`, `SENSITIVE_VARIABLE_NAMES`, `ASSIGNMENT`,
`VARIABLE_REFERENCE`), carried with an Apache-2.0 attribution header naming Sunstone Partners,
the file and the commit. Feature F-6 (to come) reuses it for its payloads.

**Size cap and rotation:** before an append, if the file is non-empty and size + line exceeds
the cap (default 5 MiB, override `ENSEMBLE_COMMAND_LOG_MAX_BYTES` for tests), rename it to
`.trd-state/_command-log.1.jsonl` (replacing any earlier one), then append. One previous
generation is kept. Writes use a single `appendFileSync` per line (O_APPEND).

**SessionEnd hook:** a new `hooks.manifest.json` entry (`file: command-log.js`, `event:
SessionEnd`, timeout 5, shippable), then `generate-hooks-artifacts.sh` regenerates the settings
blocks and init-project tables. It writes one log line and deletes one pointer file; it stages
and commits nothing (constitution Prohibited Pattern 5 is about commits).

`ROUTER_DISABLE` keeps disabling the router entirely, start line included, as it disables the
state file today.

**Adversarial review (applied):** summary moved from argv to stdin; root resolution stated
honestly; the shipped templates that say "there is no SessionEnd hook"
(`packages/core/templates/constitution.md.template:170-171`, `packages/core/templates/CLAUDE.md.template:131-132`)
and the hand-written hook count in `init-project.md` are corrected in FIX-004 — these are
framework templates, not this project's owner-governed constitution; the vacuous gitignore
criterion replaced; a scaffold-wiring criterion added to FIX-004.

**The description's acceptance criteria all describe the change itself; none is beyond it.**
No recent predecessor: the last change to these files on `main` landed 2026-11-21 (#189).

size: 16 files touched (packages/core/hooks/lib/command-log.js [new], packages/core/hooks/command-log.js [new], packages/core/hooks/command-log.test.js [new], packages/router/hooks/router.py, packages/router/tests/test_router.py, packages/core/hooks/notify-complete.sh, test/integration/tests/notify-on-complete.test.sh, packages/core/hooks/hooks.manifest.json, .gitignore, packages/core/templates/gitignore-framework.txt, docs/reference/hooks.md, packages/core/templates/constitution.md.template, packages/core/templates/CLAUDE.md.template, plus the vendored .claude/hooks copies and generator outputs)

## Non-Goals

- No change to `.trd-state/_command-runs/<session>.json`, its format, its writers' behaviour, or the `ENSEMBLE_COMMAND` marker.
- No Sunstone-form output (`.ensemble/…`, lifecycle handlers, `ensemble:<name>` naming): features F-4 and F-6, to come.
- No log on the records ref; no reader or report over the log (later features read it).
- Non-framework slash commands (`/code-review`, `/loop`) open no run and cancel none.

## Verification Artifacts

None apply — this change has no UI, no design frames, no user flow across screens and no data rendered for display; the check skills (verify-design-comparison, verify-flow-as-built, verify-data-fidelity, verify-design-structure) all trigger on those.

## Verification Environment

**Environment**: local (Jest, pytest, BATS over the working tree); fixtures (a headless `claude --print` session in a scaffolded slot) for the end-to-end `/plan` run
**Refresh**: local — nothing; fixtures — `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: `claude --remote` sessions; whether a real interactive session's SessionEnd fires on every exit path (Ctrl-C, terminal close) — only `--print` exit and a piped payload are exercisable

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | The constitution says "There is no `SessionEnd` hook anywhere in the framework as of 4.1.0"; this change adds one (log-only, no commit). That sentence is owner-governed text. | Left the constitution untouched; the readout asks the owner for the one-line factual correction | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the command-log library and entry script (start / end / SessionEnd cancel, open-run pointer, redaction port, size cap and rotation) with Jest tests, and vendor both into `.claude/hooks/` | O1, O2, O3, O5, O6, O7 | None | Jest: `start` then `end --status complete` gives exactly two lines, same run id matching `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`, integer `duration_ms` ≥ the injected elapsed time; `end --status stuck` gives `stuck`; a second `start` in the same session writes a `cancelled`/`next-command` end for the first before its own start; a SessionEnd payload cancels with `session-end` and removes the pointer; the end summary is read from stdin, never argv; `end` with no pointer writes nothing; `password=hunter2`, `--token abc123`, `$GITHUB_TOKEN` and a `ghp_` token are redacted and `FOO=bar`, `password reset flow` and a 40-hex commit id are not (Sunstone's cases); a log over the cap is renamed to `_command-log.1.jsonl` and the new line starts a fresh file; an unwritable `.trd-state` exits 0 with nothing on stdout; session id `unknown` or `../x` logs nothing |
| FIX-002 | router.py writes the start line on a framework-owned slash command, leaving the state file and marker untouched | O1, O4, O7 | FIX-001 | pytest: a framework slash command in a scaffolded tmp project with the entry script present produces one start line whose `command` is the bare name and whose `arguments` are redacted; the state file content and the hook's stdout are identical to a run where the entry script is absent; a non-framework slash command and a plain prompt write no line; a failing or missing `node`/script leaves stdout unchanged; all existing tests pass unedited |
| FIX-003 | notify-complete.sh writes the end line (complete or stuck, with summary) before its `NOTIFY_ON_COMPLETE` early exit, never changing its exit status | O1, O2, O4, O7 | FIX-001 | BATS in `test/integration/tests/notify-on-complete.test.sh`: after a start, `notify-complete.sh plan complete "s"` leaves an end line with the start's run id and status `complete`; `stuck` gives `stuck`; with `NOTIFY_ON_COMPLETE` set to `exit 7` the script still exits 7 and the line is written; with the entry script removed the script's exit status and state-file write are unchanged; existing cases pass unedited |
| FIX-004 | Register the SessionEnd hook, regenerate the hook artifacts, gitignore the log, and document it | O3, O6 | FIX-001 | `hooks.manifest.json` has a SessionEnd entry for `command-log.js`; after `generate-hooks-artifacts.sh` the template and repo `settings.json` carry a `SessionEnd` block running `.claude/hooks/command-log.js`, init-project tables list it, and the manifest/generator Jest and BATS tests pass; `.gitignore` and `gitignore-framework.txt` each carry explicit lines for `.trd-state/_command-log*.jsonl` and `.trd-state/_command-log-open/` (grep finds them; `.trd-state/*` already ignores the paths, so `check-ignore` alone proves nothing); `scaffold-project.sh --plugin-dir packages/full <tmp>` produces a project with `.claude/hooks/command-log.js`, `.claude/hooks/lib/command-log.js` and a `SessionEnd` block in its `settings.json`, and `packages/full/hooks/command-log.js` exists; the "hook scripts / event registrations" count in both `init-project.md` copies is updated; the two templates no longer say there is no SessionEnd hook (they say the one SessionEnd hook only writes the run log and commits nothing); `docs/reference/hooks.md` describes the log, its line shapes, the pointer, rotation and the SessionEnd hook |
| AMEND-001 | [test-gap] No test asserts the repo root .gitignore carries the explicit .trd-state/_command-log*.jsonl and .trd-state/_command-log-open/ lines (FIX-004, objective O6) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: .gitignore:112-113; rebase-engine.test.sh:958-962 covers gitignore-framework.txt only) | amendment — no objective recorded | None | [test-gap] No test asserts the repo root .gitignore carries the explicit .trd-state/_command-log*.jsonl and .trd-state/_command-log-open/ lines (FIX-004, objective O6) no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/hooks/lib/command-log.js`, `packages/core/hooks/command-log.js`, `packages/core/hooks/command-log.test.js`, `.claude/hooks/lib/command-log.js`, `.claude/hooks/command-log.js`
- **Reuse:** `packages/core/hooks/lib/resolve-project-root.js` for the root [read]; the entry/lib split and stdin-payload handling of `packages/core/hooks/dispatch-ledger.js` + `hooks/lib/dispatch-ledger.js` [read]; `crypto.randomUUID()` for the v4 run id (Node 18+) [inferred]; Sunstone `redactText` and its test table (`packages/agent-core/tests/lifecycle-hooks/payload.test.ts:200-400` at c9a147fe) ported to JS/Jest with an Apache-2.0 header [read]
- **Replaces:** nothing — new files [read]
- **Follow:** the session-id rule `^[A-Za-z0-9_.-]+$` and "unknown means write nothing" from `notify-complete.sh:88-104` and router.py `sanitize_session_id` [read]; compact `JSON.stringify` one line + `\n`; key order as in Intended Change; clock injectable for tests
- **Careful:** never print to stdout (SessionEnd hook output and router's stdout must stay clean); every error swallowed, exit 0; arguments arrive on stdin, never argv; a reader must never see a half line — one `appendFileSync` per line

### FIX-002
- **Touches:** `packages/router/hooks/router.py`, `packages/router/tests/test_router.py`, `.claude/hooks/router.py`
- **Reuse:** the framework-command branch in `resolve_marker_fields` (`router.py:841-859`) and `_is_framework_owned_command` (`router.py:347-373`) as the gate; `subprocess` is already imported (`router.py:35`) and used at `:650` [read]
- **Replaces:** nothing; the state-file write and the returned tuple stay byte-identical [read]
- **Follow:** the module's "never raises, degrade silently" style (`write_command_run_state`); arguments = the prompt after the first token, stripped; script path `<abs cwd>/.claude/hooks/command-log.js`, skipped when absent
- **Careful:** tests must unset `CLAUDE_PROJECT_DIR` for the subprocess, or the start lands in the real project; the start call must not write to the hook's stdout (the hook's JSON output) — capture its output; timeout 3s keeps it well inside the hook's 10s budget; the log write must happen whether or not the state write succeeded, and must not alter the returned state

### FIX-003
- **Touches:** `packages/core/hooks/notify-complete.sh`, `test/integration/tests/notify-on-complete.test.sh`, `.claude/hooks/notify-complete.sh`
- **Reuse:** the existing `close_command_run_state` call site (`notify-complete.sh:128-130`) — add a sibling `log_command_run_end` invoked right after it [read]
- **Replaces:** nothing [read]
- **Follow:** the function-with-`return 0` pattern and `debug` logging already in the script; `command -v node` guard; `>/dev/null 2>&1 || true`
- **Careful:** tests must unset `CLAUDE_PROJECT_DIR`, or the log lands in whatever project it names; `set -uo pipefail` is on — a failing node call must not abort or change `$?`; the script's exit status is contractually `NOTIFY_ON_COMPLETE`'s [read]

### FIX-004
- **Touches:** `packages/core/hooks/hooks.manifest.json`, `packages/core/templates/claude-directory/settings.json`, `.claude/settings.json`, `packages/core/commands/init-project.md`, `.claude/commands/init-project.md`, `.gitignore`, `packages/core/templates/gitignore-framework.txt`, `docs/reference/hooks.md`, `packages/core/templates/constitution.md.template`, `packages/core/templates/CLAUDE.md.template`
- **Reuse:** `packages/core/scripts/generate-hooks-artifacts.sh` regenerates settings blocks, init-project tables and `packages/full/hooks/` symlinks from the manifest [read]; the dispatch-ledger and `_command-runs/` gitignore comments as the wording pattern (`.gitignore:93-106`) [read]
- **Replaces:** nothing [read]
- **Follow:** manifest entry shape of `session-context.js` (SessionStart); never hand-edit generated blocks
- **Careful:** tests that count manifest entries or events, or check shipped hashes (`generate-shipped-hashes.sh`), may need their expectations updated — run the full Jest and BATS hook suites; `.trd-state/*` already ignores the files at the repo root, so the explicit lines are for clarity and for the scaffold template

### AMEND-001

- **Touches:** `packages/core/hooks/command-log.test.js`
- **Follow:** the file's existing `describe` blocks; read the repo-root `.gitignore` and `packages/core/templates/gitignore-framework.txt` from disk, and confirm with `git check-ignore` [read]
- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

Updated by the delivered-code audit (2026-12-02). Five of five verifiers reported. Every
objective (O1-O7) was found built with a test, except one thin proof listed in the audit
readout; the items below are what the audit did not or could not check.

- **No PRD exists for this change**, so the audit checked the code against this TRD only. Whether
  the TRD itself captures the roadmap item 3 brief (`docs/plans/sunstone-metrics/roadmap.md`)
  in full, with nothing dropped, was not checked.
- **The redaction port's source was not compared.** The Sunstone files it cites
  (`packages/agent-core/src/lifecycle-hooks/payload.ts:20-162` and
  `packages/agent-core/tests/lifecycle-hooks/payload.test.ts:200-400` at c9a147fe) live in the
  external `Sunstone-Partners/ensemble` repository, and no local checkout exists. The port and
  its Jest cases are present here; that they match the source line for line is unverified.
- Whether Claude Code fires SessionEnd on every way a session can end (terminal closed, killed
  process); a run whose session dies without it stays open in the pointer until the next
  framework command in that same session id, which never comes — its start line then has no
  end line. Platform behaviour; not testable from this repository.
- A framework command started by the model through the Skill tool (not typed) fires no
  `UserPromptSubmit`, so it gets no start line and its notify-complete.sh call writes nothing;
  the state file has the same limit. Chained commands are inside a typed run and are covered
  by it. A known limit of the design, not a delivery gap; the audit did not exercise it.
- A Bash cwd inside a different checkout from the session's project (another worktree)
  resolves a different root at the end, so the run stays open. Known limit; not exercised.
- Two sessions rotating the log at the same instant can lose the earlier generation; accepted
  as best effort for a local operational log. Not exercised.
