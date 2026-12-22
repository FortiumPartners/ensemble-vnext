# Verification plan: step-file-read-before-step

**Written**: 2026-12-22T07:51:00Z by /refine-verification
**From run**: stalled at 4/6, report `.trd-state/step-file-read-before-step/verification-report.md`
**Agreed with**: derived from the evidence; no open items
**Next run scope**: targeted — the open criteria FS-4 and FS-6, plus FS-1, FS-2 (3 live headless runs, because the blockers edit step files a plain run reads) and FS-5 (the blockers edit its test helper). FS-3 carries forward unless a command core or one of its other covering files changes.

## Diagnosis

4 of 6 criteria proven. Two must-pass objectives are unproven, both as build defects the check judged failed (2 open):

- O2, every hand-off from one step to another names the file to open next (criterion FS-4): some hand-offs still name a step or section and no file.
- O3, a test fails when a hand-off names a step but no file (criterion FS-6): the test matches a fixed list of verbs, so other wordings pass. Two rounds of widening the list still left misses.

## Blockers
| ID | Blocker | Files | After | Unblocks |
|----|---------|-------|-------|----------|
| B1 | Name the file in each hand-off that lacks one: "Record the success definition, below" (verify-build-3-derive.md:15); "as the fix loop's step 2 records one" (verify-build-chained.md:10, verify-build-2-preflight-inputs.md:20-21; say to read only that step, since a --chained run does not otherwise open the fix loop); "the step 1b refusal, handled exactly as there" (verify-build-4-dispatch.md:38-39); "as in step 1b" (verify-build-5-report.md:66-67); "see that step's Error Handling" (implement-trd-1-preflight.md:97). Mirror into `.claude/` | `packages/core/contracts/` (the files named) and their `.claude/contracts/` copies | — | FS-4 |
| B2 | Replace the verb-list match with the opposite rule: any sentence in a split command's text that refers to a step, § section or titled section held in another file fails unless it names that file. Exceptions go in a short explicit list, each with its reason it is not a hand-off. Name the file in whatever this newly finds. Show it fails when "§3.6a (.claude/contracts/implement-trd-3-environment.md)" at implement-trd-3-derive.md:7 loses its file | `test/helpers/step-boundary.js`, `packages/core/commands/step-boundary.test.js`, plus any step file it flags (mirrored) | B1 | FS-6, FS-4 |

## Slices
| Order | Slice | Criteria |
|-------|-------|----------|
| 1 | hand-off wording and the test that guards it | FS-4, FS-6 |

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
