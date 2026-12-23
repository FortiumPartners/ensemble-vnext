'use strict';

// plan-runs-refine-trd REFCH-B005 (§3.4, D9): the final readout's DECISIONS block opens with
// the OWNER-CALL rows of the TRD's Decided Questions table. The command is a prompt, so the
// wording is the behaviour.

const { commandText } = require('../../../test/helpers/command-text');

describe.each(['packages', 'claude'])('implement-trd OWNER-CALL readout entry (%s)', (tree) => {
  const raw = commandText('implement-trd', { tree });
  const block = raw.slice(raw.indexOf('\nDECISIONS\n'), raw.indexOf('\nISSUES\n'));
  // The first {...} entry under the heading.
  const first = block.split(/\n {2}\{/)[1].replace(/\s+/g, ' ');

  test('the first DECISIONS entry is one line per OWNER-CALL row of Decided Questions', () => {
    expect(first).toMatch(/for each `OWNER-CALL` row/);
    expect(first).toContain('`## Decided Questions`');
  });

  test('it reads the table from the TRD file on disk, in plain words with the id and reason', () => {
    expect(first).toMatch(/TRD file on disk/);
    expect(first).toMatch(/plain words/);
    // The id leads the line: trailing it, a live run dropped it (AMEND-004 normal-2).
    expect(first).toContain('"Taken for you ({id}): {the decision in plain words}');
    expect(first).toMatch(/\{reason\}/);
    expect(first).toMatch(/taken for (you|the owner)/i);
  });

  test('the lines are printed by code and keep their id opening', () => {
    expect(first).toContain('trd-parser.js <trd> --owner-calls');
    expect(first).toMatch(/keep each line's opening exactly, id included/);
  });

  test('a TRD with no such table or row adds nothing', () => {
    expect(first).toMatch(/no such table or (no such )?row adds nothing/);
  });
});
