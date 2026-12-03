'use strict';
/**
 * The vendored Sunstone wall-time cohort reference, loaded only when it still matches its pins
 * (test-only helper).
 *
 * PINNED: SHA-256 of the two files this feature ports (Sunstone packages/development/lib at commit
 * c9a147fe) and of the two inputs captured from, plus the pins of what pr-review-walltime.js requires:
 * pr-review-timing.js and its dependencies (sunstone-review-timing-reference.js) and pr-review-scope.js
 * (sunstone-agent-stats-reference.js). loadPinnedWalltime() checks every hash and throws, naming the
 * file and both hashes, when any differs; only then does it require pr-review-walltime.js.
 */
const fs = require('fs');
const path = require('path');
const timingRef = require('./sunstone-review-timing-reference');
const statsRef = require('./sunstone-agent-stats-reference');

const REF = timingRef.REF;
const INPUTS = path.resolve(__dirname, '../fixtures/sunstone/capture/inputs');
const sha256 = timingRef.sha256;

/** Pins keyed by path relative to the directory they are checked in. */
const PINNED_MODULES = {
  'pr-review-walltime.js': '28d55a4994a93da6e6ebc86160e432dd6d173f565dfba1898a4316ba08e5b100',
  'pr-review-metrics.js': 'ca70cfef2e3847131b7b19398b3609445a578e931195636370639b56293771ac',
  'pr-review-scope.js': statsRef.PINNED['pr-review-scope.js'],
  ...timingRef.PINNED,
};
const PINNED_INPUTS = {
  'review-walltime-baseline-2026-11-07.json': 'a509223d0a68054b594078851f99693d691b1eac7b10a33bbacde789fc03be80',
  'cohort-new-chosen.json': '93e8b55356a9c9f0dc38175757f6036e67e9358b089b71b714597315b1892e1b',
};

function check(dir, pins, problems) {
  for (const [rel, want] of Object.entries(pins)) {
    let got;
    try {
      got = sha256(path.join(dir, rel));
    } catch (error) {
      problems.push(`${rel}: cannot read (${error.code || error.message})`);
      continue;
    }
    if (got !== want) problems.push(`${rel}: sha256 ${got}, pinned ${want}`);
  }
}

function pinMismatches(dir = REF, inputsDir = INPUTS) {
  const problems = [];
  check(dir, PINNED_MODULES, problems);
  check(inputsDir, PINNED_INPUTS, problems);
  return problems;
}

/** The vendored `pr-review-walltime.js` module ({ computeWalltimeCohort, rowFromTiming, compareWalltime, ... }). */
function loadPinnedWalltime(dir = REF, inputsDir = INPUTS) {
  const problems = pinMismatches(dir, inputsDir);
  if (problems.length) {
    throw new Error(
      'refusing to compare against the vendored Sunstone wall-time reference: it differs from its pin\n  ' +
        problems.join('\n  ')
    );
  }
  return require(path.join(dir, 'pr-review-walltime.js'));
}

module.exports = { REF, INPUTS, PINNED_MODULES, PINNED_INPUTS, sha256, pinMismatches, loadPinnedWalltime };
