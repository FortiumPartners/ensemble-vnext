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

