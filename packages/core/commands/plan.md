---
name: plan
description: Pipeline entry point for work below the PRD threshold. Investigates, decides how much verification the work earns, and writes a TRD sized to match — light, phased, or a handoff to /create-prd when the intent is not settled. Implements only with --implement.
version: 1.1.0
argument-hint: "[description | source path | issue ref] [--implement] [--publish] [--design docs/ui/<slug> --boards <ids>]"
category: implementation
# MODEL-INVOCABLE as of 2026-09-26, owner-requested. It carried
# `disable-model-invocation: true` for one stated reason -- not authorization, which the
# comment itself assigned to autonomy.md, but accidental selection: the description read like
# how a user phrases a task ("Investigate a defect, change, or refactor..."), so a message such
# as "investigate why the export is broken" could match it and start an expensive run nobody
# asked for. The risk was real and the remedy is now in the description rather than in a flag:
# it opens on the MECHANISM ("Pipeline entry point...") rather than echoing a request, so it no
# longer competes with the user's own phrasing.
#
# Two things make removing the flag safe rather than merely convenient. Scope authorization is
# still autonomy.md's -- this command stops at its own banner and `--implement` remains the only
# thing that starts work, at every weight. And the router hint that names /plan on every turn
# tells the model to PROPOSE it, which is a recommendation to the owner, not a licence to run it;
# a deliberate Skill() call by an agent that has read the subject is a different act from a
# description match, and it is the one the owner asked to enable.
---

> **Usage:** `/plan <what>` — or bare `/plan` to write up something decided in this
> conversation.
>
> **It investigates, decides how much verification the work earns, and STOPS.** Depending on
> that you get a light TRD or a fully authored and audited one. Building it is a separate,
> explicit request: pass `--implement`, or run `/implement-trd` on the TRD yourself.
>
> **Arguments:**
> - `<description>` — a sentence: `/plan the 500 on /api/session when the token expires`
> - `<source>` — a bug report, Jam link, GH issue ref, stack trace, log excerpt. **Prefer
>   this**: a written report already carries steps, environment and actual-vs-expected.
> - *(bare)* — read this conversation for a decided change
> - `--implement` — after the last stage the work earns, chain into `/implement-trd`
>   (functional verification runs by default). Honoured at every weight — this flag alone
>   decides whether work begins; see "Implement, or stop", below.
> - `--publish` — publish this run's document even where the kind is off by default (a standalone flag token; `ensemble.publishArtifacts: false` still wins). Passed on to `/implement-trd` (and to `/verify-build` in a sweep chain, never to `/sweep`) when present; it is not `--implement`.
> - `--design docs/ui/<slug> --boards <ids>` — build one board (or a small set, comma-separated)
>   of a design; only the named boards are used, and naming them approves any still in `draft`

---

## User Input

```text
$ARGUMENTS
```

---

## What this command is for

**Work where the full `/create-prd → /audit-prd → /create-trd → /audit-trd → /implement-trd`
pipeline is overkill relative to the complexity and risk of what you are doing** — and where
the alternative would otherwise be straight prompting and editing. And work whose scope turns
out, once investigated, to earn that full pipeline anyway: this command routes there too,
rather than stopping short of it.

The gate is **proportion, not category**. Three kinds qualify:

| Kind | Example | What success means |
|---|---|---|
| **defect** | the export returns an empty file across month boundaries | the reproduction no longer reproduces |
| **change** | move the export button to the header; fix copy; a contained backend tweak | the stated outcome holds |
| **refactor** | extract a helper; collapse a duplicated branch; rename through a module | **behaviour is unchanged** — the existing tests pass before AND after |

**Say which kind it is.** It changes which axis the investigation below scores, because a
refactor has no root cause to demonstrate and nothing to reproduce, while its test coverage
matters more than for either of the others.

**It exists because the alternative is chatting and editing**, which is this framework's
commonest source of bad code. And because the full
`/create-prd → /audit-prd → /create-trd → /audit-trd → /implement-trd` path is half an hour
of ceremony for a two-line fix.

**Short-circuiting the PRD here is correct, not a compromise — when the PRD would add
nothing.** A PRD supplies provenance for objectives — what to build and why. For a defect that
question is already answered: the spec exists and is being violated. For a small change,
**your instruction is the source**, which `/create-trd`'s typing rule already admits as valid
provenance. So every objective traces to the reproduction or to you, and nothing is invented.

**What this command is NOT for:** anything where the correct behaviour is still a product
decision. The exit test, below, detects that and sends you to `/create-prd`.

---

## Step 1: Establish the subject

**Strip the flags from the argument first.** `--implement` and `--publish` are not part of the subject. Neither
is `--design <dir> --boards <ids>`: remove the flag **and its value**, or the path ends up in the
subject and the slug.
`/plan the login copy is wrong --implement` has the subject *"the login copy is wrong"*;
leaving the flag in puts it into the stated subject line and into the TRD's slug.

| Input (after flag-stripping) | Subject from |
|---|---|
| a sentence or source | the argument |
| nothing left | this conversation |

**Bare invocation states its subject back, then proceeds.** First line of output:

```
SPECCING: <one line>
   from: <which turn, quoted briefly>
```

This is a correction point, not a checkpoint — do not stop for confirmation. Blocking here
would also make unattended use impossible.

**Two tests decide whether the warm path may proceed — a COUNT test and a QUALITY test.**
Either one failing means ask (`autonomy.md` case 2 — information that cannot be derived):

| Conversation holds | Do |
|---|---|
| exactly one subject, stated in checkable terms | state it back and PROCEED |
| more than one candidate subject | **ASK** which |
| no subject stated in checkable terms — vague, hedged, or withdrawn | **ASK** what to spec |

**The quality test is not redundant with the count test, and omitting it was a real defect**
(found by a blind test 2026-08-23, fixed here). The rule used to key only on "more than one",
so a conversation containing exactly one *unusable* subject sailed through. The measured case:

```
User: the dashboard feels sluggish
User: I dunno, it just doesn't feel as snappy as it used to. Maybe it's fine.
User: hmm. anyway
User: /plan
```

One candidate, so the count test passed, and `/plan` would have specced a problem the user had
just **withdrawn**. Later stages would have caught it — a non-reproducible defect stops before
it is ever sized, and an investigation producing zero checkable criteria caps how much work is
worth doing — but only after a full investigation, and the artifact would still be a
plausible-looking TRD for a non-problem.

**Ambiguity resolves to asking, never to guessing.** Assembling a TRD out of loosely related
discussion produces something that *looks* well-founded and addresses a problem nobody
raised — the manufactured-requirement failure arriving through a new door. "Specific enough
to name in one line" is the bar: a defect, a file, a behaviour. *"It feels slow"* is not a
subject; it is the start of a conversation that has not happened yet.

### 1.1 Cheap pre-triage — reject the obviously-large before investigating

Read the subject only. If it is plainly not work this command should shape at all — no
description, no source, nothing checkable even after asking — stop now:

```
═══ COMMAND COMPLETE: /plan ═══
No checkable subject: <why>. Narrow the ask to one behaviour and re-run.
```

**This gate may only REJECT on a genuinely empty or unstated subject, never on size.** Size is
what the weight decision (Step 4) exists to answer, and you cannot weigh what you have not
root-caused (Step 2). A subject that turns out to be large is not rejected here — it is
investigated, then routed to whichever pipeline its content and scope earn.

---

## Step 2: Investigate

**Do this in full. Skipping it is what turns a small fix into a symptom patch.** Depth varies
by input; rigour does not.

### 2a. Defect

1. **Reproduce it.** Run the steps. Record what actually happens.
2. **Find the mechanism** — the line or interaction that causes it, not the line where the
   error surfaces.
3. Mark the root cause `[ran]` when the repro isolated it, `[inferred]` when you reasoned it
   out from reading. **This marker informs the weight decision in Step 4 — do not inflate it.**

**If it will not reproduce, say so and write the TRD anyway, flagged.** A defect that cannot
be reproduced cannot be verified fixed — record that plainly in `## Could Not Verify` and let
the weight decision (Step 4) and the reader account for it. Absorb it into how the fix is
written, not into whether one gets written.

### 2b. Small change

No reproduction exists. Instead confirm the **current** behaviour, so the TRD states a real
before-and-after rather than an assumed one.

### 2c. Refactor

There is no defect and no new outcome — the claim is that **behaviour is identical and the
structure is better**. So the investigation is different in kind:

1. **Establish the behaviour that must survive.** Find the tests that cover the code you are
   about to move, and RUN them. Record that they pass, now, before you touch anything.
2. **If there are no such tests, record that and CONTINUE — do not abort.** Write
   `covered: false` in the TRD and let the weight decision account for it: nothing would
   witness that behaviour was preserved, which argues for the heavier weight rather than the
   lighter one. You still produce the TRD and the report; the reader then decides.

   Writing tests first is a legitimate separate `/plan` — and as a `change`, where adding
   coverage satisfies its own concern — and it is a better one than refactoring blind.
3. **Name what the refactor must NOT change** — the public surface, the call signature, the
   observable output. That goes in Non-Goals, and — at `medium` — in `## Behaviour Preserved`
   (§3.3, below).

`/implement-trd`'s `refactor` strategy already encodes the rule: *tests pass before AND after*.

### 2d. From conversation

Extract the decision reached — then **re-ground it against the code**. The corpus states
intent; the code states fact. A discussion records what was decided, not what exists, and
writing it up without re-grounding enshrines whatever was assumed mid-conversation.

### 2e. Ground the fix (all paths)

For every file the fix will touch, establish: what it does now, what to reuse, what this
**replaces** (and must therefore delete), local conventions to follow, and what is risky
nearby. Mark each claim `[ran]` / `[read]` / `[inferred]`.

**This is the highest-value part of the command.** Ungrounded tasks are where invented code
comes from.

### 2e.1. State the size, and the delta against a recent predecessor

**Before any task is written, state the size of the change as a count of the files it touches**
(the files 2e grounded), as one line:

```text
size: 3 files touched (packages/core/commands/plan.md, .claude/commands/plan.md, one new prose test)
```

It is a figure, not a ceiling: nothing compares it to a limit. It is what the description's
criteria and Step 4's weight are checked against. If 2f later absorbs a blocker, restate the
size line with the new count. The final size line goes in the TRD's `## Decision` and in the
readout's STATE.

**When the work builds on a recent predecessor, size the delta against it.** Find the
predecessor from git history on the base branch (fetch it first; a local copy can be days
behind origin), over the files the change touches:

```text
git log origin/<base branch> --first-parent --format='%h %cd %s' --date=short -- <the files the change touches>
```

`--first-parent` lists each change as it landed on the base branch, merge commits and squash
merges alike; without it, git's history simplification hides a merge whose feature branch
carried the change, and that is the common case. `%cd` is the date the commit landed, which for
a squash merge is the merge date, not the date it was first written. A predecessor merged in the
last day or two (by merge date; no fixed day count) is recent. Where no such commit is found,
there is no recent predecessor and nothing is flagged. For a recent predecessor, list what it
already provides (tests, fallbacks, judges, fixtures) and flag each piece of planned work that
rebuilds or re-tests one of them. The default is to reuse the predecessor's piece and drop that
work, so no task is written for it in Step 5:

```text
predecessor: cover-art direction (merged 2026-11-17, a1b2c3d) already provides: the cover judge, the text fallback, cover-render.test.js
rebuilds: a test of the text fallback, which cover-render.test.js already covers - cut, reuse it
```

**Hold the description's own acceptance criteria to the same suspicion 2f applies to absorbed
scope.** When the work comes from a document, run 2g's `spec-scope.js extract` check first: if
it returns criteria, the spec path applies and nothing below is cut. A description can list mechanisms and test suites as acceptance criteria. They are
claims about what the change needs, not requirements by default. When they ask for much more
machinery than the stated size supports (judged, no formula, the same kind of call as Step 4's
weight), say so in plain words, one line per item, in the TRD's `## Decision` and in the
readout's DECISIONS, exactly in this form:

```text
the description asks for <X> beyond the change; kept - <why>
the description asks for <X> beyond the change; cut - <why>
```

The default is cut; keep an item only when the change cannot be shown to work without it. A cut
criterion is reported, not built. **A criterion the owner marked must-pass is never cut by this
rule.** "The owner marked" means the brief or description says it must pass, never the Must
pass column this command fills in later; keep it and write the line as
`the description asks for <X> beyond the change; kept - the owner marked it must-pass`.
**On the spec path (2g), scope is locked:** an item beyond the change is reported with the
line, never cut.

Why: Storybook's cover-art change (prompt-only, built on a feature merged the same morning)
came out of `/plan --implement` as 18 tasks with adversarial review and audit. After the
owner's cut, the same `/plan` wrote 4 tasks reusing the predecessor's tests. Most of the cause
was a description that listed mechanisms and test suites as acceptance criteria.

### 2f. A blocker sitting IN THE PATH of the fix is part of the fix

**Absorb it. Do not bounce the user to another `/plan` for it.**

When the investigation turns up a defect that must be repaired before the requested work is
possible — a broken path the fix depends on, a dangling reference, a red test that would mask
the result — that defect is **in scope**. Add a task for it, list it in `touches`, and weigh
the whole thing. One invocation, one artifact, one run.

**Why this rule exists.** Measured 2026-08-25: a request for a `/rebase-project` smoke scenario
turned up three defects in that command's own path. The run escalated and handed back a list of
follow-up invocations — one per blocker. That is precisely the chat-and-edit loop this command
replaces, with extra ceremony: the user asked for one thing and received homework.

**The test is dependency, not tidiness.** Absorb what the requested work cannot proceed
without. Do NOT absorb every defect the investigation happens to notice — an unrelated bug
found while reading a file is a finding to report, not scope to claim. If the requested work
would succeed with the defect still present, it is not in the path.

**Answer the counterfactual PER ITEM, in writing.** For each candidate, one line in the TRD's
`## Decision`:

```
absorbed:     withDeadline has no timeout — the watchdog cannot work without it  [BLOCKS]
not absorbed: transport timeout at hyperProvider:447 — separate fix, this one works without it
not absorbed: test-file mock cleanup — tidiness
```

The test is a counterfactual and it has a yes/no answer: **would the requested work succeed
with this defect still present?** Yes → it is a finding to report, not scope to claim. The rule
stated this already; what it lacked was a per-item answer someone can check. A list like the
one above makes an inflated scope visible before it reaches Step 4's weight decision.

#### An AUDIT FINDING is a correction, not new scope

**This is where the rule was actually failing.** The paragraph above governs what the
INVESTIGATION turns up (Step 2). A separate question is what to do with what the audit stage
turns up, for the weight that has one — so the absorb instinct must not get generalised to
audit findings, which are a different thing entirely.

An audit finding usually says *the fix you designed is wrong in this way*. That changes the
fix; it does not add work beside it. Run the same counterfactual: a finding that alters HOW the
existing tasks are written is a correction, and the task count does not move. A finding that
names a DIFFERENT defect is a separate fix, however true it is.

Measured 2026-08-29 in `lightning-lane-beta-phase2`: an audit returned four corrections. Two
changed how the fix was written; one named a different defect that in fact **superseded** the
fix; one was a test cleanup. All four were absorbed. The work went 2 tasks / 4 files —
comfortably light — to 4 / 6, and needed a heavier weight than it should have. The run's own
post-mortem: *"the extra weight was my construction, not the defect's size... I fed the
decision inflated numbers. Then I reported my own inflation as the command's verdict."*

#### Re-weighing after absorbing scope: weigh the FIX, not the conversation

What Step 4 weighs is **the fix as it will be implemented** — never the union of everything
discussed. Before re-weighing, re-read the absorbed list above: every entry must carry
`[BLOCKS]`.

**If absorbing scope pushes the weight up, suspect the inputs before the work.** Ask what the
ORIGINAL fix weighs on its own. If that is light and the bundle is not, the bundle is the
problem — strip it back to what blocks the fix, report the rest as findings, and weigh again.
A heavier weight earned by absorbed scope is self-inflicted, and reporting it as the command's
verdict tells the owner their small fix was too big when it never was.

**When absorbing changes the shape of the work, say so once, in the TRD's `## Decision`, and
continue.** It is not a checkpoint.

**Answering "no" to the exit test (Step 3) is not the way out of an absorbed blocker.** That
question asks whether a PRD would hold content a TRD would not — not whether you are simply
unsure yet. A blocker whose correct behaviour is discoverable by reading the code or the
environment answers "no" to the exit test, with an extra task. Routing a merely-unfamiliar
blocker to `/create-prd` sends a knowable defect somewhere it was never a product decision.

### 2g. A source that already carries acceptance criteria: the spec path

**Check once, whatever the kind.** When the work comes from a document (a roadmap item, a spec
section), ask the library whether that section already lists criteria:

```bash
node .claude/lib/spec-scope.js extract --file <spec> --section "<section heading>"
```

It reads only criteria under that section's "Acceptance criteria" heading, as ids with their
text, plus its regression guards. **`[]` means the spec path does not apply** — carry on as
before. Findings, task rows and other bold-id items elsewhere in the section are not criteria.

When it returns criteria, **the scope is locked** (measured: a spec with 18 criteria came back
as 29 objectives and four unasked consolidations, all in one 33-task TRD):

1. **Every criterion is carried verbatim with its id.** Nothing is added, reworded, merged,
   narrowed or widened. A criterion that looks wrong is an owner-only open question quoting the
   spec line, never an edit.
2. **The exit test (Step 3) passes `prdWouldHaveContent: false`.** The intent is already
   settled by the spec.
3. **Classify each criterion, sweep or core, by the owner's rule.** A criterion is swept only
   when its fix is an independent low-risk finding:
   "no file shared with the core, no dependency on it, no auth/data/shared-contract change".
   Uncertain, guarded or open-question criteria stay in the core, because calling a risky item
   sweepable is the expensive mistake. Guards are outside the split: they belong to both
   documents and the library places them.
4. **Step 4 weighs the core only.** The swept items are not part of the weight.
5. **The library writes the documents; you only pick ids.** The model never types criterion text:

```bash
node .claude/lib/spec-scope.js render-sweep --spec <spec> --section "<section heading>" --ids <swept ids> --core-trd docs/TRD/<slug>.md --out docs/plan/<slug>.sweep.md
```

   Pass `--core-trd none` when no core TRD will exist. At medium weight the investigation record
   carries the line `**Source spec**: <spec path> § <section heading>` under its title and lists
   only the core criteria. The TRD's Objectives and header are written by Step 6a, last.
6. **The two end cases.** When every criterion is swept, write no core TRD (no TRD in Step 5 or
   5b; Step 6a checks the sweep file alone). When every criterion is core, write no sweep file.
7. **Tell `plan()`.** Step 7 passes `sweepList` (true when a sweep file was written) and
   `coreTrd` (false only when every criterion is swept). `plan()` then owns the ending.

---

## Step 3: The exit test — would a PRD have content the TRD would not?

**Now — after the investigation, before deciding how much verification the work earns.** One
question, asked in prose, answered in writing:

> Would the PRD contain anything the TRD would not — personas, user value, trade-offs about
> *what* to build? If it would restate the TRD's intent, it is ceremony.

**Record the answer as a sentence, not a score.** Task count and touched-file count are not
consulted, and there is no ceiling to consult them against. An open question is explicitly
**not** an answer of yes — *"there is an open question"* is not the same claim as *"nobody has
decided what we are building"*, and the call below cannot see your open questions to be
tempted by them.

```bash
node -e '
  const { route } = require("./.claude/lib/plan-weight");
  console.log(route({ prdWouldHaveContent: false }));
'
```

Pass `true` only when the sentence you just wrote says so (on the spec path, §2g, it is
`false`). The lib takes that one boolean and
nothing else — no count of any kind — which is what makes "the sizing ceiling no longer
participates in this decision" a structural fact rather than a promise kept by convention.

**If `route()` returns `'plan'`, continue to Step 4.**

### Route: `'prd'` — the feature exit

When `route()` returns `'prd'`, this command does not write a light TRD. It captures the
investigation in a durable investigation record and hands off to `/create-prd`, and the run's
single banner belongs to whichever command ends it — never both.

#### Write the investigation record first

Before calling anything, write `docs/plan/<slug>.investigation.md` — §3.4's format, with
`**Weight**` omitted (no weight was ever decided on this route) and `**Route**: prd`:

```markdown
# Investigation: <slug>

**Kind**: <defect | change | refactor>
**Route**: prd

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | <what must be true> | the reproduction below / your instruction, <date> | <yes, or blank> |

**Must pass** marks the objectives without which the feature does not exist. Write `yes` in
that column for those and leave it blank for the rest. Mark sparingly: a plan that marks
everything marks nothing. A TRD with none marked is valid; a no-PRD derive still covers every
objective, marked or not, with a criterion or an untestable note.

Mark an objective `yes` when its failure would break a main user flow, leave data lost or
corrupted, expose private data, or charge money or AI spend wrongly. The mark is what decides
blocking when the owner sets `Blocking: must-pass only` in `verification.md`: a failing
criterion that proves a marked objective blocks, and any other failure is filed as a defect
issue in the project's declared tracker, so `must-pass only` needs a tracker and nothing else.

## Reproduction | ## Intended Change | ## Behaviour Preserved
<whichever the kind calls for — Step 2's findings, not a summary of them>

## Decision
<the approach chosen; and why an alternative was rejected, if one was>

## Grounding
<per file: what it does now, what to reuse, what this replaces, conventions, hazards>
<each claim marked [ran] / [read] / [inferred]>

## Open Questions
<the table from §3.3, or "none">
```

It must exist on disk **before** the workflow call below — `create-trd.js`'s own sibling hard-
fails with no source, and a run that dies mid-call must not have lost the investigation.

#### Ask the lib, then dispatch what it names

**The slug and the kind go through a heredoc, never into the command string** (O-INJECT) — the
slug is derived from the free-text subject, so interpolating it into a single-quoted `node -e`
lets one apostrophe in a bug report close the quote and hand the rest to the shell. Same
pattern as Step 7:

```bash
node -e '
  const { plan } = require("./.claude/lib/fix-plan");
  console.log(JSON.stringify(plan(JSON.parse(process.argv[1])), null, 2));
' "$(cat <<'JSON'
{ "weight": "trivial", "route": "prd", "kind": "<kind>", "slug": "<slug>" }
JSON
)"
```

`weight` is a required parameter of `plan()` but plays no part in this branch's output — pass
any valid value (`"trivial"` is fine; no weight is ever decided at `route:'prd'`). **Read
`chainSkill` from the result and dispatch on it; do not decide independently that the next
call is `create-prd`.** This is the same decide/execute split that already governs the
implement chain (`plan()` in `fix-plan.js` decides, this command performs) — one path, two halves.

For `route:'prd'`, `plan()` returns `chainSkill: 'create-prd'` with `chainArgs` set to the
investigation record's own path. `create-prd.md` carries `disable-model-invocation: true` —
this project's own PRD defines that flag as *"skill can only be invoked manually via
`/skill-name`"* — so a `Skill({skill: "create-prd"})` call is exactly what the flag exists to
refuse. This one dispatch, alone among this command's chains, goes through the **workflow**
instead, matching D5's convention for `create-trd` and `audit-trd`:

```
Workflow({ name: "create-prd", args: {
  source: "<chainArgs — the investigation record's path>",
  brief: "",
  prd: "docs/PRD/<slug>.md",
  feature: "<slug>",
  project: "<PROJECT_ROOT, or '' for this repo>",
} })
```

#### Skip the session-fidelity pass — a source document already exists

`/create-prd`'s own final step runs a forked session-fidelity check, but only *"whenever the
PRD was sourced from this session (no verbatim source document). Skip it when a source
document exists"* — because a file is a complete record and a conversation is not, and
`/audit-prd`'s `source-fidelity` verifier already checks the PRD against exactly that file.
The investigation record just written **is** that source document, so this run meets
`/create-prd`'s own skip condition on its own terms. State this in the readout rather than
running a check nothing asked for and `/audit-prd` will repeat against the same file.

#### This is the one chain that emits its own terminator

Calling the **workflow** rather than the **command** means nothing downstream prints a banner
— D5's rule (*workflows emit no banner; commands do*) applies here exactly as it does to
`create-trd` and `audit-trd`. So this is the one chain in this command that ends with
its own banner (`plan()` returns it): D8 states plainly that `/plan` "owns... the
readout" for this exit and "emits the run's single banner itself," precisely because the run
genuinely ends inside this turn — nothing further is dispatched. Print the four-section
readout first — **NEXT** names `/audit-prd docs/PRD/<slug>.md`, and **STATE** says the PRD is
**unverified** until that runs — then:

```
═══ COMMAND COMPLETE: /plan ═══
<slug>: investigation captured, PRD authored at docs/PRD/<slug>.md (unverified — run /audit-prd)
```

```bash
.claude/hooks/notify-complete.sh "plan" "complete" "<slug>: PRD authored, unverified — run /audit-prd"
```

Both the banner and the completion signal fire here, same as any other path that genuinely
terminates in this command — `plan()` returns them for this route.

---

## Step 4: Decide the weight

**`weight` is `trivial`, `small`, or `medium` — decided by this command from the investigation,
never by a flag.** There is no `--weight` override: the whole point is that weight is a
consequence of what Step 2 found, not an input the caller supplies.

This is a judgment call, the same kind Step 3's exit test is — there is no formula and no
task-or-file ceiling to consult (that ceiling is retired, not raised). Rough shape, for
calibration rather than as a gate:

| Weight | Roughly | Earns |
|---|---|---|
| `trivial` | a one-line or one-file fix; the approach is not in question | a light TRD, and no extra stage before Step 7 |
| `small` | more than a one-liner, still a contained fix with one obvious approach | the same, plus a second pair of eyes before implementing |
| `medium` | a settled body of work that would naturally span several tasks — a dozen or more is typical — but carries no open product decision | full authoring, grounding and an audit, the way any other feature gets them |

**If you are unsure between two weights, the tie-break is what the extra stage would actually
buy.** Picking the lighter weight when you are confident the heavier one's stages would find
nothing new is the right call; when you are not confident of that, the heavier weight is.

**Weigh the stated size and the delta, not the description's list.** The input to this
judgment is 2e.1's size line (as restated after 2f, if 2f absorbed anything) and its delta
against a recent predecessor. A criterion recorded as beyond the change does not raise the
weight by itself: a kept one counts for the work it adds, a cut one counts for nothing. This is
still a judgment, and the size is an input, not a ceiling.

`kind` (`defect` | `change` | `refactor`) is a declaration you already made in Step 1 or 2 — it
is not adjudicated here, and disagreeing with how a different reader might have classified it
is fine; note it and proceed.

```bash
node -e '
  const { stages } = require("./.claude/lib/plan-weight");
  console.log(JSON.stringify(stages({ kind: "defect", weight: "small" }), null, 2));
'
```

`stages()` returns the stage list and the TRD format for the weight you decided — it does not
decide the weight for you. The stage list for `medium` includes `ground` and `audit`, which
`trivial` and `small` never run (AC-F2.5, NG11): the lightest two weights are a deliberate
reduction in verification depth, not an oversight.

---

## Step 5: Write the TRD

**Every weight writes its TRD to disk before Step 7**: `trivial`, `small` and `medium`, a
documentation-only change included. The TRD is what `/implement-trd`, `/audit-build` and
`/close-feature` work from; without one the work cannot be closed. The one exception is a spec
path where every criterion is swept (§2g): the sweep file is the record there. The Step 1.1
early reject and the `prd` route (Step 3) never reach this step.

**`/plan` never does the implementation edits itself**, however small they are: not a one-line
fix, not a README. `--implement` is honoured only through the chain `plan()` returns in Step 7
(`/implement-trd`, or the sweep chain), never by editing the project's files here. A TRD held
"in my head" is not a TRD.

### Design input (`--design`)

With `--design docs/ui/<slug> --boards <ids>`, the TRD is built from those boards and no others.
**Invocation is approval (AC-F9.4, D18):** naming a board here is the owner's approval of it, so
a named to-be board still in `draft` is approved by this run; nothing else approves one (no
canvas comment, no chat remark), and nothing builds from a board `--boards` did not name.
Check each named board can be built: `node .claude/lib/design-map.js buildable --dir docs/ui/<slug> --ids <ids>`
lists the named to-be boards in `draft` or `approved`; a named board it does not list (already
`building` or `shipped`, not a to-be board, or not in the map) is STUCK, naming it and its status.
Nothing builds from a draft part a named board embeds, and this run does not approve parts:
`node .claude/lib/design-map.js held --dir docs/ui/<slug> --ids <ids>` lists each named board that
embeds a part still in `draft`, and a named board it lists is STUCK too, naming the part and
`/refine-design <slug> --approve <part>`. No task cites or builds a draft board.
Before writing the TRD, commit any uncommitted change under `docs/ui/<slug>/` and record
`git rev-parse HEAD` as the source commit: the TRD is written from that commit. Approval waits
until the TRD is written, so a run that stops before then approves nothing.
The rules for turning a board into
tasks are "Design as a source" in `.claude/contracts/trd-authoring.md`; the 5a path does not read
that file otherwise, so **read that section before writing a light TRD**, and write the board ids
and the `docs/ui/<slug>` path into the TRD's `## Intended Change` and task text. At medium weight
pass the boards to the `create-trd` workflow as `design` (below), taking the ids from
`buildable` (the named ones), not from `approved`, which does not list drafts.
**After the TRD is written** (on either path), approve the named boards:
`node .claude/lib/design-map.js approve --dir docs/ui/<slug> --ids <ids> --commit <source commit> --runtime <runtime path> --message "chore(design): <slug> boards approved by /plan"`
(runtime per `.claude/contracts/design-commands.md` section 1 step 3, read-only). It moves the
named `draft` boards to `approved` (an already `approved` board keeps its commit), renders their
frames, and commits the map and frames, printing `{ commit, approved, kept, rendered, renderSkipped }`.
A `renderSkipped` or render `errors` is an ISSUES line; the approval stands. If the call
fails (a `--commit` mismatch because the design folder changed after the source commit, or a
board moved to `building` or out of the map meanwhile), it changes nothing: say so in ISSUES,
never STUCK, and leave the boards unapproved, not moved to `building`. Otherwise move them:
`node .claude/lib/design-map.js transition --dir docs/ui/<slug> --ids <ids> --to building --trd docs/TRD/<slug>.md`,
then commit the map.

### 5a. Light TRD (`trivial`, `small`)

`docs/TRD/<slug>.md` — the **same format** every other TRD uses, with fewer sections. It must
parse with `trd-parser.js` and run through `/implement-trd` unmodified.

**`CLAUDE.md` is not a design record.** Claude Code loads it into every session, so every line in it is a cost on every turn. Feature design and decision notes go in `docs/`. A TRD plans a `CLAUDE.md` change only for a rule or command every session needs.

**Required:**

```markdown
# TRD: <slug>

**Source PRD**: None — <defect | small change decided in session>

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | <what must be true> | the reproduction below / your instruction, <date> | <yes, or blank> |

**Must pass** marks the objectives without which the feature does not exist. Write `yes` in
that column for those and leave it blank for the rest. Mark sparingly: a plan that marks
everything marks nothing. A TRD with none marked is valid; a no-PRD derive still covers every
objective, marked or not, with a criterion or an untestable note.

Mark an objective `yes` when its failure would break a main user flow, leave data lost or
corrupted, expose private data, or charge money or AI spend wrongly. The mark is what decides
blocking when the owner sets `Blocking: must-pass only` in `verification.md`: a failing
criterion that proves a marked objective blocks, and any other failure is filed as a defect
issue in the project's declared tracker, so `must-pass only` needs a tracker and nothing else.

**State the objective the DEFECT implies, not the one the fix happens to satisfy.** Live run:
the reproduction correctly said the failure was *"silent in effect — the nudge never reaches
anything"*, and the objective then shrank to *"stops erroring"* — which a fix that abandons
the nudge entirely satisfies completely. Narrowing an objective until the intended fix clears
it is how a plan comes to verify itself. If the fix genuinely does not restore some of the
lost value, that is often fine — say so in `## Could Not Verify` rather than editing the
objective until it disappears.

## Reproduction              <!-- defects only -->
### Steps
### Actual
### Expected

## Intended Change           <!-- changes only -->
<the decided outcome, in checkable terms, cited to the conversation turn>

## Behaviour Preserved       <!-- refactors only -->
<the test command that passes BEFORE this change and must still pass after>
<the public surface that must not move>

## Decision
<the approach chosen; and if an alternative was considered and rejected, why>
<!-- repeat this as a **Follow:** bullet in every task's grounding — see below -->

## Non-Goals
<what this fix must not grow into>

## Verification Artifacts
<!-- keep ONE form below and delete the other. An applicable check is included by default;
     leave one out only with a stated reason. Skill list and triggers: trd-authoring.md
     Section 9a. -->

| Skill | Inputs | Why it applies |
|-------|--------|----------------|
| <skill> | `<path>` | <why it applies> |

Omitted: <skill> — <reason>

None apply — <reason>

## Verification Environment
<!-- optional: delete this whole section when verification.md declares nothing for this work.
     Absence is valid and is reported, never fatal. verification.md stays authoritative; fill
     the three lines from its sections 1, 2 and 5 (trd-authoring.md Section 9b). -->
**Environment**: <the verification.md section 1 environment the loop should exercise>
**Refresh**: <the verification.md section 2 fast refresh for it, or none declared>
**Cannot be checked there**: <what verification.md section 5 says that environment cannot show, or nothing known>

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | <the open decision> | <what I did> | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | ... | O1 | None | ... |

## Task Grounding

### FIX-001
- **Touches:** `path/to/file.ts`
- **Reuse:** ... [read]
- **Replaces:** ... [ran]
- **Follow:** ...
- **Careful:** ...

**Beads mode only: task estimates.** When `node .claude/lib/beads.js enabled` prints
`{"enabled":true}`, end each Master Task List Description cell with one hour estimate
` (Nh)`, last, lower-case `h`, and no earlier parenthesised hour figure in the cell (for
example `Fix the clamp order (1h)`); otherwise write none. Same rule as trd-authoring.md
"Task Estimates (beads mode only)".

**The field names MUST be bold.** `trd-parser.js` matches
`/^\s*-\s+\*\*(Touches|Reuse|...)[^*]*?:\*\*/` — an unbolded `- Touches:` parses as
nothing, the block warns "missing the mandatory Touches field", and the task ships with
EMPTY grounding. Grounding is this command's highest-value output; losing it silently is
the worst available failure.

## Could Not Verify
<anything asserted but not checked — empty is fine and honest>
```

**The `Owner-only` cell must read the literal string `owner-only`, not `yes`.**
`trd-parser.js` has no `ownerOnly` column role: it regex-tests the DATA row's own joined cell
text against `/owner-only|owner ruling/i`, over the row, not the header. A cell reading `yes`
never matches that pattern and parses to `ownerOnly: false` — the question then never reaches
a task prompt as `<open_question>`, silently. Carry the cell exactly as shown above.

**For `kind: refactor` at `trivial` or `small`, nothing in `## Behaviour Preserved` is
REQUIRED — and `plan-weight.js` is the authority on that, not this paragraph.**
`verification({ kind: "refactor", weight: "trivial" | "small" })` returns `beforeRun`,
`afterRun` and `surfaceCheck` all `false`: the owner decided against a before-run at these
weights (AC-F3.5, OQ-T3) and accepted the consequence as a named risk — a light refactor
asserts "behaviour is unchanged" with nothing behind the claim.

An earlier version of this paragraph said the before-run was mandatory here, which is the
answer OQ-T3 rejected. Do not read the template above as re-imposing it: the section is shown
because it is where the verification pass derives a refactor's success definition from, so **recording a
before-run when you can is strictly better than not** — it just is not a gate at this weight.
If there is nothing you could record, that absence is itself the signal a heavier weight was
warranted — see Step 4.

#### Every task prompt must carry the DECISION, not just the task

Add a `## Decision` section stating the approach chosen and, when an alternative was
considered and rejected, **why**. **That is all — no duplication into tasks is needed.**

`trd-parser.js` parses the section into `parsed.decision`, and `/implement-trd` §3.5 emits it
as `<decision>` into **every** task's prompt. So one statement reaches every implementer of
this change, which is the point: two tasks of one fix must not rediscover its approach
independently.

**This took three attempts and the first two fixed nothing** — worth knowing, because both
looked right. "Repeat it in every task's prompt" failed because this command never writes task
prompts; `/implement-trd` does, and its placeholder list had no Decision element. Repeating it
as a `**Follow:**` bullet did work, but only if the author hand-copied it into every block —
and under a field whose own instruction calls it *"an existing pattern in this repository"*,
which is untrue of a decision being taken right now.

A per-task `- **Decision:**` bullet is now also valid, for the rare case where one task needs
an override. It is worth knowing why that used to be dangerous: an unrecognised bullet did not
merely get ignored, it **flushed the preceding field's body**, so the intuitive thing to write
silently destroyed the field above it.

```markdown
## Decision

Emit `{}`. NOT `systemMessage`: it is user-facing while this text is written to the model,
so it would add recurring noise and restore no function.
```

**Measured on a live run.** FIX-001 was told to emit `{}` (the audit had refuted
`systemMessage`). FIX-002 — a separate agent, told only "assert the key set" — wrote a test
asserting the hook *"conveys the archived checkpoint via an allowed top-level key (not
silently `{}`)"*, encoding the **rejected** remedy. The two tasks of one fix contradicted
each other, and the test failed against both the old code and the new.

The phase gate caught it and the review corrected it, so the loop held — but it cost a gate
failure and a repair pass for something the prompt could have prevented. A task that knows
only its own instruction cannot tell whether it is contradicting its sibling.

**No phases. No execution plan. No architecture, risks, or personas.** `trd-parser.js`
assigns a phase-less task list to phase 1 as a structural default, and agent selection falls
back to keyword matching. Adding those sections would be ceremony.

**`## Reproduction` / `## Intended Change` / `## Behaviour Preserved` are load-bearing, not
documentation.** Whichever one your `kind` calls for is what `/implement-trd`'s verification pass
derives its success definition from when there is no PRD. Omit it and the fix ships
unverified — including a refactor, whose section is the one this sentence used to forget.

**Every acceptance criterion must be able to FAIL if the fix does not work.** Measured on a
live run: a criterion read *"prints JSON with no `hookSpecificOutput` key"* while the
proposed fix swapped in a key that was schema-legal but delivered the message to the wrong
audience. Both the criterion and its test passed **whether the message reached anyone or
nobody**. The audit caught it, at `medium`; at `trivial`/`small` there is no audit stage to
catch it, which is exactly why this criterion matters more here, not less.

Before writing each one, ask: *what would this criterion look like if the fix silently did
nothing?* If the answer is "the same", it is not a criterion — it is a restatement of the
diff. Write one that distinguishes the two, or record in `## Could Not Verify` that you
could not.

**A reproduction must not mutate live state.** A live run appended bogus checkpoints to a
real `.trd-state/` session log, because the repro passed `cwd: $PWD`. Reproducing a defect
should be safe to run twice. `test/smoke/scenarios/hooks-health.sh` shows the pattern — an
isolated temp `cwd`.

**Write `.trd-state/current.json` only when work is actually starting** — `--implement` was
passed and nothing suppressed the chain (see Step 7) — `{prd: null, trd: "<path>", branch:
"<branch>"}`.

This matches `fix-plan.js`'s `workBegins`, which is the authority: key the pointer on whether
work begins, never on the weight. On any run where work does not begin, no pointer is
written, and `current.json` keeps answering "what are we working on?" for the SessionStart
banner, the dispatch ledger and `notify-complete.sh`. Overwriting a live pointer for work that
is not beginning loses the real answer and replaces it with a false one. Report the TRD path
in the banner instead; `/implement-trd` writes the pointer itself (its Step 1.3a) when a human
later runs it.

#### 5a.1 Mechanical checks on the light TRD — call the lib, always

**Run these on every light TRD, at `trivial` as well as `small`.** They are not the `audit`
stage `stages()` grants only to `medium` — that is `Workflow(audit-trd)`, a judgment pass. These
are the deterministic ones: does the document you just wrote actually parse the way
`/implement-trd` will read it?

```bash
node -e '
  const { parseTrd } = require("./.claude/lib/trd-parser");
  const { audit } = require("./.claude/lib/fix-audit");
  const fs = require("fs");
  const opts = JSON.parse(process.argv[2]);
  const md = fs.readFileSync(process.argv[1], "utf8");
  const parsed = parseTrd(md, { path: process.argv[1] });
  console.log(JSON.stringify(audit(parsed, { ...opts, markdown: md }), null, 2));
' "docs/TRD/<slug>.md" "$(cat <<'JSON'
{ "objectiveIds": ["O1"], "kind": "defect",
  "expectedNew": ["path/this/TRD/creates.ts"] }
JSON
)"
```

It checks: grounding present with a `Touches` field, cited paths exist (or are declared new via
`expectedNew`), each task's `Serves` resolves to a stated objective, the `## Verification
Artifacts` section's shape, named skills and cited inputs (contract Section 9a), and the
parser reports no fatal warning.

**This is the one check that catches the failure §5a calls the worst available one.** An
unbolded `- Touches:` parses to EMPTY grounding with only a warning, and at `trivial` there is
no adversarial pass and no audit behind it — so nothing else looks. `expectedNew` matters: omit
a file the TRD creates and the run reports a false "cited path does not exist" against a
correct document.

**`findings` are malformations — fix them and re-run. `advisories` are observations** (a
declared `kind` that does not match the verification section, for instance); they never set
`ok: false`. Report an advisory in one line and continue.

**Do not hand-roll these.** The first live run of this command's predecessor wrote them as an
ad-hoc script and compared `task.serves` as a string when the parser returns an ARRAY — two
false failures on a correct TRD, which is worse than a missing check because it invites
"fixing" a good document to satisfy a broken test.

The one thing the lib cannot judge is whether an objective's *source* is real. Confirm by eye
that each traces to the reproduction, the recorded decision, or you.

### 5b. Phased TRD (`medium`)

At `weight: medium`, the TRD is authored and grounded by the existing `create-trd` workflow
and audited by the existing `audit-trd` workflow, from a durable investigation record this
command writes first.

#### Write the investigation record

The same §3.4 format as the `route:'prd'` record above, with `**Weight**: medium` and
`**Route**: plan`:

```markdown
# Investigation: <slug>

**Kind**: <defect | change | refactor>
**Weight**: medium
**Route**: plan

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | <what must be true> | the reproduction below / your instruction, <date> | <yes, or blank> |

**Must pass** marks the objectives without which the feature does not exist. Write `yes` in
that column for those and leave it blank for the rest. Mark sparingly: a plan that marks
everything marks nothing. A TRD with none marked is valid; a no-PRD derive still covers every
objective, marked or not, with a criterion or an untestable note.

Mark an objective `yes` when its failure would break a main user flow, leave data lost or
corrupted, expose private data, or charge money or AI spend wrongly. The mark is what decides
blocking when the owner sets `Blocking: must-pass only` in `verification.md`: a failing
criterion that proves a marked objective blocks, and any other failure is filed as a defect
issue in the project's declared tracker, so `must-pass only` needs a tracker and nothing else.

## Reproduction | ## Intended Change | ## Behaviour Preserved
<whichever the kind calls for>

## Decision
<the approach chosen; and why an alternative was rejected, if one was>

## Grounding
<per file: what it does now, what to reuse, what this replaces, conventions, hazards>
<each claim marked [ran] / [read] / [inferred]>

## Open Questions
<the table from §3.3, or "none">
```

Write it to `docs/plan/<slug>.investigation.md` **before** the `create-trd` call below — it is
that workflow's only source at this weight, and a run that dies mid-stage must not lose the
investigation (§2.2.5).

##### The kind-specific verification section

Ask `plan-weight.js` what this cell of the grid requires before writing the section:

```bash
node -e '
  const { verification } = require("./.claude/lib/plan-weight");
  console.log(JSON.stringify(verification({ kind: "<kind>", weight: "medium", openQuestionCount: <n> }), null, 2));
'
```

Write the section its `section` field names (`## Reproduction` / `## Intended Change` /
`## Behaviour Preserved`), and hold every criterion in it to §5a's rule unchanged: it must be
able to **fail** if the fix does nothing.

For `kind: refactor` at `medium` — the one cell where `afterRun` and `surfaceCheck` are both
true (AC-F3.1, AC-F3.2; this is what OQ-T3 resolved against this TRD's original assumption) —
the section carries all three:

```markdown
## Behaviour Preserved

Tests that pass BEFORE this change:
  <command>            [ran <date>]

Tests that pass AFTER this change:
  <command>            [ran <date>]

Public surface that must not move:
  <exported symbol / signature / observable output>
```

For `kind: change`, `beforeRunForbidden` is true (AC-F3.3) — `## Intended Change` states the
decided outcome only; there is nothing to preserve, only something new to reach, so no before-
run belongs in it. For `kind: defect`, `rootCauseRequired` is true (AC-F3.4) —
`## Reproduction`'s root-cause line carries its `[ran]`/`[inferred]` marker exactly as Step 2a
requires for the light-TRD path.

#### Author and ground: `Workflow(create-trd)`

```
Workflow({ name: "create-trd", args: {
  prd: "docs/plan/<slug>.investigation.md",
  trd: "docs/TRD/<slug>.md",
  feature: "<slug>",
  design: { dir: "docs/ui/<slug>", boards: [...], data: "docs/ui/<slug>/grounding/data.md" },  // only with --design
  project: "<PROJECT_ROOT, or '' for this repo>",
  beads: true,  // the result of `node .claude/lib/beads.js enabled` ({"enabled":true} is true, anything else false), resolved once and passed as a boolean
  grounding_dir: ".trd-state/<slug>/findings/grounding/<UTC stamp>",
} })
```

`grounding_dir` is a fresh directory per run (stamp like `20261030T101500Z`): the grounding
agents write their blocks there and the workflow never writes them into the TRD. Right after
the call returns, put them in with:

```bash
node .claude/lib/trd-grounding.js assemble --trd docs/TRD/<slug>.md --dir .trd-state/<slug>/findings/grounding/<UTC stamp>
```

`args.prd` is read generically as "the source path" (`create-trd.js`'s `SOURCES` template) —
it does not require the file to literally be a PRD, so the investigation record fits with no
special-casing. The call hard-fails without `trd`, and without one of `prd`/`transcript`
(`create-trd.js:61-70`) — the write above must have already happened. Its Author and Ground
stages together ARE `stages()`'s `'author-trd'` and `'ground'` entries for this weight; no
separate call exists for `'ground'` because the workflow already performs it internally.

Print the workflow's own readout summary, not the whole thing (`command-status.md`: one
screen) — findings and grounding stay on disk, which is that command's own stated reason for
keeping them out of a fork.

#### Step 6 runs next, unchanged

`medium`'s stage list includes `'adversarial'` (`stages()`, §3.1), so **Step 6, above, runs
here as written** — the same code-reviewer pass that judges a `small` TRD now judges the
phased TRD `Workflow(create-trd)` just wrote, plus the investigation record beside it. Nothing
new to build: Step 6 already reads "the TRD" generically and does not care which format it is.
Apply its clearly-correct findings before continuing.

#### Verify: `Workflow(audit-trd)`

Once Step 6's findings are applied, run the one stage the grid grants to no other weight
(`'audit'` appears in no stage list but `medium`'s — AC-F2.5):

```
Workflow({ name: "audit-trd", args: {
  trd: "docs/TRD/<slug>.md",
  source: "docs/plan/<slug>.investigation.md",
  project: "<PROJECT_ROOT, or '' for this repo>",
} })
```

Use the **same** `<slug>` in both calls above. `audit-trd` takes no `feature` argument — only
`trd`, `source` and `project` (`audit-trd.js:41-44`); it derives its own feature slug from the
TRD path (`TRD.match(/([^/]+)\.[^./]+$/)`, `audit-trd.js:39`) to locate
`.trd-state/<feature>/findings/grounding.json`. So the slug create-trd was given as `feature`
and the basename of the TRD path must agree, or that state silently splits across two
directories. The workflow applies what survives checking and rewrites the
TRD's `## Could Not Verify` section in place.

#### `/refine-trd` — named, never invoked

```bash
node -e '
  const { verification } = require("./.claude/lib/plan-weight");
  console.log(JSON.stringify(verification({ kind: "<kind>", weight: "medium", openQuestionCount: <n> }).refineTrdRecommended));
'
```

When this is `true` — `kind: change`, at least one open question still stands after the audit
above (AC-F6.3) — the readout's **NEXT** line names it:

```
NEXT: /refine-trd docs/TRD/<slug>.md — <n> open question(s) the audit could not resolve
```

**Do not call `/refine-trd` and do not wait for it.** It appears only as this one line of
readout text, per §3.6 — `/refine-trd` stays interactive precisely so a human is the one who
answers it, which is the same reason it is the one command `autonomy.md` exempts outright.

On the spec path (§2g), run **Step 6a** before Step 7: the TRD's Objectives are written by the
library after `audit-trd`, never by the model.

Once `Workflow(audit-trd)` returns, read the grounding back. Step 6 and `audit-trd` both
rewrite whole sections, so this — not `assemble`, and not before the audit — is the first point
the TRD's grounding is final:

```bash
node .claude/lib/trd-grounding.js report --trd docs/TRD/<slug>.md
```

Take the grounded count, the `ungrounded` list and the deferred check from it, as
`create-trd.md`'s "Grounding report" section describes: compare its `deferred` ids with the
workflow's returned `deferred` ids; `sizing` of `missing` or `invalid` is reported in the
readout's ISSUES, never read as nothing deferred; a non-empty `ungrounded` list is reported in
ISSUES, never STUCK.

That done, this weight's own work is done. Converge to **Step 7** below like every other path,
with its `plan()` call now carrying `weight: "medium"`.

---

## Step 6: Adversarial pass (`small`, `medium`)

**Runs whenever `stages()` (Step 4) returned `'adversarial'` in the list — `trivial` never
reaches this step.** The checks a TRD passes prove it is well-formed. They cannot tell whether
the fix is *right*.

```
Agent(subagent_type="code-reviewer", prompt="<the TRD> +
  Judge FIVE things and nothing else:
   1. Root cause or symptom — does this address the mechanism, or the place the error surfaced?
   2. Regression — for each caller the grounding identified, does the change hold?
   3. Is there a simpler correct fix? A clever small diff is a smell.
   4. Does it contradict local convention? A fix fighting the surrounding code usually
      means the root cause was misread.
   5. Does the declared `kind` match what the diff actually does? If nothing observable
      changes, a reviewer would call it a refactor whatever it was declared — and the
      coverage rule is scored differently for those. **SAY SO IF IT DIFFERS; do not
      override it.** The author may well have a reason, and the call is theirs. This is
      one line in the report, not a veto.
  Report findings only. Do not edit.")
```

**Its verdict can send you back to Step 4, and only that direction.** If it finds the root
cause is inferred rather than demonstrated, re-weigh — the honest answer may now be heavier
than first decided. This is what stops the command talking itself into acting unattended on a
guess.

**The adversarial pass runs ONCE.** Re-running Step 4 re-decides the weight; it does not
re-enter this step. There is nothing to re-review — the TRD has not changed, only the weight
input the pass corrected — and a pass that could re-trigger itself has no termination
condition.

Apply clearly-correct findings; report the rest in `## Could Not Verify`.

---

## Step 6a: Lock the objectives (spec path only)

**Skip this step unless §2g applied.** Run it once the TRD is final, **after the last model
writer**: after `audit-trd` at medium, after Step 6's findings are applied at small, after
§5a.1's checks at trivial. Both `create-trd`'s author and `audit-trd` rewrite whole sections, so
anything written earlier would pass through a model again. Skip the `render-objectives` call when
no core TRD exists.

```bash
node .claude/lib/spec-scope.js render-objectives --spec <spec> --section "<section heading>" --ids <core ids> --trd docs/TRD/<slug>.md
node .claude/lib/spec-scope.js check --spec <spec> --section "<section heading>" --sweep docs/plan/<slug>.sweep.md --trd docs/TRD/<slug>.md
```

`render-objectives` replaces the `## Objectives` table with the core criteria and the guards,
copied from the spec, and sets the `**Source spec**:` header. It keeps any `Must pass` mark an
id already has in the TRD, so a mark survives a re-render. `check` reads the written
documents (omit `--sweep` when no sweep file exists, `--trd` when no core TRD does) and reports
`missing`, `duplicated`, `added`, `reworded` and `noHeader` by id. **When it is not `ok`, stop
with `COMMAND STUCK: /plan`, naming each problem and its id.** Do not edit the documents by hand
to satisfy it.

---

## Step 7: Implement, or stop — the lib decides, you execute

**Every path converges here** — `trivial`, `small`, and (once its own stages finish) `medium`.

**On the spec path with no core TRD** (every criterion swept) there is no TRD for the check below
to read. Read §5b on its own instead, so an unreadable list still stops the run:

```bash
node .claude/lib/functional-verification.js read-never-unattended .claude/rules/verification.md
```

Pass its `status` as `neverUnattendedStatus` and `"neverUnattendedHit": []`. `invalid` stops
here exactly as described below; `absent` gets the same one readout line.

`neverUnattendedHit` comes from the owner's never-unattended path list, `.claude/rules/verification.md`
§5b. One call gathers this run's touched files from the TRD's own grounding and matches them
against it — the model gathers neither the paths nor the files:

```bash
node .claude/lib/functional-verification.js check-never-unattended docs/TRD/<slug>.md .claude/rules/verification.md
```

This prints `{ hits, status, raw, touches }`. `status: 'invalid'` means the check could not be
made: §5b could not be read, or the TRD itself could not (`cannot read TRD ...` in `raw`). Name
`raw` in the readout and **still make the `plan()` call below**, passing that status: only
`plan()` looks for a missing TRD and returns the right ending. It looks only with
`"implement": true`, so on a run without `--implement` whose `raw` starts `cannot read TRD`,
first write the TRD as the missing-record retry below describes and re-run this check. On
`invalid`, whatever `plan()` returns, **stop here; do not chain into `/implement-trd`**; the one way on is the missing-record
retry below, which re-runs this check. `status: 'absent'` means the project has no §5b at all — proceed, but add one readout
line: "no never-unattended list declared — run `/verification-setup`." `status: 'none'` and
`status: 'declared'` with an empty `hits` both mean no brake; say nothing extra.

Pass `hits` as `neverUnattendedHit` and `status` as `neverUnattendedStatus` — `plan()` itself
refuses to chain on `'invalid'`, so the stop above does not rest on this prose alone. Run it
from the project root: with `"implement": true` it checks that the records covering the work are
on disk.

```bash
node -e '
  const { plan } = require("./.claude/lib/fix-plan");
  console.log(JSON.stringify(plan(JSON.parse(process.argv[1])), null, 2));
' "$(cat <<'JSON'
{ "weight": "small", "route": "plan", "implement": false, "kind": "defect", "slug": "<slug>",
  "neverUnattendedHit": [], "neverUnattendedStatus": "none" }
JSON
)"
```

**Spec path (§2g): add `"sweepList": true, "coreTrd": true` (`false` when every criterion is
swept) to that object.** With a sweep list `plan()` writes no state pointer and keeps a TRD only
when `coreTrd` is true. Without `--implement` (or with a never-unattended hit, or an `invalid`
list) its banner gives the steps in order: `/sweep`, `/verify-build` on the sweep file, commit
the swept fixes, then `/implement-trd` (omitted without a core TRD). Print that order in the
readout's NEXT, one fenced block per slash command and the commit as a plain line. With
`--implement` and an empty brake it returns `chain: true` with `chainSkill: null` and a
`chainSteps` lookup: run **Step 7a** instead.

Then do exactly what `plan()` returns, and nothing else (one stated exception: the
missing-record refusal, below the table):

| Field | Meaning |
|---|---|
| `writeTrd` | whether a TRD stays on disk for this path |
| `writePointer` | write `.trd-state/current.json` only when **work actually begins** |
| `chain` + `chainSkill` + `chainArgs` | when `chainSkill` is not `null`: `Skill({ skill: chainSkill, args: chainArgs })` (append `--publish` to `chainArgs` when this run carried it). `chain: true` with `chainSkill: null` is the sweep chain: Step 7a |
| `handoffLine` | emit before chaining |
| `banner` / `bannerBody` | emit as the LAST line — **or `null`, meaning emit nothing** |
| `notify` | run `.claude/hooks/notify-complete.sh "plan" "<status>" "<summary>"`, where `<status>` is `notifyStatus` when `plan()` returns one, else `complete` |
| `verificationSection` | which TRD section carries the success definition, per kind |

**The missing-record refusal** (`notifyStatus: "stuck"`, a `COMMAND STUCK` banner naming a file
that is not on disk) is recoverable once. Do not emit that banner or run `notify` yet. Write the
missing record the way this command writes it (the TRD per Step 5, with the checks this weight
earns; the sweep file with `render-sweep`, §2g; on the spec path, then Step 6a's
`render-objectives` and `check`), re-run the never-unattended check above, and call
`plan()` once more with the new result. Do what the second call returns; if it refuses again, end
with its `COMMAND STUCK` banner and `stuck` signal. Never get past the refusal by making the edits
yourself.

**The chained `/implement-trd` runs its own verification loop, and nothing substitutes for it.**
When this run chains, the loop in `/implement-trd` Step 8 is the only verification: a scripted
check, a Playwright script or the unit tests never stand in for it, and this command runs none
of its own. Step 8 ends without the `Workflow` call only through its listed exits, each of which
records a `not-run`; so when the chain returns, take the verification outcome from
`/implement-trd`'s record, never from a check run here.

**Do not re-derive any of this in prose, and do not second-guess a `null` banner.**
`banner: null` on a chained run is correct: `command-status.md` forbids anything following
`COMMAND COMPLETE`, and whichever command the chain lands in emits the run's terminator.
`Skill()` loads into THIS session, so control returns here when it finishes — **after the
`implement` step's `Skill()` (the `/implement-trd` hand-off) returns, the run is over. Emit
nothing.** This applies to that step only: the `sweep` and `verify` steps of Step 7a return to
the loop, and a `chainSkill: null` plan has no `Skill()` of its own to wait for.

### Step 7a: The sweep chain (`chain: true`, `chainSkill: null`)

`chainSteps` is a lookup of skill and args per step (`sweep`, `verify`, `implement`), never an
order. **`sweepChainNext` in `fix-plan.js` is the only sequencer**: it decides each step after
the one that just finished, so a fold-back that creates a core TRD is followed correctly. It is
pure and reads no file, so this command reads the disk and passes the values in. The chain runs
because `--implement` asked for it (`autonomy.md`).

1. **Branch.** Before `/sweep`, so the sweep commit never lands on the default branch:
   `git switch feature/<slug>/impl 2>/dev/null || git switch -c feature/<slug>/impl`. Then print
   `handoffLine`.
2. **Loop.** Start with `/sweep` (the only step with no predecessor), then repeat: call
   `sweepChainNext`, run the action it returns, call it again with `after` set to the step that
   just finished.

```bash
node -e '
  const { sweepChainNext } = require("./.claude/lib/fix-plan");
  console.log(JSON.stringify(sweepChainNext(JSON.parse(process.argv[1]))));
' '<payload>'
```

   The payload carries exactly the keys in `SWEEP_CHAIN_INPUTS` (exported by `fix-plan.js`) and
   no others. **Immediately before every call, check whether `docs/TRD/<slug>.md` exists
   (`test -e`) and pass it as `coreTrdExists`**; `fix-plan.js` never looks. Inner commands skip
   `notify-complete.sh`, because it marks the run finished and would switch off the autonomy
   judge for the rest of the chain.

3. **`sweep` and `verify`.** Run `Skill({ skill: chainSteps.<step>.skill, args:
   chainSteps.<step>.args })`; those args are the only calls that carry `--chained`. When this
   run carried `--publish`, append it to the `verify` step's args and to the `implement` step's
   args (step 7), never to `/sweep`'s: `/sweep` publishes nothing and reads every token it does not strip as part of the
   issue list.
   - Before `/sweep`, record `git status --porcelain --untracked-files=all` and, for every path
     it lists, `git hash-object <path>` (a path that no longer exists records "absent"). Before
     `/verify-build`, record the time.
   - After `/sweep`, read `.trd-state/<slug>-sweep/sweep-result.json` for `notSweepItems` and
     `overlap`.
   - After `/verify-build`, take `verificationOutcome` from the outcome word on its
     `[STATUS: /verify-build] RETURN →` line first. Failing that, read
     `.trd-state/<slug>-sweep/verification-state.json` **only if it is newer than the time
     recorded before the step**; its `outcome` is `verificationOutcome`. A state file that is
     not newer is no outcome: pass `null`. Also set two booleans: `verifyEndedBySetup` is true
     when the workflow return `/verify-build` received had `setup.problems` non-empty, and
     `coverageShortByEnvironmentOnly` is true when, in that newer state file, every criterion
     that is not `met` is `not_verifiable` with cause `environment-unreachable` or
     `capability-absent`. Only exactly `satisfied` passes unflagged; three cases pass flagged instead of
     stopping: `setup-failure`, `null` with `verifyEndedBySetup`, and `insufficient-coverage`
     with `coverageShortByEnvironmentOnly`. That `verify` action carries a `flag`; keep it and
     pass it back as `carriedFlag` on the `commit` call. Any other outcome stops.
   - **Changed files** are found by comparing content, not just status lines: run
     `git status --porcelain --untracked-files=all` again, and a path is changed when its
     status line is new or different, or its `git hash-object` differs from the recorded one.
     `--untracked-files=all` stops a new file inside an untracked directory hiding behind the
     directory's line. A changed file that was already dirty before the sweep is committed
     whole, and the readout names it as carrying earlier uncommitted edits.
   - **The brake over the changed paths** (before `verify`'s and `fold-back`'s next call):
     `node .claude/lib/functional-verification.js check-never-unattended --files "<changed,paths>" .claude/rules/verification.md`;
     pass `hits` as `sweepNeverUnattendedHit` and `status` as `sweepNeverUnattendedStatus`.
     Always quote the list: when the sweep changed nothing it is `--files ""`, and an unquoted
     empty list drops the argument, so the verification path is read as the list and the
     call fails with usage.
4. **`fold-back`** (the action carries the `ids` to move). Happens at most once per run and
   never re-runs `/sweep`. In Step 6a's order: `render-sweep` with the remaining sweep ids and
   `--core-trd docs/TRD/<slug>.md` (skipped when no sweep id remains: the sweep file stays as
   `/sweep` read it); a task row and grounding block per folded criterion, or a light core TRD
   per Step 5a when none existed; `audit-trd` once more, at medium only; `render-objectives`;
   §5a.1's checks; Step 6a's `check`; then the never-unattended check on the core TRD
   (`check-never-unattended docs/TRD/<slug>.md .claude/rules/verification.md`, passed as
   `coreNeverUnattendedHit` and `coreNeverUnattendedStatus`). Pass the sweep ids still in the
   sweep file as `sweepIdsLeft`. A failing `check` is `COMMAND STUCK: /plan`, as in Step 6a.
5. **`commit`.** The list is the changed paths and the sweep file. The sweep's records folder
   is not committed: write it to its records ref once, after the commit step
   (`node .claude/lib/record-ref.js write --state-dir .trd-state/<slug>-sweep --command /plan --step "sweep fixes"`).
   **Before `git add`, run the brake over that whole list**, not just the changed paths:
   `node .claude/lib/functional-verification.js check-never-unattended --files "<changed,paths>,<sweep file>,.trd-state/<slug>-sweep/" .claude/rules/verification.md`.
   When `hits` is non-empty or `status` is `invalid`, do not stage or commit: leave the fixes
   uncommitted, print the readout naming the matched paths (or the invalid list) and end with
   `COMMAND STUCK: /plan`, running `.claude/hooks/notify-complete.sh "plan" "stuck" "<summary>"`.
   Otherwise stage by pathspec, never `git add -A`: `git add -- <list>` then
   `git commit -m "fix(<slug>): swept fixes" -- <list>`. When nothing is staged for that list
   (`git diff --cached --quiet -- <list>`), skip the commit and continue; an empty commit is
   never attempted.
6. **`stop`.** Print the readout, then the returned `banner` and `bannerBody`, and run
   `.claude/hooks/notify-complete.sh "plan" "<notifyStatus>" "<summary>"`. A flag, whether
   returned by the action or passed back as `carriedFlag`, goes in the readout's ISSUES.
7. **`implement`.** Run the `implement` step's `Skill()` and emit nothing after it. When the
   action carries a `flag`, append `--sweep-flag "<flag>"` to the args of that `Skill()` call, so
   `/implement-trd` can show the owner that the swept fixes went in unverified. When this run carried
   `--publish`, append it to those args too (`chainArgs` is `null` in the sweep chain, so this is
   the only place it reaches `/implement-trd`).

**`--implement` is the only thing that starts work, and it is honoured at every weight.**
There is no weight at which the flag is refused; there is no weight at which it is implied.
`workBegins` in `fix-plan.js` does not read the weight at all — only whether `--implement` was
passed and whether `neverUnattendedHit` came back empty. A path the owner has named
never-unattended in `verification.md` §5b suppresses the chain regardless of everything else,
with the reason naming the matched paths.

**Why this is a lib call and not a table you read.** These outputs used to be prose in five
different places and disagreed with each other in four of them: `--implement` was honoured in
one branch but not another, the pointer was keyed on a permission rather than on whether work
begins, the handoff was numbered in a way that invited a second banner, and the completion
signal had no guard at all — so a chained run told webhooks "complete" at the moment the work
*began*. One table written five times cannot stay consistent; a function with tests can.

**You can always implement a TRD this command wrote — that is what `/implement-trd` is.** The
TRD is written and on disk; running `/implement-trd docs/TRD/<slug>.md` yourself does
exactly what a `--implement` run would have done.

There is no `--force` flag, and the distinction is narrow but real: the capability is yours
either way, and what the missing flag prevents is **this command** deciding on your behalf
that work should begin. This command's gate constrains what a machine does unattended; it was
never meant to constrain you.

---

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session. Any
section may be "none". No section for what was dispatched or which stages ran: that is in the
transcript and does not change what the owner does next.

STATE carries 2e.1's final `size:` line. DECISIONS carries every
`the description asks for <X> beyond the change; kept / cut` line from 2e.1 and every
predecessor rebuild it flagged, or says none.


## Output discipline (see `.claude/rules/command-status.md`)

### Artifact link (see `.claude/contracts/command-completion.md`)

First read any stored URL: `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind trd`
(empty output means none). Ask first: `node .claude/lib/artifacts.js publish --kind trd` (add `--requested` when this run's arguments carry `--publish`). On `publish: on`, publish the TRD with
`Artifact({ file_path: "docs/TRD/<slug>.md", icon: "document" })` — the markdown FILE, never a
rendering of it — passing the stored URL as `url:` when there is one. Emit the link ABOVE the
banner. A failed publish is one line of prose and nothing more; it never blocks the banner. On `publish: off (…)`, make no publish call and name the local path. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>".

**Then ALWAYS record the document, whether or not publishing is on** (this sits outside the
publish switch): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind trd --path docs/TRD/<slug>.md --command /plan`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). No command writes `artifacts.json` by hand.

**Write the records to the ref before any banner this command emits itself**
(`command-completion.md`, "Run records go to the records ref"), once, after the last
`artifacts.js record`: `node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /plan --step "plan written"`.
A `banner: null` hand-off writes nothing: the chained command writes. A run that wrote nothing
under `.trd-state/` (the pre-triage exit) skips it.

The banner is the LAST line of the final turn, nothing after it. **Step 7's plan decides
whether you emit one at all** — `banner: null` means emit nothing. On unrecoverable failure use
`═══ COMMAND STUCK: /plan ═══` with `Reason:` and `Next:`.

```bash
.claude/hooks/notify-complete.sh "plan" "complete" "<one-line summary>"
```

On a `COMMAND STUCK` ending pass `"stuck"` in place of `"complete"`.

**Never on a handoff to a chained command.** This helper signals completion to webhooks, queues
and tmux panes, and `command-completion.md` Path B requires it fire **exactly once, at the actual
completion moment, never during dispatch**. When the run hands off to a chained command that
prints its own banner (`/implement-trd`), the work is just *beginning* at handoff and that
command fires its own. Call it on every turn that prints
*this* run's banner, among them Step 6a's `check` STUCK, the Step 1.1 early reject, any Step 7 path that stops, and the sweep chain's
`stop` step (7a.6), which ends the run with `/plan`'s own banner.

Call it on the Step 1.1 early reject too. That path ends the command as surely as the others,
and skipping it there makes the completion signal depend on *which* way the command finished.

---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from invocation to its final banner. Do NOT pause to ask
the user to confirm decisions, review artifacts, or verify checkpoints.

`AskUserQuestion` is permitted ONLY for: genuine requirement ambiguity with no default;
information that cannot be derived; a truly irreversible destructive operation; or a STUCK
condition after retries.

**In this command that narrows to exactly two:** an ambiguous subject on a bare invocation
(Step 1), and a STUCK condition. Everything else — which weight, which files, whether to chain —
is decided from evidence and proceeded on.

Forbidden:
- "Should I proceed?" / "Please review before I continue." → no. Decide and continue.
- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- **The declarative forms are the same move and are the ones that slip past**: "I can
  implement this if you want", "say the word and I'll chain into implement", "that's
  available whenever". None is a question; each hands the decision back identically.
