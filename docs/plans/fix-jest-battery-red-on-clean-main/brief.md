# Brief: Jest battery is red on a clean main: 4 test files fail for environment reasons (GitHub issue #138)

Owner-approved 2026-11-28 ("Lets also fix defects with clear issues").

## Steps

1. On a clean checkout of `main` after `npm ci`, on a machine without Playwright's Chromium (for example the tapsquad account) and on Node 26 (v26.12.0):
   `npx jest packages/core/hooks/status.test.js packages/core/lib/design-bundle.test.js packages/core/lib/design-render-walk.test.js packages/core/lib/design-render.test.js`

## Expected

A red battery always means a regression. Each file either passes, or skips with a stated reason when the tool it needs is missing.

## Actual

Re-checked 2026-11-28 on main: 4 files fail, 33 tests. (The three `cp -RL` skill-md files from the issue now pass, so that part is already fixed.)

- `packages/core/hooks/status.test.js`: the suite fails to run. `TypeError: Cannot read properties of undefined (reading 'read')` at `require('mock-fs')` (line 14). mock-fs ^5.5.0 does not work on Node 26.
- `packages/core/lib/design-render.test.js`, `design-render-walk.test.js`, `design-bundle.test.js`: each test throws `ToolError: Playwright's Chromium is not installed: run npx playwright install chromium` (from `packages/core/lib/design-render.js:802`). CI installs Chromium, so these pass there and fail on any machine without it.

## Where

- `packages/core/hooks/status.test.js:14` (mock-fs). `package.json:7` pins `mock-fs` ^5.5.0.
- `packages/core/lib/design-render.js:795-805` (the `launch` that throws `ToolError`), and the three design test files that call it.
- `jest.config.ci.js` (the CI ignore list; leave its existing `discovered.test.js` exclusion alone).

## Change

1. `status.test.js`: stop depending on mock-fs. Use a real temporary directory (`fs.mkdtempSync(os.tmpdir())`) the way other hook tests in `packages/core/hooks/` do, or move to a mock-fs release that supports Node 26 if one exists. Check `grep -rl "mock-fs" packages test` and fix every user the same way, so mock-fs can be dropped from `package.json` when nothing uses it.
2. Design render tests: detect a missing Chromium once (for example by checking `chromium.executablePath()` exists) and skip those describe blocks with a reason that names the install command (`describe.skip` or a guarded `test`). The skip must never apply on CI: when `process.env.CI` is set and Chromium is missing, the tests fail as they do now. The existing "missing tools exit 2 naming the install step (D13)" test must still check the exit-2 path.

## How to check

- The Steps command passes (with skips stated) on a machine without Chromium, on Node 26.
- With Chromium installed (`npx playwright install chromium`), all design tests run and pass.
- `CI=1` with no Chromium still fails the design tests.
- ci.yml is green on the PR and on main.

## After merge

Comment on issue #138 naming the PR and close it.

## Open questions

none
