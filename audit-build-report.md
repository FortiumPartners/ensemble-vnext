VERDICT: proceed with these caveats: peak input tokens per agent type (O15) is built, but its only source is an adversarial review recorded nowhere outside this TRD and this feature's run records, so the owner must confirm or strike it; no live session has yet run a Debug pass, so only the harness test proves the Debug prompt passes its files by path (part of O1 and O8)

# Audit report: pass-briefs-and-contracts-by-path

- Date: 2026-12-22
- Audited commit: 74a12f6c76e87b05a4c4caa9f3d7bb62755a7497
- TRD: docs/TRD/pass-briefs-and-contracts-by-path.md
- PRD: docs/plan/pass-briefs-and-contracts-by-path.investigation.md
- Findings: 2 · applied: 2 · rejected: 2 · still unverified: 2 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/pass-briefs-and-contracts-by-path.md    PRD: docs/plan/pass-briefs-and-contracts-by-path.investigation.md

VERDICT: proceed with these caveats: peak input tokens per agent type (O15) is built, but its only source is an adversarial review recorded nowhere outside this TRD and this feature's run records, so the owner must confirm or strike it; no live session has yet run a Debug pass, so only the harness test proves the Debug prompt passes its files by path (part of O1 and O8)

Scope: 5 of 5 verifiers reported. This re-audit checked only whether the previous round's defects are fixed and the files changed since commit 5cad7240. It took no fresh sample, so it does not say every requirement was checked again. Source: docs/plan/pass-briefs-and-contracts-by-path.investigation.md. 18 requirements and 13 tasks were indexed.

FIXED THE CITATION
- TRD §3.5, the output of the mixed-version check (workflow-inputs.js). The end-of-run review made a workflow whose `ROLE_FILES` list is empty count as stale (exit 1, "ROLE_FILES lists no file"). The TRD still described exit 0 without that condition and left the reason out of its list. I corrected both lines. No objective, acceptance criterion or task changed. The code is what "refuse mixed versions" (O5) needs, and workflow-inputs.test.js tests it.

REJECTED THESE FINDINGS
- O9 to O11 "do not resolve in the roadmap". TRD line 33 says these objectives come from statements in the roadmap, not that the roadmap uses those ids. All three sentences quoted in the Source column are word for word in docs/plans/prompt-size-reduction/roadmap.md: two in item 4's brief, one in the out-of-scope fence.
- O12 to O14 "do not resolve in the constitution". Same misreading. The 60% unit floor, "Input validation present" and "Documentation updated" are all under Quality Gates in .claude/rules/constitution.md.

NO ACTION
- Both test gaps from the previous audit are closed (AMEND-001). functional-verification.test.js now pins every section heading to the one file its role reads (O3). It also pins the credential rule (S-1, requirement SR2) to the core file and to no role file.
- The other changed files hold up. The 12 test suites covering them pass (466 tests), the .claude/ copy of workflow-inputs.js matches packages/, and the check exits 0 on this repository.
- The 60% unit-coverage floor (O12) is met, measured here by statement: workflow-inputs.js 98%, command-text.js 100%, the `--starts` report in token-usage.js 69%. The whole token-usage.js file reads 55%, because its command-line code runs in a child process that Jest does not count. O12 covers only the report.

COULD NOT VERIFY: section rewritten in the TRD. Two rows remain, both carried forward and outside this re-audit's scope.
- O15's source: the owner confirms it, or strikes it along with the peak-token figures.
- The live Debug pass: needs a fixture run with a criterion that fails on its first pass and a verification-notes file present.
