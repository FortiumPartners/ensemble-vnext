## Step 7: End-of-Run Review

Before the review, §7.1a runs every test suite in full.

A default run (no `--chained`) audits its own delivered code at Step 7.3, after the end-of-run
review and before Step 8's verification, by calling `/audit-build` with its caller-only
`--chained --defer-close` mode; Step 9 then performs the held-back close with `--chained
--close-deferred` only when verification allows it. `--no-verify` does not skip Step 7.3;
`--chained` does.

```
  AUDIT (Step 7.3, skipped under `--chained`, not skipped by `--no-verify`): after the
  end-of-run review's result has arrived, call `/audit-build <trd> --chained --defer-close`
  (re-called while it returns `re-audit needed`, three calls at most). The audit chains its own
  fix run and records its close on the round ledger instead of performing it; verification
  then runs once, on code that already carries the audit's fixes.
```

After the final phase's checkpoint (Step 5), then Step 7.3's audit (§7.3, between §7.2 and
Step 8), then Step 8's functional verification (unless `--no-verify` was set; Step 8 starts by reading
`.claude/contracts/implement-trd-8-verify-intro.md`) and Step 9's completion report (Step 9 starts by
reading `.claude/contracts/implement-trd-9-completion.md`):

### 7.1a Full-suite run (skipped under `--chained`)

Phase gates run only part of the integration and e2e suites. Here every resolved suite runs in
full, after the last phase and before the code review. It runs whatever
`ensemble.sunstoneMetrics` says, and under `--no-verify` too. Skipped under `--chained` and on the
`--resume --verify` path, which skips Step 7: the audit's close check covers both.

The suite commands, background runs, the baseline and `compare` are as §4.4 says, in
`.claude/contracts/implement-trd-4-phase-loop.md`. Read it if it is not in context. If no suite
resolves, say so and go to §7.2.

1. **Reuse.** For each suite run
   `node .claude/lib/test-baseline.js last --state-dir .trd-state/<feature> --suite <suite>`. When
   `lastFull` exists and `changedSinceFull` is `[]` (after the drop that
   `.claude/contracts/audit-build-4-close.md` makes), the suite is not run again: the failures to
   judge are `lastFull.failures`. Say so. If that record is red, rerun only its new failures and
   record that with `--scope related`: a flaky test or a broken environment leaves the tree as it
   was, so a failure that passes now is cleared. With no failing ids to rerun, run the suite.
2. **Run.** Otherwise run the whole suite, with coverage where the project's command reports it,
   and record it with `record-run` and `--scope full`.
3. **Compare** the failures with the baseline. A run with status `fail` and no failing test ids
   (the suite crashed, did not load or was killed) is red, though `compare` reads it as green. The baseline may come from narrowed runs, so before
   you call a failure new, run it on the merge base (a temporary `git worktree`). If it fails there
   too (a test that does not exist there is new, whatever the runner exits with), add it with `node .claude/lib/test-baseline.js record-baseline --state-dir
   .trd-state/<feature> --suite <suite> --append --failures-file <ids>`, then compare again.
4. **Fix a new failure.** Dispatch `app-debugger` with the failing tests and their output, at most
   3 attempts. After each, rerun the failing tests plus the tests related to every file changed
   since that suite's last record (`changedSinceRun`), and record it with `--scope related`. A
   run that crashed or was killed named no tests: rerun the whole suite instead, whatever changed,
   and record it with `--scope full`. When they pass, commit the files the fix changed, if any, by pathspec. Never `git add -A`:
   `git add -- <paths>`, then `git commit -m "fix(<feature>): full-suite failures" -- <paths>`.
   Still failing after 3 attempts: end as §10.1
   (`.claude/contracts/implement-trd-10-stuck-errors.md`) does, with `COMMAND STUCK`, `Reason:` naming the
   failing tests, and `Next:` fix them, commit, then `/implement-trd --resume`.
5. **Record the figure.** When this run reported integration coverage, write it to the last checkpoint:

```bash
node -e '
  const { load, save } = require("./.claude/lib/implement-state");
  const s = load(process.argv[1]);
  const c = s.checkpoints[s.checkpoints.length - 1];
  if (!c) process.exit(0);
  c.coverage = { ...c.coverage, integration: Number(process.argv[2]) };
  if (typeof c.coverage.unit === "number") c.coverage.reason = null;
  save(process.argv[1], s);
' ".trd-state/<feature>/implement.json" "<percent>"
```

### 7.2 End-of-run full-branch code review

```
Skill({ skill: "code-review", args: "high --fix {branch_base}...HEAD

Also judge the tests, with the same care as the code. For each test in the diff, decide whether it would fail if the behaviour it names were broken. Report as a finding: every test that would still pass, every test that asserts nothing or asserts the wrong thing, and every requirement in the project's requirements and design documents that no test covers. These are correctness findings, not nits. List each one separately, in addition to your other findings: they do not count towards the usual limit on the number of findings, and no other finding is left out to make room for them. Fix each one by correcting the test or adding the missing one, and run the tests afterwards." })
```

This is the run's only code review, over the **full branch diff** (AC-F8.5). Per the attested finding (ITR-P002/ITR-P003), `/code-review` is
model-startable and forks itself to background subagents — this command does not block
waiting for it to finish, and does not claim it "will report back": it states, in the past
tense, that the review was dispatched (with its session reference, if the tool returns one),
which is a factual statement about a completed dispatch, not a deferred-notification claim.

**Recording (ship-build D25).** Not waiting is not forgetting. Each row below goes through
`node -e 'require("./.claude/lib/discovered").record(".trd-state/<feature>",{...})'`, non-blocking,
with a `summary` (a row without one is dropped):

1. At dispatch, record one row `[review-pending] /code-review on <full commit id> base <full base id>`
   with `foundBy: "code-review"`, where the head id is the full output of `git rev-parse HEAD`
   taken at that moment (never `--short`) and the base id is the full output of
   `git merge-base {branch_base} HEAD` (never `--short`, and never the tip of `{branch_base}`: a
   three-dot `{branch_base}...HEAD` review diffs from the merge base, and the tip may be ahead of
   it; a branch name may move after the review, a commit id cannot). When `{branch_base}` is unset (under `--shipping`, §1.3 does not
   run) or does not resolve, write the row without ` base …`; never drop the row. Record it in its own tool call, **before and never in the same
   message as** the `Skill` call that starts the review, so the review agent starts after the row
   (the run trace finds the review from that row).
2. When the review's result reaches this session — this turn or a later one — record one row per
   finding the review did not apply, with summary `[review:<label>] <summary>` (`[review:unlabeled]`
   when it carries no label), plus its `file` and `evidence`; then resolve the pending row with
   `discovered.resolve(stateDir, { ts, summary }, note)`.
3. **Commit what the review changed (every mode).** When the result reaches this session, take
   the files the review's result says it edited, keep those that
   `git status --porcelain --untracked-files=all` shows changed (ignoring `.trd-state/`), and
   commit only those by pathspec: `git add -- <paths>` then
   `git commit -m "fix(<feature>): end-of-run review edits" -- <paths>`. Never `git add -A`, and
   never commit a dirty path the review did not name: an edit that was already in the tree, or
   one Step 8's debug stage made while the review ran, is not a review edit. Nothing changed: no
   commit. This is prose the model follows, not a deterministic step.
4. While the result has not arrived, say so in the present tense: the review is still running.
   An unresolved `[review-pending]` row is a review whose findings never arrived; `/ship-build`'s
   `file-followups` step reports it.

### 7.3 Audit before verification (skipped under `--chained`)

The code audit runs here, after the review and before Step 8, so verification runs once, on code
that already carries the audit's fixes. **Skipped under `--chained`** (a fix run never audits;
§3.7) and on §3.6 step 0's explicit `--resume --verify` path, which skips Step 7 altogether.
It is skipped only under `--chained`, not by `--no-verify`, because the audit is a code
check, not a functional one.

**Start only after §7.2's review result has arrived and its pathspec commit is made**, so the
review's edits land before the audit reads the tree. If the result has not arrived, say so in the
present tense and end the turn: the review's completion re-invokes the session, and this step
runs then. Do not claim to wait.

Call, with the TRD path and the PRD path §3.6 step 1 resolved (under `--no-verify` §3.6 is skipped,
so resolve the PRD here by its step 1 order, in `.claude/contracts/implement-trd-3-derive.md`, without dispatching anything; omit `--prd <prd>` when
there is none):

```
Skill({ skill: "audit-build", args: "<trd> --prd <prd> --chained --defer-close" })
```

The audit runs its verifier wave, chains its own fix run (`/implement-trd --reconcile
--chained`), writes and publishes its report, and, where it would close, records the close on its
round ledger instead of performing it. It ends with one `[STATUS: /audit-build] RETURN → …`
line. **The skill runs inline in this turn, so printing that line is your job:** when the audit's
last step is done, print its RETURN line verbatim, as its own line of text, before anything
below (a further call, `pending-close`, the `implement.json` write), once per call. `audit.return`
is copied from the line you printed, except where this step rewrites it (a third `re-audit needed`
is recorded as `cap reached`; a missing pending close as `error: …`); a return recorded with no
printed line does not replace it.
While that line is `re-audit needed`, make the same call again: **at most three calls in
all** (1 + `MAX_REAUDITS`, which `audit-rounds.js` sets to 2 and does not export, so it is stated
here). A third `re-audit needed` is read as `cap reached`, and `audit.return` below records it as
`cap reached`. What the last RETURN
says does not decide whether verification runs; the hand-off to it ends this section.

When the last RETURN is `passed, close deferred`, read the pending round's run id:
`node .claude/lib/audit-rounds.js pending-close '{"stateDir":".trd-state/<feature>"}'`. A
`pending` of null or an `error` is no pending close: write `"return": "error: no pending close
on the ledger"` below and add one ISSUES line naming the ledger and the error.

**Write the result into `implement.json`'s `audit` field** (D19), preserving every other field:
`"audit": { "return": "<the text after RETURN →>", "runId": "<pending.runId when the return is
passed, close deferred; else null>", "calls": <n> }`. Step 9 reads this field, never a remembered
RETURN line, so a long verification or a `--resume` run still closes against the right audit.

A skill that is unavailable or errors writes `"return": "error: <why>"`, adds one ISSUES line,
and Step 8 still runs. The audit's report link and caveats are printed above its RETURN line;
carry them into Step 9's STATE.

**In an `/implement-trd` run, only once that field is written, go to Step 8:** read `.claude/contracts/implement-trd-8-verify-intro.md`
now, before anything else in that step, and, unless `--no-verify` or `--chained`,
`.claude/contracts/implement-trd-8-verify.md` with it.

---

