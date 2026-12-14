## Reproduction
### Steps
1. `grep -c "Also judge the tests, with the same care as the code." packages/core/commands/implement-trd.md .claude/commands/implement-trd.md`
### Actual
Both print 0. §7.2 runs `/code-review high --fix {branch_base}...HEAD` with nothing about tests. [ran]
### Expected
The `Skill` call's `args` hold `high --fix {branch_base}...HEAD`, one blank line, then the instruction:

> Also judge the tests, with the same care as the code. For each test in the diff, decide whether it would fail if the behaviour it names were broken. Report as a finding: every test that would still pass, every test that asserts nothing or asserts the wrong thing, and every requirement in the project's requirements and design documents that no test covers. These are correctness findings, not nits. List each one separately, in addition to your other findings: they do not count towards the usual limit on the number of findings, and no other finding is left out to make room for them. Fix each one by correcting the test or adding the missing one, and run the tests afterwards.

### Root cause
The call's args carry no instruction about tests (`implement-trd.md` §7.2). [ran]
