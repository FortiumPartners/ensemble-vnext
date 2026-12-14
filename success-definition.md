# Functional Success Definition: fix-review-judges-tests

**Source**: .trd-state/fix-review-judges-tests/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-14T01:01:46.898Z
**Criteria**: 2

The reproduction's step greps two files, and its Actual line says both print 0, so the expected
behaviour is stated for each file and each gets its own criterion. Both prove the one must-pass
objective (O1): the end-of-build review (§7.2) is told, verbatim, to judge the tests as well as
the code. The instruction text the criteria require, copied from the Expected section:

> Also judge the tests, with the same care as the code. For each test in the diff, decide whether it would fail if the behaviour it names were broken. Report as a finding: every test that would still pass, every test that asserts nothing or asserts the wrong thing, and every requirement in the project's requirements and design documents that no test covers. These are correctness findings, not nits. List each one separately, in addition to your other findings: they do not count towards the usual limit on the number of findings, and no other finding is left out to make room for them. Fix each one by correcting the test or adding the missing one, and run the tests afterwards.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | In `packages/core/commands/implement-trd.md` §7.2, the `Skill` call for the end-of-build `/code-review` has `args` holding `high --fix {branch_base}...HEAD`, then one blank line, then the test-judging instruction above, word for word | Reproduction §Steps 1 and §Actual ("Both print 0"); §Expected ("The `Skill` call's `args` hold `high --fix {branch_base}...HEAD`, one blank line, then the instruction") | CLI transcript: the reproduction's `grep -c "Also judge the tests, with the same care as the code."` on this file printing 1 or more, plus the extracted `args` value of the §7.2 `Skill` call compared byte-for-byte against the expected string (first line `high --fix {branch_base}...HEAD`, an empty second line, then the full instruction) with the comparison result | [read] | locator | | O1 |
| FS-2 | In `.claude/commands/implement-trd.md` (the vendored copy this repository runs), §7.2's `Skill` call for the end-of-build `/code-review` has `args` holding `high --fix {branch_base}...HEAD`, then one blank line, then the test-judging instruction above, word for word | Reproduction §Steps 1 (greps this file too) and §Actual ("Both print 0"); §Expected | Same as FS-1, run against `.claude/commands/implement-trd.md`: the grep count of 1 or more, and the extracted `args` value compared byte-for-byte against the expected string with the result | [read] | locator | | O1 |
