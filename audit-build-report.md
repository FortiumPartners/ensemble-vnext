VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no test asserts the new example pins or the archive removal; the Fly.io examples do ship with the plugin, so the TRD's "nothing that ships changed" premise needs your confirmation; one scaffold test failed intermittently under load and the cause is not yet known.

# Audit report: fix-dependabot-criticals

- Date: 2026-11-28
- Audited commit: db32abba668930955e2884cf86cc8381a837b0b7
- TRD: docs/TRD/fix-dependabot-criticals.md
- PRD: none
- Findings: 5 · applied: 6 · rejected: 0 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-dependabot-criticals.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; no test asserts the new example pins or the archive removal; the Fly.io examples do ship with the plugin, so the TRD's "nothing that ships changed" premise needs your confirmation; one scaffold test failed intermittently under load and the cause is not yet known.

I re-opened the disputed files. The delivered code does what the TRD asks:
- The archive is gone: `git ls-files test/evals/analysis-archive` returns 0 files.
- `next` and `eslint-config-next` are at 15.5.29, and `Django` is at 5.1.14.
- No other dependency line changed.
- `test/evals/README.md` records that the archive was removed, when, why, and that git history keeps it.

The audit had all 5 checkers reporting, covering 15 requirements and 3 tasks. No PRD was supplied, so the delivered work was never checked against product requirements.

TRACEABILITY GAPS — built, but no test proves it (each has a covering task, so each goes to /implement-trd --reconcile)
- No test checks the example version pins (FIX-002, criteria 1–4, and the pin half of objective O1). `git grep` finds no test that names the flyio examples, 15.5.29 or 5.1.14. If someone later put back a vulnerable pin, no test would fail. Proof is missing; the code is right.
- No test checks the archive removal or the README note about it (FIX-001, criteria 1–2). The remaining mentions in `test/integration/tests/plan-command.test.sh:32,89` and `packages/core/scripts/check-test-suites.sh:31` are exclusion entries. They pass whether or not the folder exists.
- On both gaps, the TRD's acceptance criteria are one-off commands, and the audit ran them and they passed. A permanent regression test for pins in reference examples may be worth little. The reconcile pass decides.

NEEDS YOUR CONFIRMATION (no code defect)
- The Fly.io examples are part of the shipped plugin, which the TRD says nothing about (objective O2).
  - `packages/full/skills-lib` is a symlink to `../skills`, and `scaffold-project.sh` copies skills with `cp -RL`.
  - `packages/core/templates/shipped-hashes.json` lists both examples.
  - So the new pins and the edited Django settings sample (`BASE_DIR` added, `STATICFILES_STORAGE` replaced by `STORAGES`) reach any project that selects the flyio skill.
  - The `STORAGES` change is needed, because Django 5.1 removed `STATICFILES_STORAGE`. The `BASE_DIR` line fixes the sample, which used `BASE_DIR` without defining it.
  - The TRD's "Expected" line ("the shipped plugin under `packages/full/` is untouched") and the brief's "`packages/full/` has no copy of the flyio examples" are true by git path only. I did not edit that line, because it states an objective. Please confirm that these shipped changes are wanted.
- The test-suite pass that FIX-001 and FIX-003 both require (criterion 3) was flaky. `check-test-suites.sh` passed on db32abba. Two earlier runs, on a heavily loaded machine, failed one test: "a filled design.md survives refresh byte-identical" (`packages/core/scripts/scaffold-project.test.sh:2231`). Standalone runs passed. Nobody has tried it on `main`, so it is not shown to be this branch's fault. It is now listed under Could Not Verify.

FIXED THE CITATION
none

REJECTED THESE FINDINGS
none — I re-checked all five findings against the files and each one holds.

NO ACTION
- FIX-003, the shipped-hashes append for v4.17.12: implemented, and the audit raised no finding against it.
- The missing PRD is already carried as the verdict's first caveat.

TRD updated: the Could Not Verify section of /private/tmp/ensemble-vnext-feature-9-fix-dependabot-criticals/docs/TRD/fix-dependabot-criticals.md now lists four things this audit could not check:
- the missing PRD;
- whether the examples build (not checked);
- the alert count reaching zero, which only GitHub's rescan after the merge can show;
- the intermittent scaffold test, cause not yet known.
