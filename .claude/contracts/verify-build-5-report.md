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
build-STUCK path (step 3) before its banner (both in `.claude/contracts/verify-build-fix-loop.md`). Never under `--criteria` or for a sweep file:

```bash
node .claude/lib/verification-runs.js finish --state-dir .trd-state/<feature> --outcome <the outcome>
```

Copy the printed `runs` into `state.functional_verification.runs`. It prints `rulingDue`; when
`true` the count has reached the limit and the run did not end clean, so run `request` (as in step
1b, `.claude/contracts/verify-build-1-resolve.md`), record and publish `ruling-request.md` per the "Artifact link" section, and let the readout's
NEXT name it (Readout, `.claude/contracts/verify-build-readout.md`, `rulingDue: true`). `finish` has already rewritten the report's `**Next**:`
line to name it, so the published report agrees.

**Commit the verification notes** on the same line, with that call's exemptions plus `--chained` (never under
`--criteria` or `--chained`, never for a sweep file), so notes from the fix loop's later rounds are
covered too: run `node .claude/lib/record-files.js commit-notes --branch <branch from .trd-state/<feature>/implement.json>`.
With no recorded `branch`, do not call it and say so in one STATE line. It prints
`{ ok, outcome, reason, commit }`; `refused` is one ISSUES line; `skipped` and `unchanged` are silent;
never STUCK, never a gate on the push or the PR.

**`/implement-trd` §8.5 (`.claude/contracts/implement-trd-8-verify.md`) applies here in full: while the loop is in flight, its gaps are not yours to fix.**
Record them and let it finish.

---

