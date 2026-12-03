# TRD: eval-coverage-sunstone-readable

**Source PRD**: None — defect decided in session (item 4 of workplan fix-sunstone-conformance-followups)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | Sunstone's unchanged `computeCoverage`, given the generated folder as `repoRoot`, this repository's `evals/skills` as `skillsDir` and `evals/exemptions.json`, returns one row per skill in `framework-skills.txt`, with no errors and the same per-skill status and counts as `sunstone-evals.js coverage --json`. | the reproduction below; brief section 4 | yes |
| O2 | The files are written in Sunstone mode only, and the writer never deletes or overwrites a file it did not generate. `packages/skills/` does not move. | owner's decision, 2026-12-03 (default taken) |  |

## Reproduction

### Steps
`node -e 'const c=require("./test/fixtures/sunstone/reference/evals/lib/coverage.js");console.log(c.computeCoverage({repoRoot:process.cwd(),skillsDir:process.cwd()+"/evals/skills",exemptionsFile:process.cwd()+"/evals/exemptions.json"}).counts)'`
(the vendored file is byte-identical to Sunstone's at c9a147fe) [ran: diff]

### Actual
`{ evaluated: 0, exempt: 0, missing: 0, total: 0 }` [ran]

### Expected
The counts of `node test/evals/framework/sunstone-evals.js coverage --json`: 0 evaluated, 0 exempt, 16 missing, 16 total today. [ran]

Root cause [ran]: `listShippedSkills` looks for `packages/<package>/skills/<skill>/SKILL.md`; ours are one level higher. `evaluated` also needs a valid `evals/skills/<skill>/eval.json` beside a real `fixture/` directory, and we write none.

## Decision

size: 8 files touched (new test/evals/framework/sunstone/coverage-tree.js and its test, sunstone-evals.js, sunstone-conformance.test.js, test/evals/README.md, .gitignore, CHANGELOG.md, NOTICE)

predecessor: eval results in Sunstone's form (#253, merged 2026-12-03, 40326ced) already provides: the coverage port, the vendored Sunstone `computeCoverage`, and the staged two-layout differential tests (AMEND-003).
rebuilds: nothing; the new tests reuse the vendored code, `suite-fixture.js` and the port.

Add a verb, `sunstone-evals.js coverage-tree [--dir DIR]` (`--out` means a file on `coverage`, so it is not reused), gated like `write-log` (setting off: say so, write nothing, exit 0). `coverage` stays read-only. It writes:

1. **The tree**, default `<root>/evals/sunstone-tree`: `packages/skills/skills/<skill>/SKILL.md` for each listed skill, real directories, SKILL.md copied from `<root>/packages/skills/<skill>/` only (never `.claude/skills`). Package name `skills`, so rows agree with the port's `packages: ["skills"]`.
2. **`<root>/evals/skills/<skill>/eval.json` and `fixture/`** for each listed skill the port calls `evaluated`. Nothing for a missing, exempt or unlisted skill.

eval.json, from the skill's first spec in path order: `id` = the skill name (two skills may share a spec name, and Sunstone silently drops a duplicate id), `skill`, `description` (if any), `runtimes: ["claude"]`, `prompt` = `spec.prompt || spec.test_case.base_prompt` (the runner's own expression, run-eval.js:409; variant suffixes are left out because Sunstone's two arms share one plain prompt), `repeats` = `runs_per_variant`, `bar` = `sunstone.bar` if set, `checks` = one `{type:"testsPass", command}` per binary check, where command keeps the shell and absolute workspace path our runner uses: it records the starting folder, runs the check under `bash -c`, and gives `{workspace}` that absolute path, so a check that changes folder still works. Pass is exit 0. Our 30-second limit becomes Sunstone's 120; `success_pattern` is ignored by our runner and dropped. Further specs for the same skill cannot be held in one eval.json; they are named in the output, and the status is unaffected.

Most specs name starting files in another repository (`fixture.repo`, `fixture.path` or a per-variant `fixture_path`), not in this checkout; some carry inline `fixture.setup_files`. `fixture/` holds one generated README.md naming the repository and the with-skill variant's path, or saying the spec has inline setup; it is not a copy of the workspace, and the eval is readable for coverage, not runnable by Sunstone. Never invent starting files, prompts or checks: a spec with no prompt, no binary check, or a value Sunstone's rules reject (for example a prompt starting with "-", "@" or "/") is an error naming the spec, exit 2, not a made-up value.

Ownership: the tree root and each generated skill folder hold a marker file `.generated-by-ensemble` listing every generated file with its SHA-256. A marked folder is replaced or removed only when its files match that list; an extra or edited file is exit 2 with nothing written. Each folder is built complete in a temporary sibling and renamed into place, so a crash never leaves a folder without its marker; a leftover temporary folder carrying the marker is cleaned up on the next run. The verb validates everything before writing, removes marked folders whose skill is no longer evaluated, and refuses (exit 2, nothing written) an unmarked existing target, a symlink on a target path, any unmarked folder in `evals/skills` that holds an eval.json (it would change Sunstone's counts), or any error in our own coverage report (a stale exemption, for example). Each generated skill folder holds a `.gitignore` of `*`; `evals/skills/` itself is not ignored, so hand-written evals stay visible to git. Validation in our code is limited to what generated values can break; the tests run the vendored loader over the output. `--dir` must not be, contain or sit inside `packages/`, `evals/skills`, or be or contain the repository root. A listed skill with no SKILL.md is an error.

Review applied before building: hashes in the marker, per-folder ignore, skill-name ids, the whole-folder check, the prompt expression and the check wrapper.

absorbed: none
not absorbed: CI does not run `test/evals/` (`package.json` ignores it) — existing choice; this works without changing it

## Non-Goals
Moving `packages/skills/`; changing the `coverage` verb or Sunstone's code; writing evals or exemptions for our 16 skills; items 1, 2, 3 and 5 of the plan.

## Verification Artifacts

None apply — a command-line file writer: no screens, design frames, data views or screen flows.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the coverage-tree writer, its verb and tests | O1, O2 | None | (1) The vendored `computeCoverage` over a generated copy of this repository's skill list returns one row per listed skill, `errors: []`, and the same row statuses and counts as the port; without the writer it returns total 0. (2) The same holds on a root with one evaluated, one exempt and one missing skill, the evaluated one through the generated eval.json. (3) Setting off: exit 0, nothing written. (4) An unmarked `evals/skills/<skill>` with an eval.json, an unmarked `--dir`, a symlinked target, a file added to or edited in a generated folder, and a stale exemption each exit 2 with existing content unchanged. Two skills whose specs share a name are both `evaluated` in Sunstone's result. A spec with a top-level `prompt` works. A generated check run through the vendored `testsPass` passes and fails as ours does, with `{workspace}` used after a `cd`. (5) A skill that stops being evaluated loses its generated folder on the next run. (6) A spec with no prompt exits 2 and writes nothing. |
| FIX-002 | Document the verb, ignore its output, add the changelog entry | O1 | FIX-001 | README names the verb, the exact `computeCoverage` call and the fixture limit; README says to re-run the verb before each read (the output is a snapshot); `git check-ignore evals/sunstone-tree/x` lists it and `git check-ignore evals/skills/x` does not; NOTICE is updated if the file reproduces Sunstone behaviour; CHANGELOG Unreleased has the entry. |

## Task Grounding

### FIX-001
- **Touches:** `test/evals/framework/sunstone/coverage-tree.js` (new), `test/evals/framework/sunstone/coverage-tree.test.js` (new), `test/evals/framework/sunstone-evals.js`, `test/evals/framework/sunstone-conformance.test.js`
- **Reuse:** `coverage.computeCoverage`, `loadSpecs` (returns file, name, skill; re-read the yaml for the body), `listedSkills`, `isSkillName`; `suite.sunstonePaths`, `sunstoneEnabled`, `parseFlags`; the vendored `test/fixtures/sunstone/reference/evals/lib/coverage.js` and `eval-def.js` (tests only); `suite-fixture.js` `makeRoot`/`devLoopSpec`/`writeSpec` [read]
- **Replaces:** nothing
- **Follow:** `write-log` for the gate and `io`/exit codes (0, 2); the file-header style of `sunstone/coverage.js`; temp roots in tests, never this checkout's `evals/` [read]
- **Careful:** Sunstone's validator rejects unknown keys, so the marker must be a separate file; `repeats`/`bar` must be positive integers with bar <= repeats; duplicate eval ids are rejected; any string beginning `TODO:` is rejected; `packages/skills` in the tree must not gain stray files under `skills/`. [read: Sunstone eval-def.js]

### FIX-002
- **Touches:** `test/evals/README.md`, `.gitignore`, `CHANGELOG.md`, `NOTICE`
- **Reuse:** the README "Command line" list; the `/evals/results/` ignore block [read]
- **Replaces:** nothing
- **Follow:** existing Unreleased entry style [read]
- **Careful:** do not ignore `evals/baselines/`, `evals/limits.json` or `evals/exemptions.json` (committed) [read]

## Could Not Verify
- Fidelity to product requirements was not checked: no PRD exists for this fix, so the audit compared the code with this TRD only.
- Not run in CI: the new tests run under `npm run test:evals` (371 of 371 passed at the audit), but the default Jest run and CI skip `test/evals/`. Out of scope here (see "not absorbed").
- No listed skill has an eval today (0 evaluated, 16 missing), so the evaluated path is proven on a staged root only.
- Not checked: whether Sunstone can run a generated eval. By design its fixture holds no starting files, so only its loader was exercised.
- Not checked: whether this is better labelled a `change` than a `defect`. That is a judgement; it stays `defect` because the brief reports it as one and the reproduction stands.
