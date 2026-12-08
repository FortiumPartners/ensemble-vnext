# Live test: command lifecycle events (issue #252 item 1, TRD task LCE-T002)

Date: 2026-12-08. Branch: feature/0-live-test-command-lifecycle-events. Report-only; nothing committed.

**Verdict: PASS. Issue #252 item 1 can be closed.** A real headless Claude Code session ran a framework command (`/task`) in a scaffolded throwaway project with `ensemble.sunstoneMetrics: true` and a trusted `.ensemble/hooks.yaml`. Its handler received exactly one `command.start` and one `command.end` (`outcome: "succeeded"`). Both have the form of Sunstone's captured payloads.

## Checks

| # | Check | Result |
|---|---|---|
| 1 | Throwaway project scaffolded with the setting on and a hooks file selecting `ensemble:task` (start and end both run `node ./rec.js`, which appends its stdin to `lifecycle-payloads.jsonl`) | PASS. The hooks file reads back `valid` |
| 2 | Exactly one trust record added through `node .claude/hooks/lib/sunstone-lifecycle.js trust` | PASS. One project key, the slot's real path; directory mode 0700, file mode 0600 |
| 3 | Headless `claude --print --plugin-dir packages/full --setting-sources project --permission-mode bypassPermissions` running `/task Compute 2+2 ...` ends COMMAND COMPLETE | PASS. Exit 0, 24 s; the final line is `═══ COMMAND COMPLETE: /task ═══` |
| 4a | The handler file holds a `command.start` | PASS |
| 4b | The handler file holds a `command.end` with `outcome: "succeeded"` | PASS. One end only; SessionEnd did not deliver a second `cancelled` end |
| 4c | Form compared against `test/fixtures/sunstone/conformance-samples/lifecycle-events.jsonl` with `test/helpers/sunstone-form.js` `compareForm` | PASS. Whole file and each line: `ok: true`, no problems. Key order matches the fixture exactly |
| 4d | The two payloads and the run log agree | PASS. Same `run_id` `69b69cfb-…`; the end payload's `duration_ms` is 15808, the same as the run log's |
| 4e | The end is the command's true end, delivered at the turn's Stop | PASS. The payload is stamped 08:55:49.568Z (the run log's end is 08:55:49.558Z). The file was written at about 08:55:55Z, before the session's final result line at 08:55:57Z, so it was delivered at the Stop that ended the turn, not at SessionEnd. The pending-end marker folder and the in-flight state folder were empty afterwards |
| 4f | `.trd-state/_command-log.jsonl` in the slot | PASS. One `start` and one `end` line, `status: "complete"`, open-run pointer cleared, run state `none` |
| 5 | Trust record removed and the account put back to its prior state | PASS. Before the test, `~/.ensemble` did not exist. Just before removal the file still held only our one record. The file was deleted, then the directory with `rmdir` (which refuses a non-empty directory). Afterwards `~/.ensemble` does not exist, the same as the backed-up prior state. With both sides absent, the diff is empty. Nothing else in `~/.ensemble` was touched |
| 6 | Slot deleted | PASS |

## Payloads, as the handler received them

```
{"event":"command.start","run_id":"69b69cfb-5112-4c15-912d-725d123da608","command":"ensemble:task","arguments":"Compute 2+2 and state the answer in the readout. One step only; no output file, no publish.","cwd":"/private/tmp/ensemble-vnext-feature-0-live-test-command-lifecycle-events/.trd-state/task-live-test-command-lifecycle-events/evidence/live/work/slot-1","session_id":"1ae4ac1f-c600-40c5-8311-89f94e0cb7c8","timestamp":"2026-12-08T08:55:33.760Z"}
{"event":"command.end","run_id":"69b69cfb-5112-4c15-912d-725d123da608","command":"ensemble:task","arguments":"Compute 2+2 and state the answer in the readout. One step only; no output file, no publish.","cwd":"/private/tmp/ensemble-vnext-feature-0-live-test-command-lifecycle-events/.trd-state/task-live-test-command-lifecycle-events/evidence/live/work/slot-1","session_id":"1ae4ac1f-c600-40c5-8311-89f94e0cb7c8","timestamp":"2026-12-08T08:55:49.568Z","outcome":"succeeded","duration_ms":15808}
```

Run log (`.trd-state/_command-log.jsonl` in the slot):

```
{"event":"start","run_id":"69b69cfb-5112-4c15-912d-725d123da608","command":"task","arguments":"Compute 2+2 and state the answer in the readout. One step only; no output file, no publish.","session_id":"1ae4ac1f-c600-40c5-8311-89f94e0cb7c8","cwd":"/private/tmp/ensemble-vnext-feature-0-live-test-command-lifecycle-events/.trd-state/task-live-test-command-lifecycle-events/evidence/live/work/slot-1","ts":"2026-12-08T08:55:33.750Z"}
{"event":"end","run_id":"69b69cfb-5112-4c15-912d-725d123da608","command":"task","session_id":"1ae4ac1f-c600-40c5-8311-89f94e0cb7c8","status":"complete","ts":"2026-12-08T08:55:49.558Z","duration_ms":15808,"summary":"task-compute-2-2: 1 done, 0 deferred"}
```

## Found along the way

- **`scaffold-project.sh` with a relative `--plugin-dir` silently installs nothing.** Run from the repo root as `--plugin-dir packages/full <target>`, it exited 0 but reported `Hooks: 0 files/dirs` (agents and commands were also 0). The target had no `.claude/hooks/` at all. Re-running with an absolute path installed everything. `test/smoke/lib/project.sh` always passes an absolute path, so the smoke tests never hit this. The test result does not depend on it.

## Evidence (in this task's state folder)

`evidence/session.jsonl` (the full stream-json transcript), `evidence/lifecycle-payloads.jsonl`, `evidence/_command-log.jsonl`, `evidence/form-comparison.json`, `evidence/hooks.yaml`, `evidence/rec.js`, `trust-run.txt`, `home-ensemble-prior-state.txt`, `trusted-hooks-before-removal.txt`, `home-ensemble-after-state.txt`, `slot-deleted.txt`.
