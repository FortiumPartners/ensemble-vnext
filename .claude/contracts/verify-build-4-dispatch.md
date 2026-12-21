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

