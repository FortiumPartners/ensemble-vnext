# Brief: /plan with the implement flag runs /refine-trd unattended before building, instead of only naming it

Flags in this brief are written in words ("the auto flag" means double-dash auto), because `/plan` strips its own flags from its whole argument.

## Steps
1. Read `packages/core/commands/plan.md:1054-1072`, the subsection headed "`/refine-trd` — named, never invoked". After `audit-trd`, `/plan` asks `plan-weight.js` `verification(...).refineTrdRecommended`; when it is true, the readout's NEXT line names `/refine-trd docs/TRD/<slug>.md`, and the text says "Do not call `/refine-trd` and do not wait for it ... `/refine-trd` stays interactive precisely so a human is the one who answers it".
2. Under `/plan` with the implement flag the run chains straight on to `/implement-trd` (`plan.md`, chained build), so whatever is in the TRD's `## Open Questions` after the audit reaches the build unanswered. The NEXT line is read only after the build has already happened.
3. Read `packages/core/lib/plan-weight.js:132`: `refineTrdRecommended: kind === 'change' && weight === 'medium' && openQuestionCount > 0`. It is false for every defect and refactor whatever their open questions (checked: `verification({kind:"defect",weight:"medium",openQuestionCount:3}).refineTrdRecommended` prints `false`).
4. Read `packages/core/commands/refine-trd.md`: it has an auto mode (line 29: a `product-manager` closes the open questions, a `technical-architect` runs the challenge pass) but:
   - no chained mode: it always ends with `═══ COMMAND COMPLETE: /refine-trd ═══` and calls `.claude/hooks/notify-complete.sh` (lines 296-312);
   - it assumes its source is a PRD: the Provenance check (line 147) asks "Does it trace to the PRD ...", the readout template (line 210) prints `SOURCE: docs/PRD/<feature>.md + changelog rulings`, and Phase 1b (line 170-175) defines the source as "the original source ∪ every ruling cited in the changelog" without saying where the original source is for a TRD with no PRD. A `/plan` TRD has no PRD; its source is `docs/plan/<slug>.investigation.md` (`plan.md:435`, `plan.md:950`, passed as `source:` to `audit-trd` at `plan.md:1041`). Run unattended, refine's Provenance check can strike a requirement the investigation record sources as "traces to nothing in the PRD".
5. Read `packages/core/templates/claude-directory/rules/autonomy.md:63-68` (vendored as `.claude/rules/autonomy.md`): it names the non-interactive mode of `/refine-prd` and `/refine-trd` as "non-interactive" (double-dash non-interactive), but both `refine-prd.md` and `refine-trd.md` take the auto flag (their `argument-hint` lines, line 5). It also says "Both modes end with COMMAND COMPLETE", which a chained mode contradicts.

Source of the problem statement: Forge measured 99 open questions across four shipped features reaching the build, with one escaped security defect and one fix round traced to them (Forge repository, `docs/research/refine-usage-2026-12-21.md`; not in this repository).

## Expected
- At medium weight, when open questions still stand in the TRD after `audit-trd`, `/plan` with the implement flag runs `/refine-trd` with the auto and chained flags on that TRD, and only then chains `/implement-trd`. Without the implement flag `/plan` keeps naming `/refine-trd` in NEXT as today (it does not build, so nothing is lost by waiting for a human).
- `/refine-trd` accepts the `/plan` investigation record as its source: given a TRD whose source is `docs/plan/<slug>.investigation.md` (passed explicitly, or found because no PRD exists and the investigation record does), Provenance and Omission are judged against that record plus changelog rulings, and the readout prints `SOURCE: docs/plan/<slug>.investigation.md + changelog rulings`. A requirement the investigation record sources is never struck.
- `/refine-trd` has a chained mode, like `/audit-build`'s: no banner, no `notify-complete.sh`, it returns a one-line status to its caller (complete, or STUCK with the reason) plus its OWNER-CALL decisions, and it still records its artifact.
- The run's final readout (the chained `/implement-trd` readout that ends a `/plan` with the implement flag) leads its DECISIONS with refine's OWNER-CALL decisions, each named in words with its id.
- `autonomy.md` (template and vendored copy) names the auto flag as the non-interactive mode of `/refine-prd` and `/refine-trd`, and says a chained run ends on its caller's banner.
- `plan.md`'s "named, never invoked" subsection and its "stays interactive precisely so a human is the one who answers it" sentence are rewritten to say: interactive when a human runs it, run unattended with the auto flag by `/plan` with the implement flag, because the build would otherwise start on unanswered questions.
- `plan-weight.js` `verification()` reports the decision `/plan` reads (see Decisions: kinds), with `plan-weight.test.js` updated to match.

## Actual
- `plan.md:1070-1072`: "**Do not call `/refine-trd` and do not wait for it.** It appears only as this one line of readout text ... `/refine-trd` stays interactive precisely so a human is the one who answers it".
- `refine-trd.md` has no chained mode (`grep -c "chained" packages/core/commands/refine-trd.md` prints `0`) and does not know the investigation record (`grep -c "investigation.md" packages/core/commands/refine-trd.md` prints `0`).
- `autonomy.md:64`: names "non-interactive" (double-dash non-interactive) as the mode flag for `/refine-prd` and `/refine-trd`, while both commands take the auto flag.
- `plan-weight.js:132`: the recommendation is `change`-only.

## Where
- `packages/core/commands/plan.md:1054` (the subsection to rewrite; and the chain into `/implement-trd` that must now run refine first)
- `packages/core/commands/refine-trd.md:147`, `:170`, `:210` (source = PRD assumption), `:296-312` (banner and notify, where the chained mode branches); `:5` and `:253` (argument hint and usage)
- `packages/core/templates/claude-directory/rules/autonomy.md:63-68` (and the vendored `.claude/rules/autonomy.md`)
- `packages/core/lib/plan-weight.js:132` and `packages/core/lib/plan-weight.test.js:107-135`
- `packages/core/commands/implement-trd.md` readout (DECISIONS leads with refine's OWNER-CALLs when chained from `/plan`)
- Vendored copies under `.claude/` are refreshed from `packages/core` the usual way; `packages/core/commands/refine-recommend-prose.test.js` pins refine prose and may need its fixtures updated.

## How to check
Deterministic (run before and after; each prints the "before" value today):
1. `grep -c "non-interactive" packages/core/templates/claude-directory/rules/autonomy.md` prints `1` now; `0` after (or the line names the auto flag for refine-prd and refine-trd).
2. `grep -c "never invoked" packages/core/commands/plan.md` prints `1` now; `0` after.
3. `grep -c "chained" packages/core/commands/refine-trd.md` prints `0` now; non-zero after, with the no-banner, no-notify rule stated.
4. `grep -c "investigation.md" packages/core/commands/refine-trd.md` prints `0` now; non-zero after.
5. A new prose test pinning items 1-4 and the `plan.md` ordering (refine before the `/implement-trd` chain) fails now and passes after; `npx jest packages/core/lib/plan-weight.test.js packages/core/commands` passes after; the full battery (`npx jest`, `bats` on touched shell tests, `pytest packages/router/tests`) stays green.

Live proof (owner rule: a change must show a net improvement and no regression), in the `fixtures` environment of `.claude/rules/verification.md` (headless `claude` sessions in print mode with the plugin directory `packages/full` in scaffolded slots, up to 4 at once):
6. At least 3 runs of `/plan` with the implement flag on a small fixture change at medium weight whose TRD carries planted open questions after audit. Each run must show: (a) `/refine-trd` ran with the auto and chained flags before `/implement-trd`; (b) the TRD's `## Open Questions` is closed after refine (every planted question answered or recorded as an OWNER-CALL); (c) no requirement that the investigation record sources was struck (diff the TRD before and after refine against the investigation record); (d) the build still passes its phase gate and audit; (e) the final readout's DECISIONS leads with the OWNER-CALLs. Report added wall time and tokens per run against the same change built without refine (baseline: the current `/plan` with the implement flag on the same fixture), as "Ns, was Ms" and "N tokens, was M".

## Open questions
- Which kinds trigger the unattended refine: only `change` (the current `refineTrdRecommended`), or any kind at medium weight with open questions after audit? Owner's call; default taken: any kind at medium weight with at least one open question after audit, because the open-question failure is not specific to changes and a defect's unanswered question reaches the build the same way.
- If refine in chained mode returns STUCK (two requirements contradict and choosing needs the owner), does `/plan` still build? Owner's call; default taken: no — `/plan` ends COMMAND STUCK naming the contradiction and the build does not start, because building on contradicting requirements is the failure this change exists to prevent.
- Which of the two flag names wins for item (c)? Default taken: the commands' existing auto flag; `autonomy.md` changes to match, not the commands (no caller uses "non-interactive", and renaming the flag would break existing invocations).
- Where refine's OWNER-CALLs travel to the final readout: default taken: refine records them (it already records the TRD artifact; add its decisions to the TRD's changelog entry or a refine run record under `.trd-state/<slug>/`), and the chained `/implement-trd` readout reads them from there. The implementer picks the exact place and records it as an OWNER-CALL.
- At trivial and small weight `/plan` runs no audit, so there is no post-audit open-question count: this change leaves those weights as they are.

Decisions:
- Ship path: merge to `main` plus a green `.github/workflows/ci.yml` run, per CLAUDE.md "Shipped"; `ci.yml` exists and references no repository secrets: check passed, nothing for the owner.
- Kinds that trigger refine: any kind at medium weight with open questions after audit (owner's call, default taken under the auto flag, 2026-12-21).
- Refine STUCK under `/plan` with the implement flag: stop before building, end STUCK (owner's call, default taken under the auto flag, 2026-12-21).
- Flag name: the auto flag; autonomy.md is corrected to match (owner's call, default taken under the auto flag, 2026-12-21).
