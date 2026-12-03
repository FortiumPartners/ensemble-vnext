'use strict';
// Pins the vendored copies of Sunstone's eval scripts (EVSN-P001). They are the
// independent referee for the conformance suite, so they must stay byte for byte
// what Sunstone-Partners/ensemble holds at commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac.
// The pins live here, not in a .json under test/fixtures/sunstone/, which another test walks.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..', '..');
const REF = path.join(REPO, 'test', 'fixtures', 'sunstone', 'reference', 'evals');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const PINNED = {
  'compare.js': '3d728f7e91c2333c178c93fd450259ba7b53bb99457204cdc5ddc47dc01af0bc',
  'coverage.js': 'eb748c09c34867f942521221d7ffcbcb2cf060a5804adf64db38546ea1dc6244',
  'lib/compare.js': 'f9335fd9e39d14cca50b893d59f905b1ff5a55e716ee6ed8eea1ea4407a7fa2b',
  'lib/coverage.js': '4c6a067cbc483dafe887c8e06ae994154ddde71556c1ace5ea73aa4cacb35957',
  'lib/env.js': 'b98ca719d4e201a8b099ba227fdda1b1df8faff0921aec462c2522653f5d3f2f',
  'lib/eval-def.js': 'eb9b4205f95c40f67a02f436aa8ff4d20925c3ac8126cfa3eb851b312fe36a5a',
  'lib/exec.js': 'b7f69dcb60a6cdccac80294c709966a0fbfa8ad6b6261bf4182d2e4e4f28f1d3',
  'lib/fixture.js': '78b6fbb2ab69963be721027c406bfbc0b9389188c2826b3a7adaf17b7feb746e',
  'lib/graders.js': '7142a3ed32ccb7ce8e4c01387cf0503935d81ec550007f09c5bb80c5616ef514',
  'lib/hash.js': '4a6c0513d7207b16f5654b7cc811f6b9e5185f374e60fb8aa7c80799540b3740',
  'lib/results.js': '73bd2aa0305b1a348ff291ac2f43ec4081698ea4712c9cccba196a6da18de5d8',
  'lib/runners/claude.js': '5e932bc94bc1ac13deb2555862191a262e8c5b35b531f95ad04e7c01c653b43e',
  'lib/runners/index.js': '744e5b84c29f1f40c06e4e8d000020588d370e4c0dda5c916592f7b879f5ad88',
  'lib/runners/judge.js': '0c3bd5de9939412c0470c44bc18f6d8733656685626c9ef567abaa76cbfda41c',
  'lib/runners/pi.js': '08d2853198b6058fc91af6bc32317a20b3e0fb9a5f6453fa8233ee88d616fba9',
  'lib/runners/provider-error.js': 'ba26295a074c0d259a42bc74ef5ef605c9eae2aa7cb446333ef49efe3c52d246',
  'lib/setup.js': 'c7c7b89def342259320b9f2a0fa06a3eff5b8a3340248cb0f152fc6454eb9db5',
};

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}

describe('vendored Sunstone eval scripts', () => {
  test('exactly the pinned 17 files are present', () => {
    const present = walk(REF).map((f) => path.relative(REF, f).split(path.sep).join('/')).sort();
    expect(present).toEqual(Object.keys(PINNED).sort());
    expect(present).toHaveLength(17);
  });

  test.each(Object.keys(PINNED))('%s matches its pinned SHA-256', (rel) => {
    expect(sha(path.join(REF, rel))).toBe(PINNED[rel]);
  });

  test('the two entry files load', () => {
    expect(typeof require(path.join(REF, 'compare.js'))).not.toBe('undefined');
    expect(typeof require(path.join(REF, 'coverage.js'))).not.toBe('undefined');
    expect(typeof require(path.join(REF, 'lib', 'coverage.js')).computeCoverage).toBe('function');
  });
});
