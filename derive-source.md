## Intended Change

Today there is no history of command runs. `router.py` overwrites one state file per session
(`packages/router/hooks/router.py:243-254`, writer `:552`, slash-command branch `:810-825`) and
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

