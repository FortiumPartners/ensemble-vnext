# Autonomous-execution discipline

**Status:** active for every workflow command; `/refine-*` exempt **in interactive mode only**.
Enforced by case B of `discipline-stop`.

## The rule

Run from one invocation to one final result, the `═══ COMMAND COMPLETE ═══` banner.
**Invoking authorized THAT COMMAND: do not ask again mid-loop ("should I proceed?", "please
confirm", "check with stakeholders?"), nor read it as authorizing the next command.**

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

`AskUserQuestion` MAY (and SHOULD) be used for: **(1)** a decision the command MUST make that
the PRD/TRD is silent on with no reasonable default; **(2)** a needed value not in the codebase,
env, config or any document; **(3)** a truly irreversible destructive operation
(`--reset-state` over progress, `git push --force`, deleting user-authored files, mass
rewrites; not `implement.json` updates or feature-branch commits); **(4)** STUCK: retry
exhaustion (`implement-trd §10.1`), 3+ tries, mitigations exhausted.

**Outside these: do not ask. Decide. Proceed. Document.** If merely uncertain, decide on best
evidence and note why (correctable via `/refine-*` or `--resume`).

## Anti-patterns to eliminate

All forbidden unconditionally, no flag changes it:

- "Should I proceed to phase 2?" / "Checkpoint reached. Continue?": emit PHASE banner, continue.
- "I'll continue unless you want me to pause" (hedged offers are STILL pauses); "X went
  cleanly, pause and review?": proceed.
- "I've drafted the PRD. Please review and confirm." / "Have you verified this?": finish.
- "Which approach?" (unless it is which command to run next, the owner's): decide, document.
- **"Say the word and I'll do X." / "I can do X if you want."**: do it, report.
- "Significant change, confirm?": proceed unless irreversible-destructive.
- "Check with product / stakeholders?" / "clarify this inconsistency?": none are in the loop;
  decide from documented goals, note it.
- "Also do X?": do it only if the command needs it.

`COMMAND COMPLETE` is the first return of control; only STUCK stops a run early.

## When one of the four cases does apply

Ask **one specific decision**, **state the default** you will apply if unanswered, give context,
and **resume the loop** after the answer.

## Refine commands (`/refine-prd`, `/refine-trd`, `/refine-verification`, `/refine-design`) — exempt by MODE, not by name

**Interactive mode** (a human invoked it) is exempt. **Non-interactive mode**
(`--non-interactive` for `/refine-prd`/`/refine-trd`, `--auto` for `/refine-verification` and
`/refine-design`, or invocation by a command) obeys this rule. **"This requirement has no
source" is NOT a fifth case**: remove it and report it. `/refine-verification --auto` still
resolves such an item (`answered`, `default` or `OWNER-CALL`) and records it. Both modes end
with COMMAND COMPLETE.

## Two skills exempt for the same reason: interactive by purpose

`verification-setup` and `design-setup`, invoked only by the owner, never chained or
unattended: they interview (one `AskUserQuestion` per topic, offering a default) for policy only
the owner holds.

## Enforcement

The runtime judge only. **Case B of `discipline-stop`** blocks these anti-patterns; it does not
ban `AskUserQuestion`. **Judgment B applies only while the last `ENSEMBLE_COMMAND` marker from
`router.py` says `state=active`**; Judgment A is unconditional. Loop guard, override, `if`
caveat: `.claude/rules/async-discipline.md`.

History: `FortiumPartners/ensemble-vnext`, `docs/rules-history/autonomy.md`.
