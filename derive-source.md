## Intended Change

Before, measured on this branch (main at b0c703ed plus the plan commit):

- `grep -n CLAUDE.md` over `trd-authoring.md`, `plan.md`, `create-trd.md` and `create-trd.js` finds nothing. [ran]
- With a 460000-byte `CLAUDE.md`, the script's rebase mode exits 0 on a dry run and on an apply; the result's keys are `categories`, `mode`, `pluginVersion`, `preserveAll`, `settings`, `steps`, `totals`. Nothing reports the size. [ran]
- `/update-project` Step 2 writes `CLAUDE.md` and has no size check. [read]

After:

- The authoring contract and section 5a of `plan.md` both carry the rule in O1.
- The rebase result carries a `claudeMdWarning` string above 40960 bytes and no such key otherwise, and `/rebase-project` prints it as one ISSUES line.
- `/update-project` runs the same check after its write and prints its output, if any, as one ISSUES line.

