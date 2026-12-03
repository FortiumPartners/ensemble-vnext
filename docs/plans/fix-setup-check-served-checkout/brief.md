# Brief: the verification setup check refuses a product that is served from its own production checkout

The functional-verification loop runs a setup check before it exercises anything: is the
environment reachable, is the running build made from the code under test, and is the port
held by this checkout or by someone else's. For a product that is always served from a
separate, declared checkout (Forge: launchd `com.forge.server` runs `/Users/james/dev/forge`,
which each deploy fast-forwards), that check can never pass, so every verification run ends
`setup-failure`, nothing is judged, and the feature goes to a ship ruling with every criterion
waived. Two rules in `decideSetup` cause it, and both must change together for such a product
to pass; they are one fix, not a list.

## Steps

1. Write the setup payload the setup agent gathered on Forge feature `fix-slow-plan-read`
   (2026-12-02) to a file: head `479529c032c077900c49458aea066587c680593c`, checkout the
   feature worktree `/private/tmp/forge-vnext-feature-50-fix-slow-plan-read`, one fact for
   environment `production` with reach ok, identity output
   `930b2d23f71ca7f347c5dafec1d60e35c6211f0f` (exit 0), holderCheck `ran`, one listener on
   port 9800 whose git top-level is `/Users/james/dev/forge`, refreshCommand `""`,
   refreshCount 0, refreshExitCode null, debugRefresh null. A copy of this payload, plus the
   proposed new fields (`servedFrom` on the fact, `identity.containsHead: true`), is in How to
   check.
2. Run `node packages/core/lib/functional-verification.js decide-setup` with the file option
   pointing at it.
3. Confirm the deployed commit does contain the feature HEAD: in `/Users/james/dev/forge`,
   `git merge-base` with the is-ancestor option, `479529c 930b2d23`, exits 0 (930b2d23 is
   "Merge pull request #457 from islayjames/feature/50-fix-slow-plan-read").

## Expected

When the owner has declared that an environment is served from another checkout (an absolute
path the environment runs from), the setup check:

- reads the build as `matches` when the running build's commit, or that declared checkout's
  HEAD when no build-identity command is declared, **contains** the feature HEAD (the feature
  HEAD is an ancestor of it), not only when it equals the feature HEAD;
- accepts a port listener whose git top-level is that declared checkout (a holder value such
  as `declared-checkout`, not a problem and not a flag);
- still reports `differs` when the running build does not contain the feature HEAD, with a fix
  line that says to deploy the branch to the declared checkout rather than "rebuild or restart
  from this checkout";
- still refuses a listener in any checkout that is NOT declared (`other-checkout`, a problem,
  exactly as today), and still behaves exactly as today for every environment with no
  declared serving checkout.

On the payload in Steps, with the declaration present, the action is `proceed`.

## Actual

```
{"action":"setup-failure","reason":"production: running build is from 930b2d23f71ca7f347c5dafec1d60e35c6211f0f, not HEAD 479529c; production: port 9800 is held by a process in another checkout (/Users/james/dev/forge)", ... "build":"differs","holder":"other-checkout" ...}
```

The same two problems are recorded on every criterion (FS-1 to FS-8) of Forge feature
`fix-slow-plan-read` in `/private/tmp/forge-vnext-feature-50-fix-slow-plan-read/.trd-state/fix-slow-plan-read/verification-state.json`
(outcome `setup-failure`), and its `ruling-request.md` shows 2 of 2 runs ending
`setup-failure` and a recorded ruling of "ship", with all eight criteria waived.

## Where

The decision is pure (no git, no lsof), so the ancestry fact must be gathered by the setup
agent and passed in; the fix spans four places:

- `packages/core/lib/functional-verification.js:719` — build identity: `tokens.find((t) =>
headLower.startsWith(t))` is the only route to `matches`; any other hex token is `differs`
  (line 720-724). Add the "contains HEAD" route for a target with a declared serving checkout.
- `packages/core/lib/functional-verification.js:733-746` — holder: every listener whose
  top-level differs from `checkout` is `other-checkout` and a problem (line 741). Accept a
  listener in the declared serving checkout; keep refusing every other one. Also the input
  validation at lines 644-678 and the JSDoc at 617-640 for the new fields.
- `packages/core/workflows/verify-functional.js:494-523` (setupTargets validation) and
  `:1349-1371` (the setup agent's prompt): carry the declared serving checkout on the target,
  and tell the agent, for each commit token in the identity output (or, with no identity
  command, that checkout's `rev-parse HEAD`), to test ancestry of `head` with `git merge-base`
  and the is-ancestor option, and report the result (`true`, `false`, or `null` when git does
  not know the commit).
- `packages/core/commands/implement-trd.md:2149-2168` (§8.1a step 7, which `verify-build.md`
  reuses) — resolve the serving checkout from what the owner wrote for the environment in
  `verification.md` §1/§2, then `.claude/verification-notes.md`, then the TRD's
  `## Verification Environment`, the same order and the same "copied, never inferred" rule as
  `identity` (decision D8 of `docs/TRD/verification-preflight.md`), and state it in the
  readout. Mirror into `.claude/commands/` and `packages/full` as the repo's sync does.

Design record: `docs/TRD/verification-preflight.md` decisions D8 (build identity, line 86) and
D9 (another checkout holds it, line 87), and §3.1 lines 220-221; both need a revisit note.

## How to check

Before the fix, this prints `"action":"setup-failure"`; after it, `"action":"proceed"` with
`"build":"matches"` and a holder that is not `other-checkout` (the field names `servedFrom`
and `identity.containsHead` are the proposed contract; if the implementation names them
differently, the payload is changed to match and the check is otherwise the same):

```
cat > /tmp/forge-setup.json <<'EOF'
{"head":"479529c032c077900c49458aea066587c680593c","checkout":"/private/tmp/forge-vnext-feature-50-fix-slow-plan-read",
 "facts":[{"environment":"production","refreshable":false,"servedFrom":"/Users/james/dev/forge",
  "reach":{"ok":true,"detail":"200"},
  "identity":{"command":"git -C /Users/james/dev/forge rev-parse HEAD","output":"930b2d23f71ca7f347c5dafec1d60e35c6211f0f\n","exitCode":0,"containsHead":true},
  "holderCheck":"ran","listeners":[{"port":9800,"pid":123,"toplevel":"/Users/james/dev/forge"}]}],
 "refreshCommand":"","refreshCount":0,"refreshExitCode":null,"debugRefresh":null}
EOF
node packages/core/lib/functional-verification.js decide-setup <the file option> /tmp/forge-setup.json
```

Plus new Jest cases in `packages/core/lib/functional-verification.test.js` (`describe('decideSetup (§3.1)'`, line 4164):
the payload above proceeds; the same payload with `containsHead: false` is `differs` and a
problem; the same listener with no `servedFrom` (or a different one) is still
`other-checkout` and a problem; `containsHead: null` is a flag, not a problem. The whole Jest
battery (`npx jest`) stays green.

## Open questions

- **How the owner declares the serving checkout** (owner's call, default taken): no new column
  in the owner-governed `verification.md` (D8 rejected one). The command copies an absolute
  path the owner already wrote as where the environment runs from (Forge's §1 row says "runs
  `/Users/james/dev/forge`"), from the same three sources as `identity`; absent, `servedFrom`
  is `""` and behaviour is unchanged.
- **Merge-not-yet-deployed case** (settled by the rule, noted for the builder): a run before
  the deploy fast-forwards the serving checkout still reads `differs`, which is correct; the
  fix line names the deploy, not a rebuild from the worktree.

Decisions: declaration source for the serving checkout: copied from the owner's own text in verification.md §1/§2, verification-notes.md or the TRD, never inferred, no new verification.md column (owner's call, default taken under auto, 2026-12-02). Ship path: CLAUDE.md Shipped names `.github/workflows/ci.yml`, which exists and references no secrets; nothing to decide.
