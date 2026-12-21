'use strict';

// AMEND-001 (create-trd-grounding-write TRD, FIX-003 acceptance criteria): pins the command
// PROSE that moved Section 10 assembly out of a merge agent and into `trd-grounding.js`.
// create-trd.md and plan.md are read by a model, so these are documentation-level assertions
// (same standing as verify-command-surface.test.js): they prove the command TELLS the model
// to assemble after the workflow and report before the readout, not that a run obeyed.
// Order is asserted with indexOf comparisons, so moving a step is caught, not only deleting it.
// Mirror parity for both files is already pinned in verify-command-surface.test.js.

const fs = require('fs');
const path = require('path');
const { commandText } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');

// create-trd.md is split into a core and step files, so it is read through commandText().
const FILES = {
  'create-trd.md': () => commandText('create-trd'),
  'plan.md': () => read(path.join(REPO, 'packages/core/commands/plan.md')),
};

const WORKFLOW = 'Workflow({ name: "create-trd"';
const ASSEMBLE = 'trd-grounding.js assemble';
const REPORT = 'trd-grounding.js report';
const READOUT = '\n## Readout';
const RETIRED = [
  'merge agent assembles',
  'one merge agent',
  'assembles one section 10',
  'a merge step assembles',
];

// The paragraph that starts at `from` ends at the next blank line (or end of file).
const paragraphAt = (text, from) => {
  const end = text.indexOf('\n\n', from);
  return text.slice(from, end === -1 ? text.length : end);
};

describe.each(Object.keys(FILES))('%s grounding prose (FIX-003)', (name) => {
  const text = FILES[name]();

  test('assemble appears after the Workflow(create-trd) block', () => {
    const wf = text.indexOf(WORKFLOW);
    expect(wf).toBeGreaterThanOrEqual(0);
    const asm = text.indexOf(ASSEMBLE, wf);
    expect(asm).toBeGreaterThan(wf);
  });

  test('report appears after assemble and before the Readout heading', () => {
    const asm = text.indexOf(ASSEMBLE, text.indexOf(WORKFLOW));
    const rep = text.indexOf(REPORT);
    const readout = text.indexOf(READOUT);
    expect(asm).toBeGreaterThanOrEqual(0);
    expect(rep).toBeGreaterThan(asm);
    expect(readout).toBeGreaterThan(rep);
  });

  test('passes grounding_dir under findings/grounding/', () => {
    const wf = text.indexOf(WORKFLOW);
    const m = text.slice(wf, wf + 1500).match(/grounding_dir:\s*"([^"]*)"/);
    expect(m).not.toBeNull();
    expect(m[1]).toMatch(/findings\/grounding\//);
  });

  // Case-insensitive: a retired phrase at the start of a sentence is still the retired claim.
  test.each(RETIRED)('retired phrase "%s" is gone', (phrase) => {
    expect(flat(text).toLowerCase()).not.toContain(phrase);
  });
});

describe('create-trd.md only: ordering, fallback path and readout wording', () => {
  const text = FILES['create-trd.md']();

  test('assemble runs before the wave profile, which parses the TRD', () => {
    const asm = text.indexOf(ASSEMBLE, text.indexOf(WORKFLOW));
    const wave = text.indexOf('\n## Wave profile');
    expect(asm).toBeGreaterThanOrEqual(0);
    expect(wave).toBeGreaterThan(asm);
  });

  test('fallback path names the same assemble step', () => {
    const fb = text.indexOf('**Fallback.**');
    expect(fb).toBeGreaterThanOrEqual(0);
    expect(flat(paragraphAt(text, fb))).toContain(ASSEMBLE);
  });

  test('Grounding report section names ungrounded and sizing, and says reported, never STUCK', () => {
    const start = text.indexOf('## Grounding report');
    const end = text.indexOf(READOUT);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const section = flat(text.slice(start, end));
    expect(section).toContain('`ungrounded`');
    expect(section).toContain('`sizing`');
    expect(section).toMatch(/reported, never STUCK/);
  });
});

describe('plan.md only: report ordering and readout wording', () => {
  const text = FILES['plan.md']();

  // Step 6 and audit-trd both rewrite whole sections, so a report read before the audit can
  // describe grounding the audit then changed.
  test('report runs after Workflow(audit-trd), not before it', () => {
    const audit = text.indexOf('Workflow({ name: "audit-trd"');
    expect(audit).toBeGreaterThanOrEqual(0);
    expect(text.indexOf(REPORT)).toBeGreaterThan(audit);
  });

  test('the paragraph after the report call names ungrounded and sizing, reported never STUCK', () => {
    const rep = text.indexOf(REPORT);
    const fenceEnd = text.indexOf('```', rep);
    expect(fenceEnd).toBeGreaterThan(rep);
    const para = flat(paragraphAt(text, text.indexOf('\n\n', fenceEnd) + 2));
    expect(para).toContain('`ungrounded`');
    expect(para).toContain('`sizing`');
    expect(para).toMatch(/never STUCK/);
  });
});
