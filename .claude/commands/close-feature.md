---
name: close-feature
version: 2.0.0
description: Mark a feature closed on your say-so - record it and clean up its in-flight state
argument-hint: "[trd-path] [\"<note>\"]"
---

> **Usage:** `/close-feature [trd-path] ["<note>"]`
>
> **Examples:**
> `/close-feature docs/TRD/feature-close-out.md`
> `/close-feature docs/TRD/old-idea.md "superseded by the new design"`

## What this is for

There are two ways a feature gets closed, and this command is one of them:

- **You say it is closed.** Run this command. Your word is the whole decision: shipped and
  tested, superseded, abandoned, or simply finished. The note says why, in your words.
- **An audit shows it is closed.** `/audit-build` closes the feature itself when its verdict is
  `safe to proceed` or `proceed with these caveats` and it hands no work back to
  `/implement-trd`. You don't run anything.

Either way, closing is bookkeeping, not judgement: write the record and clear away the
in-flight state, so the session banner, the prompt hint and `/implement-trd`'s automatic
lookup stop treating the feature as work in progress. This command decides nothing and checks
nothing beyond what it needs to find the feature, with one exception: it will not close a
feature that still has a failure waived under `Blocking: must-pass only` with no defect issue
filed for it (step 0 of the close step).

## User Input

```text
$ARGUMENTS
```

1. The first argument ending in `.md` that names an existing file is `<trd-path>`. Otherwise
   use `trd` from `.trd-state/current.json`.
2. Any quoted free text is `<note>`, recorded verbatim. It is optional.

`<feature>` is the TRD's basename without its extension — the same rule `router.py`'s
`derive_feature()` uses: `path.basename(trd, path.extname(trd))`.

**No TRD named** (no argument, and `current.json` names none):

```
═══ COMMAND STUCK: /close-feature ═══
Reason: no TRD named and .trd-state/current.json names none
Next:   /close-feature docs/TRD/<feature>.md
```

Before reading `closed.json`, restore the feature's records if this worktree lacks them:
`node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>`. Any outcome but
`present` or `restored` means no record: carry on. A `failed` outcome is one ISSUES line,
"records ref could not be fetched".

**Already closed** (`.trd-state/<feature>/closed.json` exists): change nothing, say when it was
closed and by whom, and end `COMMAND COMPLETE`. To reopen a feature, delete that file.

## The close step

The same steps `/audit-build` performs when its audit closes a feature; only `closedBy`
and the audit fields differ.

0. **File every waived failure first.** The owner's 2026-11-12 rule, plus the project's opt-in to
   `Blocking: must-pass only`, is the whole authority: filing needs no `ship.md` step and no
   `autonomy.md` sentence. Run
   `node .claude/lib/waived-defects.js gate --state-dir .trd-state/<feature> --stack "$(node .claude/lib/owner-rules.js path stack.md)" --closed-by owner`
   (one JSON line, exit 0 even on a refusal; read `ok`). It reads the ledger first and looks at
   the tracker only when a waived row has no issue, so a feature with none closes exactly as
   before. For GitHub it files one issue labelled `defect` per waived criterion and records the
   URL on the ledger row. `--closed-by owner` words each issue's waiver line "Waived under …
   when the feature was closed by its owner", since a feature closed this way shipped nothing.
   STATE lists each `filed` URL with its criterion.

   For a Linear or Jira tracker the gate reports each unfiled row `file via the linear skill` /
   `file via the jira skill`: file each such row now through `managing-linear-issues` /
   `managing-jira-issues` (label `defect`; title, body and project as the gate would write them),
   record it with
   `node .claude/lib/waived-defects.js record-filed --state-dir .trd-state/<feature> --ref <ref> --url <url>`,
   then run the gate again and read that run's `ok`. Only a row the skill could not file is left
   for the refusal below.

   When `ok` is false, the feature is not closed. The command writes no close record (steps 1 to 3
   and 5 do not run; a stale `closed.json` is not created), opens no PR, and still writes the
   records ref (step 4, `--step "close refused: waived failures not filed"`). It ends
   `COMMAND STUCK` with `Reason:` naming each row in `failed` (its criterion, from `summary`, and
   its `error`) and a `Next:` that names BOTH ways out on every refusal, whatever the tracker
   (GitHub, Linear or Jira), then the same command again:
   - fix the tracker (not reachable, none declared, or no label) or `## Issue Tracker` in
     `stack.md`, then `/close-feature docs/TRD/<feature>.md`;
   - **or** file each unfiled row by hand (label `defect`), run
     `node .claude/lib/waived-defects.js record-filed --state-dir .trd-state/<feature> --ref <ref> --url <url>`
     for it, then `/close-feature docs/TRD/<feature>.md`, which runs the gate again; this way
     out is named for a GitHub row too, never only for Linear or Jira;
   - a row whose issue exists but whose marker was not written (its `url` is in `failed`): run
     `record-filed` with that URL, then the same command.

1. **Write `.trd-state/<feature>/closed.json`:**

   ```json
   {
     "feature": "<feature>",
     "trd": "<trd-path>",
     "closedAt": "<ISO-8601 UTC, from `date -u +%Y-%m-%dT%H:%M:%SZ`>",
     "closedBy": "owner",
     "note": "<note, or null>",
     "audit": null
   }
   ```

   Then check it parses (`node -e 'JSON.parse(require("fs").readFileSync(process.argv[1]))' <path>`);
   a write that does not parse is rewritten once, then reported in ISSUES.
2. **Clear the pointer.** When `.trd-state/current.json`'s `trd` names `<feature>`, set its
   four keys (`prd`, `trd`, `status`, `branch`) to `null` and keep the file —
   `validate-init.sh` needs it to exist. When it names another feature, leave it alone.
3. **Remove the run lock**, `.trd-state/<feature>/implement.lock`, if it exists.
4. **Write the record to the records ref**, never a commit. Run
   `node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /close-feature --step "closed by owner"`.
   Its outcome is one line in STATE; a failed write is one line in ISSUES, never STUCK, and never
   a gate on the PR.
5. **Commit the verification notes** when the close record parsed and you are on a feature branch,
   before opening the pull request: run
   `node .claude/lib/record-files.js commit-notes --branch "<branch from .trd-state/<feature>/implement.json>"`.
   With no `branch` in `implement.json`, do not call it and say so in one STATE line. It prints
   `{ ok, outcome, reason, commit }`; `refused` is one ISSUES line; `skipped` and `unchanged` are silent; never STUCK, never a gate on the push or the PR.
6. **Open the pull request** when the close record parsed and you are on a feature branch. Write a
   short PR body (the feature, closed by you, the note) to a temp file, then run
   `node .claude/lib/pull-request.js ensure --title "<feature>: <one line>" --body-file <tmp> --expect-branch "<branch from .trd-state/<feature>/implement.json>"`.
   The flag makes it skip, with a reason, when the checked-out branch is not the one the feature
   was built on; leave it off only when `implement.json` has no `branch`.
   It prints one JSON line `{action, url, reason}`, acts only when `ensemble.openPullRequest`
   is `auto`, and never merges. STATE names the URL or the skip/failed reason in one line;
   never STUCK, never retried. The "already closed" path opens nothing.

`implement.json`, the TRD and every report are left exactly as they are: they are the history
of the feature, and closing it does not rewrite history.

## Readout

The four-section readout from `.claude/rules/command-status.md`, one screen:

- **STATE** — the record's path and what it says (closed by you, the note), the records
  write's outcome and the branch, and whether `current.json` was cleared.
- **DECISIONS** — none.
- **ISSUES** — a record that would not parse, a records write that failed, or a verification-notes
  commit that was `refused`. Otherwise none.
- **NEXT** — on a feature branch with a PR open: a line saying to merge the PR once you
  have reviewed it, naming it by number and URL, in words, no command. On a feature branch with no PR: a line saying to open
  a PR for the branch.
  **Unsynced boards.** After `closed.json` is written, run `node .claude/lib/design-map.js unsynced --all --trd <trd-path>` (JSON `[{ design, id, trd }]`). For each design it lists, add one numbered step per design. Where `.claude/rules/ship.md` lists `sync-design`, that step is a line naming that design's boards and saying they sync after the merge, naming no `/sync-design` and carrying no fenced block. Otherwise it is a line naming that design's boards and saying to check them against the build with `/sync-design` now, or once the PR has merged, then `/sync-design <slug> --trd <trd-path>` alone in its fenced block. With none, say nothing about syncing. A failing check is one ISSUES line, never STUCK. It is named, never chained: this command never runs `/sync-design` (a separate command, the owner's call).

Then the banner, as the last line:

```
═══ COMMAND COMPLETE: /close-feature ═══
<feature>: closed by owner
```

## Completion signal

```bash
.claude/hooks/notify-complete.sh "close-feature" "<complete or stuck>" "<feature>: closed by owner"
```

The summary names the feature itself, because `current.json` has just been cleared and the
helper's own `NOTIFY_FEATURE` would read empty. Silent when `$NOTIFY_ON_COMPLETE` is unset. No
`PushNotification`: you're watching this one.

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

Runs from invocation to banner without asking. Invoking it is the decision; there is nothing
to confirm. `AskUserQuestion` is not used.
