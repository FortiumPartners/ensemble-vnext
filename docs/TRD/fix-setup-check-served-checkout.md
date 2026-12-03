# TRD: fix-setup-check-served-checkout

**Source PRD**: None — defect, from the brief `docs/plans/fix-setup-check-served-checkout/brief.md` (2026-12-02)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | For an environment the owner declared as served from another checkout (`servedFrom`, an absolute path), the setup check reads the build as `matches` when the running build contains the feature HEAD, and accepts a port listener whose git top-level is that declared checkout; on the Forge `fix-slow-plan-read` payload the action is `proceed` | the reproduction below; brief, 2026-12-02 | yes |
| O2 | With a declared serving checkout, a running build that is not shown to contain HEAD (ancestry exit 1, exit 128, or no ancestry reported) is still `differs` and a problem, its fix line naming a deploy of the branch to the declared checkout | brief "Expected", 2026-12-02 | |
| O3 | A listener in any checkout other than this one and the declared one is still `other-checkout` and a problem, and an environment with no declared serving checkout behaves exactly as today | brief "Expected", 2026-12-02 | yes |
| O4 | The setup agent is told the declared serving checkout and reports the raw ancestry fact per commit token (`git merge-base --is-ancestor` exit codes), and `/implement-trd` §8.1a step 7 resolves `servedFrom` from the owner's own text, copied and never inferred | brief "Where", 2026-12-02 | |

## Reproduction

### Steps
1. Write the Forge `fix-slow-plan-read` setup payload (head `479529c032c077900c49458aea066587c680593c`, checkout `/private/tmp/forge-vnext-feature-50-fix-slow-plan-read`, environment `production`, reach ok, identity output `930b2d23f71ca7f347c5dafec1d60e35c6211f0f`, listener on 9800 with top-level `/Users/james/dev/forge`, plus `servedFrom: "/Users/james/dev/forge"` and `identity.ancestry: [{"token":"930b2d23f71ca7f347c5dafec1d60e35c6211f0f","exitCode":0}]`) to a file.
2. `node packages/core/lib/functional-verification.js decide-setup --file <that file>`
3. `git -C /Users/james/dev/forge merge-base --is-ancestor 479529c 930b2d23` exits 0 — the deployed commit (the merge of PR #457) contains the feature HEAD. [ran 2026-12-02]

### Actual
`{"action":"setup-failure", ... "build":"differs","holder":"other-checkout"}` with two problems: "running build is from 930b2d23…, not HEAD 479529c" (fix "rebuild or restart production from this checkout") and "port 9800 is held by a process in another checkout (/Users/james/dev/forge)". [ran 2026-12-02]

### Expected
`"action":"proceed"`, `"build":"matches"`, holder `declared-checkout`, no problems.

**Root cause** [ran]: `decideSetup` (`packages/core/lib/functional-verification.js`) has exactly one route to `matches` — an identity token that is a prefix of HEAD — so a deployed merge commit that contains HEAD is `differs`; and its holder rule treats every listener whose top-level differs from this checkout as `other-checkout`, with no notion of a checkout the owner declared as the environment's home. Both rules fire on every run of a product served from its own production checkout, so it can never reach `proceed`.

## Decision

Add one optional, owner-declared fact per environment: `servedFrom`, an absolute path the environment runs from (`""` or absent = none, today's behaviour). It flows command → workflow → setup agent → `decideSetup`:

- **`decideSetup` stays pure and does the classifying (D3).** The setup agent only reports raw facts: for each commit token in the identity output it runs `git -C <servedFrom> merge-base --is-ancestor <head> <token>` and records `identity.ancestry: [{token, exitCode}]`. `decideSetup` reads ancestry ONLY when the fact carries a non-empty `servedFrom`, and only for tokens its own `BUILD_TOKEN` extracted; with no declaration a non-prefix commit is `differs` exactly as today.
- **Build rule with `servedFrom`:** a token that prefixes HEAD → `matches` (unchanged); else an ancestry entry for one of the tokens with exit code `0` → `matches`; otherwise, where today's rule says `differs`, it is still `differs`, a problem — with the problem naming why (exit 1: "does not contain HEAD"; exit 128 or nothing reported: "could not be shown to contain HEAD") and the fix "deploy the branch to <servedFrom>, then run verification again". A missing ancestry fact is never a flag: the identity output was readable and named another commit, which D4 does not cover, and exit 128 (HEAD unknown to the serving checkout) is strong evidence the feature was never deployed.
- **Holder rule with `servedFrom`:** a listener whose top-level equals `servedFrom` (trailing slashes trimmed) is not "another checkout"; when every known listener is in this checkout or the declared one and at least one is in the declared one, holder is `declared-checkout` — neither a problem nor a flag. Any listener elsewhere is still `other-checkout`, a problem, and still blocks the refresh (D5).
- **No identity fallback.** With `servedFrom` declared but no identity command, the build stays `unknown` and flagged, as today. The serving checkout's HEAD is not the commit the running process was built from (a deploy that fast-forwards the checkout but fails to restart would read `matches`), and inventing that method is what D8 rejected. Forge's case declares its identity command, so O1 does not need it.
- **Resolution in the command:** `/implement-trd` §8.1a step 7 copies `servedFrom` from the owner's own text for that environment (`verification.md` §1/§2, then `.claude/verification-notes.md`, then the TRD's `## Verification Environment`) — the same order and the same "copied, never inferred" rule as `identity` — and states it in the readout. No new `verification.md` column (D8 rejected one; owner's call, default taken 2026-12-02).
- **Size:** 9 files touched (`packages/core/lib/functional-verification.js` and its test, `packages/core/workflows/verify-functional.js` and its test, `packages/core/commands/implement-trd.md`, `docs/TRD/verification-preflight.md`, and the three `.claude/` copies).
- the description asks for the declared checkout's HEAD as the build identity when no identity command is declared; cut - a checkout's HEAD is not the running build's commit, it would let a failed restart read `matches`, and the Forge case declares its identity command.
- the description asks for `containsHead: null` to be a flag; cut - it would turn today's `differs` problem into a flag whenever the ancestry lookup fails; a missing ancestry fact stays a problem.
- the description names the field `identity.containsHead`; renamed to `identity.ancestry: [{token, exitCode}]` so the library, not the agent, classifies (D3), as the brief allows.
- Kind: declared `defect`; the reviewer reads it as a `change` (a new owner-declared field). Kept as `defect`: the check refuses a correctly deployed product it is meant to pass.

Rejected: a `matches` for any commit that merely exists in the serving checkout's history (would pass a stale deploy); a `containsHead` boolean reduced by the agent (D3: classification drifts when a model does it); treating the declared checkout's listener as `this-checkout` (hides that the run is not measuring this worktree's build, which the fix line must still be able to say).

## Non-Goals

- No change to the refresh rule (D5): a `differs` on a non-refreshable production target is `setup-failure`, correctly — the remedy is a deploy, which the loop never runs.
- No new `verification.md` column, no `/verification-setup` question.
- No change for any environment without a declared serving checkout.
- No deploy, restart or fetch performed by the setup agent.
- Squash or rebase merges are not recognised: a squash-merged feature is never an ancestor of the deployed commit, so it reads `differs`. Forge and this repo use merge commits.
- `servedFrom` is compared with git's top-level after trimming trailing slashes only; a path through a symlink (`/tmp` vs `/private/tmp`) reads `other-checkout` — it fails closed. The owner should write the resolved path.

## Verification Artifacts

None apply — the change is a pure library decision, a workflow prompt and command prose; no screen renders data and no design is involved.

## Verification Environment

**Environment**: local
**Refresh**: none declared — tests and libraries read the working tree
**Cannot be checked there**: a live Forge verification run against `/Users/james/dev/forge` (another product's production service)

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | How the owner declares the serving checkout | Copied from the owner's own text for the environment (verification.md §1/§2, verification-notes.md, the TRD), never inferred; no new verification.md column; absent → `""`, unchanged behaviour | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | `decideSetup`: accept optional `servedFrom` on a fact and optional `identity.ancestry` (`[{token, exitCode}]`); add the contains-HEAD route to `matches` (an ancestry exit 0 on an extracted token, only with `servedFrom`), the deploy fix line on `differs`, and the `declared-checkout` holder; validate the new fields; update the JSDoc. Add Jest cases to `describe('decideSetup (§3.1)'`. | O1, O2, O3 | None | (a) The Forge payload in Reproduction returns `proceed`, `build: matches`, holder `declared-checkout`, no problems — and the same payload returned `setup-failure` before the change. (b) Same payload with the ancestry exit code `1` → `differs`, a problem whose fix names `/Users/james/dev/forge` and contains "deploy", action `setup-failure`; the same with exit `128`, and with `ancestry` absent, → also `differs` and a problem. (c) Same payload with `servedFrom` removed, or set to a different path → `differs` and `other-checkout`, both problems, exactly the pre-fix result (ancestry ignored). (d) An ancestry exit 0 for a token NOT in the identity output → still `differs`. (e) With `servedFrom` set, a second listener in a third checkout → `other-checkout`, a problem. (f) A non-string `servedFrom`, or an `ancestry` that is not an array of `{token: string, exitCode: number or null}`, throws a `TypeError`. (g) All existing `decideSetup` tests pass unchanged. |
| FIX-002 | `verify-functional.js`: accept an optional `servedFrom` on each `setupTargets` entry (string; `""` or absent = none; non-empty must be absolute); pass it to the setup agent in the targets JSON; tell the agent to copy `servedFrom` into each fact and, when it is non-empty and the identity command ran, to run `git -C <servedFrom> merge-base --is-ancestor <head> <token>` for each 7-40 character hex token in the identity output and record each as `{token, exitCode}` in `identity.ancestry` — raw exit codes, no judgement. Add tests in `verify-functional.test.js`. | O4, O1 | FIX-001 | (a) A relative `servedFrom` or a non-string one is rejected before any agent runs. (b) A target without `servedFrom` validates as today. (c) The setup agent's prompt gives the payload shape with `servedFrom` and `identity.ancestry`, and instructs `merge-base --is-ancestor` with raw exit codes recorded; the targets JSON carries the target's `servedFrom` (`""` when absent) and its identity unchanged. (d) The whole `verify-functional.test.js` suite passes. |
| FIX-003 | `/implement-trd` §8.1a step 7: add `servedFrom` to the setupTargets entry, resolved from the owner's own text in the same order and under the same "copied, never inferred" rule as `identity`, and state it in the readout line. Add revisit notes to `docs/TRD/verification-preflight.md` D8, D9 and §3.1's build/holder bullets. Copy the three changed runtime files into `.claude/` (`lib/functional-verification.js`, `workflows/verify-functional.js`, `commands/implement-trd.md`); `packages/full` resolves through symlinks. | O4 | FIX-001, FIX-002 | (a) §8.1a step 7's entry shape lists `servedFrom` and the prose says it is copied, never inferred, and `""` when the owner wrote none. (b) `diff` between each `packages/core` file and its `.claude/` copy is empty. (c) `npx jest` passes in full (the command-surface tests that pin §8.1a still match). |
| AMEND-001 | [defect] decideSetup honours an ancestry exit 0 even when servedFrom names the wrong checkout, so the build reads matches (1 problem) where FIX-001 criterion (c) requires the pre-fix differs + other-checkout (2 problems); fix: ignore ancestry whenever a known listener sits in a checkout that is neither this one nor servedFrom (the declaration is contradicted), and make the different-path test asse (`packages/core/lib/functional-verification.js`) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: functional-verification.js 739-743; Forge payload with servedFrom /somewhere/else gave build matches, holder other-checkout, 1 problem; functional-verification.test.js ~4477 checks only holder and action) | amendment — no objective recorded | None | [defect] decideSetup honours an ancestry exit 0 even when servedFrom names the wrong checkout, so the build reads matches (1 problem) where FIX-001 criterion (c) requires the pre-fix differs + other-checkout (2 problems); fix: ignore ancestry whenever a known listener sits in a checkout that is neither this one nor servedFrom (the declaration is contradicted), and make the different-path test asse no longer holds |
| AMEND-002 | [test-gap] no test pins the /implement-trd §8.1a step-7 servedFrom prose (entry shape lists servedFrom; copied, never inferred; "" when the owner wrote none or wrote a non-absolute path); add assertions to verify-command-surface.test.js beside the step-7 heading test (`packages/core/commands/verify-command-surface.test.js`) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: implement-trd.md ~2158-2175; verify-command-surface.test.js:2160 matches only the heading) | amendment — no objective recorded | None | [test-gap] no test pins the /implement-trd §8.1a step-7 servedFrom prose (entry shape lists servedFrom; copied, never inferred; "" when the owner wrote none or wrote a non-absolute path); add assertions to verify-command-surface.test.js beside the step-7 heading test no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/functional-verification.js`, `packages/core/lib/functional-verification.test.js`
- **Reuse:** `trimSlashes` (already used by the holder rule) for comparing `servedFrom` with a listener's top-level; the existing `addProblem` / `addFlag` helpers; `BUILD_TOKEN` token extraction unchanged. [read]
- **Replaces:** the single `hit`/`wrong` branch in the build-identity block and the `others` filter in the holder block — extended, not duplicated. `heldElsewhere` must stay true only for genuine other checkouts, so the refresh exception (D5) is unchanged. [read]
- **Follow:** validate-then-throw for new fields (the `decideSetup` input-validation block), but both new fields are OPTIONAL — absent means today's behaviour, so every existing caller and test stays valid. Fix strings are plain words, like the existing ones.
- **Careful:** `ancestry` must be ignored when `servedFrom` is empty, and only entries whose token is one `BUILD_TOKEN` extracted from the output count. This narrows, but does not remove, trust in the agent: it copies `servedFrom` into the payload, as it already copies `refreshable`. A listener matching `checkout` and `servedFrom` both (they are equal) must still read `this-checkout`.

### FIX-002
- **Touches:** `packages/core/workflows/verify-functional.js`, `packages/core/workflows/verify-functional.test.js`
- **Reuse:** the `SETUP_TARGETS` validation IIFE (around line 486) and the setup prompt builder (`targetsJson`, around line 1326); test helpers `setupTarget()`, `baseArgs()`, `makeAgentStub`, `runWorkflow` in the test file (around line 3116). [read]
- **Replaces:** nothing; `targetsJson` gains `servedFrom`. `t.identity` is also read at ~3907-3930 (the ISSUES line and the before/after-Exercise build check); with no fallback those readers need no change. [read]
- **Follow:** validation messages in the existing `verify-functional: setupTargets[i] (...) needs ...` form. The workflow has no shell or filesystem; the agent gathers the ancestry fact.
- **Careful:** `verify-functional-trd-sync.test.js` pins the workflow's `a.*` read count — this change reads no new `a.*` key (only a field on an existing one). Do not touch `JUDGE_SCHEMA` or the outcome map.

### FIX-003
- **Touches:** `packages/core/commands/implement-trd.md`, `docs/TRD/verification-preflight.md`, `.claude/lib/functional-verification.js`, `.claude/workflows/verify-functional.js`, `.claude/commands/implement-trd.md`
- **Reuse:** the existing step-7 entry block and its "`identity` is copied from what the owner wrote, never invented or inferred" sentence; the TRD's "**Revisit**" convention in the decisions table. [read]
- **Replaces:** nothing. [read]
- **Follow:** `verify-build.md` reuses §8.1a by reference ("Identical to `/implement-trd` §8.1a"), so it needs no edit. `.claude/` copies are byte-identical to `packages/core` today (`diff -q` empty, [ran]); keep them so by copying.
- **Careful:** `verify-command-surface.test.js` matches `7\. \*\*Resolve \`setupTargets\`` and the §8.3 field list (34 fields) — add no dispatch field; `servedFrom` lives inside each `setupTargets` entry.

### AMEND-001

- **Touches:** `packages/core/lib/functional-verification.js`

### AMEND-002

- **Touches:** `packages/core/commands/verify-command-surface.test.js`

## Could Not Verify

State after the `/audit-build` re-audit (2026-12-02). All five verifiers reported. The re-audit was limited to whether the previous round's two defects are fixed and to the files changed since commit `d2ef6ed8`; it took no fresh sample, so the earlier round's results for FIX-001 to FIX-003 stand on that round alone. Both defects are fixed and tested: a `servedFrom` that names the wrong checkout now gives the pre-fix result (AMEND-001, `packages/core/lib/functional-verification.js` and its test), and the §8.1a step-7 `servedFrom` prose is pinned by `packages/core/commands/verify-command-surface.test.js` (AMEND-002).

- **Not checked by the audit — live run.** A live end-to-end Forge verification run (a setup agent gathering the ancestry fact against `/Users/james/dev/forge`) was not run: that is another product's production service, listed nowhere in `verification.md` §1, and its run belongs to Forge. The decision is proven on the recorded payload; the agent's prompt is proven only by its text, so nothing here shows a live setup agent emits `servedFrom` and `ancestry` correctly.
- **Not checked by the audit — product fidelity.** This TRD has no PRD (it comes from the brief `docs/plans/fix-setup-check-served-checkout/brief.md`), so no audit round validated against product requirements; the code was checked against this TRD only. Whether the TRD captures everything the brief asked for, or dropped something, was not checked.
- **Not re-checked by this re-audit — unchanged code.** Files not changed since `d2ef6ed8` were not re-read in this round; their standing rests on the previous round.
