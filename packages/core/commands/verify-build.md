---
name: verify-build
description: Run the functional verification loop on its own — does the delivered software do what the PRD says, checked with artifacts
version: 1.0.0
argument-hint: "[trd-path] [--resume] [--cap N] [--no-fix] [--fix [plan-path]] [--criteria <ids>] [--publish] [--chained]"
category: verification
---

Run the bounded functional-verification loop against already-delivered code.

## User Input

```text
$ARGUMENTS
```

If no TRD path is given, resolve from `.trd-state/current.json`'s `trd`.

`--publish` is a standalone flag token: strip it before reading the path. It asks for the
verification report and check pages to be published even where `ensemble.publishArtifacts`
leaves that kind off by default (`false` still wins). Pass it on to every `/implement-trd` chain
below when this run carried it.

`--chained` is **for callers only** (`/plan --implement` on a sweep list, and `/ship-build`'s
re-verification, each of which runs this command as one step of its own run). Strip it from the
arguments before reading the path, so it is never taken for one. It is honoured **for a sweep
file, or for a TRD run with `--criteria`** (Step 1); on any other input it is stripped and
ignored, and the run is an ordinary one — banner, notification and all. See "`--chained`" below.

`--criteria <ids>` (also for callers; D13) re-verifies only the named criteria of a TRD. Strip
the flag **and its value** (a comma- or space-separated list of criterion ids) before reading
the path, so neither is taken for one. See "`--criteria`" below.

---

## Why this exists separately from `/implement-trd`'s verification pass

The loop is the same loop — one `Workflow(verify-functional, …)` call, identical arguments,
identical outcomes. This command is `/implement-trd`'s Step 8 with nothing else attached.
Functional verification now runs **by default** inside `/implement-trd` (VCON O6), so this
command's reason for existing is no longer "the flag was never passed" — it is that **the
three commonest reasons to want the loop have nothing to do with running an implementation**:

- The implementation ran with **`--no-verify`** (opted out of the now-default pass) and you
  want the check now.
- The loop **crashed or was interrupted** (`outcome: null` in `verification-state.json`), and
  re-running `/implement-trd` to reach it would re-enter the phase loop over already-complete
  tasks. A run that ended **`stalled`** already finished — that is not this case; run
  `/refine-verification`, then this command, whose fix loop (below) runs that plan.
- You **fixed something by hand** — a credential, a config, the environment — and want to
  re-verify without touching implementation at all.

Running `/implement-trd --verify --resume` (the EXPLICIT flag, not the now-default behaviour)
covers the second case, but only because §3.6 step 0's composition gate skips the phase loop;
that is a subtle path to rely on for the ordinary act of "verify what is already built."

**This command never dispatches an implementer itself.** It runs no phase, writes no task
state, and makes no commit beyond the loop's own artifacts — its fix loop (below) chains
`/implement-trd`, which is the implementer; this command still never dispatches one directly.

**It DOES derive the success definition when one is absent** — see step 3. That is the whole
point of the command: the case it exists for is a run that used `--no-verify`, or one whose
loop crashed out, and in both the definition was never produced. A `/verify-build` that
refuses to derive can only ever run second, after a verification pass that already did the
work, which is precisely when you would not need it.

---

## Steps

### 1. Resolve the TRD and feature

Explicit path argument wins; otherwise `.trd-state/current.json`'s `trd`. The feature slug is
the TRD basename. No branch derivation — you are verifying what is on disk now.

**A sweep file is accepted in place of a TRD** — a path ending `.sweep.md` (`docs/plan/<slug>.sweep.md`,
written by `/plan` from a spec). Then the feature is `<slug>-sweep` (so its state directory is
never the core feature's, and a stale `success-definition.md` there cannot be reused), `cap` is
`1`, `prd_path` is the sweep file's path, and the fix loop is skipped (see "A sweep file" in
step 3a and the Readout). `<slug>` is the file's name before `.sweep.md`.

**`--chained` on a sweep file, or on a TRD with `--criteria`, turns the run into one step of
its caller's run** (see "`--chained`" below); those are the only inputs it changes anything for.

**`--criteria <ids>` on a TRD runs a subset** (see "`--criteria`" below). It is meaningless on a
sweep file (a sweep has no criteria to name, so nothing re-runs): ignore it there.

### 1a. Choose the rerun scope, and continue a restarted run

Read `.claude/contracts/rerun-scope.md` (`rerun-scope`) before the run starts anything. It applies
whenever `.trd-state/<feature>/verification-state.json` or a report from an earlier run exists;
a first run on a feature with neither has nothing to scope and skips this step.

1. **A restarted session continues, it does not start over.** A plain `/verify-build` that finds
   a state file whose `outcome` is `null` is the run that stopped mid-loop: treat it as
   `--resume` (the `--resume` section below), so the `met` entries carry forward and only the
   open criteria are walked. Say so in DECISIONS. Only a state file with an outcome (or none)
   starts a fresh loop.
2. **Otherwise read the change and choose.** Anchor and "related" are the contract's row for
   `/verify-build`: `node .claude/lib/rerun-scope.js changed --anchor <anchor>`, then choose
   `none`, `targeted` or `full`. `none`: run nothing and say the earlier report stands.
   `targeted`: carry the earlier `met` entries forward as `--resume` does and walk the open
   criteria and those the changed files can reach. `full`: walk every criterion, as before.
3. **Unsure?** Ask once, with your default scope, when interactive; under `--chained` stop
   with `COMMAND STUCK` carrying the question and the default (the contract's "When you are
   unsure").
4. **Record it.** DECISIONS carries the contract's one-line `Rerun scope:` statement.

### 1b. Check the run limit

A feature gets a limited number of counted verification runs (`ensemble.verificationRunLimit`,
default 2; cap-verification-runs-per-feature D4, D7). Ask as soon as the scope is known to be
`targeted` or `full` (a scope question in step 1a can still come first), before step 2 spends an
environment check on a run that would be refused. This step runs even on a first `/verify-build`
of a feature whose `implement.json` already lists runs, so it is its own step, not a part of 1a:

```bash
node .claude/lib/verification-runs.js check --state-dir .trd-state/<feature>
```

It prints `{"count","limit","allowed","continuing","runs"}`. Skipped entirely, because these are
**not counted**:

- rerun scope `none` is not counted (nothing runs; the earlier report stands, so there is nothing to refuse);
- a sweep file (feature `<slug>-sweep`) is not counted;
- `--criteria` is not counted (a custody re-proof, its one retry included, is never a counted run).

**A resume of an interrupted run (`outcome: null`)** (step 1a.1's automatic resume, or `--resume`
on a state file whose `outcome` is `null`) is not a new run: `check` passes it as `"continuing":
true`, `allowed: true`. A `--resume` of a state file that has an outcome starts a fresh run
(the `--resume` section), so it is checked and counted like a plain run. `--chained` on a TRD
alone is ignored (the run is ordinary), so that run is counted too.

`allowed: true`: copy the printed `runs` into `state.functional_verification.runs` and go on to
step 2. Exit code 2 means `ensemble.verificationRunLimit` is invalid: end `COMMAND STUCK:
/verify-build` with the printed `error` as the Reason. `allowed: false` is a refusal (D8): the
feature has already had `limit` runs, and nothing is dispatched. Then, in order:

1. `node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>` (a fresh worktree needs
   the records restored so the request is complete; `failed` is one ISSUES line).
2. `node .claude/lib/verification-runs.js request --state-dir .trd-state/<feature> --command /verify-build`
   writes `.trd-state/<feature>/ruling-request.md`, everything still open and the three outcomes
   (ship, fix, drop) the product PM can rule.
3. Record and publish it as the "Artifact link" section says (kind `ruling-request`), then the one
   records-ref write.
4. End the run, writing no `verification-plan.md` and building nothing:

```
═══ COMMAND STUCK: /verify-build ═══
Reason: verification run limit reached (<n> of <limit> runs)
Next:   rule on .trd-state/<feature>/ruling-request.md (<link, when published>)
```

   Then, on the same turn, `.claude/hooks/notify-complete.sh "verify-build" "stuck" "verification run limit reached"`
   (it closes the command's run record, as on every other STUCK ending).

### 2. Preflight the environment

**Identical to `/implement-trd` §3.6a — read that section and follow it.** No criteria exist
yet at this point (that only changes at step 3/3a, below), so this step classifies
ENVIRONMENTS only, by policy (D17): run `node .claude/lib/owner-rules.js resolve` first, as §3.6a does (this step runs it itself, including under `--chained` on a sweep file, which runs its own step 2), then read §1 of the copy `node .claude/lib/owner-rules.js path verification.md` prints and mark each
declared environment `usable`, `unusable` or `needs-owner`, as §3.6a defines those. It never
asks whether anything is up; the loop's setup check decides that before every attempt. Persist
the per-environment result and the `target` exactly as §3.6a documents
(`state.functional_verification.environments`, set in memory then saved). Report the file's
shape too, exactly as §3.6a's `missingSections`-derived reporting does — naming
`/verification-setup` and whichever sections are missing (D10, D11) — not a fixed sentence.
Partial verification with stated gaps beats none.

**Nothing is asked in any mode (D1).** An environment that needs the owner takes the default —
its criteria resolve `not_verifiable` — and ISSUES names it and the one thing the owner must
supply. Each owner-rules notice `resolve` printed is also an ISSUES line in the readout (the owner acts: push or merge the rule change, or rebase the branch); a notice never stops the run. **Under the fix loop (the default whenever a plan is present, unless `--no-fix` was
passed) and under `--chained` (a sweep file; see below),** the need is also recorded as a
`verification.md` discovery exactly as the fix loop's step 2 records one (D13: `kind: 'gap',
blocksFeature: false, file: '.claude/rules/verification.md'`), named in ISSUES for "the owner,
at the next bridge". The owner answers it in `/refine-verification`, not mid-run.

### 3. Read the inputs from disk

First restore the feature's records if this worktree lacks them (`--resume` needs
`verification-state.json`):

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as today. A `failed` outcome is one ISSUES line, "records ref could not be fetched".

Exactly the inputs §8.1–§8.3 assemble. Read those sections for how each is derived rather than
restating the derivations here.

**The argument LIST itself is now restated deliberately, at §4.** That reverses the earlier rule
and the reversal is the point: pointing at "every field §3.3 names" across two documents without
naming any of them required reconstructing a 15-field object from prose on every run, and a
dropped `statePath` is how that failed in the field. Drift is the cost, and it is the cheaper
one — a drifted list is visible in a diff, whereas a reconstruction that silently omits a field
is visible only when the workflow crashes. §3.3 of `docs/TRD/functional-verification.md` remains
the authority on what the fields ARE; §4 is the dispatch, not a competing spec.

- `.trd-state/<feature>/success-definition.md` — **present → use it. Absent → DERIVE it,
  then proceed.** See 3a.
- `.claude/verification-notes.md`, the stack hints, the contract text, the copy `node .claude/lib/owner-rules.js path verification.md` prints
- `.trd-state/<feature>/verification-state.json` — for `--resume`
- `since` — resolved per §8.3
- `checks`, `checkComments`, `pagesDir` — resolved at step 3b, below (identical to
  `/implement-trd` §8.1b), once `criteria` exists
- `exerciseLanes`, `refreshCommand`, `fullRunCommand` — resolved at step 3c, below (identical to
  `/implement-trd` §8.1a), once `criteria` exists
- **`prd_path`** — bind it HERE, because §4's dispatch passes it and 3a runs on only one
  branch. Read `.trd-state/<feature>/implement.json`'s `functional_verification.prd_path` when
  that file and key exist and the value is non-null; otherwise `""`. Note the key is written
  only by an `/implement-trd` run whose verification pass actually ran (i.e. not
  `--no-verify`), and this command's primary case is a run made with `--no-verify` — so `""`
  is the ordinary outcome here, not the exceptional one.

  It is a **display string for the report header** — nothing resolves it to a file — so `""`
  yields a blank `**Source PRD**:` field and nothing else. Leaving it unbound is not the
  catastrophe an earlier draft of this line claimed: `verify-functional.js` reads it as
  `a.prd || ''`, so unbound and `""` render identically. The reason to bind it is the positive
  one — when a source IS known, the header should name it instead of going blank.

### 3a. Absent definition → derive it, in the FOREGROUND

**A spec-sourced input is never derived.** Two inputs carry criteria that are already written
down, verbatim, in a spec: a sweep file (`.sweep.md`), and a TRD whose header has a
`**Source spec**: <path> § <section>` line. For either, write the definition with the library
and **skip the rest of 3a** (no source resolution, no agent, no `prd_path` table):

```
node .claude/lib/spec-scope.js source --file <sweep file or TRD>          # → {spec, section[, coreTrd]}
node .claude/lib/spec-scope.js extract --file <sweep file>                # sweep: the ids it lists
node .claude/lib/spec-scope.js criteria --spec <spec> --section <section> --ids <ids> \
     --feature <feature> [--trd <TRD>] --out .trd-state/<feature>/success-definition.md
```

Once `criteria` has written the file, record it (see "Record the success definition", below).

Pass `--trd <TRD>` for a TRD only (it copies each must-pass objective's id into its criterion's
`Must pass` cell, exactly as `/implement-trd` §3.6 step 1 does); never for a sweep file, which
has no Objectives and declares no must-pass (D19).

For a TRD, `<ids>` are the Objectives table's ids (guards included — the library skips them
and adds every guard itself), plus every id the sweep file lists when `docs/plan/<feature>.sweep.md`
exists, exactly as `/implement-trd` §3.6 step 1 does — the two commands must write the same
definition for the same TRD. The file carries `**Source kind**: spec`. A sweep file's ids are the criteria it
lists under `## Acceptance criteria`. An exit 1 from `source` on a TRD means it has no
`**Source spec**:` line, which sends you back to the ordinary derive below.

**A sweep file runs as its own feature, one iteration, no fix.** Dispatch step 4 with
`feature: "<slug>-sweep"`, `cap: 1`, `prd: <the sweep file's path>`, and `definitionPath` /
`statePath` / `reportPath` / `evidenceDir` under `.trd-state/<slug>-sweep/`. With `cap: 1`
`decideNext` stops before it would dispatch Debug, so nothing is fixed in place: a criterion
that fails is a sweep item that did not work, and goes back through `/sweep`. **Skip the fix
loop entirely** (it would chain `implement-trd <trd> --reconcile`, which must never be handed
a sweep file), and never point NEXT at `/refine-verification` or `/audit-build`.

**After a satisfied sweep run, carry the evidence to the core.** The core TRD is the sweep
file's `coreTrd` (from `source` above); unless it is `none`, its feature slug is that TRD's
basename. Read `.trd-state/<slug>-sweep/sweep-result.json` (`fixed`: criterion id → files its
fix changed; written by `/sweep`) and the run's `verification-state.json`. For each criterion
that is `met` and has an `artifact`, record it in the CORE feature's manifest — not the
sweep's, because the core's own run reads `liveEvidence` from there (§8.3):

```
node .claude/lib/live-evidence.js record --state-dir .trd-state/<core-slug> --task <criterion id> \
     --artifact <that criterion's artifact> --covers <that criterion's files from sweep-result.json, comma-separated>
```

The core's success definition includes the swept criteria and the evidence checker reuses an
artifact while its covered files are byte-identical, so nothing is captured twice when the
split was right, and a swept criterion is re-proven if the core touched its files. A criterion
with no entry in `fixed` (already fine) has no changed files to cover and is not recorded. A
record the library rejects goes in ISSUES with its reason; it does not fail the run.

Resolve the source exactly as `/implement-trd` §3.6 step 1 does — PRD, else the TRD's
`## Reproduction`, `## Intended Change` or `## Behaviour Preserved`. **No source at all →
`not run: no success definition derivable`, and STOP**; that one is a real dead end, because
nothing states what success means.

With a source, write it to a file and pass the file's path, never the pasted text: a TRD
section source goes to `.trd-state/<feature>/derive-source.md` (the section only, never the
TRD), and a PRD source is passed by its own path. Then dispatch the same agent §3.6
dispatches, with the same contract text, and **wait for it**:

```
Agent(subagent_type="product-manager",
      prompt="<packages/core/contracts/functional-verification.md text> + <source file path: .trd-state/<feature>/derive-source.md, or the PRD's path> + <objectives: id and text only, listed by source kind as below> + <output path .trd-state/<feature>/success-definition.md>")
```

The objectives are read and passed exactly as `/implement-trd` §3.6 step 2a does it
(`node .claude/lib/spec-scope.js objectives --trd <TRD>`), each as its `id` and `text` and
nothing else. For a TRD section source (`reproduction`, `intended-change`,
`behaviour-preserved`) pass every objective, in two lists labelled "Must-pass objectives"
(entries with `mustPass: true`) and "Other objectives" (the rest). For a PRD source pass only the
entries with `mustPass: true`, an empty block when none is marked. The prompt still carries no
Source column, no plan, no task list, no TRD path and no TRD excerpt beyond the section file.
It names no value for the definition's `**Source**` header either: on a section source the
deriver writes the section label alone (`§Reproduction`, `§Intended Change`, `§Behaviour
Preserved`), as the contract says. The TRD path goes only into `prd_path`, below, which the
report header reads.

**Foreground, not background — the same fallback `/implement-trd` §8.1 now takes.** §3.6
backgrounds the derive because it has a phase loop to get on with; Step 8 cannot wait for that
background agent, since no attested primitive lets a lead block on a specific background
`Agent`, so when its file is missing §8.1 re-derives once in the foreground, as this step does.
This command has nothing else to do, so it simply waits, and both objections evaporate:

- *nothing to race* — no derive was dispatched earlier in this run, so an absent file here
  means "never asked for", not "the agent died".
- *not a second production path* — it is the SAME agent with the SAME contract, invoked from a
  different command. The objection §8.1 raises is to deriving **inline**, in the orchestrator's
  own context without the contract's mandatory-citation discipline. Passing the contract to the
  contract's own agent is that discipline, not a bypass of it.

**Bind `prd_path` when you resolve the source — 3a is the branch that knows it.** Step 3's
read yields `""` here by construction (no run's verification pass wrote the key — `--no-verify`
was set, or the run predates this command's invocation), so if 3a does not set it the header
goes blank even though a source WAS found — the one case this whole binding exists for.

Set it exactly as `/implement-trd` §3.6 does, and note the shape differs by source kind:

| Source kind | `prd_path` |
|---|---|
| `prd` | the PRD path |
| `reproduction` / `intended-change` / `behaviour-preserved` | the **TRD path plus the section name** — e.g. `docs/TRD/foo.md ## Reproduction` |

**Never the section's body text.** It is a one-line display string, interpolated into the
report header without escaping; a multi-line section body would break the header block. The
qualification matters because "the source it resolved" reads naturally as the extracted TEXT
for section kinds — which is what you pass to the derive AGENT, and is not what you pass here.

**`not run: no definition produced` survives, narrowed:** it now means the derive ran and wrote
nothing — the agent died, or found no criterion satisfying the citation rule and wrote a file
you should read. It no longer means "nobody ever asked".

**Reported from the field, 2026-08-23.** A run of `/implement-trd` with `--no-verify` was
followed by `/verify-build`, which stopped at `no definition produced` and declined to derive,
citing Step 8's reasoning. The reasoning was inherited without checking whether its premises
held here. They did not.

**Record the success definition.** Once the file exists, whether found present at step 3,
written by the spec-scope path or just derived here, record it in the manifest:
`node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind success-definition --path .trd-state/<feature>/success-definition.md --command /verify-build`
(no `--url`: it is not published). A failed record is one line in ISSUES, never STUCK. For a
sweep file (chained or not) the feature is `<slug>-sweep`.

### 3b. Append the check criteria

**Identical to `/implement-trd` §8.1b — read that section and follow it.** `criteria` now
exists (step 3 or 3a); select the checks the TRD's `## Verification Artifacts` section names
(or the same defaults §8.1b applies when it is absent or silent), append their rows, and
resolve `checks`, `checkComments` and `pagesDir` exactly as §8.1b documents. **Stop before
§8.1b's last two steps** (the must-pass-coverage read and the class cross-check): they run at step
3c, once, so they are not run twice.

**Under `--criteria`, skip this step entirely** (no check-skill rows; `checks` is `{}`,
`checkComments` `[]`, `pagesDir` still set, under `reverify/`).

Under the fix loop (below), union the plan's `## Extra checks` table into this selection
first, restricted to rows naming a `check`-role skill in `framework-skills.txt` — a row naming
the `support`-role `verification-setup`, or any other skill whose role is not `check`, is left
out of the selection and reported in ISSUES (D11).

### 3c. Resolve criteria to environments and lanes

**Identical to `/implement-trd` §8.1a — read that section and follow it.** `criteria` now
includes the check rows appended at step 3b, and step 2's per-environment results are on disk
(`.trd-state/<feature>/implement.json`'s `functional_verification.environments`) — bucket each
criterion exercisable / not-verifiable against those results (nothing is asked here
either; step 2 asked nothing), then derive `exerciseLanes`, `refreshCommand`,
`fullRunCommand` and `coverageFloor` from `verification.md` §1a/§2/§5a exactly as §8.1a
documents — `coverageFloor` via `read-coverage-floor`, `null` on an `invalid` line, named in
ISSUES with the same D9 wording. Also `verificationDigest` and `preclassified`, via the two CLI
calls §8.1a step 8 documents (the design-map paths come from step 3b here, as §8.1b step 3
records them).

**Blocking policy — read as `/implement-trd` §8.1a reads it, except that an invalid line ends
this command STUCK (below) rather than rendering a `not run` report.** Run
`node .claude/lib/functional-verification.js read-blocking-policy "$(node .claude/lib/owner-rules.js path verification.md)" --stack "$(node .claude/lib/owner-rules.js path stack.md)"`
and hold its `policy` as `blocking` (`'all'` when none is declared). Hold `blockingNote` as its `waiverRefused` (a string), else `null`: when present, `policy` is already `'all'` (a declared `must-pass` is not applied because no tracker can take the waived failures) and DECISIONS says so. On `status: 'invalid'` the
run ends `═══ COMMAND STUCK: /verify-build ═══`, with `Reason:` naming the raw line
("verification.md's blocking policy does not parse (`<raw>`)") and `Next:` `/verification-setup`;
nothing is dispatched. Under `--chained` it ends on the `RETURN → STUCK: <reason>` line instead.
Under `--criteria` the policy is passed as read; it changes nothing there because the subset is
must-pass criteria.

**Must-pass coverage — identical to `/implement-trd` §8.1b steps 7 and 8; read them and follow
them.** For a TRD, run `node .claude/lib/functional-verification.js must-pass-coverage --trd <TRD>
--definition .trd-state/<feature>/success-definition.md` and hold its `criteria` as `mustPassIds`,
its `uncovered` as `mustPassUncovered`, its `evidenceOnly` as `evidenceOnly` (sent as
`evidenceOnlyIds`) and its `coreCriteria` as `coreCriteria` (sent as `coreMustPassIds`), unchanged
— never read the `Must pass` or `Board class` column yourself — then run §8.1b's class cross-check
against step 3b's `comparisonRows`. A sweep file has no TRD and declares no must-pass (D19): skip
the call and use `[]` for all four.

**Under `--criteria`, 3c's coverage floor and must-pass are overridden** — a subset is not the
whole definition, so a floor measured over it is meaningless: `coverageFloor` is `null`,
`mustPassIds` is the must-pass-coverage `criteria` restricted to the named ids,
`evidenceOnlyIds` is `evidenceOnly` and `coreMustPassIds` is `coreCriteria`, each restricted to the
named ids too, and `mustPassUncovered` is `[]`. `fullRunCommand` is `""` (no end-of-run full deploy).
`preclassified` is `[]` (D25: a subset is not the whole definition, and the workflow throws on a
preclassified id that is not in `criteria`).

### 4. Dispatch

All 34 fields §3.3 of `docs/TRD/functional-verification.md` declares — values from THIS
command's own resolution (Steps 1–3c), not copied from `/implement-trd`:

`criterionCovers` is derived first, from the definition as it now stands (after Step 3 or 3a
and the check rows Step 3b appends), by
`node .claude/lib/live-evidence.js derive-criteria --state-dir <state-dir> --trd <trd> --definition <state-dir>/success-definition.md`
(the same command and flags as `/implement-trd` §8.3). A sweep file has no TRD: pass `{}`. A
non-zero exit passes `{}` and is one ISSUES line, never STUCK. Under `--criteria` derive over the
whole definition (the workflow ignores ids outside the subset) and pass the same value on the retry.

`offHostProofs` is looked up **fresh before every dispatch** and an earlier output is never
reused (CI moves between dispatches), by
`node .claude/lib/functional-verification.js off-host-proofs --trd <trd> --definition <state-dir>/success-definition.md --covers <state-dir>/criterion-covers.json`
(write the derive output above to that file first, or `{}` on a non-zero exit so an earlier
run's covers are never read; pass its `proofs`). That covers the first
dispatch and each fix round's step 4, which re-runs this Step 4 dispatch. Put each `ignored`
entry in ISSUES. A sweep file has no TRD: pass `[]`. A non-zero exit passes `[]` and is one ISSUES
line, never STUCK. Under `--criteria` the call is restricted with `--ids <the named ids>` (the
same restriction applied to `mustPassIds`), and the retry recomputes it with `--ids <retry set>`.
A red proof is re-run, never started over: `gh run rerun <run-id> --job <job-id>` (the entry's `runId` and
`jobId`), or `gh run rerun <run-id> --failed` when `jobId` is null; never `gh workflow run`, which starts a
full manual CI run. An entry reading `baseline` is red on the base branch head too: it is not this
feature's failure and it does not prove the criterion. After a Debug edit, push and wait for the run CI
starts; the earlier run belongs to an earlier commit.

**Start the counted run at the first dispatch only** (D4, D7), immediately before the `Workflow`
call below, with the scope step 1a chose:

```bash
node .claude/lib/verification-runs.js start --state-dir .trd-state/<feature> --command /verify-build --scope <full|targeted>
```

Not at a fix round's step 4 (a round belongs to the run already started), not at the `--criteria`
retry, and not at all under `--criteria` or for a sweep file. Copy the printed `runs` into
`state.functional_verification.runs` right away, so a later in-memory save cannot shorten it.
`continued: true` is a resumed interrupted run: nothing was written, carry on. `allowed: false`
is the step 1b refusal (the library refuses in code too), handled exactly as there.

```javascript
Workflow({ name: "verify-functional", args: {
  criteria,                                                    // §3, from success-definition.md
  contract,                                                    // packages/core/contracts/functional-verification.md text
  notes,                                                        // .claude/verification-notes.md text, or ""
  stackHints,                                                   // stack.md + CLAUDE.md + verification.md excerpts (see /implement-trd §8.3)
  evidenceDir: ".trd-state/<feature>/evidence",
  checker: ".claude/lib/functional-verification.js",
  since,                                                         // resolved per implement-trd.md §8.3 -- max(HEAD commit time, loop start)
  cap: capArg ?? 3,                                              // "--cap N" overrides; default 3
  statePath: ".trd-state/<feature>/verification-state.json",
  reportPath: ".trd-state/<feature>/verification-report.md",
  resume,                                                        // from verification-state.json when --resume and its outcome is null; else null
  project: "",                                                   // set only when the TRD targets a codebase other than this repo
  feature: "<feature>",                                          // TRD basename (Step 1) -- renderReport()'s header
  prd: prd_path,                                                 // bound in Step 3 (implement.json's functional_verification.prd_path, or ""), overwritten by 3a when it runs
  definitionPath: ".trd-state/<feature>/success-definition.md",  // present (Step 3), or just-derived (Step 3a)
  exerciseLanes,                                                 // resolved per implement-trd.md §8.1a (step 3c here) -- verification.md §1a; omitted defaults to one lane of concurrency 1
  refreshCommand,                                                // resolved per implement-trd.md §8.1a (step 3c here) -- verification.md §2's fast refresh, or "" when none is declared
  fullRunCommand,                                                // resolved per implement-trd.md §8.1a (step 3c here) -- verification.md §2's full deploy, or "" when none is declared
  coverageFloor,                                                 // resolved per implement-trd.md §8.1a (step 3c here) -- verification.md §5a as a fraction, or null when none is declared
  setupTargets,                                                  // resolved per implement-trd.md §8.1a step 7 (step 3c here) -- the environments the setup check looks at; [] when none (no setup check runs)
  liveEvidence,                                                  // `node .claude/lib/live-evidence.js read --state-dir .trd-state/<feature>` -- what [LIVE] tasks recorded; [] when none
  criterionCovers,                                               // `node .claude/lib/live-evidence.js derive-criteria` (see above) -- { "<id>": ["<path>", ...] } the files each criterion covers; {} for a sweep file or when the derive fails
  checks,                                                        // resolved per implement-trd.md §8.1b (step 3b here) -- { "<skill>": "<SKILL.md text>" }; {} when none
  checkComments,                                                 // resolved per implement-trd.md §8.1b (step 3b here) -- open threads on each check's published page; [] when none
  pagesDir,                                                       // resolved per implement-trd.md §8.1b (step 3b here) -- ".trd-state/<feature>/verification-artifacts"; always set
  mustPassIds,                                                   // must-pass-coverage's `criteria`, unchanged (step 3c here); [] for a sweep file or when none is declared
  mustPassUncovered,                                             // must-pass-coverage's `uncovered` ([{id, text}]), unchanged (step 3c here); [] for a sweep file or when none
  evidenceOnlyIds,                                               // must-pass-coverage's `evidenceOnly` (step 3c here); [] for a sweep file or when none
  coreMustPassIds,                                               // must-pass-coverage's `coreCriteria` (step 3c here), a subset of mustPassIds; [] for a sweep file or when none
  verificationDigest,                                            // resolved per implement-trd.md §8.1a step 8 (step 3c here) -- verification-digest's `digest`; "" when verification.md is absent
  preclassified,                                                 // resolved per implement-trd.md §8.1a step 8 (step 3c here) -- preclassify's output; [] when none
  offHostProofs,                                                 // `node .claude/lib/functional-verification.js off-host-proofs` (see above) -- its `proofs`, fresh before every dispatch; [] for a sweep file, when none is declared or the call fails
  blocking,                                                      // resolved at step 3c (read-blocking-policy) -- 'all' (default, when none is declared) or 'must-pass'
  blockingNote,                                                  // resolved at step 3c (read-blocking-policy) -- its `waiverRefused`, else null; report-only
} })
```

**Under `--criteria`**, apply the "`--criteria`" section's overrides to the fields above:
`feature` stays `<feature>`, but `evidenceDir`, `statePath`, `reportPath` and `pagesDir` sit
under `.trd-state/<feature>/reverify/`, `cap` is `1`, `criteria` is the filtered subset, and
`checks`, `fullRunCommand`, `coverageFloor`, `mustPassIds`, `evidenceOnlyIds`, `coreMustPassIds` and `mustPassUncovered` are as above,
and `preclassified` is `[]` (a subset is not the whole definition).
After this dispatch, the "`--criteria`" section's one retry may dispatch the workflow once more
into `.trd-state/<feature>/reverify/retry/`.
`criterionCovers` is the one field the regression pass added: the list is the 34 fields, `blockingNote` last.

### 5. Report

Render the outcome — `satisfied` / `unbuilt` / `stalled` / `stuck` / `insufficient-coverage` /
`must-pass-unproven` / `setup-failure`, or either `not run` case — with the per-criterion counts, the report path,
and the coverage ratio when the outcome is `insufficient-coverage`. For `must-pass-unproven`, say
the core was not shown to work and name each unproven must-pass criterion and each uncovered
objective (the workflow's `mustPass` result: `criteria`, `uncovered`, `unproven`). For `setup-failure`, say the software was not checked because the environment is broken, not
the code, and name each problem and its fix (the workflow's `setup.problems`); put the
workflow's `setup.flags` under DECISIONS as defaults applied. A failed final full-environment run appears
in ISSUES with who acts (VCON-B009); it does not retract the criteria proven before it.

**State the coverage floor whenever this run reached step 4 (D19):** "Coverage floor: {N}%
(from verification.md)" when 3c's `coverageFloor` is non-null; "Coverage floor: not applied —
the line in verification.md does not parse" when `read-coverage-floor` returned `invalid`
(with the ISSUES line 3c requires); else "Coverage floor: none declared".

**State `nonBlocking` whenever the result carries it:** "Not blocking: {n} criteria failed but
are not must-pass, so verification passed under verification.md's blocking policy — {each in
plain words, with its reason}; each is filed as a defect issue in the project's tracker when the feature closes."

**State must-pass whenever this run reached step 4 (D15):** "Must pass: none declared in the
TRD's Objectives" when `mustPass.criteria` and `mustPass.uncovered` are both empty (always the
case for a sweep file); otherwise "Must pass: {k} of {n} proven" ({n} = `mustPass.criteria`,
the same count the report's `**Must pass**:` line prints), naming each unproven one by its
statement in plain words and each objective in `mustPass.uncovered` as having no criterion.

**Read the untestable notes** from the definition file: each bullet under its
`## Untestable objectives` heading (`- O3: <why>`). None when the heading is absent.

**Record what each proven criterion covers, once, after the workflow returns** (skip under
`--criteria`, whose subset state sits under `reverify/`): custody re-proves, after a later change,
only the criteria whose files the change touched, and reads those files from this record:

```bash
node .claude/lib/live-evidence.js record-criteria --state-dir <state-dir> --trd <trd> --definition <state-dir>/success-definition.md
```

It writes `<state-dir>/evidence/criterion-covers.json` and prints `{"recorded":[...],"none":[...],"unresolved":[...]}`.
Put each `unresolved` entry (a criterion whose covers it could not settle) in ISSUES, never STUCK.
A failure is one ISSUES line, never STUCK: the verification outcome stands without it.

**Record the follow-ups the blocking policy let through, after each workflow return** (the first
dispatch, each fix round's step 4, and the re-proof retry). When the result's `nonBlocking`
(`Array<{ id, reason }>`) is non-empty, run beside `record-criteria`:

Write the `nonBlocking` array as JSON to `/tmp/fv-nonblocking-<feature>.json` first (a file, not
an inline `--payload`: the reasons are Judge-written text whose quotes would break the shell line):

```bash
node .claude/lib/functional-verification.js record-nonblocking --state-dir <state-dir> --file /tmp/fv-nonblocking-<feature>.json
```

It writes one non-blocking discovery row per entry and skips one already recorded, so repeated
rounds write no duplicate. A failure (the command exits non-zero, or its printed `failed` list is
non-empty) is one ISSUES line naming the ids, never STUCK.

**Finish the counted run, on every ending that followed `start`** (D4, D13): here when there is no
plan to fix (or under `--no-fix`), otherwise after the fix loop's step 6, and in the fix loop's
build-STUCK path (step 3) before its banner. Never under `--criteria` or for a sweep file:

```bash
node .claude/lib/verification-runs.js finish --state-dir .trd-state/<feature> --outcome <the outcome>
```

Copy the printed `runs` into `state.functional_verification.runs`. It prints `rulingDue`; when
`true` the count has reached the limit and the run did not end clean, so run `request` (as in step
1b), record and publish `ruling-request.md` per the "Artifact link" section, and let the readout's
NEXT name it (Readout, `rulingDue: true`). `finish` has already rewritten the report's `**Next**:`
line to name it, so the published report agrees.

**Commit the verification notes** on the same line, with that call's exemptions plus `--chained` (never under
`--criteria` or `--chained`, never for a sweep file), so notes from the fix loop's later rounds are
covered too: run `node .claude/lib/record-files.js commit-notes --branch <branch from .trd-state/<feature>/implement.json>`.
With no recorded `branch`, do not call it and say so in one STATE line. It prints
`{ ok, outcome, reason, commit }`; `refused` is one ISSUES line; `skipped` and `unchanged` are silent;
never STUCK, never a gate on the push or the PR.

**§8.5 applies here in full: while the loop is in flight, its gaps are not yours to fix.**
Record them and let it finish.

---

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session. Any
section may be "none". No section for what was dispatched or which stages ran: that is in the
transcript and does not change what the owner does next.

**NEXT follows one rule, stated once here (O4): outcome `satisfied` with no criterion carrying
`settled: 'definition-problem'` → the held-back close (below), except that
a `satisfied` run with any criterion carrying `settled: 'definition-problem'` (D24) →
`/refine-verification`, then `/verify-build`, and ISSUES names each such criterion (in words,
with its reason) with the owner as the one who acts. Outcome
`setup-failure` is the one exception (D11): the environment, not the code, is broken, and
`/refine-verification` writes a build plan with nothing to build, so NEXT is (1) the fix for
each problem, as plain text, (2) `/verify-build`. Any other outcome (`stalled`, `stuck`,
`unbuilt`, `insufficient-coverage`, `must-pass-unproven`) → `/refine-verification`,
then `/verify-build`. The report's Next line says the same; it is written before the close, so it describes both
branches of the close below, and the readout and the report never disagree on what comes next — except at the run limit: when `finish` printed `rulingDue: true`
the report's line is superseded by the ruling request, and `finish` rewrites it to say so.** NEXT lists those commands as numbered steps in the order to
take them, one fenced block per slash command, never a shell command. A step that must come
first and is not a slash command (a merge, a deploy) leads as plain text, not a block.

**Build-identity lines.** Each `result.setup.issues` line (for example `build identity not checkable: <env> (<url>) declares no identity command`) is one ISSUES line, verbatim; passes made stale by a changed build identity (`result.setup.staleExercises`) are named in the report.

**`rulingDue: true` replaces `/refine-verification` (D13).** When `finish` printed `rulingDue: true`
(the feature has now had as many counted runs as the limit allows and this one was not clean,
`setup-failure` included), NEXT is (1) the product PM rules on `.trd-state/<feature>/ruling-request.md`
(with its link), whose three outcomes each name their own steps, and nothing else: no
`/refine-verification`, no further `/verify-build`. For `setup-failure` the request lists the
environment problems and fixes. ISSUES says the run limit was reached, in words.

**The held-back close (D11).** This is the one place, with the fix loop's step 6, that a
`satisfied` run with no `definition-problem` criterion can close the feature; nowhere else does
this command close anything. The audit now runs before verification, so a feature built by
`/implement-trd` already holds a passing audit with its close held back. After the report is
written and before the readout, read `audit.runId` from `.trd-state/<feature>/implement.json` and run

```
node .claude/lib/audit-rounds.js pending-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'
```

A missing `audit.runId`, or a `pending` of null, is no pending close; an `error` is also no pending
close, plus one ISSUES line naming the ledger and the error. With a pending close, call
`Skill({ skill: "audit-build", args: "<trd> --chained --close-deferred --verified" })`
(`--verified` only when this run walked every criterion afresh, so it just proved every commit up to the head; a `--resume` or targeted run carried `met` verdicts forward from an earlier loop whose evidence may predate later commits, so it calls without `--verified` and `/ship-build`'s custody check re-proves what it did not see), then NEXT follows its one
`[STATUS: /audit-build] RETURN →` line. Print its one RETURN line as text, as at implement-trd §7.3, then branch on it:

- `closed; PR …`: the feature is closed. NEXT is shipping: `/ship-build`, the PR in words and
  the unsynced-board steps printed above the RETURN line.
- `stale: the TRD changed since the audit`: NEXT is `/audit-build <trd>`, with one STATE line
  saying the TRD changed since the audit passed (a fix round promoted rows into it), so the
  audit no longer covers it, and that `/verify-build` closes directly only when its fix loop
  built nothing.
- `nothing to close`: NEXT is shipping when `closed.json` exists, else `/audit-build <trd>`.
- `STUCK: close refused: <rows>`: end the run `COMMAND STUCK` with the `Reason:` and `Next:`
  wording `/audit-build` step 4 gives a refused close (both ways out, then
  `/audit-build <trd>`). Any other `STUCK: <why>`: `COMMAND STUCK` naming it, `Next:`
  `/audit-build <trd>`. The one records write (Output discipline) still runs first, before the
  banner, on this path too.

With no pending close (D20), NEXT is shipping when `closed.json` exists, else `/audit-build <trd>`:
no usable audit pass is on record (no audit, one that did not pass, or one that stopped short).

Which runs may close: an explicit `--no-fix` run never closes (it asked for a report only, and
closing opens a PR), so with a pending close its NEXT is plain `/verify-build`. A `--resume` run
implies `--no-fix` but may complete the close, since it only finishes an interrupted check. A run
under `--chained` or `--criteria`, and a sweep file, are unchanged: no close is attempted.

**When the outcome is `stalled`, `stuck`, `unbuilt`, `insufficient-coverage` or `must-pass-unproven` — never `setup-failure`,
whose report carries no Diagnosis line** (D3, D15;
verification-fix-loop TRD §3.1): STATE carries a Diagnosis line, counted over `criteria`'s
non-`met` entries and leads with counts by kind, then the cause counts, matching how
`renderReport` words them for the report: kinds first ("2 build defects, 1 evidence gap, 1 not
checkable here"), then causes descending by count, in words, cause-less entries as
"unrecorded". Read a criterion's kind from a non-null `kindOf(cause)` when the stored `kind`
disagrees with it (D20); where `kindOf(cause)` is null the stored kind stands, and a `not_met`
entry with neither is a build defect. A state with no `kind` anywhere keeps the cause-only
line. Never re-derive the verdict here; this is a count, not a second judgement. NEXT's explaining line is `renderReport`'s own exact wording
per O4, above: "refine the plan with `/refine-verification` (add `--auto` to let an agent
answer), then run `/verify-build`" — followed by `/refine-verification` and `/verify-build`,
each in its own fenced block, in that order; never both commands inline as the only NEXT.

**DECISIONS for a refused waiver.** When 3c's `read-blocking-policy` returned `waiverRefused`: "verification.md declares a must-pass-only blocking policy, but it was not applied: {waiverRefused}. Every failure blocks."

**STATE for non-blocking failures.** STATE carries the "Not blocking" line from step 5 whenever
the result's `nonBlocking` is non-empty.

**STATE and ISSUES for must-pass (D15, D17).** STATE carries the line from step 5 ("Must pass:
none declared in the TRD's Objectives", or "Must pass: {k} of {n} proven" with each unproven one
in plain words), and the Diagnosis line above counts for `must-pass-unproven` too, because
`renderReport` prints one for it. ISSUES names each uncovered objective ("the TRD marks '{text}'
({id}) as must-pass but the definition has no criterion for it — add the source it needs or remove
the mark; you decide"), each `Must pass` cell in the Objectives table that is neither `yes` nor
`no` (read as must-pass; write `yes` or `no`), and each `unknown` mark `must-pass-coverage`
returned. ISSUES also has one line per untestable note: "'{objective text}' ({id}) has no
criterion, untestable: {why}". For a must-pass objective, add "it is must-pass, so it blocks `satisfied`"; that line
replaces its "no criterion" line above.

**A sweep file's NEXT replaces the rule above.** Its explaining line is `renderReport`'s own
exact wording, and its steps are the same, as literal commands with the sweep file's path.
Resolve the core TRD first, from the sweep file's `**Core TRD**:` line:

```
node .claude/lib/spec-scope.js source --file <sweep file>      # → {spec, section, coreTrd}
```

- outcome `satisfied` → "commit the swept fixes, then build the core TRD named on the sweep
  file's `**Core TRD**:` line". Step 1 is the commit, as plain text (`/sweep` never commits,
  and `/implement-trd` needs a clean tree); step 2 is `/implement-trd <coreTrd>` with the path
  `source` returned, in its own fenced block. **When `coreTrd` is `none`, drop the
  `/implement-trd` step**: the commit is the last step.
- `setup-failure` → "fix the environment named above, then `/verify-build <sweep file>`" (D11).
  Step 1 is the fix, as plain text; step 2 is `/verify-build <sweep file>` in its own fenced
  block. Never `/sweep`: the swept fixes were not judged.
- any other outcome → "re-run `/sweep <sweep file>` for the failed criteria, then
  `/verify-build <sweep file>`". Step 1 is `/sweep <sweep file>`, step 2 is
  `/verify-build <sweep file>`, each in its own fenced block, `<sweep file>` being the path
  this run was given (e.g. `/sweep docs/plan/<slug>.sweep.md`).

Never `/refine-verification` or `/audit-build`.

## `--chained`

**For callers, not for direct use.** `/plan --implement` on a sweep list runs
`/verify-build <sweep file> --chained` as one step of its own run, so this command must not
end that run. Honoured only when Step 1 resolved a sweep file, or a TRD with `--criteria`; with a TRD alone the
flag is ignored and none of this section applies. Under it:

- **Asks nothing, as in every mode.** Each environment needing one thing from the owner takes
  the default (its criteria resolve `not_verifiable`) and the need is recorded as a
  `verification.md` discovery exactly as the fix loop's step 2 records one. No
  `AskUserQuestion` reaches the owner (compare `/implement-trd` §3.7).
- **Still does the work.** Steps 1–5 run in full: the loop is dispatched, the report is
  written to `.trd-state/<slug>-sweep/verification-report.md` (a `--criteria` run: the
  `reverify/` report), and the evidence step in 3a
  ("After a satisfied sweep run, carry the evidence to the core") still runs for a sweep file,
  because the core feature's own run reads that evidence. A published report link, if any, is stated on
  its own line above the RETURN line.
- **Prints each owner-rules notice step 2's `resolve` returned**, one `owner-rules notice:
  <notice>` line each, above the RETURN line: there is no readout to carry them, so this is
  where the caller and the owner see them.
- **Prints each untestable note** in the definition, one `untestable objective: <objective text> (<id>): <why>`
  line each, above the RETURN line (a must-pass one adds "(must-pass, blocks satisfied)").
- **Ends with one line, not the readout:**

```
[STATUS: /verify-build] RETURN → <outcome>, <met> of <total> met
```

  `<outcome>` is the loop's outcome string exactly (`satisfied`, `unbuilt`, `stalled`,
  `stuck`, `insufficient-coverage`, `must-pass-unproven`, `setup-failure`, or a `not run` case), so the caller can test for exactly
  `satisfied`. For a setup failure the line is `RETURN → setup-failure, <met> of <total> met`;
  `/plan`'s sweep chain reads that exact string. This line is a sibling of `/implement-trd`'s `RETURN → chained by …` line.
- **Writes the records first.** After the report is on disk and immediately before the RETURN
  line, one `node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /verify-build --step "chained verification run"`
  (records-ref rule in `command-completion.md`); the run ends on another command's banner, so the
  records must be on the ref by then.
- **No banner, no `notify-complete.sh`, no `PushNotification`.** The caller owns the run's
  only terminator; `notify-complete.sh` would mark the run finished and switch off the
  autonomy judge for the rest of the chain.

## `--criteria <ids>`

**For callers (`/ship-build`'s re-verification), written `--criteria <ids> --no-fix --chained`.**
Re-verifies only the named criteria of an already-built TRD (D13). The feature's own records
belong to its full run, so a subset must never overwrite them. Under it:

- **Strip the flag and its value** before the path is read (Step 1).
- **Its own paths**: `statePath`, `reportPath`, `evidenceDir` and `pagesDir` are all under
  `.trd-state/<feature>/reverify/` (`verification-state.json`, `verification-report.md`,
  `evidence`, `verification-artifacts`). The feature's own `verification-state.json` and
  `verification-report.md` are not touched.
- **`cap: 1`**: one iteration, so the loop never reaches its in-place Debug stage; a Debug pass
  would edit code outside the recorded path. `--no-fix` is implied: skip the fix loop. The one
  retry below is not a second iteration of the loop.
- **Rulings stand**: if `.trd-state/<feature>/verification-plan.md` exists, fold its
  `## Owner rulings` and `## Accepted as not verifiable` tables into `notes` (under a
  `## Owner rulings (verification-plan.md)` heading), whatever the plan's `**Written**`
  timestamp: a ruling stands until superseded. Only the rulings are read; the plan's fixes and
  stop rule are ignored and the run still builds nothing.
- **Only the named criteria**: read the feature's `success-definition.md` (present, as for any
  run), then filter `criteria` to the named ids. Restrict `mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` to them, call `off-host-proofs` with `--ids <the named ids>`,
  `mustPassUncovered: []`, `preclassified: []` (D25: a subset is not the whole definition; D12
  throws on an id outside `criteria`), `coverageFloor: null` (no coverage floor).
- **One retry, no Debug**: a re-proof can fail on a flaky first look, so it gets at most once
  more chance, for only the criteria that were not met. After the first dispatch, run
  `node .claude/lib/functional-verification.js reproof-retry-set .trd-state/<feature>/reverify/verification-state.json`.
  An empty `retry` list means no retry: report as today. Otherwise remove
  `.trd-state/<feature>/reverify/retry/` left by any earlier re-proof, then dispatch the
  `verify-functional` workflow once more, with the same 34 fields except: `criteria` is the
  retry set, `mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` are restricted to it, `offHostProofs` is recomputed with `--ids <retry set>`, `resume: null`, `preclassified: []`, `statePath`, `reportPath`,
  `evidenceDir` and `pagesDir` all sit under `.trd-state/<feature>/reverify/retry/`, and
  `since` recomputed as the later of the HEAD commit time and the retry's own start. `cap` stays
  `1` and `--no-fix` holds: no Debug pass, no code edit and no build. Then run
  `node .claude/lib/functional-verification.js merge-reproof-retry --first .trd-state/<feature>/reverify/verification-state.json --second .trd-state/<feature>/reverify/retry/verification-state.json`.
  It writes the merged state back to the first path: each retried criterion takes its second
  result and is marked `retried: true`, and the outcome is `satisfied` only when every criterion
  is met, else the retry's. The `RETURN` line uses the merged `outcome`, `met` and `total` it
  prints, over the whole named subset. `reverify/verification-report.md` stays the first run's
  report and `reverify/retry/verification-report.md` is the retry's; the merged state file is
  the record. No second retry.
- **No check-skill rows** (skip step 3b), **no full deploy** (`fullRunCommand: ""`), **no
  publish** and **no `artifacts.js record`**: skip the Artifact link section entirely.
- **An unknown id fails loudly**: if any named id is not a criterion of the definition, run
  nothing and end on `[STATUS: /verify-build] RETURN → not run: unknown criterion <id>`.
- **`--chained --criteria` ends on the existing `RETURN` line** from "`--chained`", with no
  banner and no `notify-complete.sh`.

## `--fix [plan-path]`, `--no-fix`, and `--resume`

**The build-and-reverify loop below runs by default whenever a plan is present** —
`.trd-state/<feature>/verification-plan.md`, or a different path named explicitly with
`--fix <plan-path>`. `--fix` with no path never disables anything; it only ever names a plan.

**`--no-fix` makes the run report-only**, even with a plan on disk: it runs Steps 1–5 above
once and stops there, exactly like the no-plan case below.

**With no plan present** (and nothing to opt out of): the run is a single verify pass — Steps
1–5 above — and NEXT follows O4, above: `/refine-verification`, then `/verify-build`.

**A plan is used once.** It counts as present only when its `**Written**` timestamp is later
than the last verification run's finish — the modification time of
`.trd-state/<feature>/verification-report.md`, or no report at all. `/refine-verification`
writes a plan after a run that fell short, so a fresh plan is always newer. Once a
`/verify-build` run has used it, the report it writes is newer than the plan, so the next
plain `/verify-build` reads that plan as spent: a single verify pass, NEXT `/refine-verification`.
Refine, run, repeat — never an old cycle's plan re-applied, with its rulings, to a run the
owner meant as a check — and the cycle ends at the run limit (step 1b): after that a ruling
request replaces the next plan. `--fix <plan-path>` names a plan explicitly and is used whatever its
timestamp; say in DECISIONS that an older plan was applied on request.

**`--resume` builds nothing (OQ-2).** It only continues an interrupted verification loop, so
it implies `--no-fix`: a plan on disk is ignored for that run, never a reason to refuse it —
otherwise a crashed loop could not be resumed while any plan exists. Only an explicit `--fix`
passed together with `--resume` is refused: stop before step 1 and name both flags in one
line. Fixing after a resumed run is a fresh `/verify-build`.

### `--resume`

Re-enters at the next iteration from `verification-state.json`, seeding `previousGaps`. The
state file's `outcome` key decides: `null` means the run stopped mid-loop and is resumable;
any of the seven outcome strings (`satisfied`, `unbuilt`, `stalled`, `stuck`,
`insufficient-coverage`, `must-pass-unproven`, `setup-failure`) means it finished and `--resume` starts a fresh run instead.
The file's `met` entries carry forward into the resumed run, and so do `not_verifiable`
entries whose `kind` is `not-checkable-here` when their recorded `verificationDigest` equals the
current one (non-empty both sides). Every other `not_verifiable` entry, and every `unbuilt`
entry, is walked again this run. Pass the entries through unfiltered: the workflow alone
applies the digest rule, so it is not written a second time here. The iteration cap (`--cap N`,
default 3) is a total budget across every resume of one run, not a fresh budget each time
`--resume` is passed.

### The fix loop (default when a plan exists; verification-fix-loop TRD §3.6, D1, D8–D11, D13)

Owns an outer loop of build-then-verify rounds wrapped around the steps above (D1) — it builds
by chaining `/implement-trd`, never by dispatching an implementer itself (see "Why this exists
separately", above). The plan path defaults to `.trd-state/<feature>/verification-plan.md`
when that file exists; `--fix <plan-path>` names a different one explicitly.

0. **Steps 1–3c run exactly as above, with three additions when a plan is present.** Fold its
   `## Owner rulings` table into `notes` under a `## Owner rulings (verification-plan.md)`
   heading, so the Judge applies them (D11). Union its `## Extra checks` table into step 3b's
   selection (above). Read the stop rule with `readStopRule(planText)`
   (`.claude/lib/functional-verification.js`) rather than the model re-deriving it from prose
   (D6, D7) — a plan whose stop rule is missing or unreadable runs as if there were no plan
   (one round), and ISSUES says so. **Either way
   the run is bounded, and the readout names the rule it applied**: ISSUES carries
   "no readable stop rule in `<plan path>` (`<readStopRule's first error>`) — applied the
   default, `max-rounds: 1` (one round)", and STATE's round count reads against that `1`.
   The owner's fix is a `## Stop rule` section, written at the next bridge. Initialise
   `implement.json`'s `functional_verification.fix = { plan, stopRule, rounds: [], stopped:
   false }` (D9).

1. **Round 0.** With a plan: record each `## Blockers` row as a discovery
   (`kind: 'gap', foundBy: 'verify-build --fix', blocksFeature: true, ref: 'plan:<id>'`,
   `after` from its `After` column as `plan:<id>` refs, `—` meaning none — §3.2), passing the
   plan's `**Written**` timestamp as `record()`'s `nowIso` so a re-run of `--fix` on the same
   plan never re-promotes a blocker. Without `blocksFeature: true` nothing promotes and the
   chained build has nothing to build. Then chain
   `Skill({ skill: "implement-trd", args: "<trd> --reconcile --chained [--publish]" })` to build them, then
   verify (step 4, below, with its synthesised `resume`). (There is no "no plan" case inside
   this loop any more — a run with no plan, and no `--fix`, never enters it; see the no-plan
   branch under the section above.)

2. **Round k ≥ 1 — record.** From the latest `verification-state.json`: for each criterion now
   `met` that carries an earlier ref'd discovery row, record a `met` row for that same `ref`
   (retiring the earlier failure, promoting nothing new). A criterion is **buildable** when the
   criterion's `kind` in the state file reads `kind: 'build-defect'` (D14; this is the entry's `kind`, not
   a discovery field such as `kind: 'gap'`). Where `kind` is absent (a state file from before
   kinds) the cause decides: `judged-failed` or `not-built` is buildable. A non-null
   `kindOf(cause)` outranks a disagreeing stored `kind` (D20); where `kindOf(cause)` is null the
   stored kind stands. Every other kind is re-verified next round and never built. An entry carrying `awaiting` (its cause was
   closed through the cause's representative and it has not been re-checked yet; D21) is
   `kind: 'build-defect'` but is not buildable: it records no failing row, is not in the active
   slice, and is walked again next round like any criterion that is not `met`, because a member
   of a fixed cause is probably fixed and a build task would rebuild a fixed thing. For each
   criterion still open and buildable which no `## Accepted as not verifiable` ruling in the plan
   covers: record a failing row (`kind: 'gap', foundBy: 'verify-build --fix', blocksFeature:
   true, status: 'not_met' | 'unbuilt', ref: '<criterion id>', evidence: '<cause>: <reason>'`
   — §3.2), but only for criteria in the plan's **active slice** — the
   first `## Slices` row, in order, that still has an open buildable criterion (D11). Slicing
   limits what is BUILT this round, never what is VERIFIED: step 4 below still walks every
   open criterion regardless of slice, so a regression outside the active slice is still seen.
   **Never recorded as a failing row, in any round:** every id in the latest state's `nonBlocking`
   (the blocking policy passed it as a follow-up; it is never recorded as a failing row nor counted
   in `buildable` or `buildableOpen`, or a later round's `blocksFeature: true` row would supersede
   the follow-up and get the failure built anyway), a `not_verifiable` criterion (its kind, `not-checkable-here`, or on an older
   state its causes `environment-unreachable` and `capability-absent`, is never promoted — D4), and the run's
   outcome itself, `insufficient-coverage` and `must-pass-unproven` included, and `setup-failure` too. A coverage shortfall is made of criteria
   nobody could check, not of code that failed; no build task can raise it, so it is reported
   in the readout and never turned into one. The same holds for `must-pass-unproven`: the
   unproven must-pass criteria are already open criteria, recorded here by their own cause when
   buildable; the outcome itself is never a row.
   Record any `verification.md` need found this round as an ordinary discovery (D13):
   `kind: 'gap', blocksFeature: false, file: '.claude/rules/verification.md'`, summary naming
   the change — this command never edits that file itself (O6, NG7). **If nothing was recorded
   this round, skip to step 6.**

3. **Round k ≥ 1 — build.** Chain `Skill({ skill: "implement-trd", args: "<trd> --reconcile
   --chained [--publish]" })` **exactly once per round** — ONE fix batch covering every row step 2
   recorded, never one build per criterion. On `RETURN → chained by /verify-build: <n> of <m> tasks built…`,
   continue to step 4. On `RETURN → STUCK: <reason>`, first run `node .claude/lib/verification-runs.js finish
   --state-dir .trd-state/<feature> --outcome <the latest verification-state.json outcome>` (a STUCK run
   still counted; the library's `abandoned` handling covers a lost finish), then end the whole run now with `═══ COMMAND
   STUCK: /verify-build ═══` — under `--chained` the caller owns the run's only terminator, and
   a build that cannot proceed leaves nothing for another round to verify.

4. **Verify.** Step 4's dispatch (above), unchanged, with `resume` synthesised instead of read
   from disk (D8): `{ iteration: 0, criteria: <the latest state file's entries with status
   'met', plus those whose `kind` is `not-checkable-here`>, gapsClosed: [] }`, dropping any criterion carrying an owner comment first — the same
   filter `/implement-trd` §8.2 already applies on its own `--resume` path. The
   `not-checkable-here` entries are passed unfiltered: the workflow alone applies the digest, so
   one whose recorded `verificationDigest` no longer matches `verification.md` is walked again. `iteration: 0`
   gives this round its own inner cap; passing the real state file as `resume` instead would
   read as an already-exhausted budget and return `stuck` at once. Because those `met` entries
   arrive as settled, **this round re-verifies only criteria still open**: a criterion already
   `met` is carried forward with its original `provenAt` and is not exercised again. Publish the report and each
   selected check's page as the resolver answers (`artifacts.js publish --kind verification-report`, and per skill
   `--kind <skill>`; on `publish: off` make no call) to their stored URLs (read with `artifacts.js get`; the "Artifact link" section,
   below — the same mechanism, run again each round, not a second one), then read comments on
   each published check page (§8.1b step 5) so the next round's step 3b selection carries them
   and this step's filter un-settles any criterion they comment on.

5. **Close the round.** Append `{ round, tasksPromoted, criteriaClosed, criteriaOpen, buildable }` to
   `functional_verification.fix.rounds` (D9) and emit `[STATUS: /verify-build] PHASE
   <k>/<maxRounds> COMPLETE → <closed> closed, <open> open`. Then run `node
   .claude/lib/functional-verification.js decide-fix-round --file <payload>` (§3.5) with this
   round's `round`, `maxRounds` and `closedBelow` (from the stop rule read at step 0),
   `closedThisRound` and `buildableOpen` (from this round's own counts); `awaiting` entries are not counted in `buildable` or `buildableOpen`, so
   a round whose only open criteria are awaiting ones reads as nothing left to build. `action: 'continue'`
   returns to step 2 for round k+1. `action: 'stop'` — for any reason, including "nothing left
   to build" — falls through to step 6, and sets `functional_verification.fix.stopped = true`.

6. **Render and close.** Before the readout, run `node .claude/lib/verification-runs.js finish
   --state-dir .trd-state/<feature> --outcome <the final outcome>` (step 5's "Finish the counted run");
   when it prints `rulingDue`, NEXT below names the ruling request in place of `/refine-verification`.
   Build the `## Fix run` section with `node
   .claude/lib/functional-verification.js render-fix-summary` (D10) and append it to
   `verification-report.md`, republish it under the same stored URL when `artifacts.js publish --kind verification-report` answers `publish: on` (the "Artifact link" section, below). Its `criteria` input is
   **every criterion not `met`** in the latest state file, each with a non-empty `stopReason`
   composed from the first of these that applies: `setup failure: <problem>` (this round's
   verify outcome was `setup-failure` and the criterion is still open; `<problem>` is the
   workflow's `setup.problems` entry for its environment, with its fix; D12 — no other branch
   exists for a setup failure, and steps 4 and 5 run as for any outcome); `awaiting re-check: its cause was fixed through <representative>`
   (an entry carrying `awaiting`; the representative id is not on the entry, read it from the state file's
   top-level `causes`, the cause whose `members` include the criterion; D16, D21); `not checkable
   here: <reason>` (kind `not-checkable-here`; D25 checks this before the next form);
   `evidence gap — definition problem: <reason>` (kind `evidence-gap` with `settled:
   'definition-problem'`; checked before any cause-based form); `not verifiable
   here: <the Judge's reason>` (status `not_verifiable`, the fallback for a state without
   `kind`); `accepted as not verifiable: <the plan's ruling>`; `not buildable
   by cause: <cause in words> — re-verified each round, never built` (a cause other than
   `judged-failed`/`not-built`, the fallback for a state without `kind`); `outside the active slice`; `stop rule reached: <decide-fix-round's
   reason>`. The renderer prints `no stop reason recorded` for a blank one so an omission is
   visible, but a blank one is a defect in this step, never an acceptable row. Emit the readout: STATE
   carries the Diagnosis counts (above, unchanged); ISSUES names each `verification.md` need
   recorded at step 2, "the owner, at the next bridge" (D13); NEXT follows O4, above
   (and the Readout's `rulingDue` branch replaces it at the run limit):
   `/refine-verification`, then `/verify-build`, when the outcome is anything but `satisfied`
   (`stalled`, `stuck`, `unbuilt`, `insufficient-coverage` or `must-pass-unproven`) or anything
   buildable or blocked remains or any criterion carries `settled: 'definition-problem'`
   (D24; ISSUES names each), otherwise the held-back close of O4 (`pending-close`, then
   `--chained --close-deferred`, with its explicit-`--no-fix` and `--resume` rules and its
   NEXT by RETURN; never with `--verified` here, because step 4 carries every `met` verdict
   forward from an earlier round, so the run did not walk every criterion afresh); a `setup-failure` outcome is the
   exception and routes to the fix then `/verify-build` (above) — keyed to the outcome, so a
   `must-pass-unproven` run with nothing buildable still routes to `/refine-verification`. Exactly **one** `═══
   COMMAND COMPLETE: /verify-build ═══` banner for the whole run — never one per round —
   `notify-complete.sh`, and a `PushNotification` (`command-completion.md` Path A for
   long-running commands).

---

## Output discipline (see `.claude/rules/command-status.md`)

**Under `--chained` (a sweep file, or a TRD with `--criteria`) none of the rest of this section
applies:** the run ends with the one `RETURN` line from "`--chained`", above — no banner, no
`notify-complete.sh`, and under `--criteria` no publish and no `artifacts.js record`.

### Artifact link (see `.claude/contracts/command-completion.md`)

Ask first: `node .claude/lib/artifacts.js publish --kind verification-report` (add `--requested`
when this run's arguments carry `--publish`). On `publish: on`, publish the verification report (identical to
`/implement-trd` §9.0a — read that section and follow it, including its fresh listing and the
images the report embeds; the `--no-verify` clause there does not apply here) — the markdown
FILE, never a rendering of it — passing the stored URL (`node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind verification-report`; empty output means none) as `url:` when there is one.

**Then, per skill, not once for all: `node .claude/lib/artifacts.js publish --kind <skill>` (add `--requested` when this run carried `--publish`). On `publish: on`, publish each selected check's page** (identical to
`/implement-trd` §9.0a — read that section and follow it): one call per skill with a `files`
map for its images, passing its stored URL (`node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind <skill>`) as `url:` when there is one. A page over 255 files goes up in several calls to the same
URL (TR4). On `publish: off (…)`, make no publish call and name the local path instead. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>".

**Then ALWAYS record the report and each page on disk, whether or not publishing is on** (outside
the publish switch): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind verification-report --path .trd-state/<feature>/verification-report.md --command /verify-build`
and, per page, `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind <skill> --path <pagesDir>/<skill>/index.html --command /verify-build`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). No command writes `artifacts.json` by hand.

**When a ruling request was written (step 1b's refusal, or `finish` printing `rulingDue: true`),
publish it the same way** under its own kind (`node .claude/lib/artifacts.js publish --kind ruling-request`, adding `--requested` when this run carried `--publish`; on `publish: on`, the markdown FILE `.trd-state/<feature>/ruling-request.md`, stored URL from
`node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind ruling-request` as `url:`) and record it, outside the
publish switch: `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind ruling-request --path .trd-state/<feature>/ruling-request.md --command /verify-build`, adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`).

Emit the link ABOVE the banner. A failed publish — the report's or any check page's — is one
line of prose and nothing more; it never blocks the banner.

**Then write the records to the ref, once**, after the last `artifacts.js record` and immediately
before the banner (`command-completion.md`, "Run records go to the records ref"):
`node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /verify-build --step "verification run"`.
Report a non-silent outcome as one ISSUES line.

**The banner is the LAST line of the turn. Nothing after it — not a caveat, not a finding, not
a recommendation.** Anything worth saying goes above it.

```
═══ COMMAND COMPLETE: /verify-build ═══
<outcome, criterion counts, report path>
```

On unrecoverable failure use `═══ COMMAND STUCK: /verify-build ═══` with `Reason:` and `Next:`.

```bash
.claude/hooks/notify-complete.sh "verify-build" "complete" "<one-line summary>"
```

---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

Runs autonomously from invocation to the banner. `AskUserQuestion` is permitted only for the
four cases in `autonomy.md`, but no question remains on this path: step 2 asks nothing in any
mode (D1), and an environment that needs the owner takes its default and is named in ISSUES.

**Under `--chained` and under the fix loop it asks the owner no questions from start to
finish** (O3). Step 2's need becomes a recorded `verification.md` need (step 2, above); the
chained build runs under `--chained`, where no `AskUserQuestion` reaches the
owner (`/implement-trd` §3.7); and every decision the run needs comes from the plan the owner
already agreed in `/refine-verification`.

Do not pause to report interim findings. Do not offer to fix what the loop surfaces — the fix
loop fixes because a plan was present (or `--fix` named one) and `--no-fix` was not passed,
never because a plain run offered to.

- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- The declarative form is the same move: "I can fix that if you want", "say the word".
  Neither is a question; both hand the decision back and the work does not happen.
