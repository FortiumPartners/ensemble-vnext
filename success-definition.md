# Functional Success Definition: fix-telemetry-gitignore

**Source**: docs/TRD/fix-telemetry-gitignore.md §Reproduction (extracted to .trd-state/fix-telemetry-gitignore/derive-source.md)
**Source kind**: reproduction
**Derived**: 2026-12-05T05:40:44.449Z
**Criteria**: 2

Both criteria come from the reproduction's single Expected line (derive-source.md line 12), split into its two observable halves: what the telemetry folder holds, and what git reports. Each is exercised by the reproduction's own Steps 1-3 in a scratch git repository (a CLI stack: invoke the hook as the steps do, assert on files written and command output). No criterion was written for the hook's exit code: the Expected line does not state one.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | After the usage-telemetry hook records a line (Steps 1-2, with `ensemble.sunstoneMetrics` true), `.ensemble/telemetry/` holds both `usage.jsonl` and a `.gitignore` whose content is exactly `*\n` (one asterisk, one newline, nothing else) | §Reproduction, Expected (derive-source.md line 12): "`.ensemble/telemetry` holds `usage.jsonl` and `.gitignore` = `*\n`" | CLI transcript of Steps 1-3 showing `ls -a <scratch>/.ensemble/telemetry` listing `.gitignore` and `usage.jsonl`, plus a byte dump of the ignore file (e.g. `od -c` showing `*  \n` and a 2-byte size) | [read] | locator | | O1 |
| FS-2 | After the same hook run, `git status -s -uall` in the scratch repository lists nothing under `.ensemble/telemetry/` (in particular, no `?? .ensemble/telemetry/usage.jsonl` and no `?? .ensemble/telemetry/.gitignore`) | §Reproduction, Expected (derive-source.md line 12): "`git status -s -uall` prints nothing under `.ensemble/telemetry/`"; Actual line shows the failing output `?? .ensemble/telemetry/usage.jsonl` | CLI transcript of Step 3's `git status -s -uall` run in the scratch repository after the hook ran, with the full output bracketed by literal begin/end marker lines and a `grep -c '.ensemble/telemetry/'` count of 0 over that output | [read] | locator | | O1 |
