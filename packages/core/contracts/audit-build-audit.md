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
in "After the workflow returns" (the lib also accepts the full `{id, why}` list):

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

