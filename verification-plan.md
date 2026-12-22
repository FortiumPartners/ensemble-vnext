# Verification plan: pass-briefs-and-contracts-by-path

**Written**: 2026-12-22T00:31:00Z by /refine-verification
**From run**: satisfied at 22/23 (all 15 must-pass met), report `.trd-state/pass-briefs-and-contracts-by-path/verification-report.md`
**Agreed with**: the `--auto` product-manager agent, on one item (FS-4, the evidence gap that stayed a gap after its one re-capture); everything else derived from the evidence
**Next run scope**: targeted — only FS-4 (reworded as R1 says). Since the satisfied report the only change is one run-record file, `.claude/verification-notes.md` (class: record), so the 22 met criteria stand. Default applied under `--auto`.

## Blockers
none

## Slices
none

## Owner rulings
| ID | Ruling | Written into |
|----|--------|--------------|
| R1 | OWNER-CALL, decided by: agent (--auto). FS-4 (prompt-length before/after figures) is a definition problem: it names a "completion report under .trd-state/" that nothing produces. Change the criterion, not the build: FS-4 is met when `docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md` records the before figures (396,514 and 396,408 characters from the investigation, plus the reproduced ones) and the after figures from the same harness. The completion report still cites that file, but the citation is not a condition of `met`. Reason: TRD decision D17 (line 95) chose that file and rejected "the completion report only", because the report is written after verification; open question OQ-5 (line 738) names the same file; the file already holds both sets of figures. Rules out: building a duplicate report under .trd-state/, which proves nothing more. | the plan only (an `--auto` ruling never goes into the PRD or TRD); the next /verify-build rewords FS-4 in the success definition |

## Accepted as not verifiable
none

## Extra checks
| Skill | Inputs |
|-------|--------|
| none | |

## Stop rule
max-rounds: 3
stop-when-closed-below: 1
always: stop when nothing is left to build
