VERDICT: proceed with these caveats: planned, not built yet: EVSN-T002 (the one real model eval run) -- the TRD defers it because it is a [LIVE] task that spends real model cost, so whether the installed claude CLI really reports cost, turns and model under stream-json is unproven; Sunstone's own coverage code is never run against our files, so O7's coverage half (same status per skill and same exit code as the vendored computeCoverage) is untested; several run-eval.js behaviours from EVSN-B006 are built but no test checks them (120 s timeout grace, generated --session-id, timed_out record, --runs flag, exit-code precedence, baseline write rules); the 4 live-run claims in Could Not Verify are still open.

# Audit report: eval-results-in-sunstone-form

- Date: 2026-12-03
- Audited commit: dfb56b2384514f84e87b1092e9e8eb7d7a00346b
- TRD: docs/TRD/eval-results-in-sunstone-form.md
- PRD: docs/plan/eval-results-in-sunstone-form.investigation.md
- Findings: 13 · applied: 2 · rejected: 3 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/eval-results-in-sunstone-form.md    PRD: docs/plan/eval-results-in-sunstone-form.investigation.md

VERDICT: proceed with these caveats: planned, not built yet: EVSN-T002 (the one real model eval run) -- the TRD defers it because it is a [LIVE] task that spends real model cost, so whether the installed claude CLI really reports cost, turns and model under stream-json is unproven; Sunstone's own coverage code is never run against our files, so O7's coverage half (same status per skill and same exit code as the vendored computeCoverage) is untested; several run-eval.js behaviours from EVSN-B006 are built but no test checks them (120 s timeout grace, generated --session-id, timed_out record, --runs flag, exit-code precedence, baseline write rules); the 4 live-run claims in Could Not Verify are still open.

Audit coverage: 5 of 5 verifiers reported. Source: docs/plan/eval-results-in-sunstone-form.investigation.md. 18 requirements and 10 tasks indexed; 9 tasks built, 1 deferred.

TRACEABILITY GAPS -- implemented, but no test proves it (each has a covering task, so each goes to /implement-trd --reconcile)
- O7 coverage half (EVSN-T001): sunstone-conformance.test.js loads the vendored lib/coverage.js but only calls its formatCoverage, at lines 174-175, on an object our own code computed. It never runs the vendored computeCoverage on a staged tree, with or without --strict. The coverage exit codes at lines 167-172 are checked against our own CLI only. The compare.js differential does run, on 4 cases.
- EVSN-T001 end-to-end form check: the form checks run on files built in-process (suite.produce over hand-staged session directories, lines 31-60). They never run on files that run-eval.js wrote from a stubbed run. expectSameForm does not appear in run-eval.sunstone.test.js.
- EVSN-B006 (merges the three B006 findings and the related AC-B006 finding): the code is in run-eval.js (lines 46, 273, 294, 306 and 671). One verifier also ran it by hand and it behaved correctly. No test asserts any of these: the 120 s spawn grace; the generated --session-id; a stub that sleeps past --timeout giving a timed_out record with that session id and no leftover process; `--runs 1` giving repeats 1 and repeatsSource "flag"; exit 1 for a failed eval; 2 winning over 1 and 1 over 4 through run(); a baseline written on no-baseline and not on regression or model unknown, and --update-baselines. run-eval.sunstone.test.js has 6 tests and covers only exits 4, 3 and 2, the unmapped case and the spend cap. The rules themselves are unit-tested in sunstone/suite.test.js.
- O6 second half (EVSN-B005/B006): no test runs run-eval.js with the setting on and a full-workflow variant, then checks that sessions.json still holds that variant. The suite tests do prove it is left out of every Sunstone file.
- AC-B001 "--remote arguments unchanged" (EVSN-B001): the code is unchanged (git diff against main shows no change to the remote command at run-session.sh:476/481). But BATS case 14 at run-session.test.sh:159-163 only checks loosely that the word "remote" or no "--local" appears. Low priority.

PLANNED, NOT BUILT YET
- EVSN-T002 [LIVE], O1/O2 against a real claude session. The TRD's reason: it spends real model cost, and /implement-trd sets [LIVE] tasks aside unless --include-deferred is passed. The evidence/ folder and live-manifest.jsonl that the TRD names are this task's outputs, so they are absent as expected.

FIXED THE CITATION
- Could Not Verify, rerun-failed-v4.sh row: removed "the script cannot run here as is (no timeout command)". The script now sources test/lib/portable-timeout.sh (lines 12-13) and calls smoke_timeout.

REJECTED THESE FINDINGS
- "PRD O1..O8 label does not resolve" (citation O1-O8): TRD line 8 ("Source PRD") already names docs/plan/eval-results-in-sunstone-form.investigation.md, and O1-O8 sit at lines 32-39 of that file. Nothing to fix.
- "live-manifest.jsonl does not exist" (citation EVSN-T002): this is an output of the deferred live task, as the finding itself says. It is covered by PLANNED above.
- "D19 paths unresolvable" (evals/lib/arms.js, evals/run.js, lifecycle-hooks/payload.ts): these were looked up in the wrong repository. The TRD header says they are in Sunstone-Partners/ensemble at commit c9a147fe, a read-only reference, and none of them is a requirement on this tree.

NO ACTION -- the remaining indexed requirements are implemented and tested, including O1, O3, O4, O5 and O8 at the unit level and the compare.js differential. The coverage targets of 60% unit and 50% integration come from constitution.md and are judged by the phase gate's measured figure.

Could Not Verify (docs/TRD/eval-results-in-sunstone-form.md) has been rewritten:
- Removed: the vendored compare.js acceptance row, now confirmed, and the D4 proportionality row, whose coverage half is now a gap listed above.
- Kept: 3 rows that wait on EVSN-T002 and 1 that needs a real rate-limited session.
