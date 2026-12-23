# Brief: Vendored scripts crash in ESM projects, and /create-prd hides the defaults it chose

Two independent issues from a benchmark run, reported by a customer product (Forge). The owner's
list, verbatim (only flag tokens rephrased):

> Two independent issues from a benchmark run reported by a customer product (Forge). (1) DEFECT:
> Ensemble's vendored helper scripts fail with 'require is not defined' in a target project whose
> package.json sets "type": "module". Cause, checked: packages/core/lib holds 128 .js files, 125
> using require(), and no package.json under the vendored .claude/ declares "type": "commonjs", so
> Node takes the project's ESM setting. Expected: every vendored .claude/ script (lib, hooks,
> scripts) runs in an ESM project as in a CommonJS one (for example by shipping a
> {"type":"commonjs"} package.json in the vendored runtime via scaffold/refresh, or renaming to
> .cjs); add a test that runs a representative hook and lib CLI inside a scratch project with
> "type": "module". (2) SMALL CHANGE: /create-prd hides the decisions it made on the owner's
> behalf. In the benchmark its PRD filled gaps with unconfirmed defaults, and its readout and any
> approval request named a file path instead of showing the decisions, so wrong guesses were only
> found after building. Expected: /create-prd's final readout (and any approval or Forge
> escalation it raises) lists, in the message itself, the decisions it made that the source did
> not state (input rules, limits, duplicates, what a refused entry leaves, persistence,
> empty/zero cases), each one line, marked as its own guess; the PRD records them in a findable
> section. Keep the readout to one screen. Do not add new owner questions (autonomy rules
> stand); this is about making defaults visible, not asking more.

The two are not coupled: either can land first. Each issue below is self-contained.

---

## Issue 1 — vendored `.claude/` scripts fail with "require is not defined" in an ESM project

### Steps

1. Make a scratch project whose package.json sets ESM:
   `S=$(mktemp -d); cd "$S"; git init -q; echo '{"name":"x","type":"module"}' > package.json`
2. Scaffold Ensemble into it from this checkout:
   `bash <repo>/packages/core/scripts/scaffold-project.sh` with its plugin-dir option set to `<repo>/packages/full`, target `"$S"`
   (exit 0).
3. Run a lib CLI: `node .claude/lib/artifacts.js` with its help option (any arguments)
4. Run a hook: `echo '{}' | node .claude/hooks/status.js`
5. `find .claude -name package.json` prints nothing.

### Expected

Every Node script the scaffold vendors and the runtime executes behaves in an ESM project exactly
as in a CommonJS one: step 3 prints artifacts.js's own usage error (that its state-dir option is required), step 4 prints its
`hookSpecificOutput` JSON and exits 0. The same holds after `scaffold-project.sh` with the
refresh flag on an existing install (that is how `/rebase-project` and the runtime-refresh hook
deliver updates), so projects already scaffolded get the fix on their next refresh.

### Actual

Steps 3 and 4 (reproduced 2026-12-22, Node on macOS) both fail:

```
file:///…/esm-repro/.claude/lib/artifacts.js:39
const fs = require('fs');
           ^
ReferenceError: require is not defined in ES module scope, you can use import instead
```

and the same for `.claude/hooks/status.js:60` and `.claude/hooks/session-context.js:27`. Every
hook Claude Code runs and every `node .claude/lib/<x>.js` call a command makes therefore crashes
in such a project.

Probed facts:

- `packages/core/lib/` has 128 `.js` files; 125 call `require()`, and the other 3
  (`agent-routing.js`, `fix-sizing.js`, `task-graph.js`) use `module.exports`. All are CommonJS.
- What a scaffold vendors as `.js` (counted in the scratch project): `.claude/lib/` 57 files,
  `.claude/hooks/` 7, `.claude/hooks/lib/` 4 (all CommonJS), `.claude/workflows/` 12, and one
  `__tests__/skill-md.test.js` per vendored skill (10). No `.claude/scripts/` is vendored into a
  target (it exists only in this repository's own `.claude/`).
- **`.claude/workflows/*.js` are Workflow-tool scripts written with `export const meta`** (ESM
  syntax, loaded by the harness, not by `node`). A single `{"type":"commonjs"}` at `.claude/`
  root would also cover them, so the marker must not sit there.
- The only package.json in the plugin source is `packages/core/hooks/package.json`
  (`name/version/main/devDependencies`, no `type`), and it is not vendored.
- Hand-check of the proposed fix: writing `{"type":"commonjs"}` as `.claude/lib/package.json`
  and `.claude/hooks/package.json` in the scratch project made steps 3 and 4 succeed (outputs as
  in Expected). `hooks/package.json` also covers `hooks/lib/`.

### Where

- `packages/core/scripts/scaffold-project.sh:553` — `copy_libs()` (destination `.claude/lib`);
  write the marker there on both a fresh scaffold and a refresh.
- `packages/core/scripts/scaffold-project.sh:1011` — `copy_hooks()` (destination
  `.claude/hooks`, which also holds `hooks/lib/` via `copy_hook_libs()` at :940); same.
- Shipped plugin layout: `packages/full/` (whatever the marker's source is must survive
  packaging, as the per-file symlinks in `packages/full/lib/` do — see the comment at
  `scaffold-project.sh:513-546`).
- New test beside `packages/core/scripts/scaffold-project.test.sh` (BATS).

Approach (decided under the owner's delegation, recorded as an OWNER-CALL): ship a
`{"type":"commonjs"}` package.json into each vendored folder that holds runtime CommonJS —
`.claude/lib/` and `.claude/hooks/` — and NOT at `.claude/` root (that would cover the ESM-syntax
workflow scripts). Renaming 125+ files to `.cjs` is rejected: it changes every
`require('../lib/x')` path, every `node .claude/lib/x.js` line in commands and docs, and the
hook manifest, for no extra benefit. Revisit if a future vendored folder mixes CommonJS and ESM
in one directory. If the implementer finds another vendored folder whose `.js` files the runtime
runs with `node`, it gets the same marker. A project-owned `package.json` already present in one
of those folders is overwritten only if it is the framework's own marker (refresh must not
clobber a file it did not write).

### How to check

A BATS test, failing today and passing after the fix, that: creates a scratch project with
`{"type":"module"}`; scaffolds from `packages/full`; asserts `node .claude/lib/artifacts.js`
exits with its own usage error (state-dir option required), not `require is not defined`; pipes `{}`
into `node .claude/hooks/status.js` and asserts exit 0 with JSON output; then runs the refresh
path on a project scaffolded before the fix (marker deleted) and asserts the marker comes back
and both commands still pass. Run: `bats packages/core/scripts/<new-test>.test.sh`. Plus the
existing `bats packages/core/scripts/scaffold-project.test.sh` stays green.

### Open questions

none — the one design choice (per-folder marker vs `.cjs` rename) is decided above as an OWNER-CALL.

---

## Issue 2 — /create-prd's readout names a file instead of showing the defaults it chose

### Steps

1. `grep -n "Open Questions" packages/core/contracts/prd-authoring.md` — line 361: the author
   contract already requires a `## Open Questions` section holding "every decision you made that
   the source did not settle", as a table `ID | Question | What I assumed | Why it matters | If
   I'm wrong`.
2. Read the author stage of `packages/core/workflows/create-prd.js` (lines 313-394): its
   return schema (`additionalProperties: false`) has `prd_path`, `requirements`,
   `empty_sections`, `beliefs`, `supersedes` — **no field for those assumed decisions**, and the
   author prompt's seven binding constraints (lines 328-342) never mention them.
3. Read the workflow's return (lines 498-533): `readout` prints the PRD path, the requirement
   count, scope drift, supersessions and "NOT YET VERIFIED". Nothing about decisions made
   without a source.
4. Read the command's readout template, `packages/core/commands/create-prd.md:213-251`: ADD BACK,
   RECORD THIS REJECTION, DELETE, LOWER, CHECK THE REASONING, NO ACTION. No group for "decided
   for you, no source"; the DECISIONS section of the four-section readout has nothing to fill it.
5. `/create-prd` raises no Forge escalation of its own; in a Forge run, the readout is what the
   PM and owner read. So the readout is the one message to fix.

### Expected

- The author returns, alongside the PRD, each decision it took that the source did not state
  (the PRD's Open Questions rows): one short line per decision with its PRD id, covering at least
  input rules, limits, duplicates, what a refused entry leaves behind, persistence, and
  empty/zero cases where the PRD had to pick one.
- `/create-prd`'s final readout shows them **in the message itself**, under a heading that says
  what to do (for example `CHECK MY GUESSES — decided without a source (N)`), each line
  `OQ-n  <what I picked> — my guess`, ordered by how costly a wrong guess is. One screen: past a
  cap (about 10 lines) it prints the first ones and `+N more in docs/PRD/<feature>.md §Open
  Questions`. The DECISIONS section of the four-section readout carries the count and points at
  that block.
- The PRD keeps them in its `## Open Questions` section (already required; the change makes the
  author prompt name it as binding constraint 8 so it is not skipped).
- The fallback path (`.claude/contracts/create-prd-fallback.md`) produces the same readout block.
- No new owner question: the command still asks nothing outside the four autonomy cases.

### Actual

The readout and anything forwarded from it name `docs/PRD/<feature>.md` and the requirement
count; the defaults the author chose live only inside the PRD file (if the author wrote the
section at all — nothing checks), so a wrong guess is found after building.

### Where

- `packages/core/workflows/create-prd.js:328-342` (author prompt binding constraints) and
  `:349-394` (author return schema: add the assumed-decisions array).
- `packages/core/workflows/create-prd.js:498-533` (return object and `readout` string: render the
  block, with the cap).
- `packages/core/commands/create-prd.md:213-251` (readout template and its ordering text: add
  the group, and say DECISIONS carries it).
- `packages/core/contracts/create-prd-fallback.md` (same block on the fallback path).
- `packages/core/contracts/prd-authoring.md:361` (only if wording needs aligning; the section is
  already required).
- Tests: `packages/core/workflows/create-prd.test.js` (15 tests today, all passing).

### How to check

New cases in `packages/core/workflows/create-prd.test.js`, failing today: with a stubbed author
returning two assumed decisions, the workflow's `readout` contains both lines, each marked as a
guess, and the return carries them as a field; with twelve, the readout shows the cap and
`+N more in … Open Questions`; with none, the readout says nothing about guesses; the author
prompt names the Open Questions requirement. Run:
`npx jest packages/core/workflows/create-prd.test.js`.

### Open questions

- **Owner's call, default taken:** the readout cap is about 10 lines, the rest pointed at the PRD
  section — the request says "one screen" and gives no number.
- **Owner's call, default taken:** "any approval request or Forge escalation it raises" is met by
  the readout alone, because `/create-prd` raises no approval or escalation of its own today
  (probed: no `forge_` call and no `AskUserQuestion` outside the four autonomy cases in
  `packages/core/commands/create-prd.md`). If a Forge-side escalation template quotes the
  readout, it inherits the block; Forge's own templates are not in this repository.

Decisions: ship path: `.github/workflows/ci.yml` exists and references no secrets; nothing to decide (checked 2026-12-22).
