# TRD: sunstone-mode-switch-and-conformance-kit

**Source PRD**: None — small change decided in the owner's plan: item 4 of `docs/plans/sunstone-metrics/roadmap.md` (workplan sunstone-metrics, feature F-4), 2026-12-02

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | `ensemble.sunstoneMetrics` exists, boolean, default `false`, in both template settings files; a project scaffolded before it existed gets it from a `setdefault` backfill; an owner's value (true or false) survives `--refresh` and `/rebase-project` unchanged | roadmap item 4 brief and acceptance, 2026-12-02 | yes |
| O2 | One library, `sunstone-mode.js`, is the only reader of the setting; it reads on only when the value is exactly `true`, and off for absent, `false`, any other value, or a missing or malformed settings file (as `artifacts.js` `readPublishSetting` treats `publishArtifacts`) | roadmap item 4 brief | |
| O3 | The shared writing helpers every later Sunstone output uses exist in that library: project root as Sunstone's hooks resolve it (`CLAUDE_PROJECT_DIR`, then the hook payload's `cwd`, then `process.cwd()`, `path.resolve`d); the two self-ignoring `.gitignore` files (`.ensemble/state/.gitignore` and `.ensemble/lifecycle-state/.gitignore`, each exactly `*\n`); the three ways Sunstone writes (append a JSONL line, plain write, atomic write with file mode 0600 and directory mode 0700 where Sunstone passes them); and every helper writes nothing unless the caller's permission (by default, the setting) is on | roadmap item 4 brief; Sunstone `toolchain/state-dir.js:25-32`, `lifecycle-claude/src/main.ts:81-87`, `review-run-cli.js:172-196` at c9a147fe | yes |
| O4 | Sunstone's conformance captures are vendored under `test/fixtures/sunstone/` with a README naming commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac and each capture recipe, Sunstone's LICENSE and NOTICE beside them, and a repository `NOTICE` carrying the Apache-2.0 attribution for Sunstone Partners | roadmap item 4 brief; roadmap source spec "Copied code or definitions keep Sunstone's Apache-2.0 licence and NOTICE attribution" | |
| O5 | A Jest helper compares an output with a fixture in form (key set and order, JSON types, serializer: compact line / JSONL / 2-space indent, trailing newline or none, `toISOString` timestamps, whole-millisecond durations); it accepts every JSON and JSONL fixture compared with itself and rejects a reordered key, a changed indent and a missing trailing newline | roadmap item 4 acceptance | |
| O6 | With the setting absent or false, a full Jest and BATS run leaves no `.ensemble/` directory at the repository root | roadmap item 4 acceptance; out-of-scope fence "Any change to what is written when ensemble.sunstoneMetrics ... off" | yes |

## Intended Change

Today [ran]: no `sunstoneMetrics` key exists in either template (`packages/core/templates/claude-directory/settings.json:161-164` and `packages/full/.claude/settings.json:161-164`, byte-identical), none in `stamp_ensemble_version()` (`packages/core/scripts/scaffold-project.sh:1724-1802`), no `sunstone-mode.js`, no `test/fixtures/sunstone/`, no `NOTICE` file anywhere in the repository, and no `.ensemble/` at the repository root.

After:

- Both templates carry `"sunstoneMetrics": false` in the `ensemble` object, after `"records": "ref"`.
- `stamp_ensemble_version()` adds `ensemble.setdefault("sunstoneMetrics", False)` beside the other backfills. An owner's `true` survives `--refresh`; a deleted key comes back as `false`. A rebase keeps the owner's value through the rebase engine's settings merge (owner values kept, plugin keys added back).
- `packages/core/lib/sunstone-mode.js` (symlinked from `packages/full/lib/`, byte-identical copy in `.claude/lib/`) exports:
  - `readSunstoneSetting(settingsPath)`: the raw value, or `undefined` when the file is missing or malformed;
  - `sunstoneEnabled(projectRoot)`: `true` only when `<root>/.claude/settings.json` has `ensemble.sunstoneMetrics === true`;
  - `resolveHookProjectRoot({ env, payload, cwd })`: `path.resolve(env.CLAUDE_PROJECT_DIR || payload.cwd || cwd)`, no upward search. This is the hook rule of Sunstone's `telemetry/hooks/record.js:46-49`. It is documented as the hook rule only: Sunstone's review runs (`payload.repoRoot || process.cwd()`, `review-run-cli.js:306`) and traces (root from the caller) resolve differently, and those later items keep their own rule;
  - writers, each taking `(root, file, ..., { allow })` where `allow` defaults to `sunstoneEnabled(root)`. A later item whose Sunstone writer has its own opt-in passes the combined decision; usage telemetry (item 5) passes the setting OR `ENSEMBLE_TELEMETRY=1` OR `.ensemble/telemetry/enabled`:
    - `appendLine(root, file, line)`: `mkdirSync(recursive)` then `appendFileSync(line + '\n')`, as `record.js:76-77` and `run-trace.js:122-126`;
    - `writeText(root, file, text)`: a plain `writeFileSync`, as `lifecycle-claude/src/main.ts:86`;
    - `writeAtomic(root, file, text, mode)` and `mkdirp(root, dir, mode)`: Sunstone's `realFs` (`review-run-cli.js:161-196`): parent dir 0700, temp file `.<base>.<pid>.<12 hex>.tmp` opened `wx` with `mode`, fsync, rename, temp removed on error; callers pass 0600/0700 where Sunstone does;
    - `ensureStateDir(root, dir)`: create `dir`, then write `<root>/.ensemble/state/.gitignore` = `*\n` with flag `wx` (never overwrites; errors on the ignore file swallowed), as `toolchain/state-dir.js:25-32`;
    - `ensureLifecycleStateDir(root)`: create `<root>/.ensemble/lifecycle-state/` and (over)write its `.gitignore` = `*\n`, as `main.ts:81-87`.
  - Every writer refuses: when `allow` is false (returns `{ written: false, reason: 'sunstoneMetrics is off' }` and touches nothing); when the target, after `path.resolve`, is not under `<root>/.ensemble/` + separator; and when any existing path component from `<root>/.ensemble` to the target is a symlink (Sunstone's `refuseLinks` guard, `review-run-cli.js:161,171`).
  - a CLI: `node sunstone-mode.js enabled [--root <dir>]` printing `sunstoneMetrics: on` or `sunstoneMetrics: off (<reason>)`.
  - The file header carries Sunstone's NOTICE text, the licence name and URL (Apache-2.0, https://www.apache.org/licenses/LICENSE-2.0), the Sunstone files it reproduces at c9a147fe, and a statement that they were modified (Apache-2.0 §4(b), §4(d)). It ships into every scaffolded project through `copy_libs`, where `test/fixtures/` does not exist, so the notice must be in the file itself.
- `test/fixtures/sunstone/` holds a copy of `docs/plans/sunstone-metrics/samples/` (`capture/`, `capture-evals/`, `capture-reqs/`, `conformance-samples/`, `drivers/`), with `LICENSE` and `NOTICE` (Sunstone's, from `SUNSTONE-LICENSE` / `SUNSTONE-NOTICE`) and a `README.md`. The README gives the commit, what each directory holds, the capture recipe for each (taken from the four `formats/` notes), and states that the scripts and fixtures are Sunstone Partners' work under Apache-2.0.
- A new root `NOTICE` attributes Sunstone Partners (Apache-2.0, https://github.com/Sunstone-Partners/ensemble, commit c9a147fe) for the fixtures, format definitions and code later items port, and points to `test/fixtures/sunstone/LICENSE`.
- `test/helpers/sunstone-form.js` exports `compareForm(actualText, fixtureText, opts)` → `{ ok, problems[] }` and `expectSameForm(...)` (throws listing problems). `opts.nullable` lists paths whose fixture value may differ between null and a value. Records of mixed type in one file (JSONL lines, or the elements of an array of objects) are matched by their discriminator (`event`, `type` or `kind` value). An actual record passes if it has the same key order as any fixture record of that type, so `command.start`/`command.end` lines in any order pass, and so does a `command.end` with or without `reason`.

## Decision

- **One module for the switch and the writing helpers** (`sunstone-mode.js`). A writer defaults to the switch, so a later port that does not think about it writes nothing while the mode is off. The permission is a parameter, not hard-wired, because usage telemetry (item 5, `roadmap.md:88`) must also write when Sunstone's own opt-ins are set. A hard-wired check would make that item bypass the library and lose the guard altogether (adversarial review finding).
- **Every Sunstone write mode has a writer** (append line, plain write, atomic with mode). Otherwise items 5 to 7 would call `fs` directly and step outside the guard.
- **Reproduce each Sunstone writer's own behaviour, not a tidied common one.** The state `.gitignore` is written `wx` (never overwritten). The lifecycle-state one is overwritten on every write, as `main.ts:85` does. Modes 0600/0700 apply only where a Sunstone writer passes them (the review-run writers). The gitignore helpers use default modes because Sunstone's do.
- **Fixtures are copied, not moved.** `docs/plans/sunstone-metrics/samples/` stays as the plan's record, and the formats notes and roadmap cite it. `test/fixtures/sunstone/` is the copy tests read, and from now on it is the one that counts. No test ties the two copies together. Duplication (about 450 KB) is accepted over breaking the plan's citations.
- **The duration rule is limited to real durations:** an integer is required for keys ending `_ms`, and for keys ending `Ms` other than `fs.stat`'s `atimeMs`, `mtimeMs`, `ctimeMs` and `birthtimeMs`. Sunstone copies those four raw, and they can be fractional (Sunstone `packages/development/lib/pr-review-results.js:377,401` at c9a147fe, the module `samples/capture/run-capture.js` drives).
- **The Apache-2.0 notice ships in the ported file itself.** The root `NOTICE` covers the repository, and the header of `sunstone-mode.js` covers every scaffolded copy.
- **The form helper lives in `test/helpers/`**, outside any package, because later ports' tests in `packages/core/lib/` and elsewhere all need it, and it is test-only code that must not be scaffolded into projects.
- **No shared statistics helper** (owner's plan, OWNER-CALL): each later port keeps its own Sunstone module's percentile method.
- **The `.ensemble/` check is at the repository root.** The vendored fixture tree contains a captured `capture/out-run/repo/.ensemble/` by design. That is Sunstone's output, committed as a fixture, and is not a write by our code.
- not absorbed: none. The investigation found no defect in the path of this change.

size: 13 files touched, plus the copied fixture tree (68 files): packages/core/templates/claude-directory/settings.json, packages/full/.claude/settings.json, packages/core/scripts/scaffold-project.sh, packages/core/lib/sunstone-mode.js, packages/core/lib/sunstone-mode.test.js, packages/full/lib/sunstone-mode.js, .claude/lib/sunstone-mode.js, packages/core/scripts/scaffold-project.test.sh, packages/core/scripts/rebase-engine.test.sh, test/fixtures/sunstone/README.md (+ LICENSE, NOTICE, copied samples), NOTICE, test/helpers/sunstone-form.js, test/helpers/sunstone-form.test.js

predecessor: none recent. The last change to the touched files on origin/main was merged 2026-11-21 (63a25aa9).

## Non-Goals

- Writing any Sunstone-form output (telemetry, lifecycle events, traces, review runs, cohorts, requirement figures, evals). Those are later items of the plan and use this module.
- `ensemble.beads` or anything beads-related (its own item and switch).
- Any shared percentile or statistics code.
- Changing anything written when the setting is off, or any owner-governed rule file.
- Modifying, pushing to or opening anything on Sunstone-Partners/ensemble.

## Verification Artifacts

None apply — the work is a setting, a library, fixtures and a test helper. No PRD design frames, data flows or UI are involved, so none of the verification-check skills has an input. Unit and BATS tests are the evidence.

## Verification Environment

**Environment**: local
**Refresh**: none declared (tests read the working tree)
**Cannot be checked there**: failures that occur only on the GitHub Actions runner

## Open Questions

none. The plugin-notice question was resolved by the review: the notice goes in the ported file's own header (see Decision).

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add `"sunstoneMetrics": false` to both template settings files and `ensemble.setdefault("sunstoneMetrics", False)` in `stamp_ensemble_version()`; add a BATS case to `scaffold-project.test.sh` beside the `verificationRunLimit` case (fresh scaffold stamps `false`; an owner's `true` survives `--refresh`; a deleted key comes back `false`) and one to `rebase-engine.test.sh` (key absent before a rebase reads `false` after; an owner's `true` survives) | O1 | None | Both template files hold `ensemble.sunstoneMetrics === false` (asserted in FIX-002's Jest suite) and stay byte-identical. The BATS refresh case fails if the backfill is an assignment (`true` becomes `false`) or missing (deleted key stays absent). The rebase absent-key case fails if neither the template nor the stamp carries the key. All new cases pass. |
| FIX-002 | Write `packages/core/lib/sunstone-mode.js` (reader, root resolution, the two gitignore helpers, `mkdirp`/`writeAtomic` with modes, CLI); symlink `packages/full/lib/sunstone-mode.js`; copy to `.claude/lib/`; Jest tests in `packages/core/lib/sunstone-mode.test.js` | O1, O2, O3, O6 | FIX-001 | Tests prove: both template settings files have `ensemble.sunstoneMetrics === false`; `true` reads on; absent, `false`, `"true"`, `1`, a missing file and malformed JSON all read off. Root resolution follows env → payload.cwd → cwd and skips empty values. With the setting absent and with it `false`, every writer (`appendLine`, `writeText`, `writeAtomic`, `mkdirp`, `ensureStateDir`, `ensureLifecycleStateDir`) leaves the temp root with no `.ensemble/` and returns `written: false`. With `allow: true` passed and the setting off, a writer writes (the item-5 path). With it on: the state `.gitignore` is `*\n` and a pre-existing one is not overwritten; the lifecycle-state `.gitignore` is `*\n`; a file written with 0600 has mode 0600 and its new directory 0700; `appendLine` twice gives two `\n`-terminated lines; `writeText` writes the bytes with no added newline; a path outside `.ensemble/` (including `../` escapes and a sibling `.ensemble-x/`) is refused; a symlinked `.ensemble` or subdirectory is refused; no temp file is left behind; the file header names Sunstone Partners, Apache-2.0 and c9a147fe. All tests run in a temp directory. The three copies are byte-identical (test asserts it, as `record-ref.test.js:1509` does). After `npx jest` and the BATS suites, `test ! -e .ensemble` holds at the repository root. |
| FIX-003 | Copy `docs/plans/sunstone-metrics/samples/` into `test/fixtures/sunstone/`, renaming `SUNSTONE-LICENSE`/`SUNSTONE-NOTICE` to `LICENSE`/`NOTICE`; write `test/fixtures/sunstone/README.md` (commit, per-directory contents, capture recipe for each, Apache-2.0 provenance); write the root `NOTICE` attributing Sunstone Partners | O4 | None | `test/fixtures/sunstone/` holds `README.md`, `LICENSE` (Apache-2.0 text), `NOTICE` (names Sunstone Partners) and the capture sets `conformance-samples/`, `capture/out-run/`, `capture/out-cohort/`, `capture-evals/out/`, `capture-reqs/`, `drivers/`, including the dot-directories under `capture/out-run/repo/.ensemble/` (presence checked by a test in FIX-004's suite). The README names the full commit hash and gives one recipe per capture set (telemetry/lifecycle/trace, PR review run and cohort, evals, requirements). `LICENSE` is the Apache-2.0 text. Root `NOTICE` names Sunstone Partners, Apache-2.0 and the commit. |
| FIX-004 | Write `test/helpers/sunstone-form.js` (`compareForm`, `expectSameForm`) and `test/helpers/sunstone-form.test.js` | O5, O4 | FIX-003 | Every `.json` and `.jsonl` file under `test/fixtures/sunstone/` (except `capture-reqs/stub/` and non-output inputs the README marks) compares equal in form to itself. These real pairs from different writes are also accepted: the four `capture-evals/out/cache/claude/*.json` files against each other; `capture/out-run/answer-3-final.json` against `.ensemble/pr-review/run/run1/final.json`; each `results/review/out-*.json` against its `.review.collected/out-*.json`; `lifecycle-events.jsonl` line 2 against line 4; a JSONL file with its lines reordered against the original; a `run.json` whose `mtimeMs` is fractional. Each of these mutations of a real fixture is rejected, with a problem naming it: two keys swapped; 2-space indent changed to 4 or to compact; trailing newline removed (on a fixture that has one) or added (on the no-trailing-newline suite log); a string turned into a number; an ISO timestamp replaced by an epoch number or a non-`Z` string; a `*_ms` integer turned into a fraction; a key dropped from a record type whose every fixture record has it. The fixture-presence checks for FIX-003 pass, and the suite is picked up by `npx jest` and by `jest.config.ci.js`. |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`, `packages/core/scripts/scaffold-project.sh`, `packages/core/scripts/scaffold-project.test.sh`, `packages/core/scripts/rebase-engine.test.sh`
- **Reuse:** the `ensemble` block at `:155-165` of both templates, currently ending `"verificationRunLimit": 2, "records": "ref"` [read]; the `setdefault` backfills at `scaffold-project.sh` after `ensemble.setdefault("verificationRunLimit", 2)` [read]; the newest backfill tests `@test "records: ..."` and `@test "verificationRunLimit: scaffold stamps 2; an owner's 4 survives --refresh; an absent key gains 2"` at `scaffold-project.test.sh:2996-3035` [read]; the rebase pattern `@test "settings merge: local env and ensemble.openPullRequest survive..."` at `rebase-engine.test.sh:688-701` with `_make_target`, `_edit`, `_rebase`, `_sget` (`:23`, `:608`, `:624`) [read]
- **Replaces:** nothing
- **Follow:** comment the new backfill in the same style as its neighbours (why `setdefault`, never assignment); Python `False` in the heredoc, JSON `false` in templates
- **Careful:** the two template files are byte-identical today [ran `cmp`]; keep them so. The rebase engine's `merge_keys` adds missing nested `ensemble.*` keys and never overwrites (`scaffold-project.sh:2579-2596`); under `--preserve-all` it skips nested keys, but the stamp runs afterwards (`:3155`) and `setdefault` adds the key [read, by the review]. The heredoc compares the merged result with the original and leaves bytes alone when nothing changed, so adding a key changes every un-backfilled project's settings once. That is intended and matches the other backfills.

### FIX-002
- **Touches:** `packages/core/lib/sunstone-mode.js`, `packages/core/lib/sunstone-mode.test.js`, `packages/full/lib/sunstone-mode.js`, `.claude/lib/sunstone-mode.js`
- **Reuse:** `readPublishSetting` in `packages/core/lib/artifacts.js:206-213` for the read (try/parse/`data.ensemble` guard, `undefined` on error) [read]; the atomic temp+rename idiom at `artifacts.js:196-200` [read]; Sunstone c9a147fe `packages/development/lib/toolchain/state-dir.js:25-32` (`ensureStateDir`, `wx`), `packages/lifecycle-claude/src/main.ts:81-87` (`writePending`, overwrite), `packages/development/lib/review-run-cli.js:161-196` (`refuseLinks`, `realFs.mkdirp`/`writeAtomic`), `packages/telemetry/hooks/record.js:46-49,76-77` (root resolution, append), `packages/development/lib/run-trace.js:122-126` (append) [read, shallow clone at c9a147fe]; the containment check pattern in CLAUDE.md "Path Traversal Prevention" [read]
- **Replaces:** nothing
- **Follow:** `packages/full/lib/*.js` are relative symlinks `../../core/lib/<name>` [ran `ls -la`]; `.claude/lib/*.js` are byte-identical real copies [ran `cmp` on artifacts.js]; `copy_libs` in `scaffold-project.sh:504` copies every non-test `*.js`, so no scaffold change is needed; head the file with the Apache-2.0 notice described in Intended Change
- **Careful:** tests must use `fs.mkdtempSync(os.tmpdir())` roots and pass `env` explicitly. Never default to `process.cwd()` in a test, or a failing test could create `.ensemble/` in the repository. Mode assertions must mask with `0o777` and account for the process umask on directories (set and restore `process.umask(0o022)` around the case, or `chmod` as Sunstone's `mkdirSync({mode})` would be affected the same way).

### FIX-003
- **Touches:** `test/fixtures/sunstone/README.md`, `test/fixtures/sunstone/LICENSE`, `test/fixtures/sunstone/NOTICE`, `NOTICE`
- **Reuse:** `docs/plans/sunstone-metrics/samples/` (68 files, about 450 KB, including dot-directories under `capture/out-run/repo/.ensemble/`) [ran `find`]; capture recipes from the four notes in `docs/plans/sunstone-metrics/formats/` (telemetry recipe in `formats-telemetry-lifecycle-trace.md` §1, review-run in `formats-pr-review.md` header, evals and req-status in `formats-evals-reqs.md` table) [read]
- **Replaces:** nothing
- **Follow:** copy with `cp -R` so the dot-directories and the executable `capture-evals/bin/claude` come along; the recipes in the notes cite scratchpad absolute paths. In the README, rewrite them relative to `test/fixtures/sunstone/` and a Sunstone clone at the commit (`<sunstone>`).
- **Careful:** the root `.gitignore` must not hide anything copied [ran: it ignores `.trd-state/*`, OS files, local settings only]; check `git status` shows the dot-directories. Write no `.ensemble/` at the repository root.

### FIX-004
- **Touches:** `test/helpers/sunstone-form.js`, `test/helpers/sunstone-form.test.js`
- **Reuse:** the serializer table in `docs/plans/sunstone-metrics/formats/formats-pr-review.md` (2-space + `\n`, compact + `\n`, JSONL per line) and `formats-evals-reqs.md` §1.2 (suite log: 2-space, no trailing newline) [read]; fixture files under `test/fixtures/sunstone/` from FIX-003
- **Replaces:** nothing
- **Follow:** detect the fixture's serializer from its text (JSONL: more than one line, each a compact JSON value; compact: one line equal to `JSON.stringify(parsed)`; pretty: equal to `JSON.stringify(parsed, null, 2)`; trailing newline recorded separately) and require the actual text to use the same one; compare objects by `Object.keys` order recursively; array elements against the fixture element at the same index, else its first element; timestamps: a fixture string matching `/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/` requires the same pattern; durations: a key ending `_ms` or `Ms`, or equal to `ms`, holding an integer in the fixture requires an integer
- **Careful:** `package.json` jest `testPathIgnorePatterns` excludes `test/evals/`, `test/discipline-corpus/`, `test/integration/hooks/`, not `test/helpers/` [read]; confirm `jest.config.ci.js` extends rather than restates it. Skip non-output inputs in the self-acceptance sweep (`capture-reqs/stub/`, `capture-evals/skills/`, `.md`, `.diff`, `.txt`) and say so in the README.

## Could Not Verify

Updated by `/audit-build`, 2026-12-02. Five of five verifiers reported. Every task (FIX-001 to FIX-004) and objective (O1 to O6) was checked against the delivered code and tests; what was confirmed is no longer listed here.

- **Validation against product requirements was not checked.** This TRD has no PRD (its source is item 4 of `docs/plans/sunstone-metrics/roadmap.md`), so the audit checked the code against the TRD only. Whether the TRD itself captured the roadmap item faithfully and completely was not re-examined by this audit.
- **O6, no `.ensemble/` at the repository root after a full run, has no repeatable check.** Every Sunstone-mode test writes under a temp root, and no `.ensemble/` exists at the repository root after the phase-1 battery [ran `ls -a`, 2026-12-02]. But no test, CI step or recorded run log asserts it, so a later suite that writes there would not be caught. As the TRD states, this is a run check, not a unit test.
- **Sunstone line citations were not re-read.** The `file:line` references to Sunstone sources (`toolchain/state-dir.js`, `lifecycle-claude/src/main.ts`, `review-run-cli.js`, `telemetry/hooks/record.js`, `run-trace.js`, `pr-review-results.js`, all at c9a147fe) point into the external Sunstone repository, which is not checked out here. They were read when the TRD was written (Task Grounding, FIX-002); this audit did not re-open them.
- **The form helper may be too strict for later items' real output.** The cross-fixture pairs in FIX-004 are the best evidence before those items exist; a later item that finds it too strict corrects the helper there. Out of scope: those outputs do not exist yet.
