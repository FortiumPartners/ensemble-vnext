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
