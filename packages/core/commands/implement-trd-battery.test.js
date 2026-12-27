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
    // Whole sentences: "run that suite in full" also appears further down, in the re-gate rule.
    expect(gate).toContain(
      'When code changed but no test is selected for an integration or e2e suite, run that suite in full: an empty selection is never a pass.'
    );
    expect(gate).toContain('You cannot ask anyone: if you cannot tell what a change reaches, the scope is `full`.');
    expect(gate).toMatch(/which suites ran in full and which ran related, and why/);
    expect(gate).toContain(
      'Changed files are those in `git diff --name-only {last_checkpoint_commit_or_merge_base}` plus those in `git ls-files --others --exclude-standard` (this phase is not committed yet), without `.trd-state/`.'
    );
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
    expect(gate).toContain(
      "Run the tests in `<previous_failures>` plus the tests related to `changedSinceRun`, in place of the phase's changed files."
    );
    expect(gate).toContain('If it is null, the change cannot be read: run that suite in full.');
    expect(gate).toMatch(/Unit suites still run in full/);
    expect(gate).toContain('Leave the `<regate>` block out of a phase\'s first gate');
    expect(gate).toContain('On a re-gate, fill `<previous_failures>` before dispatching');
    expect(gate).toContain('If `lastRun` is null, use the rules above.');
  });

  test('a crashed or killed run is run again in full and is never green', () => {
    expect(gate).toContain(
      'If `lastRun` has status `fail` and no failing test ids (crashed or killed), run that suite in full, whatever `changedSinceRun` says.'
    );
    expect(battery).toContain(
      'Nor do you reuse a run with status `fail` and no failing test ids (crashed or killed): run it in full.'
    );
    expect(battery).toContain('So is a run with status `fail` and no failing test ids, though `compare` reads it as green.');
  });

  test('every recorded run says how much of the suite it ran, in the gate and in the battery', () => {
    expect(gate).toContain('`--scope full` only when the whole suite ran');
    expect(battery).toContain('Record each run with `--scope full` or `--scope related`');
  });

  test('wait method: Monitor through ToolSearch, short foreground waits on an exit-code file, no early answer', () => {
    expect(gate).toContain('run_in_background: true');
    expect(gate).toMatch(/ToolSearch.*select:Monitor/);
    expect(gate).toMatch(/exit-code file/);
    // Without the echo the file never appears and the agent waits for ever.
    expect(gate).toContain('`<suite command> > <log> 2>&1; echo $? > <exit file>`');
    expect(gate).toMatch(/foreground waits of at most 300 seconds/);
    expect(gate).toMatch(/Never give your final answer before the exit-code file exists/);
    expect(gate).toMatch(/test-baseline\.js background /);
    expect(gate).toMatch(/never run the suite in the foreground/);
  });

  test('wait method: each wait outlasts the Bash default timeout, and its files stay out of the tree', () => {
    expect(gate).toMatch(/`timeout` to 320000/);
    expect(gate).toMatch(/`mktemp -d`, never inside the repository/);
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
    expect(full).toMatch(/Skipped under `--chained` and on the `--resume --verify` path/);
    expect(full).toMatch(/§4\.4/);
    expect(full).toContain('--scope full');
  });

  // One numbered step of §7.1a, so a phrase another step also uses cannot satisfy it.
  const step = (n) => full.slice(full.indexOf(`${n}. **`), full.indexOf(`${n + 1}. **`));

  test('a full run of the same tree is reused', () => {
    expect(full).toMatch(/test-baseline\.js last /);
    expect(full).toMatch(/`changedSinceFull` is `\[\]`.*not run again/);
    expect(step(1)).toContain('the failures to judge are `lastFull.failures`');
  });

  test('otherwise the whole suite runs and is recorded as a full run', () => {
    expect(step(2)).toContain('run the whole suite');
    expect(step(2)).toContain('`--scope full`');
  });

  test('after a fix, the failing and related tests are rerun and recorded as related', () => {
    expect(step(4)).toContain(
      "rerun the failing tests plus the tests related to every file changed since that suite's last record (`changedSinceRun`), and record it with `--scope related`."
    );
  });

  test('the close check: what a recheck runs, when it is reused, and what blocks the close', () => {
    expect(closeStep).toContain('or `changedSinceFull` is null: run that suite in full.');
    expect(closeStep).toContain(
      'Run the new failures of the full run and of `lastRun` (a later recheck or fix run) plus the tests related to those files, and record it with `--scope related`.'
    );
    expect(closeStep).toContain(
      'A recheck this run already made by these rules on this same tree (`changedSinceRun` is `[]`) is reused.'
    );
    expect(closeStep).toContain('when `lastRun` crashed or was killed (status `fail`, no failing test ids)');
    expect(closeStep).toContain('Record every full run with `--scope full`.');
    expect(closeStep).toContain(
      'A new failure (`compare`), or a run with status `fail` and no failing test ids, means the record is red: the feature does not close.'
    );
  });

  test('a held-back close runs the full-suite check before the gate', () => {
    expect(contract('audit-build-close-deferred.md')).toContain(
      "first step 4's full-suite check. A red suite writes no close record"
    );
  });

  test('the files §9.0 commits after its recheck are not counted as changes, in the close check and §7.1a', () => {
    expect(closeStep).toMatch(/drop from `changedSinceRun` and `changedSinceFull` the files implement-trd §9\.0 commits after its recheck: `docs\/req-traceability\/<feature>-<date>\.md`, `docs\/reports\/<feature>-completion-<date>\.md` and `\.claude\/verification-notes\.md`\. A list left empty counts as `\[\]`/);
    expect(full).toMatch(/`changedSinceFull` is `\[\]` \(after the drop that `\.claude\/contracts\/audit-build-4-close\.md` makes\)/);
  });

  test('a red record on an unchanged tree reruns its failures, so a flaky one can clear', () => {
    for (const text of [full, closeStep]) {
      expect(text).toMatch(/rerun only its new failures.{0,40}`--scope related`/);
      expect(text).toMatch(/no failing ids to rerun, run the suite/);
    }
  });

  test('a suite that failed without naming a test is red, not green', () => {
    expect(full).toMatch(/status `fail` and no failing test ids \([^)]*\) is red/);
    expect(closeStep).toMatch(/status `fail` and no failing test ids, means the record is red/);
  });

  test('a crashed or killed run is rerun in full, even when files have changed since', () => {
    const fix = full.slice(full.indexOf('4. **Fix a new failure.**'), full.indexOf('5. **Record the figure.**'));
    expect(fix).toMatch(/crashed or was killed named no tests: rerun the whole suite instead, whatever changed, and record it with `--scope full`/);
    expect(closeStep).toMatch(/`lastFull` crashed or was killed \(status `fail`, no failing test ids\): run that suite in full, whatever `changedSinceFull` says/);
  });

  test('a deferred close skips the full-suite check, in both skip lists', () => {
    expect(closeStep).toMatch(/performed, only recorded\.\*\* The full-suite check, [^.]* do not run/);
    expect(contract('audit-build-defer-close.md')).toMatch(/the run skips the full-suite check,/);
  });

  test('a test that does not exist on the merge base is not excused', () => {
    expect(full).toMatch(/a test that does not exist there is new/);
  });

  test('a failure that also fails on the merge base joins the baseline', () => {
    expect(full).toMatch(/run it on the merge base/);
    expect(full).toMatch(/record-baseline [^`]*--append/);
    expect(full).toContain('--failures-file <ids>`, then compare again.');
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

  test('the coverage snippet runs: last checkpoint only, and no checkpoint is not a crash', () => {
    const fs = require('fs');
    const path = require('path');
    const { spawnSync } = require('child_process');
    const script = raw.slice(from).match(/node -e '\n([\s\S]*?)\n' "/)[1];
    const root = path.join(__dirname, '..', '..', '..');
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cov-'));
    const file = path.join(dir, 'implement.json');
    const write = (checkpoints) => {
      fs.writeFileSync(file, JSON.stringify({ tasks: {}, checkpoints }));
      const r = spawnSync('node', ['-e', script, file, '71.5'], { cwd: root, encoding: 'utf8' });
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      return JSON.parse(fs.readFileSync(file, 'utf8')).checkpoints;
    };
    const cov = { unit: 80, integration: null, reason: 'related run' };
    expect(write([{ coverage: cov }, { coverage: cov }])).toEqual([
      { coverage: cov },
      { coverage: { unit: 80, integration: 71.5, reason: null } },
    ]);
    expect(write([])).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('the close step refuses without a current green record and rechecks what changed since the full run', () => {
    expect(closeStep).toMatch(/check the full-suite record/);
    expect(closeStep).toMatch(/implement-trd §7\.1a/);
    expect(closeStep).toMatch(/whatever `ensemble\.sunstoneMetrics` says/);
    expect(closeStep).toMatch(/No full run on record.*run that suite in full/);
    expect(closeStep).toMatch(/`changedSinceFull`.*rerun-scope\.md/);
    expect(closeStep).toMatch(/does not close without a current green record/);
    expect(closeStep).toMatch(/`changedSinceFull` is `\[\]`: the record is current.*Run nothing when it is green/);
    expect(closeStep).toMatch(/Run the suite in full instead when the scope is `full`/);
    expect(closeStep).toMatch(/shared code, config, fixtures, a manifest or lockfile changed/);
    expect(closeStep).toMatch(/runner cannot narrow, or when code changed and no test is selected/);
    expect(closeStep).toMatch(/but fix nothing here/);
    expect(closeStep).toMatch(/A phase gate's or a fix's record is not such a recheck/);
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
