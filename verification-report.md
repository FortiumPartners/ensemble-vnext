# Functional Verification Report: command-lifecycle-events-in-sunstone-form

**Source PRD**: .trd-state/command-lifecycle-events-in-sunstone-form/derive-source.md (owner brief + investigation objectives)
**Success definition**: .trd-state/command-lifecycle-events-in-sunstone-form/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 24 total — 24 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 24 of 24 proven — uncovered: none
**Must pass**: 15 of 15 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With the setting on and the project trusted, starting a framework command delivers one `command.start` event to each handler selected for `ensemble:<name>` in `.ensemble/hooks.yaml` (version 1), as one compact JSON payload on stdin with no trailing newline | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-1-2-3-4-17-20-main.txt | 1 |
| FS-2 | The same command's true end (its COMMAND COMPLETE or COMMAND STUCK, not the first turn) delivers a `command.end` event to the selected end handlers, carrying the same `run_id` as its `command.start` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-2-true-end.txt | 1 |
| FS-3 | Every delivered payload has its keys in Sunstone's fixed order `event, run_id, command, arguments, cwd, session_id, timestamp, outcome, duration_ms, reason`, never sets `artifacts` or `summary`, and names the command `ensemble:<name>` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-1-2-3-4-17-20-main.txt | 1 |
| FS-4 | A command that ends at a real COMMAND COMPLETE delivers `command.end` with outcome `succeeded` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-1-2-3-4-17-20-main.txt | 1 |
| FS-5 | A command that ends at COMMAND STUCK delivers `command.end` with outcome `failed` and the STUCK reason as `reason` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-5-21-stuck.txt | 1 |
| FS-6 | When the session ends while a command's run is still open, `command.end` is delivered with outcome `cancelled` and Sunstone's session-ended reason string | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-6-sessionend.txt | 1 |
| FS-7 | When the next framework command begins while the previous one's run is still open, the previous run is delivered as `command.end` `cancelled` with Sunstone's next-command reason naming the new command, before the new command's `command.start` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-7-nextcommand.txt | 1 |
| FS-8 | For each of the 3 outcomes (succeeded, failed, cancelled), the start and end payloads a recording handler receives match `test/fixtures/sunstone` `lifecycle-events.jsonl` in form | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-8-form-compare.txt | 1 |
| FS-9 | A handler runs with Sunstone's environment: `ENSEMBLE_EVENT`, `ENSEMBLE_RUN_ID`, `ENSEMBLE_COMMAND`, `ENSEMBLE_PROJECT_ROOT`, plus `PATH`, `HOME`, `USER`, `LANG`, `TMPDIR` and `TERM` when set, and no other variable | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-9-env.txt | 1 |
| FS-10 | A handler that runs past the default 5000 ms timeout is stopped and reported as such, and a handler's output beyond 64 KiB is not taken in full | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-10-timeout-bound.txt | 1 |
| FS-11 | An untrusted project gets no delivery and exactly one notice line telling the user it is not trusted | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-11-untrusted.txt | 1 |
| FS-12 | A project whose trust is stale, because the hooks file or a file it names changed after trust was recorded, gets no delivery and one notice line, the same as an untrusted one | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-12-stale.txt | 1 |
| FS-13 | The trust subcommand records trust only when its terminal prompt is answered `yes`; after that, delivery happens | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-13-trust-prompt.txt | 1 |
| FS-14 | A trust entry in Sunstone's own store format, as Sunstone's trust command records it, is honoured: delivery happens without trusting again | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-14-sunstone-store.txt | 1 |
| FS-15 | The trust subcommand refuses when the hooks file is absent or invalid (listing the errors) and refuses when there is no terminal, recording nothing in either case | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-15-trust-refusals.txt | 1 |
| FS-16 | With the setting on, a hooks file that is absent produces nothing, an invalid one produces one notice line, and a command no handler selects produces nothing | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-16-absent-invalid-unselected.txt | 1 |
| FS-17 | While a run is open, the in-flight file `.ensemble/lifecycle-state/<safe session>.json` exists in Sunstone's form, and it is removed when the run ends | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-1-2-3-4-17-20-main.txt | 1 |
| FS-18 | A handler outcome other than succeeded reaches Claude Code as Sunstone's `systemMessage` line | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-18-systemmessage.txt | 1 |
| FS-19 | A start handler that blocks stops the prompt with Sunstone's block reply, the run ends `failed` with `Blocked by start handler "<h>".`, no in-flight file is kept, and the run-log run is closed as stuck | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-19-block.txt | 1 |
| FS-20 | Arguments are redacted in every delivered payload and in the in-flight file | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-1-2-3-4-17-20-main.txt | 1 |
| FS-21 | A STUCK reason is redacted before it is delivered as `reason` | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-5-21-stuck.txt | 1 |
| FS-22 | A recorded end is not lost when no `Stop` follows the banner turn: the next command's start, or the session end, delivers that recorded outcome before anything else | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-22-nostop.txt | 1 |
| FS-23 | Handler output is never written to disk | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-23-output-not-on-disk.txt | 1 |
| FS-24 | With `ensemble.sunstoneMetrics` absent, `false`, or any value other than `true`, nothing is delivered and nothing is written under `.ensemble/` or anywhere new, while the run log keeps writing its lines to `.trd-state/_command-log.jsonl` as before | .trd-state/command-lifecycle-events-in-sunstone-form/evidence/fs-24-setting-off.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

