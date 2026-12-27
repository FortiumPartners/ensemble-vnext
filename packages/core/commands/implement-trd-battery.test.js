'use strict';

/** Text checks for issue #156: the phase-gate battery is not run twice and does not lose long runs. */
const { commandText } = require('../../../test/helpers/command-text');

const raw = commandText('implement-trd');
const flat = raw.replace(/\s+/g, ' ');
const start = raw.indexOf('**Run the deterministic phase-gate battery**');
const end = raw.indexOf('## Step 5');
const battery = raw.slice(start, end).replace(/\s+/g, ' ');
const gateStart = raw.indexOf('**`verifyPrompt`**');
const gateEnd = raw.indexOf('`{last_checkpoint_commit_or_merge_base}` is');
const gate = raw.slice(gateStart, gateEnd).replace(/\s+/g, ' ');

describe('implement-trd phase-gate battery (issue #156)', () => {
  test('the battery section is found', () => {
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    // A missing marker would widen `gate` to most of the command.
    expect(gateStart).toBeGreaterThan(0);
    expect(gateEnd).toBeGreaterThan(gateStart);
  });

  test('reuse: a suite that already ran on this tree is not run again, and the banner says so', () => {
    expect(battery).toMatch(/test-baseline\.js reuse/);
    expect(battery).toMatch(/not run again/i);
    expect(battery).toMatch(/same commit, no edit since/);
  });

  test('narrowing: integration and e2e run the related tests, full when shared code changed', () => {
    expect(battery).toMatch(/related/i);
    expect(battery).toContain('--findRelatedTests');
    expect(battery).toContain('vitest related');
    expect(battery).toMatch(/shared code changed/);
    expect(battery).toMatch(/rerun-scope choice above was `full`/);
  });

  test('long suites run with run_in_background, a timeout above their runtime, and Monitor', () => {
    expect(battery).toContain('run_in_background: true');
    expect(battery).toMatch(/timeout` above its runtime/);
    expect(battery).toContain('Monitor');
    expect(battery).toMatch(/last recorded duration/);
    expect(battery).toMatch(/integration or e2e/);
  });

  test('baseline: captured once per feature on the merge base in a worktree, in the run records', () => {
    expect(battery).toMatch(/baseline/i);
    expect(battery).toContain('git worktree add --detach');
    expect(battery).toContain('git merge-base');
    expect(battery).toContain('record-baseline');
    expect(battery).toMatch(/already failing on <base branch>/);
    expect(battery).toMatch(/records ref.*never in a commit of its own/);
  });

  test('a new failure still fails the gate; a baseline-only failure is not red', () => {
    expect(battery).toMatch(/Red means a new failure/);
    expect(battery).toMatch(/`newFailures`/);
    expect(battery).toMatch(/do not retry the phase for them/);
  });

  test('the verify-app gate prompt records its tree, receives the baseline and runs long suites in the background', () => {
    expect(gate).toContain('test-baseline.js record-run');
    expect(gate).toContain('<baseline');
    expect(gate).toContain('run_in_background');
    expect(gate).toMatch(/already failing on/);
  });

  test('the gate no longer orders the full suite', () => {
    expect(flat).not.toContain('Run the full test suite against files changed since the last checkpoint');
  });

  test('gate scope: unit full, integration and e2e related, full on the triggers, and it says which and why', () => {
    expect(gate).toMatch(/Unit suites: run in full/);
    expect(gate).toMatch(/Integration and e2e suites: run only the tests related to/);
    expect(gate).toMatch(/shared code, config, fixtures, a package manifest or lockfile/);
    expect(gate).toMatch(/rerun scope is `full`/);
    expect(gate).toMatch(/runner cannot narrow/);
    expect(gate).toMatch(/code changed but no test is selected.*run that suite in full/);
    expect(gate).toMatch(/empty selection is never a pass/);
    expect(gate).toMatch(/which suites ran in full and which ran related, and why/);
    expect(gate).toContain('git ls-files --others --exclude-standard');
    expect(gate).toContain('.claude/contracts/rerun-scope.md');
  });

  test('gate records the scope, and a related run reports null integration coverage with a reason', () => {
    expect(gate).toContain('--scope <full|related>');
    expect(gate).toMatch(/related integration run.*`integration` coverage as null with a reason/);
  });

  test('a re-gate reruns the previous failures and what changed since that gate', () => {
    expect(gate).toContain('<regate>');
    expect(gate).toMatch(/<previous_failures>.*lastRun\.failures/);
    expect(gate).toMatch(/test-baseline\.js last /);
    expect(gate).toContain('changedSinceRun');
    expect(gate).toMatch(/before you run that suite/);
    expect(gate).toMatch(/null.*run that suite in full/);
  });

  test('wait method: Monitor through ToolSearch, short foreground waits on an exit-code file, no early answer', () => {
    expect(gate).toContain('run_in_background: true');
    expect(gate).toMatch(/ToolSearch.*select:Monitor/);
    expect(gate).toMatch(/exit-code file/);
    expect(gate).toMatch(/foreground waits of at most 300 seconds/);
    expect(gate).toMatch(/Never give your final answer before the exit-code file exists/);
  });

  test('reuse: a related run does not stand in for a full one', () => {
    expect(battery).toMatch(/`run\.scope` is `related`.*chosen scope is `full`.*not reuse/i);
  });

  test('rerun-scope.md says the gate agent follows it, and is its one exception to asking', () => {
    const rr = require('fs').readFileSync(require('path').join(__dirname, '..', 'contracts', 'rerun-scope.md'), 'utf8').replace(/\s+/g, ' ');
    expect(rr).toMatch(/phase gate agent follows this contract/);
    expect(rr).toMatch(/Exception: the phase gate agent.*cannot ask.*`full`.*reason/);
  });

  test('the rerun-scope step no longer defers the double run to a later issue', () => {
    expect(flat).not.toMatch(/Making the battery itself stop running twice is issue #156/);
  });
});

describe('full-suite run (§7.1a), the close check and the refused close', () => {
  const squash = (t) => t.replace(/\s+/g, ' ');
  const contract = (f) => squash(require('fs').readFileSync(require('path').join(__dirname, '..', 'contracts', f), 'utf8'));
  const from = raw.indexOf('### 7.1a ');
  const full = squash(raw.slice(from, raw.indexOf('### 7.2 ', from)));
  const closeStep = contract('audit-build-4-close.md');

  test('§7.1a exists, is in the step table and sits before the code review', () => {
    expect(from).toBeGreaterThan(0);
    expect(from).toBeLessThan(raw.indexOf('### 7.2 '));
    expect(raw).toMatch(/\| Step 7: §7\.1a, §7\.2, §7\.3 \|/);
  });

  test('every suite runs in full after the last phase, whatever the settings', () => {
    expect(full).toMatch(/after the last phase and before the code review/);
    expect(full).toMatch(/every resolved suite runs in full/);
    expect(full).toMatch(/whatever `ensemble\.sunstoneMetrics` says, and under `--no-verify`/);
    expect(full).toMatch(/Skipped under `--chained`/);
    expect(full).toMatch(/§4\.4/);
    expect(full).toContain('--scope full');
  });

  test('a full run of the same tree is reused', () => {
    expect(full).toMatch(/test-baseline\.js last /);
    expect(full).toMatch(/`changedSinceFull` is `\[\]`.*not run again/);
  });

  test('a failure that also fails on the merge base joins the baseline', () => {
    expect(full).toMatch(/run it on the merge base/);
    expect(full).toMatch(/record-baseline [^`]*--append/);
  });

  test('a new failure is fixed by app-debugger, committed by pathspec, or the run ends STUCK', () => {
    expect(full).toMatch(/app-debugger/);
    expect(full).toMatch(/at most 3 attempts/);
    expect(full).toContain('--scope related');
    expect(full).toContain('git commit -m "fix(<feature>): full-suite failures" -- <paths>');
    expect(full).toMatch(/Never `git add -A`/);
    expect(full).toContain('COMMAND STUCK');
  });

  test('the full run writes integration coverage to the last checkpoint', () => {
    expect(full).toMatch(/integration coverage.*last checkpoint/);
    expect(full).toContain('s.checkpoints[s.checkpoints.length - 1]');
  });

  test('the close step refuses without a current green record and rechecks what changed since the full run', () => {
    expect(closeStep).toMatch(/check the full-suite record/);
    expect(closeStep).toMatch(/implement-trd §7\.1a/);
    expect(closeStep).toMatch(/whatever `ensemble\.sunstoneMetrics` says/);
    expect(closeStep).toMatch(/No full run on record.*run that suite in full/);
    expect(closeStep).toMatch(/`changedSinceFull`.*rerun-scope\.md/);
    expect(closeStep).toMatch(/does not close without a current green record/);
    expect(closeStep).toContain('RETURN → STUCK: close refused: full suite red:');
    expect(closeStep).toContain('fix the named tests, commit, `/audit-build <trd>`');
  });

  test.each(['implement-trd-9-completion.md', 'verify-build-readout.md', 'audit-build-close-deferred.md'])(
    '%s gives a red suite its own Next',
    (f) => {
      expect(contract(f)).toMatch(/full suite red/);
      expect(contract(f)).toContain('fix the named tests, commit, `/audit-build <trd>`');
    }
  );
});
