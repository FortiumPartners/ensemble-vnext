'use strict';

// headless-implement-trd-runs-pipeline AMEND-001: pins the /implement-trd prose that wires the
// start script (packages/core/lib/implement-start.js). The command is a prompt, so the wording
// is the behaviour; removing any of these sentences must turn a test red. That the .claude copy
// is byte-identical is checked in agent-mention-prose.test.js.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const raw = fs.readFileSync(path.join(REPO, 'packages/core/commands/implement-trd.md'), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');

/** Text between two literal markers of the raw file (first occurrence of each). */
function between(start, end) {
  const a = raw.indexOf(start);
  const b = raw.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error(`markers not found: ${start} .. ${end}`);
  return raw.slice(a, b);
}

const CALL = 'node .claude/lib/implement-start.js --trd';
const s10 = flat(between('### 1.0 Start the run', '### 1.1 Load Constitution'));
const s12 = flat(between('### 1.2 TRD Selection', '### 1.3 Git Branch Management'));
const s13 = flat(between('### 1.3 Git Branch Management', '### 1.3a'));
const s21 = flat(between('### 2.1 Handle --reset-state', '### 2.1a'));
const s23 = flat(between('### 2.3 State Validation', '### 2.4 State Repair'));
const s31b = flat(between('### 3.1b Mirror the TRD to beads', '### 3.2 Surface'));
const s36 = flat(between('### 3.6 Dispatch the background', '### 3.6a'));

describe('implement-trd start script prose', () => {
  test('Step 1.0 calls the start script, and sits before 1.1 and every Skill/Workflow/Agent call', () => {
    expect(raw.indexOf('### 1.0 ')).toBeGreaterThan(-1);
    expect(raw.indexOf('### 1.0 ')).toBeLessThan(raw.indexOf('### 1.1 '));
    expect(raw.indexOf(CALL)).toBeGreaterThan(raw.indexOf('### 1.0 '));
    expect(raw.indexOf(CALL)).toBeLessThan(raw.indexOf('### 1.1 '));
    expect(s10).toMatch(/before 1\.1, before any Skill, Workflow or Agent call/);
    expect(s10).toContain('your first action, before anything else');
    expect(s10).toMatch(/with the TRD path argument when `\$ARGUMENTS` names one \(omit `--trd` when it does not/);
  });

  test('Step 1.0 says what the script reports and to follow its steps, not hand tasks to another agent', () => {
    expect(s10).toContain("restores the feature's records if this worktree lacks them");
    expect(s10).toMatch(/touching nothing when the file shows work, the feature is closed, or the records ref could not be read/);
    expect(s10).toContain('`created`, `stateFile`, `steps`, and `outcome` / `closed` / `error` where they apply');
    expect(s10).toContain('Follow `steps`, in order');
    expect(s10).toMatch(/Workflow\(implement-phase/);
    expect(s10).toMatch(/hands the tasks to an agent of its own choosing is not this command/);
    expect(s10).toMatch(/An `error` is not a stop: Step 3 decides what a bad TRD means/);
  });

  test('Step 1.0 names the second call after the branch switch and the --reset call', () => {
    expect(s10).toMatch(/Call it again, with the resolved path, after Step 1\.3's branch switch/);
    expect(s10).toMatch(/with `--reset`, after `--reset-state`/);
  });

  test('Step 1.3 runs the start script again as its last action, with the resolved path', () => {
    expect(s13).toContain(`${CALL} <resolved TRD path>`);
    expect(s13).toMatch(/carries the branch the work is on/);
    expect(s13).toContain('2. Switch to feature branch');
    expect(s13.indexOf(CALL)).toBeGreaterThan(s13.indexOf('2. Switch to feature branch'));
    // last action: the call sits in the last numbered item of the section
    expect(s13.slice(s13.indexOf(CALL))).not.toMatch(/ \d+\. /);
  });

  test('Step 2.1 runs the start script with --reset after deleting the state file', () => {
    expect(s21).toContain(`${CALL} <resolved TRD path> --reset`);
    expect(s21).toContain('Delete state file');
    expect(s21.indexOf('Delete state file')).toBeLessThan(s21.indexOf(CALL));
    expect(s21).toMatch(/stops the records ref from bringing the deleted file back/);
  });

  test('Step 1.2 item 3 excludes an all-pending, no-checkpoint start file', () => {
    expect(s12).toMatch(/nor one with every task `pending` and no checkpoint/);
    expect(s12).toMatch(/start file written by Step 1\.0, not work in progress/);
  });

  test('Step 2.3 treats an all-pending, no-checkpoint file as a fresh run', () => {
    expect(s23).toContain('A file with every task `pending` and no checkpoint is a fresh run.');
    expect(s23).toMatch(/start file Step 1\.0 wrote, not progress/);
    expect(s23).toMatch(/treat the run as fresh and let Step 3\.6 and Step 4\.1 carry on from it/);
  });

  test('Step 3.1b counts a fresh run as the start file, so the catch-up has nothing to read', () => {
    expect(s31b).toMatch(/a fresh run \(`implement\.json` is only the start file from Step 1\.0, every task `pending`/);
    expect(s31b).toMatch(/only creates the beads/);
  });

  test('Step 3.6 says a fresh run holds only the start file, and the file may be absent', () => {
    expect(s36).toMatch(/holds only Step 1\.0's start file: every task `pending`/);
    expect(s36).toMatch(/A bare `readFileSync` and write-back is still wrong here: the file may be absent \(Step 1\.0 reported an `error` or `closed`\)/);
  });
});
