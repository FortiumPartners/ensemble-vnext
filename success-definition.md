# Functional Success Definition: fix-dependabot-criticals

**Source**: docs/TRD/fix-dependabot-criticals.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-11-28T18:29:53.282Z
**Criteria**: 6

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | On the branch, `test/evals/analysis-archive/` no longer holds the vulnerable versions that raised the critical alerts in its lockfiles | §Expected para 2: "the three paths (`test/evals/analysis-archive/`, the Next.js example's `package.json`, the Django example's `requirements.txt`) no longer hold the vulnerable versions"; §Actual: "11 in lockfiles under `test/evals/analysis-archive/runs-20260116/`"; root cause: "The archive is 481 tracked files of eval-run snapshots" | A transcript holding the command and its result, e.g. `git ls-files test/evals/analysis-archive/ \| wc -l` recording a count of 0 (the transcript records the count, so it is non-empty when the listing is) — or, if lockfiles remain, a per-file advisory lookup showing none pins a version with a critical advisory | [read] | locator | | O1 |
| FS-2 | On the branch, `packages/skills/flyio/examples/nodejs-nextjs-web/package.json` no longer pins a `next` version affected by a critical security advisory | §Expected para 2: "the three paths (`test/evals/analysis-archive/`, the Next.js example's `package.json`, the Django example's `requirements.txt`) no longer hold the vulnerable versions"; §Actual: "4 on `next` in `packages/skills/flyio/examples/nodejs-nextjs-web/package.json`"; root cause: "the two examples pin `next` 14.0.4" | A transcript holding the `next` line read from that package.json (and any lockfile tracked beside it) plus a GitHub Advisory Database lookup for that exact version, e.g. `gh api '/advisories?ecosystem=npm&affects=next@<pinned>&severity=critical'`, returning no advisories | [read] | locator | | O1 |
| FS-3 | On the branch, `packages/skills/flyio/examples/python-django-web/requirements.txt` no longer pins a `Django` version affected by a critical security advisory | §Expected para 2: "the three paths (`test/evals/analysis-archive/`, the Next.js example's `package.json`, the Django example's `requirements.txt`) no longer hold the vulnerable versions"; §Actual: "2 on `Django` in `packages/skills/flyio/examples/python-django-web/requirements.txt`"; root cause: "the two examples pin ... `Django` 5.0.1" | A transcript holding the `Django` line read from that requirements.txt plus a GitHub Advisory Database lookup for that exact version, e.g. `gh api '/advisories?ecosystem=pip&affects=Django@<pinned>&severity=critical'`, returning no advisories | [read] | locator | | O1 |
| FS-4 | Nothing that ships is changed: the branch leaves the shipped plugin under `packages/full/` untouched | §Expected para 1: "with nothing that ships changed (the shipped plugin under `packages/full/` is untouched)" | A transcript of `git diff --name-only main...HEAD -- packages/full/ \| wc -l` recording a count of 0, with the merge-base commit named | [read] | locator | | O2 |
| FS-5 | `bats test/integration/tests/plan-command.test.sh` passes on the branch | §Expected para 2: "and `bats test/integration/tests/plan-command.test.sh` ... pass" | The command's full TAP output and exit code 0, saved to a transcript (locator: the final `ok` line or the exit-code line) | [read] | locator | | O2 |
| FS-6 | `bash packages/core/scripts/check-test-suites.sh` passes on the branch | §Expected para 2: "and `bash packages/core/scripts/check-test-suites.sh` pass" | The script's full output and exit code 0, saved to a transcript | [read] | locator | | O2 |

## Notes on this definition

- **The post-merge rescan is not a criterion.** The source's Expected section says that after
  the merge GitHub rescans `main` and the Steps command prints nothing, and labels it "a
  shipping step, not a check of this branch". It is left to shipping; this definition checks
  only what the source says the branch is checked by.
- **No target versions are named.** The source states only the vulnerable versions
  (`next` 14.0.4, `Django` 5.0.1) and that the branch must no longer hold them; it names no
  version to move to. FS-2 and FS-3 therefore ask that no critical advisory affects the pinned
  version, not for a specific version.
- **"Zero open critical alerts"** (Expected para 1) is the outcome FS-1 to FS-3 prove on the
  branch; on `main` it is the shipping step above.
