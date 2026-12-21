VERDICT: do not proceed until the rule on who runs the completion notifier (O3) is narrowed back to `--chained` runs in both copies of command-status.md, and the in-flight router hint (O2) stops telling the agent to run /implement-trd --reconcile itself

# Audit report: fix-always-loaded-context

- Date: 2026-12-21
- Audited commit: 129d9f859429760a177ba8fbb13d8daca44a86af
- TRD: docs/TRD/fix-always-loaded-context.md
- PRD: docs/plan/fix-always-loaded-context.investigation.md
- Findings: 5 · applied: 1 · rejected: 0 · still unverified: 2 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-always-loaded-context.md    PRD: docs/plan/fix-always-loaded-context.investigation.md

VERDICT: do not proceed until the rule on who runs the completion notifier (O3) is narrowed back to `--chained` runs in both copies of command-status.md, and the in-flight router hint (O2) stops telling the agent to run /implement-trd --reconcile itself

Coverage: 5 of 5 verifiers reported. The source was docs/plan/fix-always-loaded-context.investigation.md. The audit indexed 15 requirements and 7 tasks, and all 7 tasks are delivered.

MISMATCH (each chains to /implement-trd --reconcile)
- A rule's meaning changed (O3, a must-pass objective; produced by ALC-P001 and missed by the ALC-T003 review). command-status.md:87 now reads "a chained run leaves it to its caller". The same file, at lines 93-94, calls the /implement-trd that /plan --implement invokes "the chained run", and plan.md:1410-1413 says that run must fire notify-complete.sh itself. At commit 2b58ee6e only `/sweep --chained` and `/verify-build --chained` skipped the call. If an agent follows the new wording, NOTIFY_ON_COMPLETE does not fire and the Stop judge's run state stays `active`. The fix is "a `--chained` run" in both copies, and both copies match today.
- The shortened in-flight hint (O2, ALC-P003) changes an instruction. router.py:59-60 (both copies) now says "record them ..., then run /implement-trd --reconcile". It used to say "let `/implement-trd --reconcile` pick it up". This hint is added to ordinary prompts, and autonomy.md allows a chain to run only when someone asks for it. No test pins this wording.
- The appended history repeats what the history files already held (O5, ALC-P001/P002). Low impact, because these files are never loaded into sessions. Examples:
  - async-discipline history: the "hallucinated notification" story (line 57 and again at 586), the "fifth primitive" note (76 and 592), and upstream issue #62139 (208 and 606).
  - autonomy history: the verification-setup exemption (210 and about 310), and when Judgment B applies (247/261 and 316-328).
  - command-status history: the fallback wake-up rationale appears twice (lines 473 and 478).
  The fix is to trim each "Wording trimmed in 2026-12" section down to what is new.

OWNER TO CONFIRM (not a defect)
- CLAUDE.md and packages/core/templates/CLAUDE.md.template were edited, although non-goal NG6 says CLAUDE.md does not change. The edit repoints the worked before/after example, which moved out of command-status.md into docs/rules-history/command-status.md. The old pointer would have been wrong, and the 16,500-byte ceiling is unchanged. The template now points adopting projects to no example, which is correct because they have no docs/rules-history/. Two findings (NG1-NG9 and ALC-P001) reported this same edit.

REJECTED THESE FINDINGS
- none

NO ACTION
- Every other indexed requirement is built and tested. The three rules total 12,000 bytes per copy (was 31,731) and the copies are byte-identical. The delivery suite test/integration/tests/scaffold-delivery.test.sh passes 18 of 18 when re-run here.

Could Not Verify (rewritten in docs/TRD/fix-always-loaded-context.md)
- Removed: the three rows the plan carried (trim sizes, completeness of the citation list, rebase with no contracts folder). Each was checked here and is resolved.
- Added: how a live session in an adopting project behaves with the shorter rules. This was out of scope because verification here is unit-only and no task is [LIVE].
- Added: whether the suites pass on the GitHub Actions runner, which cannot be reproduced from this machine.
