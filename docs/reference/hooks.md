# Hooks reference

Every hook the framework installs into a project, what fires it, what it reads and writes, what
it puts into the model's context, and whether it can stop anything. For *why* hooks exist at
all, read [CONCEPTS §9, "Hooks reinforce and guard the process"](../guides/CONCEPTS.md). This
page is the mechanism.

**Legend for the Kind column in the tables below:**
*code* — a script decides it deterministically, the same way every time.
*model* — a model's judgement decides it.
*you* — the owner decides it (an env var you set, a command you run).

Eleven of the twelve entries are *code*. One, the Stop discipline judge, is *model*. Every event
hook exits 0 on every path, including its own errors, and only two things can stop anything:
the judge (§6), and `router.py` when `ensemble.sunstoneMetrics` is `true` and a command
lifecycle start handler in `.ensemble/hooks.yaml` blocks the command (§10c; the router still
exits 0, the block is in its output). The twelfth entry, `notify-complete.sh`, is not an event
hook at all (§7), so its exit code reaches only the command that ran it. The lifecycle `trust`
command (§10c) is not a hook either: you run it in a terminal, and it has its own exit code.

---

## 1. Where the hook set is declared

There is one declaration, and three things are generated from it.

| Step | What happens | Kind | Where it lives |
|---|---|---|---|
| 1 | Every hook is an entry in the manifest: event, matcher, order, timeout, `hookType` (command or prompt), and for the prompt hook a `promptFile` and `model` | *code* | `packages/core/hooks/hooks.manifest.json` |
| 2 | The Stop judge's prompt is built from a hand-written source: one scope line is prepended, a closing banner and the JSON answer contract are appended | *code* | `packages/core/hooks/prompts/build-judge-prompts.js` `buildStopDisciplinePrompt()`; source `discipline-stop.source.md`, output `discipline-stop.prompt.md` |
| 3 | The generator rewrites the `"hooks"` key of three `settings.json` files, inlining the built prompt text into the prompt hook's `"prompt"` field | *code* | `packages/core/scripts/generate-hooks-artifacts.sh` `build_hooks_block()`; targets are the template `packages/core/templates/claude-directory/settings.json`, this repo's `.claude/settings.json`, and `packages/full/.claude/settings.json` |
| 4 | The same generator rewrites the hook tables in `init-project.md` and `rebase-project.md`, and keeps `packages/full/hooks/` symlinks in step with the shippable entries | *code* | same script, sections "2/3" and "packages/full/hooks/ symlinks" |
| 5 | `/init-project` and `--refresh` copy the hooks into a project's `.claude/hooks/` and the settings block into its `.claude/settings.json` | *code* | `packages/core/scripts/scaffold-project.sh` |

Every command hook runs as
`bash -c 'cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" && .claude/hooks/<file>'`
(`generate-hooks-artifacts.sh`, `CD_WRAPPER`), so it always starts at the project root.
Inside, the Node hooks re-resolve the root with `lib/resolve-project-root.js`: `$CLAUDE_PROJECT_DIR`
if it is a directory, otherwise the nearest ancestor holding `.claude/`, `.trd-state/` or `.git/`.

**The plugin itself registers no hooks.** `packages/full/hooks/hooks.json` is `{"hooks": {}}`.
Hooks run from the project's vendored `.claude/settings.json`, which is why a project that was
never scaffolded gets none of them.

`settings.json` also carries one setting the Stop judge depends on:
`env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP = "1"` (template line 5). `scaffold-project.sh` adds it on
refresh only when it is absent (`env.setdefault(...)`, line 1299), so a value you set yourself
survives. What it does is in §6.4.

---

## 2. Every hook at a glance

| Hook | Event (order) | Type | Timeout | Can block? | Reads | Writes | Puts into model context |
|---|---|---|---|---|---|---|---|
| `router.py` | UserPromptSubmit (1) | command | 60 s | only when a lifecycle start handler blocks (§10c) | the prompt, `cwd`, `session_id`; `.trd-state/_command-runs/<session>.json`; `current.json`; `<feature>/closed.json` and `implement.json`; on a stale `active` record for a framework-owned command, a tail of `dispatch.jsonl`/`_dispatch.jsonl` | `_command-runs/<session>.json` = `active`, only on a slash-command prompt; on a framework-owned one, a `start` line in `.trd-state/_command-log.jsonl` (through `command-log.js start`, §10a); passes the start reply on (a `systemMessage`, or a block's `decision` and `reason`) and, on a block, writes the run state back to `none` | the `ENSEMBLE_COMMAND` marker line (the run-state signal the Stop judge reads) on every qualifying prompt; on non-slash prompts only, the orientation hint, plus the in-flight addendum when a feature is unfinished. All three are described in §5 |
| `formatter.sh` | PostToolUse on `Edit\|Write\|MultiEdit` (1) | command | 30 s | no | the hook payload | the edited file, reformatted in place | nothing |
| `usage-telemetry.js` | PostToolUse on `Skill\|Task\|Agent` (2) | command | 5 s | no | the hook payload, `ensemble.sunstoneMetrics` in `.claude/settings.json`, `ENSEMBLE_TELEMETRY`, `.ensemble/telemetry/enabled` | one line in `.ensemble/telemetry/usage.jsonl`, and that folder's `.gitignore` when absent, only when a switch is on (§10b) | nothing |
| `dispatch-ledger.js` | SubagentStart (1) | command | 5 s | no | `current.json` | a `start` row in `.trd-state/<feature>/dispatch.jsonl` | nothing |
| `status.js` | SubagentStop (1) | command | 5 s | no | every `.trd-state/*/implement.json` | those files: `session_id` cleared, `cycle_position` advanced one step | nothing |
| `dispatch-ledger.js` | SubagentStop (3) | command | 5 s | no | `current.json` | a `stop` row in `dispatch.jsonl` | nothing |
| `beads-lifecycle.js` | SubagentStop (4) | command | 5 s | no | `ensemble.beads` in `.claude/settings.json`, the agent's `.meta.json` label, `<feature>/beads.json` | `br close` then `br sync --flush-only` for a `task:<ID>` label; a failed call is one line in `<feature>/beads-log.jsonl`; nothing at all when `ensemble.beads` is not `true` (§10d) | nothing |
| `discipline-stop` | Stop (1) | **prompt**, `claude-sonnet-5` | 60 s | **yes** | the Stop payload and the conversation, including every `ENSEMBLE_COMMAND` line | nothing | on a block, the reason, which the session must answer |
| `notify.sh` | Stop (4) | command | 60 s (your command: 30 s) | no | `$NOTIFY_ON_STOP`, the payload | whatever your command does | nothing |
| `session-context.js` | SessionStart (1) | command | 5 s | no | `current.json`, the state file it names, `<feature>/closed.json` | `export CLAUDE_SESSION_ID=…` into `$CLAUDE_ENV_FILE` | the in-flight feature brief |
| `command-log.js` | SessionEnd (1) | command | 60 s | no | `session_id`, `cwd`, `transcript_path`; `.trd-state/_command-log-open/<session>.json`; with `ensemble.sunstoneMetrics` on, also `.ensemble/hooks.yaml`, `~/.ensemble/trusted-hooks.json`, `.ensemble/lifecycle-state/<safe>.json` and `.trd-state/_lifecycle-pending/<session>.json` | one `end` line (`cancelled`, reason `session-end`) in `.trd-state/_command-log.jsonl`; deletes the pointer; commits nothing. With the setting on: starts the detached trace writer (§10a), runs the trusted end handlers (under a 45 s budget) for a recorded or cancelled end, deletes both lifecycle files, prints a `systemMessage` when a handler failed | nothing |
| `command-log.js` | Stop (2) | command | 60 s | no | `ensemble.sunstoneMetrics` first, and nothing else when it is off. With it on and a pending end: `.trd-state/_lifecycle-pending/<session>.json`, `.ensemble/lifecycle-state/<safe>.json`, `.ensemble/hooks.yaml`, `~/.ensemble/trusted-hooks.json` | deletes the marker and the in-flight file before any handler runs, then runs the end handlers under a 45 s budget (§10c); prints a `systemMessage` when a handler failed | nothing |
| `runtime-refresh.sh` | SessionStart (2) | command | 10 s | no | `~/.claude/plugins/installed_plugins.json`, `ensemble.version` in `.claude/settings.json`, every `implement.json` | the vendored `.claude/` components, through `scaffold-project.sh --refresh` | one line: refreshed, deferred, or failed |
| `precompact.js` | PreCompact (1) | command | 5 s | no | `current.json`, `implement.json` | appends a checkpoint to `.trd-state/<feature>/session-log.md`; a `_session-log.md` is also written, locally only, to `refs/ensemble/records/_shared` | nothing (PreCompact accepts no context) |
| `notify-complete.sh` | none: a command runs it | script | none | no | `$CLAUDE_SESSION_ID`, `current.json`, git, tmux | `_command-runs/<session>.json` = `none`; the open run's `end` line in `.trd-state/_command-log.jsonl` (through `command-log.js end`, §10a, which with `ensemble.sunstoneMetrics` on also starts the detached trace writer); then runs `$NOTIFY_ON_COMPLETE` | nothing |

The order numbers have gaps (Stop has 1, 2 and 4) because retired hooks left them. **Order is the
order the entries are written in `settings.json`, not a promise that one finishes before the
next starts.** Claude Code runs the hooks matched on one event in parallel, so nothing here
should rely on it; see the note at the end on `dispatch-ledger.js`.

Every hook but the judge has a kill switch you can set (*you*): `ROUTER_DISABLE`,
`FORMATTER_HOOK_DISABLE`, `ENSEMBLE_DISPATCH_LEDGER_DISABLE`, `STATUS_HOOK_DISABLE`,
`NOTIFY_HOOK_DISABLE`, `ENSEMBLE_SESSION_CONTEXT_DISABLE`, `ENSEMBLE_RUNTIME_REFRESH_DISABLE`,
`ENSEMBLE_PRECOMPACT_DISABLE`, each `=1`. The judge has none: a prompt hook runs inside the
platform with no environment of ours (`.claude/rules/async-discipline.md`, "Override").

---

## 3. One session, start to finish

The diagram of which hook fires at which moment in a session is in
[CONCEPTS §9, "Hooks reinforce and guard the process"](../guides/CONCEPTS.md#9-hooks-reinforce-and-guard-the-process).
The two tables below walk the same moments in words, with the file behind each step.

### 3.1 Opening a session and starting a command

Steps 1–2 and step 3 are two SessionStart hooks; Claude Code starts them in parallel, so
neither waits for the other.

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | `session-context.js` writes `export CLAUDE_SESSION_ID=<id>` into `$CLAUDE_ENV_FILE`, first and unconditionally, so every later Bash call in the session can see the id. `notify-complete.sh` needs it (§7) | *code* | `session-context.js` `main()`, first `try` block |
| 2 | If `.trd-state/current.json` exists, it prints the PRD, TRD and branch, then either a `Closed:` line (the feature has a close record) or a task tally from `implement.json`: done/total, failed, the in-progress task and its stage, the phase cursor, the last checkpoint commit | *code* | `closedFeatureLine()`, `summarizeImplementState()`, `lastCheckpointSummary()` |
| 3 | `runtime-refresh.sh` decides whether to update the project's vendored `.claude/` (§4) | *code* | `runtime-refresh.sh` `main()` |
| 4 | Your prompt reaches `router.py`. A slash command opens a run record and gets only the marker; any other prompt gets the marker plus the orientation hint (§5) | *code* | `router.py` `main()`, `resolve_marker_fields()` |

### 3.2 During the command, and its last turn

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | Each `Edit`, `Write` or `MultiEdit` fires `formatter.sh` on the edited file (`tool_input.file_path`, tried first), which picks a formatter by file extension (Prettier, ruff, gofmt, rustfmt, shfmt and others) if one is installed. Prettier runs only when the project declares a Prettier config (`.prettierrc*`, `prettier.config.*`, or a `"prettier"` key in `package.json`); without one it would rewrite whole files in its default style | *code* | `formatter.sh` `parse_file_path()`, `has_prettier_config()`, `get_formatter_command()` |
| 2 | Each subagent's start and stop are appended to the dispatch ledger (§8) | *code* | `dispatch-ledger.js` `main()` |
| 3 | Each subagent stop also runs `status.js` (§9) | *code* | `status.js` `main()` |
| 4 | Before the platform compacts the conversation, `precompact.js` appends a checkpoint (§10) | *code* | `precompact.js` `main()` |
| 5 | On its final turn, a workflow command runs `.claude/hooks/notify-complete.sh "<cmd>" "<complete\|stuck>" "<summary>"` itself; it is not an event hook. That closes the run record (§7) | *model* follows the command's prose; the script is *code* | `.claude/rules/command-status.md` "Path B"; all 27 command files call it (a chained run skips it, because it marks the run finished) |
| 6 | Every turn end fires Stop: the judge (§6), `command-log.js` (§10c; it does nothing unless `ensemble.sunstoneMetrics` is `true` and a command just ended) and `notify.sh` (§7). They run in parallel | *model* / *code* | manifest entries `discipline-stop.js`, `command-log.js`, `notify.sh` |

---

## 4. Runtime refresh (SessionStart, order 2)

A project's `.claude/` is a copy of the plugin made at `/init-project` time. This hook keeps it
current without ever adding or removing components; that stays `/rebase-project`'s job.

| Check, in the order evaluated | What stops the refresh | Result | Where |
|---|---|---|---|
| Plugin installed | no `full@ensemble-vnext` entry in `installed_plugins.json`, or no entry whose install path exists | silent | `check_plugin_and_version()` |
| Version | the plugin's version is not strictly newer than `ensemble.version` in `.claude/settings.json` (equal, older, unparseable, or `ensemble.version` missing) | silent | same function |
| Self-repo | the project *is* the plugin's source checkout | silent | `is_self_repo()` |
| Work in flight | any `.trd-state/*/implement.json` has an `in_progress` task whose timestamp (`started_at`, or `last_advanced` when `started_at` is absent) is within 30 minutes. A task with no parseable timestamp counts as in flight | one line: "refresh deferred — task X is in_progress" | `find_in_flight_task()` |

When all four pass it runs `scaffold-project.sh --refresh` from the installed plugin (silently
skipping the refresh if the plugin has no such script) and reports
what changed, e.g. "ENSEMBLE runtime refreshed 4.9.0 → 4.10.1 — 3 commands, 1 hook updated",
followed by **"Changes take effect in the NEXT session"**: Claude Code loads `.claude/` before
SessionStart hooks run. A failing scaffold produces a one-line "refresh unavailable… run
/rebase-project" notice.

The version check is what stops two teammates on different plugin versions from overwriting
each other's committed files back and forth: a refresh only ever moves forward.

---

## 5. The router: orientation hint and command marker (UserPromptSubmit)

`router.py` does two independent things on each prompt, and emits both through
`hookSpecificOutput.additionalContext`.

```mermaid
flowchart TD
    P["Prompt submitted"] --> E{"Empty prompt, or no .claude/rules and no .trd-state?"}
    E -- yes --> N["Inject nothing"]
    E -- no --> S{"Usable session id?"}
    S -- no --> U["Marker: state=unknown session=unknown"]
    S -- yes --> C{"Prompt starts with a slash?"}
    C -- yes --> W["Write run record: state active, command, feature, timestamp"]
    W --> MA["Marker: state=active command= feature="]
    C -- no --> R["Read run record"]
    R --> MR["Marker: active, none or unknown"]
    MA --> H1["Marker only, no hint"]
    MR --> H2["Marker, then the orientation hint"]
    U --> H3["Marker, plus hint if not a slash prompt"]
```

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | Nothing at all is injected for an empty prompt or a project with neither `.claude/rules/` nor `.trd-state/` | *code* | `is_empty_prompt()`, `is_scaffolded()` |
| 2 | The session id must match `^[A-Za-z0-9_.-]+$` before it becomes part of a file path; otherwise the marker says `unknown` and nothing is written | *code* | `sanitize_session_id()` |
| 3 | A prompt starting with `/` writes `.trd-state/_command-runs/<session>.json` = `{"state":"active","command":"/x","feature":"…","ts":"…"}` atomically (temp file and rename). `feature` is the TRD file name from `current.json`. If the write fails, the marker says `state=unknown` | *code* | `resolve_marker_fields()`, `write_command_run_state()`, `derive_feature()` |
| 4 | Any other prompt reads that file back (§5.1) | *code* | `read_command_run_state()` |
| 5 | The marker is one line: `ENSEMBLE_COMMAND state=<active\|none\|unknown> session=<id>`, plus `command=` and `feature=` only when active. A value containing whitespace or `=` is dropped, so a crafted TRD file name cannot forge a second `state=` field | *code* | `build_marker()`, `is_safe_marker_value()` |
| 6 | On a non-slash prompt the orientation hint follows the marker. On a slash prompt it is left out, because the command carries its own instructions | *code* | `should_skip()` |

**The orientation hint** (`FRAMEWORK_HINT`) is a fixed text of seven bullets: FLOW (which
command fits: `/plan`, `/sweep`, `/amend`, `/task` for a job whose output is findings rather than
code, or the full pipeline through `/audit-build`, which closes the feature when it passes, with
`/refine-verification` and `/verify-build` between them when verification falls short),
SKILLS + SUBAGENTS, GOVERNANCE, SAY IT PLAINLY, PROPORTION, CLOSE THE TURN, DECIDE, DON'T DEFER.
It names choices, not agents: the old keyword routing that recommended specific agents misfired
and was removed (module docstring).

**The in-flight addendum** (`IN_FLIGHT_HINT`) is appended when a feature is still unfinished,
and steers an issue found in that feature's path towards `/amend` rather than a new `/plan`.
"Unfinished" is decided by `feature_in_flight()` from disk: the feature named in `current.json`
counts as finished if it has a `closed.json`, if its TRD path is under `docs/TRD/completed/`,
or if every task in its `implement.json` is `success`. A feature with no `implement.json` yet
(still being written up) counts as in flight.

### 5.1 The run-state record

This file is the only thing that tells the Stop judge "a workflow command is running right now".
`current.json` cannot: it keeps pointing at a feature long after its commands finish.

```mermaid
stateDiagram-v2
    [*] --> none: no file for this session
    none --> active: router.py sees a slash prompt
    unknown --> active: router.py sees a slash prompt
    active --> active: another slash prompt, timestamp renewed
    active --> none: notify-complete.sh on COMMAND COMPLETE or STUCK
    unknown --> none: notify-complete.sh
    active --> unknown: read more than 30 minutes after ts, and no fresh sign of life
    active --> active: read within the ceiling of ts, or (framework command only) within 30 minutes of the session's last ledger activity since ts
    none --> unknown: file unreadable or malformed
```

| Transition | Who | Kind | Where |
|---|---|---|---|
| `active` is written | `router.py`, on any prompt starting with `/`, ensemble command or not | *code* | `resolve_marker_fields()` |
| `none` is written | `notify-complete.sh`, when the command runs it on its final turn | *code*, triggered by *model* following the command | `notify-complete.sh` `close_command_run_state()` |
| `active` reads as `unknown` | `router.py`, when the record's `ts` is more than 1,800 s (30 minutes) old, in the future by more than that, or missing — **unless** the command is one of this framework's own and the session's dispatch ledger still shows a sign of life within the ceiling (see below) | *code* | `ACTIVE_RUN_CEILING_SECONDS`, `_active_is_stale()`, `_is_framework_owned_command()`, `_last_sign_of_life_is_fresh()` |
| a missing file reads as `none`; an unreadable one as `unknown` | `router.py` | *code* | `read_command_run_state()` |

`unknown` is computed when the file is read; the file itself still says `active`. This read
path never writes.

**The liveness extension (command-run-liveness, FIX-001).** A stale `active` record used to
degrade to `unknown` unconditionally — the common cause being a non-ensemble slash command
(`/code-review`, `/simplify`, `/loop`, `/run`) that opens a record nothing ever closes, so the
ceiling had to apply to everyone. Now the router first checks whether the record's `command`
is **framework-owned**: `.claude/commands/<name>.md` exists under the project root and its
text contains `notify-complete.sh`, meaning the command closes its own run. Only a
framework-owned command gets the extension; `/code-review` and the like still lapse at a flat
30 minutes from when they opened, exactly as before (this is what keeps a session that just
runs other slash commands from staying `active` forever).

For a framework-owned command, the router also reads the session's **dispatch ledger** — the
same file `dispatch-ledger.js` writes, at the same path its `ledgerPath()` resolves
(`.trd-state/<feature>/dispatch.jsonl` from `current.json`'s TRD basename, plus the ledger of
the feature the record was opened under, plus the shared `.trd-state/_dispatch.jsonl` always) — tailing the last 64 KB of each and skipping a partial
first line. It looks for this session's rows timestamped at or after the record's `ts`: either
a `start`/`stop` row in that window, or an agent whose last row is a `start` (the
`openAgents()` reading, so a resumed agent counts) that is itself less than 4 hours old (`OPEN_AGENT_LIVENESS_CEILING_SECONDS`). If the newer of `ts`
and that activity is within 30 minutes of now, the record reads `active`; otherwise `unknown`.

This closes the gap that motivated it: a long `/implement-trd` phase workflow has no `Stop`
event between dispatching a wave of subagents and the wave's result arriving, so 30 minutes in
Judgment B (§6, case B) used to switch off mid-command. Now it stays on as long as the
session's own dispatch ledger keeps showing agents starting or stopping. A crashed or
interrupted framework command lapses to `unknown` 30 minutes after the session's last ledger
activity — which is not "30 minutes after it opened", as it was before this change. The ledger
does not say which command dispatched an agent, so any agent the session dispatches afterwards,
in ordinary conversation included, keeps the interrupted run `active` (and case B on) until
the next slash command reopens the record. The TRD records this as accepted, not absorbed.

---

## 6. The Stop judge: `discipline-stop`

One prompt-type hook, run by the platform's own model evaluator on `claude-sonnet-5`, every time
the lead session ends a turn. There is no judge on SubagentStop (removed 2026-08-28). Its rules
come from `.claude/rules/async-discipline.md` (case A) and `.claude/rules/autonomy.md` (case B);
the text the model actually sees is `packages/core/hooks/prompts/discipline-stop.source.md`,
about 4 KB.

### 6.1 How the platform asks the question

A prompt-type Stop hook is not given its prompt as free-standing instructions. Claude Code sends
the recent conversation, then asks "has the following stopping condition been satisfied?" with
the prompt as `Condition: <prompt>`, under a system prompt that says to answer
`{"ok": false, "reason": "insufficient evidence in transcript"}` whenever evidence is unclear.
So by default, unclear means **block**. (Read from the Claude Code 2.1.283 binary, not from its
docs; reproduced in `test/discipline-corpus/replay/score.py`, `SYSTEM_STOP_CONDITION` and
`STOP_QUESTION`.)

The prompt is written for that frame. It opens by scoping itself to cases A and B and nothing
else, such as a `/goal` condition (the line `build-judge-prompts.js` prepends, `STOP_OPEN_LINE`).
It states the condition as "the agent may stop unless… case A or case B", says that finding no
violation *is* the evidence, and ends by asking for exactly
`{"ok": true, "reason": "no case A or B"}` or `{"ok": false, "reason": "…"}` (`STOP_CLOSE_BANNER`).
The payload (including `last_assistant_message`, `stop_hook_active`, `background_tasks`,
`session_crons`, `session_id`) is substituted at `$ARGUMENTS` under `## Payload`.

### 6.2 The decision

```mermaid
flowchart TD
    S["Lead session ends a turn"] --> G{"stop_hook_active is true?"}
    G -- yes --> OK["Allow"]
    G -- no --> A1{"Final message promises work?"}
    A1 -- no --> B0
    A1 -- "now, unconditionally" --> A2{"A tool call this turn started it?"}
    A2 -- yes --> B0
    A2 -- no --> A3{"A STUCK report the agent cannot clear?"}
    A3 -- yes --> B0
    A3 -- no --> BA["Block: case A"]
    A1 -- "after an event" --> A4{"Something will wake the session for that event?"}
    A4 -- yes --> B0
    A4 -- no --> BA
    B0{"Last matching ENSEMBLE_COMMAND says state=active?"} -- no --> OK
    B0 -- yes --> B1{"Asks permission for its own next step, answer obviously yes?"}
    B1 -- no --> OK
    B1 -- yes --> B2{"Irreversible, outward-facing, or stuck?"}
    B2 -- yes --> OK
    B2 -- no --> BB["Block: case B"]
```

| # | Rule | Kind | Where in `discipline-stop.source.md` |
|---|---|---|---|
| 1 | `stop_hook_active: true` (this turn follows a block from this hook) means allow | *model* | "Deciding" |
| 2 | **Case A, "now".** A promise to do something with no condition ("I'm running the tests", "next: run the tests") must have been started by a tool call since your last message. A task already running before this turn does not count. Stopping a running command partway and naming the agent's own next step is such a promise, even if it points at a resume command; a STUCK report is the exception | *model* | "Case A", "Now." |
| 3 | **Case A, "after an event".** A promise to act or be woken once something happens is kept if something will bring the session back: any `session_crons` entry, a live `background_tasks` entry, or something the conversation shows was started and has not finished (`Monitor`, a `run_in_background` shell job, a background agent or skill). It must plausibly be what the message waits on. An event you cause (your reply, an approval) also counts | *model* | "Case A", "After an event." |
| 4 | Not case A: reporting what was done or failed, saying what *you* could run next, a plan put to you, discussing the rule itself, a running task the platform armed on its own (such as the live-updates watch armed when an artifact is published: no sign of a promise, and it keeps none for other work; a `Monitor` the agent itself called still counts) | *model* | "Case A", last paragraph |
| 5 | **Case B** applies only if the last `ENSEMBLE_COMMAND` line whose `session=` matches the payload's `session_id` says `state=active` | *model* reading *code*'s marker | "Case B", first line |
| 6 | Then block a message that stops to ask permission for the running command's own next step when the answer is obviously yes ("Should I continue to phase 2?", "Say the word and I'll…") | *model* | "Case B" |
| 7 | Never case B: naming or recommending your next command, offering a choice between next commands, declining something with a reason, asking before anything irreversible, destructive, outward-facing or touching production, reporting being stuck | *model* | "Case B", "Never case B" |
| 8 | Unsure means allow. So does a case where the remedy would be to do what the message declined or asked approval for | *model* | "Deciding" |

A block reason is written to the agent in the second person, names the case, quotes the
offending fragment, and says what to do instead: for A, do the work now or dispatch it for real
(`Agent({run_in_background: true})` or `ScheduleWakeup`), or, if the promise was a slash
command, drop the claim; for B, delete the question and end on the decision. Every reason ends
with two fixed lines, one of which lets the agent answer "My answer stands — <why>" if the block
was wrong. The CLI shows a block as `Stop hook error: [<prompt>]: <reason>`; that label is an
upstream display issue (anthropics/claude-code#62139), not a failure.

### 6.3 When case B applies

Case B only ever fires while a command is known to be running, which means an `active` record
younger than 30 minutes, or, for a framework-owned command, one whose session showed
dispatch-ledger activity within the last 30 minutes (§5.1). Everywhere else (ordinary conversation, `state=none`,
`state=unknown`, no marker at all) only case A is judged. This direction was chosen on
2026-09-24 after the opposite default was measured blocking about one stop in five, almost all of
them correct turns (`.claude/rules/autonomy.md`, "Enforcement").

### 6.4 How far a block can go: the block cap

The prompt tells the judge to allow on `stop_hook_active`, but the judge has been measured
ignoring that. The actual bound is the platform's: `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP = "1"` in
`settings.json` `env` (platform default 8), so the session gets at most one corrective turn in a
row, whatever the judge decides. A judge call that errors or times out (60 s) resolves to allow.
Source for both: `.claude/rules/async-discipline.md`, "Override" (history: `docs/rules-history/async-discipline.md`, "How the guard works").

### 6.5 Changing it

Edit `discipline-stop.source.md` (*you*), run `node packages/core/hooks/prompts/build-judge-prompts.js`,
then `packages/core/scripts/generate-hooks-artifacts.sh`, and re-score with
`test/discipline-corpus/replay/score.py` and `report.py` before shipping. A test in
`build-judge-prompts.test.js` fails the build if the prompt passes 6,000 characters, on purpose:
the previous prompt grew to 14.9 KB one correction at a time until the judge stopped following
it.

---

## 7. `notify-complete.sh` versus `notify.sh`

| | `notify-complete.sh` | `notify.sh` |
|---|---|---|
| Fired by | the command itself, one Bash call on its final turn | the Stop event, every turn end |
| How often | once per command run | every stop, including dispatch and wake-up turns |
| Your command | `$NOTIFY_ON_COMPLETE` | `$NOTIFY_ON_STOP` |
| Variables it gets | `NOTIFY_CMD`, `_STATUS`, `_SUMMARY`, `_PROJECT`, `_CWD`, `_BRANCH`, `_FEATURE`, `_SESSION_ID`, `_TMUX_SESSION`, `_TMUX_PANE` | `NOTIFY_SESSION_ID`, `NOTIFY_CWD`, `NOTIFY_TRANSCRIPT_PATH` |
| Side effect of its own | **writes the run record `{"state":"none"}` before it looks at `$NOTIFY_ON_COMPLETE`, so it closes the run even with no notification set.** Called with fewer than three arguments it exits 64 and writes nothing | none |
| Timeout, failure | no timeout; exits with your command's exit code | your command is killed at 30 s; on failure it tries `openclaw gateway wake`; always exits 0 with `{"continue": true}` |
| Where | `notify-complete.sh` `close_command_run_state()` | `notify.sh`, `COMMAND_TIMEOUT`, `FALLBACK_COMMAND` |

The first is what closes the run record, so it matters even if you never set a notification.
It relies on `$CLAUDE_SESSION_ID`, which only exists because `session-context.js` exported it at
session start. Without it (`unknown`, or an id failing the safety pattern) the close is skipped
and the `active` record lapses on its own — 30 minutes after it opened, or, for a
framework-owned command whose session keeps showing dispatch-ledger activity, 30 minutes
after that activity's last trace (§5.1). It writes relative to `$PWD`, the
Bash tool's working directory, while `router.py` writes relative to the hook's `cwd`; the two
agree as long as the command's Bash calls run from the project root. How to wire up either
notification: `.claude/rules/command-status.md`, "Notification on completion".

### 7.1 `notify.sh`'s full env-var surface

Input, read by the hook:

| Variable | Default | Description |
|----------|---------|-------------|
| `NOTIFY_ON_STOP` | (unset) | Command to execute when the session stops. If unset, empty, or whitespace-only, the hook exits silently. |
| `NOTIFY_HOOK_DEBUG` | `0` | Set to `1` to enable debug logging to stderr. Sensitive values are masked. |
| `NOTIFY_HOOK_DISABLE` | `0` | Set to `1` to disable the hook entirely. |

Output, exported for `$NOTIFY_ON_STOP` to read:

| Variable | Description |
|----------|-------------|
| `NOTIFY_SESSION_ID` | Session ID from the hook input, or `"unknown"` if not provided. |
| `NOTIFY_CWD` | Working directory from the hook input, or `"unknown"` if not provided. |
| `NOTIFY_TRANSCRIPT_PATH` | Transcript file path from the hook input, or `"unknown"` if not provided. |

Usage patterns:

```bash
# tmux notification (notify an orchestrating pane)
export NOTIFY_ON_STOP="tmux send-keys -t orchestrator 'echo Session complete' Enter"

# Webhook (trigger CI/CD)
export NOTIFY_ON_STOP="curl -X POST https://webhook.example.com/session-complete"

# File-based signal (shell script orchestration)
export NOTIFY_ON_STOP="touch /tmp/session-complete-signal"

# Message queue (AWS SQS)
export NOTIFY_ON_STOP="aws sqs send-message --queue-url https://sqs... --message-body 'done'"

# Session context in a log line
export NOTIFY_ON_STOP='echo "Session $NOTIFY_SESSION_ID completed in $NOTIFY_CWD" >> /tmp/sessions.log'
```

Gate on `COMMAND COMPLETE` if per-stop firing (every dispatch and wake-up turn, not just the
command's end) is too noisy for your use — `.claude/rules/command-status.md`'s Path C covers
that recipe.

---

## 8. The dispatch ledger (SubagentStart and SubagentStop)

Written so that an orchestrator whose memory of what it dispatched has been compacted away can
still list what is running.

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | The ledger is `.trd-state/<feature>/dispatch.jsonl` when `current.json` names a TRD, otherwise `.trd-state/_dispatch.jsonl`. A TRD name containing a path separator or `..` falls back to the shared file | *code* | `lib/dispatch-ledger.js` `ledgerPath()` |
| 2 | A payload with no `agent_id` is skipped; that id is the only key. The agent's name, when one was given, arrives as `agent_type` | *code* | `dispatch-ledger.js` `main()` |
| 3 | Each row: `ts`, `event` (`start` or `stop`), `agent_id`, `agent_type`, `session_id`, `prompt_id`, a `label` (the payload's, else on stop the `description` in the subagent's sibling `.meta.json`, which for a workflow agent is `task:<id>` or `gate:<name>`; a missing, malformed or over-4 KB meta file leaves it out), up to 12 unrecognised scalar fields under `extra` (each cut to 200 characters), and on stop the agent's transcript path | *code* | same, `KNOWN`, `MAX_EXTRA_KEYS` |
| 4 | `last_assistant_message` is never recorded. The ledger is gitignored but persists on disk and can be copied or shared, and a subagent's closing words may quote anything | *code* | same, comment above `KNOWN` |
| 5 | Past 1 MB the file is renamed to `.1` and a new one started | *code* | `rotateIfLarge()`, `MAX_LEDGER_BYTES` |
| 6 | `node .claude/hooks/dispatch-ledger.js --open [--session <id>] [--json]` lists agents whose last row is not `stop`, oldest first, with how long each has run, and prints the `SendMessage` line to nudge one | *code*, run by the *model* on a wake-up | `reportOpen()`, `openAgents()` |

`taskTimes(projectRoot, taskId, {since})` in `lib/dispatch-ledger.js` returns `{started_at, completed_at}` for the latest `task:<taskId>` stop row at or after `since` (and the start row of the same agent), reading the current ledger and the rotated `.1`; each is `null` when not found or on any read error. These are measured hook timestamps, never model-written.

A hook cannot schedule the wake-up that makes this useful: hooks have no tool access, and
SubagentStart accepts only command hooks. The lead must call `ScheduleWakeup` itself
(`.claude/rules/async-discipline.md`, "Orchestration pattern: the scheduled nudge").

---

## 9. `status.js` (SubagentStop)

A safety net for `implement.json`, not the authoritative writer. `/implement-trd` sets each task
to `in_progress` at the `implement` stage and saves *before* dispatching
(`implement-trd.md` §4.1, "Mark phase tasks in progress"); this hook nudges the durable record forward so it keeps
moving if the session dies.

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | Walk up from the project root to find `.trd-state/`, then collect **every** `.trd-state/*/implement.json`, not only the current feature's | *code* | `findTrdStateDir()`, `findImplementFiles()` |
| 2 | If a file has a `session_id`, clear it and stamp `last_session_completed` | *code* | `clearSessionId()` |
| 3 | For each `in_progress` task, advance `cycle_position` one step along `implement → checks → debug → complete`, unless the task is mid-retry (`retry_count > 0` or a `current_problem`) and not already at `debug`. An unrecognised stage appends to the file's `warnings` array instead of throwing (persisted only if another task in the same file moved) | *code* | `advanceCyclePosition()`; `packages/core/lib/implement-state.js` `advance()`, `CYCLE_ORDER` |
| 4 | Save atomically through `implement-state.save()`, with a per-writer temp file, because this hook and the command write the same file concurrently | *code* | `implement-state.js` `save()` |

It cannot tell which subagent belongs to which task, so in a parallel wave every `in_progress`
task moves one step per subagent stop. The command's own writes take precedence.

---

## 10. `precompact.js` (PreCompact)

Compaction summarises the conversation, and the reasons behind in-flight decisions go with it.
Before that happens this hook appends a `## Compaction checkpoint — <time>` section to
`.trd-state/<feature>/session-log.md` (or `.trd-state/_session-log.md` with no TRD): the
trigger, PRD and TRD paths, phase, strategy, branch, in-flight tasks with their stage and current
problem, tasks being retried, the last five completed, the transcript path, and an empty
"Decisions & rationale (model: fill on resume)" prompt. It needs `current.json`; without it the
hook does nothing. It injects nothing, because PreCompact accepts no model context: the
instruction to re-read `session-log.md` after compaction lives in `implement-trd.md` instead.
Where: `precompact.js` `summarizeImplement()`, `formatCheckpoint()`, `main()`.

Hooks and the records ref: `session-context.js`, `router.py` and `precompact.js` may read a
feature's records from the local ref `refs/ensemble/records/<slug>` when the worktree has no
`.trd-state/<slug>/` folder, but they **never fetch** (`--local`); a ref that is not already local
reads as "no record". The ref is used only when its `record.json` identity matches the session
(same `FORGE_FEATURE_ID`, or same branch). `precompact.js` restores the folder first, and when it
cannot, appends to `.trd-state/_session-log.md` rather than create a one-file folder. `status.js`
neither restores nor creates the folder. After appending to `.trd-state/_session-log.md`,
`precompact.js` also writes it to the shared ref (`write --shared`, `push: false`, `fallback: false`):
no network, no branch commit, every failure swallowed. Design: `docs/TRD/readers-fall-back-to-the-ref.md`.

---

## 10a. The command run log (`command-log.js`)

An append-only, local history of framework slash-command runs: `.trd-state/_command-log.jsonl`,
one JSON object per line, gitignored. `command-log.js` writes it from three places: `router.py`
runs `command-log.js start` when one of this framework's own slash commands opens (others are not
logged), `notify-complete.sh` runs it with `end`
on a COMMAND COMPLETE or STUCK turn, and the `SessionEnd` hook runs it with no subcommand to
close whatever run is still open. The same file is also registered on `Stop` (§10c), but that
mode never writes the log. With `ensemble.sunstoneMetrics` off it prints nothing, always exits 0 and
never throws, so a logging failure cannot break a command or a session. With the setting on it
still always exits 0 and never throws, but prints a reply JSON on `start`, on `Stop` and on
`SessionEnd` when there is something to say (§10c). It commits and stages nothing.

**Line shapes.** A `start` line: `event` (`start`), `run_id`, `command`, `arguments`,
`session_id`, `cwd`, `ts`. An `end` line: `event` (`end`), `run_id`, `command` (the command
that started the run), `session_id`, `status`
(`complete`, `stuck` or `cancelled`), `duration_ms`, `ts`, plus `summary` (at most 200
characters, from the banner) on complete and stuck, and `reason` on cancelled: `next-command`
(a new command opened in the same session while one was open, with `next_command`) or
`session-end`. Arguments and summaries pass through a secret redaction (bearer tokens,
`key=value` secrets, private-key blocks, cloud and Git host tokens), ported from Sunstone
Partners' lifecycle-hook payload redaction under Apache-2.0; see the header of
`packages/core/hooks/lib/command-log.js`.

**The open-run pointer.** Start and end are paired by a file, not by scanning the log:
`.trd-state/_command-log-open/<session>.json` holds `run_id`, `command` and `started_at`. Start
writes it, end deletes it, and an `end` with no pointer writes nothing. A session id that does
not match `^[A-Za-z0-9_.-]+$`, or is `unknown`, is not logged.

**Rotation.** Before an append that would take the file past 5 MiB (override with
`ENSEMBLE_COMMAND_LOG_MAX_BYTES`), the file is renamed to `.trd-state/_command-log.1.jsonl`,
replacing any earlier one. One previous generation is kept.

**Span traces.** With `ensemble.sunstoneMetrics` on, every close of a run (complete, stuck,
cancelled by the next command, cancelled at SessionEnd) also starts `run-trace-writer.js`
(`packages/core/lib/`) for that run, through `traceClosedRun`. The writer is spawned detached with
`stdio: 'ignore'` and `unref()`, so neither the router's 60 s budget nor SessionEnd's 60 s ever waits
on it, and it writes `.ensemble/state/toolchain/trace-<run id>.jsonl` from the run, the dispatch
ledger and `implement.json`. The `end` line is written and the pointer removed before the launch;
`startRun` writes the new run's `start` line and pointer before it launches the old run's trace.
SessionEnd passes the payload's `transcript_path` so the writer can find the session file. With the
setting off, nothing is launched and `.ensemble/` is not created; a failed launch is swallowed.
Tests inject `opts.launchTrace(root, run)`.

**Agent figures on the trace.** The writer also reads, for each agent's last `stop` row in the
dispatch ledger, the subagent transcript named by that row's `agent_transcript_path` (once per
agent, only for agents that started inside the run, and not for `gate` agents), through
`agent-stats.js`. Only lines timestamped at or before that stop row count, so a resumed agent's later
lines never reach an earlier span. A `task` or `subagent` span's `span_end` then carries
`state: "arrived"`, `last_message_ts`, and `tool_calls`, `turns`, `retries`, `rate_limits`, `effort`,
`model`, in Sunstone's order, each followed by its `<figure>_reason` when it is `null`. Turns are the
distinct `message.id`s of real assistant lines (an API message is written as several lines), tool calls
the distinct `tool_use` ids, rate limits the distinct API-error lines with status 429, and `effort` and
`model` those of the last real turn. `retries` is always `null` with a reason: nothing counts retries.
A transcript that is missing, unreadable (it may belong to another OS user), outside a `subagents/`
directory, not named `agent-<id>.jsonl`, not a regular file or over 64 MiB gives `null` figures with
the reason `the subagent transcript could not be read`; a stop row with no path gives
`the dispatch ledger recorded no transcript path for this agent`. Root, phase, gate and human-wait
spans end with `attrs: {}`, as in Sunstone. Tokens and duration are not stamped on a span (Sunstone's
parser refuses unknown keys); `node packages/core/scripts/token-usage.js --by agent` reports them.
Sunstone's own `parseAgentStats`, vendored unmodified under
`test/fixtures/sunstone/reference/development/`, accepts every payload written.

**Review runs.** The same detached writer, after the command trace, calls `review-run-writer.js`
(`packages/core/lib/`) with the records it just collected (collected once and shared; each writer is in
its own `try`, so one failing never stops the other). With the setting on, every review the closed run
held leaves `.ensemble/pr-review/run/<runId>/final.json` (mode `0600`, directories `0700`) in the form of
Sunstone's `final.json`, and a review trace `.ensemble/state/toolchain/trace-<runId>.jsonl` in the stage
contract of Sunstone's `pr-review-timing.js`. A review is (a) an end-of-run `/code-review`: a dispatch-ledger
agent of the run's session, started inside the run, whose last `stop` row's label begins `/code-review`
(one review run per such agent, also inside a `/ship-build` fix round's chained build); or (b) in a
`/ship-build` run, each findings round of `shipped.json`: pass *p* of a `collect-findings` step with the
`fix-findings` step of the same repeat or loop body at pass *p*. `shipped.json` now logs each `next` and
`record` call as `{call, step, pass, startedAt, endedAt}` under `calls` (always, whatever the setting: it is
a run record), so a round's `wallMs`, `runnerCalls` and `runnerMs` are Sunstone's `computeMetrics` over
measured calls. A `/code-review`'s `wallMs` is its agent's own ledger span (the one deviation: it calls no
runner). Top-level keys with no counterpart in our review (mode, tier, depth, gate, votes, security and the
rest) are `null`; `prState` and a ship round's `baseSha` are `null`; `headSha` comes from the
`[review-pending] /code-review on <sha>` row of `discovered.jsonl` (a review) or the `collect-findings`
result's `judgedHead` (a round). Agents counted: the `/code-review` agent as one `reviewer`; in a round,
`code-reviewer` agents that started inside the `collect-findings` step (`verifier`) or the `fix-findings`
step (`reviewer`). Fixing-only agents (`app-debugger`, a chained build's implementers) are not counted and
their time falls in `orchestratorOnlyMs`. Sunstone's critical path is reported missing for every review this
writes (a `/code-review` has no verifier or verdict; a clean round no reviewer; a round with findings runs
its verifier before its reviewer): honest, not a defect. `node packages/core/scripts/review-timing.js <runId>
[--cwd <root>] [--json]` prints Sunstone's timing report for a review trace; its host-load line names Sunstone's
sampler, which this repo does not ship. An existing `final.json` or trace is never overwritten, a review still
running at close has no `stop` row and gets no run, and `.ensemble/pr-review/.gitignore` (`*`) is written
once. With the setting off, nothing is written and `.ensemble/` is not created.

**Review wall-time cohort.** Two commands turn review runs into a `review-walltime-cohort/1` document, the
form Sunstone grades its review speed-up in. `node packages/core/scripts/review-cohort.js current|baseline
[--cwd <root>] [--base <ref>] [--before <ISO>] [--out <file>]` builds the document: `current` from the
review runs this section writes (`.ensemble/pr-review/run/<runId>/final.json` and its trace), `baseline`
from our past end-of-run reviews, read from the `[review-pending] /code-review on <sha>` row and the row that
answered it in each `refs/ensemble/records/<slug>:discovered.jsonl`. `node packages/core/scripts/review-walltime.js
walltime < payload.json` is the port of Sunstone's `walltime` subcommand (`summarize`, `row`, `compare`) and
grades two such documents. We have no review tiers, so the tier is read from the size of the feature's TRD at
the base ref (an owner-call); a PR's rows take its first resolvable tier.

| TRD tasks | Tier |
|---|---|
| 1 to 3 | `low` |
| 4 to 9 | `medium` |
| 10 or more | `high` |

The round is by order within a PR: its first review is `first`, each later one `re-review`. Left out, and
named in the document's `excluded` list with the reason: a `/ship-build` findings round (it includes the fix
step's work, and Sunstone's own baseline leaves fix rounds out too), a review that recorded no head, and a
review with no merged PR or no TRD to be found from git. A review whose result row is missing is kept with
`wall_min: null` and its reason, never guessed. `docs/guides/review-walltime-baseline-2026-12-03.json` is the
baseline of our own 71 past reviews on 38 PRs, built before this feature's own review (`--before
2026-12-03T16:00:00Z`) from the records refs fetched with `git fetch origin
'refs/ensemble/records/*:refs/ensemble/records/*'`. A baseline wall time runs from the pending row to the
result row, so it includes a few seconds of the main session on each side that a current row (the agent's own
span) does not. Our side can never claim the 5x: Sunstone's `fiveX.claim` is `met` only on a verdict carried
across heads, and we carry no verdicts, so a comparison grades each stratum's median and p75 against the
baseline divided by 5 and the claim stays short of `met`. CI holds no records refs, so the committed file is
checked offline against the pinned Sunstone validator and not rebuilt.

## 10b. Usage telemetry (`usage-telemetry.js`)

`usage-telemetry.js` (PostToolUse, matcher `Skill|Task|Agent`, 5 s, never blocks, prints nothing,
always exits 0) appends one line per skill or agent use to
`<project root>/.ensemble/telemetry/usage.jsonl`, in the form Sunstone's `record.js` writes:
`{"ts","session_id","kind","name"}`, compact, keys in that order. `kind` is `skill` (a `Skill`
call, from `tool_input.skill`, else `tool_input.name`), `agent` (an `Agent` or `Task` call, from
`tool_input.subagent_type`) or `command`. `router.py` passes it the first word of a typed
framework slash command rather than writing JSON itself, so one writer makes every line. A name
that does not match `^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$` writes no line. After each recorded line it
also creates `.ensemble/telemetry/.gitignore` = `*` when absent (never overwriting one), so the log
is never offered to git; a new `.ensemble/telemetry/enabled` marker is then ignored too, and
committing one needs `git add -f`.

**Three switches; any one turns it on.** `ensemble.sunstoneMetrics` is `true` in
`.claude/settings.json`, or the environment has `ENSEMBLE_TELEMETRY=1` (exactly `1`), or the file
`.ensemble/telemetry/enabled` exists. With none of them nothing is written and no `.ensemble/`
directory is created.

**Reading it.** `node packages/core/scripts/usage-stats.js [--dir <project>] [--inventory
[--repo <root>]] [--json]` summarises the file by kind and name; `--inventory` also lists what this
repository ships that was never used. It is a port of Sunstone's `ensemble-stats.js`. The vendored
Sunstone references the tests compare against are in
`test/fixtures/sunstone/reference/telemetry/` (see that fixtures README).

## 10c. Command lifecycle hooks (`sunstone-lifecycle.js`)

Sunstone Partners' lifecycle hooks let a project run its own shell handlers when a command
starts and when it ends, for example to post to a dashboard. This framework delivers them in
Sunstone's form: the same hooks file, trust record and event payload, so a handler written for
Sunstone runs here unchanged. The code is `packages/core/hooks/lib/sunstone-lifecycle.js`
(vendored to `.claude/hooks/lib/`); `command-log.js` (§10a) decides when each part runs, driven
by the run log's own start and end, so both always agree on the run id. A handler never gets to
shape a command: it sees an event on stdin and can only succeed, fail, or (at start) block.

**The switch.** `ensemble.sunstoneMetrics: true` in `.claude/settings.json` is the only way
on, unlike usage telemetry's three switches (§10b), and `command-log.js` has no kill-switch
environment variable. With it off, nothing is delivered, nothing is written under `.ensemble/`
or anywhere new, and the run log behaves as before. What does not depend on the setting: the
`Stop` registration starts a node process at every turn end that reads the setting and exits,
and the `router.py` and `SessionEnd` timeouts are 60 s.

**The hooks file.** `.ensemble/hooks.yaml` names handlers and selects them per command, in
Sunstone's format (`commands:` keyed by the framework command name, `start` and `end` lists, a
per-handler `timeout_ms` defaulting to 5000, and `on_error: continue|block`). A command is named
`ensemble:<name>`, so `/plan` and `/ensemble-vnext:plan` both match `ensemble:plan`. The file is
read with the repository's own small YAML reader (`parseYaml` in `lib/ci-baseline.js`), because a
scaffolded project has no `node_modules`. A prompt handler is not run; it reports Sunstone's
failure.

**Trust.** A hooks file runs nothing until you trust it. Handlers are code, so trust is recorded
by you, in a terminal, never by a hook:

```
node .claude/hooks/lib/sunstone-lifecycle.js trust [project root]
```

It validates the file (listing the errors if invalid), prints what each handler would run, asks
`Type yes to trust: `, and records a digest only on `yes`. It refuses without a terminal, and it
refuses when `ensemble.sunstoneMetrics` is not `true` for that project, so with the setting off
nothing is written anywhere. The record is `~/.ensemble/trusted-hooks.json`, in Sunstone's own
format (pretty JSON, file mode 0600, directory 0700, keyed by the project's real path, digest
domain `ensemble-lifecycle-hooks-trust/v1`). A project trusted by either tool is trusted by the
other. Editing the hooks file, or a file a handler names, changes the digest and un-trusts it:
the next start prints a notice telling you to run the command above again.

**Start.** `router.py` runs `command-log.js start` for a framework command the run log opens. With
the setting on, it adds `deadline_ms` (epoch ms, now plus 45 s) to the payload and waits up to
45 s; with it off it adds nothing and waits 3 s as before. The library runs the start handlers
in order, each in its own process group with a scrubbed environment and the event on stdin. A
failed handler adds a line to the user-facing message; a failed handler marked `on_error: block`
blocks the command: the router prints `decision: block` with the reason, writes the run state to
`none`, and the prompt is not sent. A blocked start also delivers a `failed` end straight away
(no in-flight file exists yet) and writes no marker.

**The in-flight file.** When a start is not blocked, the library writes
`.ensemble/lifecycle-state/<safe>.json` (Sunstone's file, name and key order) so the end can be
paired with it. It is written only when the hooks file is valid, trusted and selects this
command, so a project that declared nothing never gets a `.ensemble/` directory from this.

**End, and why it waits for Stop.** `notify-complete.sh` runs `command-log.js end` inside the
model's own Bash call, which holds the model while it runs and has no way to show the user a
message. So that call runs no handler. When the run log closed a run and an in-flight file
exists, it writes a pending-end marker, `.trd-state/_lifecycle-pending/<session>.json`:
`{"outcome":"succeeded"|"failed","reason":...,"ended_at":<epoch ms>}`. COMPLETE gives
`succeeded`; STUCK gives `failed` with the STUCK summary (redacted) as `reason`. At the `Stop`
that ends the same turn, `command-log.js` finds the marker, deletes it and the in-flight file
before running any handler (one end per start), runs the end handlers, and prints their
problems as a `systemMessage`. The event is stamped with the time the command ended (`ended_at`),
not the time the turn did. If no `Stop` arrives, the next command's start or `SessionEnd`
delivers the recorded outcome from the marker, not `cancelled`.

**True-end semantics.** `Stop` never decides an outcome; it only delivers one that COMPLETE or
STUCK recorded. A command that spans several turns is therefore one run, not one per turn. A
command that is abandoned is ended as `cancelled` by the next framework command in the same
session or by `SessionEnd`, with Sunstone's reason strings. There is no mapping from a failed
turn (`StopFailure`).

**The time budget.** Every run of handlers has a 45 s budget (`deadline_ms` on start, set by the
router; the `Stop` and `SessionEnd` paths set their own), under a 60 s hook timeout. Before each
handler the library gives it `min(timeout_ms, time left - 1000)`, so its process group is killed
before the deadline, which Python's or Claude Code's own timeout cannot do for a detached child.
A handler left with no time is not started and is reported as `Ensemble lifecycle hook "<h>"
failed at <start|end> of <cmd>: not started, the hook's time budget was spent`; it counts as
failed, so a start handler with `on_error: block` that did not run still blocks. This is why the
`router.py` `UserPromptSubmit`, `command-log.js` `Stop` and `SessionEnd` timeouts are 60 s (the
first was 10 s and the last 5 s).

**What the host showed.** In a headless `--print` run of Claude Code, a command hook's top-level
`systemMessage` on `UserPromptSubmit` and `Stop` appeared as an informational line; one on
`SessionEnd` did not appear, so an end delivered at session end may run its handlers without the
user seeing the problem lines. A `UserPromptSubmit` output with `decision: "block"` and a
`reason` stopped the prompt before any turn.

**Where this departs from Sunstone.**

| | Sunstone | Here | Why |
|---|---|---|---|
| Where a COMPLETE or STUCK end runs (D5) | at the first `Stop` | recorded in the Bash call, delivered at `Stop`, stamped with the recorded time | the Bash call cannot show a message and the first `Stop` is not the end |
| In-flight `arguments` (D7) | stored unredacted, redacted when the event is built | stored already redacted | the run log already refuses to keep secrets on disk; the payload is byte-identical |
| The refusal notice (D9) | names `node <plugin>/bundle/lifecycle.cjs trust` | names `node .claude/hooks/lib/sunstone-lifecycle.js trust` | the notice must name a command that exists here |
| Which events end a run (D10) | first `Stop`; `StopFailure` gives `failed` | COMPLETE, STUCK, the next command, `SessionEnd`; no `StopFailure` | `command.end` marks the true end of a command |
| `trust` with the setting off (D13) | not applicable | refuses with one line | with the setting off nothing is written under `~/.ensemble/` |
| Which runs are delivered (D15) | any non-empty session id and any command | only framework commands the run log opens, under the run log's session-id rule (`^[A-Za-z0-9_.-]+$`, not `unknown`); a command started through the Skill tool opens none | start and end share the run log's run id |
| Handler time (D19) | no total cap | a 45 s budget per run and a not-started line | a detached handler survives the hook's timeout unless the library ends it |

**Not supported: Sunstone's own lifecycle plugin in the same project.** Running Sunstone's own lifecycle plugin
alongside this is unsupported. Both write `.ensemble/lifecycle-state/<safe>.json`, and Sunstone's
`Stop` and `SessionEnd` close whatever pending file exists for the session. With both installed,
Sunstone would end our run as `succeeded` at the first `Stop`, and our own `Stop` would find no
in-flight file. Use one or the other.

**A project whose runtime predates the library.** If the setting is on but `.claude/hooks/lib/sunstone-lifecycle.js` is
missing (`--refresh` never adds a hook library that was not already there), the first start of a
run prints one `systemMessage` saying so and naming `/rebase-project`; end, `Stop` and
`SessionEnd` stay silent.

**Handler output is never written to disk.** The marker holds only an outcome, a redacted
reason and a time, and is deleted when its end is delivered. Tests compare against Sunstone's
own committed bundle, vendored under `test/fixtures/sunstone/reference/lifecycle/` (see that
fixtures README); it is only a test reference and is never run by the hooks. Design:
`docs/TRD/command-lifecycle-events-in-sunstone-form.md`.

## 10d. Beads mirror (`beads-lifecycle.js`)

`ensemble.beads` in `.claude/settings.json` (default `false`) turns on an optional mirror of a TRD
into the `br` (beads_rust) issue tracker. **Install the tool first:**
`cargo install beads_rust --version 0.6.0 --locked`. With the setting anything but a literal
`true`, `beads-lifecycle.js` exits before reading anything else and prints
`{"continue": true}`.

With it on, the hook runs on every `SubagentStop`. It reads the agent's label from the sibling
`.meta.json` (`labelFromMeta` in `lib/dispatch-ledger.js`, the reader the ledger hook also uses).
A `task:<ID>` label whose id is in `.trd-state/<feature>/beads.json` runs `br close <bead> --json`
then `br sync --flush-only --json`; a `gate:` label, no label or an unknown task spawns nothing.
Each `br` call has its own timeout (2.5 s and 1.5 s) so the pair stays under the 5 s manifest
timeout. The hook cannot tell whether the task succeeded, so it closes every task agent's bead and
`beads.js settle` (run by `/implement-trd` after each phase) reopens the ones `implement.json`
records as not done. A failure is appended to `beads-log.jsonl`, never raised; the hook always
exits 0. The other lifecycle verbs of `.claude/lib/beads.js` are `claim`, `settle`, `phase` and
`close-epic`.

---

## 11. Files the hooks touch

| File | Written by | Read by |
|---|---|---|
| `.trd-state/current.json` | commands (`/create-prd`, `/create-trd`, `/close-feature`, `/task` when no feature is in flight…), never a hook | `session-context.js`, `router.py`, `dispatch-ledger.js`, `precompact.js`, `notify-complete.sh` |
| `.trd-state/_command-runs/<session>.json` (gitignored) | `router.py` (`active`), `notify-complete.sh` (`none`) | `router.py` |
| `.trd-state/_command-log.jsonl` (gitignored) | `command-log.js`: `start` from `router.py`, `end` from `notify-complete.sh`, `end` (cancelled) on the next command or at SessionEnd | nobody; no reader exists yet |
| `.ensemble/lifecycle-state/<safe>.json` | `sunstone-lifecycle.js` (through `command-log.js start`), only with `ensemble.sunstoneMetrics` on and a trusted hooks file selecting the command; removed when the end is delivered | `sunstone-lifecycle.js` (`Stop`, `SessionEnd`, next `start`) |
| `.trd-state/_lifecycle-pending/<session>.json` (gitignored) | `command-log.js end`, only with the setting on and an in-flight file present | `command-log.js` on `Stop`, `SessionEnd` and the next `start`; removed by the first of them |
| `~/.ensemble/trusted-hooks.json` | `node .claude/hooks/lib/sunstone-lifecycle.js trust`, run by you; shared with Sunstone's own tool | `sunstone-lifecycle.js` before each delivery |
| `.trd-state/_command-log-open/<session>.json` (gitignored) | `command-log.js` (open-run pointer) | `command-log.js` |
| `.ensemble/telemetry/usage.jsonl` | `usage-telemetry.js` (also for `router.py`'s command lines), only when recording is on | `usage-stats.js` |
| `.trd-state/<feature>/implement.json` | `/implement-trd`, `/amend`, `/task` (as `.trd-state/task-<slug>/implement.json`, `"kind": "task"`); `status.js` as a safety net | `session-context.js`, `status.js`, `precompact.js`, `runtime-refresh.sh`, `router.py` |
| `.trd-state/<feature>/closed.json` | `/close-feature`, `/audit-build` when its audit passes, or `/task` | `session-context.js`, `router.py` |
| `.trd-state/<feature>/dispatch.jsonl` | `dispatch-ledger.js` | `dispatch-ledger.js --open`, `run-profile.js` |
| `.trd-state/<feature>/session-log.md` | `precompact.js` | the lead session after compaction |
| `$CLAUDE_ENV_FILE` | `session-context.js` | every Bash call in the session, hence `notify-complete.sh` |

No hook reads or writes the design stage's files (`docs/ui/<slug>/`, `design-map.json`); the
design commands do that through their libraries ([design.md](design.md)).

Related pages: [implement-trd.md](implement-trd.md) for how `implement.json` and the ledger are
used during a run, [other-commands.md](other-commands.md) for `/close-feature`, `/task` and
`/rebase-project`, [README.md](README.md) for the index.

---

## Known issues found while writing this page

- ~~`formatter.sh` never formats the edited file when Claude Code runs it.~~ **Fixed in
  4.10.5.** It read the path from fields Claude Code's PostToolUse payload does not carry and fell
  through to the first absolute path in the payload, usually the transcript. It now tries
  `tool_input.file_path` first, and runs Prettier only when the project declares a Prettier
  config.
- **A `/task` close reads "by owner" in the SessionStart banner.** `closedFeatureLine()` in
  `session-context.js` knows two closers, `audit` and everything else, so a `closed.json` with
  `closedBy: "task"` prints `Closed: <date> by owner`. Cosmetic; the feature is still correctly
  treated as closed.
- ~~`dispatch-ledger.js`'s manifest entry says it "runs after status.js".~~ **Fixed.** The
  description now states plainly that Claude Code runs the hooks matched on one event in
  parallel, so that ordering was never guaranteed. Nothing currently depends on it.
- ~~`packages/core/hooks/hooks.json` is a leftover.~~ **Fixed.** It registered `status.js`,
  `formatter.sh` and `notify.sh` through `${CLAUDE_PLUGIN_ROOT}`, but nothing shipped or read
  it; it has been deleted. (`packages/full/hooks/hooks.json` is still intentionally empty —
  see `packages/full/hooks/README.md`.)
