# Source for the success definition: command-lifecycle-events-in-sunstone-form

## Owner's brief (roadmap item 6, docs/plans/sunstone-metrics/roadmap.md:98, verbatim)

Sunstone keeps no lifecycle history on disk. It hands each command start and end to the handlers a project declares in .ensemble/hooks.yaml (version 1), only after that project is trusted in ~/.ensemble/trusted-hooks.json, as one compact JSON payload on stdin with no newline, keys in the fixed order event, run_id, command, arguments, cwd, session_id, timestamp, outcome, duration_ms, reason (artifacts and summary are never set on Claude Code). With ensemble.sunstoneMetrics on, deliver the same events to the same handlers, reading the same config file and trust store and giving the same environment (ENSEMBLE_EVENT, ENSEMBLE_RUN_ID, ENSEMBLE_COMMAND, ENSEMBLE_PROJECT_ROOT, plus PATH, HOME, USER, LANG, TMPDIR and TERM when set), default 5000 ms timeout and 64 KiB output bound, so a dashboard handler written for Sunstone runs unchanged; include the trust step (a terminal prompt answered "yes", as Sunstone's trust subcommand does). Write the in-flight file .ensemble/lifecycle-state/<safe session>.json in Sunstone's form while a run is open. Take start and end from the persistent command run log: command.end fires at the real COMMAND COMPLETE (outcome succeeded) or COMMAND STUCK (outcome failed, with the STUCK reason), and cancelled, with Sunstone's own reason strings, when a session ends or the next command begins. Command names are written ensemble:<name>; arguments are redacted. Handler outcomes surface to Claude Code as Sunstone's systemMessage lines. Acceptance: a recording handler receives start and end payloads that match test/fixtures/sunstone lifecycle-events.jsonl in form, for succeeded, failed and cancelled; an untrusted project gets no delivery and a one-line notice; with the setting off nothing is delivered or written. Decided as OWNER-CALLs (for the owner to review): Delivery reuses Sunstone's config, trust store and payload rather than writing a new event file, because Sunstone persists nothing and its handlers are the dashboard's entry point; command.end marks the true end of a command, where Sunstone's Claude Code adapter stops at the first turn: same form, more accurate value; Our commands are named ensemble:<name> in payloads, matching Sunstone's naming for the same framework.

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With `ensemble.sunstoneMetrics` true and the project trusted, a framework command's start delivers a `command.start` event, and its true end delivers a `command.end` event, to the shell handlers selected for `ensemble:<name>` in `<root>/.ensemble/hooks.yaml` (version 1), one compact JSON payload on stdin with no trailing newline, keys in Sunstone's fixed order (`event, run_id, command, arguments, cwd, session_id, timestamp, outcome, duration_ms, reason`), and the same `run_id` on start and end | owner brief, roadmap item 6, 2026-12-02 | yes |
| O2 | `command.end` carries outcome `succeeded` at the real COMMAND COMPLETE, `failed` with the STUCK reason at COMMAND STUCK, and `cancelled` with Sunstone's exact reason strings when the session ends (`No completion signal was received before the session ended.`) or the next command begins (`No completion signal was received before the next command (ensemble:<next>) began.`) | owner brief, 2026-12-02 | yes |
| O3 | A recording handler's received start and end payloads match `test/fixtures/sunstone/conformance-samples/lifecycle-events.jsonl` in form (serializer, key order, types, ISO timestamps, integer durations) for succeeded, failed and cancelled | owner brief, acceptance | yes |
| O4 | Handlers run as Sunstone runs them: argument array, no shell, cwd = project root, environment limited to `PATH, HOME, USER, LANG, TMPDIR, TERM` (when set) plus `ENSEMBLE_EVENT, ENSEMBLE_RUN_ID, ENSEMBLE_COMMAND, ENSEMBLE_PROJECT_ROOT`, default timeout 5000 ms that ends the whole process group, 64 KiB output bound; `on_error: continue` and `block` behave as Sunstone's dispatcher does; prompt handlers report Sunstone's "prompt handlers need a model call" failure | owner brief, 2026-12-02 | |
| O5 | Delivery happens only when the project's hooks are trusted in `~/.ensemble/trusted-hooks.json` with a digest matching the current hooks file and the files it names (Sunstone's store format and digest, so a trust granted by either tool is honoured by the other); a trust command records trust only after a terminal prompt answered `yes`; an untrusted or stale-trust project gets no delivery and one `systemMessage` line telling the user how to trust | owner brief, acceptance | yes |
| O6 | While a run is open (hooks active), `<root>/.ensemble/lifecycle-state/<safe session>.json` exists in Sunstone's form (`{"run_id","command","arguments","cwd","session_id","started_at"}`, compact, no trailing newline, `started_at` epoch ms) beside a `.gitignore` of `*\n`, and it is removed when the run ends | owner brief, 2026-12-02 | |
| O7 | Handler outcomes that are not `succeeded` reach Claude Code as Sunstone's lines, `Ensemble lifecycle hook "<h>" <status> at <start\|end> of <cmd>: <message>`, in a hook `systemMessage`; a start handler that blocks stops the prompt with `{"decision":"block","reason":...}` | owner brief, 2026-12-02 | |
| O8 | With `ensemble.sunstoneMetrics` absent or not literally `true`, nothing is delivered and nothing is written under `.ensemble/` or anywhere new; the run log and every existing hook behave exactly as before | owner brief, acceptance | yes |

## Intended Change

Source: the owner's brief for roadmap item 6 (quoted in full in the `/plan` invocation, 2026-12-03) and
`docs/plans/sunstone-metrics/formats/formats-telemetry-lifecycle-trace.md` section 2.

**Today** [ran]: with any setting, a framework command's start (router.py → `command-log.js start`),
its end (`notify-complete.sh` → `command-log.js end`) and a session end (`command-log.js` on
`SessionEnd`) write lines to `.trd-state/_command-log.jsonl` and nothing else. Nothing reads
`.ensemble/hooks.yaml` and no handler ever runs. `ensemble.sunstoneMetrics` exists (default false)
and is read by `sunstone-mode.js`.

**After**, with the setting on, at each of those three points (plus a cancel when the next
command starts) the run log's transition also drives Sunstone's lifecycle:

1. **Start** (`startRun`): if a lifecycle in-flight file exists for the session, end that run
   first as `cancelled` with the next-command reason. Then evaluate the gate (hooks file
   absent → nothing; invalid → one notice line; command not selected → nothing; untrusted or
   stale → one notice line). When active, write the in-flight file, build and serialize the
   `command.start` event (run id = the run log's own UUID), run the selected start handlers
   in order, and return the reply (`systemMessage` lines; or `decision: block` with Sunstone's
   reason, in which case the run ends `failed` with `Blocked by start handler "<h>".`, the
   in-flight file is not kept and the run-log run is closed as stuck).
2. **End** (`endRun` returned true, COMPLETE or STUCK): the outcome is decided here, inside the
   model's Bash call (`notify-complete.sh`), but no handler runs there. The entry records a
   pending-end marker `.trd-state/_lifecycle-pending/<session>.json` = `{outcome, reason,
   ended_at}` (`succeeded`, or `failed` with the STUCK summary, redacted, as `reason`). A new
   `Stop` registration of `command-log.js` at the end of that same turn reads the in-flight file
   and the marker, removes both, delivers `command.end` stamped with `ended_at`, and prints any
   non-succeeded Sunstone lines as `systemMessage`. If no `Stop` comes, the next start or
   `SessionEnd` delivers the recorded outcome first. Handler output is never written to disk.
3. **Session end** (`cancelOpenRun` returned true on `SessionEnd`): deliver `command.end`
   `cancelled` with the session-ended reason, print the `systemMessage` reply directly, as
   Sunstone does.

Every entry point runs under a 45 s budget (each handler's timeout is clamped to what remains),
so no hook exceeds its 60 s registration timeout.

A trust subcommand, `node .claude/hooks/lib/sunstone-lifecycle.js trust [root]`, ports Sunstone's
`trustCommand`: it refuses an absent or invalid hooks file (listing errors), refuses without a
TTY, prints the describe-for-trust lines, asks `Type yes to trust: `, and records the digest
only on `yes`.

