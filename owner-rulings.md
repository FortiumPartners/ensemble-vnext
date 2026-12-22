## Owner rulings (verification-plan.md)
| ID | Ruling | Written into |
|----|--------|--------------|
| R1 | OWNER-CALL, decided by: agent (--auto). FS-4 (prompt-length before/after figures) is a definition problem: it names a "completion report under .trd-state/" that nothing produces. Change the criterion, not the build: FS-4 is met when `docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md` records the before figures (396,514 and 396,408 characters from the investigation, plus the reproduced ones) and the after figures from the same harness. The completion report still cites that file, but the citation is not a condition of `met`. Reason: TRD decision D17 (line 95) chose that file and rejected "the completion report only", because the report is written after verification; open question OQ-5 (line 738) names the same file; the file already holds both sets of figures. Rules out: building a duplicate report under .trd-state/, which proves nothing more. | the plan only (an `--auto` ruling never goes into the PRD or TRD); the next /verify-build rewords FS-4 in the success definition |

## Accepted as not verifiable
none

