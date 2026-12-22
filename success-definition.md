# Functional Success Definition: step-file-read-before-step

**Source**: §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-22T06:46:25Z
**Criteria**: 6

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | In each of 3 live headless runs of plain `/implement-trd` on a fixture TRD, the lead reads all 14 default-path step files | §Reproduction Expected: "All 14 default-path files read"; Steps; O4 | For each run: the session transcript, plus an ordered list extracted from it of the `contracts/` files the lead read, showing all 14 default-path files and none missing (including the verification and checkpoint-commit files, the ones skipped in Actual) | [read] | locator | 3 | O4 |
| FS-2 | In each of 3 live headless runs of plain `/implement-trd` on a fixture TRD, every default-path step file is read before the first (marker) action of its step | §Reproduction Expected: "each before its step's first action"; O4 | For each run: a per-step table extracted from the transcript pairing the position of the step file's Read with the position of that step's marker action, the Read earlier in every row; a step whose marker action has no earlier Read, or whose marker was never found, is shown as such rather than omitted | [read] | locator | 3 | O4 |
| FS-3 | Each of the five split commands tells the run, at the start of every step, to Read that step's file(s) before anything else in the step, even if the step seems familiar | O1; §Reproduction Actual: "nothing marks where a step starts" | For each of the five commands: the quoted instruction with its file and line, showing all three elements (at the start of every step, before anything else in the step, even if it seems familiar) | [read] | locator | 5 | O1 |
| FS-4 | Every hand-off from one step to another names the file to open next, not only a step number | O2; §Reproduction Actual: "hand-offs in the step files name a step number, never the file" | A listing of every step-to-step hand-off found in the split commands and their step files, each with its file and line, the quoted text and the file it names, with no hand-off left without a file; the search used to find them is included | [read] | locator |  | O2 |
| FS-5 | A test fails when a split command's core lacks the boundary rule (read the step's file before anything else in the step) | O3 | Test output from two runs: passing on the unmodified tree, and failing on a throwaway copy with the rule removed from a core, the failure naming the missing rule or the core | [read] | locator |  | O3 |
| FS-6 | A test fails when a hand-off names a step but no file | O3 | Test output from two runs: passing on the unmodified tree, and failing on a throwaway copy where a hand-off is reduced to its step number, the failure identifying that hand-off | [read] | locator |  | O3 |

A criterion carrying a `Parts` count cannot pass incrementally: it is `met` only when every part is proven, otherwise `not_met` with the shortfall named. For FS-1 and FS-2 the parts are the 3 runs; for FS-3 they are the five commands.
