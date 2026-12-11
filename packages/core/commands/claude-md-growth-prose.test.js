'use strict';

// docs/TRD/fix-claude-md-growth.md (CMG-003): the CLAUDE.md size rule in prose.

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

const RULE = "**`CLAUDE.md` is not a design record.** Claude Code loads it into every session, so every line in it is a cost on every turn. Feature design and decision notes go in `docs/`. A TRD plans a `CLAUDE.md` change only for a rule or command every session needs.";

const contract = read('packages/core/contracts/trd-authoring.md');
const plan = read('packages/core/commands/plan.md');
const rebase = read('packages/core/commands/rebase-project.md');
const update = read('packages/core/commands/update-project.md');

describe('CLAUDE.md growth prose', () => {
  test('the contract states the rule under TRD Document Structure', () => {
    const s = slice(contract, '## TRD Document Structure', '### Document Header');
    expect(s).toContain(RULE);
  });

  test('plan.md 5a states the rule between 5a and 5b', () => {
    const s = slice(plan, '### 5a. Light TRD', '### 5b. Phased TRD');
    expect(s).toContain(RULE);
  });

  test('Section 10 limits when CLAUDE.md is listed under Touches', () => {
    const s = slice(contract, '### Section 10: Task Grounding', '## 9. Task Grounding');
    expect(s.toLowerCase()).toContain('list `claude.md` under touches only when the task changes a rule or command every session needs');
  });

  test('rebase-project relays claudeMdWarning in Step 1 fields and Step 3 ISSUES', () => {
    const fields = slice(rebase, '- `derivedSkills`', '- `error`, present only');
    expect(fields).toContain('claudeMdWarning');
    const issues = slice(rebase, '- **ISSUES**: every', '- **Git files and records cutover**');
    expect(issues).toContain('claudeMdWarning');
    expect(issues).toContain('one line');
    expect(issues).toContain('dry run');
  });

  test('update-project runs the check after the write and before Step 3', () => {
    const s = slice(update, 'Write updated CLAUDE.md', '### Step 3: Analyze');
    expect(s).toContain('node .claude/lib/claude-md-size.js');
    expect(s).toContain('ISSUES');
    expect(s.toLowerCase()).toContain('no output means no line');
  });

  test('neither command states the limit as a number', () => {
    for (const t of [rebase, update]) {
      expect(t).not.toContain('40960');
      expect(t).not.toMatch(/40 ?KB/i);
    }
  });

  test('the author prompt still names the contract', () => {
    expect(read('packages/core/workflows/create-trd.js')).toContain('.claude/contracts/trd-authoring.md');
  });

  test('vendored copies are byte-identical', () => {
    for (const p of ['contracts/trd-authoring.md', 'commands/plan.md', 'commands/rebase-project.md', 'commands/update-project.md']) {
      expect(read('.claude/' + p)).toBe(read('packages/core/' + p));
    }
  });
});
