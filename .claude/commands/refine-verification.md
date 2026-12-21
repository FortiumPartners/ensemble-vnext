---
name: refine-verification
description: Pipeline bridge between a functional-verification run that fell short and the next /verify-build. Reads the latest verification report and writes verification-plan.md, the only place any command writes it; --auto answers open items with an agent instead of asking.
version: 1.0.0
argument-hint: "[feature-or-trd] [--auto]"
# MODEL-INVOCABLE as of 2026-10-21, owner-requested ("verify and audit steps need to be model
# invocable"), the same change /plan received on 2026-09-26. The flag guarded one thing,
# accidental selection by description match, and the remedy is now in the description: it
# opens on the MECHANISM (where the command sits and what it runs) rather than echoing how a
# user phrases the task. Scope authorization is unchanged and stays autonomy.md's: a command
# runs to its own banner, and a Skill() call by an agent that has decided to run it is a
# different act from a description match.
category: verification
---

Plan a verification round: read the latest functional-verification report, work out
`verification-plan.md`'s six sections from that evidence, ask the owner only what the
evidence cannot settle, and write the plan. It is the only place any command writes
`verification-plan.md`, and the only step between a verification run that fell short and the
next one.

## User Input

```text
$ARGUMENTS
```

If no path or feature is given, resolve from `.trd-state/current.json`'s `trd`. Either a
feature slug (`.trd-state/<feature>/`) or a TRD path resolves to the same feature; the feature
slug is the TRD basename, exactly as `/verify-build` resolves it.

## Modes

`/refine-verification` exists to get judgment a verification run could not supply on its own
into a plan the next `--fix` round can execute. Most of that plan follows directly from the
diagnosis, the TRD and `.claude/rules/verification.md` — asking about those would be a
checkpoint, not a decision. The mode controls only who answers the small remainder.

| Mode | Who answers | When |
|---|---|---|
| **Interactive** (default) | **You.** Each open item is put to you with `AskUserQuestion`, one at a time, shown with its evidence. | A human is available. Your judgment is the point. |
| **`--auto`** | One `product-manager` subagent answers every open item. | Unattended runs — the loop between `/implement-trd` and `/verify-build` needs to close with nobody watching. |

**The autonomy exemption is conditional on mode, not on command name** (`autonomy.md`).
Interactive mode's purpose is to ask. `--auto` obeys autonomy discipline like any other
command and asks nothing.

### Putting a question to the owner

**Every question states a recommendation.** Each question in an `AskUserQuestion` call marks
one option "(Recommended)", lists it first, and gives a one-line reason for it in that
option's description (a multi-select batch of findings marks each finding instead, below).
When no option is better than the others (the evidence supports each reading equally, or the
choice is purely the owner's preference), say so plainly in the question text, and say why,
rather than marking one at random.

**Base the recommendation on what this command already does, not on taste.** For an open
question, recommend the author's recorded assumption, or the default this command names for
it, unless evidence you can cite says otherwise. For a finding, recommend what the
non-interactive mode would do with it. Where that mode would stop rather than decide (a
contradiction it reports as STUCK), or does nothing with the finding, there is no
recommendation to borrow: say so, as above. A recommendation is held to the same sourcing as a
finding: cite what supports it, never judgment alone.

**In a multi-select batch of findings, the rule applies to each finding.** Mark
"(Recommended)" on every finding you recommend applying and list those first. A question
holds at most four options, so put at most four findings in one question, group them by
action, and split a larger batch across questions (up to four per call). A question also needs
at least two options, so ask a finding left alone in its group as its own apply-or-skip
question. The option's label carries a short plain name and the id. Its description carries
what the finding is, what applying it changes, and why you do or do not recommend it.

**Explain each item in plain words, never by its id alone.** Write "the uptime target nothing
in the source asks for (NFR-3)", not "NFR-3". The owner has to be able to decide from the
question alone, without opening the artifact.

This is the owner's rule (2026-11-04): "refine commands need to clearly state if there's a
recommended path!" It exists because a batch of findings sent with no recommendations cost a
second round of questions.

---

## Inputs

First restore the feature's records if this worktree lacks them:

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as today. A `failed` outcome is one ISSUES line, "records ref could not be fetched".

**Then check the feature's verification run limit, in both modes, before anything below is
read.** This is the first step after the records are restored: it comes before Derive, before
`**Next run scope**` is computed and, under `--auto`, before the `product-manager` agent is
spawned, so a declined run spends no agent. It asks nothing in either mode.

```bash
node .claude/lib/verification-runs.js check --state-dir .trd-state/<feature>
```

The CLI prints one JSON object. `allowed: true` (or `continuing: true`): carry on to the
table below. `allowed: false` is a refusal, not an error (exit 0): the feature has used its
runs (`ensemble.verificationRunLimit`, default 2), and a plan would only set up a run that
will not start. **Decline, and write no `verification-plan.md`:**

1. Render the request: `node .claude/lib/verification-runs.js request --state-dir .trd-state/<feature> --command /refine-verification`. It writes `.trd-state/<feature>/ruling-request.md` and prints its path; the framework writes it, this command never words it.
2. Record it: `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind ruling-request --path .trd-state/<feature>/ruling-request.md --command /refine-verification --url "<returned URL>"`, passing `--url` only when step 3 returned one (on `publish: off`, `--url ""`). A failed record is one ISSUES line, never a second STUCK.
3. Ask `node .claude/lib/artifacts.js publish --kind ruling-request` (add `--requested` when this run carried `--publish`); a resolver error reads as off, plus one ISSUES line. On `publish: on`, publish the FILE `ruling-request.md` as an artifact (`Artifact({ file_path, icon: "document", description, url })`), passing the stored URL from `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind ruling-request` as `url:` when there is one. A failed publish is one line and never blocks the banner. This concerns the ruling request only: the plan is still never published.
4. Write the records ref once, as in the Readout, with `--step "run limit declined"`.
5. End `═══ COMMAND STUCK: /refine-verification ═══` with `Reason: verification run limit reached (<n> of <limit> runs)` and `Next:` the path of `ruling-request.md` (and its link), where the owner picks ship, fix one named thing, or drop. Then `notify-complete.sh "refine-verification" "stuck" "<reason>"`.

**The limit wins over the `satisfied` sentence below.** At the limit the run is declined
whatever the latest outcome was, a `satisfied` run included; the request then says nothing is
open. The sentence below applies only to a feature still under its limit.

| Input | Where it comes from | Required / optional |
|---|---|---|
| Latest verification report, with its Diagnosis block (a `setup-failure` report has none; its `**Setup**:` lines are the diagnosis) | `.trd-state/<feature>/verification-report.md` | required |
| Verification state file | `.trd-state/<feature>/verification-state.json` | required |
| Discovery ledger | `.trd-state/<feature>/discovered.jsonl` — including any `verification.md` need a prior `--fix` run recorded | required |
| Existing plan, if any | `.trd-state/<feature>/verification-plan.md` | optional — revise rather than start over when present |
| PRD and TRD | `docs/PRD/<feature>.md`, `docs/TRD/<feature>.md` | required — rulings are written into one of these |
| `.claude/rules/verification.md` and `.claude/verification-notes.md` | project root | required — environments, resource capacity, instance-naming notes |
| The framework skill list | `.claude/skills/framework-skills.txt` (falling back to `packages/skills/framework-skills.txt` in this checkout) | required — extra checks are restricted to `check`-role rows |

This command does not apply to a run that ended `satisfied` with nothing open. A `satisfied`
run that carries definition problems (an entry with `settled: 'definition-problem'`) is not
"nothing open": it applies, and those criteria go under Owner rulings. It never
diagnoses on its own initiative — the diagnosis it reads was already written by the
functional-verification loop; this command's job starts after that.

---

## Derive (both modes)

**1. Diagnose, in plain words.** **When the outcome is `setup-failure`, lead with "the
environment, not the code" (D13):** the report has no Diagnosis line, so its `**Setup**:`
lines are the diagnosis — name each problem and its fix, and say the software was not
checked. Every criterion that run left open is `never-exercised`; none is a Blocker (nothing
failed) and none is Accepted as not verifiable (that rule takes only kind `not-checkable-here`, or,
when `kind` is absent, causes `environment-unreachable` and `capability-absent`). The plan says they are re-verified by the next `/verify-build`, and
NEXT also tells the owner to fix the environment first. Otherwise: the outcome and proven/total. When the TRD marks must-pass
objectives, name first every unproven must-pass criterion, each with its statement in plain
words (never an id alone), and every must-pass objective no criterion covers. Then the causes
by name and count — "9 open on evidence missing, 3 on judged failed", never a bare cause
identifier.

**2. Work out every section of `verification-plan.md` from the evidence, without asking:**

- **Blockers** — one task-sized change per gap of kind `build-defect` the diagnosis
  confirms (when `kind` is absent, per `judged-failed` or `not-built` gap). A criterion with
  `settled: 'definition-problem'` is never a Blocker. A criterion carrying `awaiting` (its cause was
  fixed through the cause's representative and it has not been re-checked yet) is
  `kind: 'build-defect'` but is neither a Blocker nor a ruling: list it as "awaiting re-check"
  (D21), and leave it out of the Slices. **Read the kind this way:** a non-null
  `kindOf(cause)` wins over a disagreeing stored `kind`; where `kindOf(cause)` is null the
  stored `kind` stands; a `not_met` entry with neither reads as `build-defect`; order them via each row's `After` column. A confirmed gap is built — that is what
  `--fix` is for.
- **Slices** — the open, buildable criteria grouped by the resource or surface they need,
  scarcest resource first (`verification.md` §1a); a criterion with no group is its own slice.
- **Accepted as not verifiable** — every criterion of kind `not-checkable-here` (when `kind` is
  absent, whose cause is `environment-unreachable` or `capability-absent`) (never buildable; a `never-exercised` criterion left open by a
  `setup-failure` is neither), with the diagnosis's reason, and any criterion the TRD
  already assigns to a later or production-only task. **Never a must-pass criterion** (one whose
  `Must pass` cell in the success definition names an objective — the ids the report's
  `**Must pass**:` line lists; criterion ids are not objective ids, so never look for them in
  the TRD's Objectives table): accepting it would let the next `/verify-build`
  find it not verifiable again and block again, with no owner decision on record. It goes under
  Owner rulings instead.
- **Owner rulings** — a criterion that contradicts a decision already written in the PRD or TRD
  is aligned with that decision and recorded here as a ruling, citing it. That is not a
  question: the owner made the call when they approved the document.
  A criterion with `settled: 'definition-problem'` (an evidence gap that stayed an evidence
  gap after its one re-capture) is also an owner ruling, recorded as a definition problem: the
  criterion asks for evidence the build does not produce, so the ruling changes the criterion
  or the build's outputs. Under `--auto`, record it as an `OWNER-CALL` row marked
  `decided by: agent (--auto)`. An evidence gap without that marker (a `never-exercised`
  criterion left open by a `setup-failure`) stays neither Blocker nor ruling.
  A must-pass criterion of kind `not-checkable-here` (or, when `kind` is absent, whose cause is `environment-unreachable` or `capability-absent`) is also
  an owner ruling, never an acceptance. Interactive, ask the owner, following **Putting a
  question to the owner**, above; under `--auto`, record it as an `OWNER-CALL` row marked
  `decided by: agent (--auto)`. Either way the ruling names the three ways out:
  declare an environment that reaches it (via `/verification-setup`, since
  `verification.md` is owner-governed); declare an off-host proof (a CI workflow file and job,
  `<workflow file>#<job name>`) on every must-pass objective the criterion's `Must pass` cell
  names, in the TRD's Objectives table; or remove the must-pass marking from the TRD's
  Objectives table. Interactive, when the owner chooses the off-host proof and names the job,
  write it into those TRD Objectives rows only (adding the `Off-host proof` column if absent),
  with a dated changelog line, and name the TRD under `Written into`; the success definition is
  not written. Under `--auto` the ruling is only recorded: never write, edit or remove an
  `Off-host proof` cell.
- **Extra checks** — only `check`-role rows from the framework skill list that fit a gap the
  diagnosis shows; `none` when none do.
- **Stop rule** — `max-rounds: 3` and `stop-when-closed-below: 1`, unless an existing plan or a
  prior owner ruling says otherwise.

## Open items

**3. What is left to ask** — everything the Derive step could not settle from evidence:

- a criterion whose meaning must change and no PRD/TRD decision settles how (a scope or
  acceptance call only the owner can make);
- a gap the evidence cannot classify (buildable or not, real or a harness artefact);
- something the run needs that only the owner has — an account, access, an approval for a data
  change — named by where it lives, never its value.

"Should we fix the confirmed gaps?", "what order?", "how many rounds?", "accept these?" and
"write the plan?" are not on this list. **If nothing is left, ask nothing.**

### Interactive

One **`AskUserQuestion`** per open item, each shown with what the check saw, the criterion's
own text, the attempts made so far, and the cause. Give a real option, not a blank prompt — a
recommended default is always one keystroke away. Batch related items into one call where the
tool allows it. Follow **Putting a question to the owner**, above.

If the ledger carries a `verification.md` need recorded by a prior `--fix` run, name it in the
diagnosis and point the owner at `/verification-setup`, which owns changing that file — this
command proposes nothing for it and writes nothing to it (see Never).

### `--auto`

**`--auto` closes every open item. It asks nothing and it leaves nothing open.**

Spawn **one `product-manager` subagent**. Give it the diagnosis, the open items, the PRD, the
TRD, `.claude/rules/verification.md` and the codebase. Every answer carries one of the same
three verdicts `/refine-trd --auto` uses:

| Verdict | Meaning |
|---|---|
| **answered** | Evidence settles it. Cite the file, line, or document. |
| **default** | No evidence, but one choice is clearly conventional here. Say why, and that it is a default. |
| **OWNER-CALL** | Genuinely the owner's to make. **Decide it anyway**, on the owner's behalf, and make the decision maximally reviewable: the question unchanged, the decision taken, the reasoning, and an explicit marker that this was the owner's call taken in their absence. |

**Access only the owner has is never guessed.** An item asking for a credential, an account,
or an approval the agent has no way to supply is marked not verifiable, and the need is named
in the readout's ISSUES for the owner to take to `/verification-setup` — the same way the
interactive path names one in its diagnosis. Nothing is recorded or written for it (see Never),
**except for a must-pass criterion**: that is recorded as an `OWNER-CALL` ruling (decided by:
agent (--auto)) naming the three ways out, as under Owner rulings above, never marked not
verifiable alone. Declaring an off-host proof is the owner's: `--auto` never writes, edits or
removes an `Off-host proof` cell.

---

## Writes

- **Except at the run limit** (see Inputs): no `verification-plan.md` is written, and the PRD
  and TRD are not touched. The decline's only writes are `.trd-state/<feature>/ruling-request.md`
  (through `verification-runs.js request`), its `artifacts.json` entry and the records ref.

- `.trd-state/<feature>/verification-plan.md`, in exactly this shape and these section names
  (`## Blockers`, `## Slices`, `## Owner rulings`, `## Accepted as not verifiable`,
  `## Extra checks`, `## Stop rule`) — written once the open items are answered, or straight
  away when there were none. Any section with nothing in it is written as `none`, not omitted.
  `**Agreed with**` says which items the owner (or the `--auto` agent) answered, or "derived
  from the evidence; no open items".

  `**Next run scope**` names the rerun scope the next `/verify-build` should take, chosen by
  `.claude/contracts/rerun-scope.md` (`rerun-scope`): read the change since the last satisfied
  report with `node .claude/lib/rerun-scope.js changed --anchor <anchor>`, then write `none`,
  `targeted` (naming the criteria and files) or `full`, with the reason. Quality floor: every
  open criterion and every criterion the planned blockers' files can reach stays in scope. When
  unsure, ask once with a default (interactive); under `--auto` write the default and say so in
  DECISIONS, since a plan is the PM's to correct. State the same line in the readout's DECISIONS.

  ```markdown
  # Verification plan: refine-verification

  **Written**: 2026-09-29T00:00:00Z by /refine-verification
  **From run**: stalled at 5/8, report `.trd-state/refine-verification/verification-report.md`
  **Agreed with**: derived from the evidence; no open items
  **Next run scope**: targeted — only the open criteria SC-3, SC-4 and what `packages/core/lib/functional-verification.js` reaches

  ## Blockers
  | ID | Blocker | Files | After | Unblocks |
  |----|---------|-------|-------|----------|
  | B1 | wire the `--no-fix` flag through to the report renderer | `packages/core/lib/functional-verification.js` | — | SC-3 |

  ## Slices
  | Order | Slice | Criteria |
  |-------|-------|----------|
  | 1 | report and NEXT-line rewording | SC-3, SC-4 |

  ## Owner rulings
  | ID | Ruling | Written into |
  |----|--------|--------------|
  | R1 | `--resume` still builds nothing (OQ-2) | `docs/TRD/refine-verification.md` Open Questions |

  ## Accepted as not verifiable
  | Criterion | Ruling | Why |
  |-----------|--------|-----|
  | SC-7 | accepted | needs a live run that falls short; only sample had the owner accept every default |

  ## Extra checks
  | Skill | Inputs |
  |-------|--------|
  | none | |

  ## Stop rule
  max-rounds: 3
  stop-when-closed-below: 1
  always: stop when nothing is left to build
  ```

  A ruling made by the `--auto` agent is marked `decided by: agent (--auto)` in the `Owner
  rulings` table and goes **only** into the plan — never into the PRD or TRD, which record the
  owner's own decisions. An owner ruling from interactive mode is written into the PRD or TRD,
  with a dated changelog line, the same as any other ruling in this framework.

- **Then record the plan in the manifest**, after writing it:
  `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind verification-plan --path .trd-state/<feature>/verification-plan.md --command /refine-verification --url ""`
  (`--url ""`: the plan is never published, so any link a past version left behind is
  cleared rather than pointing at an old page). A failed record is one line in the readout,
  never STUCK.

- The PRD or TRD, only for an owner ruling made in interactive mode (above). Nothing else —
  no other file, and never `.claude/rules/verification.md`.

## Never

- **Never edits `.claude/rules/verification.md`.** That file is owner-governed and changes
  only when the owner runs `/verification-setup`. A change it needs is named in the
  conversation (or the readout, under `--auto`) for the owner to take there, never applied or
  recorded here.
- **Never writes, edits or removes an `Off-host proof` cell under `--auto`.** Declaring a CI
  job as the proof of a must-pass objective is the owner's call, made in an interactive
  refinement or by the TRD author; `--auto` only records the ruling as an `OWNER-CALL`.
- **Never writes a credential's value** anywhere — only where a credential lives, if a need
  for one comes up.
- **Never starts `/verify-build`.** Writing the plan is this command's whole job; running it is
  the owner's own next invocation.
- **Never writes a plan at the run limit.** Once the feature has used its verification runs,
  the command declines with the ruling request instead (Inputs); it does not draft a plan the
  next `/verify-build` would refuse to run.

---

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.

**STATE opens with every ruling made** — each `Owner rulings` row, and each `Accepted as not
verifiable` row — before anything else, so the owner sees the whole plan without opening the
file. Then the rest of STATE: the plan's path, the blocker and slice counts.

**NEXT** is `/verify-build`, naming the plan path, except at the run limit: there NEXT is
the ruling request's path, the banner is `COMMAND STUCK` and the records-ref write uses
`--step "run limit declined"` (Inputs). After a `setup-failure` run, the step before it
is the environment fix, as plain text.

Before the banner (and before a `COMMAND STUCK` banner), after `verification-plan.md` is on
disk, write the records to the ref once (`command-completion.md`, "Run records go to the records
ref"): `node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /refine-verification --step "verification plan"`.

```
═══ COMMAND COMPLETE: /refine-verification ═══
<plan path>, <n> blockers, <n> slices, <n> owner rulings — next: /verify-build
```

On unrecoverable failure, use `═══ COMMAND STUCK: /refine-verification ═══` followed by
`Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's
`NOTIFY_ON_COMPLETE` shell command (if set):

```bash
.claude/hooks/notify-complete.sh "refine-verification" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set the status argument to `"stuck"`. The bracket-guard makes this a
no-op when not configured.
