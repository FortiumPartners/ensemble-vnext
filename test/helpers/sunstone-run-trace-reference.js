'use strict';
/**
 * The vendored Sunstone run-trace reference, loaded only when it still matches its pin
 * (test-only helper).
 *
 * PINNED: SHA-256 of each vendored file (Sunstone packages/development/lib at commit c9a147fe).
 * loadPinnedRunTrace() checks all three hashes and throws, naming the file and both hashes,
 * when any differs; only then does it require run-trace.js. A differential test that loads the
 * reference through this function therefore refuses to compare against an altered copy.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REF = path.resolve(__dirname, '../fixtures/sunstone/reference/development');

const PINNED = {
  'run-trace.js': '48668120d042ccf1893e2d8b0dc640bdc5e88084af314bd2681515416da8e77e',
  'toolchain/run-id.js': '512b44052c300cb9691b9a2d665aeff7da8c4d86219b11e5dd4db405b1818492',
  'toolchain/state-dir.js': '132d42aa3ca428be71b1fa87e21c8f366a18deed20ce54ea292e80efe38e3fb8',
};

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function pinMismatches(dir = REF) {
  const problems = [];
  for (const [rel, want] of Object.entries(PINNED)) {
    const file = path.join(dir, rel);
    let got;
    try {
      got = sha256(file);
    } catch (error) {
      problems.push(`${rel}: cannot read (${error.code || error.message})`);
      continue;
    }
    if (got !== want) problems.push(`${rel}: sha256 ${got}, pinned ${want}`);
  }
  return problems;
}

function loadPinnedRunTrace(dir = REF) {
  const problems = pinMismatches(dir);
  if (problems.length) {
    throw new Error(
      'refusing to compare against the vendored Sunstone run-trace reference: it differs from its pin\n  ' +
        problems.join('\n  ')
    );
  }
  return require(path.join(dir, 'run-trace.js'));
}

module.exports = { REF, PINNED, sha256, pinMismatches, loadPinnedRunTrace };
