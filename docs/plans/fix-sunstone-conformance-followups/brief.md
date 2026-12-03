# Brief: Five follow-ups from the Sunstone dashboard conformance run

The owner's list, verbatim:

> Five follow-ups from the Sunstone dashboard conformance run (a /task; report at /private/tmp/ensemble-vnext-feature-150-sunstone-dashboard-conformance-run/.trd-state/sunstone-metrics-conformance/report.md, also on records ref refs/ensemble/records/task-sunstone-dashboard-conformance-run; evidence beside it). The run fed Ensemble's Sunstone-compatible output (ensemble.sunstone mode) to Sunstone's own reporting tools at commit c9a147fe, unchanged: 9 of 12 formats pass. Owner ruling 2026-12-03: queue all five, item 1 first. Order the features so item 1 comes first. (1) DEFECT, highest priority: a headless /implement-trd (claude double-dash print in a scaffolded fixture repo) did not run its own pipeline: it handed both TRD tasks to a single agent-implementer and wrote no implement.json, no beads, no review run, no /audit-build and no verification. Find the cause from the run's evidence and session log, fix it so a headless /implement-trd runs its phase workflow, review, audit and verification, and add a test that catches a skipped pipeline. (2) Re-run a full /implement-trd build in a fixture with ensemble.sunstone on, and check that the review-run timing file (conformance format #3) is written and read by Sunstone's tool; depends on (1). (3) Requirement status (format #9) reported SATISFIED:1, NOT_PLANNED:3 for a change that was fully tested, because the tests sat in a separate TRD task; make req-status count tests held in a separate task that covers the requirement. (4) Eval coverage (format #11): Sunstone's coverage.js finds no skills because our skills live in a different folder layout; make the Sunstone-form eval coverage output readable by coverage.js unchanged. (5) Minor: backticks are stripped from bead task titles (trd-parser.js:116, beads-plan.js:247); keep them so titles match Sunstone's. Sunstone-Partners/ensemble is read-only: clone it to read, never modify or push to it.

**Background.** The conformance run was feature F-15 of workplan sunstone-metrics. It fed what Ensemble writes in
Sunstone-compatible mode to Sunstone's own reporting tools (Sunstone-Partners/ensemble at
c9a147fedb5b1ec25a51e6e3b29930bc99f701ac), unchanged. The setting the fixture used is `ensemble.sunstoneMetrics: true`
(the owner's "ensemble.sunstone mode"), with `ensemble.beads: true`. The run records ref
`refs/ensemble/records/task-sunstone-dashboard-conformance-run` holds only the run records (`implement.json`,
`closed.json`, `record.json`, `artifacts.json`), not the evidence. The evidence sat only under `/private/tmp`, which a
reboot clears, so the parts these fixes need were copied into this plan, under
`docs/plans/fix-sunstone-conformance-followups/evidence/`:

- `conformance-report.md`: the run's report.
- `implement.jsonl`: the headless `/implement-trd` session log, in stream-json form.
- `implement.stderr` and `drive.sh`: its stderr, and the script that started it.
- `add-truncate-trd.md`: the fixture TRD it built.

Sunstone-Partners/ensemble is read-only: clone it to read it, and never modify it or push to it.

## 1. A headless /implement-trd bypasses its own pipeline (defect, first)

### Steps

1. Scaffold a fixture repo as `verification.md` section 1 (`fixtures`) describes, with `ensemble.beads` and
   `ensemble.sunstoneMetrics` on. Write a light, two-task TRD into it with `/plan`; the run used
   `evidence/add-truncate-trd.md`, a `trivial` TRD with no phase headings.
2. Run `/implement-trd docs/TRD/add-truncate.md` headless, as `evidence/drive.sh` does: `claude double-dash print double-dash verbose
double-dash output-format stream-json double-dash plugin-dir <checkout>/packages/full double-dash setting-sources project double-dash permission-mode
bypassPermissions`, with the prompt piped in.
3. Read the session log and `.trd-state/add-truncate/`.

### Expected

The command runs its own pipeline:

- Step 1 preflight, and `implement.json` written before any dispatch.
- The phase loop, as one `Workflow(implement-phase, …)` call per phase, with the beads scaffold when beads are on.
- The end-of-run `Skill(code-review)`, then `Skill(audit-build … double-dash chained double-dash defer-close)`.
- `Workflow(verify-functional, …)`, unless one of Step 8's listed exits records `not-run`.
- Step 9's readout.

It never spawns a per-task agent directly. `implement-trd.md` says so at
`.claude/commands/implement-trd.md:130-134`: "This command never spawns a per-task agent directly".

### Actual

`evidence/implement.jsonl` shows the session doing four things in order:

- It ran one `Bash` call (`cat docs/TRD/add-truncate.md; ls; git log`), at line 10.
- It made one `Agent` call, `subagent_type: "agent-implementer"`, holding both tasks FIX-001 and FIX-002 in one
  prompt (line 16).
- It ended its first turn with a DISPATCHED banner (line 30).
- On wake it committed on `feature/add-truncate/impl` (line 52) and printed `COMMAND COMPLETE` with "review, audit and
  verification not run" (line 60).

There was no `Workflow` call, no `Skill` call, no `node .claude/lib/...` call and no `implement.json`. Its readout says
"The session was redirected to a single agent-implementer call" but does not say what redirected it. The command was
loaded:

- The init event lists `implement-trd` under `slash_commands`, and `Workflow`, `Skill` and `Task` among the tools
  (line 5).
- The first turn's context was 161,977 tokens. The `/plan` session in the same slot started at 117,961. That gap
  matches the size difference between `implement-trd.md` (209,339 bytes) and `plan.md` (80,002 bytes), so the whole
  command was expanded.
- The readout names the skipped steps correctly, so the model had read them.

The model's thinking is redacted in the log, so the reason for the shortcut cannot be read directly. Hypotheses, for
the fix to test:

- (a) A 209 KB command run on a two-task trivial TRD invites a shortcut.
- (b) Nothing deterministic gates the first steps. Step 1 is prose, so the first write of `implement.json` depends on
  the model choosing to follow it.
- (c) The `Workflow` tool's own description says to call it only on an explicit opt-in. A slash command whose
  instructions call `Workflow` counts as one, but the wording may still discourage the call.

Stderr has one line: "Ignoring 40 permissions.allow entries … this workspace has not been trusted". It does not
matter under bypassPermissions, but the fix should rule it out.

A related fix already shipped: #174 (fix-implement-skips-verification-loop) makes a skipped verification loop record
`not-run`. This run never reached Step 8, so that record was not written either.

### Where

- `packages/core/commands/implement-trd.md:81-134` (Execution Model, and the rule that the command never dispatches a
  per-task agent) and `:147` (Step 1: Preflight). Its vendored copy is `.claude/commands/implement-trd.md`, which is
  identical today.
- The existing headless check `test/smoke/scenarios/implement-one-task.sh`. It already asserts `implement.json` after
  a headless run, but smoke scenarios need the `claude` CLI and do not run in CI.
- `test/smoke/analyze-session.js`, which reads a session log.

### How to check

- **Deterministic, and it fails now.** A Jest test feeds the recorded log `evidence/implement.jsonl` (trimmed to a
  fixture) to a session-log check. The check flags any non-chained `/implement-trd` session that ends `COMMAND
COMPLETE` without a `Workflow` implement-phase call and an `implement.json` write. Today nothing flags it.
- **Live**, in a fixture slot as `verification.md` section 1 allows: re-run `drive.sh`'s headless `/implement-trd`
  over the same TRD. Afterwards, `.trd-state/add-truncate/implement.json` exists, and the session log shows
  `Workflow` implement-phase, `Skill` code-review, `Skill` audit-build and either `Workflow` verify-functional or a
  recorded `not-run`. Today none of these appears. Run it more than once, because one headless run proves little
  about a model's choice.

## 2. Exercise review-run timing (format #3) in a real build (check, after 1)

### Steps

1. Once fix 1 is merged, scaffold a fixture slot with `ensemble.sunstoneMetrics` and `ensemble.beads` on, write a light
   TRD with `/plan`, and run a full headless `/implement-trd` over it.
2. Look for the review run's `final.json` under `.ensemble/pr-review/run/` and its review trace.
3. Feed them to Sunstone's `pr-review-cli.js timing` (`pr-review-timing.js`), run from a read-only clone of
   Sunstone-Partners/ensemble at c9a147fe, unchanged.
4. Repeat formats 6 to 9 of the report (beads read by `estimate-actual.js`, `trd-cli.js status`, `list`,
   `workstream-status`, and `sunstone-reqs.js req-status`), this time with the beads store written by the live build.

### Expected

The end-of-run review writes `final.json` and its trace. Sunstone's timing tool exits 0 over them, and its figures
match the session's own review timing.

### Actual

Not exercised. The run's build skipped the end-of-run review (issue 1), so nothing was written
(`evidence/conformance-report.md`, format 3: FAIL, "not exercised, nothing written"). The writer itself was compared
with Sunstone's code on built fixtures by the review-runs feature (`.claude/verification-notes.md`, "Exercising
review-runs-in-sunstone-form"), but never by a live build.

### Where

- The review-run writer that the end-of-run `/code-review` step in `packages/core/commands/implement-trd.md` (Step 7)
  calls in Sunstone mode.
- Sunstone's consumer, `pr-review-timing.js`, which is read only.

### How to check

Run steps 1 to 3 in a fixture slot. It passes when `final.json` exists and `pr-review-cli.js timing` exits 0 with
plausible figures. Today it fails: no `final.json`. This item is a recorded check, not a code change. A failure found
here becomes a new fix and is not built inside this item.

## 3. Requirement status counts tests held in a separate task (format #9)

### Steps

Run from the fixture slot (TRD copy: `evidence/add-truncate-trd.md`):

```
node packages/core/lib/sunstone-reqs.js req-status docs/TRD/add-truncate.md double-dash state-dir .trd-state/add-truncate
```

### Expected

O1, O2 and O3 are tested. FIX-002's tests cover all three, and they pass 8 of 8. So the summary is `SATISFIED: 4`
once both tasks are closed, and no fully tested objective reads `NOT_PLANNED`.

### Actual

`{"SATISFIED":1,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":3}`, with O1, O2 and O3 `NOT_PLANNED` and O4 `SATISFIED`.
This was re-run on main for this brief. FIX-001 serves O1, O2 and O3 but holds no test. FIX-002 holds every test, but
its Serves cell names only O4, and its id has no `-TEST` suffix. The rule in `requirementStatus` finds a requirement's
tests in only three ways:

- a task whose id passes `isTestTask` (the `-TEST` suffix);
- a sibling task named `<id>-TEST`;
- a task that touches a test file itself (`isSelfTested`).

None of these links FIX-002 to O1, O2 or O3.

### Where

`packages/core/lib/sunstone-reqs.js:343-351`: the per-requirement test collection, then
`if (tests.length === 0) status = 'NOT_PLANNED'`. `isTestTask` is at `:244`, and `isSelfTested` at `:267`. The copy
`.claude/lib/sunstone-reqs.js` is identical. `packages/full/lib/` links to `packages/core/lib/`.

### How to check

A Jest case over the add-truncate TRD shape: FIX-001 serves O1 to O3, and FIX-002 depends on FIX-001, touches a test
file and serves O4. Today the case gets `NOT_PLANNED` for O1 to O3. After the fix, those three count FIX-002 as their
test. The output's keys and key order stay identical to Sunstone's `trd-cli.js req-status`.

## 4. Make our eval coverage readable by Sunstone's coverage.js, unchanged (format #11)

### Steps

In a read-only clone of Sunstone-Partners/ensemble at c9a147fe, call its unchanged `computeCoverage`
(`evals/lib/coverage.js`) on this checkout:

```
node -e 'const c=require("<clone>/evals/lib/coverage.js");console.log(JSON.stringify(c.computeCoverage({repoRoot:process.cwd(),skillsDir:process.cwd()+"/evals/skills",exemptionsFile:process.cwd()+"/evals/exemptions.json"}).counts))'
```

### Expected

It lists this repository's shipped skills, each as evaluated, exempt or missing. The counts should agree with our own
`node test/evals/framework/sunstone-evals.js coverage double-dash json`.

### Actual

`{"evaluated":0,"exempt":0,"missing":0,"total":0}`, re-run on main for this brief. Sunstone's `listShippedSkills`
(`evals/lib/coverage.js:69-98`) reads `packages/<package>/skills/<skill>/SKILL.md`. Ours are at
`packages/skills/<skill>/SKILL.md`, and no package of ours has a `skills/` subfolder. It also refuses symlinked
package, `skills` and skill folders: each must be a real directory. A skill counts as "evaluated" only when a valid
`evals/skills/<skill>/eval.json` names it, and we write none. Sunstone's CLI reads only its own repository. Only
`computeCoverage({repoRoot, skillsDir, exemptionsFile})` takes a root, and `skillsDir` defaults to Sunstone's own
`evals/skills`.

### Where

- `test/evals/framework/sunstone-evals.js:120-128` (the `coverage` verb) and `test/evals/framework/sunstone/coverage`
  (our port).
- The skill list `packages/skills/framework-skills.txt`, and the skills under `packages/skills/`.
- Read only: Sunstone `evals/lib/coverage.js:69-98` and `:116`.

### How to check

The `computeCoverage` call above returns one row per shipped skill, with counts equal to
`sunstone-evals.js coverage double-dash json` over the same skill list. Today it returns total 0. A Jest test runs the same
comparison against a vendored copy of the read-only contract, or a fixture built in its shape, because CI has no
Sunstone clone.

## 5. Keep backticks in bead task titles (minor)

### Steps

Build the bead plan for the fixture TRD on main:

```
node -e 'const fs=require("fs"),p=require("./packages/core/lib/trd-parser.js"),b=require("./packages/core/lib/beads-plan.js");const md=fs.readFileSync("docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md","utf8");console.log(JSON.stringify(b.buildPlan({parsed:p.parseTrd(md),markdown:md,trdPath:"docs/TRD/add-truncate.md",prdPath:null}).plan).match(/"[^"]*FIX-001\*\*[^"]*"/)[0])'
```

### Expected

The title is `[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add `truncate(text, max)`to`src/text.js` and export
it (1h)`, keeping the backticks, as Sunstone's scaffold copies the task line verbatim.

### Actual

`[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add truncate(text, max) to src/text.js and export it (1h)`, with
the backticks gone. This was re-run on main for this brief. No Sunstone consumer reads past the `[trd:…]` prefix and
the `(Nh)` estimate, so no metric changes.

### Where

- `packages/core/lib/trd-parser.js:116`: `stripMarkup` removes `` ` ``. It is applied to the task's description at
  `:416-420`.
- `packages/core/lib/beads-plan.js:247`: the title text is built from that description.
- `stripMarkup` also feeds every other parser consumer: about 20 libs require `trd-parser`, plus task ids at `:403`
  and `:619`. A global change to it reaches all of them.

### How to check

The command above prints the title with its backticks, and a Jest case in the beads-plan tests asserts it. Today it
prints them stripped. The parser's existing tests still pass.

## Open questions

- Owner's call (default taken): the order. Item 1 is first in `sequence_order`, and item 2 blocks on it
  (`code_or_schema`, because it needs the fixed command). Items 3, 4 and 5 come after item 1 in `sequence_order` but
  do not block on it, because none needs its code. A blocking edge with no build need would misstate the plan.
- Owner's call (default taken), item 1: the shape of the fix. The default does three things. It makes the command's
  first action a script call that writes `implement.json` and prints the run's step list, so a run that skips the
  pipeline leaves a visible trace. It adds a deterministic check over a session log, run in Jest on the recorded log.
  It re-runs the headless build live at least twice in a fixture slot. Shrinking `implement-trd.md` is not part of
  this fix.
- Owner's call (default taken), item 3: how a separate test task is linked to a requirement. Default: a task that
  touches a test file and depends on an implementation task counts as that task's test, for every requirement the
  implementation task serves. `/plan` is not changed to write a test per task.
- Owner's call (default taken), item 4: how to become readable without moving our skills. Default: in Sunstone mode,
  write `evals/skills/<skill>/eval.json` for each evaluated skill, plus a generated Sunstone-shaped tree of real
  directories (`packages/<package>/skills/<skill>/SKILL.md`) under an output folder. `computeCoverage` reads that
  folder as `repoRoot`. Moving `packages/skills/` itself is out of scope.
- Owner's call (default taken), item 5: keep the parser's stripping for every other consumer. The parser exposes the
  raw description cell beside the stripped one, and `beads-plan.js` builds the title from the raw cell.
- Item 1's live check costs model time (about 14 minutes per headless run, as `implement-one-task.sh` notes). It was
  not re-run for this brief, and the defect was confirmed from the recorded session log.

Decisions: order: item 1 first, item 2 blocks on it, items 3 to 5 sequenced after it without a blocking edge (owner's
call, default taken, 2026-12-03). Fix shapes for items 1, 3, 4 and 5: the defaults above (owner's call, default taken
under unattended planning, 2026-12-03). Ship path: CI `.github/workflows/ci.yml` exists and references no secrets;
checked, no decision needed.
