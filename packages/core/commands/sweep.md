---
name: sweep
description: "Fix a list of small independent issues in parallel — grounded and attested, without a TRD"
argument-hint: "<path-to-issue-list | the issues inline> [--project <dir>] [--chained]"
---

> **Usage:** `/sweep <file>` or `/sweep <issues, inline>`
>
> **Examples:** `/sweep .trd-state/walkthrough/findings.md`, `/sweep the rate box is too small and the confirmation page is missing the e-sign notice`

## What this is for

**A list of small, unrelated issues — the output of walking an app and writing down what's
wrong.** Each one is its own little fix. They arrived together; they are not one change.

This is the shape the framework was missing, and the gap had a measured cost. An owner
collected ~25 issues from a walkthrough and pointed `/create-trd` at the list. It ran for
**22.7 minutes**, was killed unfinished, and the owner said *"begin fixing these using our
skills and subagents — the TRD process is overly burdensome for quick wins."* Four ad-hoc
subagents dispatched in 39 seconds had the first fix back 100 seconds later and the batch done
in about 13 minutes.

The ad-hoc path won on time and lost on rigour: nothing grounded, nothing recorded, nothing
checked. The owner's own verdict was *"almost certainly at less quality — so this isn't the
answer."* **This command is that speed with the discipline put back.**

## When NOT to use it

| Situation | Use instead |
|---|---|
| One defect worth reproducing and root-causing | `/plan` |
| One change to the feature you are already building | `/amend` |
| Work that holds together as a single design | `/create-prd` → `/create-trd` |
| A list where most items need decisions | `/create-prd` — triage will defer them anyway |

**The test is not size, it is coupling.** Thirty independent one-line fixes belong here.
Six tasks that must land in order do not, however small each one looks.

## Step 1: Resolve the list

**Strip the flags first.** Remove `--chained` and `--project <dir>` from the arguments before
anything else, remembering both. What is left is the list source: a readable file path is the
list, anything else is the list, verbatim. Without stripping, `<file> --chained` is not a
readable path and would be swept as an inline issue list.

**`--chained`** means `/plan --implement` called this sweep as one step of its chain. It changes
four things, each marked below: the never-unattended paths are kept out of the fix, ids that are
not sweep items are recorded rather than ending the run, no discovery is recorded for them, and
the run ends on one RETURN line with no banner. Without it, none of that applies.

Under `--chained`, read the owner's never-unattended fragments once:
`node .claude/lib/functional-verification.js read-never-unattended .claude/rules/verification.md`
and keep its `paths`.

**Pass the owner's words through unedited.** The reporter described a symptom, and a symptom
paraphrased upstream becomes someone's guess at a cause. The workflow gives triage the raw
text for exactly this reason.

## Step 2: Run the sweep

```
Workflow({ name: "sweep", args: { source: "<the list, verbatim>", project: "<dir or omit>", fragments: [<the `paths` list, under --chained only>] } })
```

With `fragments`, triage and every fixer are told to defer any item whose fix would touch a path
containing one; leave it out without `--chained`.

Two stages, both inside the workflow: triage sorts the list into small-and-independent versus
everything else, then one grounded agent per issue — separate areas in parallel, issues in the
same area one after another, because two agents editing one file lose each other's work.

## Step 3: Attest what it claims — this is the step that makes it trustworthy

The workflow reports files it changed. **Check them against the disk before you believe it.**

```bash
git status --porcelain
git diff --stat
```

For every issue reported as fixed, confirm at least one of its claimed files actually shows
up as modified. **An issue whose claimed files are all untouched is not fixed** — report it as
failed, whatever the agent's summary says. This is the same rule the implementation loop
learned the hard way: four tasks once sat in a state file marked success with no code behind
them.

Then run the project's check battery once over the whole batch, not once per issue.

## Step 3a: Criterion accounting — only when the list carries criterion ids

A sweep file written by `/plan` from a spec (`docs/plan/<slug>.sweep.md`) lists criteria by id
(`AC-4.1` and the like). The workflow result then has a non-empty `criterion_ids`. **A list
without criterion ids skips this whole step and behaves exactly as above.**

1. **Account for every id.** After Step 3's attestation, each criterion id must sit in exactly
   one of: fixed (attested), already fine, or failed. An id that was deferred at triage or came
   back too big is **not a sweep item**: end the run `COMMAND STUCK: /sweep` with the reason
   "`<id>` is not a sweep item — re-run `/plan` to move it to the core". **Under `--chained`
   it does not end the run:** list those ids in `notSweepItems` (item 2) and carry on, because
   `/plan` folds them into the core itself. An id in no bucket at all is a failed one.
   Regression guards are not items and are not counted.
2. **Record what each fixed criterion changed.** Write
   `.trd-state/<slug>-sweep/sweep-result.json` (`<slug>` is the sweep file's name before
   `.sweep.md`), mapping criterion id to the files that criterion's fix changed, taken from
   the attested `files_changed` (a claimed file untouched on disk is dropped):

   ```json
   { "sweepFile": "docs/plan/<slug>.sweep.md", "fixed": { "AC-4.1": ["src/a.ts", "src/b.ts"] },
     "notSweepItems": ["AC-4.3"], "overlap": { "AC-4.2": ["src/shared.ts"] } }
   ```

   `notSweepItems` (ids deferred at triage or returned too big) and `overlap` (a fixed id
   mapped to the core-shared files it changed) are always written, empty when there are none.
   Nothing outside the chain reads them.

   `/verify-build` reads this to carry each criterion's evidence into the core's verification.
   Write it whether or not the run ends STUCK, so the fixed criteria are not lost.
3. **Check overlap with the core.** Read the core TRD from the file's `**Core TRD**:` line
   (`node .claude/lib/spec-scope.js source --file <sweep file>`, field `coreTrd`). Unless it is
   `none`, run
   `node .claude/lib/spec-scope.js overlap --sweep-files <every changed file, comma-separated> --trd <core TRD>`.
   Any shared file ends the run `COMMAND STUCK: /sweep` naming each file: the split was wrong
   and `/plan` must move that criterion to the core. **Under `--chained`** record each in
   `overlap` (item 2) instead of ending the run, and carry on.

---

## Step 4: Record what was found but not done

For anything triage deferred or a fixer returned as too big, record it so it survives the
session. **Under `--chained`, skip the ids listed in `notSweepItems` or `overlap`:** they move
into the core TRD, which is their record, and a `_sweep` entry would report them as lost.

```bash
node -e '
  const { record } = require("./.claude/lib/discovered");
  record(".trd-state/_sweep", {
    kind: "gap",
    summary: "<the issue, in the reporter's words>",
    foundBy: "sweep",
    blocksFeature: false,
    evidence: "<why it was not a quick win>"
  });
'
```

These are real findings. Losing them is how the same issue gets rediscovered three sessions
later.

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.

Say plainly, in the reporter's own terms rather than by issue number: what is fixed, what was
already fine, what turned out to be bigger than it looked, and what failed. An issue id is a
lookup key, not a description — `12` means nothing; "the confirmation page's missing e-sign
notice (12)" means something.

**Nothing is committed.** Say so, and leave the commit to the owner: a batch of unrelated
fixes is theirs to split into commits as they see fit.

**Records go to the ref, not the branch.** After the last record is on disk and before the
banner (before the RETURN line under `--chained`), write the sweep's run records once, per
`.claude/contracts/command-completion.md` "Run records go to the records ref". Both writes are
non-commits on the branch, so "nothing is committed" stays true:

```bash
node .claude/lib/record-ref.js write --shared --command /sweep --step "sweep discovered findings"
node .claude/lib/record-ref.js write --state-dir .trd-state/<slug>-sweep --command /sweep --step "sweep result" --no-fallback
```

The first writes `_sweep/discovered.jsonl` (skip it when step 4 recorded nothing); the second
writes the `.trd-state/<slug>-sweep/` folder (skip it when no sweep file named a `<slug>`);
`--no-fallback` keeps a lost push from becoming a branch commit (`--shared` never commits).
Report a non-silent outcome as one ISSUES line; it never makes the sweep STUCK.

## Completion signal

**Under `--chained`** there is no banner and no `notify-complete.sh`: the caller's run is not
finished, and `notify-complete.sh` marks a run finished, which would switch off the autonomy
judge for the rest of the chain. Print the readout's STATE line, then this as the last line:

```
[STATUS: /sweep] RETURN → <n> fixed, <n> already fine, <n> not sweep items, <n> overlapping, <n> failed
```

Without `--chained`:

```
═══ COMMAND COMPLETE: /sweep ═══
<n> fixed, <n> already fine, <n> too big for a sweep, <n> failed — nothing committed
```

Then:

```bash
.claude/hooks/notify-complete.sh "sweep" "complete" "<the same one-line summary>"
```

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner. Do not
pause to ask which issues to fix, whether to continue after the first few, or whether a
borderline item counts — triage decides, fixers overrule triage when they have read the code,
and both outcomes are reported.

`AskUserQuestion` is limited to the four cases in that rule. "This issue is ambiguous" is not
one of them: defer it with a reason and move on.

- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- **The declarative forms are the same move and are the ones that slip past**: "I can
  also fix the bigger ones if you want", "say the word and I'll take the deferred list",
  "that's available whenever". None is a question; each hands the decision back identically.

The pull is strong here specifically, because a sweep always ends with a deferred list sitting
right there. Report it and stop. The owner decides whether any of it becomes a `/create-prd`.

## What this command must not do

- **Never commit.** The owner reviews a batch of unrelated changes and splits it themselves.
- **Never turn a large issue into a small one by narrowing it.** That is a design decision.
  Defer it and say why.
- **Never report an issue as fixed on the agent's word alone.** Step 3 exists because that is
  the failure this framework has actually shipped.
- **Never fan out inside one area.** Same region means one at a time, every time.
