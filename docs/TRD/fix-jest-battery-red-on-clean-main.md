# TRD: fix-jest-battery-red-on-clean-main

**Source PRD**: None — defect (GitHub issue #138; owner-approved brief, 2026-11-28)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | On a machine without Playwright's Chromium, on Node 26, each of the four files either passes or skips with a stated reason naming the install command, so a red battery means a regression | the brief's Expected, 2026-11-28 | yes |
| O2 | The skip never applies when `CI` is set: a missing Chromium there still fails the design tests | the brief's Change item 2, 2026-11-28 | yes |
| O3 | `status.test.js` runs and passes without mock-fs, and mock-fs is no longer a dependency | the brief's Change item 1, 2026-11-28 | |

## Reproduction

### Steps

On Node v26.12.0, after `npm ci`, with Chromium hidden by pointing Playwright at an empty browser folder:

```
PLAYWRIGHT_BROWSERS_PATH=$(mktemp -d) npx jest packages/core/hooks/status.test.js packages/core/lib/design-bundle.test.js packages/core/lib/design-render-walk.test.js packages/core/lib/design-render.test.js
```

### Actual

`Test Suites: 4 failed, 4 total; Tests: 33 failed, 53 passed, 86 total` [ran 2026-11-28].

- `status.test.js` fails to load: `TypeError: Cannot read properties of undefined (reading 'read')` at `require('mock-fs')`. It fails the same way with Chromium installed (3 other suites pass, 86 tests) [ran]. mock-fs 5.5.0 is the newest release (`npm view mock-fs version`) [ran], so there is nothing to upgrade to.
- The three design files fail because their tests launch a real headless Chromium and `launch()` in `design-render.js` throws `ToolError: Playwright's Chromium is not installed` [ran].

Root cause: mock-fs patches Node internals that Node 26 no longer provides [inferred from the error]; the design tests have no guard for a missing browser [read].

### Expected

Every file passes, or skips naming `npx playwright install chromium`. With `CI` set and no Chromium, the design tests fail.

## Decision

size: 14 files touched (status.test.js, 3 design test files, 1 new test helper, 2 package.json + 2 lockfiles, comments in 3 other test files and ci.yml, 1 line of docs/TRD/design-stage.md)

- **status.test.js moves to real temporary directories** (`fs.mkdtempSync`, `fs.utimesSync` for mtimes, `fs.chmodSync` for modes). There is no newer mock-fs to move to. Test names and assertions stay; only the filesystem setup changes.
- **Skip per browser-needing test, not per file.** Several describe blocks mix browser tests with pure ones (the pinned-runtime hash checks, `normalizeColor`, slug rules); those keep running without Chromium. A whole describe is skipped only where its shared `beforeAll` launches the browser.
- **One shared helper detects Chromium**, by launching headless Chromium once in a short `spawnSync` child and closing it. "Missing" means only the launch error `Executable doesn't exist`; any other launch failure leaves the tests running, so it shows red. The brief offered `executablePath()` only as an example: it names the full Chromium binary, while a headless launch uses the separate headless-shell download, so it can be wrong in both directions. It lives under `__fixtures__/` so the scaffolder (which copies top-level `lib/*.js`) never ships it. When it skips, it prints one warning per file naming the install command, because Jest's `skip` carries no reason of its own.
- **Any non-empty `process.env.CI` (including `0` or `false`) means never skip.** The tests then fail with the product's own ToolError, as today.
- The D13 test is split: the exit-2 half (empty browser folder) always runs; the "renders through the CLI" half needs the browser.
- This changes the design tests' earlier stated rule "a missing browser fails these tests rather than skipping them" to apply on CI only. The owner-approved brief asks for it.

## Non-Goals

- No change to `design-render.js` or any product code, including `status.js`.
- `jest.config.ci.js` and its `discovered.test.js` exclusion are left alone.
- Commenting on and closing issue #138 happens after the merge and is not a task here.

## Verification Artifacts

None apply — test-harness change with no screen, data view or design frame.

## Verification Environment

**Environment**: local
**Refresh**: none declared (tests read the working tree)
**Cannot be checked there**: failures that occur only on the GitHub Actions runner; ci.yml on the PR is what shows the runner result.

## Open Questions

None.

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Rewrite `status.test.js` on real temporary directories and remove mock-fs from both package manifests and lockfiles; correct the comments that cite mock-fs as present | O1, O3 | None | `npx jest packages/core/hooks/status.test.js` on Node 26 passes at least 67 tests with 0 skipped. The same run with `CLAUDE_PROJECT_DIR` set to a decoy folder holding `.trd-state/x/implement.json` (with a `session_id`) passes and leaves the decoy byte-identical. `git status` after the run shows no file written by the tests. `grep -rn "require('mock-fs')" packages test` prints nothing, no `package.json` or `package-lock.json` names mock-fs, and `npm ci` succeeds |
| FIX-002 | Skip the browser-needing design tests when Chromium is missing and `CI` is unset, through one shared helper | O1, O2 | None | (a) `CI` unset, `PLAYWRIGHT_BROWSERS_PATH` an empty folder: the three design files report 0 failed, a non-zero skipped count, and output containing `npx playwright install chromium`; the exit-2 D13 test is among those that PASSED. (b) Same with `CI=1`: they fail with "Playwright's Chromium is not installed" and 0 tests are skipped for the browser. (c) Chromium present: all pass with 0 skipped. (d) The pure tests (runtime hash, `normalizeColor`, slug rules, CLI argument errors) pass in (a), not skipped |
| AMEND-001 | [test-gap] No automated test asserts that chromiumMissing() never skips when CI is set (O2, FIX-002 acceptance (b)), nor that with CI unset only the 'Executable doesn't exist' error counts as missing (O1, acceptance (a)). Behaviour is correct today; this is a proof gap only. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/lib/__fixtures__/chromium.js:18-30 holds the CI gate and error match; grep -rln 'chromiumMissing\|__fixtures__/chromium' over packages, test, .github, docs finds only the helper, design-bundle.test.js, design-render-walk.test.js, design-render.test.js and the TRD, and none calls it with CI set. Manual runs: CI unset + empty browser folder 56 passed / 32 skipped; CI=1 56 passed / 32 fa) | amendment — no objective recorded | None | [test-gap] No automated test asserts that chromiumMissing() never skips when CI is set (O2, FIX-002 acceptance (b)), nor that with CI unset only the 'Executable doesn't exist' error counts as missing (O1, acceptance (a)). Behaviour is correct today; this is a proof gap only. no longer holds |
| AMEND-002 | [test-gap] 'should handle unreadable directory in findImplementFiles' chmods an empty .trd-state to 0o000 and expects [], which a readable empty folder also returns, so it proves nothing about permission handling. It masks no defect. Fix: put a subfolder with implement.json inside before the chmod. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/hooks/status.test.js lines 621-632 (writeTree(stateDir, {}); chmodSync(stateDir, 0o000); expect(files).toEqual([])); packages/core/hooks/status.js lines 106-123 wrap readdirSync in try/catch and return [].) | amendment — no objective recorded | None | [test-gap] 'should handle unreadable directory in findImplementFiles' chmods an empty .trd-state to 0o000 and expects [], which a readable empty folder also returns, so it proves nothing about permission handling. It masks no defect. Fix: put a subfolder with implement.json inside before the chmod. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/hooks/status.test.js`, `package.json`, `package-lock.json`, `packages/core/hooks/package.json`, `packages/core/hooks/package-lock.json`, `packages/core/hooks/precompact.test.js`, `packages/core/hooks/status-ref.test.js`, `packages/core/lib/implement-state.test.js`
- **Reuse:** the real-temp-directory style of `packages/core/hooks/status-ref.test.js` and `packages/core/lib/implement-state.test.js` (`fs.mkdtempSync`, `jest.spyOn` on real `fs` to force a write failure). [read]
- **Replaces:** every `mockFs(...)`, `mockFs.file`, `mockFs.directory`, `mockFs.restore` use and the `createMockProject` return shape; the header's "npm install --save-dev jest mock-fs" line. status.test.js is the only file that requires mock-fs. [ran]
- **Follow:** keep each test name and assertion; one temp root per test, removed in `afterEach`; compare against `fs.realpathSync` of the temp root (macOS `/var` is a symlink).
- **Careful:** `resolveProjectRoot` prefers `$CLAUDE_PROJECT_DIR` over `hookData.cwd` [read]; with a real filesystem, `main()` would then rewrite the REAL project's `implement.json`, so delete that variable in `beforeEach`. The "no cwd provided" test must `process.chdir` (or spy `process.cwd`) into a temp project for the same reason. Restore any `chmod 0o000` before cleanup. The two permission-denied tests cannot be made unreadable for root: guard them with the repo's `(IS_ROOT ? test.skip : test)` pattern (`packages/core/lib/record-ref.test.js`). Every `main({ cwd: '/home/user/project' })` call moves to the temp project. The two lockfiles: remove only the mock-fs entries (`npm uninstall mock-fs --package-lock-only`, then check the diff touches nothing else); CI runs `npm ci` against the root one on Node 20.

### FIX-002
- **Touches:** `packages/core/lib/design-render.test.js`, `packages/core/lib/design-render-walk.test.js`, `packages/core/lib/design-bundle.test.js`, `packages/core/lib/__fixtures__/chromium.js`, `.github/workflows/ci.yml`, `docs/TRD/design-stage.md`
- **Reuse:** the existing `maybeIt = LIVE ? it.skip : it` pattern in `design-render.test.js`; combine it with the browser guard for the one test that has both conditions. [read]
- **Replaces:** the header comments saying a missing browser fails rather than skips (`design-render.test.js`, `design-render-walk.test.js`) and the same claim in the ci.yml comment, which become "on CI". [read]
- **Follow:** helper is a plain CommonJS module under `__fixtures__/`; `require('playwright')` resolves to the same copy `launch()` finds from the repository root. The probe is synchronous (describe registration cannot await) and runs only when `CI` is unset; a probe that cannot run or fails for another reason counts as present.
- **Careful:** `describe.skip` still runs the describe BODY (`mkDesign` is called there), which is fine, but not its `beforeAll`. The test "exits 2 when Playwright has no Chromium, and renders through the CLI when it has" must be split, not skipped. In the walk file, "has the committed boards on disk" needs no browser but shares a `beforeAll` that does. The `launch()` workspace-stub test and the "not resolvable" test need no browser. Change only comments in ci.yml. `docs/TRD/design-stage.md` D13 (about line 298) says the render suites fail rather than skip: correct it to "on CI; elsewhere they skip, naming the install command".

### AMEND-001

- **Touches:** `packages/core/lib/chromium-guard.test.js`, `packages/core/lib/__fixtures__/chromium.js`
- **Careful:** the helper memoises, so each case needs a fresh module (`jest.isolateModules` or `jest.resetModules`) with `child_process.spawnSync` mocked; restore `process.env.CI`.

### AMEND-002

- **Touches:** `packages/core/hooks/status.test.js`
- **Careful:** keep the root skip guard; change no product code.

## Could Not Verify

- **ci.yml on the PR and on `main`** (the GitHub Actions run, on Node 20 with `CI` set): not checked by audit-build, which runs locally; it is only known after the push and merge.
- **Validation against product requirements**: no PRD exists for this defect (the source is the owner-approved brief for issue #138), so audit-build checked the delivered code against this TRD only. Whether the TRD itself omits or misreads anything in the brief was not checked by that audit.
