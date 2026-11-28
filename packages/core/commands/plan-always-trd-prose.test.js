'use strict';

// docs/TRD/fix-plan-docs-only-closable.md (issue #198): /plan always leaves a TRD to close.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const raw = read('packages/core/commands/plan.md');
const flat = (s) => s.replace(/\s+/g, ' ');
const between = (from, to) => {
  const start = raw.indexOf(from);
  return flat(raw.slice(start, raw.indexOf(to, start + from.length)));
};

const step5 = between('## Step 5: Write the TRD', '### Design input');
const step7 = between('## Step 7: Implement, or stop', '### Step 7a');

describe('plan.md always leaves a TRD', () => {
  test('every weight writes the TRD before Step 7, docs-only included', () => {
    expect(step5).toContain('Every weight writes its TRD to disk before Step 7');
    expect(step5).toContain('a documentation-only change included');
    expect(step5).toContain('every criterion is swept');
  });

  test('/plan never does the implementation edits itself', () => {
    expect(step5).toContain('`/plan` never does the implementation edits itself');
    expect(step5).toContain('never by editing the project\'s files here');
  });

  test('the weight table no longer reads as licence to implement directly', () => {
    expect(raw).not.toContain('straight to implement');
  });

  test('an invalid never-unattended check still calls plan() and never chains', () => {
    expect(step7).toContain('still make the `plan()` call below');
    expect(step7).toContain('cannot read TRD');
    expect(step7).toContain('stop here; do not chain into `/implement-trd`');
  });

  test('the missing-record refusal is retried once, then ends STUCK', () => {
    expect(step7).toContain('The missing-record refusal');
    expect(step7).toContain('call `plan()` once more');
    expect(step7).toContain('if it refuses again, end with its `COMMAND STUCK` banner');
    expect(step7).toContain('Never get past the refusal by making the edits yourself');
  });

  test('a spec-path retry re-locks the objectives', () => {
    expect(step7).toContain('on the spec path, then Step 6a\'s `render-objectives` and `check`');
  });

  test('without --implement a missing TRD is written before plan() is called', () => {
    expect(step7).toContain('on a run without `--implement` whose `raw` starts `cannot read TRD`');
  });

  test('the notify row passes notifyStatus rather than a fixed "complete"', () => {
    expect(step7).toContain('notify-complete.sh "plan" "<status>"');
    expect(step7).toContain('`notifyStatus` when `plan()` returns one');
  });

  test('vendored .claude/ copy is byte-identical', () => {
    expect(read('.claude/commands/plan.md')).toBe(raw);
  });
});
