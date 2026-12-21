---
name: audit-build
description: Pipeline stage after /implement-trd. Runs the delivered-code audit wave against a TRD and its PRD (traceability is the headline check), writes the audit report, and chains /implement-trd --reconcile for tasks found unbuilt unless --report-only. A passing audit closes the feature.
version: 1.0.0
argument-hint: "[path-to-trd] [--prd <path>] [--project <dir>] [--report-only] [--publish] [--chained --defer-close | --chained --close-deferred [--verified]]"
# MODEL-INVOCABLE as of 2026-10-21, owner-requested ("verify and audit steps need to be model
# invocable"), the same change /plan received on 2026-09-26. The flag guarded one thing,
# accidental selection by description match, and the remedy is now in the description: it
# opens on the MECHANISM (where the command sits and what it runs) rather than echoing how a
# user phrases the task. Scope authorization is unchanged and stays autonomy.md's: a command
# runs to its own banner, and a Skill() call by an agent that has decided to run it is a
# different act from a description match.
---

Verify the code that was actually delivered against what the TRD specified and what the PRD
required — and confirm every requirement has both an implementation and a test proving it.

## User Input

```text
$ARGUMENTS
```

If no path is given, use `current.trd` from `.trd-state/current.json`. If `--prd` is omitted,
use `current.prd` from the same file.

Once `<feature>` is known (the TRD's basename without its extension), restore the feature's
records if this worktree lacks them, before anything is written into `.trd-state/<feature>/`:

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as before. A `failed` outcome is
one ISSUES line, "records ref could not be fetched".

**No TRD (D14).** No path argument was given, AND `current.json` is either absent or its
`trd` is null or empty (this is exactly what closing a feature leaves behind) → do not call
the workflow. End immediately:

```
═══ COMMAND STUCK: /audit-build ═══
Reason: no TRD path given and .trd-state/current.json names none (closing a feature clears it)
Next:   /audit-build docs/TRD/<feature>.md
```

**Parse `--report-only`.** Present → produce the findings and stop at the readout; absent →
the automatic `/implement-trd --reconcile` chain below applies. The flag was documented at
§"`--report-only` suppresses the chain" before any step parsed it, so a user who typed it got
a full implementation run anyway.

**Parse the caller-only modes.** `--chained --defer-close` and `--chained --close-deferred`
(`--verified` only with the second) are for callers only, never typed by hand: `/implement-trd`
and `/verify-build` pass them, like `/implement-trd --chained`. `--chained` is always passed with
exactly one mode; a mode given without `--chained` is ignored and the run is a standalone one.
Both are stated in "Caller-only modes", below. With neither, nothing in this command changes.
Under `--chained`, the **No TRD** exit above ends `[STATUS: /audit-build] RETURN → STUCK: no TRD path given and .trd-state/current.json names none` instead of the banner.

---

## What this command is for, and what it replaces

`/audit-prd` and `/audit-trd` verify **documents** — internal soundness, provenance,
buildability, consistency with the source they claim to trace to. Neither one opens the
delivered code. **This command does nothing else.** It answers three questions:

1. **Verification** — does the code match the TRD's tasks?
2. **Validation** — does it match the PRD's requirements?
3. **Traceability** — does every requirement have both an implementation AND a test proving
   it?

The third is the headline, and it is the check nothing else in this pipeline performs.
**A requirement with code and no test is a GAP, not a pass.** That is the acceptance
criterion, stated explicitly.

This command **replaces the per-task acceptance-criteria job** that used to run inside
`code-reviewer` during the implement loop (removed from that loop by the task that preceded
this one — `code-reviewer` stays on disk and in the scaffolded agent set, only its per-task
loop references moved here). Acceptance-criteria checking now happens once, over the whole
delivered surface, instead of once per task.

## The measured case this exists to catch

`sanitize_error_detail()` was documented in a design doc, inherited as fact through two
review passes, and **never existed in `src/` at all** — 0 hits in code, 5 in docs. A document
audit (`/audit-trd`) does not find that; it is checking the document's internal soundness, and
the document was internally consistent about a function that was never written. Only a check
that greps the delivered tree — this command's `traceability-audit` — finds it.

## What it checks

| Verifier | Checks |
|---|---|
| `traceability-audit` | **The headline.** For every indexed requirement: implemented + tested → pass. Implemented, no test proving the specific outcome → **GAP**. No implementation found in the delivered tree, regardless of what the docs say → **GAP**. Implementation present but doing something other than what was required → **mismatch**. |
| `verification-audit` | Does the delivered code match what each TRD task actually specified — reading the task's touched files, not trusting `implement.json` or a commit message that claims completion? |
| `validation-audit` | Does the delivered system satisfy the PRD's requirements, independent of how the TRD restated them? A requirement can survive faithfully into the TRD and still not be built. |
| `test-quality-audit` | Samples the tests the traceability check relies on. Distinguishes a test that asserts a specific outcome from one that only proves a call did not throw — "has a test" is gameable, and this catches the gaming. |
| `deterministic` | Citations resolve; nothing violates `stack.md` or `constitution.md`. |

## How traceability decides a requirement is proven — not just claimed

The easy way to fake this check is to report "has a test" whenever a test file merely imports
or exercises the same module. The verifier is instructed against that explicitly:

- It must find the **implementation** by reading the code's behavior, not by matching a
  function name that sounds right.
- It must find a test that asserts the requirement's **outcome** — the return value, the
  error path, the specific rejected input the requirement names — not a test that runs the
  code and checks nothing beyond "did not throw."
- A requirement documented in a design doc and referenced across two review passes is
  **still zero implementation** if grepping `src/` returns zero hits. The verifier is told to
  grep the tree directly and never assume presence from document mentions.
- `test-quality-audit` runs as a second, independent pass over a sample of the tests the
  traceability check would have accepted, specifically hunting for tautological assertions
  (mocking the exact thing under test, asserting the mock was called) and happy-path-only
  coverage that would pass the literal "a test exists" bar while proving little.

Together these mean the check that matters — implemented AND proven — cannot be satisfied by
a decoy test, and cannot be defeated by a document that insists something exists when the tree
says otherwise.

## What it may NOT do

**Findable only**, same discipline as `/audit-trd`. Every finding names a requirement or task
ID, a file, and either what is missing or what contradicts it — checkable in seconds. No
verifier may invent a requirement or strike one on judgment. Zero findings is a legitimate
result — do not manufacture findings to look thorough.

**This command does not write application code or tests.** The reconcile stage may correct
the TRD's `## Could Not Verify` section; it never implements. Writing the code is
implementation work and belongs to `/implement-trd`, with its gates and its review.

### But it DOES close the loop — chaining is the default (2026-09-20, owner)

Reporting a gap and leaving the owner to carry it into the TRD by hand was measured costing
several turns of confusion, with "completion" and "most of the work wasn't done" both true and
neither reconcilable without a human in the middle. Turning a gap into a task is a mechanical
transform and nothing performed it.

**Split the gaps by whether they need a DECISION:**

| gap | meaning | action |
|---|---|---|
| **A task exists in the TRD and was not built** | nothing to decide — the plan already says what to do | write it back to `pending` and chain |
| **A requirement has no task covering it** | someone must decide HOW — that is design | record it, STOP, report it |

Only the first chains. The second is a TRD change, and a command that invents tasks to close
its own findings is manufacturing requirements — the failure `/create-prd` and `/create-trd`
spend most of their length preventing.

For chainable gaps, the command records each as a discovery and runs the fix as part of this
run (steps in "After the workflow returns", below):

```
Skill({ skill: "implement-trd", args: "<trd-path> --reconcile --chained [--publish]" })
```

(`--publish` goes in the args only when this run carried it.)

`--chained` makes the fix run end with one RETURN line instead of its own banner, so this
command owns the run's single banner (`implement-trd.md` §3.7).

`--reconcile` is the right flag, not `--resume`: resume SKIPS anything already marked
success, which is exactly the state a phantom task is in.

**`--report-only` suppresses the chain** when you want the findings without the work.

**Why this does not violate the command-scope rule.** `.claude/rules/autonomy.md` says a
command's authorization does not reach a successor command. It survives because this is
`/audit-build`'s **documented contract**, not a decision the command makes at runtime:
invoking it authorizes the audit and the mechanical repair, the same way invoking
`/implement-trd` authorizes its gates. What the rule forbids is a command *deciding on its
own* to continue — which is precisely why design-level gaps stop rather than chain.

## Rejecting a bad finding is part of the job

Apply what survives; **reject what does not, and name the file that refutes it** — same
discipline `/audit-trd` uses, applied here to code instead of documents. In one measured run
6 of 9 findings from a document audit were wrong because a verifier resolved paths against the
wrong repository; the same failure mode applies here if a verifier reads the wrong project's
tree. Pass `--project <dir>` when the delivered code lives somewhere other than the repo
holding the TRD/PRD.

## `## Could Not Verify` — the section this command owns (jointly with `/audit-trd`)

This command rewrites the TRD's `## Could Not Verify` section with what is true after
checking the **delivered code**: claims confirmed implemented-and-tested are removed, claims
found to be gaps move to the readout (not this section), unchecked claims are kept with a
reason, new coverage gaps are added.

## Execution: the workflow is the orchestrator

**Snapshot the TRD first, on every run including `--report-only`.** The reconcile step edits the
TRD in place, and an edit that removes a heading destroys content; the snapshot lets a
deterministic check undo that:

```
node .claude/lib/audit-rounds.js trd-snapshot '{"trd":"<trd-path>","stateDir":".trd-state/<feature>"}'
```

```
Workflow({ name: "audit-build", args: { trd: "<path>", prd: "<source PRD path or empty>", project: "<dir or empty>", report_only: <true if --report-only was parsed, else false>, trdHash: "<the trdHash, computed as below>", previous: <on a re-audit only: { reportPath, auditedCommit, index, trdHash }>, deferred: <the TRD's deferred list, read as below> } })
```

**`trdHash` covers only the TRD's `## Objectives` and `## Master Task List` sections**, never the
whole file, so promoted rows and a rewritten Could Not Verify section do not defeat requirement-list
reuse. Compute it with this command and pass it on every run, first audits included (it finds the
sections the way the TRD parser does, so a numbered `## 4. Master Task List` counts, and it hashes
the whole file when a TRD has neither section, so such a TRD never hashes the same after an edit):

```
node .claude/lib/audit-rounds.js trd-hash '{"trd":"<trd-path>"}'
```

`report_only` is not decoration. The workflow drafts the readout, and every "chains to
`/implement-trd --reconcile`" line in it is a claim about what happens next. Omit the flag on a
`--report-only` run and the printed readout announces a handoff that was suppressed — the
false-completion signal the destination wording exists to remove.

**`deferred`** is the TRD's deferred-by-design list, `[{id, why}]`: tasks the TRD itself says cannot
complete in a normal run (`/implement-trd` §4.1a sets them aside the same way). Read it with
the TRD parser. Pass the full list to the workflow and its ids to every `audit-rounds.js` call
below (the lib also accepts the full `{id, why}` list):

```
node -e 'const {parseTrd}=require("./.claude/lib/trd-parser");console.log(JSON.stringify(parseTrd(require("fs").readFileSync(process.argv[1],"utf8")).deferred.map(d=>({id:d.id,why:d.why}))))' <trd-path>
```

The audit never builds, schedules or runs a deferred task; a gap only a deferred task covers is
reported as PLANNED, NOT BUILT YET.

The workflow returns a readout, plus `handoff` (the findings the fix run can act on) and `index`
(the requirement list). Print the readout — **as written into the report (next section), not
reworded.** Findings live in script variables and never enter this context, so a large finding
set costs nothing here.

**If the workflow is unavailable**, fall back to running the verifiers as parallel subagents
from this context and reconciling their findings yourself — the checks above are the
contract, the workflow is only the execution vehicle.

## Guarding the TRD edit

**Right after the workflow returns, before writing the report**, run:

```
node .claude/lib/audit-rounds.js trd-guard '{"trd":"<trd-path>","stateDir":".trd-state/<feature>"}'
```

It compares the TRD's headings (fenced examples ignored) with the snapshot. When it prints
`ok:false`, the audit's edit deleted a heading, which destroys content the audit must never hand
on: the TRD has been restored to its pre-audit text (so this run's citation fixes are discarded
too). Still write the report, with a first finding line naming the missing headings. Record no
round, chain nothing, close nothing and do not commit the TRD. End with
`═══ COMMAND STUCK: /audit-build ═══`, `Reason: the audit's TRD edit deleted <headings>; the TRD was restored`,
`Next:   /audit-build <trd-path>` (and `notify-complete.sh` with "stuck"). Under `--chained`, end instead with
`[STATUS: /audit-build] RETURN → STUCK: the audit's TRD edit deleted <headings>; the TRD was restored`, with no
banner and no notify. On `ok:true` carry on.

## Writing the audit report (D1, D2, D12)

**Right after the workflow call above returns** — before printing the readout, and before
any `/implement-trd --reconcile` chain below, on `--report-only` runs too — write
`.trd-state/<feature>/audit-build-report.md` (`<feature>` is the TRD's basename without its
extension), overwriting whatever report was there from a previous run:

```markdown
<the readout's VERDICT: line, copied — the report's first line>

# Audit report: <feature>

- Date: <YYYY-MM-DD>
- Audited commit: <output of `git rev-parse HEAD` (the full id), or "unknown" if it fails>
- TRD: <trd path>
- PRD: <prd path, or "none">
- Findings: <n> · applied: <n> · rejected: <n> · still unverified: <n> · verifiers reporting: <as returned>

<the readout, verbatim as printed below — it opens with the AUDIT-BUILD: header and its VERDICT: line>
```

The workflow's return already carries `findings`, `applied`, `rejected`, `still_unverified`
and `verifiers_reporting` — this header adds only the date and `git rev-parse HEAD`.
The report opens with the VERDICT line so a reader sees the verdict before anything else; the
readout below repeats it. Keep the `- Audited commit:` line and the `VERDICT:` line exactly as
shown: the close record below copies both.

**One text, written once, printed as written.** Settle the readout's final wording — the
`AUDIT-BUILD:` header, the `VERDICT:` line and every finding line — BEFORE writing this file,
then print that same text in the terminal, copied character for character. Do not rephrase,
re-punctuate, shorten or "plain-English" it on the way to the terminal: a printed VERDICT that
differs from the report's first line by so much as a dash is two verdicts, and the owner reads
one while the close record holds the other. If the wording can be clearer, make it clearer in
the text you write here; the terminal then shows the improved text too. The only thing the
printed readout adds is STATE lines about this report itself (where it was written, whether
it was committed, the link) — those come after the write and do not exist in the file. A failed write is one line in
STATE; it never blocks the reconcile chain and never turns the run STUCK.

## After the workflow returns: rounds, the fix run, the close

`audit-rounds.js` (`.claude/lib/audit-rounds.js`) owns whether this run chains a fix, re-audits,
or closes. The decision is its `decide`, never your reading of the findings. Skip every step in
this section except the report and the readout when the run is `--report-only`: nothing is
recorded, handed off or closed.

**0. A stale wake-up does nothing.** The workflow and its background agents re-invoke the
session on completion, so this command schedules no fallback for them; any `ScheduleWakeup` it
does schedule (an external wait only) carries the workflow run id in its prompt. This check is the
backstop for such a wake-up scheduled anyway whose round was already recorded. On ANY re-entry (a wake, a resume), first run
`node .claude/lib/audit-rounds.js stale-wake '{"stateDir":".trd-state/<feature>","runId":"<run id>"}'`.
It matches on the run id alone, never the commit: a new audit at an unchanged commit is not stale.
When it prints `{"stale":true}`, print one line (this audit run already recorded its round) and stop:
no workflow, no report, no banner.
A completion notification from this run's own chained work — the fix run's workflows and agents,
or its end-of-run review — is not a wake-up: it continues this run where it was waiting, and this
check does not apply to it.

**1. Count.** Tally the whole `handoff` in one call:
`node .claude/lib/audit-rounds.js tally '{"handoff":<the workflow's handoff array>,"deferred":[<the deferred ids>],"index":<the workflow's returned index>,"coverage":<the coverage figure, below>}'` returns
`{ defects, testGaps, uncovered, notes, deferred }`. **Coverage figure.** An item with `kind: "coverage-objective"` (a target such as "unit coverage >= 80%", which no task covers) is met when the phase gate's measured coverage reaches its `target`, otherwise it counts as a test gap. Pass `"coverage"` as the latest unit and integration coverage percent the phase gate reported in this feature's run (the "unit/integration coverage %" in its output, read from the run's gate result or `implement.json`): `{"unit":<n>,"integration":<n>}`, or `{"measured":<n>}` for one figure; an item with `scope` "unit" or "integration" is judged against that kind, any other against `measured`. **No recorded figure means omit `coverage`**: each coverage objective then counts as a test gap, never as met and never as uncovered. `decide` takes the counts `tally` returned, so it needs no `coverage`.

An item with `covered: false` counts only as
uncovered, never as a defect or test gap. A citation fix is a `note`; a gap only a deferred task
covers is `deferred`. Neither counts toward a defect or test gap. (`classify '{"action":"<action>","check":"<check>","id":"<id>","deferred":[<the deferred ids>],"index":<the workflow's returned index>}'` gives one
item's class — `defect`, `test-gap`, `note`, `deferred` or `other` — for step 3.)

**2. Record and decide.** Record the round (skipped on `--report-only`):
`node .claude/lib/audit-rounds.js record '{"stateDir":".trd-state/<feature>","round":{"round":<n>,"runId":"<run id>","auditedCommit":"<the report header's commit>","trdHash":"<the trdHash above>","verdict":"<verdict>","defects":<n>,"testGaps":<n>,"uncovered":<n>,"notes":<n>,"deferred":<n>,"ts":"<ISO time>"}}'`,
then write the workflow's returned `index` to `.trd-state/<feature>/audit-index.json`
(overwritten each round). Then run `node .claude/lib/audit-rounds.js decide '{"stateDir":".trd-state/<feature>","verdict":"<verdict>","defects":<n>,"testGaps":<n>,"uncovered":<n>,"reportOnly":false,"deferred":[<the deferred ids>],"index":<the workflow's returned index>}'`;
it returns `{ chain, reaudit, close, capReached, caveats }`. `round` is the number of rounds `readRounds` returns
since the last close, counting this one (it folds the lines of one run id into one round, so a deferred-close line adds none). The cap is two re-audits after defects, so at most three
audits (a first audit and two re-audits).

**3. Chain the fix.** When `chain` is true, record each COVERED handoff item whose class is
`defect` or `test-gap` as a discovery, classifying each item with `classify` (passing the deferred
ids and the `index`) so a deferred task never reaches the fix run. A `note` (a fixed citation), a
`deferred` item or an `other` item (a question for the owner) is reported, never turned into a
build task:
`require("./.claude/lib/discovered").record(".trd-state/<feature>", { kind: "gap", foundBy: "audit-build", blocksFeature: true, phase: 1, summary: "[<class>] <item summary>", evidence: "<item evidence>" })`,
then run `Skill({ skill: "implement-trd", args: "<trd-path> --reconcile --chained [--publish]" })` (add `--publish` only when this run carried it). The fix
run ends with a `[STATUS: /implement-trd] RETURN →` line; anything it reports as not built is a
caveat. **Uncovered items (`covered: false`) are never recorded for the fix run or chained.**
They are reported for design, and the feature stays open.

**4. Close, or re-audit.**
- `close` true: after the chained run's RETURN line, first run the waived-defect gate:
  `node .claude/lib/waived-defects.js gate --state-dir .trd-state/<feature> --stack "$(node .claude/lib/owner-rules.js path stack.md)" --closed-by audit`
  (the same step 0 as `/close-feature`'s close step, including filing Linear and Jira rows through
  their skills and `record-filed` before reading `ok`; the owner's 2026-11-12 rule plus the project's opt-in to
  `must-pass only` is the authority, so filing needs no `ship.md` step and no `autonomy.md`
  sentence). STATE lists each filed issue URL with its criterion. When its `ok` is false the
  feature does not close: write no close record (a re-audit removes an existing `closed.json`
  rather than rewriting it), open no PR, skip the chain-to-close steps below, and still write
  the records ref, the report and the round record as for any audit. End `COMMAND STUCK` with
  `Reason:` naming each row in `failed` (its criterion, from `summary`, and its `error`) and a
  `Next:` that names BOTH ways out on every refusal, whatever the tracker (GitHub, Linear or
  Jira) and whatever the error: fix the tracker (or `## Issue Tracker` in `stack.md`), **or**
  file each row's issue by hand (label `defect`) and run `record-filed` for it
  (`node .claude/lib/waived-defects.js record-filed --state-dir .trd-state/<feature> --ref <ref> --url <url>`;
  a row whose `url` is already in `failed` needs only `record-filed` with that URL); then
  `/audit-build docs/TRD/<feature>.md`, which runs the gate again. Never omit the by-hand
  `record-filed` way out because the tracker is GitHub. Never NEXT `/close-feature` here. When `ok` is true, perform `/close-feature`'s "The close step"
  (`.claude/commands/close-feature.md`) with `"closedBy": "audit"`, `"note": null` and
  `"audit": { "verdict": "<the VERDICT line>", "report": ".trd-state/<feature>/audit-build-report.md", "auditedCommit": "<the header's value>", "anchorCommit": <below> }`
  (`anchorCommit` goes inside `audit`, never at the top level: `custody.js` reads only
  `audit.anchorCommit`), except that its step 0 (the gate, which already ran above with `--closed-by audit`) and its step 4 (the records write) are skipped here: the one write below carries it. Then commit the TRD (if needed), publish, write the records and open the PR as
  below, and print the run's single banner. Add every caveat `decide` returned, and anything
  the fix run did not finish, to the readout. A feature that is already closed (a re-audit)
  gets its `closed.json` rewritten with this run's audit fields.
  `anchorCommit` is the commit a later `/ship-build` starts its custody check from, so work this
  audit's own fix run committed is not re-proved. Set it to the full output of `git rev-parse HEAD`
  only when this round chained a fix run in step 3, its `[STATUS: /implement-trd] RETURN →` line
  is not `RETURN → STUCK`, and `decide` returned `close` true. Take the head only once the fix run
  is completely done: wait for its end-of-run review result (`implement-trd.md` §7.2) and for the
  `fix(<feature>): end-of-run review edits` commit it makes, because under `--chained` that review
  can still be running after the RETURN line. If the review's `[review-pending]` row for this fix
  run is still unresolved when the close is written, write `null`. Waiting may span turns:
  the review's completion re-invokes this session, and that re-entry continues this run (step 0's
  stale-wake check does not apply to it). In every other close (no fix run
  chained, a STUCK return) write `"anchorCommit": null`. `auditedCommit` stays the report header's
  value either way.

  **Under `--chained --defer-close` the close above is not performed, only recorded.** The gate,
  the close step, the unsynced-boards check and the PR do not run. Once the fix run is completely
  done (the `anchorCommit` wait above), run `trd-hash`, append the deferred-close line
  (`closeDeferred: true`, with a `close` object) through `record`, and carry on to the TRD commit,
  the publish and the one records write. "Caller-only modes", below, gives the line and the RETURN.
- `reaudit` true: the feature stays open and NEXT is `/audit-build` (the next round passes
  `previous` and `trdHash`, below). The report is written to the records ref below; no close record, no PR.
- `capReached` true: **the feature stays open. It never closes with a caveat while a defect is
  open.** The defects still went to the fix run (step 3), but they are not re-audited. The report goes to
  the records ref below; no close record, no PR. The readout names each open defect, and NEXT is the owner's
  call, not another audit: `/close-feature docs/TRD/<feature>.md` once satisfied. Never NEXT
  `/audit-build` here.
- Neither (uncovered items, or `do not proceed` with no defects — any test gaps are still
  chained): the feature stays open;
  say so in STATE, and NEXT is the design work the readout names.

**Before a re-audit, choose its scope.** Read `.claude/contracts/rerun-scope.md` (`rerun-scope`):
the anchor is the `auditedCommit` of the last passing round, so
`node .claude/lib/rerun-scope.js changed --anchor <auditedCommit>` lists what changed since.
Only run records, docs outside the audited TRD and PRD, or framework files changed: scope `none`,
the earlier verdict stands and the workflow is not dispatched. A narrow readable change: `targeted`,
which is what `previous` below already asks of the verifiers. Wide, shared or unreadable: `full`,
so omit `previous` and resample. When unsure, ask once with your default; under `--report-only`
or any chained call, stop with `COMMAND STUCK` carrying the question and the default (under `--chained`, `[STATUS: /audit-build] RETURN → STUCK: <the question>; default: <the default>`). DECISIONS
carries the contract's one-line `Rerun scope:` statement.

**On a re-audit** (the ledger already has a round), pass the workflow `previous`:
`{ reportPath: ".trd-state/<feature>/audit-build-report.md", auditedCommit, index, trdHash }`,
taking `auditedCommit` and `trdHash` from the last ledger round and `index` from
`.trd-state/<feature>/audit-index.json`, along with `trdHash` for the TRD as it is now. When the
hashes match the workflow reuses the index. **A re-audit does not resample.** Every verifier checks
only whether the previous round's defects are fixed and the files changed since that audited commit.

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

**Publish it** (`.claude/contracts/command-completion.md` "Artifact links"; same publish-and-remember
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

## Caller-only modes: `--chained --defer-close` and `--chained --close-deferred`

For callers only (see "Parse the caller-only modes" above). Under `--chained` the run ends with
exactly one `[STATUS: /audit-build] RETURN → …` line, the same shape `/implement-trd --chained`
uses, and it is the only terminator of either mode. **Print it, every time, as its own line of your reply text.**
A caller reaches these modes through a `Skill` call, which runs this command inline, in the caller's own session and turn:
no tool result carries the line back, so it exists only if you write it out. Print it once this
command's last step is done and before you go back to any of the caller's steps (its
`implement.json` write, its next stage). A caller recording the outcome in its own state file
does not replace the line, and neither does a readout, a STATE line or a summary of the run. Every exit that ends `COMMAND STUCK` standalone
ends `RETURN → STUCK: <why>` instead (the No TRD, `trd-guard`, gate-refusal and rerun-scope
exits). `--report-only` with either mode wins: nothing is recorded, deferred or closed.

```
[STATUS: /audit-build] RETURN → passed, close deferred
[STATUS: /audit-build] RETURN → re-audit needed
[STATUS: /audit-build] RETURN → cap reached
[STATUS: /audit-build] RETURN → open: <why>
[STATUS: /audit-build] RETURN → STUCK: <why>
[STATUS: /audit-build] RETURN → closed; PR <opened|updated|skipped|failed>: <url or reason>
[STATUS: /audit-build] RETURN → nothing to close
[STATUS: /audit-build] RETURN → stale: the TRD changed since the audit
[STATUS: /audit-build] RETURN → STUCK: close refused: <rows>
```

### `--chained --defer-close`

Every step as today through the report, `trd-guard`, the round record, `audit-index.json`,
`decide`, the fix-run chain, the TRD citation commit, the publish and `artifacts.js record`;
step 0's stale-wake check and the wait for the fix run's review apply exactly as they do
standalone. The readout is not printed; lines a caller must carry (filed issue URLs, caveats) are
printed above the RETURN line. When the audit workflow was unavailable (the subagent fallback) and
the round has no run id, record the round with `runId: "fallback-<the round's ts>"` so the
deferred-close line can name it. A re-audit whose rerun scope is `none` takes the `close` true
path: the earlier passing verdict stands and the close is deferred, not performed. No workflow
runs and there is no workflow run id, so first record this run's round through `record` (`runId:
"none-<the round's ts>"`, never an earlier round's id, the last passing round's
`verdict`, `auditedCommit` and `trdHash`, every count 0): the deferred-close line must have a round of
its run id to fold into, or `pending-close` reads it as a round with no verdict and reports an `error`.

Where step 4's `close` is true, the run skips the waived-defect gate, the close step, the
unsynced-boards check and the pull request. Instead, run `audit-rounds.js trd-hash` after the fix
run's RETURN line and the `anchorCommit` wait (the fix run may have promoted rows into the TRD, so
the round's earlier hash would read stale), and append the deferred-close line through `record`:

```
node .claude/lib/audit-rounds.js record '{"stateDir":".trd-state/<feature>","round":{"runId":"<this round's run id>","closeDeferred":true,"close":{"trdHash":"<trd-hash now>","anchorCommit":<step 4's rule: full commit id or null>,"report":".trd-state/<feature>/audit-build-report.md","caveats":[<each caveat decide returned, and anything the fix run did not finish>]},"ts":"<ISO time>"}}'
```

The round line from step 2 already carries `verdict` and `auditedCommit`, so this line does not
repeat them. Then the TRD commit, the publish and `artifacts.js record` as today, then "Write the
records, once, last", then end:

- `close` true: `RETURN → passed, close deferred`.
- `reaudit` true: `RETURN → re-audit needed`.
- `capReached` true: `RETURN → cap reached`.
- Neither (uncovered items, or `do not proceed` with no defects): `RETURN → open: <why>`.
- Any exit that is STUCK standalone: `RETURN → STUCK: <why>`.

### `--chained --close-deferred`

Performs the close an earlier `--defer-close` recorded. No workflow is dispatched, no verifier
runs and no round is recorded. Read `implement.json`'s `audit.runId`, then:

```
node .claude/lib/audit-rounds.js pending-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'
```

1. `pending` is null (no pending round, a later round, a closed feature, another audit's run id
   via `mismatch`, or an `error`): end `RETURN → nothing to close`, writing nothing. Print an
   `error` (and a `mismatch` run id) on the line above the RETURN, so the caller can name it.
2. Run `audit-rounds.js trd-hash`; when it differs from the line's `close.trdHash`, close nothing,
   write nothing and end `RETURN → stale: the TRD changed since the audit`.
3. Otherwise run step 4's `close` true branch from the round's `verdict` and `auditedCommit` and
   the line's `close.report` and `close.caveats`: the waived-defect gate with `--closed-by audit`
   (a refusal writes no close record, opens no PR, appends nothing to the ledger, consumes nothing and ends
   `RETURN → STUCK: close refused: <each failed row's criterion and error>`), then the close step with
   `closedBy: "audit"` (its step 0 and step 4 skipped, as step 4 already says). With `--verified`
   (verification proved every commit up to the head), `audit.anchorCommit` is the full output of
   `git rev-parse HEAD` at close time; without it, the line's `close.anchorCommit`. Once `closed.json` is written,
   consume the deferred round so the close stays spent even if `closed.json` is later deleted to reopen the feature:
   `node .claude/lib/audit-rounds.js consume-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'`
   (it appends a fold line to the ledger, adds no round). Then the unsynced-boards
   check and the PR with `pull-request.js ensure`, as above.
4. Skip the TRD commit and the publish (the `--defer-close` run made them) and "Write the records,
   once, last": the caller makes the one records write, and it carries `closed.json`. End
   `RETURN → closed; PR <opened|updated|skipped|failed>: <url or reason>`, printing the close
   record, the unsynced-board steps and caveats above it.

## Readout


**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.
Any section may be "none". The command-specific content below fills those sections; it does
not replace them.

A VERDICT line comes first, immediately after the `AUDIT-BUILD:`/`PRD:` header and before any
heading below — about the DELIVERED CODE, not about fixing anything (this command writes no
application code or tests). One of exactly three forms, with every caveat or blocker named
inline, never merely counted:

```
VERDICT: safe to proceed — every requirement is implemented and tested
VERDICT: proceed with these caveats: <named>
VERDICT: do not proceed until <named>
```

The printed VERDICT line is the report's first line, character for character (see "One text,
written once, printed as written", above) — the `safe to proceed` form is printed exactly as
shown, em dash included, never re-worded into a sentence of your own.

Every line names the ACTION, not the classification — and, for a gap, WHERE IT GOES NEXT.
This command applies almost none of these findings itself (see "But it DOES close the loop",
above); naming the destination is how the reader knows what still has to happen. Use these
headings, omitting empty ones:

```
AUDIT-BUILD: <trd path>    PRD: <path>

VERDICT: <one of the three forms above>

  TRACEABILITY GAPS — implemented, no test proving it. A covering task exists in the TRD:
    chains to /implement-trd --reconcile. No task covers the requirement: recorded and
    reported here, not closed.
  MISSING IMPLEMENTATION — required, never built. Same split: a covering task exists ->
    chains to /implement-trd --reconcile; no covering task -> reported, not closed.
  MISMATCH — built, but does something other than what was required. The task that produced
    it exists in the TRD, so this always chains to /implement-trd --reconcile.
  UNTESTED-IN-PRACTICE — a test exists but does not prove the requirement
  PLANNED, NOT BUILT YET — a gap whose only covering task is deferred by the TRD. Names the
    task and the TRD's reason. Not a defect; the audit does not build it.
  FIXED THE CITATION — a referenced ID, path, line number or descriptive sentence anywhere in
    the TRD was wrong and was corrected in place (descriptive text only; never what an
    objective, acceptance criterion or task requires). A note, not a defect.
  REJECTED THESE FINDINGS — and the file that refutes each
  NO ACTION — implemented, tested, sourced
```

`--report-only` (parsed above, before any of this) suppresses every `/implement-trd
--reconcile` handoff named in the block above — the findings still print under these
headings, nothing chains. **Say so on the line**: a gap whose chain was suppressed reads
"work for `/implement-trd --reconcile`, not handed off on this run", never "chains to". That
is why `report_only` is passed to the workflow, which drafts the readout.

One screen. If there are 40 clean requirements, print the count as one line, not forty.

**Name the round and the reason.** STATE says which round this was ("round 2 of at most 3") and
why the feature closes or is re-audited (for example "defects found, so one more audit;
re-audits used: 1 of 2", or "only test gaps, fixed and closed"). When `capReached`, STATE says the
feature stays open, ISSUES names each open defect and says its fix was not re-audited, and nothing
says the feature closes with a caveat.

**NEXT.** When `capReached` is true: a line saying the feature stays open and closing it is your
call once you are satisfied, then `/close-feature docs/TRD/<feature>.md` alone in its fenced block;
never `/audit-build`. When `reaudit` is true: `/audit-build <trd>` alone in its fenced block. When the audit closed the feature: first a step saying to ship it, then `/ship-build docs/TRD/<feature>.md` alone in its fenced block (this command never runs it). Then, when a PR is open (`action` `opened` or
`updated`): a line saying to merge the PR once you have reviewed it, naming it by number and URL
(merging stays yours), in words, no command. Closed on a feature branch with no PR: a line saying to open a PR for the branch.
Closed on the default branch: no commit step for the records (they are on the records ref). **Unsynced boards.** After `closed.json` is written, run `node .claude/lib/design-map.js unsynced --all --trd <trd-path>` (JSON `[{ design, id, trd }]`). For each design it lists, add one numbered step per design. Where `.claude/rules/ship.md` lists `sync-design`, that step is a line naming that design's boards and saying they sync after the merge, naming no `/sync-design` and carrying no fenced block. Otherwise it is a line naming that design's boards and saying to check them against the build with `/sync-design` now, or once the PR has merged, then `/sync-design <slug> --trd <trd-path>` alone in its fenced block. With none, say nothing about syncing. A failing check is one ISSUES line, never STUCK. It is named, never chained: this command never runs `/sync-design` (a separate command, the owner's call). On `do not proceed` with nothing chained: the design work the
readout names.

---

## Output discipline (see `.claude/rules/command-status.md`)

**Under `--chained` (either mode), emit no banner, run no programmatic completion notify and send no PushNotification:** the run ends with its one `RETURN →` line, printed as its own line of text even when the run is inline in its caller's turn (see "Caller-only modes"), and its caller's banner ends the run. Everything below is the standalone form.

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /audit-build ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /audit-build ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "audit-build" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`. The bracket-guard makes this a no-op when not configured.


---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner.
**Do NOT pause mid-flow to ask the user to confirm decisions, review artifacts, verify
checkpoints, or defer to stakeholders.** The user already authorized the run by invoking
the command; do not ask them to authorize it again, in pieces.

`AskUserQuestion` is permitted ONLY in these four cases:

1. **Genuine requirement ambiguity** — the PRD/TRD/stack.md is silent on a decision
   that MUST be made, AND no reasonable default exists from documented constraints.
   *Try a default first; ask only if none fits.*
2. **Missing information that cannot be derived** — a value not in the codebase, env,
   config, or anywhere derivable (a user-specific URL, API key not in env, etc.).
3. **Truly irreversible destructive operations** — `--reset-state` with progress,
   `git push --force`, deleting user-authored files. Routine state mutations do NOT
   qualify.
4. **STUCK conditions** — retry exhaustion after the documented mitigations have run.

Outside these four cases: **decide based on documented constraints, document the
rationale in the artifact, and proceed.** The user iterates via `/refine-prd`,
`/refine-trd`, or `/implement-trd --resume` — not via mid-loop confirmation prompts.

Forbidden patterns:
- "Should I proceed to phase N+1?" → no — emit PHASE banner, proceed.
- "Please review this artifact before I continue." → no — finish the artifact, emit
  COMMAND COMPLETE.
- "Multiple approaches possible; which do you prefer?" → pick the best fit, document
  why, mention alternatives in the artifact if useful.
- "Should I check with product/legal/stakeholders?" → no — decide based on documented
  goals; the user can correct via /refine-*.
- "Checkpoint reached. Continue?" → continue. Always.
- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- "Given the previous step went cleanly, do you want me to pause and review?" → self-defeating: you just acknowledged there's nothing to address. PROCEED.

### Autonomy is the default, not a mode

The COMMAND COMPLETE banner is the first and only return of control. A STUCK condition after
retry exhaustion is the one thing that stops a run early. Everything in the table above is
forbidden unconditionally — there is no flag that turns this on, and none that turns it off.
