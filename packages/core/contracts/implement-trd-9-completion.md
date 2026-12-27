## Step 9: Completion

```
  CLOSE (Step 9): the held-back close (`/audit-build <trd> --chained --close-deferred`) runs only
  when the audit passed AND verification was `satisfied` (or skipped by `--no-verify`).
```

### 9.0 Final push

The records are not pushed here: every `record-ref.js write` (Step 5.3 and the final write below)
pushes the feature's records ref itself. This push is the branch's product code only.

Under `--shipping` (§3.7) skip this push entirely and go on to the readout (or the RETURN line, `.claude/contracts/implement-trd-3-chained.md`). The RETURN line still waits for §7.2's review result and its pathspec commit.

**Sunstone completion reports (only with `ensemble.sunstoneMetrics` on, not under `--chained`).**
Before the push, and only when the held-back close below will be attempted (`audit.return` is
`passed, close deferred` and one of its two conditions holds), write and commit the two reports:

```bash
node .claude/lib/sunstone-reqs.js write --trd <trd> --run-tests --suite-result <PASS|FAIL|NONE> --suite-command "<battery command>" --state-dir .trd-state/<feature>
```

`--suite-result` comes from the full-suite record: bring the full-suite record up to date first, as
§7.1a says, then read it (the end-of-run review, audit and verification fixes landed after that
run). Recheck what changed since it as step 4 of `.claude/contracts/audit-build-4-close.md` says;
run nothing that is current. The close step reuses this check. `PASS` when green or failing only on
tests already failing
on the base branch, `FAIL` when red, `NONE` (and nothing run) when no battery resolves. The command
prints JSON; with the setting off it writes nothing
(`written: false`). When it wrote, commit only the two `docs/` files it names, by pathspec, never
a `.trd-state/` path: `git add -- <traceability> <completion>` then
`git commit -m "docs(<feature>): requirement traceability and completion reports"`. A failed `write` or
commit is one ISSUES line and never changes the close or the banner. Reports go before the push so
the close anchors after the report commit.

**Verification notes.** Not under `--shipping`, after the Sunstone report commit and before the push,
commit the notes file the verification run wrote, if it has uncommitted changes:

```bash
node .claude/lib/record-files.js commit-notes --branch {branch_name}
```

It prints `{ ok, outcome, reason, commit }` and commits `.claude/verification-notes.md` only. `refused` is one ISSUES line; `skipped` and `unchanged` are silent; never STUCK, never a gate on the push.

```bash
git push -u origin {branch_name}
```

The one push of the run — everything committed at each phase checkpoint (Step 5.1) and by
Step 7.2's review-edit commit, when the review's result arrived before this point, goes up
together. A review result that arrives after this push makes its commit then; push that commit
too (`git push origin {branch_name}`, not under `--shipping`), or it stays local. A network
failure here follows the same retry-then-pause handling as any other git push (Step 10, `.claude/contracts/implement-trd-10-stuck-errors.md`).

**The held-back close.** After the push and before the readout, decide whether this run closes
the feature (not under `--chained`, which has no Step 9 readout). Read `.trd-state/<feature>/implement.json`'s
`audit.return` (Step 7.3 wrote it), never a remembered RETURN line. Close only when
`audit.return` is `passed, close deferred` AND one of these holds:

- Step 8 ran and `node .claude/lib/functional-verification.js read-outcome --state-dir
  .trd-state/<feature>` prints `outcome: "satisfied"` AND `fresh: true` (read from disk, never the
  session's memory of Step 8: a missing or stale state file closes nothing), with no criterion carrying
  `settled: 'definition-problem'` (such a run routes to `/refine-verification`, so it cannot close);
  call with `--verified`, except on the `--resume --verify` path (the loop re-entered from `verification-state.json` carries `met` verdicts whose evidence may predate later commits), which calls without `--verified` so custody re-proves them:
  `Skill({ skill: "audit-build", args: "<trd> --chained --close-deferred --verified" })`
- `--no-verify` was set, so Step 8 was skipped by request; call without `--verified`, so
  `/ship-build`'s custody check re-proves what only the audit saw:
  `Skill({ skill: "audit-build", args: "<trd> --chained --close-deferred" })`

Step 8 not run for any other reason (`not run: no success definition derivable` or `not run: no
definition produced`), any outcome other than `satisfied`, and a `satisfied` that `read-outcome`
does not confirm as fresh, close nothing. The call reads the
ledger itself, runs the waived-defect gate, writes `closed.json` with `closedBy: "audit"`, and
opens the PR when `ensemble.openPullRequest` is `auto`; it writes no records, because §9.1's one
write below carries `closed.json`. Print its one RETURN line as text, as at §7.3, then branch on it: (§7.3 is in `.claude/contracts/implement-trd-7-review-audit.md`)

- `closed; PR <opened|updated|skipped|failed>: …`: the feature is closed. Carry the lines printed
  above the RETURN (the close record, PR URL or reason, unsynced-board steps, caveats) into STATE.
  **The STATE line that says the feature is closed also names the PR, in that same line**: its
  URL when the RETURN says `opened` or `updated`, or the reason it was `skipped` or `failed`, in
  words, e.g. "The feature is closed (`.trd-state/<feature>/closed.json`); no PR was opened
  because `ensemble.openPullRequest` is `never`." The PR's fate is part of what the close left,
  so it goes in STATE whatever it was, never only in ISSUES; a `failed` PR also gets one ISSUES
  line saying who acts.
- `stale: the TRD changed since the audit` or `nothing to close`: one STATE line saying why
  (the TRD gained rows after the audit passed, or no deferred close is on record); nothing closed.
  When an `error` was printed above a `nothing to close` RETURN, add one ISSUES line naming the
  ledger and that error instead of saying no close is on record.
- `STUCK: close refused: <rows>`: end the run `COMMAND STUCK`, with the same `Reason:` and `Next:`
  wording `/audit-build` step 4 (`.claude/contracts/audit-build-4-close.md`) gives a refused close (both ways out, then `/audit-build <trd>`);
  §9.1's records write still runs first. When the text is `full suite red: <tests>`, `Reason:`
  names those tests and `Next:` is: fix the named tests, commit, `/audit-build <trd>`.
- any other `STUCK: <why>`: `COMMAND STUCK` naming it; `Next:` is `/audit-build <trd> --prd <prd>`.

**Beads epic close (only with `ensemble.beads` on, not under `--chained`).** Only on the
`closed; PR <opened|updated|skipped|failed>: …` branch above, run
`node .claude/lib/beads.js close-epic --state-dir .trd-state/<feature>`. The `--state-dir` is
required: the close has just cleared `.trd-state/current.json`, so without it `close-epic` finds no
feature and closes nothing. Not on `stale`, `nothing to close` or any STUCK; not under
`--chained`; and never by `/audit-build` or `/close-feature` on their own. A failed call is one
ISSUES line and changes neither the close nor the banner. With `ensemble.beads` off it is not run.

A skill that is unavailable or errors closes nothing: one ISSUES line, and NEXT takes the
audit-did-not-pass branch below.

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.

This template replaced a seven-section one (PROGRESS / QUALITY METRICS / HARDENING & REVIEW /
FUNCTIONAL VERIFICATION / COMMITS / DISCOVERED / NEXT STEPS) on 2026-09-20. That template
reported ACTIVITY — *"End-of-run review: dispatched"*, *"Battery: green (resolved command,
last phase gate)"* — which says what the command did and nothing about what the owner should
do. The owner's account: *"much of what I read is jargon based on deep technical details of
the corpus and the current feature; very hard to follow."*

```
STATE
  {N} of {M} tasks built on branch {branch}. {failed_count} not built.
  {for each task not built: "  {id}: {what it was for} — {why it is not done}"}
  Tests: {green/red} ({suite}, {X}% unit / {Y}% integration).
  {audit line, unless `audit` is absent from `implement.json`: the audit's verdict in plain words,
    its report link (from `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind audit-build`)
    or path, how many audits ran (`audit.calls`), and whether the feature is now closed, the close
    waits for verification (say what verification found), or why it stays open (the audit hit
    its cap, stayed open, or stopped; the close returned `stale` or `nothing to close`).
    When the feature is now closed, the same line names the PR: its URL, or why it was skipped
    or failed (e.g. "no PR was opened because `ensemble.openPullRequest` is `never`") — in
    STATE, not left to ISSUES.}
  {if verification ran (--no-verify not set): "The delivered software {does | does not} do
    what the PRD asked: {plain sentence}." For `insufficient-coverage`, say the ratio and
    what it means, not the outcome name — e.g. "Only 11 of 62 criteria were proven; the rest
    were never exercised, so this is not enough checking to call it verified either way." For
    `must-pass-unproven`, say the core was not shown to work and name each unproven must-pass
    criterion by its statement in plain words, and each core objective that has no criterion —
    e.g. "The core was not shown to work: the login flow was never proven, and nothing checks
    the export objective at all."}
  {if outcome is setup-failure (preflight D11): "The software was not checked: the environment
    it needs is broken, not the code." — this replaces the sentence above, and there is no
    Diagnosis line, because a setup-failure report has none. Never say the software does or
    does not do what the PRD asked.}
  {if --no-verify was set: "Nobody checked whether the software does what the PRD asked
    (--no-verify set)."}
  {if the outcome is `not run: verification run limit reached` (D8): "Nobody checked this time:
    the feature has already had {count} of {limit} verification runs (`ensemble.verificationRunLimit`),
    so no further run was started. The tasks were still built." This replaces the sentence above;
    the banner stays the one the build's other work dictates, not STUCK.}
  {if verification ran: "Must pass: none declared in the TRD's Objectives" when `mustPass.criteria`
   and `mustPass.uncovered` are both empty; otherwise "Must pass: {k} of {n} proven" ({n} =
   `mustPass.criteria`, {k} = those proven — the same count the report's `**Must pass**:` line
   prints), then each unproven one by its statement in plain words, from `mustPass.unproven`, and
   each objective in `mustPass.uncovered` as having no criterion (D15).}
  {if verification ran: "Coverage floor: {N}% (from verification.md)" when §8.1a's
   `coverageFloor` is non-null; "Coverage floor: not applied — the line in verification.md
   does not parse" when `read-coverage-floor` returned `status: 'invalid'`; else
   "Coverage floor: none declared" (D19). Never "none declared" for an invalid line — the
   owner did declare one.}
  {if `nonBlocking` is non-empty: "Not blocking: {n} criteria failed but are not must-pass, so
   verification passed under verification.md's blocking policy — {each in plain words, with
   its reason}; each is filed as a defect issue in the project's tracker when the feature closes." Otherwise omit the line.}
  {for each selected check, from `criteria` and `pages`: one line naming the check in plain
   words and its verdict counts, with its page link when rendered — e.g. "Screens against
   their designs: 32 compared — 28 match, 2 minor, 2 deviate and are still open — <link>".}
  {if the TRD's `## Verification Artifacts` section omitted an applicable check: one line
   naming it and its stated reason.}
  {if outcome is stalled/stuck/unbuilt/insufficient-coverage/must-pass-unproven — never
   setup-failure (verification-fix-loop TRD §3.1, D3): a Diagnosis line over `criteria`'s non-`met` entries that leads with counts by kind
   and then gives the cause counts, matching how `renderReport` words them for the report —
   kinds first ("2 build defects, 1 evidence gap, 1 not checkable here"), then causes
   descending by count, in words, cause-less entries as "unrecorded". Read a criterion's kind
   from `kindOf(cause)` when that is non-null, else the stored `kind`; a `not_met` entry with
   neither is a build defect (D20). A state with no `kind` anywhere keeps the cause-only line,
   e.g. "**Diagnosis**: 14 open — 6 evidence missing, 5 judged
   failed, 3 not built." Never re-derive the verdict itself here; this is a count, not a
   second judgement.}

DECISIONS
  {first, for each `OWNER-CALL` row of the `## Decided Questions` table, read from the TRD file on
   disk, not from memory: "Taken for you ({id}): {the decision in plain words}. Why: {reason}." On
   any build of such a TRD; a TRD with no such table or row adds nothing. Run
   `node .claude/lib/trd-parser.js <trd> --owner-calls` just before writing the readout: it prints
   these lines. Shorten the wording, but keep each line's opening exactly, id included:
   "Taken for you (OQ-1):", never "Taken for you (error code):".}
  {choices the run made that the owner did not — a default applied where the TRD was silent,
   an approach taken over an alternative, a documented decision overridden. One line each,
   with the reason. If a task was reopened by --reconcile because its files did not exist,
   that goes HERE and says so plainly.}
  {if verification ran: §8.1a step 7's line per setup target (url, ports, identity method,
   whether the loop can refresh it, "none declared" where it is) and §3.6a's target decision
   (the TRD's `## Verification Environment` target, or "none" and why).}
  {for each entry in `setup.flags`: "{environment}: {flag} — default applied: {default}."}
  {if §8.1a's `read-blocking-policy` returned `waiverRefused`: "verification.md declares a must-pass-only blocking policy, but it was not applied: {waiverRefused}. Every failure blocks."}
  {if none: "none"}

ISSUES
  {what is wrong or needs you, each saying who acts}
  {for each owner-rules notice from §3.6a (or §8.2 on a resumed verification): "owner-rules notice: {notice}. The owner acts: push or merge the rule change, or rebase the branch."}
  {if finalRun.status === 'fail': "The declared full-environment run ({finalRun.command})
    failed — {who acts}. The criteria proven before it are still real evidence; this does not
    retract them."}
  {for each entry in `mustPass.uncovered` with no untestable note: "The TRD marks '{objective text}'
    ({id}) as must-pass, but the success definition has no criterion for it{on a `prd` or `spec`
    source: " — the PRD or spec gave nothing to cite, so none was written"}. Add the source it
    needs, or remove the mark from the TRD's Objectives (you decide)."}
  {unless `--no-verify`, for each bullet under `## Untestable objectives` in
    `success-definition.md`: "'{objective text}' ({id}) is untestable, so it has no criterion:
    {why}." For an id in
    `mustPass.uncovered`, this one line replaces the entry above: "The TRD marks '{objective text}'
    ({id}) as must-pass, but it is untestable: {why}. This blocks `satisfied`. Reword the objective
    or remove the mark from the TRD's Objectives (you decide)."}
  {for each Must pass cell §8.1 found invalid: "The Objectives table row {id} has `{invalidValue}`
    in its Must pass column — it is read as must-pass; write `yes` or `no`." For each `unknown`
    entry: "Criterion {criterion} names {objective} in its Must pass cell, which is not a
    must-pass objective, so it is treated as ordinary."}
  {for each entry in `pages` with `rendered: false`: "{skill}'s page did not render at
    iteration {iteration} — {reason}."}
  {for each check input that did not resolve at §8.1b: name the check and the input.}
  {for each entry in `criteria` with `settled: 'definition-problem'` (D24): "{criterion in words} asks for
    evidence the build does not produce — {reason}. Change the criterion or the build's outputs
    (the owner, via `/refine-verification`)."}
  {if §8.1a's `read-coverage-floor` returned `status: 'invalid'`: "verification.md's coverage
    floor reads `{raw}`, which is not a percentage or `none`, so no floor was applied — fix it
    with `/verification-setup`." (D9)}
  {if §8.1a's `read-blocking-policy` returned `status: 'invalid'`: "verification.md's blocking
    policy does not parse (`{raw}`), so verification was not run — fix it with
    `/verification-setup`."}
  {blocking discoveries this run found and did not do — promoted or not, and which}
  {only in beads mode: run `node .claude/lib/beads.js failures --since <startedAt from Step 3.1b> --state-dir .trd-state/<feature>`
   (the scaffold's `startedAt`, not `state.run_started_at`; `--state-dir` because a close has
   cleared `current.json` by now); a non-zero `count` is one line:
   "<n> beads calls failed; the build went on (see `.trd-state/<feature>/beads-log.jsonl`)."
   Each task that `scaffold` or `settle` reported as closed late is one line naming the tasks whose
   bead `closed_at` is later than their real finish. A `noFeature` from Step 3.1b is its own
   line there. With `ensemble.beads` off, none of these lines exist.}
  {if the run was given `--sweep-flag "<text>"`: the text, verbatim, with you as the one who
   acts — it says a sweep file's fixes were committed without being verified.}
  {for each environment §3.6a recorded `needs-owner`: "{environment} needs you: {need}. Until
   then the criteria that need it are not verifiable ({default})." You act.}
  {if outcome is setup-failure, for each entry in `setup.problems`: "{environment}: {problem}
   — fix: {fix}." You act; the run did not judge the code.}
  {if Step 8 recorded a not-run through `record-not-run`: "Verification did not run: {reason}." with
    the `reason` that `read-outcome --state-dir .trd-state/<feature>` prints, in words — or, when it
    prints `outcome: null` (`record-not-run` kept an interrupted run's state for resuming, so the
    state holds no reason), the `**Reason**:` line of `verification-report.md` — and who acts
    (for `no definition produced`, `/verify-build`). Never leave a not-run to be inferred from a
    missing report. Skip this line for the blocking-policy not-run: the `read-blocking-policy`
    line above already names it and its fix, and one problem gets one line.}
  {if the outcome is `not run: verification run limit reached`: "Verification did not run: this
    feature has already had {count} of {limit} verification runs. A person must rule on the open
    criteria first — see the ruling request below." You act.}
  {if none: "none"}

NEXT
  {the few steps to take now, in order — one fenced block per slash command, explanation on
   the line above each block, never a shell command:}
  {if Step 8 carried `rulingDue` true, or the outcome is `not run: verification run limit
   reached` — this replaces `/refine-verification`, `/verify-build` and every other branch below,
   `setup-failure` included: the ruling request wins over the setup-failure NEXT, because at the
   limit `/verify-build` would be refused and `/refine-verification` declined. One line, in words, not a block: "the verification run limit is
   reached; ship, fix or drop the open criteria in `.trd-state/<feature>/ruling-request.md`
   (<link>) — it lists each open criterion and the three outcomes with their steps." When the
   outcome was `setup-failure`, the request also lists the setup problems and their fixes.}
  {if outcome is setup-failure (D11) — this replaces both branches below (the ruling-request branch above still wins when it applies): (1) the fix for each
   problem, as plain text, not a block; (2) re-run the check once the environment is fixed:}
  1. fix the environment named above
  2. /verify-build
  {if any entry in `criteria` carries `settled: 'definition-problem'` (D24), even on a `satisfied` run: NEXT is the
   two `/refine-verification` then `/verify-build` steps of the branch below, and the audit-result branches after it do not apply; add one STATE line saying the audit passed and the close waits.}
  {if outcome is stalled/stuck/unbuilt/insufficient-coverage/must-pass-unproven (O4, D15): the line "refine the plan
   with `/refine-verification` (add `--auto` to let an agent answer), then run
   `/verify-build`" — the exact wording `renderReport` puts under its own Diagnosis line
   (verification-fix-loop TRD §3.1), so the readout and the report never disagree on what
   comes next — then the two steps, each command in a block of its own:}
  1. /refine-verification
  2. /verify-build
  {otherwise (any other outcome, `setup-failure` excepted), meaning verification `satisfied` or skipped by
   `--no-verify`, by what the close left. NEXT never names `/audit-build` merely because verification passed,
   and there is no re-audit branch: Step 7.3 re-audits in place:}
  {the close returned `closed; PR …`: ship what the audit left on the branch, in a block of its own:}
  1. /ship-build
  2. {only when `ensemble.openPullRequest` is `never`, in words, not a block: open the PR on
     GitHub, or ask for it, now that the feature has closed. Then each unsynced-board step the
     close printed, in order.}
  {Step 8 did not run (not `--no-verify`) and `audit.return` is `passed, close deferred`:}
  {`not run: no definition produced`: `/verify-build`, which derives the definition itself and then completes the close:}
  1. /verify-build
  {`not run: no success definition derivable`: `/close-feature docs/TRD/<feature>.md`, with one
   STATE line saying the audit passed and no verification can run because no source resolved; a
   standalone `/audit-build` would close on unverified code and `/verify-build` has nothing to
   derive from:}
  1. /close-feature docs/TRD/<feature>.md
  {no close happened: exactly ONE of the next three branches applies, chosen by `audit.return`.
   Each branch is complete on its own; a block under one branch never applies to another.}
  {`cap reached`: `/close-feature docs/TRD/<feature>.md`, alone in its block:}
  1. /close-feature docs/TRD/<feature>.md
  {`open: <why>`: the design work it names, and nothing after it: the design work is the LAST
   step of NEXT. A command that does that work (e.g. `/amend` to add the missing task) may sit in
   its own block, as any slash command does. No "then re-audit" or "then re-run the audit" step
   follows it, and never `/audit-build`, not even as the step after the design work: Step 7.3
   already re-audited in place, and once the TRD gains the task, the next `/implement-trd` run
   builds it and audits inside its own Step 7.3, so a standalone `/audit-build` here would only
   audit (and, on a pass, close) code that verification never saw.}
  {`STUCK: <why>` or `error: <why>` (or no `audit` field), and only these: the fix it names in
   words, then:}
  1. /audit-build <trd> --prd <prd>
  {the close returned `stale` or `nothing to close`: the same `/audit-build <trd> --prd <prd>`
   block, with the STATE line saying why.}
```

The PR opens when this run closes the feature (the audit passed and verification allowed it)
and `ensemble.openPullRequest` is `auto`; when it is `never`, NEXT says in words to open it once
the feature has closed. `/implement-trd` itself opens nothing on its own and no command merges; the
close call is `/audit-build`'s, run under this command's contract. The reason NEXT names the PR — a
run that ends without telling them how to ship leaves the work stranded on a branch. This line
was lost when the seven-section template was replaced on 2026-09-20 and restored the same day;
the old template listed it under NEXT STEPS.

**Rules this template enforces, each from a measured failure:**

- **A task that did not get built is named in STATE, never omitted.** A run once reported
  completion while four tasks had no code behind them; the owner's reaction was *"you seem to
  be simultaneously reporting completion, and that most of the work wasn't done?"*
- **"Verified" means the software was checked and works.** It must never mean "the
  verification step ran". The same run printed `verified ✅` when the verdict was `unbuilt` —
  the loop had looked at the feature and concluded most of it did not exist. Say the outcome
  in a sentence a person can act on, not a glyph.
- **No section for what was dispatched.** Which agents ran, which gates fired, what each stage
  returned — none of that changes what the owner does next. It is in the transcript.
- **Commit SHAs are not a section.** `git log` shows them. Name a commit only when the owner
  needs that specific one.
- **After an `open` audit, NEXT ends at the design work.** Two of three `--resume --no-verify`
  runs with a requirement that had no task listed the design work and then added "2. Then
  re-audit: `/audit-build <trd> --prd <prd>`". That step is never written: the audit already ran
  inside this command, and the owner's next `/implement-trd` run audits again on its own.

### 9.0a Artifact link (see `.claude/contracts/command-completion.md`)

**Skipped entirely when this run used `--no-verify`** (Step 8 did not run). Otherwise ask first:
`node .claude/lib/artifacts.js publish --kind verification-report` (add `--requested` when this
run's arguments carry `--publish`). On `publish: on`, publish the verification report, with the images it embeds (verification-report-images D10).
The report embeds each criterion's image by a path under `evidence/`; the Artifact tool serves
a `files` map at those same paths. **Never assemble that map by hand** — `report-publish-plan`
reads the report and returns it. Every time this sequence runs:

0. **Read the stored URL first:** `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind verification-report`. Empty output means no
   stored URL.
1. **With no stored `verification-report` URL**, there is nothing to list: run the plan with no
   `--published-file`, and publish batch 1 with the page (below) as a new artifact, then each
   later batch to the URL that call returns.
2. **With a stored URL, read it, then list, freshly, every time.** Read it first —
   `Artifact({ action: "read", url: "<stored URL>" })` — because the Artifact tool refuses a
   publish to an artifact this conversation has neither read nor published, and this sequence
   never retries. A failed read is handled like a failed listing (step 5). Then list —
   `Artifact({ action: "list", scope: "files", url: "<stored URL>" })` — and write the listed
   paths as a JSON array to `.trd-state/<feature>/report-published.json`, beside the Judge's
   payload files. Never put JSON on the command line.
3. Run `node .claude/lib/functional-verification.js report-publish-plan --report
   .trd-state/<feature>/verification-report.md [--published-file
   .trd-state/<feature>/report-published.json]`. It prints `{batches, remove, rejected}`:
   `batches` are `files` maps of at most 254 entries, removals (`null`) first; `rejected` lists
   embedded paths it would not send, with the reason. A non-empty `rejected` is one line in
   ISSUES naming each path and its reason — those images show as broken on the page.
4. Publish each batch as its own call to the one URL; **each call still carries the page**:

```
Artifact({ file_path: ".trd-state/<feature>/verification-report.md", icon: "check",
           files: <the batch>, url: "<the stored URL from get, if any>" })
```

   With no batches (a report that embeds no image and has nothing to withdraw), this is the one
   call with no `files`.
5. **If the listing fails**, publish the page alone — `Artifact({ file_path:
   ".trd-state/<feature>/verification-report.md", icon: "check", url: "<stored URL>" })`, no
   `files` — and add one line to ISSUES: `report images not updated: could not list the published
   artifact`. The Artifact tool refuses a `files` republish that touches a path this session has
   not listed or published, so the command never sends a `files` map to a stored URL without a
   successful listing.

**Then ALWAYS record the report, whether or not publishing is on** (this sits outside the
publish switch, but inside the `--no-verify` gate: no Step 8, no report, nothing to record):
`node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind verification-report --path .trd-state/<feature>/verification-report.md --command /implement-trd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off (…)`, make no
publish call, name the local path and pass `--url ""`; a resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>"). That is what lets a later
`/verify-build` update the same link rather than minting a second one that competes with it.
No command writes `artifacts.json` by hand.

**Then, under the same `--no-verify` gate, ask per skill, not once for all:
`node .claude/lib/artifacts.js publish --kind <skill>` (add `--requested` when this run carried
`--publish`). On `publish: on`, publish each selected check's page** (verification-artifacts TRD §3.8, D8) that `pages` (§8.4) shows on disk — one
call per skill, in the same call shape as the report above, plus a `files` map for its images
(read its stored URL first: `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind <skill>`, empty output meaning none):

```
Artifact({ file_path: "<pagesDir>/<skill>/index.html", files: { "img/…": "<pagesDir>/<skill>/img/…" },
           icon: "image", url: "<the stored URL from get, if any>" })
```

**Then ALWAYS record each page that is on disk, whether or not publishing is on** (same
placement as the report's record): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind <skill> --path <pagesDir>/<skill>/index.html --command /implement-trd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off (…)`, pass `--url ""`), so the next run's §8.1b reads
comments from the same link and a later `/verify-build` updates it in place. A page with more than 255 files (the Artifact
tool's per-publish limit) is published in several calls to the same URL (TR4) — the page on
disk is the deliverable either way. With `publish: off`, STATE names each page's local path
instead of a link.

**The ruling request** (cap-verification-runs-per-feature D10), when Step 8 wrote
`.trd-state/<feature>/ruling-request.md` (a refusal or `rulingDue`), is published the same way as
the report, under the same `--no-verify` gate but its own kind: ask `node .claude/lib/artifacts.js publish --kind ruling-request` (add `--requested` when this run carried `--publish`). A refused run wrote no report:
skip the report's publish and record above and handle only the request. Read the stored URL first
with `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind ruling-request`,
then, on `publish: on`, publish the FILE with `Artifact({ file_path: ".trd-state/<feature>/ruling-request.md",
icon: "document", url: "<the stored URL from get, if any>" })`, and ALWAYS record it, whether or
not publishing is on: `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature>
--kind ruling-request --path .trd-state/<feature>/ruling-request.md --command /implement-trd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). NEXT's link is that URL.

**Emit the link inside the readout, above the banner.** Publishing failure — the report's or
any check page's — is one line of prose — never a STUCK, never a retry, never a missing
banner. The report and the pages on disk are the deliverable.

### 9.1 The banner closes the turn — nothing after it

**Final records write, before every banner.** After the last record is on disk (the report, any
`artifacts.js record`) and before the readout's banner, run
`node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /implement-trd --step "run complete"`.
Do the same before a `COMMAND STUCK` banner, and under `--chained` before the
`[STATUS: /implement-trd] RETURN → …` line (including the STUCK form). Report a bad outcome as
one ISSUES line.

**Emit `═══ COMMAND COMPLETE: /implement-trd ═══` plus its one-line summary as the LAST
lines of the turn, immediately after the readout above.**
The readout is not the end of the output; the banner is.

**The summary line names the outcome and its problem when the loop ended `setup-failure`
(D11):** a `COMMAND COMPLETE` (not STUCK — the command did its whole job), whose one line says
the software was not verified because the environment is broken, naming `setup-failure` and
the first problem, e.g. `built 8/8 tasks; verification ended setup-failure: local was not
running (start it with npm run dev), so the code was not checked`. The same line goes to
`notify-complete.sh` and `PushNotification` ("Output discipline", items 5 and 6).

**Nothing may follow it** — not a caveat, not a finding, not a recommendation, not an
explanation of something the run noticed. Anything worth saying goes ABOVE the report block
or inside it, and anything worth keeping goes in a commit message or a file, not in trailing
prose. `.claude/rules/command-status.md` states this and it is not decorative: the banner is
how a human and a harness both detect that the command terminated.

**Measured 2026-08-19**, third live run of the `verify-functional` smoke scenario: the run
completed successfully, wrote every artifact, and then continued past the report with three
paragraphs of genuinely useful analysis — a scaffold gap, two checker bugs, a note on review
scope. All worth having. None of it belonged after the banner, and the banner was never
emitted at all, so the scenario's terminator assertion failed on an otherwise clean run. The
step ended on the report block and said nothing about what came next, so there was nothing
here to obey.

If the run discovered something important, that is exactly what the `NEXT STEPS` list and
the commit trail are for.

---

