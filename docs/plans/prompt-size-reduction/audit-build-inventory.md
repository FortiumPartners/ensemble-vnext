# Inventory: /audit-build split into a core and step files

TRD: `docs/TRD/split-verify-build-and-audit-build.md` (D9). Old file:
`packages/core/commands/audit-build.md` at 35444848 (713 lines, 49,160 bytes). New core: 14543
bytes. Written by SVA-B004; no code checks it.

## The one-time diff

Run from the repository root. The table below is its output at the SVA-B004 change, generated
from the diff output, not written by hand:

```bash
diff <(git show 35444848:packages/core/commands/audit-build.md) \
     <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('audit-build'))")
```

Every hunk of its output, matched to the rows below (rows are named by their old lines). No text
moved out of order, so no hunk is an arrival. The history removal of old lines 76-89 sits next to
the added index, so `diff` pairs the two in four adjacent hunks; read together they are those
removals and that addition.

| Hunk | Row |
|------|-----|
| `6,12d5` | 6-12 (history) |
| `48,50c41` | 48 (changed); 49-50 (history) |
| `76,80c67` | 76-81 (history); `none` (added) |
| `82c69,70` | 82-89 (history); `none` (added) |
| `84,88c72,85` | 82-89 (history); `none` (added) |
| `89a87,152` | `none` (added) |
| `100,121d162` | 100-121 (history) |
| `135,139d175` | 135-139 (history) |
| `223c259` | 223 |
| `388c424` | 388 |
| `443c479` | 443 |
| `570c606` | 570 |

## Rows

Dispositions: `moved` (verbatim), `history` (to `docs/rules-history/audit-build.md`),
`changed` (edited; the note gives the reason), `added` (new text). Step files are under
`packages/core/contracts/`, mirrored to `.claude/contracts/`. Rows cover old lines 1-713 with no gap
or overlap.

| Lines | Heading | Destination | Disposition | Note |
|-------|---------|-------------|-------------|------|
| 1-5 | Frontmatter fields (`name`, `description`, `version`, `argument-hint`) | core | moved |  |
| 6-12 | YAML comment inside the frontmatter ("MODEL-INVOCABLE as of 2026-10-21 ...") | docs/rules-history/audit-build.md | history | Retired (TRD 3.5): why the command is model-invocable; the frontmatter's keys and values stay byte-identical |
| 13-47 | Closing `---`, intro, `## User Input`, records `ensure`, **No TRD** | core | moved |  |
| 48 | User Input: "Parse `--report-only`" | core | changed | Anchor (D1): "the automatic `/implement-trd --reconcile` chain below" crossed into `audit` and named no section; now names "But it DOES close the loop". The line's last words ("The flag was documented at") start the history sentence and are cut here |
| 49-50 | "§\"`--report-only` suppresses the chain\" before any step parsed it, so a user who typed it got a full implementation run anyway." | docs/rules-history/audit-build.md | history | Retired (TRD 3.5): why the parse step exists; the sentence before it states the rule. Continues from line 48 |
| 51-75 | Parse the caller-only modes; separator; `## What this command is for` | core | moved |  |
| none | `## Step files`: the four read rules, the index table, **Re-reading after a compaction**, **Finding the current step after a compaction**, the per-step file table and a closing `---` | core | added | New text (TRD 3.2 to 3.4, D6, D7) |
| 76-81 | "This command **replaces the per-task acceptance-criteria job** ..." | docs/rules-history/audit-build.md | history | Retired (TRD 3.5) |
| 82-89 | `## The measured case this exists to catch` (the `sanitize_error_detail()` case) | docs/rules-history/audit-build.md | history | Retired (TRD 3.5) |
| 90-99 | `## What it checks` | audit-build-audit.md | moved |  |
| 100-121 | `## How traceability decides a requirement is proven — not just claimed` | docs/rules-history/audit-build.md | history | Retired (TRD 3.5, FS-28): it describes what the verifiers are instructed to do; the instructions themselves are in the workflow's verifier prompts, and "What it checks" keeps each verifier's summary |
| 122-134 | `## What it may NOT do`, `### But it DOES close the loop` (heading and its opening line) | audit-build-audit.md | moved |  |
| 135-139 | "Reporting a gap and leaving the owner to carry it into the TRD by hand was measured costing ..." | docs/rules-history/audit-build.md | history | Retired (TRD 3.5): the measurement behind the chaining default; the rule it argued for (the gap table) stays |
| 140-167 | Split the gaps; the gap table; the chain `Skill` call; `--report-only` suppresses the chain | audit-build-audit.md | moved |  |
| 168-174 | "**Why this does not violate the command-scope rule.**" | audit-build-audit.md | moved | Kept, not history (TRD 3.5): it reads as history but is the only text that squares the automatic chain to `/implement-trd --reconcile` with `autonomy.md`'s rule that a command's authorization does not reach a successor command. `autonomy.md` is loaded in every session, so a session without this passage may refuse to chain |
| 175-222 | `## Rejecting a bad finding ...`, `## Could Not Verify`, `## Execution` up to the `deferred` paragraph | audit-build-audit.md | moved |  |
| 223 | Execution: "its ids to every `audit-rounds.js` call below" | audit-build-audit.md | changed | Anchor (D1): "below" crossed into `rounds` and named no section; now "in \"After the workflow returns\"" |
| 224-296 | Execution (rest), `## Guarding the TRD edit`, `## Writing the audit report` | audit-build-audit.md | moved |  |
| 297-343 | `## After the workflow returns`: introduction, steps 0 to 3 | audit-build-rounds.md | moved |  |
| 344-387 | Step 4: `close` true branch, the `--defer-close` paragraph (embedded, D18) | audit-build-4-close.md | moved |  |
| 388 | Step 4: the `reaudit` true branch | audit-build-4-close.md | changed | Anchor (D1): "`previous` and `trdHash`, below" crossed into `reaudit` and named no section; now `as "On a re-audit" says` |
| 389-397 | Step 4: `capReached`, neither | audit-build-4-close.md | moved |  |
| 398-414 | "Before a re-audit, choose its scope", "On a re-audit" | audit-build-reaudit.md | moved |  |
| 415-442 | Notes and deferrals, Out-of-scope items, Test findings, Commit the TRD, start of Publish | audit-build-finish.md | moved |  |
| 443 | Publish: "(`.claude/rules/command-status.md` \"Artifact links\"; same publish-and-remember" | audit-build-finish.md | changed | Carried from #288 on origin/main (D17): the artifact-link rule now lives in `command-completion.md` |
| 444-486 | Publish, the report record, Write the records, Open the pull request (last sentence names the two modes, embedded, D18) | audit-build-finish.md | moved |  |
| 487-511 | `## Caller-only modes` introduction and its RETURN lines | audit-build-chained.md | moved | Every RETURN line unchanged |
| 512-545 | `### --chained --defer-close` | audit-build-defer-close.md | moved |  |
| 546-569 | `### --chained --close-deferred`, steps 1 to 3 up to the unsynced-boards check | audit-build-close-deferred.md | moved |  |
| 570 | `--close-deferred` step 3: "the PR with `pull-request.js ensure`, as above" | audit-build-close-deferred.md | changed | Anchor (D1): "as above" crossed into `finish` and named no section; now `as in "Open the pull request"` |
| 571-575 | `--close-deferred` step 4 | audit-build-close-deferred.md | moved |  |
| 576-649 | `## Readout` (incl. "Unsynced boards"); separator | audit-build-readout.md | moved |  |
| 650-713 | Output discipline, Autonomous-execution discipline, Autonomy is the default | core | moved |  |

Sizes after the split (bytes):

```text
   14543 packages/core/commands/audit-build.md
    5015 packages/core/contracts/audit-build-4-close.md
   10761 packages/core/contracts/audit-build-audit.md
    1650 packages/core/contracts/audit-build-chained.md
    2245 packages/core/contracts/audit-build-close-deferred.md
    2481 packages/core/contracts/audit-build-defer-close.md
    4948 packages/core/contracts/audit-build-finish.md
    5264 packages/core/contracts/audit-build-readout.md
    1463 packages/core/contracts/audit-build-reaudit.md
    5043 packages/core/contracts/audit-build-rounds.md
   53413 total
```

### Embedded mode-specific sentences (D18)

These stay inside the always-read step that needs them, at the point where it acts differently:
step 4's paragraph "Under `--chained --defer-close` the close above is not performed, only
recorded" (old lines 382-386, in `4-close`) and the pull-request paragraph's last sentence on the
two modes (old line 485, in `finish`).

## Flag paths (TRD 3.6)

Files are named by the part after `audit-build-`. The core is read on every path. "(`reaudit`)"
means when its Read when holds. Each path reaches every instruction it reached before: the last
column names the sections its files carry.

| Path | Reads | Sections reached |
|------|-------|------------------|
| standalone | `audit`, `readout`, `rounds`, `4-close`, `finish` | What it checks; What it may NOT do, But it DOES close the loop; Rejecting a bad finding; Could Not Verify; Execution; Guarding the TRD edit; Writing the audit report; Readout (incl. Unsynced boards); After the workflow returns: steps 0 to 3; After the workflow returns: step 4; Notes and deferrals; Out-of-scope items; Test findings; Commit the TRD; Publish; record the report; Write the records; Open the pull request |
| standalone re-audit | `audit`, `reaudit`, `readout`, `rounds`, `4-close`, `finish` | What it checks; What it may NOT do, But it DOES close the loop; Rejecting a bad finding; Could Not Verify; Execution; Guarding the TRD edit; Writing the audit report; Before a re-audit, choose its scope; On a re-audit; Readout (incl. Unsynced boards); After the workflow returns: steps 0 to 3; After the workflow returns: step 4; Notes and deferrals; Out-of-scope items; Test findings; Commit the TRD; Publish; record the report; Write the records; Open the pull request |
| `--report-only` | `audit`, `readout`, `rounds`, `finish` (and `reaudit` on a re-audit) | What it checks; What it may NOT do, But it DOES close the loop; Rejecting a bad finding; Could Not Verify; Execution; Guarding the TRD edit; Writing the audit report; Readout (incl. Unsynced boards); After the workflow returns: steps 0 to 3; Notes and deferrals; Out-of-scope items; Test findings; Commit the TRD; Publish; record the report; Write the records; Open the pull request; Before a re-audit, choose its scope; On a re-audit |
| `--chained --defer-close` (`/implement-trd` §7.3) | `chained`, `defer-close`, `audit`, (`reaudit`), `readout`, `rounds`, `4-close`, `finish` | Caller-only modes (the RETURN lines); `--chained --defer-close`; What it checks; What it may NOT do, But it DOES close the loop; Rejecting a bad finding; Could Not Verify; Execution; Guarding the TRD edit; Writing the audit report; Before a re-audit, choose its scope; On a re-audit; Readout (incl. Unsynced boards); After the workflow returns: steps 0 to 3; After the workflow returns: step 4; Notes and deferrals; Out-of-scope items; Test findings; Commit the TRD; Publish; record the report; Write the records; Open the pull request |
| `--chained --close-deferred [--verified]` (`/implement-trd` Step 9, `/verify-build`'s held-back close) | `chained`, `close-deferred`, `audit` (at its step 2, for the `trd-hash` form), `4-close`, `finish`, `readout` | Caller-only modes (the RETURN lines); `--chained --close-deferred`, steps 1 to 4; What it checks; What it may NOT do, But it DOES close the loop; Rejecting a bad finding; Could Not Verify; Execution; Guarding the TRD edit; Writing the audit report; After the workflow returns: step 4; Notes and deferrals; Out-of-scope items; Test findings; Commit the TRD; Publish; record the report; Write the records; Open the pull request; Readout (incl. Unsynced boards) |
| No TRD exit | core only | the core: User Input, the No TRD exit |

## Departures from the TRD's text

- **More `changed` rows than the TRD names.** TRD 3.2 and the grounding name lines 48, 223 and
  388 and ask to check 366 and 570. Line 570 ("as above", `close-deferred` into `finish`) names no
  section and is changed. Line 365-366 ("open the PR as below") is left: it sits in a list of steps
  ("commit the TRD, publish, write the records and open the PR") each of which is a Sections entry
  of `finish`, so the index resolves it. Other "above"/"below" anchors that now cross a file name
  a section or a command term the index lists and stay: lines 152, 261-262 ("chain below"),
  277 and 283-284 ("readout below", "close record below"), 326 ("the trdHash above", defined by
  Execution), 386, 388's "records ref below", 489 and 626-627.
- **D17.** origin/main had moved on to 2cbbf26b (#288, "fix-always-loaded-context") when this was
  written. It edits one line of the old `audit-build.md` (old line 443: the artifact-link pointer
  now names `command-completion.md`, a file that arrives with that merge). It is carried into the
  moved text as a `changed` row. Its other edits are not this task's.
- **The index section ends with a separator (`---`).** It is part of the added text, so the core
  read alone has a separator before Output discipline as the old file had; read through
  `commandText` the separator sits between the index and `## What it checks`.
- **Re-reading table.** The `readout` clause of TRD 3.3 is stated in prose after the table.
- **Byte estimates (the TRD's unverified claim).** The TRD estimated the core at about 14,500
  bytes; measured, it is 14,569 (about 70 above). The 20,000 budget holds with wide headroom.
