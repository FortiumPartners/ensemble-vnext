'use strict';
/**
 * The vendored Sunstone review-timing reference, loaded only when it still matches its pins
 * (test-only helper).
 *
 * PINNED: SHA-256 of each vendored file (Sunstone packages/development/lib at commit c9a147fe).
 * pr-review-timing.js and pr-review-load.js are the two files this feature ports; run-trace.js and
 * toolchain/{run-id,state-dir}.js are the three they require (pinned by sunstone-run-trace-reference.js).
 * loadPinnedReviewTiming() checks all five hashes and throws, naming the file and both hashes, when any
 * differs; only then does it require pr-review-timing.js.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const runTraceRef = require('./sunstone-run-trace-reference');

const REF = runTraceRef.REF;

const PINNED = {
  'pr-review-timing.js': '677af1130dbf7eaffc219f7ac6a8e8d0de1b1ebecac6114eba42f1d66235a55d',
  'pr-review-load.js': '63222f57662f167a957d10028e43ebc4826791dd9ff2bcd64735874dc0eb9fff',
  ...runTraceRef.PINNED,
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

/** The vendored `pr-review-timing.js` module ({ computeReviewTiming, loadReviewTiming, formatReviewTiming, main, ... }). */
function loadPinnedReviewTiming(dir = REF) {
  const problems = pinMismatches(dir);
  if (problems.length) {
    throw new Error(
      'refusing to compare against the vendored Sunstone review-timing reference: it differs from its pin\n  ' +
        problems.join('\n  ')
    );
  }
  return require(path.join(dir, 'pr-review-timing.js'));
}

module.exports = { REF, PINNED, sha256, pinMismatches, loadPinnedReviewTiming };
