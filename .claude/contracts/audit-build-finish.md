**Notes and deferrals.** Notes and deferrals go in STATE, never ISSUES: ISSUES means "who has to
act", and nobody does. List each note (what was corrected) and each deferral (the task and the
TRD's reason) there, and they are never a reason for NEXT `/audit-build`.

**Out-of-scope items.** The workflow also returns an `outOfScope` list: things a re-audit noticed
beyond that scope. Record each as a non-blocking discovery, never a finding and never chained:
`require("./.claude/lib/discovered").record(".trd-state/<feature>", { kind: "gap", foundBy: "audit-build", blocksFeature: false, phase: 1, summary: "[out-of-scope] <why>", evidence: "<evidence>" })`,
and list them in the readout (ISSUES, under "noticed outside this re-audit's scope"). They never
change the verdict, `decide`, or whether the feature closes.

**Test findings.** A finding from the `test-quality` check is a test gap. Test gaps are fixed in
the fix pass, but they never block closing and never trigger a re-audit. A weak test matters only
when it masks a real defect, and then it is reported as that defect by its own check.

**Commit the TRD only, so its fixes travel with the branch.** The report and the close record
are records: they go to the records ref (below), never into a commit. When the audit fixed a
citation in the TRD, and you are on any branch other than the default one, commit the TRD alone:

```bash
git add <trd-path>
git commit -m "docs(audit): audit-build citation fixes for <feature>" -- <trd-path>
```

When the audit fixed no citation, there is nothing to commit. On a close, this commit comes
after the chained fix run, so the fix run's own commits are already on the branch. **On the
default branch, do not commit**: the owner decides what lands there. A failed commit is one line
in STATE, never STUCK.

**Publish it** (`command-completion.md` "Artifact links"; same publish-and-remember
shape as `implement-trd.md` §9.0a). Ask first: `node .claude/lib/artifacts.js publish --kind
audit-build` (add `--requested` when this run's arguments carry `--publish`, a standalone flag
token). On `publish: on`, publish; on `publish: off (…)`, make no publish call and name the local
path. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>". Read any stored URL first:
`node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind audit-build` (empty
output means none).

```
Artifact({ file_path: ".trd-state/<feature>/audit-build-report.md",
           url: "<the stored URL from get, if any>" })
```

**Then ALWAYS record the report, whether or not publishing is on** (outside the publish switch):
`node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind audit-build --path .trd-state/<feature>/audit-build-report.md --command /audit-build`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). This keeps the next audit
updating the same link instead of minting a second one. No command writes `artifacts.json` by hand.
The manifest is a record too: it is not committed, and the write below carries it.

**Write the records, once, last.** After the chained fix run has returned (it writes its own
ref before its RETURN line), and after `closed.json`, the report, `audit-rounds.jsonl` and the
`artifacts.js record` above are all on disk, run exactly one, a re-audit, a capped audit and
`--report-only` included:
`node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /audit-build --step "<audit round and verdict>"`.
Its outcome is one STATE line (written, or why not); it is never a gate and never STUCK.

**With `publish: off` or a failed
publish, STATE names the local report path instead of a link — one line, never STUCK, never
retried.** STATE always names the report path; add the link above it only when one was made.

**Open the pull request.** Only when the audit closed the feature (a re-audit included), the
run is not `--report-only`, and the TRD commit above succeeded when one was needed. The
records write is not a condition. Write a short PR body (the VERDICT line and the report link, or its path) to a
temp file, then run:

```bash
node .claude/lib/pull-request.js ensure --title "<feature>: <one line>" --body-file <tmp> \
  --expect-branch "<branch from .trd-state/<feature>/implement.json>"
```

`--expect-branch` makes it skip when the checked-out branch is not the one the feature was built on (omit it only when `implement.json` has no `branch`). It prints one JSON line `{action, url, reason}` and always exits 0; it acts only when
`ensemble.openPullRequest` is `auto`, and it never merges. STATE names the URL, or the
skip/failed reason, in one line — never STUCK, never retried. No close, no PR. `--defer-close` opens no PR (the close is only recorded); `--close-deferred` opens it.

