'use strict';
/**
 * The vendored Sunstone agent-stats parser, loaded only when it still matches its pins
 * (test-only helper).
 *
 * PINNED: SHA-256 of each vendored file (Sunstone packages/development/lib at commit c9a147fe).
 * pr-review-run-support.js holds parseAgentStats; the other seven are the files it requires
 * (node built-ins only). loadPinnedParseAgentStats() checks all eight hashes and throws, naming
 * the file and both hashes, when any differs; only then does it require anything.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REF = path.resolve(__dirname, '../fixtures/sunstone/reference/development');

const PINNED = {
  'pr-review-run-support.js': '8fe46784648971f73e9e074f3d6afe72613f5f5adca2de9aacf7fdd7d9122c03',
  'pr-review-depth.js': 'c2f991376e613a6bca5bd31ac055b53fe366fb84e49b51924df7273f37666871',
  'pr-review-ledger.js': '2d6b9023a17220de171f28e573bcfc0544b7f49a6e520b357fe3c985bfec4f02',
  'pr-review-state.js': '52610918ca82867264f2be0d31bf5b74a69c80c127afed4e9d8639612caa7af1',
  'pr-review-scope.js': '4d61a6c90a14f19f94e88d4396ef17ee42585211a36d3c605a513fc2a6393edf',
  'pr-review-verify-assign.js': '7009107948e15519726214b4f892b6ddf458fdb416e4c00b6846d41e2c316a84',
  'pr-review-votes.js': '8b64e59626bef7d963fc73b356daeffecf4feef45ca26db6df782fd35bf0d7c0',
  'pr-review-briefs.js': 'bcb2ab24546dd57d320968eee4a2f6ace81966254fe4f887bc57f2b290649f6f',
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

function loadPinnedParseAgentStats(dir = REF) {
  const problems = pinMismatches(dir);
  if (problems.length) {
    throw new Error(
      'refusing to compare against the vendored Sunstone agent-stats reference: it differs from its pin\n  ' +
        problems.join('\n  ')
    );
  }
  return require(path.join(dir, 'pr-review-run-support.js')).parseAgentStats;
}

module.exports = { REF, PINNED, sha256, pinMismatches, loadPinnedParseAgentStats };
