'use strict';
/**
 * BYPATH-D001: the two reference pages describe contracts, notes and briefs passed by path.
 * No page names stackHints or a pasted contract, and every contract section a page cites exists
 * in the file it names.
 */

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const verification = read('docs/reference/verification.md');
const implement = read('docs/reference/implement-trd.md');
const CITED = [
  ['Deriving the success definition', 'functional-verification-derive.md'],
  ['The four judge statuses', 'functional-verification.md'],
  ['Check criteria', 'functional-verification-evidence.md'],
];

describe('reference pages: contracts, notes and briefs by path', () => {
  test('neither page names stackHints', () => {
    expect(verification).not.toMatch(/stackHints/);
    expect(implement).not.toMatch(/stackHints/);
  });

  test.each(CITED)('the contract section "%s" the verification page cites is in %s', (heading, file) => {
    // The page must cite the heading through the file that holds it, not merely name the file somewhere.
    expect(verification).toMatch(new RegExp('`' + file.replace(/\./g, '\\.') + '`, "' + heading + '"'));
    expect(read(`packages/core/contracts/${file}`)).toMatch(new RegExp(`^#+ ${heading}`, 'm'));
  });

  test('the verification page says the notes and rulings travel as paths', () => {
    expect(verification).toMatch(/owner-rulings\.md/);
    expect(verification).not.toMatch(/given the contract text/);
    expect(verification).not.toMatch(/appended to `notes`/);
  });

  test('the implement-trd page describes briefs on disk and the preflight workflow check', () => {
    expect(implement).toContain('.trd-state/<feature>/briefs/');
    expect(implement).toContain('workflow-inputs.js check');
    expect(implement).toContain('task-implementer.md');
    expect(implement).not.toMatch(/Assemble one prompt per task/);
    expect(implement).not.toMatch(/receives the verification contract/);
    expect(implement).not.toMatch(/agent\(rec\.prompt/);
  });
});
