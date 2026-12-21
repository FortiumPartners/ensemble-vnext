/**
 * Byte-size budget for command files (split-implement-trd-core-and-steps D11).
 *
 * A command file is re-attached after a compaction only up to a limit, so each
 * one must stay within BUDGET bytes. A command that was already larger when the
 * budget arrived is held at its size instead: it may shrink, never grow. A later
 * split removes its own name from CEILINGS. A command over budget is fixed by
 * moving text out (see implement-trd's step files), not by raising a number
 * here; if a ceiling is ever raised, record why beside it.
 *
 * Only packages/core/commands is measured: runtime-integrity.test.sh already
 * holds the .claude/commands copies byte-identical to it.
 */
const fs = require('fs');
const path = require('path');

const BUDGET = 20000;

// Byte sizes (wc -c) of packages/core/commands/<name>.md at c21a99d9.
const CEILINGS = {
  'plan.md': 80418,
  'verify-build.md': 77496,
  'create-trd.md': 61773,
  'audit-build.md': 49160,
  'init-project.md': 47704,
  'create-prd.md': 39052,
  'rebase-project.md': 32285,
  'refine-verification.md': 23781,
  'refine-design.md': 22175,
  'ship-build.md': 21437,
};

/**
 * Compare one command's size with what it is allowed.
 *
 * @param {string} name file name, e.g. 'plan.md'
 * @param {number} size size in bytes
 * @returns {string|null} why it fails (file, size, limit), or null when it fits
 * @example sizeFailure('amend.md', 20001)
 *   // 'amend.md is 20001 bytes, over its limit of 20000'
 */
function sizeFailure(name, size) {
  const limit = CEILINGS[name] ?? BUDGET;
  return size > limit ? `${name} is ${size} bytes, over its limit of ${limit}` : null;
}

describe('sizeFailure', () => {
  test('passes an unlisted command at exactly the budget', () => {
    expect(sizeFailure('fixture.md', 20000)).toBeNull();
  });

  test('fails an unlisted command one byte over the budget', () => {
    expect(sizeFailure('fixture.md', 20001)).toBe(
      'fixture.md is 20001 bytes, over its limit of 20000'
    );
  });

  test('passes a listed command at its ceiling and fails it one byte over', () => {
    expect(sizeFailure('plan.md', 80418)).toBeNull();
    expect(sizeFailure('plan.md', 80419)).toBe(
      'plan.md is 80419 bytes, over its limit of 80418'
    );
  });
});

describe('command file sizes', () => {
  const commands = fs.readdirSync(__dirname).filter((f) => f.endsWith('.md'));

  test('finds the command files', () => {
    expect(commands).toContain('implement-trd.md');
  });

  test.each(commands)('%s is within its limit', (name) => {
    const { size } = fs.statSync(path.join(__dirname, name));
    expect(sizeFailure(name, size)).toBeNull();
  });
});
