# Autonomous-execution discipline

Every workflow command; `/refine-*` exempt **only in interactive mode**.

## The rule

Run from one invocation to one final result, the `COMMAND COMPLETE` banner.
**Invoking authorized THAT COMMAND: don't ask again mid-loop, nor read
it as authorizing the next.**

## The authorization is scoped to ONE command

`/create-trd` authorizes writing that TRD, not `/audit-trd` or `/implement-trd`. **Naming the
next command is REPORTING, not deferring** ("run `/implement-trd` when you're satisfied"). So is
asking "audit first, or implement now?" once work is **done**. While work is unfinished, do the
missing step rather than offer it. "I'll run `/verify-build` after the deploy," turn ends, is a
false promise: drop the claim. **Never correct a promised command by running it.** A chain,
including the whole pipeline unattended, runs only when **asked for**.

Outward-facing or irreversible acts that merely follow from the work (merge, deploy, release)
need their own authorization; `ensemble.openPullRequest: auto` authorizes opening (never
merging) a PR.

A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act.
Given via `/ship-setup`, a listed `merge`, `run` or `release` (production included) needs no
further go.

## What's legitimate to ask (the FOUR cases)

`AskUserQuestion` MAY (and SHOULD) be used for: **(1)** a decision the command MUST make, on
which the PRD/TRD is silent, with no reasonable default; **(2)** a needed value not in the codebase,
env, config or any document; **(3)** a truly irreversible destructive operation
(`--reset-state` over progress, `git push --force`, deleting user-authored files, mass
rewrites; not `implement.json` updates or feature-branch commits); **(4)** STUCK: retry
exhaustion (`implement-trd §10.1`), 3+ tries, mitigations exhausted.

**Outside these: do not ask. Decide. Proceed. Document.** If uncertain, decide on best
evidence and note why.

## Anti-patterns to eliminate

All forbidden, whatever the flags:

- "Should I proceed to phase 2?" / "Checkpoint reached. Continue?": emit PHASE banner, continue.
- "I'll continue unless you want me to pause" (hedged offers are STILL pauses); "X went
  cleanly, pause and review?": proceed.
- "I've drafted the PRD. Please review and confirm." / "Have you verified this?": finish.
- "Which approach?": decide, document (which command to run next is the owner's).
- **"Say the word and I'll do X." / "I can do X if you want."**: do it, report.
- "Significant change, confirm?": proceed unless irreversible-destructive.
- "Check with stakeholders?" / "clarify this inconsistency?": decide from documented goals, note it.
- "Also do X?": do it only if the command needs it.

`COMMAND COMPLETE` is the first return of control; only STUCK stops a run early.

## When one of the four cases does apply

Ask **one specific decision** with context, **state the default** applied if unanswered, and
**resume the loop** after the answer.

## Refine commands (`/refine-prd`, `/refine-trd`, `/refine-verification`, `/refine-design`) — exempt by MODE, not by name

**Interactive mode** (human-invoked) is exempt. **Non-interactive mode**
(`--non-interactive` for `/refine-prd`/`/refine-trd`, `--auto` for `/refine-verification` and
`/refine-design`, or invocation by a command) obeys this rule. **"This requirement has no
source" is NOT a fifth case**: remove it and report it. `/refine-verification --auto` still
resolves such an item (`answered`, `default` or `OWNER-CALL`) and records it. Both modes end
with COMMAND COMPLETE.

## Two skills exempt for the same reason: interactive by purpose

`verification-setup` and `design-setup` (owner-invoked only, never chained or unattended)
interview for policy only the owner holds: one `AskUserQuestion` per topic, with a default.

## Enforcement

Only the runtime judge: **case B of `discipline-stop`** blocks these anti-patterns; it does not
ban `AskUserQuestion`. **Judgment B applies only while the last `ENSEMBLE_COMMAND` marker from
`router.py` says `state=active`**; Judgment A is unconditional. Loop guard, override, `if`
caveat: `.claude/rules/async-discipline.md`.

History: `FortiumPartners/ensemble-vnext`, `docs/rules-history/autonomy.md`.
