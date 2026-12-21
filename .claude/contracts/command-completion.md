# Command completion: notification, run records, artifact links

**Read by:** every workflow command: before its first write into `.trd-state/`, before any publish
call, and on the turn it notifies. The banners and the readout are in `.claude/rules/command-status.md`.

## Notification on completion

### Path A — `PushNotification` (preferred, direct, atomic with the banner)

For **multi-turn / long-running commands** (`/implement-trd`, `/audit-build`,
`/plan --implement`), pair the `COMMAND COMPLETE` banner with a direct `PushNotification`
call in the same final turn — emit the banner as text, then call
`PushNotification({ status: "proactive", message: "implement-trd done: Phase 4/4, 23 tasks
implemented, branch feature/AUTH-1234" })`. Send one for `COMMAND STUCK` too, with the Reason
and an actionable hint. **Don't send from short one-shot commands**
(`/create-prd`, `/refine-prd`, `/cleanup-project`) — the user is watching that turn; the
banner alone is enough. Budget: under 200 characters, one line, no markdown, lead with what
the user would act on, err toward NOT sending.

### Path B — `NOTIFY_ON_COMPLETE` env var (programmatic, atomic with COMMAND COMPLETE)

**For a programmatic completion signal routed to a webhook, shell command, queue, or signal
file — firing EXACTLY ONCE, at the actual completion moment.** On the same final turn that
emits `═══ COMMAND COMPLETE ═══`, the command invokes vendored helper
`.claude/hooks/notify-complete.sh "<cmd>" "<complete|stuck>" "<summary>"`, which discovers
session identity, exports it as `NOTIFY_*` env vars (`NOTIFY_CMD`, `NOTIFY_STATUS`,
`NOTIFY_SUMMARY`, `NOTIFY_PROJECT`, `NOTIFY_CWD`, `NOTIFY_BRANCH`, `NOTIFY_FEATURE`,
`NOTIFY_SESSION_ID`, `NOTIFY_TMUX_SESSION`, `NOTIFY_TMUX_PANE`), and dispatches
`$NOTIFY_ON_COMPLETE` via `/bin/sh -c`. Because this goes through the model's tool surface it
fires exactly once — never during DISPATCHED/RESUMED turns; silent no-op if unset. Setup,
once per machine: `export NOTIFY_ON_COMPLETE='echo "[$NOTIFY_PROJECT/$NOTIFY_BRANCH]
$NOTIFY_CMD $NOTIFY_STATUS: $NOTIFY_SUMMARY" >> ~/ensemble-completions.log'`. Webhook, Slack
and tmux recipes are in the history doc linked at the end of this file.

**Three paths, by audience:** A alerts the user, once on the final turn; B (this one) drives
external systems, once on the final turn; C (below) fires on *every* Stop, including dispatch
and wake turns — use it only when you want a signal on every idle, not just completion.

### Path C — `notify.sh` Stop hook (per-Stop orchestration only)

`notify.sh` (`packages/core/hooks/notify.sh`) fires every session Stop and runs whatever's in
`NOTIFY_ON_STOP` — including dispatch and ScheduleWakeup turns. For "tell external system
this command finished," use Path B instead. To cut the noise, gate the alert on the `COMMAND
COMPLETE` banner appearing in `$NOTIFY_TRANSCRIPT_PATH`, e.g.
`export NOTIFY_ON_STOP='grep -q "═══ COMMAND COMPLETE" "$NOTIFY_TRANSCRIPT_PATH" && printf "\a"'`.
More recipes are in the history doc linked at the end of this file.

## Run records go to the records ref

Run records (`.trd-state/<feature>/`: `implement.json`, `closed.json`, reports,
`artifacts.json`) are never committed on the branch. They go to the feature's **records ref**,
`refs/ensemble/records/<slug>`, a git ref that is not a branch, so they reach origin without
entering the pull request. This is the one place the rule is stated.

- **Ensure first.** Before its first write into `.trd-state/<feature>/`, a command runs
  `node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>` (`failed` is one
  ISSUES line: "records ref could not be fetched").
- **One write per run, before the banner** (before the RETURN line under `--chained`; a command
  that hands off to a chained one does not write): `node .claude/lib/record-ref.js write
  --state-dir .trd-state/<feature> --command /<name> --step "<what happened>"`, after the last
  record and any `artifacts.js record`. Never one per file save. No feature folder: `--shared`
  (ref `_shared`). A step that forbids new commits adds `--no-fallback`.
- **Never `git add`/`git commit` a `.trd-state/` path.** The library's fallback is the only
  branch commit of a record.
- **Report, never STUCK.** `ref` with `push` `pushed`/`no-remote`/`skipped` is silent; `ref`
  with `push: "failed"` or a `foldError`, `fallback`, `failed` and `refused` are each one ISSUES line.
- `ensemble.records` in settings is informational; no command branches on it.

## Artifact links

A command that produces a document publishes it as an **artifact**, a private claude.ai page:
the link is what gets a document read.

**Ask the resolver; never read the setting yourself.** Before any publish call, run
`node .claude/lib/artifacts.js publish --kind <kind>` (add `--requested` when the run's
arguments carry `--publish`). It prints `publish: on` or `publish: off (<reason>)` and is the
only reader of `ensemble.publishArtifacts`. Off: no publish call, no link; the stored link is
recorded empty (`record ... --url ""`) so a stale page is never republished. A resolver error
reads as off, with one ISSUES line.

**`ensemble.publishArtifacts`** in `.claude/settings.json` (a published page may stay cached
outside after deletion, so turning it off is a real decision):

| Value | Meaning |
|---|---|
| `true` (shipped) or absent | per-kind defaults, so a later default change reaches every project: on for `trd`, `report`, `design`, `design-system`; off for every other kind (`prd`, the audits, `verification-report`, check pages, `docs-audit`) |
| `false` | every publish off, including a `--publish` request |
| an object, e.g. `{ "prd": true, "trd": false }` | per-kind booleans over the defaults; an unnamed kind keeps its default |

`--publish` (`/create-prd --publish`) turns that run's kind on, even one off by default or per
kind, never past a top-level `false`. `scaffold-project.sh` backfills the key with `setdefault`,
so an owner's `false` or object survives every rebase.

**Publish the FILE, don't render it** (Markdown is one call at any size; Mermaid renders):
```
Artifact({ file_path: "docs/TRD/<feature>.md", icon: "document",
           description: "<one sentence>", url: "<stored URL, if this is an update>" })
```

**Store the URL and redeploy to it.** Record each artifact with the one lib helper, `node
.claude/lib/artifacts.js record|get|read`; no command writes the JSON by hand. The manifest,
`.trd-state/<feature>/artifacts.json`, is a run record, sent on the records-ref write.
It holds `"version": 2` beside one `{path, url, updated_at, command}` entry per kind: `prd`,
`trd`, `audit-prd`, `audit-trd`, `success-definition`, `verification-plan`,
`verification-report`, `audit-build`, `report`, `design`, `audit-design`,
`ruling-request`, and one key per verification-check skill. A re-run `get`s the entry and passes its url as `url:`.
With publishing off, still `record` the path and leave `url` empty.

**The link goes above the `COMMAND COMPLETE` banner** (`📐 TRD: https://claude.ai/artifact/...`).
**Failure is never fatal:** one line, then carry on; never STUCK, retry or a lost banner over a
link. **Never publish a document holding a credential** (`verification.md`
records where credentials live, never their values).

---

Worked recipes and history: `FortiumPartners/ensemble-vnext`,
`docs/rules-history/command-status.md`.
