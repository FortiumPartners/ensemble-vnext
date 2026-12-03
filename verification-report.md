# Functional Verification Report: sunstone-mode-switch-and-conformance-kit

**Source PRD**: docs/TRD/sunstone-mode-switch-and-conformance-kit.md § Intended Change
**Success definition**: .trd-state/sunstone-mode-switch-and-conformance-kit/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 29 total — 29 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 29 of 29 proven — uncovered: none
**Must pass**: 15 of 15 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Each of the 2 template settings files (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`) has `"sunstoneMetrics": false` inside its `ensemble` object, placed after `"records": "ref"` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs1-fs5a.txt | 1 |
| FS-2 | A project whose `.claude/settings.json` has no `sunstoneMetrics` key (scaffolded before it existed, or the key deleted) gets `"sunstoneMetrics": false` in its `ensemble` object after `scaffold-project.sh --refresh` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs2-fs5b-scaffold.txt | 1 |
| FS-3 | An owner's `sunstoneMetrics` value is unchanged by `scaffold-project.sh --refresh`: `true` stays `true` and `false` stays `false` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs2-fs5b-scaffold.txt | 1 |
| FS-4 | An owner's `sunstoneMetrics` value survives `/rebase-project`: the rebase engine's settings merge keeps the owner's value and does not reset it to the plugin's `false` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs2-fs5b-scaffold.txt | 1 |
| FS-5 | `packages/core/lib/sunstone-mode.js` exists; `packages/full/lib/sunstone-mode.js` is a symlink to it; `.claude/lib/sunstone-mode.js` is a byte-identical copy; and a scaffolded project receives it in its `.claude/lib/` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs1-fs5a.txt | 1 |
| FS-6 | `readSunstoneSetting(settingsPath)` returns the raw `ensemble.sunstoneMetrics` value from the file, and `undefined` when the file is missing or is not valid JSON | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-7 | `sunstoneEnabled(projectRoot)` is `true` only when `<root>/.claude/settings.json` has `ensemble.sunstoneMetrics === true`; it is `false` for the key absent, `false`, a non-boolean such as the string `"true"`, and a missing or malformed settings file | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-8 | `resolveHookProjectRoot({ env, payload, cwd })` returns the absolute resolved path of `env.CLAUDE_PROJECT_DIR` when set, otherwise `payload.cwd`, otherwise `cwd`, and does no upward search for a `.claude/` folder | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-9 | `sunstone-mode.js` documents `resolveHookProjectRoot` as the hook rule only, stating that review runs and traces resolve their root differently | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs9-doc-comment.txt | 2 |
| FS-10 | With permission on, `appendLine(root, file, line)` creates missing parent directories and appends `line` plus a newline; two calls leave two lines in order | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-11 | With permission on, `writeText(root, file, text)` writes `text` to the file as a plain write, replacing any previous contents | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-12 | With permission on, `writeAtomic(root, file, text, 0o600)` leaves the file holding `text` with mode 0600, its parent directory with mode 0700, and no `.<base>.<pid>.<hex>.tmp` file behind; when the write fails, the temp file is removed | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-13 | With permission on, `mkdirp(root, dir, 0o700)` creates the directory (and missing parents) with mode 0700 | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-14 | With permission on, `ensureStateDir(root, dir)` creates `dir` and writes `<root>/.ensemble/state/.gitignore` containing exactly `*\\n`; a second call, or a call where that `.gitignore` already holds other content, does not overwrite it and does not throw | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-15 | With permission on, `ensureLifecycleStateDir(root)` creates `<root>/.ensemble/lifecycle-state/` and writes its `.gitignore` as exactly `*\\n`, overwriting any previous contents | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-16 | Each of the 6 writers (`appendLine`, `writeText`, `writeAtomic`, `mkdirp`, `ensureStateDir`, `ensureLifecycleStateDir`) refuses when `allow` is false: it returns `{ written: false, reason: 'sunstoneMetrics is off' }` and creates no file or directory; with no `allow` given, `allow` follows `sunstoneEnabled(root)`, so a root whose setting is absent or `false` is refused | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-17 | A caller's explicit `allow: true` lets a writer write even when the project setting is off, so a later item can pass its own combined opt-in decision | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-18 | Every writer refuses a target that, after `path.resolve`, is not under `<root>/.ensemble/` (including a `../` escape and a sibling such as `<root>/.ensemble-x/`), writing nothing | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-19 | Every writer refuses when any existing path component from `<root>/.ensemble` to the target is a symlink, writing nothing through the link | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs6-19-transcript.txt | 1 |
| FS-20 | `node sunstone-mode.js enabled [--root <dir>]` prints `sunstoneMetrics: on` when the setting is `true`, and `sunstoneMetrics: off (<reason>)` otherwise | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs20-21.txt | 1 |
| FS-21 | The header of `sunstone-mode.js` carries Sunstone's NOTICE text, the licence name and URL (Apache-2.0, https://www.apache.org/licenses/LICENSE-2.0), the Sunstone files it reproduces at commit c9a147fe, and a statement that they were modified | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs20-21.txt | 1 |
| FS-22 | `test/fixtures/sunstone/` holds a copy of each of the 5 sample directories of `docs/plans/sunstone-metrics/samples/` (`capture/`, `capture-evals/`, `capture-reqs/`, `conformance-samples/`, `drivers/`), identical to the originals | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs22-25.txt | 1 |
| FS-23 | `test/fixtures/sunstone/LICENSE` and `test/fixtures/sunstone/NOTICE` are Sunstone's licence and notice, matching `SUNSTONE-LICENSE` and `SUNSTONE-NOTICE` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs22-25.txt | 1 |
| FS-24 | `test/fixtures/sunstone/README.md` gives the Sunstone commit, says what each directory holds, gives the capture recipe for each (taken from the four `formats/` notes), and states that the scripts and fixtures are Sunstone Partners' work under Apache-2.0 | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs22-25.txt | 1 |
| FS-25 | A root `NOTICE` file attributes Sunstone Partners (Apache-2.0, https://github.com/Sunstone-Partners/ensemble, commit c9a147fe) for the fixtures, format definitions and code later items port, and points to `test/fixtures/sunstone/LICENSE` | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs22-25.txt | 1 |
| FS-26 | `compareForm(actualText, fixtureText, opts)` from `test/helpers/sunstone-form.js` returns `{ ok, problems[] }`: `ok: true` with no problems for same-form text, `ok: false` with named problems when a record's keys differ in name or order; `expectSameForm(...)` throws an error listing the problems for the failing case and does not throw for the passing one | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs26-28-transcript.txt | 1 |
| FS-27 | `compareForm` with `opts.nullable` naming a path accepts a fixture `null` against an actual value (and the reverse) at that path only; the same difference at a path not listed is reported as a problem | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs26-28-transcript.txt | 1 |
| FS-28 | `compareForm` matches mixed-type records (JSONL lines, or the elements of an array of objects) by their `event`, `type` or `kind` value: an actual record passes if its key order matches any fixture record of that type, so `command.start` and `command.end` lines in any order pass, and a `command.end` with or without `reason` passes | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs26-28-transcript.txt | 1 |
| FS-29 | With the setting absent or `false`, a full Jest run and a full BATS run leave no `.ensemble/` directory at the repository root | .trd-state/sunstone-mode-switch-and-conformance-kit/evidence/fs29-transcript.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

