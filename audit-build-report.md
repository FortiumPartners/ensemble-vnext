VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; one requirement has thin proof: no test checks that the repo's own root .gitignore ignores the run log (the behaviour is correct); the Sunstone redaction source could not be compared because it lives in an external repository with no local checkout

# Audit report: persistent-command-run-log

- Date: 2026-12-02
- Audited commit: 5514e159ae709311288fe1295fbf73217656d7a1
- TRD: docs/TRD/persistent-command-run-log.md
- PRD: none
- Findings: 5 · applied: 3 · rejected: 0 · still unverified: 6 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/persistent-command-run-log.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; one requirement has thin proof: no test checks that the repo's own root .gitignore ignores the run log (the behaviour is correct); the Sunstone redaction source could not be compared because it lives in an external repository with no local checkout

Coverage: 5 of 5 verifiers reported. No PRD was supplied, so the delivered code was checked against the TRD (docs/TRD/persistent-command-run-log.md) only. 7 requirements and 4 tasks were indexed.

TRACEABILITY GAPS
- Gitignore proof for the log (objective O6): the root `.gitignore` ignores `_command-log*.jsonl` and `_command-log-open/` (lines 112-113), and `git check-ignore` confirms it. The template copy is covered by the line-by-line loop in packages/core/scripts/rebase-engine.test.sh:958-962. No test asserts the root file's lines, though. The verifier also cited scaffold-project.test.sh:2847 as a second template check, but that test lists fixed lines and does not include the log lines. Task FIX-004 (register the hook, gitignore the log, document it) covers this, so it chains to /implement-trd --reconcile. It is low stakes: the TRD notes that `.trd-state/*` already ignores these paths at the repo root.

FIXED THE CITATION
- router.py line numbers in the TRD were out of date. They were correct at the TRD's own commit (5aec2e34), then moved 31 lines when `log_command_start` was inserted above them. I updated them in place:
  - state-file writer `:552` is now `:583`
  - slash-command branch `:810-825` is now `:841-859`, in both Intended Change and FIX-002's grounding
  - the existing `subprocess.run` use `:619` is now `:650`
- Both router citation findings were accepted on that basis.

REJECTED THESE FINDINGS
- None. One correction to a finding's evidence: the scaffold test it cited is not a template loop (see above).

NO ACTION
- 6 of 7 objectives are implemented and tested: start and end lines with a shared run id (O1), stuck status (O2), cancellation (O3), state file and marker unchanged (O4), redaction (O5), and failure never blocking (O7).
- The redaction port's provenance moved to Could Not Verify. Its header in packages/core/hooks/lib/command-log.js:13-19 names Sunstone-Partners/ensemble at commit c9a147fe, but that repository is external.

Could Not Verify (rewritten in the TRD): no PRD, so fidelity and omission are unchecked; the redaction source was not compared; plus the four known design limits, kept and marked not exercised:
- SessionEnd may not fire on every way a session ends
- a command started through the Skill tool gets no start line
- a cwd in a different worktree leaves the run open
- two sessions rotating the log at once can lose a generation

Still open from the TRD: OQ-1, the owner's one-line correction to the constitution's "no SessionEnd hook" sentence.
