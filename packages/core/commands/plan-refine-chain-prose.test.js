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
    // The contract is for the other case; "when zero, follow" would pass the lines above.
    expect(block).toMatch(/Otherwise follow `\.claude\/contracts\/plan-refine\.md`/);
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
    const audited = fold.search(/`audit-trd` once more, at medium only/);
    expect(audited).toBeGreaterThan(-1);
    expect(at).toBeGreaterThan(audited);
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

  test('refine\'s document is recorded before the recount', () => {
    const step = at(/artifacts\.js record --state-dir \.trd-state\/<slug> --kind trd --path docs\/TRD\/<slug>\.md --command \/refine-trd/);
    expect(step).toBeGreaterThan(at(/Skill\(\{ skill: "refine-trd"/));
    expect(at(/Then count with/)).toBeGreaterThan(step);
    expect(contract).toMatch(/`--command \/plan` record does not replace it/);
  });

  test('after the record, code prints refine\'s result; the readout\'s OWNER-CALL lines too', () => {
    const printed = at(/trd-parser\.js docs\/TRD\/<slug>\.md --refine-return/);
    expect(printed).toBeGreaterThan(at(/artifacts\.js record --state-dir/));
    expect(at(/Then count with/)).toBeGreaterThan(printed);
    expect(contract).toContain('trd-parser.js docs/TRD/<slug>.md --owner-calls');
  });

  // AMEND-005: live runs printed no return line, so nothing may depend on a typed one.
  test('the recount alone decides: no return line and no printed line is required', () => {
    expect(contract).not.toContain('RETURN');
    expect(contract).not.toMatch(/OWNER-CALL` line per|return line/);
    expect(contract).toMatch(/Zero: continue where `plan\.md` left off/);
    expect(contract).toMatch(/Otherwise end `COMMAND STUCK: \/plan`/);
    expect(contract).toMatch(/count is not zero/);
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

  test('with no sweep file, a spec-path STUCK does not send the owner to one', () => {
    expect(contract).toMatch(/When a sweep file was written, `Next:` is then/);
    expect(contract).toMatch(/With no sweep file \(every criterion core\), `Next:` stays the two commands above/);
  });

  test('refine is never retried', () => {
    expect(contract).toMatch(/never a retry/);
  });

  test('a fold-back STUCK orders the commit first and still runs render-objectives and check', () => {
    expect(contract).toMatch(/names verifying and committing them ahead of `\/refine-trd` and `\/implement-trd`\. Here too `render-objectives` and `check` run first/);
  });

  test('each OWNER-CALL line leads with its id, on a STUCK ending too', () => {
    expect(contract).toMatch(/on a `COMMAND STUCK` ending too/);
    expect(contract).toContain('Taken for you ({id}): {the decision in plain words}');
  });

  test('the readout DECISIONS opens with the OWNER-CALLs', () => {
    expect(contract).toMatch(/DECISIONS opens with[^.]*OWNER-CALL/);
  });
});

// REFCH-D001: the user-facing docs say the same thing as the commands.
describe('docs: /plan runs /refine-trd', () => {
  const doc = (p) => flat(read(p));

  const pages = (dir) => fs.readdirSync(path.join(REPO, dir), { recursive: true })
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join(dir, f));

  test('no page still says refine is only named', () => {
    const all = [...pages('docs/reference'), ...pages('docs/guides')];
    expect(all).toContain(path.join('docs', 'reference', 'other-commands.md'));
    expect(all.filter((p) => /named, never invoked/.test(doc(p)))).toEqual([]);
    // The recount alone decides (AMEND-005): no page may make the build wait on refine's line.
    expect(all.filter((p) => /only when refine returned/.test(doc(p)))).toEqual([]);
    expect(doc('docs/reference/other-commands.md')).toMatch(/Skill\(refine-trd <trd> --auto --chained/);
  });

  test('ARCHITECTURE.md does not list /refine-trd as startable only by the owner', () => {
    const who = doc('docs/guides/ARCHITECTURE.md').match(/\*\*Who can start a command\.\*\*.*?only you can/)[0];
    expect(who).not.toContain('/refine-trd');
  });

  test('authoring.md lists the new flags', () => {
    const row = read('docs/reference/authoring.md').split('\n').find((l) => l.startsWith('| `/refine-trd` |'));
    expect(row).toContain('--chained');
    expect(row).toContain('--source');
    expect(row).toMatch(/\| yes \|$/);
  });

  test('the three superseded plan-weight-router rows are annotated', () => {
    const rows = [
      ['docs/PRD/plan-weight-router.md', '- [ ] AC-F6.3:'],
      ['docs/PRD/plan-weight-router.md', '| D5 |'],
      ['docs/TRD/plan-weight-router.md', '| AC-F6.3 |'],
    ];
    for (const [file, start] of rows) {
      const text = read(file);
      const block = text.slice(text.indexOf('\n' + start) + 1).split(/\n\n|\n(?=\|)/)[0];
      expect(flat(block)).toMatch(/AMENDED 2026-12-22 by docs\/TRD\/plan-runs-refine-trd\.md/);
    }
  });
});
