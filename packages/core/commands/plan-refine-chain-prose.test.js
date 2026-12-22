'use strict';

// REFCH-B004: /plan --implement runs /refine-trd when the audit leaves open questions.
// Documentation-level: pins the count-and-pointer in plan.md and the procedure in the contract.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const readIf = (p) => (fs.existsSync(path.join(REPO, p)) ? read(p) : '');
const flat = (s) => s.replace(/\s+/g, ' ');

const plan = read('packages/core/commands/plan.md');
const contractRaw = readIf('packages/core/contracts/plan-refine.md');
const contract = flat(contractRaw);
const POINTER = '.claude/contracts/plan-refine.md';

describe('plan.md: count and pointer', () => {
  const whole = flat(plan);
  const audit = plan.indexOf('#### Verify: `Workflow(audit-trd)`');
  const pointer = plan.indexOf(POINTER);
  const block = flat(plan.slice(plan.indexOf('#### Open questions'), plan.indexOf('On the spec path (§2g), run **Step 6a**')));

  test('the old subsection is gone and its mirror matches', () => {
    expect(plan).not.toMatch(/never invoked/);
    expect(plan).not.toContain('refineTrdRecommended');
    expect(read('.claude/commands/plan.md')).toBe(plan);
  });

  test('pointer sits after audit-trd and before the grounding report, Step 6a and Step 7', () => {
    expect(audit).toBeGreaterThan(-1);
    expect(pointer).toBeGreaterThan(audit);
    expect(pointer).toBeLessThan(plan.indexOf('trd-grounding.js report', audit));
    expect(pointer).toBeLessThan(plan.indexOf('## Step 6a'));
    expect(pointer).toBeLessThan(plan.indexOf('## Step 7:'));
    expect(block).toMatch(/before the grounding report, Step 6a and Step 7/);
  });

  test('zero is counted by code; a malformed row or uncounted text is not zero', () => {
    expect(block).toContain('node .claude/lib/trd-parser.js docs/TRD/<slug>.md');
    expect(block).toMatch(/Zero only if `openQuestionCount` is 0/);
    expect(block).toMatch(/no "Malformed Open Questions row" warning/);
    expect(block).toMatch(/`## Open Questions` is absent, empty or `none`/);
  });

  test('the four statements refine made untrue are reworded', () => {
    expect(whole).toMatch(/after `audit-trd` at medium and any refine run/);
    expect(whole).toMatch(/Once `Workflow\(audit-trd\)` and any refine return/);
    expect(whole).toMatch(/written by the library after `audit-trd` and any refine/);
    expect(whole).toMatch(/of the chain steps, those args are the only calls that carry `--chained`/);
    expect(whole).toMatch(/Passed on to `\/refine-trd`, `\/implement-trd`/);
  });

  test('fold-back runs it after its audit-trd and before render-objectives', () => {
    const fold = flat(plan.split('**`fold-back`**')[1].split('**`commit`.**')[0]);
    const at = fold.search(/`plan-refine\.md`/);
    expect(at).toBeGreaterThan(fold.search(/`audit-trd` once more, at medium only/));
    expect(at).toBeLessThan(fold.search(/`render-objectives`/));
  });
});

describe('contracts/plan-refine.md', () => {
  const at = (re) => contract.search(re);

  test('is byte-identical in .claude/ and shipped by the full plugin', () => {
    expect(contractRaw).not.toBe('');
    expect(readIf('.claude/contracts/plan-refine.md')).toBe(contractRaw);
    expect(readIf('packages/full/contracts/plan-refine.md')).toBe(contractRaw);
  });

  test('branches on --implement without asking verification() again', () => {
    expect(contract).toMatch(/Branch on `--implement` alone/);
    expect(contract).toMatch(/Do not ask `verification\(\)` again/);
    expect(contract).not.toContain('require("./.claude/lib/plan-weight")');
  });

  test('without --implement, NEXT names /refine-trd for every kind and nothing runs', () => {
    expect(contract).toContain('NEXT: /refine-trd docs/TRD/<slug>.md');
    expect(contract).toMatch(/for every kind/);
    expect(contract).toMatch(/run nothing/);
  });

  test('the exact Skill() arguments, --publish only when the run carried it', () => {
    expect(contract).toContain(
      'Skill({ skill: "refine-trd", args: "docs/TRD/<slug>.md --auto --chained --source docs/plan/<slug>.investigation.md" })'
    );
    expect(contract).toMatch(/Append ` --publish` to `args` only when this run carried it/);
    expect(contract).toMatch(/at most once per audit/);
  });

  test('STUCK on a STUCK return, a missing return line and a non-zero recount', () => {
    expect(contract).toContain('[STATUS: /refine-trd] RETURN →');
    expect(contract).toMatch(/RETURN → STUCK`/);
    expect(contract).toMatch(/no return line/);
    expect(contract).toMatch(/count is not zero/);
    expect(contract).toMatch(/COMMAND STUCK: \/plan/);
    expect(contract).toMatch(/"Output discipline"/);
  });

  test('no plan() call after a STUCK; Next names refine then implement', () => {
    expect(contract).toMatch(/do not call `plan\(\)`/);
    expect(contract).toMatch(/no state pointer/);
    expect(at(/`\/refine-trd docs\/TRD\/<slug>\.md`, then `\/implement-trd docs\/TRD\/<slug>\.md`/)).toBeGreaterThan(-1);
  });

  test('a spec-path STUCK runs render-objectives and check, and Next keeps the sweep order', () => {
    expect(contract).toMatch(/On the spec path[^.]*`render-objectives` and `check`/);
    expect(contract).toMatch(
      /`\/refine-trd`, then Step 7's sweep order: `\/sweep`, `\/verify-build` on the sweep file, commit, `\/implement-trd`/
    );
    expect(contract).toMatch(/uncommitted in the working tree/);
  });

  test('the readout DECISIONS opens with the OWNER-CALLs', () => {
    expect(contract).toMatch(/DECISIONS opens with[^.]*OWNER-CALL/);
  });
});
