## `--fix [plan-path]`, `--no-fix`, and `--resume`

**The build-and-reverify loop below runs by default whenever a plan is present** —
`.trd-state/<feature>/verification-plan.md`, or a different path named explicitly with
`--fix <plan-path>`. `--fix` with no path never disables anything; it only ever names a plan.

**`--no-fix` makes the run report-only**, even with a plan on disk: it runs Steps 1–5 above
once and stops there, exactly like the no-plan case below.

**With no plan present** (and nothing to opt out of): the run is a single verify pass — Steps
1–5 above — and NEXT follows O4, in the Readout: `/refine-verification`, then `/verify-build`.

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

