'use strict';

// BEADS-B005 (optional-beads-tracking, D18): pins the prose that makes a task estimate appear in
// a TRD only in beads mode. Documentation-level assertions, same standing as
// create-trd-design-prose.test.js. The workflow's own behaviour is tested in create-trd.test.js.

const fs = require('fs');
const path = require('path');
const { commandText, commandFiles } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');

const contractRaw = read('packages/core/contracts/trd-authoring.md');
const cmdRaw = commandText('create-trd');
// The core alone: step text is spliced ahead of the core's Workflow call, so an ordering claim about
// what the session runs before that call must be made on the core.
const coreRaw = fs.readFileSync(commandFiles('create-trd')[0], 'utf8');
const planRaw = read('packages/core/commands/plan.md');
const agentRaw = read('packages/full/agents-lib/technical-architect.md');
const contract = flat(contractRaw);
const cmd = flat(cmdRaw);
const plan = flat(planRaw);

const estimateSection = flat(
  contractRaw.slice(contractRaw.indexOf('### Section 5a'), contractRaw.indexOf('### Section 6: Execution Plan'))
);

describe('trd-authoring.md beads-mode estimates', () => {
  test('states the rule and its BEADS MODE: on condition', () => {
    expect(estimateSection).toContain('BEADS MODE: on');
    expect(estimateSection).toMatch(/\(<N>h\)/);
    expect(estimateSection).toMatch(/last/);
    expect(estimateSection).toMatch(/lower-case `h`/);
    expect(estimateSection).toMatch(/no earlier parenthesised hour figure/);
  });
  test('writes no estimate when the line is absent, and none in the execution plan', () => {
    expect(estimateSection).toMatch(/Otherwise write none/);
    expect(estimateSection).toMatch(/execution plan/i);
  });
  test('sits beside the Master Task List section', () => {
    const a = contractRaw.indexOf('### Section 5: Master Task List');
    const b = contractRaw.indexOf('### Section 5a');
    const c = contractRaw.indexOf('### Section 6: Execution Plan');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});

describe('create-trd.md beads mode', () => {
  test('resolves the mode with beads.js enabled and passes beads to the Workflow call', () => {
    const core = flat(coreRaw);
    expect(core).toContain('node .claude/lib/beads.js enabled');
    expect(core.indexOf('beads.js enabled')).toBeLessThan(core.indexOf('Workflow({ name: "create-trd"'));
    const call = cmdRaw.slice(cmdRaw.indexOf('Workflow({ name: "create-trd"'));
    expect(call.slice(0, call.indexOf('} })'))).toMatch(/\n\s+beads: (true|false)/);
  });
  test('the two timing lines govern the execution plan and name the task-row exception', () => {
    expect(cmdRaw).not.toMatch(/^\*\*IMPORTANT\*\*: Execution plans contain NO timing estimates or duration predictions\.$/m);
    expect(cmd).toMatch(/Execution plans contain NO timing estimates or duration predictions, in either mode/);
    expect(cmd).toMatch(/- \[ \] No timing estimates in the execution plan \(in beads mode a Master Task List row ends with `\(<N>h\)`, which this does not forbid\)/);
  });
  test('the Fallback paragraph names BEADS MODE: on', () => {
    const fb = cmd.slice(cmd.indexOf('**Fallback.**'));
    expect(fb.slice(0, fb.indexOf('---'))).toContain('BEADS MODE: on');
  });
  test('no line outside beads mode instructs an estimate', () => {
    expect(cmd).not.toMatch(/always (end|write|add)[^.]*\(<N>h\)/i);
  });
});

describe('plan.md beads mode', () => {
  test('5b passes beads and resolves it with beads.js enabled', () => {
    expect(plan).toContain('node .claude/lib/beads.js enabled');
    const call = planRaw.slice(planRaw.indexOf('Workflow({ name: "create-trd"'));
    expect(call.slice(0, call.indexOf('} })'))).toMatch(/\n\s+beads: (true|false)/);
  });
  test('5a carries the conditional estimate rule beside the Master Task List template', () => {
    const at = planRaw.indexOf('## Master Task List\n\n| Task ID | Description | Serves');
    expect(at).toBeGreaterThan(-1);
    const after = flat(planRaw.slice(at, at + 2500));
    expect(after).toMatch(/Beads mode only/);
    expect(after).toContain('(Nh)');
    expect(after).toMatch(/otherwise write none/i);
  });
});

describe('technical-architect.md beads mode', () => {
  const lines = agentRaw.split('\n');
  const rule = lines.find((l) => /^- Include NO timing estimates/.test(l));
  const check = lines.find((l) => /^- \[ \] No timing estimates/.test(l));
  test('still forbids timing in the execution plan', () => {
    expect(rule).toMatch(/execution plan/);
    expect(check).toMatch(/execution plan/);
  });
  test('names the beads-mode task-row exception on both lines', () => {
    expect(rule).toContain('BEADS MODE: on');
    expect(check).toContain('BEADS MODE: on');
  });
});

describe('the .claude vendored copies are byte-identical to packages/core (BEADS-B005)', () => {
  test.each([
    ['.claude/commands/create-trd.md', 'packages/core/commands/create-trd.md'],
    ['.claude/commands/plan.md', 'packages/core/commands/plan.md'],
    ['.claude/contracts/trd-authoring.md', 'packages/core/contracts/trd-authoring.md'],
    ['.claude/workflows/create-trd.js', 'packages/core/workflows/create-trd.js'],
  ])('%s equals %s', (copy, src) => {
    expect(fs.readFileSync(path.join(REPO, copy)).equals(fs.readFileSync(path.join(REPO, src)))).toBe(true);
  });

  // The agent copy is regenerated by scaffold-project.sh --refresh, which adds a per-project
  // ENSEMBLE:SKILLS block (and possibly a frontmatter `skills:` list) the plugin source cannot
  // carry. Same stripping rule as runtime-integrity.test.sh's mirror check.
  test('.claude/agents/technical-architect.md equals its source apart from the generated skills block', () => {
    const copy = read('.claude/agents/technical-architect.md');
    expect(copy).toContain('<!-- ENSEMBLE:SKILLS:BEGIN');
    const stripped = copy
      .replace(/\n\n<!-- ENSEMBLE:SKILLS:BEGIN[\s\S]*?ENSEMBLE:SKILLS:END -->/, '')
      .replace(/\nskills:\n(?: {2}- .*\n)+/, '\n');
    expect(stripped).toBe(agentRaw);
  });
});
