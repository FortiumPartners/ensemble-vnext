**Record the success definition.** Once the file exists, whether found present at step 3,
written by the spec-scope path or just derived here, record it in the manifest:
`node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind success-definition --path .trd-state/<feature>/success-definition.md --command /verify-build`
(no `--url`: it is not published). A failed record is one line in ISSUES, never STUCK. For a
sweep file (chained or not) the feature is `<slug>-sweep`.

### 3b. Append the check criteria

**Identical to `/implement-trd` §8.1b — read that section and follow it: open `.claude/contracts/implement-trd-8-verify.md` now.** `criteria` now
exists (step 3 or 3a); select the checks the TRD's `## Verification Artifacts` section names
(or the same defaults §8.1b applies when it is absent or silent), append their rows, and
resolve `checks`, `checkComments` and `pagesDir` exactly as §8.1b documents (`.claude/contracts/implement-trd-8-verify.md`). **Stop before
§8.1b's last two steps (`.claude/contracts/implement-trd-8-verify.md`)** (the must-pass-coverage read and the class cross-check): they run at step
3c, once, so they are not run twice.

**Under `--criteria`, skip this step entirely** (no check-skill rows; `checks` is `{}`,
`checkComments` `[]`, `pagesDir` still set, under `reverify/`).

Under the fix loop (below), union the plan's `## Extra checks` table into this selection
first, restricted to rows naming a `check`-role skill in `framework-skills.txt` — a row naming
the `support`-role `verification-setup`, or any other skill whose role is not `check`, is left
out of the selection and reported in ISSUES (D11).

### 3c. Resolve criteria to environments and lanes

**Identical to `/implement-trd` §8.1a — read that section and follow it, in `.claude/contracts/implement-trd-8-verify.md`.** `criteria` now
includes the check rows appended at step 3b, and step 2's per-environment results are on disk
(`.trd-state/<feature>/implement.json`'s `functional_verification.environments`) — bucket each
criterion exercisable / not-verifiable against those results (nothing is asked here
either; step 2 asked nothing), then derive `exerciseLanes`, `refreshCommand`,
`fullRunCommand` and `coverageFloor` from `verification.md` §1a/§2/§5a exactly as §8.1a
documents (`.claude/contracts/implement-trd-8-verify.md`) — `coverageFloor` via `read-coverage-floor`, `null` on an `invalid` line, named in
ISSUES with the same D9 wording. Also `verificationDigest` and `preclassified`, via the two CLI
calls §8.1a step 8 documents in `.claude/contracts/implement-trd-8-verify.md` (the design-map paths come from step 3b here, as §8.1b step 3
records them).

**Blocking policy — read as `/implement-trd` §8.1a (`.claude/contracts/implement-trd-8-verify.md`) reads it, except that an invalid line ends
this command STUCK (below) rather than rendering a `not run` report.** Run
`node .claude/lib/functional-verification.js read-blocking-policy "$(node .claude/lib/owner-rules.js path verification.md)" --stack "$(node .claude/lib/owner-rules.js path stack.md)"`
and hold its `policy` as `blocking` (`'all'` when none is declared). Hold `blockingNote` as its `waiverRefused` (a string), else `null`: when present, `policy` is already `'all'` (a declared `must-pass` is not applied because no tracker can take the waived failures) and DECISIONS says so. On `status: 'invalid'` the
run ends `═══ COMMAND STUCK: /verify-build ═══`, with `Reason:` naming the raw line
("verification.md's blocking policy does not parse (`<raw>`)") and `Next:` `/verification-setup`;
nothing is dispatched. Under `--chained` it ends on the `RETURN → STUCK: <reason>` line instead.
Under `--criteria` the policy is passed as read; it changes nothing there because the subset is
must-pass criteria.

**Must-pass coverage — identical to `/implement-trd` §8.1b steps 7 and 8; read them in
`.claude/contracts/implement-trd-8-verify.md` and follow them.** For a TRD, run `node .claude/lib/functional-verification.js must-pass-coverage --trd <TRD>
--definition .trd-state/<feature>/success-definition.md` and hold its `criteria` as `mustPassIds`,
its `uncovered` as `mustPassUncovered`, its `evidenceOnly` as `evidenceOnly` (sent as
`evidenceOnlyIds`) and its `coreCriteria` as `coreCriteria` (sent as `coreMustPassIds`), unchanged
— never read the `Must pass` or `Board class` column yourself — then run §8.1b's class cross-check (`.claude/contracts/implement-trd-8-verify.md`)
against step 3b's `comparisonRows`. A sweep file has no TRD and declares no must-pass (D19): skip
the call and use `[]` for all four.

**Under `--criteria`, 3c's coverage floor and must-pass are overridden** — a subset is not the
whole definition, so a floor measured over it is meaningless: `coverageFloor` is `null`,
`mustPassIds` is the must-pass-coverage `criteria` restricted to the named ids,
`evidenceOnlyIds` is `evidenceOnly` and `coreMustPassIds` is `coreCriteria`, each restricted to the
named ids too, and `mustPassUncovered` is `[]`. `fullRunCommand` is `""` (no end-of-run full deploy).
`preclassified` is `[]` (D25: a subset is not the whole definition, and the workflow throws on a
preclassified id that is not in `criteria`).

