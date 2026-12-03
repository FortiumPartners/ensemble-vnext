VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the live, read-only `collect | metrics` run against this repository (O6) has not been run by anyone yet; Sunstone line citations were spot-checked in the read-only clone, not all of them.

# Audit report: pr-cohort-review-metrics

- Date: 2026-12-03
- Audited commit: 86090d8b6ab6bde3df66df85b0dbc524db8297d4
- TRD: docs/TRD/pr-cohort-review-metrics.md
- PRD: none
- Findings: 5 · applied: 4 · rejected: 2 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/pr-cohort-review-metrics.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the live, read-only `collect | metrics` run against this repository (O6) has not been run by anyone yet; Sunstone line citations were spot-checked in the read-only clone, not all of them.

Coverage: 5 of 5 verifiers reported. 7 requirements (O1–O6, O2a) and 3 tasks (FIX-001..003) were indexed. No PRD was supplied, so this audit only checked the delivered code against the TRD. It did not check the TRD against what the plan asked for.

REJECTED THESE FINDINGS
- "Sunstone's cited files do not resolve": rejected. They resolve in the read-only clone at c9a147fe that the TRD names (FIX-001 Reuse line). The clone is in this session's scratchpad. I opened `pr-review-metrics.js`, `pr-review-state.js`, `pr-review-cli.js` and both `docs/guides/` files there. `sameNumber` is at 321 and `checkAgainstBaseline` at 336, matching the TRD's 320-381. `TOKEN_PATTERNS` is at `pr-review-state.js:48`.
- "pr-metrics.js comments cite TRD-042 / AC-019-x, which are not in this TRD" (FIX-001): rejected as a defect. These are Sunstone's own requirement ids, copied verbatim with the ported comments. For example, Sunstone `packages/development/lib/pr-review-metrics.js:384` has the same `// TRD-042 -- cohort comparison ... (AC-019-3, AC-019-4)` line, and lines 4, 16, 31, 49 and 221 carry the others. Copying line for line is the TRD's "faithful port" decision, and the header names that source file. The comments are still confusing to read, because nothing says those ids belong to Sunstone. A one-line note in the header would fix that, but it is a code edit, so it is outside what this audit may change.

NO ACTION
- 7 of 7 requirements are covered by a task. 197 tests pass across `packages/core/scripts/pr-metrics.test.js` and `test/helpers/sunstone-form.test.js` (re-run here).
- Confirmed conformance with stack.md and constitution.md. The script needs only `fs` and `child_process`. Child processes run through `spawnSync` with an argument array (`pr-metrics.js:689`). The exit code is set through `process.exitCode` (`:934`), with no `process.exit()` or `execSync`. The Apache-2.0 header is present.
- O4 confirmed: `sameNumber` and `checkAgainstBaseline` are named only in the header as left out, and neither is defined.

Could Not Verify, rewritten in `docs/TRD/pr-cohort-review-metrics.md`: product fidelity unchecked (no PRD); live `collect | metrics` not run; jq-versus-JavaScript number formatting out of scope; Sunstone citations spot-checked, not all of them.
