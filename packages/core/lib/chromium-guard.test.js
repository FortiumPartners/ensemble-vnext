'use strict';

// The guard that decides whether the browser tests are skipped (__fixtures__/chromium.js).
// spawnSync is mocked, so no browser is launched and none needs to be installed.

const ABSENT = "browserType.launch: Executable doesn't exist at /nowhere/headless_shell";

const savedCI = process.env.CI;
let spawnSync;
let warn;

// The helper memoises its answer, so every call here loads a fresh copy of it.
function loadGuard(probeResult) {
  jest.resetModules();
  spawnSync = jest.fn(() => probeResult);
  jest.doMock('child_process', () => ({ spawnSync }));
  return require('./__fixtures__/chromium').chromiumMissing;
}

beforeEach(() => {
  delete process.env.CI; // GitHub runs with CI set
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
  jest.dontMock('child_process');
  if (savedCI === undefined) delete process.env.CI;
  else process.env.CI = savedCI;
});

describe('chromiumMissing', () => {
  test.each(['1', 'true', '0', 'false'])('CI=%s never skips and never probes', (ci) => {
    process.env.CI = ci;
    const chromiumMissing = loadGuard({ status: 1, stderr: ABSENT });

    expect(chromiumMissing()).toBe(false);
    expect(spawnSync).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  test('CI unset and no browser executable skips, naming the install command', () => {
    const chromiumMissing = loadGuard({ status: 1, stderr: ABSENT });

    expect(chromiumMissing()).toBe(true);
    expect(spawnSync).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('npx playwright install chromium'));
  });

  test.each([
    ['a different launch error', { status: 1, stderr: 'browserType.launch: Host system is missing dependencies' }],
    ['a probe that fails to run', { status: null, error: new Error('spawnSync node ENOENT') }],
    ['a clean launch', { status: 0, stderr: '' }],
  ])('CI unset and %s does not skip', (_name, probeResult) => {
    const chromiumMissing = loadGuard(probeResult);

    expect(chromiumMissing()).toBe(false);
    expect(spawnSync).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });
});
