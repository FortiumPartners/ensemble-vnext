'use strict';

// docs/TRD/fix-cleanup-project-design-notes.md (CDN-001): /cleanup-project moves design notes.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');
const slice = (raw, from, to) => {
  const start = raw.indexOf(from);
  expect(start).toBeGreaterThan(-1);
  const end = raw.indexOf(to, start + from.length);
  expect(end).toBeGreaterThan(start);
  return flat(raw.slice(start, end));
};

const SRC = 'packages/core/commands/cleanup-project.md';
const raw = read(SRC);
const NOTES = 'docs/claude-md-notes.md';

describe('cleanup-project moves design notes', () => {
  const step3 = slice(raw, '### Step 3:', '### Step 4:');
  const step4 = slice(raw, '### Step 4:', '### Step 5:');
  const step5 = slice(raw, '### Step 5:', '### Step 6:');
  const step6 = slice(raw, '### Step 6:', '### Step 7:');
  const step7 = slice(raw, '### Step 7:', '## Expected Output');
  const readout = slice(raw, '## Readout', '## Workflow');

  test('Step 3 covers design notes, names the file, keeps unclear text', () => {
    expect(step3).toContain('design note');
    expect(step3).toContain(NOTES);
    expect(step3).toContain('anything unclear');
    expect(step3).toContain('stays whole');
  });

  test('Step 3 moves a design note under Learnings, never removes it', () => {
    expect(step3).toContain('under Learnings is moved, never removed');
  });

  test('Step 4 lists the moves and calls the size an estimate', () => {
    expect(step4).toContain('Notes to Move');
    expect(step4).toContain('(an estimate)');
  });

  test('Step 5 counts the moves and asks one question', () => {
    expect(step5).toContain('Notes to move');
    const rawStep5 = raw.slice(raw.indexOf('### Step 5:'), raw.indexOf('### Step 6:'));
    expect(rawStep5.match(/Question:/g)).toHaveLength(1);
  });

  test('Step 6 runs append, copy check, build, gone check, replace in order', () => {
    const marks = [
      '>> docs/claude-md-notes.md',
      '| grep -vxFf docs/claude-md-notes.md -',
      '> .claude/backups/CLAUDE.md.new',
      'grep -vxFf .claude/backups/CLAUDE.md.new',
      'cmp [backup] CLAUDE.md && cp .claude/backups/CLAUDE.md.new CLAUDE.md',
    ];
    let at = -1;
    for (const m of marks) {
      const i = step6.indexOf(m, at + 1);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
    expect(step6.match(/leave `CLAUDE.md` unchanged/g).length).toBeGreaterThanOrEqual(2);
  });

  test('Step 6 handles a prune-only run and keeps copied headings in CLAUDE.md', () => {
    expect(step6).toContain('With no notes to move, skip 2 and 3');
    expect(step6).toContain('never put them in the delete');
    expect(step6).not.toContain('mv .claude/backups');
  });

  test('Step 6 says a pointer is never an @ import', () => {
    expect(step6).toContain('never `@docs/claude-md-notes.md`');
  });

  test('Step 7 applies clear moves through Step 6 and skips ambiguous ones', () => {
    expect(step7).toContain('Move clear design notes, through Step 6');
    expect(step7).toContain('ambiguous moves');
  });

  test('the Readout asks for bytes before and after and the still-over statement', () => {
    expect(readout).toContain('before and after in bytes');
    expect(readout).toContain('claude-md-size.js');
    expect(readout).toContain('still over');
  });

  test('the Readout never relays the library sentence and covers the other cases', () => {
    expect(readout).toContain("Never relay the library's sentence");
    expect(readout).toContain('tells the user to run this command again');
    expect(readout).toContain('only as yes or no');
    expect(readout).toContain('names what still takes the space (the largest sections left)');
    expect(readout).toContain('If it cannot run, still give both sizes');
    expect(readout).toContain("are Step 4's estimate");
    expect(readout).toContain('No section for what was dispatched');
  });

  test('the Readout and the reports name each pruned learning, not only count them', () => {
    expect(readout).toContain('names each learning removed or consolidated, not only the counts');
    expect(step6).toContain('Each learning removed or consolidated, named');
    expect(step7).toContain('Each learning removed or consolidated, named');
  });

  test('the old non-learnings and CLAUDE.md-only lines are gone', () => {
    expect(raw).not.toContain('Keep all non-learnings sections unchanged');
    expect(raw).not.toContain('This command only affects CLAUDE.md');
  });

  test('guards: no hard-coded limit, no dollar-digit, copy is identical', () => {
    expect(raw).not.toContain('40960');
    expect(raw).not.toContain('40 KB');
    expect(raw).not.toMatch(/\$[0-9]/);
    expect(read('.claude/commands/cleanup-project.md')).toBe(raw);
  });
});
