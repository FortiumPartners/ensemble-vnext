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
the fix loop makes when this run carried it.

`--chained` is **for callers only** (`/plan --implement` on a sweep list, and `/ship-build`'s
re-verification, each of which runs this command as one step of its own run). Strip it from the
arguments before reading the path, so it is never taken for one. It is honoured **for a sweep
file, or for a TRD run with `--criteria`** (Step 1); on any other input it is stripped and
ignored, and the run is an ordinary one — banner, notification and all. See "`--chained`" below (`.claude/contracts/verify-build-chained.md`, opened only as its Read when says).

`--criteria <ids>` (also for callers; D13) re-verifies only the named criteria of a TRD. Strip
the flag **and its value** (a comma- or space-separated list of criterion ids) before reading
the path, so neither is taken for one. See "`--criteria`" below.

---

## Why this exists separately from `/implement-trd`'s verification pass

**This command never dispatches an implementer itself.** It runs no phase, writes no task
state, and makes no commit beyond the loop's own artifacts — its fix loop (below) chains
`/implement-trd`, which is the implementer; this command still never dispatches one directly.

**It DOES derive the success definition when one is absent** — see step 3 (`.claude/contracts/verify-build-3-derive.md`, opened only as its Read when says). That is the whole
point of the command: the case it exists for is a run that used `--no-verify`, or one whose
loop crashed out, and in both the definition was never produced. A `/verify-build` that
refuses to derive can only ever run second, after a verification pass that already did the
work, which is precisely when you would not need it.

---

## Step files

This file is the core. The rest of the command is in the step files below, in the order they run.
Every `Step` number and section name this command cites is found through this table.
1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a
   time, and only when its step first starts in this run: never ahead of that step or its Read when.
   Do not act on a step from memory of its file. Every step begins with its Read: before anything else in this step, Read its file(s), even if familiar. A file already read is read again only after a
   compaction (rule 3).
2. **Read when** governs only this command's own run, with its own flags and settings. A session
   sent to a section of this command, by another command citing one of its steps by number, or by
   a step of this command ("the fix loop's step 2", "the `--resume` section below", the Readout's
   "Unsynced boards"), opens the file of the row that lists that section or number, whatever that
   row's Read when says.
3. After a compaction, follow **Re-reading after a compaction**, below, before acting.
4. A step file that cannot be read is a STUCK condition naming the file. Under an honoured
   `--chained`: the line `[STATUS: /verify-build] RETURN → STUCK: cannot read <file>` and no
   banner. Otherwise `═══ COMMAND STUCK: /verify-build ═══` with a `Reason:` naming the file and a
   `Next:` saying to restore it with `/rebase-project`, then `notify-complete.sh "verify-build"
   "stuck"`.

| Sections | File | Read when |
|---|---|---|
| Steps: Step 1, Step 1a, Step 1b | `.claude/contracts/verify-build-1-resolve.md` | always, when Step 1 starts |
| Step 2, Step 3 | `.claude/contracts/verify-build-2-preflight-inputs.md` | always |
| Step 3a | `.claude/contracts/verify-build-3-derive.md` | only when step 3 finds no success definition at the run's definition path, or the input is a sweep file (its sweep paragraphs apply whenever it is one) |
| Record the success definition, Step 3b, Step 3c | `.claude/contracts/verify-build-3-checks-lanes.md` | always |
| Step 4 | `.claude/contracts/verify-build-4-dispatch.md` | always |
| Step 5 | `.claude/contracts/verify-build-5-report.md` | always |
| Readout | `.claude/contracts/verify-build-readout.md` | at the end of the run, unless `--chained` is honoured |
| `--chained` | `.claude/contracts/verify-build-chained.md` | only when `--chained` is honoured (a sweep file, or a TRD with `--criteria`); read once Step 1 has resolved the input |
| `--criteria <ids>` | `.claude/contracts/verify-build-criteria.md` | only with `--criteria` on a TRD; read once Step 1 has resolved the input |
| `--fix [plan-path]`, `--resume` | `.claude/contracts/verify-build-fix-flags.md` | always, before Step 1 (it refuses `--fix` with `--resume` before step 1, and step 1a.1 sends a restarted run to its `--resume` section) |
| `--no-fix` | `.claude/contracts/verify-build-no-fix.md` | only when `--no-fix` is passed; read before Step 1, after `fix-flags` |
| The fix loop: step 0, step 1, step 2, step 3, step 4, step 5, step 6 | `.claude/contracts/verify-build-fix-loop.md` | only when the fix loop runs: a plan in force (`fix-flags` decides), and none of `--no-fix`, `--resume` (step 1a.1's automatic resume included), `--criteria` or a sweep file. Read after step 1a and before step 2, because its step 0 changes steps 2 to 3c |

### Re-reading after a compaction

Before acting: (1) find the current step with the rule below; (2) re-read every file this run's
flags and inputs pulled in: `fix-flags` always; `chained`, `criteria`, `no-fix` and `fix-loop`
when their Read when holds; `3-derive` when the input is a sweep file, for the sweep's dispatch
values in Step 4 and its evidence copy after Step 5; (3) re-read the current step's files and the
files it takes inputs from, as the table after the rule gives them. A step file that cannot be read is
STUCK (rule 4); never carry on from memory.

### Finding the current step after a compaction

This applies after a compaction only; a run started with `--resume` begins at Step 1. The first
line that matches decides. Nothing here writes anything or repairs state, and every line is tied
to the current run: a file an earlier run left behind never places the session.

The run's state file is the `statePath` Step 1 and the mode files set:
`.trd-state/<feature>/verification-state.json`; `.trd-state/<slug>-sweep/verification-state.json`
for a sweep file; `.trd-state/<feature>/reverify/verification-state.json` under `--criteria`
(`reverify/retry/` once its retry was dispatched). "The last entry" is the last
`functional_verification.runs` entry in `.trd-state/<feature>/implement.json` whose `command` is
`/verify-build`. Step 4's `verification-runs.js start` writes it, with `started_at` and
`outcome: null`, immediately before the first dispatch, and `finish` closes it. **The state file
is this run's** only when the last entry has `outcome: null` and the file was modified after that
entry's `started_at`: the workflow first writes the file from inside an agent, so until then it
holds an earlier run's outcome, and a file left with `outcome: null` by a run that stopped is
what step 1a.1 continues. A run `start` never counts (a sweep file, `--criteria`) has no entry of
its own, so lines 4 and 5 never match it.

1. This session has a `verify-functional` Workflow call that has not returned: wait for it, and
   never dispatch it a second time. When it returns, carry on from the step that made it (Step 4's
   dispatch or the `--criteria` retry, then Step 5; the fix loop's step 4, then its step 5). No file
   shows a dispatch before the workflow's first write, so only the session can tell.
2. The fix loop runs in this run and `functional_verification.fix.stopped` is `false`: the fix
   loop, in the round after the last `fix.rounds` entry (round 0 when there is none), at the first
   of that round's steps whose result is not on disk: its recorded discoveries (step 1 or 2), the
   chained build (step 3: its promoted tasks not yet `success` or `deferred` in `implement.json`),
   a state file whose `outcome` is set and that is newer than the build (step 4), the round's
   `fix.rounds` entry (step 5). Before its step 4 dispatch, redo steps 3 to 3c's resolution in
   memory with step 0's three additions; step 3a does not derive again, because the definition is
   on disk.
3. The fix loop runs, `fix.stopped` is `true` and the last entry has `outcome: null`: the fix
   loop's step 6.
4. The state file is this run's and has an outcome: Step 5 (the workflow returned; `finish` has
   not run).
5. The last entry has `outcome: null` and the state file is not this run's (absent, or not
   modified since `started_at`): `start` ran and the call was never made. Step 4, at its
   `Workflow` call: redo steps 3 to 3c's resolution in memory (step 3a does not derive again; the
   definition is on disk) and make the call without running `start` again, which would close this
   run's entry as `abandoned` and count a second run.
6. Otherwise: Step 1. Steps 1 to 3c run again; step 3a does not derive again when the definition
   is on disk; a state file with `outcome: null` (a dispatch that stopped without an outcome) is
   continued by step 1a.1, and `start` then continues its entry without counting it again; where
   this run had already finished, step 1a reads no change since its report and takes scope
   `none`, so nothing is re-run or counted twice. A run `start` never counts lands here whenever
   no call is outstanding.

Files to re-read, by current step (each name is `.claude/contracts/verify-build-<name>.md`):

| Current step | Files | Why the others |
|---|---|---|
| Step 1 | `1-resolve` | |
| Step 2 or 3 | `2-preflight-inputs`, and `3-derive` when its Read when holds | |
| Step 3b or 3c | `3-checks-lanes`, `2-preflight-inputs` | step 3's input list |
| Step 4 | `4-dispatch`, `3-checks-lanes`, `2-preflight-inputs` | the 35 fields come from steps 3 to 3c |
| Step 5 | `5-report` | |
| the fix loop | `fix-loop`, `2-preflight-inputs`, `3-checks-lanes`, `4-dispatch`, `5-report` | before its step 4 the session redoes steps 3 to 3c's resolution (line 2); its steps 4 and 6 run Step 4's dispatch and Step 5's report again |

`readout` is otherwise re-read when its Read when next holds, after the current step.

---

## Output discipline (see `.claude/rules/command-status.md`)

**Under `--chained` (a sweep file, or a TRD with `--criteria`) none of the rest of this section
applies:** the run ends with the one `RETURN` line from "`--chained`", above — no banner, no
`notify-complete.sh`, and under `--criteria` no publish and no `artifacts.js record`.

### Artifact link (see `command-completion.md`)

Ask first: `node .claude/lib/artifacts.js publish --kind verification-report` (add `--requested`
when this run's arguments carry `--publish`). On `publish: on`, publish the verification report (identical to
`/implement-trd` §9.0a — read that section and follow it (open `.claude/contracts/implement-trd-9-completion.md`), including its fresh listing and the
images the report embeds; the `--no-verify` clause there does not apply here) — the markdown
FILE, never a rendering of it — passing the stored URL (`node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind verification-report`; empty output means none) as `url:` when there is one.

**Then, per skill, not once for all: `node .claude/lib/artifacts.js publish --kind <skill>` (add `--requested` when this run carried `--publish`). On `publish: on`, publish each selected check's page** (identical to
`/implement-trd` §9.0a — read that section and follow it, in `.claude/contracts/implement-trd-9-completion.md`): one call per skill with a `files`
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
