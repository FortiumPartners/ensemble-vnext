# Verification plan: fix-merge-up-sync-head

**Written**: 2026-11-28T22:08:57Z by /refine-verification
**From run**: stuck at 13/14 (iteration 3 of 3; must-pass 5 of 6), report `.trd-state/fix-merge-up-sync-head/verification-report.md`
**Agreed with**: derived from the evidence; no open items
**Next run scope**: targeted — the open criterion FS-6 and what `packages/core/lib/merge-up.js` reaches (FS-1 to FS-5, FS-7 to FS-10, FS-12 to FS-14), with its tests and `.claude/lib` copy; FS-11 (`ship-sequencer.js`) is carried forward unless that file changes

## Blockers
| ID | Blocker | Files | After | Unblocks |
|----|---------|-------|-------|----------|
| B1 | In `sync-head`'s redo-merge-in path, stop restoring intent-to-add (`git add -N`) entries after the move. When any exist, return `ok: false` naming them, before any ref or index change (HEAD unmoved, as the staged-then-edited case already does), telling the reader to add or unstage them. Delete the restore code. Detect them over the whole repository from any working directory, and read the other index listings the same way (`--no-relative`, so a `diff.relative` setting cannot narrow them). Replace the test "stays marked" with failing-first tests: run from a subdirectory, and a file named `src/[ab].js` beside an untracked `src/b.js`; each leaves HEAD, status and diffs unchanged. Mirror to `.claude/lib`; update the code comment, and the contract or guide only if they promise the restore | `packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js` | — | FS-6 |

## Slices
| Order | Slice | Criteria |
|-------|-------|----------|
| 1 | uncommitted state survives a redo-merge-in | FS-6 |

## Owner rulings
| ID | Ruling | Written into |
|----|--------|--------------|
| none | | |

## Accepted as not verifiable
| Criterion | Ruling | Why |
|-----------|--------|-----|
| none | | |

## Extra checks
| Skill | Inputs |
|-------|--------|
| none | |

## Stop rule
max-rounds: 3
stop-when-closed-below: 1
always: stop when nothing is left to build
