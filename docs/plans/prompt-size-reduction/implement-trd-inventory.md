# Inventory: /implement-trd split into a core and step files

TRD: `docs/TRD/split-implement-trd-core-and-steps.md` (D8). Old file:
`packages/core/commands/implement-trd.md` at c21a99d9 (3,326 lines, 215,682 bytes). New core:
19,981 bytes. Written by SPLIT-B004, updated by SPLIT-T001, code review and AMEND-001; no code checks it.

## The one-time diff

Run from the repository root. The table below is its output at e90ec89b:

```bash
diff <(git show c21a99d9:packages/core/commands/implement-trd.md) \
     <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('implement-trd'))")
```

Every hunk of its output, matched to the rows below (rows are named by their old lines):

| Hunk | Row |
|------|-----|
| `70,75d69` | 70-75 (removed from the core) |
| `84c78` | 84-86 |
| `86c80` | 84-86 |
| `88,107d81` | 88-93, 94-99, 100-104, 105-107 (removed from the core) |
| `116,126d89` | 116-126 (removed from the core) |
| `129,134c92` | 129-135 (removed from the core) |
| `136,143c94` | 136-144 (removed from the core); `none` (first line of the added section) |
| `144a96,181` | `none` (added) |
| `152c189` | 152 |
| `193c230` | 193 |
| `811a849,867` | 88-93, 116-126 (arrival) |
| `1115c1171` | 1115 |
| `1194c1250` | 1194 |
| `1237c1293` | 1237 |
| `1249a1306,1312` | 129-135 (arrival) |
| `1375,1391d1437` | 1375-1391 |
| `1395,1405d1440` | 1395-1405 |
| `1505c1540` | 1505 |
| `1704a1740,1748` | 136-144 (arrival) |
| `1817,1824d1860` | 1817-1824 |
| `1848c1884` | 1848 |
| `1853a1890,1903` | 70-75, 94-99 (arrival) |
| `1858,1881d1907` | 1858-1881 |
| `1978a2005,2011` | 100-104 (arrival) |
| `2022c2055` | 2022 |
| `2673a2707,2711` | 105-107 (arrival) |

## Rows

Dispositions: `moved` (verbatim), `history` (to `docs/rules-history/implement-trd.md`),
`changed` (edited or moved out of order; the note gives the reason), `added` (new text). Step
files are under `packages/core/contracts/`, mirrored to `.claude/contracts/`.

| Lines | Heading | Destination | Disposition | Note |
|-------|---------|-------------|-------------|------|
| 1-69 | Frontmatter, Usage, User Input | core (`commands/implement-trd.md`) | moved |  |
| 70-75 | User Input: "A default run (no `--chained`)..." | implement-trd-7-review-audit.md | changed | D4 move (d): verbatim, out of the core, under the `## Step 7` heading |
| 76-83 | Execution Model: heading, pipeline line | core (`commands/implement-trd.md`) | moved |  |
| 84-86 | Execution Model: preamble | core (`commands/implement-trd.md`) | changed | Anchors pointed at blocks that left the core: "both stages below" is now "both stages (§3.6 and Step 8)", "composition note below" is now "composition note" |
| 87 | blank | core (`commands/implement-trd.md`) | moved |  |
| 88-93 | Execution Model: DERIVE block | implement-trd-3-derive.md | changed | D4 move (e): verbatim, in a fenced block, under the `### 3.6` heading |
| 94-99 | Execution Model: AUDIT block | implement-trd-7-review-audit.md | changed | D4 move (e): verbatim, in a fenced block, under the `## Step 7` heading |
| 100-104 | Execution Model: FUNCTIONAL VERIFICATION block | implement-trd-8-verify-intro.md | changed | D4 move (e): verbatim, in a fenced block, under the `## Step 8` heading |
| 105-107 | Execution Model: CLOSE block | implement-trd-9-completion.md | changed | D4 move (e): verbatim, in a fenced block, under the `## Step 9` heading |
| 108-115 | Execution Model: Phase Loop (state-write-before-dispatch) | core (`commands/implement-trd.md`) | moved |  |
| 116-126 | Execution Model: `--resume` composition paragraph | implement-trd-3-derive.md | changed | D4 move (c): verbatim, under the `### 3.6` heading, after the DERIVE block |
| 127-128 | end of the Execution Model fence | core (`commands/implement-trd.md`) | moved |  |
| 129-135 | "The per-task cycle..." | implement-trd-4-phase-loop.md | changed | D4 move (b): verbatim, under the `## Step 4` heading |
| 136-144 | "**Task vs Agent:**..." | implement-trd-6-state.md | changed | D4 move (a): verbatim, under the `## Step 6` heading |
| 145-146 | separator | core (`commands/implement-trd.md`) | moved |  |
| none | `## Step files`: the step index, its four read rules, **Re-reading after a compaction**, **Finding the current step after a compaction** and the per-step file table | core (`commands/implement-trd.md`) | added | New text (TRD 3.2, D6, 3.3) |
| 147-151 | Step 1, §1.0 | implement-trd-1-preflight.md | moved |  |
| 152 | §1.0 | implement-trd-1-preflight.md | changed | Code review: `$ARGUMENTS` is substituted only in the command file, so this now names the user input |
| 153-192 | §1.0-§1.2 | implement-trd-1-preflight.md | moved |  |
| 193 | §1.2 | implement-trd-1-preflight.md | changed | Code review: the same `$ARGUMENTS` rewording as line 152 |
| 194-333 | §1.2-§1.6 | implement-trd-1-preflight.md | moved |  |
| 334-435 | Step 2, §2.1-§2.2 | implement-trd-2-resume-flags.md | moved |  |
| 436-481 | §2.3, §2.4 | implement-trd-2-state-check.md | moved |  |
| 482-532 | Step 3, §3.1 | implement-trd-3-parse.md | moved |  |
| 533-571 | §3.1b | implement-trd-3-beads.md | moved |  |
| 572-809 | §3.2-§3.5 | implement-trd-3-delegation.md | moved |  |
| 810-1040 | §3.6 | implement-trd-3-derive.md | moved |  |
| 1041-1114 | §3.6a | implement-trd-3-environment.md | moved |  |
| 1115 | §3.6a | implement-trd-3-environment.md | changed | Anchor: "above" is now "in §3.6" |
| 1116-1176 | §3.6a | implement-trd-3-environment.md | moved |  |
| 1177-1193 | §3.7 | implement-trd-3-chained.md | moved |  |
| 1194 | §3.7 | implement-trd-3-chained.md | changed | Anchor: "User Input, above" is now "User Input, in implement-trd.md" |
| 1195-1236 | §3.7 | implement-trd-3-chained.md | moved |  |
| 1237 | §3.7 | implement-trd-3-chained.md | changed | Anchor: "`## Output discipline` below" is now "implement-trd.md's `## Output discipline`" |
| 1238-1247 | §3.7 | implement-trd-3-chained.md | moved |  |
| 1248-1374 | Step 4, §4.0-§4.3 | implement-trd-4-phase-loop.md | moved |  |
| 1375-1391 | "`reviewPrompt` — REMOVED 2026-08-28" | docs/rules-history/implement-trd.md | history | Retired (TRD 3.5) |
| 1392-1394 | `{last_checkpoint_commit_or_merge_base}` definition (live) | implement-trd-4-phase-loop.md | moved | The TRD put these lines inside the retired range; they are live |
| 1395-1405 | "Historical (before 2026-08-28), kept for the reasoning" | docs/rules-history/implement-trd.md | history | Retired (TRD 3.5) |
| 1406-1504 | §4.4 | implement-trd-4-phase-loop.md | moved |  |
| 1505 | §4.4: scaffold-function note | implement-trd-4-phase-loop.md | changed | Factual correction: the step file is delivered by `copy_contracts()`, not `copy_commands()` |
| 1506-1566 | §4.4 | implement-trd-4-phase-loop.md | moved |  |
| 1567-1702 | Step 5, §5.1-§5.4 | implement-trd-5-checkpoint.md | moved |  |
| 1703-1816 | Step 6 schema and notes | implement-trd-6-state.md | moved |  |
| 1817-1824 | Retired session-coordination map and legacy pointer file | docs/rules-history/implement-trd.md | history | Retired (TRD 3.5) |
| 1825-1847 | Beads mirror files, Session vs Persistent State | implement-trd-6-state.md | moved |  |
| 1848 | Session vs Persistent State | implement-trd-6-state.md | changed | Anchor: "see Execution Model, above" is now "see Execution Model in implement-trd.md" |
| 1849-1851 | separator | implement-trd-6-state.md | moved |  |
| 1852-1857 | Step 7 introduction | implement-trd-7-review-audit.md | moved |  |
| 1858-1881 | §7.1 hardening pass — REMOVED | docs/rules-history/implement-trd.md | history | Retired (TRD 3.5) |
| 1882-1976 | §7.2, §7.3 | implement-trd-7-review-audit.md | moved |  |
| 1977-2018 | Step 8 introduction | implement-trd-8-verify-intro.md | moved |  |
| 2019-2021 | §8.1 | implement-trd-8-verify.md | moved |  |
| 2022 | §8.1 | implement-trd-8-verify.md | changed | Anchor: "§6 above" is now "Step 6 schema" |
| 2023-2672 | §8.1-§8.5 | implement-trd-8-verify.md | moved |  |
| 2673-3116 | Step 9, §9.0-§9.1 | implement-trd-9-completion.md | moved |  |
| 3117-3212 | Step 10, Error Handling, Task Priority, Task Timeout, Compatibility | implement-trd-10-stuck-errors.md | moved |  |
| 3213-3326 | Output discipline, Autonomous-execution discipline | core (`commands/implement-trd.md`) | moved |  |

All five of D4's moves, (a) to (e), were needed to bring the core under 20,000 bytes.

## Flag paths (TRD 3.7)

Files are named by the part after `implement-trd-`. "Always" files, read on every path:
`1-preflight` (Step 1), `2-state-check` (§2.3, §2.4), `3-parse` (§3.1), `3-delegation`
(§3.2-§3.5), `4-phase-loop` (Step 4, including §4.1a), `5-checkpoint` (Step 5), `6-state`
(Step 6), `7-review-audit` (§7.2, §7.3), `8-verify-intro` (Step 8 introduction),
`9-completion` (Step 9), `10-stuck-errors` (Step 10). `5-checkpoint` and `10-stuck-errors` are
read when Step 4 starts, because Step 4's loop uses both.

| Path | Also read | Not opened |
|------|-----------|------------|
| default (no flags) | `3-derive` (§3.6), `3-environment` (§3.6a), `8-verify` (§8.1-§8.5) | `2-resume-flags`, `3-beads`, `3-chained` |
| --resume / --continue | default + `2-resume-flags` (§2.2) | `3-beads`, `3-chained` |
| --resume --verify | default + `2-resume-flags`; `3-derive` holds §3.6 step 0 | `3-beads`, `3-chained` |
| --reconcile | default + `2-resume-flags` (§2.1a) | `3-beads`, `3-chained` |
| --reset-state | default + `2-resume-flags` (§2.1) | `3-beads`, `3-chained` |
| --verify alone | default | `2-resume-flags`, `3-beads`, `3-chained` |
| --include-deferred | default (§4.1a is in `4-phase-loop`) | `2-resume-flags`, `3-beads`, `3-chained` |
| --no-verify | `3-derive` (§3.6 step 1's PRD order only), `3-environment` | `8-verify`, `2-resume-flags`, `3-beads`, `3-chained` |
| --chained (also --reconcile --chained --shipping) | `3-chained` (§3.7); + `2-resume-flags` with --reconcile | `3-derive`, `3-environment`, `8-verify`, `3-beads` |
| ensemble.beads on | the path's own files + `3-beads` (§3.1b) | as the path otherwise |

## Departures from the TRD's text

- **Current-step table (TRD 3.3).** `1-preflight` was added to the Step 4 or 5 row: §4 and §5
  cite §1.1 (coverage floors), §1.4 (strategy) and §1.6 (non-goals and risks).
- **Current-step table (TRD 3.3).** `3-derive` was added to the Step 8 row: §8.1 re-derives a
  missing definition by §3.6 step 1's order.
- **Retired range (TRD 3.5).** The first passage is lines 1375-1391, not 1375-1393.
- **D17.** origin/main was still c21a99d9 when the split was made, so there were no new citations
  to carry.

## Tests re-anchored

| Test | Old anchor | New anchor |
|------|------------|------------|
| `implement-trd-battery.test.js`, `gate` slice end | the `reviewPrompt` heading (retired) | the `{last_checkpoint_commit_or_merge_base}` definition |
| `verify-command-surface.test.js`, Step 7 intro slice end | `### 7.1` (retired) | `### 7.2 ` |
| same file, "the Execution Model orders REVIEW -> AUDIT..." | `AUDIT (Step 7.3` in the Execution Model | the same text in the Step 7 file (D4 move (e)) |
| same file, "the usage header and User Input say..." | two phrases in User Input | the moved paragraph in the Step 7 file (D4 move (d)) |
