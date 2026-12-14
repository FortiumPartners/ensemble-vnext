# Brief: Make /implement-trd's end-of-build review also judge the tests

## Steps
1. Open `packages/core/commands/implement-trd.md`, Step 7, section "7.2 End-of-run full-branch code review" (line 1872). The review is started as `Skill({ skill: "code-review", args: "high double-dash fix {branch_base}...HEAD" })` (line 1876), with nothing after the command.
2. The same call is repeated in the `double-dash shipping` description at line 1218 ("Step 7.2's end-of-run `Skill({ skill: "code-review", args: "high double-dash fix {branch_base}...HEAD" })` still run exactly as in an ordinary build").
3. The vendored copy `.claude/commands/implement-trd.md` is byte-identical to the source today (`diff` prints nothing).
4. Run `grep -c "Also judge the tests, with the same care as the code." packages/core/commands/implement-trd.md .claude/commands/implement-trd.md`: both print 0.

## Expected
The end-of-build review is told to judge the tests as well as the code. After the `/code-review` command, in the same message and after one blank line, the review receives this instruction, verbatim:

"Also judge the tests, with the same care as the code. For each test in the diff, decide whether it would fail if the behaviour it names were broken. Report as a finding: every test that would still pass, every test that asserts nothing or asserts the wrong thing, and every requirement in the project's requirements and design documents that no test covers. These are correctness findings, not nits. List each one separately, in addition to your other findings: they do not count towards the usual limit on the number of findings, and no other finding is left out to make room for them. Fix each one by correcting the test or adding the missing one, and run the tests afterwards."

Concretely, §7.2's `Skill` call carries it in `args`: `"high double-dash fix {branch_base}...HEAD"`, a blank line, then the instruction (the args are what the skill reads as the typed message). The line-1218 reference to the call is updated to match, so the two never disagree. The vendored `.claude/commands/implement-trd.md` matches the source. A deterministic Jest prose test (`packages/core/commands/implement-trd-review-tests-prose.test.js`, following the other `*-prose.test.js` files there) asserts: the instruction text is present, verbatim, inside §7.2's `Skill` call after a blank line following the `double-dash fix` target; and each `.claude/` copy of a changed file is byte-identical to its `packages/core` source. `CHANGELOG.md` gains a line under `## [Unreleased]` saying the end-of-build review now judges the tests, with the measured result and cost below.

Why (evidence, Forge's isolated quality-step harness; records ref `refs/ensemble/records/task-open-code-review-isolated-harness` in the GitHub repo islayjames/forge, `comparison-report.md`, section "Fortium's review told to judge the tests"): with the instruction the review found 22 of 22 planted defects (was 17), 4 of 4 weak or wrong tests (was 0), and 13 of 13 known weak or missing tests in unmodified builds (was 0). Cost: 7.2 minutes and $2.96 a run (was 2.9 minutes and $1.77). Possible loss: on unmodified builds it found 11 real non-test flaws against 14, one run each, which may be chance; this is noted in the CHANGELOG line, not acted on.

## Actual
§7.2 runs `/code-review high double-dash fix` over the full branch diff with no instruction about tests. The review treats tests as code under review but is not asked whether each test would catch the breakage it names, nor whether requirements lack tests, and its usual findings limit can crowd test findings out (the harness measured 0 of 4 weak tests found).

## Where
- `packages/core/commands/implement-trd.md:1876` — §7.2's `Skill({ skill: "code-review", args: "high double-dash fix {branch_base}...HEAD" })`, the one change.
- `packages/core/commands/implement-trd.md:1218` — the `double-dash shipping` paragraph that quotes the same call; keep it consistent.
- `.claude/commands/implement-trd.md` — the vendored copy, same lines; refresh it from the source.
- `docs/reference/implement-trd.md:275` — quotes the call in prose; update it to mention the test instruction (reference doc, not executed).
- `CHANGELOG.md:13` — `## [Unreleased]`.

Other paths checked, none needs its own edit (probed 2026-12-13):
- `/verify-build` builds by chaining `/implement-trd double-dash chained`, which still runs §7.2, so it inherits the change.
- `/plan double-dash implement` chains into `/implement-trd`, so it inherits the change. `/plan`'s own `code-reviewer` agent (plan.md:1103) judges a TRD, not the build: out of scope.
- `/ship-build`'s fix-findings path (`packages/core/contracts/ship-primitive-fix-findings.md`) re-builds through `/implement-trd double-dash reconcile double-dash chained double-dash shipping`, which runs §7.2 (implement-trd.md:1216-1219), so it inherits the change. Its direct-path `code-reviewer` judge (line 53) reads one test-only diff for weakened assertions, not an end-of-build review: out of scope.
- `ship-primitive-request-review.md:32` starts `/code-review <pr-url> double-dash comment` for a PR review step, not the end-of-build review: out of scope.
- `/sweep` and `/audit-build` run no `/code-review`.

## How to check
`grep -c "Also judge the tests, with the same care as the code." packages/core/commands/implement-trd.md .claude/commands/implement-trd.md` prints 0 for each file now and at least 1 for each after; `diff packages/core/commands/implement-trd.md .claude/commands/implement-trd.md` prints nothing; and `npx jest packages/core/commands/implement-trd-review-tests-prose.test.js` passes after (the file does not exist now). The full Jest battery stays green.

## Open questions
- Where the instruction sits in the `Skill` call: in `args` after a blank line (default taken, owner's call under the auto flag), because a `Skill` call has no separate message body and the args are what the skill reads as the user's message. The alternative, a prose line beside the call telling the model to add it, is weaker because it is not mechanically checkable.
- Whether the line-1218 `double-dash shipping` paragraph repeats the full instruction or says "§7.2's call, test instruction included": default is the short reference, so the verbatim text lives in one place and the prose test pins it there.

Decisions: ship path: `## Forge` "Shipped" in CLAUDE.md is merge to `main` plus a green `.github/workflows/ci.yml` run; the workflow exists and this fix touches no migration or deploy secret (checked 2026-12-13). Instruction placement: in the `Skill` args after a blank line (owner's call, default taken, 2026-12-13). Line-1218 wording: short reference to §7.2 (owner's call, default taken, 2026-12-13).
