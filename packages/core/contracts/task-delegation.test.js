'use strict';

const fs = require('fs');
const path = require('path');
const { contractText, contractFiles } = require('../../../test/helpers/command-text');

const flat = (s) => s.replace(/\s+/g, ' ');

describe('task-delegation contract split (D2, D14, D15)', () => {
  const orchestrator = () => fs.readFileSync(contractFiles('task-delegation')[0], 'utf8');
  const implementer = () => fs.readFileSync(contractFiles('task-implementer')[0], 'utf8');

  test('both files exist in both trees, byte-identical', () => {
    for (const name of ['task-delegation', 'task-implementer']) {
      const core = contractFiles(name);
      const mirror = contractFiles(name, { tree: 'claude' });
      expect(mirror.map((p) => path.basename(p))).toEqual(core.map((p) => path.basename(p)));
      core.forEach((p, i) => {
        expect(fs.existsSync(p)).toBe(true);
        expect(fs.readFileSync(mirror[i], 'utf8')).toBe(fs.readFileSync(p, 'utf8'));
      });
    }
  });

  test('the Role files table names task-implementer.md for the implementer', () => {
    const files = contractFiles('task-delegation').map((p) => path.basename(p));
    expect(files).toEqual(['task-delegation.md', 'task-implementer.md']);
    const text = orchestrator();
    expect(text).toMatch(/^## Role files$/m);
    expect(text).toMatch(/\| File \| Read by \|/);
    expect(text).toMatch(/\| `\.claude\/contracts\/task-implementer\.md` \| implementer \|/);
    // last section
    const headings = text.match(/^## .*$/gm);
    expect(headings[headings.length - 1]).toBe('## Role files');
  });

  test('the opening line, before the first ## heading, stops a step that pastes this file', () => {
    const text = orchestrator();
    const opening = flat(text.slice(0, text.indexOf('\n## ')));
    expect(opening).toContain('not the implementer\'s instruction set');
    expect(opening).toContain('task-implementer.md');
    expect(opening).toContain('predates contracts by path');
    expect(opening).toContain('STUCK');
    expect(opening).toContain('/rebase-project');
  });

  test('the brief template keeps every placeholder of the old per-task template', () => {
    const text = orchestrator();
    const placeholders = [
      '{task_id}', '{task_description}', '{trd_path}', '{strategy}',
      '{constitution.unit_coverage}', '{constitution.integration_coverage}',
      '{list of completed task IDs this phase}',
      '{files this task is expected to modify}', '{existing code to use rather than reimplement}',
      '{what this makes unreachable}', '{existing pattern this should match}',
      '{the approach chosen for this change as a whole, and why an alternative was rejected}',
      '{contracts, callers, or constraints to respect}',
      '{how the author would have checked it}', '{claim verbatim}',
      '{OQ id}', '{verbatim}', '{what the TRD assumed}',
      '{list of non-goals with IDs and descriptions}',
      '{acceptance criteria for this task, from the Master Task List row}',
      '{comma-separated list of matched skill names, or "none"}',
      '{paths from the matched section}', '{from the TRD, or default tests/visual/__screenshots__/}',
    ];
    for (const p of placeholders) expect(text).toContain(p);
    for (const el of ['<strategy_instructions>', '<deliverables>', '<ui_context>']) {
      expect(text).toContain(el);
    }
  });

  test('every implementer-facing element of the old file is in task-implementer.md', () => {
    const text = flat(implementer());
    const carried = [
      '| `[ran]` | Someone executed this and read the output |',
      'Verify before you rely on it.',
      'hen your brief has `<grounding>`',
      'Do NOT reimplement anything named in `<reuse>`',
      'DELETE it and its tests in the same change',
      'Match it rather than introducing a second way',
      'report the discrepancy in your deliverables',
      '`<decision>` is NOT prior art',
      'If your task would contradict it, stop and report that rather than proceeding.',
      'hen your brief has `<unverified_claims>`',
      'this task rests on a claim nobody verified',
      'hen your brief has `<open_question>`',
      'proceed on the stated assumption',
      'Do NOT add delivery machinery',
      'STOP and report the scope conflict',
      'You MUST invoke each skill',
      'SKILLS_USED',
      'RULES_APPLIED',
      'To remove a scratch folder, run',
      '## When a check fails',
      '## Autonomy',
      'brief unreadable',
    ];
    for (const c of carried) expect(text).toContain(c);
    const headings = implementer().match(/^## .*$/gm);
    expect(headings[headings.length - 1]).toBe('## Autonomy');
    expect(text).toContain('see the autonomy note at the end of this file');
  });

  test('the orchestrator file holds none of the implementer instructions', () => {
    const text = flat(orchestrator());
    for (const gone of [
      'NOT prior art', 'Do NOT reimplement', 'Do NOT add delivery machinery',
      'You MUST invoke each', 'To remove a scratch folder', '<evidence_key>',
      '## Autonomy', '## When a check fails', '## Evidence markers',
    ]) expect(text).not.toContain(gone);
  });

  test('D15: the evidence-key emission rule is retired, the omit rule stays', () => {
    const text = flat(orchestrator());
    expect(text).not.toMatch(/Emit the .?<evidence_key>/);
    expect(text).not.toContain('evidence key included');
    expect(text).not.toContain('A key with nothing to key');
    expect(text).toContain('Omit the whole element if the TRD has no block for this task');
  });

  test('contractText of the orchestrator file joins the implementer file after it', () => {
    const text = contractText('task-delegation');
    expect(text.indexOf('## Role files')).toBeLessThan(text.indexOf('# Task implementer contract'));
  });
});
