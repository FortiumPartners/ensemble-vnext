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

