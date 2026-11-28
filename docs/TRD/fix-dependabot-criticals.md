# TRD: fix-dependabot-criticals

**Source PRD**: None — defect (brief: `docs/plans/fix-dependabot-criticals/brief.md`, GitHub issue #206)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | The branch holds no manifest that carries an open critical Dependabot alert: `test/evals/analysis-archive/` is gone, `next` is 15.5.29 and `Django` is 5.1.14 in the Fly.io examples | the reproduction below; owner, 2026-11-28 | yes |
| O2 | Nothing that ships changes in behaviour, and the checks that name the archive still pass | brief "Expected" and "How to check", 2026-11-28 | yes |

## Reproduction

### Steps
`gh api repos/FortiumPartners/ensemble-vnext/dependabot/alerts --paginate -q '.[] | select(.state=="open" and .security_advisory.severity=="critical") | .dependency.manifest_path'`

### Actual
[ran 2026-11-28] 17 open critical alerts: 11 in lockfiles under `test/evals/analysis-archive/runs-20260116/`, 4 on `next` in `packages/skills/flyio/examples/nodejs-nextjs-web/package.json`, 2 on `Django` in `packages/skills/flyio/examples/python-django-web/requirements.txt`.

Root cause [ran]: tracked manifests pin vulnerable versions. The archive is 481 tracked files of eval-run snapshots; the two examples pin `next` 14.0.4 and `Django` 5.0.1.

### Expected
Zero open critical alerts, with nothing that ships changed (the shipped plugin under `packages/full/` is untouched).

Before the merge, the branch is checked by its contents: the three paths (`test/evals/analysis-archive/`, the Next.js example's `package.json`, the Django example's `requirements.txt`) no longer hold the vulnerable versions, and `bats test/integration/tests/plan-command.test.sh` and `bash packages/core/scripts/check-test-suites.sh` pass.

After the merge (a shipping step, not a check of this branch): GitHub rescans `main` and the command above prints nothing.

## Decision

Delete the archive (git history keeps it) rather than bump lockfiles inside historical snapshots; the owner approved the deletion on 2026-11-28. Bump the two example pins to the brief's exact versions: `next` and `eslint-config-next` 15.5.29, `Django` 5.1.14. Leave the `analysis-archive` exclusion entries in `test/integration/tests/plan-command.test.sh` and `packages/core/scripts/check-test-suites.sh`: they are harmless with no folder and the brief allows either.

No other pin in the two example manifests is bumped. [ran 2026-11-28, alert list] `gunicorn` 21.2.0 has open high alerts patched only in 22.0.0, which crosses a major version, so the brief excludes it. `Django` also has one open high alert patched only in 5.2.17; the brief fixes the version at 5.1.14, so it stays open.

absorbed: the shipped-hashes list lacks release v4.17.12 (FIX-003), so the required `check-test-suites.sh` run cannot pass without it  [BLOCKS]

size: 7 files edited or checked (packages/core/templates/shipped-hashes.json, test/evals/README.md, the Next example's package.json, the Django example's requirements.txt and README.md, packages/skills/flyio/examples/README.md, this TRD), plus 481 archive files deleted

## Non-Goals
- No change to the root `package-lock.json` or `packages/core/hooks/package-lock.json` (issue #2).
- No major-version bump, no `.github/dependabot.yml`, no build of the examples.
- `docs/TRD/plan-weight-router.md` is historical and stays as written.
- After-merge steps (closing Dependabot PRs #201, #202, #203, #204, #205; commenting on and closing issue #206; commenting on issue #2) are shipping steps, not implementation tasks.

## Verification Artifacts

None apply — file deletion and version pins in reference examples; no screens, designs, flows or rendered data.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests read the working tree
**Cannot be checked there**: the Dependabot alert count, which GitHub recomputes only after the merge to `main`; and ci.yml, which runs on the pull request

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Raise `Django` to 5.2.17 and `gunicorn` to 22.0.0 to clear the remaining high alerts in these examples? | No: the brief fixes Django at 5.1.14 and forbids major-version bumps | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | `git rm -r test/evals/analysis-archive/` and update `test/evals/README.md` to say the archive was removed on 2026-11-28 to clear the Dependabot alerts and is in git history | O1, O2 | None | (1) `git ls-files test/evals/analysis-archive` prints nothing; (2) the README states the removal, its date and reason, and that git history holds it, and no sentence still describes the folder as present; (3) `bats test/integration/tests/plan-command.test.sh` and `bash packages/core/scripts/check-test-suites.sh` pass |
| FIX-002 | Set `next` and `eslint-config-next` to 15.5.29 and `Django` to 5.1.14; update the version labels in the two example READMEs | O1, O2 | None | (1) `package.json` parses as JSON and pins both at `15.5.29`; (2) `requirements.txt` has `Django==5.1.14` and no `5.0.1` Django pin; (3) no README under `packages/skills/flyio/examples/` still says Next.js 14 or Django 5.0; (4) no other dependency line changed |
| FIX-003 | Append release v4.17.12 to the shipped-hashes list with `generate-shipped-hashes.sh --append v4.17.12`; it blocks the `check-test-suites.sh` pass this change must show | O2 | None | (1) `bash packages/core/scripts/generate-shipped-hashes.sh --check` exits 0; (2) the diff to `shipped-hashes.json` only adds the tag and hashes; (3) `bash packages/core/scripts/check-test-suites.sh` passes |
| AMEND-001 | [test-gap] Example pins (next and eslint-config-next 15.5.29, Django 5.1.14, no Next 14 / Django 5.0 README labels, no other dependency line changed) are correct, but no test asserts them; covers FIX-002 criteria 1-4 and the pin half of O1 — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/skills/flyio/examples/nodejs-nextjs-web/package.json:12,22; packages/skills/flyio/examples/python-django-web/requirements.txt:2; git grep for flyio/examples\|nodejs-nextjs\|python-django-web\|15.5.29\|5.1.14 over test files returns nothing) | amendment — no objective recorded | None | [test-gap] Example pins (next and eslint-config-next 15.5.29, Django 5.1.14, no Next 14 / Django 5.0 README labels, no other dependency line changed) are correct, but no test asserts them; covers FIX-002 criteria 1-4 and the pin half of O1 no longer holds |
| AMEND-002 | [test-gap] Archive removal and its README note (FIX-001 criteria 1-2) are done, but no test asserts either; existing mentions are exclusion entries that pass regardless — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: git ls-files test/evals/analysis-archive \| wc -l = 0; test/evals/README.md:31-35; exclusions at packages/core/scripts/check-test-suites.sh:31 and test/integration/tests/plan-command.test.sh:32,89) | amendment — no objective recorded | None | [test-gap] Archive removal and its README note (FIX-001 criteria 1-2) are done, but no test asserts either; existing mentions are exclusion entries that pass regardless no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `test/evals/analysis-archive/`, `test/evals/README.md`
- **Replaces:** the 481 tracked archive files [ran]; README line 4's mention of results in `analysis-archive/` and the "Not in CI" paragraph's mention of that folder (near line 46) [read]
- **Reuse:** nothing; a grep found no code that loads from the folder, only the README, one test exclusion list, one `find` exclusion and a historical TRD row [ran]
- **Follow:** the README's plain-prose style [read]
- **Careful:** delete only that folder; `test/evals/framework/`, `specs/` and `rubrics/` stay. The README says ci.yml's jest job ignores the folder; the ignore is actually `<rootDir>/test/evals/` in `package.json` [read], so correct the sentence rather than just dropping the folder name

### FIX-002
- **Touches:** `packages/skills/flyio/examples/nodejs-nextjs-web/package.json`, `packages/skills/flyio/examples/python-django-web/requirements.txt`, `packages/skills/flyio/examples/python-django-web/README.md`, `packages/skills/flyio/examples/README.md`
- **Reuse:** `next` 15.5.29 accepts `react` ^18.2.0 and Node >= 20, and `eslint-config-next` 15.5.29 accepts eslint ^8 [ran, npm view]; `Django` 5.1.14 needs Python >= 3.10 and the Dockerfile uses 3.12 [ran, read]
- **Replaces:** `"next": "14.0.4"`, `"eslint-config-next": "14.0.4"`, `Django==5.0.1`, and "Next.js 14" / "Django 5.0" in the READMEs [read]
- **Follow:** exact pins, as the files already use [read]
- **Careful:** `next.config.js` is the example's only code and uses nothing Next 15 removed (`images.domains` is deprecated but still accepted) [read], so it is not changed; `redis==5.0.1` lines are unrelated

### FIX-003
- **Touches:** `packages/core/templates/shipped-hashes.json`
- **Reuse:** `packages/core/scripts/generate-shipped-hashes.sh --append`, which never removes entries [read]
- **Follow:** commit 43a6b0e6, the same append for v4.17.11 [ran]
- **Careful:** [ran 2026-11-28] the list's newest tag is v4.17.11, so two `rebase-engine.test.sh` assertions fail on any commit made after the v4.17.12 tag; ci.yml uses a shallow clone and skips that history check [read]. This file does ship with the plugin; it is data the rebase command reads to recognise unedited files from earlier releases

### AMEND-001

- **Touches:** `test/integration/tests/dependabot-criticals.test.sh`
- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Touches:** `test/integration/tests/dependabot-criticals.test.sh`
- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify
Updated by /audit-build, 2026-11-28 (5 of 5 verifiers reported; 15 requirements and 3 tasks checked).

- **No PRD exists for this defect**, so the delivered work was checked only against this TRD and the brief, never against product requirements. Whether anything was asked for and left out is unchecked.
- **That either example builds on the new versions** — not checked: they are reference templates with no application code, no test runs them, and the brief says no build is needed.
- **The open critical alert count reaching 0** — not checked: GitHub rescans only after the merge to `main`.
- **Whether `scaffold-project.test.sh` fails intermittently because of this branch** — unresolved. `check-test-suites.sh` passed on db32abba, but two earlier runs on a heavily loaded machine failed one test in that file ("DSGN-P001: a filled design.md survives refresh byte-identical", a non-zero scaffold exit at `packages/core/scripts/scaffold-project.test.sh:2231`); four standalone runs of the file and three runs of that test alone passed. It was not reproduced on `main`, so the cause is not attributed. This bears on FIX-001 and FIX-003 criterion 3.
