# Functional Success Definition: bead-title-backticks

**Source**: .trd-state/bead-title-backticks/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-03T20:18:36Z
**Criteria**: 2

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | Running the reproduction command on the fixture TRD prints the FIX-001 title exactly as the expected output has it, with the backticks kept around both `truncate(text, max)` and `src/text.js` | §Expected line 28; §Steps line 9 | Saved stdout of the §Steps command, compared line for line with the §Expected block (lines 28-29); locator is the whole of line 28, whose description part reads: Add `truncate(text, max)` to `src/text.js` and export it (1h) | [read] | locator | | O1 |
| FS-2 | Running the reproduction command on the fixture TRD prints the FIX-002 title exactly as the expected output has it, with the backticks kept around both `truncate` and `test/text.test.js` | §Expected line 29; §Steps line 9 | Saved stdout of the §Steps command, compared line for line with the §Expected block (lines 28-29); locator is the whole of line 29, whose description part reads: Add node:test tests for `truncate` to `test/text.test.js` (1h) | [read] | locator | | O1 |
