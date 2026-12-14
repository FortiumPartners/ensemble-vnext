The end-of-build review in `/implement-trd` (the step that runs `/code-review` over the whole branch) is now told to judge the tests as well as the code. The run-record reader also reads the branch base from the now multi-line review label.

- Full Jest suite in a clean checkout: 7010 passed, 2 skipped, 0 failed. BATS and pytest were not run locally.
- Audit: proceed with these caveats: no product requirements document, so the audit checked the plan against the code and not against its brief (docs/plans/fix-review-judges-tests/brief.md); the CHANGELOG's measured gain is Forge's figure and was not re-measured here
- Verification: both success criteria met (the instruction is in the source command and its vendored copy).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
