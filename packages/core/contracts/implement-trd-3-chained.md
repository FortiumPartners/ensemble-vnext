### 3.7 `--chained` mode (verification-fix-loop TRD §3.3, D2)

**For callers, not for direct use.** `--chained` is how `/verify-build`'s fix loop builds each
round's plan blockers and promoted failures, how `/audit-build` runs the fix for the gaps its
audit handed off, and how `/ship-build` runs the fix for review and CI findings (the RETURN line
names the caller) —
`Skill({ skill: "implement-trd", args: "<trd> --reconcile --chained" })` — never something the
owner types by hand.

**Without `--chained`, none of this section applies — including a direct `/implement-trd
--reconcile`.** `--reconcile` on its own changes only which tasks run (§2.1a); the run then
proceeds as a normal run: Step 3.6 dispatches the derive pass, Step 8 runs the verification
loop **by default** (skipped only by `--no-verify`), §9.0a publishes, and Step 9 ends the run
with this command's own `═══ COMMAND COMPLETE: /implement-trd ═══` banner — or
`═══ COMMAND STUCK: /implement-trd ═══` on Step 10.1 retry exhaustion. Only `--chained` turns
those off, and only `/verify-build`'s fix loop, `/audit-build` and `/ship-build` pass it.

Parsed alongside the other flags (User Input, in implement-trd.md). Under it:

- **Step 3.6 does not dispatch the derive pass** — no `product-manager` agent, no
  `.trd-state/<feature>/success-definition.md`. The success definition this run needs already
  exists from whichever earlier run produced the criteria `/verify-build` is re-verifying.
- **§3.6a's environment preflight is skipped.** The caller — `/verify-build` step 2 — already
  ran it this same run and persisted `functional_verification.environments`; running it again
  would only repeat that classification, and nothing under `--chained` asks the owner anything
  (no `AskUserQuestion` reaches the owner under `--chained`).
- **Step 7.3's audit is skipped.** A fix run that audited would call `/audit-build`, which chains
  a fix run, which would audit: the recursion stops here. The outer run's Step 7.3 audits once.
- **Step 8 is skipped entirely** — no verification loop, so §8.1a's lane resolution and §8.2's
  "run §3.6a now if none recorded" fallback (`.claude/contracts/implement-trd-3-environment.md`) are never reached; there is nothing here for them to
  resolve. `/verify-build` runs its own verify pass, over the caller's own criteria, after
  this chained build returns.
- **§9.0a publishes nothing** — no report, no check pages. `/verify-build` republishes
  those itself once its own verify pass has run.
- **No banner, no `notify-complete.sh`, no `PushNotification`.** The caller emits the run's only
  banner and its only completion notifications (`command-status.md`: one banner per RUN, not
  per command name).

- **`--shipping`** (ship-build D14; for `/ship-build` only, valid only as
  `--reconcile --chained --shipping`): §1.2's closed-feature guard lets the run through without
  §1.3, §1.3a or touching `closed.json`, the run stays on the current branch (`{branch_base}` and
  `{branch_name}` are assigned only in §1.3, so nothing here reads them), and **§9.0's push is
  skipped** — the fix reaches the remote only through `/ship-build`'s next `push` step, after
  re-verification. A lone `--shipping`, without `--reconcile --chained`, changes nothing: the
  guard applies as usual.
  **The RETURN line waits for §7.2's review result**: under `--shipping`, do not emit it until
  that result has arrived and §7.2's commit of the review's edits has been made, so no review
  edit is left uncommitted when `/ship-build` goes on to re-verify.

**Unchanged**: phase gates, checkpoints, commits, and §7.2's end-of-run
`code-review` call still run exactly as
in an ordinary build: §7.2's review still runs and Step 7.3 does not.

**The readout is replaced by one line**, in place of Step 9's four-section template and its
banner:

```
[STATUS: /implement-trd] RETURN → chained by <caller: /verify-build, /audit-build or /ship-build>: <n> of <m> tasks built[; not built: <id> — <why>, …]
```

This line is a sibling of the DISPATCHED/RESUMED/PHASE lines in implement-trd.md's `## Output discipline` —
same `[STATUS: /<command>] <VERB> → …` shape, a new verb reporting a chained build's return to
its caller rather than a run's own completion.

**On a Step 10.1 STUCK reached under `--chained`**: emit
`[STATUS: /implement-trd] RETURN → STUCK: <reason>` and no banner. The caller is the one that
ends the run — `COMMAND STUCK: /verify-build` (verification-fix-loop TRD §3.6 step 3) — because
under `--chained` this command never owns the run's own terminator.

---

