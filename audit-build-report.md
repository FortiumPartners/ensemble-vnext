VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the TRD's source, roadmap item 5, was not given to the audit); the hook's `Task` tool branch and its `tool_input.name` skill fallback have no test (O1); the router path for an unsafe session id has no test (O3); a live Claude Code session firing the hook, including for a background `Agent`, was not checked; pytest does not run in CI, so the router criteria are enforced locally only

# Audit report: usage-telemetry-in-sunstone-form

- Date: 2026-12-03
- Audited commit: 557e590ca7510c1c1de76f101183173cb12e86f9
- TRD: docs/TRD/usage-telemetry-in-sunstone-form.md
- PRD: none
- Findings: 6 · applied: 4 · rejected: 1 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/usage-telemetry-in-sunstone-form.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the TRD's source, roadmap item 5, was not given to the audit); the hook's `Task` tool branch and its `tool_input.name` skill fallback have no test (O1); the router path for an unsafe session id has no test (O3); a live Claude Code session firing the hook, including for a background `Agent`, was not checked; pytest does not run in CI, so the router criteria are enforced locally only

Coverage of this audit: 5 of 5 verifiers reported; 17 requirements and 4 tasks indexed. Validation against product requirements was NOT run, because no PRD was supplied.

TRACEABILITY GAPS — built, but no test proves it
- The hook's handling of the `Task` tool, and its skill-name fallback to `tool_input.name` (O1). The code handles both (`packages/core/hooks/usage-telemetry.js:46-54`), but every test sends `Agent` for agents and `tool_input.skill` for skills (`usage-telemetry.test.js:37-38`, `usage-stats.test.js:67-69`). I searched all three telemetry test files for either case and found none. The usage telemetry hook task (FIX-001) covers it, so this goes to /implement-trd --reconcile.
- An unsafe session id, such as `../x`, still producing a `command` line with the raw id cut to 100 characters (O3). `router.py:931` calls `record_command_usage` before the session id is sanitised, and `:430-431` forwards any string id. The router tests (`test_router.py:1352-1440`) only use a missing id and `sess-1`. The router command-recording task (FIX-002) covers it, so this goes to /implement-trd --reconcile.

FIXED THE CITATION (line numbers in FIX-002's grounding, `docs/TRD/usage-telemetry-in-sunstone-form.md`)
- Where `resolve_marker_fields` returns early on an unusable session id: `router.py:836-837` became `:871-872`.
- Where `main()` exits on an empty prompt or an unscaffolded project: `router.py:886-889` became `:924-927`.
- The test helpers: `test_router.py:709-730` became `:74-86` (`add_framework_command`, `scaffolded_project`) and `:714-722` (`install_command_log`). No verifier raised this one; I found it while re-reading that line.

REJECTED THESE FINDINGS
- The claim that FIX-002's Reuse line cites `router.py:188` for `_is_framework_owned_command` is wrong. The line names two functions and two lines in the same order: `is_slash_command` at `:188` and `_is_framework_owned_command` at `:347`. `packages/router/hooks/router.py` shows both are correct, so nothing was changed.

NO ACTION
- 15 indexed requirements had no finding.
- The Could Not Verify section is rewritten. It now lists, in order: product requirements not checked (no PRD); a live session firing the hook; whether a background `Agent` triggers the hook; `/init-project` and `/rebase-project` always counting as zero-use in scaffolded projects; pytest not running in CI. The two test gaps above are listed in this readout instead.
