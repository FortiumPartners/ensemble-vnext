# Brief: Publishing documents to claude.ai is opt-in by default, for every project

Shape: small change. One wanted change with coupled parts: switching the default alone would make every ordinary design command end STUCK, so the resolver, the settings, the design contract, the docs and the tests land together.

Owner ruling, 2027-01-01: "Yes" to making publishing opt-in in Ensemble's shipped default, for every project. It replaces the 2026-11-16 ruling behind `docs/TRD/publish-artifacts-per-kind.md` ("spikes, design rounds, TRDs always publish").

In this brief "the publish flag" means the run argument spelled double dash publish, which several commands already accept.

## Steps
1. From the repository root, ask the resolver about each kind with the setting absent, `true`, and an empty object:
   `node -e 'const a=require("./packages/core/lib/artifacts.js");for(const s of [undefined,true,{}])for(const k of ["trd","report","design","design-system","prd"])console.log(JSON.stringify(s),k,a.publishDecision(k,{settings:s}).publish)'`
2. Read `ensemble.publishArtifacts` in `packages/core/templates/claude-directory/settings.json`, `.claude/settings.json` and `packages/full/.claude/settings.json`.
3. Read section 5 of `packages/core/contracts/design-commands.md`: what a design command does when its kind is off.

## Expected
- **Resolver.** With the setting absent, `true`, an empty object, or malformed, no kind publishes. A kind publishes only when the run carries the publish flag (the resolver's "requested" input) or the setting is an object with that kind set to `true`. An object's `true` turns on only the kinds it names. Unchanged: a top-level `false` turns everything off, a request included; a request beats a per-kind `false`.
- **Manifest.** Every document that is recorded today is still recorded in `artifacts.json` with its local path, and with an empty url when it was not published, so Forge can serve it from the path.
- **Not publishing is not a failure.** A run whose kind is off ends COMPLETE if its work is done, names the local path, and raises no ISSUES line, STUCK or warning about a missing link. This includes the design commands: with the kind off, `docs/ui/<slug>/` (boards, map, renders) is the deliverable.
- **Docs and prompts** say publishing is off unless asked for, and how to ask.

## Actual
- Step 1 prints `true` for `trd`, `report`, `design` and `design-system` in all three cases, and `false` for `prd`.
- Step 2: all three files hold `true`, and `scaffold-project.sh` backfills `True` into projects that lack the key.
- Step 3: with the kind off, a design command finishes its disk work and then ends `COMMAND STUCK` with "publish step not run". Once the default is off, every ordinary design run would end STUCK.

## Where
Edit the sources under `packages/core/`; refresh the vendored `.claude/` copies the way this repository normally does.

**Code and settings**
- `packages/core/lib/artifacts.js:58` `PUBLISH_DEFAULTS` (the four kinds that are on); `:236` the "on by default" branch; header comment `:32-36`; comment `:54-57`. The `:237` reason wording ("off by default for <kind>: pass ... to publish it") is asserted by tests and can stay.
- `packages/core/templates/claude-directory/settings.json:193`, `.claude/settings.json:193`, `packages/full/.claude/settings.json:193`.
- `packages/core/scripts/scaffold-project.sh:1848-1853` backfill and its comment. Keep `setdefault`: a value already in a project is never rewritten. An existing `true` simply stops publishing, through the resolver.

**Design commands: kind off means finished, not stuck**
- `packages/core/contracts/design-commands.md:22-38` (section 1 step 2) and `:190-208` (section 5). Separate the two cases section 5 joins today: kind off (ends COMPLETE) and kind on but no Artifact tool in the session (publishing was asked for and could not happen: stays STUCK). A resolver error reads as off with one ISSUES line, as in the other commands.
- `packages/core/commands/create-design.md:41-43` and `:178-182`; `packages/core/commands/design-system.md:39-46` and `:72-76`; `packages/core/commands/refine-design.md:222-226`; `packages/core/commands/sync-design.md:87`.
- Those four commands have no publish flag, so no run could explicitly request a canvas. Add it: strip it from the arguments, pass it to the resolver as the request for both `design` and `design-system`, and have `/sync-design` hand it to the `/design-system` it chains.
- When a design already has a canvas recorded in `design-map.json` and the kind is off, leave that url in the map, publish nothing, and say in STATE that the canvas was not updated. Turning the kind on later then resumes with the same canvas.

**Prompts and contracts that state the old default**
- `packages/core/contracts/command-completion.md:69-107` ("publishes it as an artifact", the value table, the publish flag paragraph).
- `packages/core/commands/task.md:8-10` ("a task's report publishes by default").
- `packages/core/templates/claude-directory/rules/command-status.md:86` and `.claude/rules/command-status.md:86`: add that publishing is off unless the run or the project asks. This file loads in every session, so keep it to one line.
- Re-read the publish flag descriptions in `create-prd.md`, `create-trd.md`, `refine-prd.md`, `refine-trd.md`, `plan.md`, `implement-trd.md` and `verify-build.md`. Most ("even where the kind is off by default") stay true; change only what becomes misleading.

**Docs**
- `docs/guides/ARCHITECTURE.md:294`, `docs/guides/INSTALL.md:203-220`, `docs/guides/CONCEPTS.md:76-85`, `docs/guides/PROCESS.md:270`, `:370-372`, `:626-633`.
- `docs/reference/design.md:162` and `:170`; check the publish rows of `docs/reference/authoring.md`, `implement-trd.md`, `other-commands.md` and `verification.md`.
- `docs/rules-history/command-status.md:442` says "with publishing on by default": add a dated entry rather than rewriting history.
- `docs/TRD/publish-artifacts-per-kind.md`: one note at the top that the 2027-01-01 ruling replaced its defaults. Leave other past TRDs and plans as they are.
- `CHANGELOG.md` under Unreleased, naming the effect on existing projects: documents stop publishing after the upgrade, and how to turn a kind back on.
- `CLAUDE.md` states no publishing default today (only "per-kind publish" in its release list, line 322). Add at most a short status mention.

**Tests to change**
- `packages/core/lib/artifacts.test.js:375-475` (the ON list, "a per-kind true enables that kind only", the CLI cases, the malformed-settings case that expects `publish: on`).
- `test/integration/tests/scaffold-delivery.test.sh:213` ("a fresh scaffold arrives with publishArtifacts ON").
- `test/integration/tests/notify-on-complete.test.sh:626` (requires the shipped value to be a boolean in all three settings files), `:651` ("publishArtifacts ships ON by default (owner decision, 2026-08-24)") and the backfill check at `:707-710`.
- `packages/core/commands/create-design-prose.test.js:105-108`, `packages/core/commands/design-system-prose.test.js:24-27`, `packages/core/contracts/design-commands.test.js:61` and `:121`.
- `test/helpers/step-boundary-baseline.json` only if the command text it quotes changes.
- Keep `packages/core/commands/publish-switch-prose.test.js` passing: every publish site still asks the resolver and records an empty url when off.

**Do not edit** `.claude/rules/verification.md` or its template `packages/core/templates/claude-directory/rules/verification.md`. The `claude-artifacts` row is owner-governed; it says what verification may exercise, not what publishes by default.

## How to check
1. This exits 1 today and must exit 0 after:
   `node -e 'const a=require("./packages/core/lib/artifacts.js");const K=["trd","report","design","design-system","prd"];const p=(k,settings,requested)=>a.publishDecision(k,{settings,requested}).publish;const ok=K.every(k=>!p(k)&&!p(k,true)&&!p(k,{})&&p(k,true,true)&&p(k,{[k]:true})&&!p(k,false,true))&&!p("trd",{prd:true});process.exit(ok?0:1)'`
2. The same command against `./.claude/lib/artifacts.js` exits 0 (the vendored copy matches).
3. A freshly scaffolded project, and one refreshed from a settings file holding `true`, both answer `publish: off` for `trd` and `design`; a project holding `{"trd": true}` or `false` keeps its value unchanged after a refresh.
4. Prose tests assert that a design command whose kind is off ends COMPLETE with an empty url recorded, and that kind on with no Artifact tool still ends STUCK.
5. Jest, pytest and the BATS suites pass.

## Open questions
None blocking. The choices below were made without asking; each is the owner's to change.

Decisions: value shipped in the settings template and backfill: an empty object rather than `true`, because `true` would read as "on" while publishing nothing, and `false` would also block a run that asks to publish (owner's call, default taken, 2027-01-01).
Decisions: a design command with publishing off: ends COMPLETE, replacing the rule that the canvas is the design (owner's call, default taken, 2027-01-01; follows from "a run that does not publish must not report a missing URL as a failure").
Decisions: the publish flag is added to the four design commands that publish, so "unless a run explicitly requests it" holds for designs too (owner's call, default taken, 2027-01-01).
Decisions: pages already published on claude.ai: left alone; nothing is deleted (owner's call, default taken, 2027-01-01).

Out of scope, in the Forge repository: Forge's planning commands publish unless the setting is exactly `false`, without asking this resolver, so they keep publishing until Forge changes them. Do not edit that repository from this feature; name it in the pull request.
