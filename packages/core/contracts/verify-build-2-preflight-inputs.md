### 2. Preflight the environment

**First check the installed workflow:** `node .claude/lib/workflow-inputs.js check verify-functional`. A non-zero exit (it prints one line per stale workflow; a missing library also exits non-zero) ends the run STUCK, quoting that line and naming /rebase-project: `═══ COMMAND STUCK: /verify-build ═══`, `Reason:` the line, `Next:` run /rebase-project, then `notify-complete.sh "verify-build" "stuck" ...`. Under `--chained` (a sweep file or `--criteria`) emit only `[STATUS: /verify-build] RETURN → STUCK: <the line>` and no banner.


**Identical to `/implement-trd` §3.6a — read that section and follow it: open `.claude/contracts/implement-trd-3-environment.md` now.** No criteria exist
yet at this point (that only changes at step 3/3a, below), so this step classifies
ENVIRONMENTS only, by policy (D17): run `node .claude/lib/owner-rules.js resolve` first, as §3.6a does (`.claude/contracts/implement-trd-3-environment.md`) (this step runs it itself, including under `--chained` on a sweep file, which runs its own step 2), then read §1 of the copy `node .claude/lib/owner-rules.js path verification.md` prints and mark each
declared environment `usable`, `unusable` or `needs-owner`, as §3.6a defines those. It never
asks whether anything is up; the loop's setup check decides that before every attempt. Persist
the per-environment result and the `target` exactly as §3.6a documents in `.claude/contracts/implement-trd-3-environment.md`
(`state.functional_verification.environments`, set in memory then saved). Report the file's
shape too, exactly as §3.6a's `missingSections`-derived reporting does (`.claude/contracts/implement-trd-3-environment.md`) — naming
`/verification-setup` and whichever sections are missing (D10, D11) — not a fixed sentence.
Partial verification with stated gaps beats none.

**Nothing is asked in any mode (D1).** An environment that needs the owner takes the default —
its criteria resolve `not_verifiable` — and ISSUES names it and the one thing the owner must
supply. Each owner-rules notice `resolve` printed is also an ISSUES line in the readout (the owner acts: push or merge the rule change, or rebase the branch); a notice never stops the run. **Under the fix loop (the default whenever a plan is present, unless `--no-fix` was
passed) and under `--chained` (a sweep file; see "`--chained`" below in `.claude/contracts/verify-build-chained.md`),** the need is also recorded as a
`verification.md` discovery exactly as the fix loop's step 2 records one (in
`.claude/contracts/verify-build-fix-loop.md`; under `--chained` read only that step and run none of
the rest; D13: `kind: 'gap', blocksFeature: false, file: '.claude/rules/verification.md'`), named in ISSUES for "the owner,
at the next bridge". The owner answers it in `/refine-verification`, not mid-run.

### 3. Read the inputs from disk

First restore the feature's records if this worktree lacks them (`--resume` needs
`verification-state.json`):

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as today. A `failed` outcome is one ISSUES line, "records ref could not be fetched".

Exactly the inputs `/implement-trd` §8.1–§8.3 assemble. Read those sections (`.claude/contracts/implement-trd-8-verify.md`) for how each is derived rather than
restating the derivations here.

**The argument LIST is restated at §4, deliberately:** a drifted list shows in a diff, while a reconstruction
that silently omits a field (a dropped `statePath`) shows only when the workflow crashes. §3.3 of
`docs/TRD/functional-verification.md` stays the authority on what the fields ARE.

- `.trd-state/<feature>/success-definition.md` — **present → use it. Absent → DERIVE it,
  then proceed.** See 3a (`.claude/contracts/verify-build-3-derive.md`).
- `contractDir`, `notesPath`, `stackHintPaths`: paths, as /implement-trd §8.3 (`.claude/contracts/implement-trd-8-verify.md`) gives them; `rulingsPath`: `""`, or the `owner-rulings.md` the fix loop (step 0) or `--criteria` writes
- `.trd-state/<feature>/verification-state.json` — for `--resume`
- `since` — resolved per §8.3 (`.claude/contracts/implement-trd-8-verify.md`)
- `checks`, `checkComments`, `pagesDir` — resolved at step 3b (`.claude/contracts/verify-build-3-checks-lanes.md`), below (identical to
  `/implement-trd` §8.1b, `.claude/contracts/implement-trd-8-verify.md`), once `criteria` exists
- `exerciseLanes`, `refreshCommand`, `fullRunCommand` — resolved at step 3c (`.claude/contracts/verify-build-3-checks-lanes.md`), below (identical to
  `/implement-trd` §8.1a, `.claude/contracts/implement-trd-8-verify.md`), once `criteria` exists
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

