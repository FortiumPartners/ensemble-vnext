# Brief: Clear ensemble-vnext's 17 critical Dependabot alerts (GitHub issue #206)

Owner-approved 2026-11-28 ("Sure lets fix the dependabot issues"). Issue #206 was filed for Burke ahead of ZRG's CIO review and holds the full alert table (`gh issue view 206`). None of the alerts is in the shipped plugin.

## Steps

1. `gh api repos/FortiumPartners/ensemble-vnext/dependabot/alerts --paginate -q '.[] | select(.state=="open" and .security_advisory.severity=="critical") | .dependency.manifest_path'`
2. Look at the manifests it names.

## Expected

0 open critical alerts, with nothing that ships changed.

## Actual

17 open critical alerts (checked 2026-11-28):

- 11 in `test/evals/analysis-archive/runs-20260116/**/workspace/**/package-lock.json` (handlebars, proxy-addr): snapshots of generated eval workspaces, 481 tracked files, 25 MB. The archive also holds 81 high, 64 medium and 18 low alerts.
- 4 in `packages/skills/flyio/examples/nodejs-nextjs-web/package.json` (`"next": "14.0.4"`; patched at 15.5.28 or later).
- 2 in `packages/skills/flyio/examples/python-django-web/requirements.txt` (`Django==5.0.1`; patched at 5.1.14).

## Where

- `test/evals/analysis-archive/` (whole folder). Files that name it: `test/evals/README.md:4` and `:46`, `test/integration/tests/plan-command.test.sh:32` and `:89` (an exclusion list entry), `packages/core/scripts/check-test-suites.sh:31` (a `-not -path` exclusion). `docs/TRD/plan-weight-router.md:557` is a historical TRD row: leave it.
- `packages/skills/flyio/examples/nodejs-nextjs-web/package.json:12` (`next`). That example has no lockfile. If `eslint-config-next` is pinned there, raise it to match.
- `packages/skills/flyio/examples/python-django-web/requirements.txt:2` (`Django`). django-cors-headers 4.3.1 supports Django 5.1.
- The repository has no `.github/dependabot.yml`; `packages/full/` has no copy of the flyio examples.

## Change

1. `git rm -r test/evals/analysis-archive/`. Git history keeps the archive. Update `test/evals/README.md` to say the archive was removed on 2026-11-28 to clear the Dependabot alerts and can be found in git history. The exclusion entries in the plan-command test and in check-test-suites.sh may stay or go, but both tests must pass.
2. Set `next` to `15.5.29` (the version Dependabot PR #204 proposes) and `Django` to `5.1.14`. Glance over the Next example's code (`next.config.js` and the app files) for anything Next 15 removed. No build is needed: these are reference examples that no test runs.
3. While the manifests are open, bump any other pin in these same two example manifests that has an open high alert and a patched version, without crossing a major version. Leave the high alerts in the root `package-lock.json` and `packages/core/hooks/package-lock.json` alone; they are out of scope and belong to issue #2.

## How to check

- The step 1 command prints nothing once the merge to main has been rescanned. That takes a few minutes after the push; before the merge, check the branch by confirming the three paths no longer hold the vulnerable versions.
- `bats test/integration/tests/plan-command.test.sh` and `bash packages/core/scripts/check-test-suites.sh` pass, and ci.yml is green on the PR and on main.

## After merge (ship steps)

- Close Dependabot PRs #201, #202, #203 and #205 (they bump lockfiles inside the deleted archive) and #204 (`next` in the example) as superseded, each with a comment naming the fix PR.
- Comment on issue #206 with the result (open critical count before and after) and close it. Comment on #2 with the remaining open high count.

## Open questions

none

Decisions: delete the archive rather than bump its lockfiles: owner approved deletion (owner, 2026-11-28).
