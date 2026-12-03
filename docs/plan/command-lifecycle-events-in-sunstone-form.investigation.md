# Investigation: command-lifecycle-events-in-sunstone-form

**Kind**: change
**Weight**: medium
**Route**: plan

Feature F-6 of the `sunstone-metrics` workplan (roadmap item 6, `docs/plans/sunstone-metrics/roadmap.md`).
Builds on F-3 "Persistent command run log" (#242, merged) and F-4 "Sunstone mode switch and
conformance kit" (#243, merged). Other features of the plan (span traces, usage telemetry,
dashboard conformance run, and so on) are built separately and are not part of this work.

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

## Decision

Revised 2026-12-03 to match the TRD after the adversarial review (`/plan` Step 6).

- **Port Sunstone's lifecycle core faithfully into one new hook library,
  `packages/core/hooks/lib/sunstone-lifecycle.js`** (config validation, trust store and digest,
  describe-for-trust, payload build and serialize, serial dispatch with the error policy, shell
  runner, Claude-adapter gate, reply and refusal lines), with an Apache-2.0 header naming each
  Sunstone source file at commit c9a147fe, in the style of `sunstone-mode.js` and
  `usage-telemetry.js`. One file, because these pieces are one small, cohesive port (~700
  lines of TypeScript across seven files) and have one caller. Rejected: copying Sunstone's
  committed `bundle/lifecycle.cjs` (bundles js-yaml and the Pi adapter; opaque, and not our
  start/end semantics).
- **Drive it from the run log, not from new hook events.** The `command-log.js` entry calls the
  library after the run-log transitions, sharing the run log's run id: `lifecycleStart` after
  `startRun`; a pending end only when `endRun` returned `true`; the session-end cancel only
  when `cancelOpenRun` returned `true`. `lib/command-log.js` stays unchanged and synchronous.
  This is what "take start and end from the persistent command run log" means, and it is what
  gives the true-end semantics (COMPLETE/STUCK) the owner chose over Sunstone's first-`Stop`
  end. Rejected: a separate `UserPromptSubmit` registration, because Claude Code runs a
  prompt's hooks in parallel and it could not see the run log's run id; calls inside the lib's
  functions, because they would make three synchronous never-throw functions asynchronous.
- **Reuse, don't rebuild:** redaction is `redactText` from `hooks/lib/command-log.js` (already a
  port of Sunstone's `payload.ts`); YAML is `parseYaml` from `lib/ci-baseline.js` (dependency-free,
  verified [ran] to parse a hooks file including the `ensemble:create-prd:` key); the switch and
  the `.gitignore` writer are `sunstoneEnabled` and `ensureLifecycleStateDir` from
  `lib/sunstone-mode.js`; the form check is `test/helpers/sunstone-form.js`'s `expectSameForm`.
  Consuming projects have no `node_modules`, so `js-yaml` is not an option.
- **Start reply travels back through router.py.** `command-log.js start` prints the reply JSON
  (only when there is something to say) on stdout; router.py already captures that output and
  now merges `systemMessage`, and `decision`/`reason` on a block, into its own hook output. On a
  block the router also writes the command-run state back to `none`, since the command never
  runs. When the project's `ensemble.sunstoneMetrics` is true, the router adds `deadline_ms`
  (now + 45000, epoch ms) to the start payload and waits up to 45 s; otherwise the payload is
  unchanged and it waits 3 s, as today. The router's `UserPromptSubmit` registration timeout
  rises from 10 to 60 (Sunstone's own lifecycle hook timeout). 45 s, not 55, leaves room for the
  router's other bounded work (up to 3 s before the start, 2 s git calls after it).
- **A COMPLETE or STUCK end is recorded in the Bash call and delivered at `Stop`.**
  `command-log.js end` runs inside the model's Bash call (`notify-complete.sh`), which has no
  hook output channel. When `endRun` returned `true`, the setting is on and an in-flight file
  exists, it writes a pending-end marker `.trd-state/_lifecycle-pending/<session>.json` =
  `{outcome: succeeded|failed, reason (the STUCK summary, redacted, left out when empty),
  ended_at: epoch ms}`; it runs no handler and prints nothing. A new `Stop` registration of
  `command-log.js` reads the setting first and returns at once when off; when on and a marker
  exists, it delivers `command.end` from the in-flight file plus the marker (`timestamp` from
  `ended_at`, `duration_ms = max(0, ended_at - started_at)`), removes both files before running
  handlers (one end per start), and prints Sunstone's `systemMessage` reply directly. If no
  `Stop` comes, `SessionEnd` or the next start delivers the recorded outcome (not `cancelled`)
  first. Handler output is never written to disk. Rejected: running the end handlers inside the
  Bash call and queueing their lines for `Stop` (they would hold the model's tool call, and the
  queue would write handler output to disk).
- **Every hook call that runs handlers has a 45 s budget.** Each library entry point takes a
  deadline (the router's `deadline_ms` at start; now + 45000 at `Stop` and `SessionEnd`, under
  their 60 s registrations). Each handler's timeout is `min(timeout_ms, remaining - 1000)`;
  once the budget is spent, the handlers left are not started and each is reported as
  `Ensemble lifecycle hook "<h>" failed at <start|end> of <cmd>: not started, the hook's time
  budget was spent`. Sunstone sets no cap on `timeout_ms`, so one handler can exceed any fixed
  wait, and Python killing `node` does not kill a detached handler group: only the in-library
  budget guarantees the group kill.
- **A blocked start is ended by the library.** It holds the run object and the end handlers'
  problem lines, which Sunstone folds into the block reason (`main.ts:199-205`), so it delivers
  `command.end` `failed` with `Blocked by start handler "<h>".` through a run-object end helper
  (no in-flight file exists). The entry only closes the run-log run as `stuck`, with the block
  reason's first line as the summary.
- **A project whose runtime predates the library is told so.** `scaffold-project.sh --refresh`
  never adds a new hook lib, so when the setting is on and the library fails to load, `start`
  prints one `systemMessage`: `Ensemble lifecycle hooks are on (ensemble.sunstoneMetrics) but
  this project's runtime predates them; run /rebase-project.`
- **Command name** is `ensemble:` + the run log's bare name (`/plan` → `ensemble:plan`), per the
  owner's naming decision; it is what a hooks file must name under `commands:`.
- **In-flight file holds the arguments already redacted.** Sunstone stores them unredacted and
  redacts only when building the event; redaction is idempotent, so payloads are byte-identical
  either way, and the run log already chose not to keep secrets on disk. Same form, safer value.
- **The in-flight file is written only when the gate is active**, exactly as Sunstone does (it
  writes nothing for an unselected command or an untrusted project).
- **The trust command is the library's own CLI**, `node .claude/hooks/lib/sunstone-lifecycle.js
  trust [root]` (a `require.main === module` block, like `sunstone-mode.js`). It ports Sunstone's
  `trustCommand` and refuses with the setting off. `command-log.js` has no trust mode, so its
  stdin reader needs no special case. **The refusal notice names that command** in place of
  Sunstone's `node <plugin>/bundle/lifecycle.cjs trust`; the rest of the wording is Sunstone's.
- **No `StopFailure` mapping, and `Stop` never decides an outcome.** Sunstone ends a run as
  `failed` on an API-error turn because it treats the first turn as the whole command; under the
  true-end semantics a command survives a failed turn, and an abandoned one is closed as
  `cancelled` by the next command or session end. `Stop` only delivers an end COMPLETE or STUCK
  recorded.
- **Trust store is shared with Sunstone** (same path, format and digest domain
  `ensemble-lifecycle-hooks-trust/v1`), so a project trusted by either tool is trusted by both.
  Running Sunstone's own lifecycle plugin in the same project is unsupported: both use
  `.ensemble/lifecycle-state/<safe>.json`, and Sunstone's plugin ends the run at the first
  `Stop`.
- **Interop is proven against Sunstone's own bundle without a TTY.** `bundle/lifecycle.cjs` is
  vendored unchanged as a test reference, pinned by SHA-256, with js-yaml's MIT licence text
  beside it. A store written by our `recordTrust` must make the bundle deliver, which proves the
  digest and store format identical in both directions.

size: about 30 files touched — new `packages/core/hooks/lib/sunstone-lifecycle.js` and its test,
`packages/core/hooks/command-log.js`, `packages/core/hooks/command-log.test.js`,
`packages/router/hooks/router.py`, `packages/router/tests/test_router.py`,
`packages/core/hooks/hooks.manifest.json` and the files `generate-hooks-artifacts.sh` regenerates
from it (template settings, `packages/full/.claude/settings.json`, `.claude/settings.json`, the
hook tables in `init-project.md` and `rebase-project.md`), `packages/core/scripts/rebase-engine.test.sh`
guard counts, `test/integration/tests/notify-on-complete.test.sh` (the Stop chain),
`.gitignore` and `gitignore-framework.txt`, the vendored `.claude/hooks/` copies, the vendored
Sunstone bundle and js-yaml licence under `test/fixtures/sunstone/reference/lifecycle/` with its
README entry and a seam test, root `NOTICE`, `docs/reference/hooks.md` prose, and the
`SessionEnd` sentence in `constitution.md.template` and `CLAUDE.md.template`.
`packages/core/hooks/lib/command-log.js` is not changed.

predecessor: persistent-command-run-log (#242, merged 2026-12-02) already provides: `redactText`,
the start/end/cancel transitions and their entry, the router hand-off, SessionEnd registration,
`command-log.test.js`. sunstone-mode-switch-and-conformance-kit (#243, merged 2026-12-02) already
provides: the switch, `ensureLifecycleStateDir`, the vendored `lifecycle-events.jsonl` fixture, the
form helper, LICENSE/NOTICE. usage-telemetry-in-sunstone-form (#246, merged 2026-12-03) touched
router.py beside the run-log hand-off.
rebuilds: none planned — a second redaction port, a second YAML reader, a second switch reader or
a second form comparator would each be cut in favour of the existing one.

the description asks for the trust step (terminal prompt) beyond delivery; kept - without it no project can ever become trusted, so O5's delivery could never happen
the description asks for handler outcomes as systemMessage lines beyond delivery; kept - it is the only way a failing or timed-out dashboard handler is ever visible, and the block decision rides the same channel

## Grounding

- `packages/core/hooks/lib/command-log.js` [read]: `startRun` closes an open run as cancelled
  (`reason: next-command`) and appends a start line with a fresh `crypto.randomUUID()`, writing the
  pointer `.trd-state/_command-log-open/<session>.json` `{run_id, command, started_at}`; `endRun`
  normalises status to `complete|stuck` and passes `summary`; `cancelOpenRun` writes
  `reason: session-end`. All swallow errors and print nothing. `redactText` is the Sunstone port.
  Hook point: after each transition, call the lifecycle with `{root, sessionId, runId, command,
  args, cwd}`; the lifecycle must never make these functions throw or change their return value.
- `packages/core/hooks/command-log.js` [read]: entry with modes `start` (stdin JSON from router;
  root = `data.cwd`), `end` (root from cwd walk, session from `CLAUDE_SESSION_ID`), and the
  default hook-payload path (`SessionEnd` only). Prints nothing, always exits 0, synchronous
  `main`. Must become async-capable (handlers are child processes), add `trust`, add `Stop`
  (flush queued messages), and print reply JSON only when there is a reply.
- `packages/router/hooks/router.py` `log_command_start` (:376-404) [read]: `subprocess.run([...,
  "start"], capture_output=True, timeout=3)`, output discarded; called from
  `resolve_marker_fields` (:893) after the `active` state write. `main` (:903) builds output with
  `build_output(context)` (`hookSpecificOutput.additionalContext`). Needs: return the parsed reply,
  merge `systemMessage` / `decision` / `reason` into the top-level output, rewrite state on block.
  `.claude/hooks/router.py` is the vendored copy.
- `packages/core/lib/sunstone-mode.js` [read]: `sunstoneEnabled(root)` (literal `true` only),
  `ensureLifecycleStateDir(root)` (creates dir, overwrites `.gitignore` = `*\n`, refuses symlinks),
  `writeText` (gated, guarded). Reuse; do not re-read settings.
- `packages/core/lib/ci-baseline.js` `parseYaml` [ran]: parses the Sunstone sample hooks file,
  flow and block lists, `ensemble:create-prd:` keys, integers as numbers. Throws `parse:` /
  `unsupported:` errors — map to Sunstone's `could not parse the hooks file: <msg>`.
- `test/helpers/sunstone-form.js` [read]: `expectSameForm(actual, fixture)`; JSONL detection needs
  more than one line, so compare a multi-event recording against the fixture.
- `test/fixtures/sunstone/conformance-samples/lifecycle-events.jsonl` [read]: 3 start/end pairs —
  succeeded (no reason), cancelled (session-end reason), failed (API-error reason; ours will carry
  the STUCK reason instead; same form).
- Sunstone reference (clone at c9a147fe, scratchpad, read only) [read]:
  `packages/lifecycle-claude/src/main.ts` (adapter: state file, reply, refusal note, trustCommand),
  `packages/agent-core/src/lifecycle-hooks/{config,trust-store,payload,dispatch,shell-runner,types}.ts`,
  `packages/pi-extension/src/lifecycle/adapter.ts` `evaluateHooksGate` (:267+). Tests to mirror:
  `packages/lifecycle-claude/tests/lifecycle.test.js`.
- `packages/core/hooks/hooks.manifest.json` [read]: one `command-log.js` entry (`SessionEnd`,
  timeout 5). Add a `Stop` entry; regenerate with `generate-hooks-artifacts.sh`; the
  `rebase-engine.test.sh` guard counts registrations and must be updated. SessionEnd timeout of 5 s
  is shorter than one default handler timeout (5000 ms): raise it to 60 to match Sunstone.
- Hazards [inferred]: (a) a hook that hangs blocks the user's prompt — every path must be bounded
  and fail open; (b) tests must use a temp `HOME` so the real `~/.ensemble/trusted-hooks.json` is
  never read or written; (c) `.claude/` vendored copies must match `packages/core` (shipped-hashes);
  (d) the trust prompt needs a TTY, so its test drives it through `script` as the fixture README's
  recipe does, or injects the prompt function.

## Open Questions

none
