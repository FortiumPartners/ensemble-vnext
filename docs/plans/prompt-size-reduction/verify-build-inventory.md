# Inventory: /verify-build split into a core and step files

TRD: `docs/TRD/split-verify-build-and-audit-build.md` (D9). Old file:
`packages/core/commands/verify-build.md` at 35444848 (1,037 lines, 77,496 bytes). New core: 16150
bytes. Written by SVA-B003; no code checks it.

## The one-time diff

Run from the repository root. The table below is its output at the SVA-B003 change, generated
from the diff output, not written by hand:

```bash
diff <(git show 35444848:packages/core/commands/verify-build.md) \
     <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('verify-build'))")
```

Every hunk of its output, matched to the rows below (rows are named by their old lines). No text
moved out of order except the `--no-fix` paragraph (old lines 788-790), which moved to its own file
(`verify-build-no-fix.md`, read only with `--no-fix`, so the mode's text is not in an always-read
file; O3, FS-7); it shows as one removal and one arrival:

| Hunk | Row |
|------|-----|
| `22c22` | 22 |
| `38,56d37` | 38-56 (history) |
| `68a50,156` | `none` (added) |
| `173c261` | 173 |
| `336,340d423` | 336-340 (history) |
| `729c812` | 729 |
| `782c865` | 782 |
| `788,790d870` | 788-790 (out of order: leaves here) |
| `792c872` | 792 |
| `824a905,909` | 788-790 (out of order: arrives here); `none` (added: the `--no-fix` heading) |
| `855c940` | 855 |
| `948,949c1033,1034` | 948; 949 |
| `961c1046` | 961 |
| `972c1057` | 972 |
| `999c1084` | 999 |

## Rows

Dispositions: `moved` (verbatim), `history` (to `docs/rules-history/verify-build.md`),
`changed` (edited; the note gives the reason), `added` (new text). Step files are under
`packages/core/contracts/`, mirrored to `.claude/contracts/`. Rows cover old lines 1-1037 with no gap
or overlap.

| Lines | Heading | Destination | Disposition | Note |
|-------|---------|-------------|-------------|------|
| 1-21 | Frontmatter, `## User Input` | core (`commands/verify-build.md`) | moved |  |
| 22 | User Input: `--publish` paragraph | core (`commands/verify-build.md`) | changed | Anchor (D1): "every `/implement-trd` chain below" named no section, and the chains (old lines 852 and 891) now sit in the `fix-loop` file; now "every `/implement-trd` chain the fix loop makes" |
| 23-35 | User Input: `--chained`, `--criteria`; separator | core (`commands/verify-build.md`) | moved |  |
| 36-37 | `## Why this exists separately`: heading | core (`commands/verify-build.md`) | moved |  |
| 38-56 | "The loop is the same loop..." through "...the ordinary act of 'verify what is already built.'" | docs/rules-history/verify-build.md | history | Retired (TRD 3.5): why the command exists beside `/implement-trd`; the operative rules are step 1a.1's automatic resume and the Readout's NEXT |
| 57-68 | Why this exists: "never dispatches an implementer", "DOES derive"; separator | core (`commands/verify-build.md`) | moved |  |
| none | `## Step files`: the four read rules, the index table, **Re-reading after a compaction**, **Finding the current step after a compaction** and the per-step file table | core (`commands/verify-build.md`) | added | New text (TRD 3.3, 3.4, D6, D7) |
| 69-156 | `## Steps`, Step 1, Step 1a, Step 1b | verify-build-1-resolve.md | moved |  |
| 157-172 | Step 2, Step 3 | verify-build-2-preflight-inputs.md | moved |  |
| 173 | Step 3: the `verification.md` need under the fix loop | verify-build-2-preflight-inputs.md | changed | Anchor (D1): "see below" named no section; now `see "`--chained`" below`, which the index resolves |
| 174-221 | Step 3 | verify-build-2-preflight-inputs.md | moved |  |
| 222-335 | Step 3a, up to "Reported from the field" | verify-build-3-derive.md | moved |  |
| 336-340 | "**Reported from the field, 2026-08-23.**..." | docs/rules-history/verify-build.md | history | Retired (TRD 3.5): the reasoning behind step 3a, which already states the rule |
| 341-403 | "Record the success definition", Step 3b, Step 3c | verify-build-3-checks-lanes.md | moved | D3: the paragraph applies on every path, so it starts this always-read file |
| 404-491 | Step 4 | verify-build-4-dispatch.md | moved |  |
| 492-573 | Step 5 | verify-build-5-report.md | moved |  |
| 574-694 | `## Readout` | verify-build-readout.md | moved |  |
| 695-728 | `## `--chained`` | verify-build-chained.md | moved |  |
| 729 | `--chained`: "Writes the records first" | verify-build-chained.md | changed | Carried from #288 on origin/main (D17): the records-ref rule now lives in `command-completion.md` |
| 730-734 | `## `--chained`` | verify-build-chained.md | moved |  |
| 735-781 | `## `--criteria <ids>`` | verify-build-criteria.md | moved |  |
| 782 | `## --fix [plan-path], --no-fix, and --resume` heading | verify-build-fix-flags.md | changed | `--no-fix` moved to its own file (O3, FS-7); the heading now reads `## --fix [plan-path] and --resume` |
| 783-787 | `--fix`, `--resume` section: the default | verify-build-fix-flags.md | moved |  |
| 788-790 | "**`--no-fix` makes the run report-only** ..." | verify-build-no-fix.md | changed | Moved out of the always-read `fix-flags` into a file read only with `--no-fix` (O3, FS-7), under a new `## --no-fix` heading. Anchors (D1): "Steps 1–5 above" is now "Steps 1–5", and "the no-plan case below" names the `--fix [plan-path]` and `--resume` section; one sentence added saying the fix loop's file is not read |
| 791 | `--fix`, `--resume` section: the no-plan case | verify-build-fix-flags.md | moved |  |
| 792 | `--fix`, `--resume`: the no-plan case | verify-build-fix-flags.md | changed | Anchor (D1): "NEXT follows O4, above" pointed at a decision id defined in the Readout, which no index row lists; now "O4, in the Readout" |
| 793-824 | `--fix`, `--resume` section; `### --resume` | verify-build-fix-flags.md | moved |  |
| 825-854 | The fix loop, steps 0 to 3 | verify-build-fix-loop.md | moved |  |
| 855 | The fix loop, step 3: the no-plan case | verify-build-fix-loop.md | changed | Anchor (D1): "the section above" moved to another file and named no section; now names the `--fix [plan-path]` and `--resume` section (renamed when `--no-fix` left it) |
| 856-947 | The fix loop, steps 3 to 6 | verify-build-fix-loop.md | moved |  |
| 948 | The fix loop, step 6: the readout | verify-build-fix-loop.md | changed | Anchor (D1): "the Diagnosis counts (above, unchanged)" pointed at the Readout; now "(in the Readout, unchanged)" |
| 949 | The fix loop, step 6: the readout | verify-build-fix-loop.md | changed | Anchor (D1): "NEXT follows O4, above" as at line 792; now "O4, in the Readout" |
| 950-960 | The fix loop, step 6 | verify-build-fix-loop.md | moved |  |
| 961 | The fix loop, step 6: the one banner and `PushNotification` | verify-build-fix-loop.md | changed | Carried from #288 on origin/main (D17): `command-status.md` Path A is now `command-completion.md` Path A |
| 962-965 | The fix loop, step 6; separator | verify-build-fix-loop.md | moved |  |
| 966-971 | Output discipline, Artifact link heading area | core (`commands/verify-build.md`) | moved |  |
| 972 | `### Artifact link` heading | core (`commands/verify-build.md`) | changed | Carried from #288 on origin/main (D17): the heading now points at `command-completion.md` |
| 973-998 | Artifact link, Autonomous-execution discipline | core (`commands/verify-build.md`) | moved |  |
| 999 | Artifact link: "Then write the records to the ref, once" | core (`commands/verify-build.md`) | changed | Carried from #288 on origin/main (D17): the records-ref rule now lives in `command-completion.md` |
| 1000-1037 | Artifact link, Autonomous-execution discipline | core (`commands/verify-build.md`) | moved |  |

Sizes after the split (bytes):

```text
   16150 packages/core/commands/verify-build.md
    5350 packages/core/contracts/verify-build-1-resolve.md
    4731 packages/core/contracts/verify-build-2-preflight-inputs.md
    4826 packages/core/contracts/verify-build-3-checks-lanes.md
    7718 packages/core/contracts/verify-build-3-derive.md
    8757 packages/core/contracts/verify-build-4-dispatch.md
    5294 packages/core/contracts/verify-build-5-report.md
    2739 packages/core/contracts/verify-build-chained.md
    3999 packages/core/contracts/verify-build-criteria.md
    2799 packages/core/contracts/verify-build-fix-flags.md
   12335 packages/core/contracts/verify-build-fix-loop.md
     263 packages/core/contracts/verify-build-no-fix.md
    9327 packages/core/contracts/verify-build-readout.md
   84288 total
```

### Embedded mode-specific sentences (D18)

These stay inside the always-read step that needs them, at the point where it acts differently: step
2's sentence on the fix loop and `--chained` (old lines 172-176), step 3b's "Under `--criteria`, skip
this step entirely" and its fix-loop sentence (356-362), step 3c's `--criteria` overrides (396-402),
Step 4's (483-490).

## Flag paths (TRD 3.6)

Files are named by the part after `verify-build-`. The core is read on every path. "(`3-derive`)"
means when its Read when holds. Each path reaches every instruction it reached before: the last
column names the sections its files carry.

| Path | Reads | Sections reached |
|------|-------|------------------|
| TRD, no plan in force (incl. `--chained` on a TRD alone, which is ignored; `--publish`, `--cap`) | `fix-flags`, `1-resolve`, `2-preflight-inputs`, `(3-derive)`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5; Readout |
| TRD, plan in force, or `--fix <plan>` | `fix-flags`, `1-resolve`, `fix-loop`, `2-preflight-inputs`, `(3-derive)`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; The fix loop, steps 0 to 6; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5; Readout |
| `--no-fix` | `fix-flags`, `no-fix`, `1-resolve`, `2-preflight-inputs`, `(3-derive)`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` | `--fix`, `--resume` (incl. `### --resume`); `--no-fix`; Steps 1, 1a, 1b; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5; Readout |
| `--resume`, or step 1a.1's automatic resume | `fix-flags`, `1-resolve`, `2-preflight-inputs`, `(3-derive)`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5; Readout |
| `--fix` with `--resume` | `fix-flags` (refused before step 1) | `--fix`, `--resume` (incl. `### --resume`) |
| run limit refused at step 1b | `fix-flags`, `1-resolve` (the Artifact link section is in the core) | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b |
| sweep file | `fix-flags`, `1-resolve`, `2-preflight-inputs`, `3-derive`, `3-checks-lanes`, `4-dispatch`, `5-report`, `readout` | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5; Readout |
| sweep file `--chained` (`/plan --implement`) | `fix-flags`, `1-resolve`, `chained`, `2-preflight-inputs`, `3-derive`, `3-checks-lanes`, `4-dispatch`, `5-report` | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; `--chained`; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5 |
| `--criteria <ids> --no-fix --chained` (`/ship-build`) | `fix-flags`, `no-fix`, `1-resolve`, `chained`, `criteria`, `2-preflight-inputs`, `(3-derive)`, `3-checks-lanes`, `4-dispatch`, `5-report` | `--fix`, `--resume` (incl. `### --resume`); `--no-fix`; Steps 1, 1a, 1b; `--chained`; `--criteria <ids>`; Steps 2, 3; Step 3a; Record the success definition, Steps 3b, 3c; Step 4; Step 5 |
| `--criteria` naming an unknown id | `fix-flags`, `1-resolve`, `chained`, `criteria` (ends `RETURN → not run: unknown criterion <id>`) | `--fix`, `--resume` (incl. `### --resume`); Steps 1, 1a, 1b; `--chained`; `--criteria <ids>` |

## Sharing with /implement-trd's verification step (D10)

Method: every run of two or more consecutive identical lines, blank lines included, between the
old `verify-build.md` at 35444848 and each `packages/core/contracts/implement-trd-*.md`
(`implement-trd-8-verify.md` holds §8.1 to §8.5). Result, as D10 expected: **no block qualifies for a
shared step file**, because none is identical in words and in the conditions around it.

| Run | verify-build lines | implement-trd file lines | Why it is not shared |
|-----|--------------------|--------------------------|----------------------|
| The `nonBlocking` payload paragraph and its `record-nonblocking` command (8 lines with the blank lines at both ends) | 536-543 | `implement-trd-8-verify.md` 603-610 | Sits mid-paragraph, between a lead-in and a tail whose conditions differ: verify-build records after every workflow return (the first dispatch, each fix round's step 4, the re-proof retry), whatever the outcome; implement-trd records once, only when `outcome` is `satisfied`, and never promotes the entry to a task |
| "A red proof is re-run, never started over" (5 lines, about 480 bytes) | 425-429 | `implement-trd-8-verify.md` 477-481 | Ends a paragraph whose conditions differ (implement-trd: end of run, HEAD usually local, the fresh and `--resume` paths; verify-build: the first dispatch and each fix round, the `--criteria` restriction) |
| Single shell commands inside fenced blocks (`verification-runs.js check`, `record-ref.js ensure`, `record-criteria`), and two Workflow-argument comment lines (3 lines at most) | 117-119, 183-185, 525-527 | `implement-trd-3-derive.md` 177-179, `implement-trd-8-verify-intro.md` 34-36, `implement-trd-1-preflight.md` 81-83, `implement-trd-8-verify.md` 590-592 | One command or comment inside a dispatch or step block whose values differ; extracting them would add a citation and a Read at the same step |

The "Identical to `/implement-trd` §3.6a / §8.1a / §8.1b — read that section and follow it" lines
stay verbatim and keep resolving through implement-trd's index.

## Departures from the TRD's text

- **More `changed` rows than the TRD names.** TRD 3.1 and D5 name one (line 22). Four more
  "above"/"below" anchors now point into another file and name no section the index resolves
  (D1): lines 173, 792, 855 and 948-949. Four more rows carry #288's edits (D17, below).
- **The index section ends with a separator (`---`).** It is part of the added text: the old
  separator at lines 964-965 ends the `fix-loop` file, so the core would otherwise run the index
  straight into `## Output discipline`.
- **Re-reading table.** The `readout` row of 3.3 is stated in prose after the table, as 3.3's last
  sentence says ("otherwise re-read when its Read when next holds").
- **D17.** origin/main had moved on to 2cbbf26b (#288, "fix-always-loaded-context") when this was
  written. It edits four lines of the old `verify-build.md` (old lines 729, 961, 972 and 999: the
  records-ref rule and the Path A pointer now name `command-completion.md`, a file that arrives
  with that merge). They are carried into the moved text as `changed` rows. Its other edits to
  `verify-command-surface.test.js` and the shipped-hash list are not this task's.

## Tests re-anchored

None in this task: SVA-B002 already switched every reader to `commandText`/`commandFiles`.

## Merge with main (2026-12-22)

After this split was built, `origin/main` changed the old `verify-build.md` in 20 places (the pass-briefs-and-contracts-by-path work, #290: the workflow argument names `contractDir`, `notesPath`, `stackHintPaths`, `rulingsPath`, the field count 34 → 35, the preflight workflow check, shorter prose; and the `command-completion.md` renames). Each edit was re-applied by hand at its new home in `verify-build-2-preflight-inputs.md`, `3-derive`, `4-dispatch`, `criteria` and `fix-loop` (the renames were already in place). The same was checked for `audit-build.md` (one citation rename, already in place). No instruction moved or changed beyond what main changed.
