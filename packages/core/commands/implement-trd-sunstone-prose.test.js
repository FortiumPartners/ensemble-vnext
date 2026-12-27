'use strict';

/** Text and wiring checks for FIX-004: /implement-trd calls the Sunstone gate and report writer. */
const fs = require('fs');
const path = require('path');
const { commandText, commandFiles } = require('../../../test/helpers/command-text');

const root = path.join(__dirname, '..', '..', '..');
const raw = commandText('implement-trd');
const s51 = raw.slice(raw.indexOf('### 5.1 Git Checkpoint'), raw.indexOf('### 5.2')).replace(/\s+/g, ' ');
const s52 = raw.slice(raw.indexOf('### 5.2 Update State'), raw.indexOf('### 5.3')).replace(/\s+/g, ' ');
const s90 = raw.slice(raw.indexOf('### 9.0 Final push'), raw.indexOf('**The held-back close.**')).replace(/\s+/g, ' ');

describe('implement-trd Sunstone wiring (FIX-004)', () => {
  test('the off-path commit line is unchanged', () => {
    expect(raw).toContain('git commit -m "chore(phase {N}): checkpoint (battery {green|red|skipped}; verify-app {status})"');
  });

  test('5.1 names the gate and the rule that only enabled true with a non-null commit changes the message', () => {
    expect(s51).toContain('sunstone-reqs.js gate');
    expect(s51).toMatch(/only `enabled: true` with a non-null `commit` changes the message/i);
  });

  test('5.2 passes the quality gate line to checkpoint', () => {
    expect(s52).toContain('qualityGate');
  });

  test('9.0 writes the reports with --run-tests and --suite-result before the push', () => {
    expect(s90).toContain('sunstone-reqs.js write');
    expect(s90).toContain('--run-tests');
    expect(s90).toContain('--suite-result');
    expect(s90.indexOf('sunstone-reqs.js write')).toBeLessThan(s90.indexOf('git push -u origin'));
    expect(s90).toMatch(/never a `\.trd-state\/` path/);
    expect(s90).toMatch(/bring the full-suite record up to date/);
    expect(s90).toContain('git commit -m "docs(<feature>): requirement traceability and completion reports"');
  });

  test('9.0 writes only when the setting is on, not chained, and the held-back close will be attempted', () => {
    expect(s90).toMatch(/only with `ensemble\.sunstoneMetrics` on, not under `--chained`/);
    expect(s90).toMatch(/only when the held-back close below will be attempted/);
    expect(s90).toContain('`audit.return` is `passed, close deferred`');
    expect(s90.indexOf('only when the held-back close below will be attempted')).toBeLessThan(s90.indexOf('sunstone-reqs.js write'));
  });

  test('9.0 reads --suite-result from the full-suite record after bringing it up to date, and a failure never changes the close', () => {
    expect(s90).toMatch(/`--suite-result` comes from the full-suite record: bring the full-suite record up to date first, then read it/);
    expect(s90).not.toMatch(/as §7\.1a says/);
    expect(s90).toMatch(/Recheck what changed since it as step 4 of `\.claude\/contracts\/audit-build-4-close\.md` says; run nothing that is current/);
    expect(s90).toMatch(/The close step reuses this check/);
    expect(s90).not.toMatch(/resolved once more/);
    expect(s90).toMatch(/`PASS` when green .* `FAIL` when red, `NONE` \(and nothing run\) when no battery resolves/);
    expect(s90).toMatch(/A failed `write` or commit is one ISSUES line and never changes the close or the banner/);
    expect(s90).toMatch(/Reports go before the push/);
    expect(s90.indexOf('git commit -m "docs(<feature>)')).toBeLessThan(s90.indexOf('git push -u origin'));
  });

  test('the .claude copies are byte-identical to packages/core', () => {
    const same = (a, b) => expect(fs.readFileSync(path.join(root, a)).equals(fs.readFileSync(path.join(root, b)))).toBe(true);
    expect(commandFiles('implement-trd', { tree: 'claude' }).map((f) => fs.readFileSync(f, 'utf8'))).toEqual(commandFiles('implement-trd').map((f) => fs.readFileSync(f, 'utf8')));
    same('.claude/lib/sunstone-reqs.js', 'packages/core/lib/sunstone-reqs.js');
  });

  test('packages/full/lib/sunstone-reqs.js is a symlink to the core file', () => {
    const p = path.join(root, 'packages/full/lib/sunstone-reqs.js');
    expect(fs.lstatSync(p).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(p)).toBe('../../core/lib/sunstone-reqs.js');
  });
});
