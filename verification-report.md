# Functional Verification Report: persistent-command-run-log

**Source PRD**: docs/TRD/persistent-command-run-log.md § Intended Change
**Success definition**: .trd-state/persistent-command-run-log/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 11 total — 11 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 11 of 11 proven — uncovered: none
**Must pass**: 2 of 2 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | A framework slash command run to completion (e.g. `/plan <x>` run headless in a scaffolded fixture, ending in `notify-complete.sh plan complete "..."`) leaves exactly one `start` line and one `end` line for that run in `.trd-state/_command-log.jsonl`; both carry the same `run_id`, which is a v4 UUID; the `end` line has `"status":"complete"` and an integer `duration_ms` | .trd-state/persistent-command-run-log/evidence/fs1-command-log.jsonl | 1 |
| FS-2 | The `start` line is one compact JSON line carrying `event:"start"`, `run_id`, `command`, `arguments`, `session_id`, `cwd` (an absolute path) and `ts` (an ISO timestamp in `toISOString` form) | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-3 | A `start` line is written only for a framework-owned slash command (the same test that opens the per-session state file); a slash command that is not framework-owned writes no `start` line | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-4 | The `command` field is the bare name: the leading `/` and any plugin namespace are removed, so `/ensemble-vnext:plan` is logged as `plan` | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-5 | `notify-complete.sh plan stuck "..."` closes the open run with an `end` line whose `status` is `stuck` | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-6 | When `notify-complete.sh` is given a summary, the `end` line carries a `summary` field of at most 200 characters; when no summary is given, the field is absent | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-7 | The `arguments` value on `start` lines and the `summary` value on `end` lines are written in redacted form: a credential-looking value supplied in either does not appear verbatim in the log | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-8 | Starting a second framework command in the same session while the first run is open closes the first run with an `end` line carrying `status:"cancelled"`, `reason:"next-command"`, `next_command:"<second command's name>"`, and the first run's own `command` name and `run_id` | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-9 | A SessionEnd payload for a session with an open run closes that run with an `end` line carrying `status:"cancelled"` and `reason:"session-end"` | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-10 | The log is append-only: each event adds one line and earlier lines are left unchanged | .trd-state/persistent-command-run-log/evidence/fs-walk-r1.txt | 1 |
| FS-11 | The per-session state file behaves as before the change: `router.py` still writes it for a framework slash command, and `notify-complete.sh` still overwrites it with `{"state":"none"}` for both COMPLETE and STUCK; `pytest packages/router/tests` and the existing notify-on-complete BATS cases pass with no edits to their existing assertions | .trd-state/persistent-command-run-log/evidence/fs11-bats-full.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

