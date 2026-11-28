'use strict';

// Shared guard for the tests that drive a real headless Chromium. Outside CI, a machine without
// the browser skips them; with CI set to any non-empty value nothing is ever skipped.

const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..', '..');
// A real headless launch, not executablePath(): that names the full Chromium binary, while a
// headless launch uses the separate headless-shell download.
const PROBE = "require('playwright').chromium.launch().then((b) => b.close())"
  + ".catch((e) => { process.stderr.write(e.message); process.exitCode = 1; });";

let missing;

/** True only when CI is unset and the launch says the browser executable is not there. */
function chromiumMissing() {
  if (missing === undefined) {
    missing = false;
    if (!process.env.CI) {
      // Synchronous: describe registration cannot await. A probe that cannot run, or fails for
      // any other reason, counts as present, so the tests run and show red.
      const r = spawnSync(process.execPath, ['-e', PROBE], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
      missing = /Executable doesn't exist/.test(r.stderr || '');
    }
    if (missing) console.warn("Skipping the browser tests: Playwright's Chromium is not installed. Run `npx playwright install chromium`.");
  }
  return missing;
}

module.exports = { chromiumMissing };
