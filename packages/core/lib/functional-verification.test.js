'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const {
  checkEvidence,
  mustPassCoverage,
  offHostDeclarations,
  offHostDeclarationsFromFiles,
  offHostProven,
  decideNext,
  decideSetup,
  renderReport,
  recordNonBlockingFollowups,
  readStopRule,
  decideFixRound,
  renderFixSummary,
  isVerificationUnfilled,
  missingVerificationSections,
  readCoverageFloor,
  readBlockingPolicy,
  recommendCoverageFloor,
  readNeverUnattended,
  isEmbeddableImagePath,
  reportPublishPlan,
  CAUSES,
  KINDS,
  KIND_BY_CAUSE,
  KIND_LABEL,
  kindOf,
  DEFAULT_CAP,
  COVERAGE_FLOOR,
  LOCATOR_SCAN_BYTES,
  readFullDeploy,
  readMinifiedEnvironments,
  preclassifyNotCheckable,
  BUILD_TOKEN,
  reproofRetrySet,
  mergeReproofRetry,
} = require('./functional-verification');

const MODULE_PATH = path.join(__dirname, 'functional-verification.js');

// ---------------------------------------------------------------------------
// checkEvidence
// ---------------------------------------------------------------------------

// ABFV-B004 (§3.5): the satisfied non-sweep Next names both branches the readouts take.
const SATISFIED_NEXT =
  '**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`';

describe('checkEvidence', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('no-artifact — claim carries null artifact', () => {
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact: null }], 0);
    expect(verdict).toEqual({
      criterion: 'FS-1',
      tier1: 'fail',
      artifact: null,
      bytes: null,
      mtimeSec: null,
      failure: 'no-artifact',
    });
  });

  test('missing — path does not exist', () => {
    const artifact = path.join(tmpDir, 'does-not-exist.txt');
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact }], 0);
    expect(verdict).toMatchObject({
      criterion: 'FS-1',
      tier1: 'fail',
      artifact,
      bytes: null,
      mtimeSec: null,
      failure: 'missing',
    });
  });

  test('empty — exists with zero bytes', () => {
    const artifact = path.join(tmpDir, 'empty.txt');
    fs.writeFileSync(artifact, '');
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact }], 0);
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('empty');
    expect(verdict.bytes).toBe(0);
  });

  test('stale — mtime not strictly greater than sinceSec', () => {
    const artifact = path.join(tmpDir, 'stale.txt');
    fs.writeFileSync(artifact, 'evidence');
    const stat = fs.statSync(artifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);
    // sinceSec == mtimeSec: "not strictly greater than" must fail.
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact }], mtimeSec);
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('stale');
  });

  // The --verify --resume composition (TRD §3.2, §3.7 step 2). That path skips the
  // phase loop, so HEAD dates from the PRIOR run and the prior run's leftover evidence -- at
  // the same paths under .trd-state/<feature>/evidence/ -- all postdates it. Under a HEAD-only
  // floor every one of those cleared the gate having proved nothing about the current run.
  // Both halves are asserted: the artifact must PASS the old floor (or this test proves
  // nothing) and FAIL the floor as specified.
  test("stale — a prior run's artifact postdates HEAD but predates this run's loop start", () => {
    const artifact = path.join(tmpDir, 'prior-run-evidence.txt');
    fs.writeFileSync(artifact, 'evidence from the run before this one');

    const headSec = 1_700_000_000; // HEAD, dating from the prior run
    const artifactSec = headSec + 60; // the prior run wrote this AFTER that commit
    const loopStartSec = headSec + 3600; // this resumed run's loop starts an hour later
    fs.utimesSync(artifact, new Date(artifactSec * 1000), new Date(artifactSec * 1000));

    // The old floor: HEAD's commit time alone. The stale artifact sailed through.
    const [underHeadOnly] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'evidence' }],
      headSec
    );
    expect(underHeadOnly.tier1).toBe('pass');

    // The floor as specified: max(HEAD commit time, loop start time).
    const sinceSec = Math.max(headSec, loopStartSec);
    expect(sinceSec).toBe(loopStartSec);
    const [underMaxFloor] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'evidence' }],
      sinceSec
    );
    expect(underMaxFloor.tier1).toBe('fail');
    expect(underMaxFloor.failure).toBe('stale');
  });

  // The max() is not redundant: a commit authored on a machine with a skewed clock can carry a
  // timestamp ahead of local now, and the floor must not fall below HEAD when it does. Without
  // this the line reads as "max of two things where one always wins" and gets simplified away.
  test('the floor takes HEAD when a skewed-clock commit postdates the loop start', () => {
    const artifact = path.join(tmpDir, 'evidence.txt');
    fs.writeFileSync(artifact, 'evidence');

    const loopStartSec = 1_700_000_000;
    const headSec = loopStartSec + 3600; // commit timestamp ahead of local now
    const artifactSec = loopStartSec + 60; // after the loop started, before HEAD's stamp
    fs.utimesSync(artifact, new Date(artifactSec * 1000), new Date(artifactSec * 1000));

    const sinceSec = Math.max(headSec, loopStartSec);
    expect(sinceSec).toBe(headSec);
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact }], sinceSec);
    expect(verdict.failure).toBe('stale');
  });

  // CHARACTERIZATION of the half the per-run floor does NOT close (TRD `## Could Not Verify`):
  // it is per-RUN, so iteration 1's artifact still clears it when iteration 3 is judged. Pinned
  // so the remaining gap stays visible rather than being rediscovered.
  test('KNOWN GAP: an earlier iteration\'s artifact still clears the per-run floor', () => {
    const artifact = path.join(tmpDir, 'iteration-1-evidence.txt');
    fs.writeFileSync(artifact, 'produced by iteration 1');

    const loopStartSec = 1_700_000_000;
    const artifactSec = loopStartSec + 30; // iteration 1 wrote it; iteration 3 is judging now
    fs.utimesSync(artifact, new Date(artifactSec * 1000), new Date(artifactSec * 1000));

    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'iteration 1' }],
      loopStartSec
    );
    expect(verdict.tier1).toBe('pass');
  });

  test('pass — exists, non-empty, strictly newer than sinceSec, locator found', () => {
    const artifact = path.join(tmpDir, 'fresh.txt');
    fs.writeFileSync(artifact, 'evidence');
    const stat = fs.statSync(artifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'evidence' }],
      mtimeSec - 3600
    );
    expect(verdict).toMatchObject({
      criterion: 'FS-1',
      tier1: 'pass',
      artifact,
      bytes: 8,
      locator: 'evidence',
    });
    expect(verdict.failure).toBeUndefined();
  });

  test('a directory is not an artifact — non-empty and fresh, but nothing to read', () => {
    // A directory satisfies every byte/mtime condition (statSync reports a non-zero size and
    // a current mtime) while containing no evidence a judge could read. Passing tier 1 here
    // is a vacuous pass: the deterministic gate, the one thing an agent cannot set, waves
    // through a claim whose "artifact" is the evidence directory itself.
    const dir = path.join(tmpDir, 'evidence-dir');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'inner.txt'), 'x');
    const mtimeSec = Math.floor(fs.statSync(dir).mtimeMs / 1000);
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact: dir, locator: 'x' }],
      mtimeSec - 3600
    );
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('not-a-file');
  });

  test('a symlink to a valid artifact still passes — statSync follows it to a real file', () => {
    const target = path.join(tmpDir, 'real.txt');
    fs.writeFileSync(target, 'evidence');
    const link = path.join(tmpDir, 'link.txt');
    fs.symlinkSync(target, link);
    const mtimeSec = Math.floor(fs.statSync(link).mtimeMs / 1000);
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact: link, locator: 'evidence' }],
      mtimeSec - 3600
    );
    expect(verdict.tier1).toBe('pass');
  });

  test('maps multiple claims independently, preserving order', () => {
    const passArtifact = path.join(tmpDir, 'pass.txt');
    fs.writeFileSync(passArtifact, 'x');
    const stat = fs.statSync(passArtifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);

    const claims = [
      { criterion: 'FS-1', artifact: null },
      { criterion: 'FS-2', artifact: passArtifact, locator: 'x' },
      { criterion: 'FS-3', artifact: path.join(tmpDir, 'missing.txt') },
    ];
    const verdicts = checkEvidence(claims, mtimeSec - 10);
    expect(verdicts.map((v) => v.criterion)).toEqual(['FS-1', 'FS-2', 'FS-3']);
    expect(verdicts[0].failure).toBe('no-artifact');
    expect(verdicts[1].tier1).toBe('pass');
    expect(verdicts[2].failure).toBe('missing');
  });

  // ---------------------------------------------------------------------------
  // the locator check (D6, VCON-B001) — appended last, after the five existing failure modes
  // ---------------------------------------------------------------------------

  test('no-locator — artifact clears every existing check but no locator was supplied', () => {
    const artifact = path.join(tmpDir, 'no-locator.txt');
    fs.writeFileSync(artifact, 'some content');
    const mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact }], mtimeSec - 3600);
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('no-locator');
  });

  test('no-locator — a whitespace-only locator counts as absent, not as a match', () => {
    const artifact = path.join(tmpDir, 'ws-locator.txt');
    fs.writeFileSync(artifact, 'some content');
    const mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact, locator: ' ' }], mtimeSec - 3600);
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('no-locator');
  });

  test('locator-not-found — artifact exists and is fresh, but does not contain the locator', () => {
    const artifact = path.join(tmpDir, 'wrong-content.txt');
    fs.writeFileSync(artifact, 'some content');
    const mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'not present here' }],
      mtimeSec - 3600
    );
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('locator-not-found');
    expect(verdict.truncated).toBeFalsy();
  });

  test('locator-not-found carries truncated: true when the scan hits LOCATOR_SCAN_BYTES', () => {
    const artifact = path.join(tmpDir, 'huge.txt');
    // One byte past the cap, and the locator is placed in the very last byte -- past where
    // the scan stops -- so this proves both that the cap is honoured and that missing it
    // there (not merely being large) is what produces the failure.
    const body = Buffer.alloc(LOCATOR_SCAN_BYTES + 1, 'a');
    body.write('ZZZ', LOCATOR_SCAN_BYTES - 2);
    fs.writeFileSync(artifact, body);
    const mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact, locator: 'ZZZ' }],
      mtimeSec - 3600
    );
    expect(verdict.tier1).toBe('fail');
    expect(verdict.failure).toBe('locator-not-found');
    expect(verdict.truncated).toBe(true);
  });

  test('one artifact, two criteria, two different locators — one passes, one fails not-found', () => {
    const artifact = path.join(tmpDir, 'shared.txt');
    fs.writeFileSync(artifact, 'the quick brown fox');
    const mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
    const claims = [
      { criterion: 'FS-1', artifact, locator: 'quick brown' },
      { criterion: 'FS-2', artifact, locator: 'slow red' },
    ];
    const [passVerdict, failVerdict] = checkEvidence(claims, mtimeSec - 3600);
    expect(passVerdict.tier1).toBe('pass');
    expect(failVerdict.tier1).toBe('fail');
    expect(failVerdict.failure).toBe('locator-not-found');
  });

  test('judgeOnly short-circuits to tier1: "skipped" with no failure, before any stat', () => {
    const [verdict] = checkEvidence(
      [{ criterion: 'FS-1', artifact: path.join(tmpDir, 'does-not-exist.txt'), judgeOnly: true }],
      0
    );
    expect(verdict.tier1).toBe('skipped');
    expect(verdict.failure).toBeUndefined();
  });

  test('judgeOnly with no artifact at all still skips rather than failing no-artifact', () => {
    const [verdict] = checkEvidence([{ criterion: 'FS-1', artifact: null, judgeOnly: true }], 0);
    expect(verdict).toEqual({
      criterion: 'FS-1',
      tier1: 'skipped',
      artifact: null,
      bytes: null,
      mtimeSec: null,
    });
  });

  describe('reuse by content hash of covers', () => {
    const crypto = require('crypto');
    const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
    let artifact;
    let src;
    let mtimeSec;
    let covers;

    beforeEach(() => {
      artifact = path.join(tmpDir, 'old.txt');
      src = path.join(tmpDir, 'src.js');
      fs.writeFileSync(artifact, 'saw: Welcome back');
      fs.writeFileSync(src, 'v1');
      mtimeSec = Math.floor(fs.statSync(artifact).mtimeMs / 1000);
      covers = [{ path: src, sha256: sha('v1') }];
    });

    const run = (extra = {}, since = mtimeSec + 100) =>
      checkEvidence([{ criterion: 'FS-1', artifact, locator: 'Welcome back', covers, ...extra }], since)[0];

    test('old artifact, unchanged covered file: pass with reused', () => {
      const v = run();
      expect(v.tier1).toBe('pass');
      expect(v.reused).toBe(true);
    });

    test('covered file edited: stale; restored to old bytes: pass again', () => {
      fs.writeFileSync(src, 'v2');
      expect(run()).toMatchObject({ tier1: 'fail', failure: 'stale' });
      fs.writeFileSync(src, 'v1');
      expect(run()).toMatchObject({ tier1: 'pass', reused: true });
    });

    test('empty, relative, missing, directory or malformed covers: stale', () => {
      for (const bad of [
        [],
        [{ path: 'src.js', sha256: sha('v1') }],
        [{ path: path.join(tmpDir, 'gone.js'), sha256: sha('v1') }],
        [{ path: tmpDir, sha256: sha('v1') }],
        [{ path: src }],
        'nope',
      ]) {
        expect(run({ covers: bad })).toMatchObject({ tier1: 'fail', failure: 'stale' });
      }
    });

    test('no covers on an old artifact: stale as before', () => {
      expect(run({ covers: undefined })).toMatchObject({ failure: 'stale' });
    });

    test('locator gate still runs on a reused artifact', () => {
      expect(run({ locator: 'absent' })).toMatchObject({ failure: 'locator-not-found' });
      expect(run({ locator: undefined })).toMatchObject({ failure: 'no-locator' });
    });

    test('fresh artifact passes with no covers and is not marked reused', () => {
      const v = run({ covers: undefined }, mtimeSec - 10);
      expect(v.tier1).toBe('pass');
      expect(v.reused).toBeUndefined();
    });

    test('judge-only: reports stale true when covered file edited, skipped regardless', () => {
      fs.writeFileSync(src, 'v2');
      expect(run({ judgeOnly: true })).toMatchObject({ tier1: 'skipped', stale: true });
    });

    test('judge-only: unchanged covers reports reused, not stale; fresh reports stale false', () => {
      expect(run({ judgeOnly: true })).toMatchObject({ tier1: 'skipped', stale: false, reused: true });
      expect(run({ judgeOnly: true, covers: undefined }, mtimeSec - 10)).toMatchObject({
        tier1: 'skipped',
        stale: false,
      });
    });
  });

  test('LOCATOR_SCAN_BYTES is 2,000,000', () => {
    expect(LOCATOR_SCAN_BYTES).toBe(2_000_000);
  });
});

// ---------------------------------------------------------------------------
// decideNext
// ---------------------------------------------------------------------------

describe('decideNext', () => {
  test('exit-unbuilt wins even with a non-empty gaps set (branch order, D14)', () => {
    const result = decideNext({
      iteration: 1,
      gaps: ['FS-2'],
      unbuilt: ['FS-1'],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(result.action).toBe('exit-unbuilt');
  });

  test('one unbuilt criterion with no other gaps exits unbuilt, not satisfied', () => {
    // The careful note this task is built around: unbuilt is checked BEFORE
    // gaps.length === 0, so this must not resolve to exit-satisfied.
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: ['FS-1'],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(result.action).toBe('exit-unbuilt');
  });

  test('exit-satisfied when no gaps and nothing unbuilt', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-1'],
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('exit-stalled when previousGaps is non-null and nothing closed', () => {
    const result = decideNext({
      iteration: 2,
      gaps: ['FS-1', 'FS-2'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(result.action).toBe('exit-stalled');
    expect(result.closed).toEqual([]);
  });

  test('previousGaps === null on the first iteration never triggers stalled', () => {
    // Even though closed.length === 0 trivially (nothing to close), the stall rule
    // requires previousGaps to be non-null (i.e. not a fresh run).
    const result = decideNext({
      iteration: 1,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(result.action).toBe('remediate');
    expect(result.closed).toEqual([]);
  });

  test('previousGaps === [] never triggers stalled — no gap existed to close', () => {
    // Reachable from a resume: verify-functional.js seeds previousGaps by filtering the resume
    // snapshot for `not_met`, so a snapshot in which nothing was not_met (a prior run that
    // exited satisfied or unbuilt) yields [] rather than null. Treating that as a stall
    // reports "remediation is not converging" on an iteration where no remediation ran, and
    // exits before the Debug stage is ever dispatched.
    const result = decideNext({
      iteration: 2,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: [],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      cap: 3,
    });
    expect(result.action).toBe('remediate');
  });

  test('exit-stuck when iteration reaches the cap with gaps still open', () => {
    const result = decideNext({
      iteration: 3,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      cap: 3,
    });
    // closed = ['FS-2'] so it does not fall into stalled; it reaches the cap instead.
    expect(result.closed).toEqual(['FS-2']);
    expect(result.action).toBe('exit-stuck');
  });

  test('remediate when gaps remain, some closed, cap not reached', () => {
    const result = decideNext({
      iteration: 2,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      cap: 3,
    });
    expect(result.closed).toEqual(['FS-2']);
    expect(result.action).toBe('remediate');
  });

  test('honours args.cap rather than only the module default', () => {
    // cap of 1 forces exit-stuck on iteration 1 instead of remediate.
    const result = decideNext({
      iteration: 1,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      cap: 1,
    });
    expect(result.action).toBe('exit-stuck');
  });

  test('default cap is 3 when args.cap is omitted', () => {
    expect(DEFAULT_CAP).toBe(3);
    const remediateResult = decideNext({
      iteration: 2,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(remediateResult.action).toBe('remediate');

    const stuckResult = decideNext({
      iteration: 3,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });
    expect(stuckResult.action).toBe('exit-stuck');
  });

  test('every result includes a non-empty reason string', () => {
    for (const input of [
      { iteration: 1, gaps: [], unbuilt: ['FS-1'], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] },
      { iteration: 1, gaps: [], unbuilt: [], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] },
      { iteration: 2, gaps: ['FS-1'], unbuilt: [], previousGaps: ['FS-1'], met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] },
      { iteration: 3, gaps: ['FS-1'], unbuilt: [], previousGaps: [], met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] },
      { iteration: 1, gaps: ['FS-1'], unbuilt: [], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] },
    ]) {
      const result = decideNext(input);
      expect(typeof result.reason).toBe('string');
      expect(result.reason.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// decideNext — the coverage re-label (D8, D9, VCON-B002)
// ---------------------------------------------------------------------------

describe('decideNext: the blocking policy', () => {
  const input = (over) => ({
    iteration: 3,
    gaps: ['FS-2'],
    unbuilt: [],
    previousGaps: null,
    mustPass: ['FS-1'],
    refreshFailed: false,
    settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
    mustPassUncovered: [],
    met: ['FS-1'],
    ...over,
  });

  test('no blocking key: a non-must-pass gap at the cap stays exit-stuck, with no nonBlocking key', () => {
    const result = decideNext(input({}));
    expect(result.action).toBe('exit-stuck');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("blocking 'all': unchanged, exit-stuck and no nonBlocking key", () => {
    const result = decideNext(input({ blocking: 'all' }));
    expect(result.action).toBe('exit-stuck');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("'must-pass' with only non-must-pass gaps at the cap: exit-satisfied, nonBlocking lists them", () => {
    const result = decideNext(input({ blocking: 'must-pass', gaps: ['FS-2', 'FS-3'] }));
    expect(result.action).toBe('exit-satisfied');
    expect(result.nonBlocking).toEqual(['FS-2', 'FS-3']);
    expect(result.reason).toContain('FS-2');
    expect(result.reason).toContain('must-pass-only');
  });

  test("'must-pass' at a stall: exit-satisfied", () => {
    const result = decideNext(input({ blocking: 'must-pass', iteration: 2, previousGaps: ['FS-2'] }));
    expect(result.action).toBe('exit-satisfied');
    expect(result.nonBlocking).toEqual(['FS-2']);
  });

  test("'must-pass' with a must-pass id among the gaps: exit-stuck unchanged", () => {
    const result = decideNext(input({ blocking: 'must-pass', gaps: ['FS-1', 'FS-2'], met: [] }));
    expect(result.action).toBe('exit-stuck');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("'must-pass' with a must-pass id among the gaps at a stall: exit-stalled unchanged", () => {
    const result = decideNext(input({
      blocking: 'must-pass', iteration: 2, gaps: ['FS-1', 'FS-2'], previousGaps: ['FS-1', 'FS-2'], met: [],
    }));
    expect(result.action).toBe('exit-stalled');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("'must-pass' before the cap with gaps open: remediate, never converted mid-loop", () => {
    const result = decideNext(input({ blocking: 'must-pass', iteration: 1 }));
    expect(result.action).toBe('remediate');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("'must-pass' with an unbuilt criterion: exit-unbuilt", () => {
    const result = decideNext(input({ blocking: 'must-pass', unbuilt: ['FS-3'] }));
    expect(result.action).toBe('exit-unbuilt');
  });

  test("'must-pass' with no must-pass criterion: inert, exit-stuck", () => {
    const result = decideNext(input({ blocking: 'must-pass', mustPass: [] }));
    expect(result.action).toBe('exit-stuck');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test("'must-pass' does not convert a setup-failure exit", () => {
    const result = decideNext(input({ blocking: 'must-pass', refreshFailed: true }));
    expect(result.action).toBe('exit-setup-failure');
  });

  test('a converted exit below the coverage floor is re-labelled exit-insufficient-coverage', () => {
    const result = decideNext(input({ blocking: 'must-pass', total: 10, coverageFloor: 0.5 }));
    expect(result.action).toBe('exit-insufficient-coverage');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test('a converted exit with a must-pass criterion not verifiable is exit-must-pass-unproven', () => {
    const result = decideNext(input({ blocking: 'must-pass', met: [] }));
    expect(result.action).toBe('exit-must-pass-unproven');
    expect(result).not.toHaveProperty('nonBlocking');
  });

  test('an unknown blocking value throws, naming it', () => {
    expect(() => decideNext(input({ blocking: 'some' }))).toThrow(/blocking.*"some"/);
  });
});

describe('decideNext: the coverage re-label', () => {
  test('an explicit floor re-labels exit-satisfied when the proven ratio is below it (OQ-7)', () => {
    // A zero-gap iteration that would otherwise be exit-satisfied -- the case OQ-7 asked about
    // by name: a run resolving mostly not_verifiable has no gaps and no unbuilt, so it reaches
    // the satisfied branch at near-zero coverage.
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-1'],
      total: 10,
      coverageFloor: 0.5,
    });
    expect(result.action).toBe('exit-insufficient-coverage');
    expect(result.reason).toMatch(/1\/10/);
    // D19: the floor renders as a percentage ("50%"), not the bare fraction ("0.5") it used to.
    expect(result.reason).toMatch(/50%/);
    expect(result.reason).toContain('%');
  });

  test('an explicit floor re-labels exit-stalled', () => {
    const result = decideNext({
      iteration: 2,
      gaps: ['FS-1', 'FS-2'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-3'],
      total: 10,
      coverageFloor: 0.9,
    });
    expect(result.action).toBe('exit-insufficient-coverage');
  });

  test('an explicit floor re-labels exit-stuck', () => {
    const result = decideNext({
      iteration: 3,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: ['FS-1', 'FS-2'],
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-3'],
      total: 10,
      coverageFloor: 0.9,
      cap: 3,
    });
    expect(result.action).toBe('exit-insufficient-coverage');
  });

  test('a remediate action is never re-labelled, at any floor', () => {
    const result = decideNext({
      iteration: 1,
      gaps: ['FS-1'],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      total: 10,
      coverageFloor: 1, // the highest possible floor -- if anything could force a re-label, this would
    });
    expect(result.action).toBe('remediate');
  });

  test('exit-unbuilt is never re-labelled, at any floor', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: ['FS-1'],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      total: 10,
      coverageFloor: 1,
    });
    expect(result.action).toBe('exit-unbuilt');
  });

  test('with coverageFloor null (COVERAGE_FLOOR, the shipped default) exit-satisfied is unaffected even at near-zero coverage', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-1'],
      total: 62, // the PRD's own 18% (11 of 62) shape, exaggerated further to 1/62
      // coverageFloor omitted -- defaults to COVERAGE_FLOOR (null)
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('coverageFloor: null passed explicitly behaves the same as omitting it', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      total: 10,
      coverageFloor: null,
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('a met ratio at or above the floor is not re-labelled', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: ['FS-1', 'FS-2', 'FS-3', 'FS-4', 'FS-5'],
      total: 10,
      coverageFloor: 0.5, // 5/10 === 0.5, not strictly below it
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('a missing (undefined) total skips the re-label rather than dividing by it', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      coverageFloor: 0.5,
      // total omitted
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('a zero total skips the re-label', () => {
    const result = decideNext({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
      total: 0,
      coverageFloor: 0.5,
    });
    expect(result.action).toBe('exit-satisfied');
  });

  test('COVERAGE_FLOOR is exported as an explicitly-unset (null) named constant', () => {
    expect(COVERAGE_FLOOR).toBeNull();
  });

  test('a missing met throws rather than defaulting', () => {
    expect(() =>
      decideNext({ iteration: 1, gaps: [], unbuilt: [], previousGaps: null, total: 10 })
    ).toThrow(/input\.met is required/);
  });
});

// ---------------------------------------------------------------------------
// renderReport
// ---------------------------------------------------------------------------

describe('renderReport', () => {
  const baseInput = {
    feature: 'functional-verification',
    prd: 'docs/PRD/functional-verification.md',
    definitionPath: '.trd-state/functional-verification/success-definition.md',
    outcome: 'stalled',
    reason: 'iteration closed no gaps',
    criteria: [
      {
        id: 'FS-1',
        statement: 'A user can sign in and reach the dashboard',
        cites: 'FR-2',
        status: 'met',
        artifact: '.trd-state/functional-verification/evidence/fs-1.png',
        reason: null,
        attempts: [],
        blocker: null,
      },
      {
        id: 'FS-2',
        statement: 'A repeated submit does not create two orders',
        cites: 'domain-derived',
        status: 'not_met',
        artifact: null,
        reason: 'second POST created a second order row',
        attempts: [{ iteration: 1, result: 'added idempotency-key check; still duplicated' }],
        blocker: 'race condition in order creation',
      },
      {
        id: 'FS-3',
        statement: 'Mobile push notifications are delivered within 5s',
        cites: 'FR-9',
        status: 'not_verifiable',
        artifact: null,
        reason: 'project has no mobile harness',
        attempts: [],
        blocker: null,
      },
      {
        id: 'FS-4',
        statement: 'An admin can export usage reports as CSV',
        cites: 'FR-11',
        status: 'unbuilt',
        artifact: null,
        reason: 'no export endpoint or UI exists',
        attempts: [],
        blocker: null,
      },
    ],
  };

  describe('a sweep file as the source', () => {
    const sweep = { ...baseInput, prd: 'docs/plan/onboarding.sweep.md' };
    test.each(['satisfied', 'stuck', 'stalled'])('%s names the sweep Next, never the TRD commands', (outcome) => {
      const report = renderReport({ ...sweep, outcome });
      expect(report).not.toContain('/refine-verification');
      expect(report).not.toContain('/audit-build');
      expect(report).toContain(
        outcome === 'satisfied'
          ? "**Next**: commit the swept fixes, then build the core TRD named on the sweep file's `**Core TRD**:` line"
          : '**Next**: re-run `/sweep docs/plan/onboarding.sweep.md` for the failed criteria, then `/verify-build docs/plan/onboarding.sweep.md`'
      );
    });

    test('a non-sweep prd keeps today\'s lines', () => {
      expect(renderReport({ ...baseInput, outcome: 'satisfied' })).toContain(SATISFIED_NEXT);
      expect(renderReport({ ...baseInput, outcome: 'stuck' })).toContain('`/refine-verification`');
    });
  });

  test('every criterion in the definition appears in the report (AC-9)', () => {
    const report = renderReport(baseInput);
    for (const c of baseInput.criteria) {
      expect(report).toContain(c.id);
    }
  });

  test('renders one section per status, with unbuilt and not_verifiable kept separate', () => {
    const report = renderReport(baseInput);
    expect(report).toContain('## Unbuilt');
    expect(report).toContain('## Met');
    expect(report).toContain('## Not Met');
    expect(report).toContain('## Not Verifiable');

    // not_verifiable must not be folded into Not Met, and vice versa.
    const notMetSection = report.split('## Not Met')[1].split('## Not Verifiable')[0];
    expect(notMetSection).not.toContain('FS-3');
    expect(notMetSection).toContain('FS-2');

    const notVerifiableSection = report.split('## Not Verifiable')[1];
    expect(notVerifiableSection).toContain('FS-3');
    expect(notVerifiableSection).not.toContain('FS-2');
  });

  test('unbuilt criteria render under an outcome line saying implementation did not deliver', () => {
    const report = renderReport(baseInput);
    const unbuiltSection = report.split('## Unbuilt')[1].split('## Met')[0];
    expect(unbuiltSection.toLowerCase()).toContain('did not deliver');
    expect(unbuiltSection).toContain('FS-4');
  });

  test('includes feature, prd, outcome and reason header fields', () => {
    const report = renderReport(baseInput);
    expect(report).toContain(baseInput.feature);
    expect(report).toContain(baseInput.prd);
    expect(report).toContain(baseInput.reason);
  });

  test('a satisfied outcome with not_verifiable criteria states the unverified count on the Outcome line', () => {
    // decideNext's "satisfied" means "no gaps" -- a not_verifiable criterion does not block it
    // (§3.4). Left unqualified, "Satisfied" alone reads as full coverage even when some
    // criteria were never exercised. Regression for the issue where a run reported satisfied
    // with several criteria still not_verifiable and nothing on the headline said so.
    const satisfiedWithGaps = {
      ...baseInput,
      outcome: 'satisfied',
      criteria: [
        baseInput.criteria[0], // met
        baseInput.criteria[2], // not_verifiable
      ],
    };
    const report = renderReport(satisfiedWithGaps);
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toContain('Satisfied');
    expect(outcomeLine).toContain('1 of 2 not verifiable');
  });

  test('a satisfied outcome with no not_verifiable criteria leaves the Outcome line unqualified', () => {
    const cleanSatisfied = {
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]], // met only
    };
    const report = renderReport(cleanSatisfied);
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toBe('**Outcome**: Satisfied');
  });

  test('an empty Met section renders _None._ rather than a headerless table', () => {
    const noneMet = {
      ...baseInput,
      criteria: baseInput.criteria.filter((c) => c.status !== 'met'),
    };
    const report = renderReport(noneMet);
    const metSection = report.split('## Met')[1].split('## Not Met')[0];
    expect(metSection).toContain('_None._');
    expect(metSection).not.toContain('| ID |');
  });

  test('a criterion with an unrecognised status still appears, and is not counted as absent', () => {
    // renderReport()'s input file is written by the Judge agent by hand and is not validated
    // by JUDGE_SCHEMA (that schema covers the agent's RETURN value, not the report-input file
    // it writes in STEP 5). A single typo -- `not-met` for `not_met` -- made the criterion
    // vanish from every section while the header still counted it in the total, under an
    // Outcome line reading "Satisfied". The contract requires every criterion to appear.
    const withTypo = {
      ...baseInput,
      outcome: 'satisfied',
      criteria: [
        baseInput.criteria[0],
        { ...baseInput.criteria[1], status: 'not-met' },
      ],
    };
    const report = renderReport(withTypo);
    expect(report).toContain('FS-2');
    expect(report).toContain('not-met');
    expect(report).toMatch(/1 unrecognised status/);
  });

  test('handles a criteria set with no entries in a given status without throwing', () => {
    const onlyMet = {
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]],
    };
    const report = renderReport(onlyMet);
    expect(report).toContain('_None._');
    expect(report).toContain('FS-1');
  });

  // -------------------------------------------------------------------------
  // The coverage line, the Tier 1 / Proven at columns, the insufficient-coverage
  // label and the optional finalEnvironmentRun (D8, D9, D14, VCON-B002)
  // -------------------------------------------------------------------------

  test('the Coverage line names the proven ratio and the uncovered membership', () => {
    const report = renderReport(baseInput);
    const coverageLine = report.split('\n').find((l) => l.startsWith('**Coverage**'));
    // baseInput: FS-1 met, FS-2/FS-3/FS-4 not met/not_verifiable/unbuilt -- 1 of 4 proven.
    expect(coverageLine).toContain('1 of 4 proven');
    expect(coverageLine).toContain('FS-2');
    expect(coverageLine).toContain('FS-3');
    expect(coverageLine).toContain('FS-4');
    expect(coverageLine).not.toContain('FS-1');
  });

  test('the Coverage line says "none" when every criterion is proven', () => {
    const allMet = { ...baseInput, criteria: [baseInput.criteria[0]] };
    const report = renderReport(allMet);
    const coverageLine = report.split('\n').find((l) => l.startsWith('**Coverage**'));
    expect(coverageLine).toContain('1 of 1 proven');
    expect(coverageLine).toContain('uncovered: none');
  });

  test('OUTCOME_LABEL renders insufficient-coverage as a readable label', () => {
    const report = renderReport({ ...baseInput, outcome: 'insufficient-coverage' });
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toContain('Insufficient Coverage');
  });

  test('the Not Met table gains a Tier 1 column sourced from the criterion', () => {
    const withTier1 = {
      ...baseInput,
      criteria: [
        baseInput.criteria[0],
        { ...baseInput.criteria[1], tier1: 'fail' },
      ],
    };
    const report = renderReport(withTier1);
    expect(report).toContain('| Tier 1 |');
    const notMetSection = report.split('## Not Met')[1].split('## Not Verifiable')[0];
    expect(notMetSection).toContain('fail');
  });

  test('a Not Met criterion missing tier1 renders a blank cell, not a fabricated value', () => {
    const report = renderReport(baseInput); // baseInput's FS-2 (not_met) carries no tier1
    const notMetRow = report.split('\n').find((l) => l.startsWith('| FS-2 '));
    // Tier 1 is the 3rd column: | ID | Statement | Tier 1 | Reason | Blocker | Attempts |
    expect(notMetRow.split('|')[3].trim()).toBe('');
  });

  test('the Met table gains a Proven at column sourced from the criterion', () => {
    const withProvenAt = {
      ...baseInput,
      criteria: [{ ...baseInput.criteria[0], provenAt: 2 }],
    };
    const report = renderReport(withProvenAt);
    expect(report).toContain('| Proven at |');
    const metSection = report.split('## Met')[1].split('## Not Met')[0];
    expect(metSection).toContain('| 2 |');
  });

  test('a Met criterion missing provenAt renders a blank cell, not "0"', () => {
    const report = renderReport(baseInput); // baseInput's FS-1 (met) carries no provenAt
    const metRow = report.split('\n').find((l) => l.startsWith('| FS-1 '));
    // Proven at is the 4th column: | ID | Statement | Artifact | Proven at |
    expect(metRow.split('|')[4].trim()).toBe('');
  });

  test('finalEnvironmentRun.status "fail" carries the failure on the Outcome line even when satisfied', () => {
    const report = renderReport({
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]],
      finalEnvironmentRun: { command: 'npm run deploy:check', status: 'fail' },
    });
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toContain('Satisfied');
    expect(outcomeLine).toMatch(/final full-environment run FAILED/i);
  });

  test('finalEnvironmentRun {command: "", status: "skipped"} says no full-environment run was declared', () => {
    const report = renderReport({
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]],
      finalEnvironmentRun: { command: '', status: 'skipped' },
    });
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toMatch(/no full-environment run declared/i);
  });

  test('finalEnvironmentRun.status "pass" adds nothing to the Outcome line', () => {
    const report = renderReport({
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]],
      finalEnvironmentRun: { command: 'npm run deploy:check', status: 'pass' },
    });
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toBe('**Outcome**: Satisfied');
  });

  test('an absent finalEnvironmentRun leaves the Outcome line exactly as before', () => {
    const report = renderReport({
      ...baseInput,
      outcome: 'satisfied',
      criteria: [baseInput.criteria[0]],
    });
    const outcomeLine = report.split('\n').find((l) => l.startsWith('**Outcome**'));
    expect(outcomeLine).toBe('**Outcome**: Satisfied');
  });
});

// ---------------------------------------------------------------------------
// CLI subcommands
// ---------------------------------------------------------------------------

describe('CLI', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-cli-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('check-evidence subcommand: JSON in, JSON array out', () => {
    const artifact = path.join(tmpDir, 'evidence.txt');
    fs.writeFileSync(artifact, 'proof');
    const stat = fs.statSync(artifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);
    const claims = JSON.stringify([{ criterion: 'FS-1', artifact, locator: 'proof' }]);

    const stdout = execFileSync('node', [
      MODULE_PATH,
      'check-evidence',
      claims,
      String(mtimeSec - 10),
    ]).toString();

    const parsed = JSON.parse(stdout);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0]).toMatchObject({ criterion: 'FS-1', tier1: 'pass' });
  });

  // verification-reuses-evidence AMEND-001: covers come only from the manifest, never the payload.
  describe('check-evidence --state-dir', () => {
    const LIVE = path.join(__dirname, 'live-evidence.js');
    // An artifact and its covered source file, both dated well before the floor, recorded
    // in the manifest by the real recorder.
    function setup() {
      const stateDir = path.join(tmpDir, 'feat');
      const artifact = path.join(stateDir, 'evidence', 'live', 'T-1', 'shot.txt');
      const src = path.join(tmpDir, 'src.js');
      fs.mkdirSync(path.dirname(artifact), { recursive: true });
      fs.writeFileSync(artifact, 'proof');
      fs.writeFileSync(src, 'code');
      const old = new Date(Date.now() - 3600 * 1000);
      fs.utimesSync(artifact, old, old);
      fs.utimesSync(src, old, old);
      execFileSync('node', [LIVE, 'record', '--state-dir', stateDir, '--task', 'T-1', '--artifact', artifact,
        '--shows', 'proof', '--covers', src], { stdio: 'pipe' });
      const since = Math.floor(Date.now() / 1000) - 60;
      return { stateDir, artifact, src, since };
    }
    const check = (stateDir, claims, since) =>
      JSON.parse(execFileSync('node', [MODULE_PATH, 'check-evidence', ...(stateDir ? ['--state-dir', stateDir] : []),
        JSON.stringify(claims), String(since)]).toString());

    test('reuses an old artifact the manifest records, while its covered file is unchanged', () => {
      const { stateDir, artifact, since } = setup();
      const [r] = check(stateDir, [{ criterion: 'FS-1', artifact, locator: 'proof' }], since);
      expect(r).toMatchObject({ tier1: 'pass', reused: true });
    });

    test('ignores forged covers in the payload for an artifact the manifest does not hold', () => {
      const { stateDir, since } = setup();
      const other = path.join(tmpDir, 'other.txt');
      fs.writeFileSync(other, 'proof');
      const old = new Date(Date.now() - 3600 * 1000);
      fs.utimesSync(other, old, old);
      const forged = [{ path: other, sha256: require('crypto').createHash('sha256').update('proof').digest('hex') }];
      const [r] = check(stateDir, [{ criterion: 'FS-1', artifact: other, locator: 'proof', covers: forged }], since);
      expect(r).toMatchObject({ tier1: 'fail', failure: 'stale' });
    });

    test('uses the manifest covers, not forged ones, for a manifest artifact whose code changed', () => {
      const { stateDir, artifact, src, since } = setup();
      fs.writeFileSync(src, 'changed code');
      const forged = [{ path: src, sha256: require('crypto').createHash('sha256').update('changed code').digest('hex') }];
      const [r] = check(stateDir, [{ criterion: 'FS-1', artifact, locator: 'proof', covers: forged }], since);
      expect(r).toMatchObject({ tier1: 'fail', failure: 'stale' });
    });

    test('without --state-dir, payload covers are discarded and an old artifact is stale', () => {
      const { artifact, since } = setup();
      const forged = [{ path: artifact, sha256: 'whatever' }];
      const [r] = check(null, [{ criterion: 'FS-1', artifact, locator: 'proof', covers: forged }], since);
      expect(r).toMatchObject({ tier1: 'fail', failure: 'stale' });
    });
  });

  test('decide-next subcommand: JSON in, JSON object out', () => {
    const input = JSON.stringify({
      iteration: 1,
      gaps: [],
      unbuilt: [],
      previousGaps: null,
      mustPass: [],
      refreshFailed: false,
      settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [],
      mustPassUncovered: [],
      met: [],
    });

    const stdout = execFileSync('node', [MODULE_PATH, 'decide-next', input]).toString();
    const parsed = JSON.parse(stdout);
    expect(parsed.action).toBe('exit-satisfied');
    expect(Array.isArray(parsed.closed)).toBe(true);
  });

  test('render-report subcommand: JSON in, markdown out (not JSON)', () => {
    const input = JSON.stringify({
      feature: 'demo',
      prd: 'docs/PRD/demo.md',
      definitionPath: '.trd-state/demo/success-definition.md',
      outcome: 'satisfied',
      reason: 'all criteria met',
      criteria: [
        {
          id: 'FS-1',
          statement: 'demo works',
          cites: 'FR-1',
          status: 'met',
          artifact: 'evidence.png',
          reason: null,
          attempts: [],
          blocker: null,
        },
      ],
    });

    const stdout = execFileSync('node', [MODULE_PATH, 'render-report', input]).toString();
    expect(stdout).toContain('# Functional Verification Report: demo');
    expect(() => JSON.parse(stdout)).toThrow();
  });

  test('unknown subcommand exits non-zero with usage on stderr', () => {
    expect(() => {
      execFileSync('node', [MODULE_PATH, 'bogus-subcommand'], { stdio: 'pipe' });
    }).toThrow();
  });

  test('missing arguments exits non-zero with usage on stderr', () => {
    expect(() => {
      execFileSync('node', [MODULE_PATH, 'check-evidence'], { stdio: 'pipe' });
    }).toThrow();
  });

  test('check-evidence rejects a non-numeric sinceSec rather than reporting everything stale', () => {
    // Number('not-a-number') is NaN, and `mtimeSec > NaN` is false for every artifact, so
    // an unvalidated argument would silently mark all evidence `stale` and fabricate gaps.
    const artifact = path.join(tmpDir, 'evidence.txt');
    fs.writeFileSync(artifact, 'proof');
    const claims = JSON.stringify([{ criterion: 'FS-1', artifact }]);

    expect(() => {
      execFileSync('node', [MODULE_PATH, 'check-evidence', claims, 'not-a-number'], {
        stdio: 'pipe',
      });
    }).toThrow();
  });

  // -------------------------------------------------------------------------
  // --file / stdin payload input (Finding: shell-quoting hazard with inline JSON)
  // -------------------------------------------------------------------------

  test('check-evidence rejects a zero or negative sinceSec rather than passing every artifact', () => {
    // Number('') === 0 and 0 is finite, so this slipped past the non-numeric guard. With
    // sinceSec 0 every mtime since 1970 is "strictly greater than" it, and the staleness rule
    // — the part of tier 1 that ties evidence to the code it claims to prove — passes an
    // artifact of any age. A year-2000 file returned tier1 "pass" and exit 0.
    const artifact = path.join(tmpDir, 'ancient.txt');
    fs.writeFileSync(artifact, 'x');
    fs.utimesSync(artifact, new Date(2000, 0, 1), new Date(2000, 0, 1));
    const claims = JSON.stringify([{ criterion: 'FS-1', artifact }]);
    for (const bad of ['0', '-1', '']) {
      expect(() => {
        execFileSync('node', [MODULE_PATH, 'check-evidence', claims, bad], { stdio: 'pipe' });
      }).toThrow();
    }
  });

  test('check-evidence accepts the claims payload via --file <path>', () => {
    const artifact = path.join(tmpDir, 'evidence.txt');
    fs.writeFileSync(artifact, 'proof');
    const stat = fs.statSync(artifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);

    // A reason string carrying an apostrophe -- the exact shape that breaks a '<json>'-quoted
    // inline argument -- must round-trip cleanly through a file.
    const claimsFile = path.join(tmpDir, 'claims.json');
    fs.writeFileSync(
      claimsFile,
      JSON.stringify([
        { criterion: 'FS-1', artifact, locator: 'proof', reason: "couldn't start the server" },
      ])
    );

    const stdout = execFileSync('node', [
      MODULE_PATH,
      'check-evidence',
      '--file',
      claimsFile,
      String(mtimeSec - 10),
    ]).toString();

    const parsed = JSON.parse(stdout);
    expect(parsed[0]).toMatchObject({ criterion: 'FS-1', tier1: 'pass' });
  });

  test('check-evidence accepts the claims payload via stdin (-)', () => {
    const artifact = path.join(tmpDir, 'evidence.txt');
    fs.writeFileSync(artifact, 'proof');
    const stat = fs.statSync(artifact);
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);
    const claims = JSON.stringify([
      { criterion: 'FS-1', artifact, locator: 'proof', reason: "couldn't start it" },
    ]);

    const stdout = execFileSync('node', [MODULE_PATH, 'check-evidence', '-', String(mtimeSec - 10)], {
      input: claims,
    }).toString();

    const parsed = JSON.parse(stdout);
    expect(parsed[0]).toMatchObject({ criterion: 'FS-1', tier1: 'pass' });
  });

  test('decide-next accepts the input payload via --file <path>', () => {
    const inputFile = path.join(tmpDir, 'decide.json');
    fs.writeFileSync(
      inputFile,
      JSON.stringify({ iteration: 1, gaps: [], unbuilt: [], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] })
    );

    const stdout = execFileSync('node', [MODULE_PATH, 'decide-next', '--file', inputFile]).toString();
    const parsed = JSON.parse(stdout);
    expect(parsed.action).toBe('exit-satisfied');
  });

  test('render-report accepts the input payload via --file <path>', () => {
    const inputFile = path.join(tmpDir, 'report.json');
    fs.writeFileSync(
      inputFile,
      JSON.stringify({
        feature: 'demo',
        prd: 'docs/PRD/demo.md',
        definitionPath: '.trd-state/demo/success-definition.md',
        outcome: 'satisfied',
        reason: 'all criteria met',
        criteria: [],
      })
    );

    const stdout = execFileSync('node', [MODULE_PATH, 'render-report', '--file', inputFile]).toString();
    expect(stdout).toContain('# Functional Verification Report: demo');
  });
});

// ---------------------------------------------------------------------------
// isVerificationUnfilled — preflight for /implement-trd §3.6a and /verify-build §2
// ---------------------------------------------------------------------------

describe('isVerificationUnfilled', () => {
  test('identical content is unfilled, and matches the current template', () => {
    const content = '# Verification environments\n\n| Name | URL |\n';
    expect(isVerificationUnfilled(content, content)).toEqual({
      unfilled: true,
      matchedTemplate: 'current',
    });
  });

  test('differs only by trailing whitespace/newline is still unfilled', () => {
    const template = '# Verification environments\n\nsome text\n';
    const project = '# Verification environments\n\nsome text\n\n\n';
    expect(isVerificationUnfilled(project, template)).toEqual({
      unfilled: true,
      matchedTemplate: 'current',
    });
  });

  test('differs only by CRLF vs LF is still unfilled', () => {
    const template = '# Verification environments\n\nsome text\n';
    const project = '# Verification environments\r\n\r\nsome text\r\n';
    expect(isVerificationUnfilled(project, template)).toEqual({
      unfilled: true,
      matchedTemplate: 'current',
    });
  });

  test('a filled-in project file is not flagged', () => {
    const template = '# Verification environments\n\n| Name | URL |\n|---|---|\n';
    const project =
      '# Verification environments\n\n| Name | URL |\n|---|---|\n| local | http://localhost:3000 |\n';
    expect(isVerificationUnfilled(project, template)).toEqual({
      unfilled: false,
      matchedTemplate: null,
    });
  });

  // -------------------------------------------------------------------------
  // KNOWN_UNFILLED_DIGESTS (D13, VCON-B008) — a project whose verification.md still matches
  // a PRIOR shipped template must still be reported unfilled, and the response must say
  // WHICH one matched, once the live template moves on past it.
  // -------------------------------------------------------------------------

  test('a project file matching the pre-resource-table template is still reported unfilled, naming that template', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );

    // The project's copy is byte-identical to the OLD template, not the current one -- the
    // exact shape every project scaffolded before this change is in.
    expect(isVerificationUnfilled(priorTemplate, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'pre-resource-table',
    });
  });

  test('a project file matching the first resource-table template is still reported unfilled, naming it', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.resource-table-v1.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );

    // Shipped live from 005c389 until §1a gained the instance-naming rule; a project
    // scaffolded in that window holds exactly this copy.
    expect(isVerificationUnfilled(priorTemplate, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'resource-table-v1',
    });
  });

  test('a project file matching the coverage-floor-v1 template (frozen just before §5b) is still reported unfilled, naming it', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.coverage-floor-v1.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );

    // Shipped live until never-unattended-paths FIX-001 added §5b; every project scaffolded
    // before that change holds exactly this copy.
    expect(isVerificationUnfilled(priorTemplate, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'coverage-floor-v1',
    });
  });

  test('a project file matching the never-unattended-v1 template (frozen just before the claude-artifacts row) is still reported unfilled, naming it', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.never-unattended-v1.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );

    // Shipped live until 4.13.3 declared the claude.ai artifact service in §1; every project
    // scaffolded before that change holds exactly this copy.
    expect(isVerificationUnfilled(priorTemplate, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'never-unattended-v1',
    });
  });

  test('a project file matching the artifact-service-v1 template (frozen just before §5c) is still reported unfilled, naming it', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.artifact-service-v1.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );

    // Shipped live until the blocking policy (§5c) was added; every project scaffolded
    // before that change holds exactly this copy.
    expect(isVerificationUnfilled(priorTemplate, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'artifact-service-v1',
    });
  });

  test('a project file matching the pre-resource-table template, re-saved with CRLF, is still recognised', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );
    const crlfProject = priorTemplate.replace(/\n/g, '\r\n');

    expect(isVerificationUnfilled(crlfProject, currentTemplate)).toEqual({
      unfilled: true,
      matchedTemplate: 'pre-resource-table',
    });
  });

  test('a project file that has since been filled in does not match the prior-template digest either', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
      'utf8'
    );
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );
    const filledIn = `${priorTemplate}\n| local | http://localhost:4000 |\n`;

    expect(isVerificationUnfilled(filledIn, currentTemplate)).toEqual({
      unfilled: false,
      matchedTemplate: null,
    });
  });

  describe('CLI', () => {
    let tmpDir;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verification-unfilled-'));
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    // Neither the minimal template/project fixtures nor the pre-1.5.0 fixture carry any of
    // the five current-shape sections (D10), so every test in this block that uses them
    // expects the full list back, in file order.
    const ALL_MISSING_SECTIONS = [
      'resource-capacity',
      'write-permission-column',
      'refresh-split',
      'coverage-floor',
      'never-unattended',
    ];

    test('reports unfilled: true when the project file matches the template', () => {
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(templatePath, '# Verification environments\n');
      fs.writeFileSync(projectPath, '# Verification environments\n');

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: true,
        matchedTemplate: 'current',
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('reports unfilled: false when the project file has been edited', () => {
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(templatePath, '# Verification environments\n');
      fs.writeFileSync(projectPath, '# Verification environments\n\n| local | http://x |\n');

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: false,
        matchedTemplate: null,
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('reports a project file matching the pre-resource-table template as unfilled, naming it', () => {
      const priorTemplate = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
        'utf8'
      );
      const currentTemplate = fs.readFileSync(
        path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
        'utf8'
      );
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(templatePath, currentTemplate);
      fs.writeFileSync(projectPath, priorTemplate);

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: true,
        matchedTemplate: 'pre-resource-table',
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('reports a filled pre-1.5.0-shape file as unfilled: false, still naming all four missing sections', () => {
      const priorTemplate = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
        'utf8'
      );
      const currentTemplate = fs.readFileSync(
        path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
        'utf8'
      );
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(templatePath, currentTemplate);
      fs.writeFileSync(projectPath, `${priorTemplate}\n| local | http://localhost:4000 |\n`);

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: false,
        matchedTemplate: null,
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('reports the missing coverage-floor and never-unattended sections for the resource-table-v2 template', () => {
      const priorTemplate = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'verification.resource-table-v2.md'),
        'utf8'
      );
      const currentTemplate = fs.readFileSync(
        path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
        'utf8'
      );
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(templatePath, currentTemplate);
      fs.writeFileSync(projectPath, priorTemplate);

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: true,
        matchedTemplate: 'resource-table-v2',
        missingSections: ['coverage-floor', 'never-unattended'],
      });
    });

    test('reports a missing project file distinctly, not as either verdict', () => {
      const templatePath = path.join(tmpDir, 'template.md');
      const projectPath = path.join(tmpDir, 'does-not-exist.md');
      fs.writeFileSync(templatePath, '# Verification environments\n');

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        templatePath,
      ]).toString();
      // Unchanged shape (D11) -- there is no project content to derive missingSections from.
      expect(JSON.parse(stdout)).toEqual({ unfilled: null, reason: 'missing', path: projectPath });
    });

    test('missing arguments print usage and exit non-zero', () => {
      expect(() => {
        execFileSync('node', [MODULE_PATH, 'check-verification-unfilled'], { stdio: 'pipe' });
      }).toThrow();
    });

    // -------------------------------------------------------------------------
    // D11 -- templatePath is optional. A scaffolded project has no
    // packages/core/templates/... tree to pass, so the CLI must degrade rather than throw.
    // -------------------------------------------------------------------------

    test('a prior-digest match is still reported unfilled when templatePath is omitted', () => {
      const priorTemplate = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
        'utf8'
      );
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(projectPath, priorTemplate);

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: true,
        matchedTemplate: 'pre-resource-table',
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('a prior-digest match is still reported unfilled when templatePath does not exist', () => {
      const priorTemplate = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
        'utf8'
      );
      const projectPath = path.join(tmpDir, 'project.md');
      const missingTemplatePath = path.join(tmpDir, 'does-not-exist-template.md');
      fs.writeFileSync(projectPath, priorTemplate);

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
        missingTemplatePath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: true,
        matchedTemplate: 'pre-resource-table',
        missingSections: ALL_MISSING_SECTIONS,
      });
    });

    test('in a scaffolded layout, falls back to the verification-setup skill\'s template and recognises the CURRENT unfilled copy', () => {
      // Mirror a scaffolded project: the module under .claude/lib, the skill's template.md
      // (dereferenced) under .claude/skills/verification-setup, and no packages/ tree at all.
      const libDir = path.join(tmpDir, '.claude', 'lib');
      const skillDir = path.join(tmpDir, '.claude', 'skills', 'verification-setup');
      fs.mkdirSync(libDir, { recursive: true });
      fs.mkdirSync(skillDir, { recursive: true });
      for (const f of fs.readdirSync(__dirname)) {
        if (f.endsWith('.js') && !f.endsWith('.test.js')) {
          fs.copyFileSync(path.join(__dirname, f), path.join(libDir, f));
        }
      }
      const currentTemplate = path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md');
      fs.copyFileSync(currentTemplate, path.join(skillDir, 'template.md'));
      const projectPath = path.join(tmpDir, 'project.md');
      fs.copyFileSync(currentTemplate, projectPath);

      const stdout = execFileSync('node', [
        path.join(libDir, 'functional-verification.js'),
        'check-verification-unfilled',
        projectPath,
        path.join(tmpDir, 'packages', 'core', 'templates', 'claude-directory', 'rules', 'verification.md'),
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({ unfilled: true, matchedTemplate: 'current', missingSections: [] });
    });

    test('returns template-missing with missingSections when the template path is absent and no digest matches', () => {
      const projectPath = path.join(tmpDir, 'project.md');
      fs.writeFileSync(
        projectPath,
        '# Verification environments\n\n| local | http://localhost:3000 |\n'
      );

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'check-verification-unfilled',
        projectPath,
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({
        unfilled: null,
        reason: 'template-missing',
        matchedTemplate: null,
        missingSections: ALL_MISSING_SECTIONS,
      });
    });
  });
});

// ---------------------------------------------------------------------------
// missingVerificationSections — old-shape detection (D10, VSET-B001)
// ---------------------------------------------------------------------------

describe('missingVerificationSections', () => {
  const currentTemplate = fs.readFileSync(
    path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
    'utf8'
  );

  test('the current template lacks nothing', () => {
    expect(missingVerificationSections(currentTemplate)).toEqual([]);
  });

  test('a file without §5c does not name it: absence is the default policy', () => {
    const noBlocking = currentTemplate.replace(/## 5c\. Blocking policy[\s\S]*?(?=## 6\. Multi-repo)/, '');
    expect(noBlocking).not.toMatch(/5c/);
    expect(missingVerificationSections(noBlocking)).toEqual([]);
  });

  test('the pre-1.5.0 template lacks all five, in file order', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.pre-1.5.0.md'),
      'utf8'
    );
    expect(missingVerificationSections(priorTemplate)).toEqual([
      'resource-capacity',
      'write-permission-column',
      'refresh-split',
      'coverage-floor',
      'never-unattended',
    ]);
  });

  test('the first resource-table template lacks the coverage floor and never-unattended sections', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.resource-table-v1.md'),
      'utf8'
    );
    expect(missingVerificationSections(priorTemplate)).toEqual(['coverage-floor', 'never-unattended']);
  });

  test('the second resource-table template lacks the coverage floor and never-unattended sections', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.resource-table-v2.md'),
      'utf8'
    );
    expect(missingVerificationSections(priorTemplate)).toEqual(['coverage-floor', 'never-unattended']);
  });

  test('the coverage-floor-v1 template lacks only never-unattended', () => {
    const priorTemplate = fs.readFileSync(
      path.join(__dirname, '__fixtures__', 'verification.coverage-floor-v1.md'),
      'utf8'
    );
    expect(missingVerificationSections(priorTemplate)).toEqual(['never-unattended']);
  });

  test('prose naming a column does not stand in for the table column itself', () => {
    const content = [
      '## 1a. Resource capacity',
      'Permitted values for **Loop may WRITE data?**: `read-only`.',
      'a **fast refresh** the loop runs, and a **full deploy** it runs once.',
      '## 5a. Coverage floor',
      'Coverage floor: none',
    ].join('\n');
    expect(missingVerificationSections(content)).toEqual([
      'write-permission-column',
      'refresh-split',
      'never-unattended',
    ]);
  });

  test('throws on a non-string content, matching decideNext\'s validate-don\'t-default stance', () => {
    expect(() => missingVerificationSections(undefined)).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// readNeverUnattended — parses verification.md §5b (never-unattended-paths FIX-001)
// ---------------------------------------------------------------------------

describe('readNeverUnattended', () => {
  const withSection = (body) => `## 5b. Never unattended\n\n${body}\n\n## 6. Multi-repo\n`;

  test('declared bullets become paths, in document order', () => {
    expect(readNeverUnattended(withSection('- auth\n- payments'))).toEqual({
      paths: ['auth', 'payments'],
      status: 'declared',
      raw: null,
    });
  });

  test('backtick-wrapped bullets come back clean', () => {
    expect(readNeverUnattended(withSection('- `src/auth/`\n- `**payments**`'))).toEqual({
      paths: ['src/auth/', 'payments'],
      status: 'declared',
      raw: null,
    });
  });

  test('a comma-separated "Paths:" line becomes paths', () => {
    expect(readNeverUnattended(withSection('Paths: auth, payments'))).toEqual({
      paths: ['auth', 'payments'],
      status: 'declared',
      raw: 'Paths: auth, payments',
    });
  });

  test('"Paths: none" means no brake', () => {
    expect(readNeverUnattended(withSection('Paths: none'))).toEqual({
      paths: [],
      status: 'none',
      raw: 'Paths: none',
    });
  });

  test('"Paths: NONE" is case-insensitive', () => {
    expect(readNeverUnattended(withSection('Paths: NONE'))).toEqual({
      paths: [],
      status: 'none',
      raw: 'Paths: NONE',
    });
  });

  test('bullets plus "Paths: none" is invalid -- never resolved to "no brake"', () => {
    const result = readNeverUnattended(withSection('- auth\nPaths: none'));
    expect(result.status).toBe('invalid');
    expect(result.paths).toEqual([]);
  });

  test('no "## 5b" heading at all is absent', () => {
    expect(readNeverUnattended('## 6. Multi-repo\n\nsome text\n')).toEqual({
      paths: [],
      status: 'absent',
      raw: null,
    });
  });

  test('a section holding only prose, with no bullets and no "Paths:" line, is absent', () => {
    expect(
      readNeverUnattended(
        withSection('Paths /plan --implement will never build without you watching.')
      )
    ).toEqual({ paths: [], status: 'absent', raw: null });
  });

  test('a fenced example inside the section is ignored, not read as a declaration', () => {
    const body = ['Example:', '```', '- auth', 'Paths: payments', '```'].join('\n');
    expect(readNeverUnattended(withSection(body))).toEqual({
      paths: [],
      status: 'absent',
      raw: null,
    });
  });

  test('a "Paths:" line with an empty value is invalid, naming the offending line', () => {
    const result = readNeverUnattended(withSection('Paths:'));
    expect(result.status).toBe('invalid');
    expect(result.paths).toEqual([]);
    expect(result.raw).toMatch(/Paths:/);
  });

  test('a bullet that is empty after stripping markup is invalid, naming the offending line', () => {
    const result = readNeverUnattended(withSection('- ``'));
    expect(result.status).toBe('invalid');
    expect(result.paths).toEqual([]);
    expect(result.raw).toContain('-');
  });

  test.each([['- '], ['-'], ['*'], ['1.'], ['- auth\n- ']])(
    'a bare list marker with nothing after it (%j) is invalid, not prose -- never "absent"',
    (body) => {
      const result = readNeverUnattended(withSection(body));
      expect(result.status).toBe('invalid');
      expect(result.paths).toEqual([]);
      expect(result.raw).toBe(body.split('\n').pop().trim());
    }
  );

  test('a horizontal rule is not mistaken for an empty bullet', () => {
    expect(readNeverUnattended(withSection('- auth\n\n---\n'))).toEqual({
      paths: ['auth'],
      status: 'declared',
      raw: null,
    });
  });

  test('the current template ships with "Paths: none" -- no brake by default', () => {
    const currentTemplate = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );
    expect(readNeverUnattended(currentTemplate)).toEqual({
      paths: [],
      status: 'none',
      raw: 'Paths: none',
    });
  });

  test('a second "Paths:" line is invalid -- the template default left above an added list is not "none"', () => {
    const result = readNeverUnattended(withSection('Paths: none\nPaths: auth, payments'));
    expect(result.status).toBe('invalid');
    expect(result.paths).toEqual([]);
  });

  test('a "Paths:" line written as a bullet is still a Paths line', () => {
    expect(readNeverUnattended(withSection('- Paths: auth, payments'))).toEqual({
      paths: ['auth', 'payments'],
      status: 'declared',
      raw: '- Paths: auth, payments',
    });
  });

  test('a bullet listing several fragments comma-separated yields each one', () => {
    expect(readNeverUnattended(withSection('- auth, payments')).paths).toEqual(['auth', 'payments']);
  });

  test('numbered list items are read as entries, not dropped as prose', () => {
    expect(readNeverUnattended(withSection('1. auth\n2. payments'))).toEqual({
      paths: ['auth', 'payments'],
      status: 'declared',
      raw: null,
    });
  });

  test('a trailing note on a bullet or Paths line is cut, so the fragment still matches', () => {
    expect(
      readNeverUnattended(withSection('- auth — the login flow\n- payments - billing\n- secrets # keys')).paths
    ).toEqual(['auth', 'payments', 'secrets']);
    expect(readNeverUnattended(withSection('Paths: auth, payments — owner note')).paths).toEqual([
      'auth',
      'payments',
    ]);
  });

  test('"Paths: none — no brake" still reads as none', () => {
    expect(readNeverUnattended(withSection('Paths: none — no brake')).status).toBe('none');
  });

  test('a hyphenated "Never-unattended" heading is found', () => {
    expect(readNeverUnattended('## 5b. Never-unattended paths\n\n- auth\n')).toEqual({
      paths: ['auth'],
      status: 'declared',
      raw: null,
    });
  });

  test('throws on non-string content', () => {
    expect(() => readNeverUnattended(undefined)).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// check-never-unattended CLI -- reads a TRD's grounding touches and matches them against
// verification.md's §5b list (never-unattended-paths FIX-001)
// ---------------------------------------------------------------------------

describe('CLI: check-never-unattended', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'never-unattended-cli-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const trdWithTouches = (touches) =>
    [
      '# Test TRD',
      '',
      '## Master Task List',
      '',
      '| ID | Description | Depends On |',
      '|----|-------------|------------|',
      '| FIX-001 | Do a thing |  |',
      '',
      '## Task Grounding',
      '',
      '### FIX-001',
      '',
      `- **Touches:** ${touches.map((t) => `\`${t}\``).join(', ')}`,
      '- **Reuse:** none',
      '- **Replaces:** nothing',
      '- **Follow:** none',
      '- **Careful:** none',
      '',
    ].join('\n');

  test('returns hits for a TRD touching a path the owner listed', () => {
    const trdPath = path.join(tmpDir, 'trd.md');
    const verificationPath = path.join(tmpDir, 'verification.md');
    fs.writeFileSync(trdPath, trdWithTouches(['src/auth/login.ts', 'src/ui/button.tsx']));
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\n- auth\n');

    const stdout = execFileSync('node', [
      MODULE_PATH,
      'check-never-unattended',
      trdPath,
      verificationPath,
    ]).toString();
    const result = JSON.parse(stdout);
    expect(result.status).toBe('declared');
    expect(result.hits).toEqual(['src/auth/login.ts']);
    expect(result.touches).toEqual(['src/auth/login.ts', 'src/ui/button.tsx']);
  });

  test('an unreadable TRD reports invalid, not a stack trace', () => {
    const verificationPath = path.join(tmpDir, 'verification.md');
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\n- auth\n');
    const r = spawnSync('node', [
      MODULE_PATH,
      'check-never-unattended',
      path.join(tmpDir, 'missing-trd.md'),
      verificationPath,
    ]);
    expect(r.status).toBe(1);
    const result = JSON.parse(r.stdout.toString());
    expect(result.status).toBe('invalid');
    expect(result.hits).toEqual([]);
    expect(result.raw).toMatch(/cannot read TRD/);
  });

  test('a missing verification.md reports absent, with no hits', () => {
    const trdPath = path.join(tmpDir, 'trd.md');
    const verificationPath = path.join(tmpDir, 'does-not-exist.md');
    fs.writeFileSync(trdPath, trdWithTouches(['src/auth/login.ts']));

    const stdout = execFileSync('node', [
      MODULE_PATH,
      'check-never-unattended',
      trdPath,
      verificationPath,
    ]).toString();
    expect(JSON.parse(stdout)).toEqual({
      hits: [],
      status: 'absent',
      raw: null,
      touches: ['src/auth/login.ts'],
    });
  });

  test('a task with no grounding Touches reports invalid, naming the task', () => {
    const trdPath = path.join(tmpDir, 'trd.md');
    const verificationPath = path.join(tmpDir, 'verification.md');
    fs.writeFileSync(
      trdPath,
      trdWithTouches(['src/auth/login.ts']).replace(
        '| FIX-001 | Do a thing |  |',
        '| FIX-001 | Do a thing |  |\n| FIX-002 | Ungrounded |  |'
      )
    );
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\n- auth\n');
    const r = spawnSync('node', [MODULE_PATH, 'check-never-unattended', trdPath, verificationPath]);
    expect(r.status).toBe(1);
    const result = JSON.parse(r.stdout.toString());
    expect(result.status).toBe('invalid');
    expect(result.raw).toMatch(/FIX-002/);
    expect(result.raw).not.toMatch(/FIX-001/);
  });

  test('"Paths: none" reports no hits even when a listed-looking path is touched', () => {
    const trdPath = path.join(tmpDir, 'trd.md');
    const verificationPath = path.join(tmpDir, 'verification.md');
    fs.writeFileSync(trdPath, trdWithTouches(['src/auth/login.ts']));
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\nPaths: none\n');

    const stdout = execFileSync('node', [
      MODULE_PATH,
      'check-never-unattended',
      trdPath,
      verificationPath,
    ]).toString();
    expect(JSON.parse(stdout)).toEqual({
      hits: [],
      status: 'none',
      raw: 'Paths: none',
      touches: ['src/auth/login.ts'],
    });
  });
});

describe('CLI: check-never-unattended --files', () => {
  let tmpDir;
  let verificationPath;
  const run = (files, vp = verificationPath) =>
    spawnSync('node', [MODULE_PATH, 'check-never-unattended', '--files', files, vp]);

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'never-unattended-files-'));
    verificationPath = path.join(tmpDir, 'verification.md');
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\n- auth\n');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('a file containing a listed fragment is a hit', () => {
    const result = JSON.parse(run('src/auth/login.ts,src/ui/button.tsx').stdout.toString());
    expect(result.hits).toEqual(['src/auth/login.ts']);
    expect(result.status).toBe('declared');
    expect(result.touches).toEqual(['src/auth/login.ts', 'src/ui/button.tsx']);
  });

  test('no file matching yields no hits', () => {
    expect(JSON.parse(run('src/ui/button.tsx').stdout.toString()).hits).toEqual([]);
  });

  test('an empty list yields no hits and still reports the list status', () => {
    const r = run('');
    expect(r.status).toBe(0);
    const result = JSON.parse(r.stdout.toString());
    expect(result.hits).toEqual([]);
    expect(result.touches).toEqual([]);
    expect(result.status).toBe('declared');
  });

  test('a missing verification.md reports absent', () => {
    const result = JSON.parse(run('src/auth/x.ts', path.join(tmpDir, 'nope.md')).stdout.toString());
    expect(result).toEqual({ hits: [], status: 'absent', raw: null, touches: ['src/auth/x.ts'] });
  });

  test('an unreadable 5b reports invalid', () => {
    fs.writeFileSync(verificationPath, '## 5b. Never unattended\n\nPaths:\n');
    const result = JSON.parse(run('src/auth/x.ts').stdout.toString());
    expect(result.status).toBe('invalid');
    expect(result.hits).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// readCoverageFloor — parses verification.md §5a (D7, VSET-B001)
// ---------------------------------------------------------------------------

describe('readCoverageFloor', () => {
  const withFloor = (line) => `## 5a. Coverage floor\n\n${line}\n\n## 6. Multi-repo\n`;

  test('a whole percent', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: 60%'))).toEqual({
      floor: 0.6,
      status: 'declared',
      raw: '60%',
    });
  });

  test('"none"', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: none'))).toEqual({
      floor: null,
      status: 'none',
      raw: 'none',
    });
  });

  test('"NONE" (case-insensitive)', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: NONE'))).toEqual({
      floor: null,
      status: 'none',
      raw: 'NONE',
    });
  });

  test('a decimal percent', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: 12.5%'))).toEqual({
      floor: 0.125,
      status: 'declared',
      raw: '12.5%',
    });
  });

  test('no "coverage floor" heading at all', () => {
    expect(readCoverageFloor('# Verification environments\n\nsome text\n')).toEqual({
      floor: null,
      status: 'absent',
      raw: null,
    });
  });

  test('the heading exists but has no "Coverage floor:" line under it', () => {
    expect(
      readCoverageFloor('## 5a. Coverage floor\n\nsome prose with no declaration\n\n## 6. Multi-repo\n')
    ).toEqual({ floor: null, status: 'absent', raw: null });
  });

  test('out of range (150%) is invalid', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: 150%'))).toEqual({
      floor: null,
      status: 'invalid',
      raw: '150%',
    });
  });

  test('unparseable text is invalid', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: abc'))).toEqual({
      floor: null,
      status: 'invalid',
      raw: 'abc',
    });
  });

  test('a bare fraction (no %) is invalid -- percent in the file, fraction on the wire (D7)', () => {
    expect(readCoverageFloor(withFloor('Coverage floor: 0.6'))).toEqual({
      floor: null,
      status: 'invalid',
      raw: '0.6',
    });
  });

  test('a bold or code-span key/value is still read, not silently dropped as absent', () => {
    expect(readCoverageFloor(withFloor('**Coverage floor**: 60%'))).toEqual({
      floor: 0.6,
      status: 'declared',
      raw: '60%',
    });
    expect(readCoverageFloor(withFloor('- Coverage floor: `75%`'))).toEqual({
      floor: 0.75,
      status: 'declared',
      raw: '75%',
    });
  });

  test('a "## Coverage floor" quoted inside a fenced block is not the section', () => {
    const content =
      '```\n## Coverage floor\nCoverage floor: 90%\n```\n\n## 5a. Coverage floor\n\nCoverage floor: 40%\n';
    expect(readCoverageFloor(content)).toEqual({ floor: 0.4, status: 'declared', raw: '40%' });
  });

  test('throws on a non-string content', () => {
    expect(() => readCoverageFloor(null)).toThrow(TypeError);
  });

  describe('CLI: read-coverage-floor', () => {
    let tmpDir;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'read-coverage-floor-'));
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('reads a declared floor from a file', () => {
      const projectPath = path.join(tmpDir, 'verification.md');
      fs.writeFileSync(projectPath, withFloor('Coverage floor: 60%'));

      const stdout = execFileSync('node', [MODULE_PATH, 'read-coverage-floor', projectPath]).toString();
      expect(JSON.parse(stdout)).toEqual({ floor: 0.6, status: 'declared', raw: '60%' });
    });


    test('a directory path reads as the default, unreadable', () => {
      const stdout = execFileSync('node', [MODULE_PATH, 'read-coverage-floor', tmpDir]).toString();
      expect(JSON.parse(stdout)).toEqual({ floor: null, status: 'absent', raw: null, reason: 'unreadable' });
    });

    const itNotRoot = typeof process.getuid === 'function' && process.getuid() === 0 ? test.skip : test;
    itNotRoot('a file with no read permission reads as the default, unreadable', () => {
      const projectPath = path.join(tmpDir, 'verification.md');
      fs.writeFileSync(projectPath, 'x');
      fs.chmodSync(projectPath, 0o000);
      const stdout = execFileSync('node', [MODULE_PATH, 'read-coverage-floor', projectPath]).toString();
      expect(JSON.parse(stdout)).toEqual({ floor: null, status: 'absent', raw: null, reason: 'unreadable' });
    });

    test('reports a missing file distinctly', () => {
      const projectPath = path.join(tmpDir, 'does-not-exist.md');

      const stdout = execFileSync('node', [MODULE_PATH, 'read-coverage-floor', projectPath]).toString();
      expect(JSON.parse(stdout)).toEqual({
        floor: null,
        status: 'absent',
        raw: null,
        reason: 'missing',
      });
    });

    test('missing arguments print usage and exit non-zero', () => {
      expect(() => {
        execFileSync('node', [MODULE_PATH, 'read-coverage-floor'], { stdio: 'pipe' });
      }).toThrow();
    });
  });
});

// ---------------------------------------------------------------------------
// readBlockingPolicy — parses verification.md §5c (block-only-on-material-failures FIX-001)
// ---------------------------------------------------------------------------

describe('readBlockingPolicy', () => {
  const withPolicy = (body) => `## 5c. Blocking policy\n\n${body}\n\n## 6. Multi-repo\n`;

  test.each([
    ['Blocking: all criteria', 'all', 'all criteria'],
    ['Blocking: all', 'all', 'all'],
    ['Blocking: must-pass only', 'must-pass', 'must-pass only'],
    ['Blocking: must pass only', 'must-pass', 'must pass only'],
    ['**Blocking**: `must-pass only`', 'must-pass', 'must-pass only'],
    ['- Blocking: Must-Pass Only', 'must-pass', 'Must-Pass Only'],
    ['BLOCKING: ALL CRITERIA', 'all', 'ALL CRITERIA'],
  ])('%s', (line, policy, raw) => {
    expect(readBlockingPolicy(withPolicy(line))).toEqual({ policy, status: 'declared', raw });
  });

  test('no heading is the default, absent', () => {
    expect(readBlockingPolicy('## 6. Multi-repo\n')).toEqual({ policy: 'all', status: 'absent', raw: null });
  });

  test('a heading with no line is the default, absent', () => {
    expect(readBlockingPolicy(withPolicy('Some prose only.'))).toEqual({
      policy: 'all',
      status: 'absent',
      raw: null,
    });
  });

  test('an unrecognised value is invalid and names the line', () => {
    expect(readBlockingPolicy(withPolicy('Blocking: some'))).toEqual({
      policy: null,
      status: 'invalid',
      raw: 'Blocking: some',
    });
  });

  test('two Blocking lines are invalid and name both', () => {
    const r = readBlockingPolicy(withPolicy('Blocking: all criteria\nBlocking: must-pass only'));
    expect(r.policy).toBeNull();
    expect(r.status).toBe('invalid');
    expect(r.raw).toContain('Blocking: all criteria');
    expect(r.raw).toContain('Blocking: must-pass only');
  });

  test('a Blocking line quoted in a fenced block elsewhere is ignored', () => {
    const content = '```\n## 5c. Blocking policy\nBlocking: must-pass only\n```\n\n' + withPolicy('Blocking: all criteria');
    expect(readBlockingPolicy(content)).toEqual({ policy: 'all', status: 'declared', raw: 'all criteria' });
  });

  test('the shipped template declares all criteria', () => {
    const tpl = fs.readFileSync(
      path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
      'utf8'
    );
    expect(readBlockingPolicy(tpl)).toEqual({ policy: 'all', status: 'declared', raw: 'all criteria' });
  });

  test('non-string content throws', () => {
    expect(() => readBlockingPolicy(undefined)).toThrow(TypeError);
  });

  describe('CLI: read-blocking-policy', () => {
    let tmpDir;
    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'read-blocking-policy-'));
    });
    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('reads a declared policy from a file', () => {
      const projectPath = path.join(tmpDir, 'verification.md');
      fs.writeFileSync(projectPath, withPolicy('Blocking: must-pass only'));
      const stdout = execFileSync('node', [MODULE_PATH, 'read-blocking-policy', projectPath]).toString();
      expect(JSON.parse(stdout)).toEqual({ policy: 'must-pass', status: 'declared', raw: 'must-pass only' });
    });

    test('a missing file reads as the default, absent', () => {
      const stdout = execFileSync('node', [
        MODULE_PATH,
        'read-blocking-policy',
        path.join(tmpDir, 'nope.md'),
      ]).toString();
      expect(JSON.parse(stdout)).toEqual({ policy: 'all', status: 'absent', raw: null, reason: 'missing' });
    });


    test('a directory path reads as the default, unreadable', () => {
      const stdout = execFileSync('node', [MODULE_PATH, 'read-blocking-policy', tmpDir]).toString();
      expect(JSON.parse(stdout)).toEqual({ policy: 'all', status: 'absent', raw: null, reason: 'unreadable' });
    });

    const itNotRoot = typeof process.getuid === 'function' && process.getuid() === 0 ? test.skip : test;
    itNotRoot('a file with no read permission reads as the default, unreadable', () => {
      const projectPath = path.join(tmpDir, 'verification.md');
      fs.writeFileSync(projectPath, 'x');
      fs.chmodSync(projectPath, 0o000);
      const stdout = execFileSync('node', [MODULE_PATH, 'read-blocking-policy', projectPath]).toString();
      expect(JSON.parse(stdout)).toEqual({ policy: 'all', status: 'absent', raw: null, reason: 'unreadable' });
    });

    describe('--stack: the waiver needs a reachable tracker', () => {
      const run = (extra, env) =>
        JSON.parse(
          execFileSync('node', [MODULE_PATH, 'read-blocking-policy', path.join(tmpDir, 'verification.md'), ...extra], {
            encoding: 'utf8',
            env: { ...process.env, ...(env || {}) },
          })
        );
      const writeStack = (tracker, project) => {
        const f = path.join(tmpDir, 'stack.md');
        fs.writeFileSync(f, `# Stack\n\n## Issue Tracker\n\nTracker: ${tracker}\n${project ? `Project: ${project}\n` : ''}`);
        return f;
      };
      beforeEach(() => {
        fs.writeFileSync(path.join(tmpDir, 'verification.md'), withPolicy('Blocking: must-pass only'));
      });

      test('Tracker: none downgrades to all and names the missing tracker', () => {
        const out = run(['--stack', writeStack('none')]);
        expect(out.policy).toBe('all');
        expect(out.declared).toBe('must-pass');
        expect(out.status).toBe('declared');
        expect(out.waiverRefused).toMatch(/Tracker: none/);
      });

      test('no stack file at all is no tracker', () => {
        const out = run(['--stack', path.join(tmpDir, 'absent-stack.md')]);
        expect(out.policy).toBe('all');
        expect(out.waiverRefused).toMatch(/declares none/);
      });

      test('a reachable (stubbed gh) GitHub tracker keeps must-pass and adds no new keys', () => {
        const bin = path.join(tmpDir, 'bin');
        fs.mkdirSync(bin);
        fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho \'{"name":"r"}\'\nexit 0\n', { mode: 0o755 });
        const out = run(['--stack', writeStack('github', 'o/r')], { PATH: `${bin}:${process.env.PATH}` });
        expect(out).toEqual({ policy: 'must-pass', status: 'declared', raw: 'must-pass only' });
      });

      test('an unreachable GitHub tracker (gh fails) is refused', () => {
        const bin = path.join(tmpDir, 'bin');
        fs.mkdirSync(bin);
        fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho nope >&2\nexit 1\n', { mode: 0o755 });
        const out = run(['--stack', writeStack('github', 'o/r')], { PATH: `${bin}:${process.env.PATH}` });
        expect(out.policy).toBe('all');
        expect(out.waiverRefused).toMatch(/not reachable/);
      });

      test('a declared Linear tracker counts as reachable', () => {
        expect(run(['--stack', writeStack('linear', 'ENS')]).policy).toBe('must-pass');
      });

      test('a declared Linear tracker with no Project is refused', () => {
        const out = run(['--stack', writeStack('linear')]);
        expect(out.policy).toBe('all');
        expect(out.waiverRefused).toMatch(/no Project/);
      });

      test('--stack with no value is no tracker, never an unchecked waiver', () => {
        expect(run(['--stack']).policy).toBe('all');
      });

      test('an all-criteria policy is untouched by --stack', () => {
        fs.writeFileSync(path.join(tmpDir, 'verification.md'), withPolicy('Blocking: all criteria'));
        expect(run(['--stack', writeStack('none')])).toEqual({ policy: 'all', status: 'declared', raw: 'all criteria' });
      });

      test('without --stack the output is unchanged', () => {
        expect(run([])).toEqual({ policy: 'must-pass', status: 'declared', raw: 'must-pass only' });
      });
    });

    test('missing arguments print usage and exit non-zero', () => {
      expect(() => {
        execFileSync('node', [MODULE_PATH, 'read-blocking-policy'], { stdio: 'pipe' });
      }).toThrow();
    });
  });
});

// ---------------------------------------------------------------------------
// recommendCoverageFloor — the floor recommendation (D6, VSET-B001)
// ---------------------------------------------------------------------------

describe('recommendCoverageFloor', () => {
  test('no runs at all -> null', () => {
    expect(recommendCoverageFloor([])).toMatchObject({ eligible: 0, recommended: null, lowest: null });
  });

  test('only non-satisfied runs -> null', () => {
    const runs = [
      { feature: 'a', outcome: 'stalled', criteria: [{ status: 'met' }, { status: 'not_met' }] },
      { feature: 'b', outcome: 'stuck', criteria: [{ status: 'met' }] },
    ];
    expect(recommendCoverageFloor(runs)).toMatchObject({
      eligible: 0,
      recommended: null,
      lowest: null,
    });
  });

  test('the lowest of three satisfied runs (12/12, 3/6, 26/32) rounds down to 0.5', () => {
    const criteriaOf = (met, total) => [
      ...Array.from({ length: met }, () => ({ status: 'met' })),
      ...Array.from({ length: total - met }, () => ({ status: 'not_met' })),
    ];
    const runs = [
      { feature: 'full', outcome: 'satisfied', criteria: criteriaOf(12, 12) },
      { feature: 'half', outcome: 'satisfied', criteria: criteriaOf(3, 6) },
      { feature: 'most', outcome: 'satisfied', criteria: criteriaOf(26, 32) },
    ];
    const result = recommendCoverageFloor(runs);
    expect(result.eligible).toBe(3);
    expect(result.recommended).toBe(0.5);
    expect(result.lowest).toMatchObject({ feature: 'half', proven: 3, total: 6, share: 0.5 });
  });

  test('a share of 0.35 rounds down to 0.35, not 0.3 -- the epsilon guards the float error', () => {
    const criteria = [
      ...Array.from({ length: 7 }, () => ({ status: 'met' })),
      ...Array.from({ length: 13 }, () => ({ status: 'not_met' })),
    ];
    const runs = [{ feature: 'twenty', outcome: 'satisfied', criteria }];
    expect(recommendCoverageFloor(runs).recommended).toBe(0.35);
  });

  test('a satisfied run with total: 0 is excluded from eligibility', () => {
    const runs = [{ feature: 'empty', outcome: 'satisfied', criteria: [] }];
    const result = recommendCoverageFloor(runs);
    expect(result.eligible).toBe(0);
    expect(result.recommended).toBeNull();
    expect(result.runs).toEqual([
      { feature: 'empty', outcome: 'satisfied', proven: 0, total: 0, share: null },
    ]);
  });

  test('throws when runs is not an array', () => {
    expect(() => recommendCoverageFloor(null)).toThrow(TypeError);
  });

  describe('CLI: recommend-coverage-floor', () => {
    let tmpDir;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recommend-coverage-floor-'));
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('reads every */verification-state.json under the directory, skipping ones that fail to parse', () => {
      fs.mkdirSync(path.join(tmpDir, 'feature-a'));
      fs.writeFileSync(
        path.join(tmpDir, 'feature-a', 'verification-state.json'),
        JSON.stringify({
          outcome: 'satisfied',
          criteria: [{ status: 'met' }, { status: 'met' }, { status: 'not_met' }, { status: 'met' }],
        })
      );
      fs.mkdirSync(path.join(tmpDir, 'feature-b'));
      fs.writeFileSync(path.join(tmpDir, 'feature-b', 'verification-state.json'), 'not valid json{');

      const stdout = execFileSync('node', [
        MODULE_PATH,
        'recommend-coverage-floor',
        tmpDir,
      ]).toString();
      const parsed = JSON.parse(stdout);
      expect(parsed.eligible).toBe(1);
      expect(parsed.recommended).toBe(0.75); // 3/4 satisfied, floor(0.75 * 20 + eps)/20 = 0.75
      expect(parsed.skipped).toEqual([
        path.join(tmpDir, 'feature-b', 'verification-state.json'),
      ]);
    });

    test('missing arguments print usage and exit non-zero', () => {
      expect(() => {
        execFileSync('node', [MODULE_PATH, 'recommend-coverage-floor'], { stdio: 'pipe' });
      }).toThrow();
    });
  });
});

// ---------------------------------------------------------------------------
// Mirror parity — packages/core/lib is copied to .claude/lib by plain `cp`,
// not symlinked, so a change to one copy and not the other drifts silently.
// ---------------------------------------------------------------------------

describe('mirror parity', () => {
  const MIRROR_PATH = path.join(
    __dirname,
    '..',
    '..',
    '..',
    '.claude',
    'lib',
    'functional-verification.js'
  );

  test('exists in both packages/core/lib and .claude/lib', () => {
    expect(fs.existsSync(MODULE_PATH)).toBe(true);
    expect(fs.existsSync(MIRROR_PATH)).toBe(true);
  });

  test('the two copies are byte-identical', () => {
    expect(fs.readFileSync(MIRROR_PATH, 'utf8')).toBe(fs.readFileSync(MODULE_PATH, 'utf8'));
  });
});

// ---------------------------------------------------------------------------
// Regressions from the 2026-08-19 LIVE smoke run. Both were found independently
// by two separate reviews inside that run, which is what makes them solid — and
// neither was reachable from unit tests written against the happy path.
// ---------------------------------------------------------------------------

describe('decideNext: missing array fields are rejected, not defaulted', () => {
  const base = { gaps: [], unbuilt: [], previousGaps: null, iteration: 1, cap: 3 };

  test('an omitted `unbuilt` throws and names the field', () => {
    const { unbuilt, ...withoutUnbuilt } = base;
    expect(() => decideNext(withoutUnbuilt)).toThrow(/input\.unbuilt is required/);
  });

  test('an omitted `gaps` throws and names the field', () => {
    const { gaps, ...withoutGaps } = base;
    expect(() => decideNext(withoutGaps)).toThrow(/input\.gaps is required/);
  });

  test('the message says WHY defaulting would be worse', () => {
    // Defaulting `unbuilt` to [] reads as "nothing is unbuilt", so never-built
    // criteria fall through to remediate and reach the debugger — the one thing
    // D14 forbids. The next person to "simplify" this guard needs that in reach.
    const { unbuilt, ...withoutUnbuilt } = base;
    expect(() => decideNext(withoutUnbuilt)).toThrow(/D14/);
  });
});

describe('renderReport: a cell cannot break out of its row', () => {
  const render = (statement) =>
    renderReport({
      feature: 'f', prd: 'p', definitionPath: 'd',
      outcome: 'satisfied', iterations: 1, exercised: '1/1',
      criteria: [{ id: 'FS-1', statement, status: 'met', reason: '' }],
    }).split('\n').find((l) => l.startsWith('| FS-1 '));

  // Count only UNESCAPED pipes — a naive split('|') counts the escaped ones too,
  // which is how a first draft of this test "passed" while measuring nothing.
  const cellBreaks = (row) => row.replace(/\\\|/g, '').split('|').length;
  const PLAIN = cellBreaks(render('plain statement'));

  test('a backslash before a pipe does not shift the columns', () => {
    // The bug: `|` was escaped before `\`, so `\|` became `\\|` — a literal
    // backslash followed by an UNescaped cell break.
    expect(cellBreaks(render('a b\\|c'))).toBe(PLAIN);
  });

  test('a carriage return does not split the row', () => {
    const row = render('before\rafter');
    expect(row).toContain('before after');
    expect(cellBreaks(row)).toBe(PLAIN);
  });

  test('a CRLF collapses to one space, not two', () => {
    expect(render('before\r\nafter')).toContain('before after');
  });
});

// ---------------------------------------------------------------------------
// The shipped verification.md template carries what the loop reads from it (O5, VCON-B008).
// §3.6a resolves lanes, permissions and refresh/full-run commands from these sections by
// NAME; a template edit that drops one would leave every project resolving to the serial,
// nothing-declared defaults with no error anywhere.
// ---------------------------------------------------------------------------

describe('shipped verification.md template content', () => {
  const template = fs.readFileSync(
    path.join(__dirname, '..', 'templates', 'claude-directory', 'rules', 'verification.md'),
    'utf8'
  );

  test('carries the §1a resource-capacity table and its three count rules', () => {
    expect(template).toMatch(/^## 1a\. Resource capacity — how many may exist at once$/m);
    expect(template).toMatch(/\| Resource \| How many may exist at once \| Which environments need it \| How the loop creates and destroys one \|/);
    expect(template).toMatch(/\*\*`N`\*\* — a \*\*pool\*\*/);
    expect(template).toMatch(/\*\*`1`\*\* — a \*\*queue\*\*/);
    expect(template).toMatch(/\*\*`0`\*\* — \*\*must not be touched\.\*\*/);
  });

  test('states the two safety defaults as rules: no row counts as 1, a blank create cell withholds creation', () => {
    expect(template).toMatch(/An environment with no row in this table counts as one resource of its own, with a count\s+of `1`\./);
    expect(template).toMatch(/A blank create\/destroy cell means the loop may not create one, whatever the count says\./);
  });

  test('leaves telling existing instances apart to the project', () => {
    expect(template).toMatch(/When N already exist, say how parallel checks tell them apart\./);
  });

  test('declares data permission per environment, including the preview row', () => {
    expect(template).toMatch(/Loop may WRITE data\?/);
    expect(template).toMatch(/must not be touched/);
    expect(template).toMatch(/^\| preview \|/m);
  });

  test('splits a fast per-iteration refresh from an end-of-run full deploy', () => {
    expect(template).toMatch(/\| Fast refresh \(per iteration\) \| Full deploy \(end of run\) \|/);
  });
});

// ---------------------------------------------------------------------------
// VFIX-B001: CAUSES, the Diagnosis/Next lines, readStopRule, decideFixRound,
// renderFixSummary (docs/TRD/verification-fix-loop.md §3.1, §3.5, D10)
// ---------------------------------------------------------------------------

describe('CAUSES', () => {
  test('is the fixed §3.1 vocabulary, exported for JUDGE_CRITERION_SCHEMA to match exactly', () => {
    expect(CAUSES).toEqual([
      'evidence-missing',
      'evidence-stale',
      'locator-not-found',
      'never-exercised',
      'judged-failed',
      'not-built',
      'environment-unreachable',
      'capability-absent',
    ]);
  });
});

describe('renderReport: Diagnosis and Next lines', () => {
  const criterionWithCause = (id, status, cause) => ({
    id,
    statement: `statement for ${id}`,
    cites: 'FR-1',
    status,
    artifact: null,
    reason: 'because',
    attempts: [],
    blocker: null,
    cause,
  });

  const baseFor = (outcome, criteria) => ({
    feature: 'demo',
    prd: 'docs/PRD/demo.md',
    definitionPath: '.trd-state/demo/success-definition.md',
    outcome,
    reason: 'iteration closed no gaps',
    criteria,
  });

  test('appears under Coverage for stalled, stuck, unbuilt and insufficient-coverage', () => {
    for (const outcome of ['stalled', 'stuck', 'unbuilt', 'insufficient-coverage']) {
      const report = renderReport(
        baseFor(outcome, [criterionWithCause('FS-1', 'not_met', 'evidence-missing')])
      );
      expect(report).toMatch(/\*\*Diagnosis\*\*: /);
      expect(report).toContain(
        '**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`'
      );
      // Diagnosis must render after Coverage, not before.
      expect(report.indexOf('**Coverage**')).toBeLessThan(report.indexOf('**Diagnosis**'));
    }
  });

  test('does not appear for satisfied or not-run', () => {
    for (const outcome of ['satisfied', 'not-run']) {
      const report = renderReport(baseFor(outcome, [criterionWithCause('FS-1', 'met', null)]));
      expect(report).not.toContain('**Diagnosis**');
      expect(report).not.toContain('/refine-verification');
      expect(report).not.toContain('/verify-plan-recovery');
    }
  });

  test('satisfied names the close-or-audit Next (O4, ABFV §3.5); not-run names nothing', () => {
    const satisfied = renderReport(baseFor('satisfied', [criterionWithCause('FS-1', 'met', null)]));
    expect(satisfied).toContain(SATISFIED_NEXT);
    const notRun = renderReport(baseFor('not-run', [criterionWithCause('FS-1', 'met', null)]));
    expect(notRun).not.toContain('**Next**');
  });

  test('counts by cause in descending order', () => {
    const report = renderReport(
      baseFor('stalled', [
        criterionWithCause('FS-1', 'not_met', 'evidence-missing'),
        criterionWithCause('FS-2', 'not_met', 'evidence-missing'),
        criterionWithCause('FS-3', 'not_verifiable', 'environment-unreachable'),
        criterionWithCause('FS-4', 'not_met', 'environment-unreachable'),
        criterionWithCause('FS-5', 'not_met', 'environment-unreachable'),
        criterionWithCause('FS-6', 'not_met', 'environment-unreachable'),
        criterionWithCause('FS-7', 'met', null),
      ])
    );
    const diagnosisLine = report.split('\n').find((l) => l.startsWith('**Diagnosis**'));
    expect(diagnosisLine).toBe(
      '**Diagnosis**: 6 open — 4 environment not reachable, 2 evidence missing'
    );
  });

  test('renders causes in words, not slugs', () => {
    const report = renderReport(
      baseFor('unbuilt', [criterionWithCause('FS-1', 'unbuilt', 'not-built')])
    );
    expect(report).toContain('not built');
    expect(report).not.toContain('not-built');
  });

  test('counts a cause-less row as unrecorded', () => {
    const report = renderReport(
      baseFor('stuck', [criterionWithCause('FS-1', 'not_met', undefined)])
    );
    const diagnosisLine = report.split('\n').find((l) => l.startsWith('**Diagnosis**'));
    expect(diagnosisLine).toBe('**Diagnosis**: 1 open — 1 unrecorded');
  });

  test('never counts a met criterion into Diagnosis', () => {
    const report = renderReport(
      baseFor('stalled', [
        criterionWithCause('FS-1', 'met', null),
        criterionWithCause('FS-2', 'not_met', 'judged-failed'),
      ])
    );
    const diagnosisLine = report.split('\n').find((l) => l.startsWith('**Diagnosis**'));
    expect(diagnosisLine).toBe('**Diagnosis**: 1 open — 1 judged failed');
  });
});

describe('readStopRule', () => {
  const plan = (stopRuleBody) => `# Verification plan: demo

**Written**: 2026-09-27T00:00:00Z by refine-verification
**From run**: stalled at 2/6, report \`.trd-state/demo/verification-report.md\`

## Blockers
| ID | Blocker | Files | After | Unblocks |
|----|---------|-------|-------|----------|
| B1 | fix the thing | \`src/x.js\` | — | SC-3 |

## Stop rule
${stopRuleBody}
`;

  test('reads max-rounds and stop-when-closed-below', () => {
    const result = readStopRule(plan('max-rounds: 5\nstop-when-closed-below: 2\nalways: stop when nothing is left to build'));
    expect(result).toEqual({ maxRounds: 5, closedBelow: 2, errors: [] });
  });

  test('stop-when-closed-below: none reads as null, with no error', () => {
    const result = readStopRule(plan('max-rounds: 3\nstop-when-closed-below: none\nalways: stop when nothing is left to build'));
    expect(result.closedBelow).toBeNull();
    expect(result.errors).toEqual([]);
  });

  test('a missing max-rounds is an error', () => {
    const result = readStopRule(plan('stop-when-closed-below: none\nalways: stop when nothing is left to build'));
    expect(result.maxRounds).toBeNull();
    expect(result.errors.some((e) => /max-rounds/.test(e))).toBe(true);
  });

  test('a non-positive max-rounds is an error', () => {
    for (const bad of ['0', '-1', 'not-a-number']) {
      const result = readStopRule(plan(`max-rounds: ${bad}\nstop-when-closed-below: none\nalways: stop when nothing is left to build`));
      expect(result.maxRounds).toBeNull();
      expect(result.errors.some((e) => /max-rounds/.test(e))).toBe(true);
    }
  });

  test('no "## Stop rule" section at all is an error, not a thrown exception', () => {
    const result = readStopRule('# Verification plan: demo\n\n## Blockers\nnone\n');
    expect(result.maxRounds).toBeNull();
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('reads the LAST "## Stop rule" section, and ignores one inside a fenced block', () => {
    const text = `# Verification plan: demo

Some prose mentioning \`## Stop rule\` inline, followed by a fenced example:

\`\`\`markdown
## Stop rule
max-rounds: 999
\`\`\`

## Stop rule
max-rounds: 4
stop-when-closed-below: none
always: stop when nothing is left to build
`;
    const result = readStopRule(text);
    expect(result.maxRounds).toBe(4);
    expect(result.errors).toEqual([]);
  });
});

// FIX-001: refine-verification.md carries a complete example verification-plan.md, in a
// fenced ```markdown block, so a reader sees a real plan rather than a placeholder-only
// shape. That example must itself be a plan readStopRule() can parse, or the command's own
// documentation would be silently wrong about the one section this file's own parser reads.
describe("refine-verification.md's example plan", () => {
  const COMMAND_PATH = path.join(
    __dirname, '..', 'commands', 'refine-verification.md'
  );

  function extractExamplePlan(commandText) {
    const match = /^[ \t]*```markdown\n([\s\S]*?# Verification plan:[\s\S]*?)\n[ \t]*```/m.exec(
      commandText
    );
    if (!match) {
      throw new Error('no fenced example verification plan found in refine-verification.md');
    }
    // The fence sits inside a bullet list in the source doc, so every line carries the
    // bullet's indentation. Strip the common leading whitespace so the extracted text is a
    // real verification-plan.md, not one where every line is shifted right.
    return match[1]
      .split('\n')
      .map((line) => line.replace(/^  /, ''))
      .join('\n');
  }

  test('the fenced example plan is present and readStopRule() parses its stop rule', () => {
    const commandText = fs.readFileSync(COMMAND_PATH, 'utf8');
    const examplePlan = extractExamplePlan(commandText);

    const result = readStopRule(examplePlan);

    expect(result.errors).toEqual([]);
    expect(result.maxRounds).toBe(3);
    expect(result.closedBelow).toBe(1);
  });

  test('sanity: readStopRule() reports an error when the example is missing its max-rounds line', () => {
    const commandText = fs.readFileSync(COMMAND_PATH, 'utf8');
    const examplePlan = extractExamplePlan(commandText);
    const withoutMaxRounds = examplePlan
      .split('\n')
      .filter((line) => !/^max-rounds:/.test(line.trim()))
      .join('\n');

    const result = readStopRule(withoutMaxRounds);

    expect(result.maxRounds).toBeNull();
    expect(result.errors.some((e) => /max-rounds/.test(e))).toBe(true);
  });
});

describe('decideFixRound', () => {
  const base = { round: 1, maxRounds: 5, closedBelow: null, closedThisRound: 2, buildableOpen: 3 };

  test('continues when buildable work remains, under the round cap, and above the closed-below floor', () => {
    expect(decideFixRound(base)).toMatchObject({ action: 'continue' });
  });

  test('stops when nothing buildable is left, even mid-cap', () => {
    const result = decideFixRound({ ...base, buildableOpen: 0 });
    expect(result).toMatchObject({ action: 'stop', reason: 'nothing left to build' });
  });

  test('stops when the round has reached max-rounds', () => {
    const result = decideFixRound({ ...base, round: 5, maxRounds: 5 });
    expect(result.action).toBe('stop');
    expect(result.reason).toMatch(/max-rounds/);
  });

  test('stops when fewer criteria closed this round than stop-when-closed-below', () => {
    const result = decideFixRound({ ...base, closedBelow: 3, closedThisRound: 1 });
    expect(result.action).toBe('stop');
    expect(result.reason).toMatch(/closed-below|closed 1/);
  });

  test('round 0 (blockers only) is not judged by the closed-below floor', () => {
    const result = decideFixRound({ ...base, round: 0, closedBelow: 1, closedThisRound: 0 });
    expect(result.action).toBe('continue');
  });

  test('the closed-below floor never fires when closedBelow is null (no such rule)', () => {
    const result = decideFixRound({ ...base, closedBelow: null, closedThisRound: 0 });
    expect(result.action).toBe('continue');
  });

  test('evaluation order: nothing-buildable wins even when the round is also past max-rounds', () => {
    const result = decideFixRound({ ...base, buildableOpen: 0, round: 5, maxRounds: 5 });
    expect(result.reason).toBe('nothing left to build');
  });

  test('throws on a missing field, as decideNext does', () => {
    const { buildableOpen, ...withoutBuildableOpen } = base;
    expect(() => decideFixRound(withoutBuildableOpen)).toThrow(/buildableOpen/);

    const { round, ...withoutRound } = base;
    expect(() => decideFixRound(withoutRound)).toThrow(/round/);

    const { maxRounds, ...withoutMaxRounds } = base;
    expect(() => decideFixRound(withoutMaxRounds)).toThrow(/maxRounds/);

    const { closedThisRound, ...withoutClosedThisRound } = base;
    expect(() => decideFixRound(withoutClosedThisRound)).toThrow(/closedThisRound/);

    const { closedBelow, ...withoutClosedBelow } = base;
    expect(() => decideFixRound(withoutClosedBelow)).toThrow(/closedBelow/);
  });

  test('an explicit closedBelow: null is accepted, distinct from a missing key', () => {
    expect(() => decideFixRound({ ...base, closedBelow: null })).not.toThrow();
  });
});

describe('renderFixSummary', () => {
  test('renders one row per round: tasks promoted, criteria closed, still open', () => {
    const md = renderFixSummary({
      rounds: [
        { round: 1, tasksPromoted: 2, criteriaClosed: 3, criteriaOpen: 5 },
        { round: 2, tasksPromoted: 1, criteriaClosed: 1, criteriaOpen: 4 },
      ],
      criteria: [],
    });
    expect(md).toContain('## Fix run');
    expect(md).toMatch(/\| Round \| Tasks promoted \| Criteria closed \| Still open \|/);
    expect(md).toContain('| 1 | 2 | 3 | 5 |');
    expect(md).toContain('| 2 | 1 | 1 | 4 |');
  });

  test('lists every non-met criterion with status, cause and stop reason', () => {
    const md = renderFixSummary({
      rounds: [{ round: 1, tasksPromoted: 1, criteriaClosed: 1, criteriaOpen: 2 }],
      criteria: [
        {
          id: 'FS-2',
          statement: 'a repeated submit does not create two orders',
          status: 'not_met',
          cause: 'evidence-missing',
          stopReason: 'not buildable by cause',
        },
        {
          id: 'FS-3',
          statement: 'mobile push notifications are delivered within 5s',
          status: 'not_verifiable',
          cause: 'environment-unreachable',
          stopReason: 'not verifiable here',
        },
      ],
    });
    expect(md).toContain('FS-2');
    expect(md).toContain('not_met');
    expect(md).toContain('evidence missing');
    expect(md).toContain('not buildable by cause');
    expect(md).toContain('FS-3');
    expect(md).toContain('environment not reachable');
    expect(md).toContain('not verifiable here');
  });

  test('a blank or missing stop reason renders a visible placeholder, never an empty cell', () => {
    const md = renderFixSummary({
      rounds: [],
      criteria: [
        { id: 'FS-7', statement: 'x', status: 'not_met', cause: 'judged-failed', stopReason: '' },
        { id: 'FS-8', statement: 'y', status: 'not_met', cause: 'judged-failed' },
      ],
    });
    const rows = md.split('\n').filter((l) => /^\| FS-[78] /.test(l));
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatch(/\| no stop reason recorded \|$/);
    }
  });

  test('a cause-less criterion renders unrecorded, never guessed', () => {
    const md = renderFixSummary({
      rounds: [],
      criteria: [
        {
          id: 'FS-9',
          statement: 'x',
          status: 'not_met',
          cause: null,
          stopReason: 'stop rule reached',
        },
      ],
    });
    expect(md).toContain('unrecorded');
  });

  test('empty rounds and criteria render without a broken table', () => {
    const md = renderFixSummary({ rounds: [], criteria: [] });
    expect(md).toContain('## Fix run');
    expect(md).toContain('_No rounds ran._');
    expect(md).toContain('_None still open._');
  });

  test('throws when rounds or criteria are missing', () => {
    expect(() => renderFixSummary({ criteria: [] })).toThrow(/rounds/);
    expect(() => renderFixSummary({ rounds: [] })).toThrow(/criteria/);
  });

  test('renders a round recorded in the shape verify-build.md step 5 documents', () => {
    // The command's documented record shape is the contract the renderer reads; a rename on
    // either side renders a blank table, so pin the command text to the renderer's field names.
    const cmd = fs.readFileSync(path.join(__dirname, '..', 'commands', 'verify-build.md'), 'utf8');
    const m = cmd.match(/Append `\{ ([^}]+) \}` to\s+`functional_verification\.fix\.rounds`/);
    expect(m).not.toBeNull();
    const fields = m[1].split(',').map((f) => f.trim());
    expect(fields).toEqual(expect.arrayContaining(['round', 'tasksPromoted', 'criteriaClosed', 'criteriaOpen']));
    const md = renderFixSummary({
      rounds: [{ round: 1, tasksPromoted: 2, criteriaClosed: 3, criteriaOpen: 5, buildable: 4 }],
      criteria: [],
    });
    expect(md).toContain('| 1 | 2 | 3 | 5 |');
  });
});

describe('CLI: decide-fix-round and render-fix-summary', () => {
  test('decide-fix-round subcommand: JSON in, JSON object out', () => {
    const input = JSON.stringify({
      round: 1,
      maxRounds: 5,
      closedBelow: null,
      closedThisRound: 2,
      buildableOpen: 3,
    });
    const stdout = execFileSync('node', [MODULE_PATH, 'decide-fix-round', input]).toString();
    const parsed = JSON.parse(stdout);
    expect(parsed.action).toBe('continue');
  });

  test('render-fix-summary subcommand: JSON in, markdown out (not JSON)', () => {
    const input = JSON.stringify({
      rounds: [{ round: 1, tasksPromoted: 1, criteriaClosed: 1, criteriaOpen: 0 }],
      criteria: [],
    });
    const stdout = execFileSync('node', [MODULE_PATH, 'render-fix-summary', input]).toString();
    expect(stdout).toContain('## Fix run');
    expect(() => JSON.parse(stdout)).toThrow();
  });
});

describe('the existing functional-verification.test.js cases still pass', () => {
  test('sanity: decideNext and renderReport basics are untouched by the VFIX-B001 changes', () => {
    expect(
      decideNext({ iteration: 1, gaps: [], unbuilt: [], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] })
    ).toMatchObject({ action: 'exit-satisfied' });
    expect(renderReport({
      feature: 'demo',
      prd: 'docs/PRD/demo.md',
      definitionPath: '.trd-state/demo/success-definition.md',
      outcome: 'satisfied',
      reason: 'all criteria met',
      criteria: [],
    })).toContain('# Functional Verification Report: demo');
  });
});


// ---------------------------------------------------------------------------
// Must pass (docs/TRD/verification-must-pass.md, VMP-B001): decideNext step, mustPassCoverage,
// the must-pass-coverage CLI and the report line
// ---------------------------------------------------------------------------

describe('decideNext: the must-pass step (D8, D9, D10)', () => {
  const clean = { iteration: 1, gaps: [], unbuilt: [], previousGaps: null, met: ['FS-1'], total: 2, refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };

  test('a base exit-satisfied with an unproven must-pass criterion becomes exit-must-pass-unproven', () => {
    const r = decideNext({ ...clean, mustPass: ['FS-2'], mustPassUncovered: [] });
    expect(r.action).toBe('exit-must-pass-unproven');
    expect(r.reason).toContain('FS-2');
  });

  test('without must-pass the same input is exit-satisfied', () => {
    expect(decideNext({ ...clean, mustPass: [], mustPassUncovered: [] }).action).toBe('exit-satisfied');
  });

  test('a must-pass criterion that is met does not block', () => {
    expect(decideNext({ ...clean, mustPass: ['FS-1'], mustPassUncovered: [] }).action).toBe('exit-satisfied');
  });

  test('an uncovered objective alone blocks and is named in the reason', () => {
    const r = decideNext({ ...clean, mustPass: [], mustPassUncovered: ['O3'] });
    expect(r.action).toBe('exit-must-pass-unproven');
    expect(r.reason).toContain('O3');
  });

  test('a must-pass criterion in gaps still remediates / stalls / sticks', () => {
    const base = { iteration: 1, gaps: ['FS-2'], unbuilt: [], previousGaps: null, met: ['FS-1'], mustPass: ['FS-2'], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };
    expect(decideNext(base).action).toBe('remediate');
    expect(decideNext({ ...base, iteration: 2, previousGaps: ['FS-2'] }).action).toBe('exit-stalled');
    expect(decideNext({ ...base, iteration: 3 }).action).toBe('exit-stuck');
  });

  test('a must-pass criterion in unbuilt still exits unbuilt', () => {
    const r = decideNext({ iteration: 1, gaps: [], unbuilt: ['FS-2'], previousGaps: null, met: [], mustPass: ['FS-2'], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] });
    expect(r.action).toBe('exit-unbuilt');
  });

  test('a missed floor wins (D9) and its reason names the ratio, the floor and the unproven ids', () => {
    const r = decideNext({
      ...clean, total: 10, coverageFloor: 0.5, mustPass: ['FS-2'], mustPassUncovered: ['O3'],
    });
    expect(r.action).toBe('exit-insufficient-coverage');
    expect(r.reason).toMatch(/1\/10/);
    expect(r.reason).toMatch(/50%/);
    expect(r.reason).toContain('FS-2');
    expect(r.reason).toContain('O3');
  });

  test('a floor that is cleared leaves the must-pass outcome in place', () => {
    const r = decideNext({ ...clean, total: 2, coverageFloor: 0.5, mustPass: ['FS-2'], mustPassUncovered: [] });
    expect(r.action).toBe('exit-must-pass-unproven');
  });

  test('a missed floor with every must-pass proven adds nothing to the reason', () => {
    const r = decideNext({ ...clean, total: 10, coverageFloor: 0.5, mustPass: ['FS-1'], mustPassUncovered: [] });
    expect(r.action).toBe('exit-insufficient-coverage');
    expect(r.reason).not.toMatch(/must.pass/i);
  });

  test.each([['mustPass'], ['mustPassUncovered']])('an absent %s throws TypeError (D10)', (key) => {
    const input = { ...clean, mustPass: [], mustPassUncovered: [] };
    delete input[key];
    expect(() => decideNext(input)).toThrow(TypeError);
    expect(() => decideNext(input)).toThrow(new RegExp(`input\\.${key} is required`));
    expect(() => decideNext({ ...input, [key]: 'FS-1' })).toThrow(TypeError);
  });
});

describe('mustPassCoverage (D6)', () => {
  const objectives = [
    { id: 'O3', text: 'three' },
    { id: 'O4', text: 'four' },
  ];

  test('lists must-pass criteria, uncovered objectives and unknown ids', () => {
    const r = mustPassCoverage({
      objectives,
      criteria: [
        { id: 'FS-1', mustPass: 'O3' },
        { id: 'FS-2', mustPass: '' },
        { id: 'FS-3', mustPass: 'O9' },
      ],
    });
    expect(r.criteria).toEqual(['FS-1']);
    expect(r.uncovered).toEqual([{ id: 'O4', text: 'four' }]);
    expect(r.unknown).toEqual([{ criterion: 'FS-3', objective: 'O9' }]);
  });

  test('a comma-separated cell covers two objectives', () => {
    const r = mustPassCoverage({ objectives, criteria: [{ id: 'FS-1', mustPass: 'O3, O4' }] });
    expect(r.criteria).toEqual(['FS-1']);
    expect(r.uncovered).toEqual([]);
    expect(r.unknown).toEqual([]);
  });

  test('a cell naming one known and one unknown id still counts as must-pass', () => {
    const r = mustPassCoverage({ objectives, criteria: [{ id: 'FS-1', mustPass: 'O3, O9' }] });
    expect(r.criteria).toEqual(['FS-1']);
    expect(r.unknown).toEqual([{ criterion: 'FS-1', objective: 'O9' }]);
  });

  test('no criteria leaves every objective uncovered', () => {
    expect(mustPassCoverage({ objectives, criteria: [] }).uncovered).toEqual(objectives);
  });
});

describe('CLI: must-pass-coverage (D6, D11)', () => {
  const run = (def) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpc-'));
    const trd = path.join(dir, 'trd.md');
    const definition = path.join(dir, 'definition.md');
    fs.writeFileSync(trd, [
      '# T', '', '## Objectives', '',
      '| ID | Objective | Must pass |', '|----|-----------|-----------|',
      '| O1 | first | yes |', '| O2 | second | |', '| O3 | third | **Yes** |', '',
    ].join('\n'));
    fs.writeFileSync(definition, def);
    return JSON.parse(execFileSync('node', [MODULE_PATH, 'must-pass-coverage', '--trd', trd, '--definition', definition]).toString());
  };

  test('reads both files and returns the §3.3 shape', () => {
    const r = run([
      '# D', '',
      '| ID | Functional statement | Cites | Evidence | Derivation | Tier 1 | Parts | Must pass |',
      '|----|----|----|----|----|----|----|----|',
      '| FS-1 | a | c | e | [read] | locator | | O1 |',
      '| FS-2 | b | c | e | [read] | locator | | |',
      '| FS-3 | c | c | e | [read] | locator | | O7 |', '',
    ].join('\n'));
    expect(r.criteria).toEqual(['FS-1']);
    expect(r.uncovered).toEqual([{ id: 'O3', text: 'third' }]);
    expect(r.unknown).toEqual([{ criterion: 'FS-3', objective: 'O7' }]);
  });

  test('a definition with no Must pass column fails closed: every must-pass objective is uncovered', () => {
    const r = run([
      '# D', '',
      '| ID | Functional statement | Cites | Evidence | Derivation | Tier 1 | Parts |',
      '|----|----|----|----|----|----|----|',
      '| FS-1 | a | c | e | [read] | locator | |', '',
    ].join('\n'));
    expect(r.criteria).toEqual([]);
    expect(r.uncovered.map((o) => o.id)).toEqual(['O1', 'O3']);
  });

  test('missing flags print usage and exit non-zero', () => {
    const r = spawnSync('node', [MODULE_PATH, 'must-pass-coverage'], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/must-pass-coverage/);
  });
});

describe('renderReport: the must-pass line and outcome (D13)', () => {
  const crit = (id, status, extra = {}) => ({
    id, statement: `s ${id}`, cites: 'c', status, artifact: null, reason: null, attempts: [], blocker: null, ...extra,
  });
  const input = (over) => ({
    feature: 'demo', prd: 'docs/PRD/demo.md', definitionPath: 'd.md',
    outcome: 'satisfied', reason: 'r', criteria: [crit('FS-1', 'met')], ...over,
  });

  test('with both lists empty (or absent) the report has no Must pass line and is byte-identical', () => {
    const plain = renderReport(input({}));
    expect(plain).not.toContain('**Must pass**');
    expect(renderReport(input({ mustPass: [], mustPassUncovered: [] }))).toBe(plain);
  });

  test('a causes input renders a Causes section; an input without it is byte-identical (causes D19)', () => {
    const crits = [crit('FS-1', 'not_met', { kind: 'build-defect', causeKey: 'k' }), crit('FS-2', 'not_met', { kind: 'build-defect', causeKey: 'k', awaiting: 'regression' })];
    const plain = renderReport(input({ outcome: 'stuck', criteria: [crit('FS-1', 'not_met'), crit('FS-2', 'not_met')] }));
    expect(plain).not.toContain('## Causes');
    expect(plain).not.toContain('awaiting');
    expect(renderReport(input({ outcome: 'stuck', criteria: [crit('FS-1', 'not_met'), crit('FS-2', 'not_met')], causes: [] }))).toBe(plain);
    const out = renderReport(input({
      outcome: 'unbuilt', criteria: crits,
      causes: [{ key: 'k', representative: 'FS-1', members: ['FS-1', 'FS-2'], status: 'closed', closedAt: 2 }],
    }));
    expect(out).toContain('## Causes');
    expect(out).toContain('| k | FS-1 | 2 (FS-1, FS-2) | closed at iteration 2, 1 member awaiting the regression pass |');
    expect(out).toContain('awaiting the regression pass, not re-checked');
  });

  describe('the Regression pass section (one-full-regression-pass-at-the-end D14)', () => {
    const record = {
      rounds: [
        {
          round: 1, iteration: 3,
          scope: [
            { id: 'FS-1', reason: 'covers-changed', files: ['src/a.js'] },
            { id: 'FS-2', reason: 'changes-unknown' },
            { id: 'FS-3', reason: 'no-covers' },
          ],
          caught: ['FS-1'],
          debug: { causes: ['k1'], filesChanged: ['src/b.js'] },
        },
        { round: 2, iteration: 3, scope: [{ id: 'FS-1', reason: 'sent-to-debug' }], caught: [] },
      ],
      notRewalked: ['FS-4'],
      unclaimedChanges: ['docs/x.md'],
      gateBeforeEdits: true,
    };
    const crits = () => [
      crit('FS-1', 'not_met', { kind: 'build-defect', reason: 'broke' }),
      crit('FS-2', 'met', { artifact: 'a', provenAt: 3, regression: 1 }),
      crit('FS-3', 'met', { artifact: 'b', provenAt: 2 }),
      crit('FS-4', 'not_met', { kind: 'evidence-gap', settled: 'regression-unchecked', reason: 'no capture' }),
    ];

    test('renders each round, the caught ids, the repair round, not-re-walked and unclaimed files', () => {
      const out = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: record }));
      expect(out).toContain('## Regression pass');
      expect(out).toContain('### Round 1 (iteration 3)');
      expect(out).toContain('| FS-1 | covers-changed | src/a.js |');
      expect(out).toContain('| FS-2 | changes-unknown |  |');
      expect(out).toContain('Caught: FS-1');
      expect(out).toContain('Repair round: causes k1; files changed: src/b.js');
      expect(out).toContain('### Round 2 (iteration 3)');
      expect(out).toContain('| FS-1 | sent-to-debug |  |');
      expect(out).toContain('Not re-walked (covered files unchanged): FS-4');
      expect(out).toContain('Changed files no criterion covers: docs/x.md');
    });

    test('gateBeforeEdits renders the D12 sentence, and only when true', () => {
      const withGate = renderReport(input({ criteria: crits(), regression: record }));
      expect(withGate).toContain('The full-environment gate ran before the repair round');
      const without = renderReport(input({ criteria: crits(), regression: { ...record, gateBeforeEdits: false } }));
      expect(without).not.toContain('full-environment gate ran before');
    });

    test('Proven at and Not Met rows carry the regression wording; others stay bare', () => {
      const out = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: record }));
      expect(out).toContain('| FS-2 | s FS-2 | a | iteration 3 (regression pass 1) |');
      expect(out).toContain('| FS-3 | s FS-3 | b | 2 |');
      expect(out).toContain('broke — caught by the regression pass (was met earlier in the run)');
    });

    test('a caught cause-member is not described as met earlier', () => {
      const rec = { ...record, rounds: [{ ...record.rounds[0], scope: [{ id: 'FS-1', reason: 'cause-member' }], caught: ['FS-1'] }] };
      const out = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: rec }));
      expect(out).not.toContain('was met earlier in the run');
      expect(out).toContain('broke — still failing in the regression pass (its cause was fixed while it was not re-checked)');
    });

    test('an input with no regression key renders byte-identically', () => {
      const base = input({ outcome: 'stuck', criteria: crits() });
      const plain = renderReport(base);
      expect(plain).not.toContain('Regression pass');
      expect(plain).not.toContain('caught by the regression pass');
      expect(renderReport({ ...base, regression: undefined })).toBe(plain);
      expect(renderReport({ ...base, regression: null })).toBe(plain);
      expect(plain).toContain('| FS-2 | s FS-2 | a | 3 |');
    });

    test('a round carrying scopeWord and counts prints the Scope line (D12)', () => {
      const rec = { ...record, rounds: [{ ...record.rounds[0], scopeWord: 'targeted', counts: { 'covers-changed': 2, 'no-covers': 1 } }, record.rounds[1]] };
      const out = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: rec }));
      expect(out).toContain('Scope: targeted — re-checked 3: covers-changed 2, no-covers 1');
      expect(out.match(/^Scope: /gm)).toHaveLength(1);
      expect(out.indexOf('### Round 1')).toBeLessThan(out.indexOf('Scope: targeted'));
    });

    test('an empty scope prints Scope: none, and rounds without the fields render as before', () => {
      const rec = { ...record, rounds: [{ round: 1, iteration: 3, scope: [], caught: [], scopeWord: 'none', counts: {} }] };
      expect(renderReport(input({ criteria: crits(), regression: rec }))).toContain('Scope: none — re-checked 0');
      const plain = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: record }));
      expect(plain).not.toContain('Scope:');
    });

    test('a regression-unchecked entry is listed in the section, not under definition problems', () => {
      const out = renderReport(input({ outcome: 'stuck', criteria: crits(), regression: record }));
      expect(out).toContain('Captures the pass could not make');
      expect(out).toContain('| FS-4 | s FS-4 | no capture |');
      expect(out).not.toContain('## Evidence gaps (definition problems)');
    });

    test('tolerates malformed record fields and escapes cells', () => {
      const out = renderReport(input({
        regression: { rounds: [{ round: 1, iteration: 1, scope: 'x', caught: 7, debug: { causes: null, filesChanged: 'no' } }, null], notRewalked: 'a', unclaimedChanges: ['a|b'] },
      }));
      expect(out).toContain('## Regression pass');
      expect(out).toContain('Repair round: causes _none_; files changed: unknown');
      expect(out).toContain('a\\|b');
      expect(() => renderReport(input({ regression: { rounds: 'x' } }))).not.toThrow();
    });

    test('the section sits before Evidence gaps and Evidence', () => {
      const out = renderReport(input({
        outcome: 'stuck', regression: record,
        criteria: [crit('FS-1', 'not_met', { kind: 'evidence-gap', settled: 'definition-problem', reason: 'r' }), crit('FS-2', 'met', { image: 'i.png' })],
      }));
      const at = (h) => out.indexOf(h);
      expect(at('## Regression pass')).toBeGreaterThan(-1);
      expect(at('## Regression pass')).toBeLessThan(at('## Evidence gaps (definition problems)'));
    });
  });

  test('the new outcome renders its label, Diagnosis and the refine-verification Next line', () => {
    const out = renderReport(input({
      outcome: 'must-pass-unproven',
      criteria: [crit('FS-1', 'met'), crit('FS-2', 'not_verifiable', { cause: 'environment-unreachable' })],
      mustPass: ['FS-2'],
    }));
    expect(out).toContain('**Outcome**: Must-Pass Unproven');
    expect(out).toContain('**Diagnosis**: 1 open');
    expect(out).toContain('**Next**: refine the plan with `/refine-verification`');
  });

  test('the line says k of n proven, names unproven ids with status, and uncovered objectives', () => {
    const out = renderReport(input({
      outcome: 'must-pass-unproven',
      criteria: [crit('FS-1', 'met'), crit('FS-2', 'not_verifiable')],
      mustPass: ['FS-1', 'FS-2'],
      mustPassUncovered: [{ id: 'O5', text: 'five' }],
    }));
    const line = out.split('\n').find((l) => l.startsWith('**Must pass**'));
    expect(line).toBe('**Must pass**: 1 of 2 proven — unproven: FS-2 (not verifiable) — no criterion for: O5');
    const lines = out.split('\n');
    expect(lines.indexOf(line)).toBe(lines.findIndex((l) => l.startsWith('**Coverage**')) + 1);
  });

  test('a must-pass id absent from criteria renders as missing and does not throw', () => {
    const out = renderReport(input({ mustPass: ['FS-9'] }));
    expect(out).toContain('**Must pass**: 0 of 1 proven — unproven: FS-9 (missing)');
  });

  test('ids and objective text cannot break the line', () => {
    const out = renderReport(input({ mustPass: ['FS-1'], mustPassUncovered: [{ id: 'O|5', text: 'x' }] }));
    expect(out).toContain('O\\|5');
  });
});

// ---------------------------------------------------------------------------
// renderReport: images, the Screenshots line, the UI flag, the Evidence section
// (docs/TRD/verification-report-images.md D7, D8)
describe('renderReport: report images (RIMG-B001)', () => {
  const crit = (id, status, extra = {}) => ({
    id, statement: `s ${id}`, cites: 'c', status, artifact: null, reason: null, attempts: [], blocker: null, ...extra,
  });
  const input = (criteria, over = {}) => ({
    feature: 'demo', prd: 'docs/PRD/demo.md', definitionPath: 'd.md',
    outcome: 'satisfied', reason: 'r', criteria, ...over,
  });
  const lineOf = (out, prefix) => out.split('\n').find((l) => l.startsWith(prefix));

  // Golden: captured from the renderer BEFORE this change, from a fixture that reaches every
  // section. Both the bare input and the input with every new field null/false must equal it.
  const GOLDEN_INPUT = {
    "feature": "demo",
    "prd": "docs/PRD/demo.md",
    "definitionPath": ".trd-state/demo/success-definition.md",
    "outcome": "must-pass-unproven",
    "reason": "one must-pass criterion is unproven",
    "criteria": [
      {
        "id": "FS-1",
        "statement": "statement FS-1 | pipe",
        "cites": "c",
        "status": "met",
        "artifact": "evidence/FS-1/out.txt",
        "reason": null,
        "attempts": [],
        "blocker": null,
        "provenAt": 1
      },
      {
        "id": "FS-2",
        "statement": "statement FS-2 | pipe",
        "cites": "c",
        "status": "met",
        "artifact": "evidence/FS-2/shot.png",
        "reason": null,
        "attempts": [],
        "blocker": null
      },
      {
        "id": "FS-3",
        "statement": "statement FS-3 | pipe",
        "cites": "c",
        "status": "not_met",
        "artifact": null,
        "reason": "wrong",
        "attempts": [
          {
            "iteration": 1,
            "result": "nope"
          }
        ],
        "blocker": "b",
        "tier1": "failed",
        "cause": "defect"
      },
      {
        "id": "FS-4",
        "statement": "statement FS-4 | pipe",
        "cites": "c",
        "status": "not_verifiable",
        "artifact": null,
        "reason": "no env",
        "attempts": [],
        "blocker": null,
        "cause": "environment-unreachable"
      },
      {
        "id": "FS-5",
        "statement": "statement FS-5 | pipe",
        "cites": "c",
        "status": "unbuilt",
        "artifact": null,
        "reason": "absent",
        "attempts": [],
        "blocker": null
      },
      {
        "id": "FS-6",
        "statement": "statement FS-6 | pipe",
        "cites": "c",
        "status": "not-met",
        "artifact": null,
        "reason": "typo status",
        "attempts": [],
        "blocker": null
      }
    ],
    "finalEnvironmentRun": {
      "command": "make",
      "status": "fail"
    },
    "mustPass": [
      "FS-3",
      "FS-9"
    ],
    "mustPassUncovered": [
      {
        "id": "O5",
        "text": "five"
      }
    ]
  };
  const GOLDEN = "# Functional Verification Report: demo\n\n**Source PRD**: docs/PRD/demo.md\n**Success definition**: .trd-state/demo/success-definition.md\n**Outcome**: Must-Pass Unproven (final full-environment run FAILED)\n**Reason**: one must-pass criterion is unproven\n**Criteria**: 6 total — 2 met, 1 not met, 1 not verifiable, 1 unbuilt, 1 unrecognised status\n**Coverage**: 2 of 6 proven — uncovered: FS-3, FS-4, FS-5, FS-6\n**Must pass**: 0 of 2 proven — unproven: FS-3 (not met), FS-9 (missing) — no criterion for: O5\n**Diagnosis**: 4 open — 2 unrecorded, 1 environment not reachable, 1 defect\n**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`\n\n## Unrecognised Status\n\nThese criteria carry a status that is none of `met` / `not_met` / `not_verifiable` / `unbuilt`. No verdict has been assigned to them and none is implied here — the report renders them so they cannot go missing, and whoever composed the report input has to resolve them.\n\n| ID | Statement | Status as written | Reason |\n|----|-----------|-------------------|--------|\n| FS-6 | statement FS-6 \\| pipe | not-met | typo status |\n\n## Unbuilt\n\nImplementation did not deliver these criteria. The loop stopped rather than debugging absent code (D14).\n\n| ID | Statement | Reason |\n|----|-----------|--------|\n| FS-5 | statement FS-5 \\| pipe | absent |\n\n## Met\n\n| ID | Statement | Artifact | Proven at |\n|----|-----------|----------|-----------|\n| FS-1 | statement FS-1 \\| pipe | evidence/FS-1/out.txt | 1 |\n| FS-2 | statement FS-2 \\| pipe | evidence/FS-2/shot.png |  |\n\n## Not Met\n\n| ID | Statement | Tier 1 | Reason | Blocker | Attempts |\n|----|-----------|--------|--------|---------|----------|\n| FS-3 | statement FS-3 \\| pipe | failed | wrong | b | iter 1: nope |\n\n## Not Verifiable\n\n| ID | Statement | Reason |\n|----|-----------|--------|\n| FS-4 | statement FS-4 \\| pipe | no env |\n";

  test('golden: the pre-change output is reproduced byte for byte with no new fields', () => {
    expect(renderReport(GOLDEN_INPUT)).toBe(GOLDEN);
  });

  test('golden: still reproduced with ui:false, image:null, imageExcluded:null on every criterion', () => {
    const withNulls = {
      ...GOLDEN_INPUT,
      criteria: GOLDEN_INPUT.criteria.map((c) => ({ ...c, ui: false, image: null, imageExcluded: null })),
    };
    expect(renderReport(withNulls)).toBe(GOLDEN);
  });

  test('no Screenshots line, Evidence section or flag when nothing carries an image field', () => {
    const out = renderReport(input([crit('FS-1', 'met', { artifact: 'evidence/FS-1/a.txt' })]));
    expect(out).not.toContain('**Screenshots**');
    expect(out).not.toContain('## Evidence');
    expect(out).not.toContain('without a screenshot');
  });

  test('a criterion with an image renders exactly one image in Evidence; a text-only one renders none', () => {
    const out = renderReport(input([
      crit('FS-1', 'met', { artifact: 'evidence/FS-1/a.txt', image: 'evidence/FS-1/shot.png' }),
      crit('FS-2', 'met', { artifact: 'evidence/FS-2/a.txt' }),
    ]));
    expect(out.match(/!\[/g)).toHaveLength(1);
    expect(out).toContain('![FS-1](evidence/FS-1/shot.png)');
    expect(out).toContain('## Evidence');
    expect(out).toContain('### FS-1 — s FS-1 (met)');
    expect(out).not.toContain('### FS-2');
    expect(lineOf(out, '**Screenshots**')).toBe('**Screenshots**: 1 shown');
  });

  test('Evidence is the last section, after Not Verifiable', () => {
    const out = renderReport(input([crit('FS-1', 'met', { image: 'evidence/a.png' })]));
    expect(out.indexOf('## Not Verifiable')).toBeLessThan(out.indexOf('## Evidence'));
    expect(out.indexOf('## Evidence')).toBeGreaterThan(out.indexOf('## Not Met'));
  });

  test('a met ui criterion with no image is flagged in its Met row and on the Screenshots line', () => {
    const out = renderReport(input([crit('FS-1', 'met', { ui: true, artifact: 'evidence/FS-1/a.txt' })]));
    expect(out).toContain('| FS-1 | s FS-1 | evidence/FS-1/a.txt — UI criterion proven without a screenshot |');
    expect(lineOf(out, '**Screenshots**')).toBe(
      '**Screenshots**: 0 shown — 1 UI criteria proven without a screenshot: FS-1'
    );
  });

  test('the same ui criterion with an image, and a non-ui criterion with none, are not flagged', () => {
    const out = renderReport(input([
      crit('FS-1', 'met', { ui: true, image: 'evidence/FS-1/s.png', artifact: 'evidence/FS-1/s.png' }),
      crit('FS-2', 'met', { ui: false, artifact: 'evidence/FS-2/a.txt' }),
    ]));
    expect(out).not.toContain('without a screenshot');
    expect(lineOf(out, '**Screenshots**')).toBe('**Screenshots**: 1 shown');
  });

  test('a ui criterion that is not met and has no image opens the gate: 0 shown, no flags', () => {
    const out = renderReport(input([crit('FS-1', 'not_met', { ui: true })], { outcome: 'stalled' }));
    expect(lineOf(out, '**Screenshots**')).toBe('**Screenshots**: 0 shown');
    expect(out).not.toContain('without a screenshot');
    expect(out).toContain('## Evidence');
  });

  test('an imageExcluded criterion renders no image and is in the left-out table with its reason', () => {
    const out = renderReport(input([
      crit('FS-1', 'met', { ui: true, imageExcluded: 'shows a token' }),
    ]));
    expect(out).not.toContain('![');
    expect(out).toContain('| ID | Image left out because |');
    expect(out).toContain('| FS-1 | shows a token |');
    expect(lineOf(out, '**Screenshots**')).toBe(
      '**Screenshots**: 0 shown — 1 UI criteria proven without a screenshot: FS-1 — 1 left out: FS-1'
    );
  });

  test('imageExcluded wins when a criterion carries both', () => {
    const out = renderReport(input([
      crit('FS-1', 'met', { image: 'evidence/FS-1/s.png', imageExcluded: 'cannot clear it' }),
    ]));
    expect(out).not.toContain('![');
    expect(out).toContain('| FS-1 | cannot clear it |');
  });

  test.each([
    'evidence/../x.png', '/abs/evidence/x.png', 'report-images/x.png',
    'evidence/a b.png', 'evidence/x.PNG', 'evidence/x.gif',
  ])('image %s is not embedded and is listed as not an embeddable image path', (image) => {
    const out = renderReport(input([crit('FS-1', 'met', { image })]));
    expect(out).not.toContain('![');
    expect(out).toContain('| FS-1 | not an embeddable image path |');
    expect(lineOf(out, '**Screenshots**')).toBe('**Screenshots**: 0 shown — 1 left out: FS-1');
  });

  test('an unrecognised-status criterion with an embeddable image still gets an Evidence block (D12)', () => {
    const out = renderReport(input([crit('FS-1', 'not-met', { image: 'evidence/FS-1/s.png' })]));
    expect(out).toContain('### FS-1 — s FS-1 (not-met)');
    expect(out).toContain('![FS-1](evidence/FS-1/s.png)');
  });

  test('a not_met criterion with an image is shown too (any status)', () => {
    const out = renderReport(input([crit('FS-1', 'not_met', { image: 'evidence/FS-1/s.png' })], { outcome: 'stalled' }));
    expect(out).toContain('### FS-1 — s FS-1 (not met)'.replace('not met', 'not_met'));
  });

  test('a statement with a pipe and a newline cannot break its Evidence heading', () => {
    const out = renderReport(input([
      crit('FS-1', 'met', { statement: 'a | b\nc\r\nd', image: 'evidence/FS-1/s.png' }),
    ]));
    const heading = lineOf(out, '### FS-1');
    expect(heading).toBe('### FS-1 — a \\| b c d (met)');
  });

  test('an id that would break the link gets the alt text "image"', () => {
    const out = renderReport(input([crit('FS]1', 'met', { image: 'evidence/FS1/s.png' })]));
    expect(out).toContain('![image](evidence/FS1/s.png)');
  });

  test('Screenshots sits after Must pass and before Diagnosis; Must pass stays at Coverage + 1', () => {
    const out = renderReport(input(
      [crit('FS-1', 'met', { image: 'evidence/a.png' }), crit('FS-2', 'not_met')],
      { outcome: 'stalled', mustPass: ['FS-1'] }
    ));
    const lines = out.split('\n');
    const at = (p) => lines.findIndex((l) => l.startsWith(p));
    expect(at('**Must pass**')).toBe(at('**Coverage**') + 1);
    expect(at('**Screenshots**')).toBe(at('**Must pass**') + 1);
    expect(at('**Diagnosis**')).toBe(at('**Screenshots**') + 1);
  });

  test('left-out ids and reasons are escaped', () => {
    const out = renderReport(input([crit('FS-1', 'met', { imageExcluded: 'a | b\nc' })]));
    expect(out).toContain('| FS-1 | a \\| b c |');
  });
});

describe('isEmbeddableImagePath (D8)', () => {
  test.each([
    'evidence/FS-1/shot.png', 'evidence/a.jpg', 'evidence/a.jpeg', 'evidence/_x/-y/z.v2.png',
  ])('accepts %s', (p) => expect(isEmbeddableImagePath(p)).toBe(true));

  test.each([
    'evidence/../x.png', '/abs/evidence/x.png', 'report-images/x.png', 'evidence/a b.png',
    'evidence/x.PNG', 'evidence/x.gif', 'evidence/.hidden/x.png', 'evidence/.png', 'evidence/',
    'evidence/a].png', 'evidence//x.png', 'evidence/a/', 'x.png', '', null, undefined, 42,
  ])('rejects %p', (p) => expect(isEmbeddableImagePath(p)).toBe(false));
});

describe('mustPassCoverage — placeholder cells and header variants (review fixes)', () => {
  const { mustPassCoverage } = require('./functional-verification');
  test('a `no`, `none`, `n/a` or dash cell is blank, not an unknown objective', () => {
    const out = mustPassCoverage({
      objectives: [{ id: 'O1', text: 'x' }],
      criteria: [
        { id: 'FS-1', mustPass: 'O1' },
        { id: 'FS-2', mustPass: 'no' },
        { id: 'FS-3', mustPass: '—' },
        { id: 'FS-4', mustPass: 'n/a' },
        { id: 'FS-5', mustPass: '-' },
      ],
    });
    expect(out).toEqual({ criteria: ['FS-1'], uncovered: [], unknown: [] });
  });
});

// ---------------------------------------------------------------------------
// reportPublishPlan / report-publish-plan (verification-report-images D9)
// ---------------------------------------------------------------------------

describe('reportPublishPlan', () => {
  const DIR = 'rep';
  const imgLines = (refs) => refs.map((r, i) => `### FS-${i} — s (met)\n\n![FS-${i}](${r})\n`).join('\n');
  const report = (refs, head = '') => `# R\n\n${head}\n## Evidence\n\n${imgLines(refs)}`;
  const okAll = () => 'ok';
  const refs = (n) => Array.from({ length: n }, (_, i) => `evidence/FS-${i}/shot.png`);
  const size = (b) => Object.keys(b).length;

  test.each([
    [0, 0], [1, 0], [254, 0], [255, 0], [300, 0],
    [0, 3], [1, 3], [254, 3], [255, 3], [300, 3],
  ])('%i images with %i removals: batches <= 254, removals first, nothing else', (n, r) => {
    const embedded = refs(n);
    const gone = Array.from({ length: r }, (_, i) => `evidence/old/gone${i}.png`);
    const plan = reportPublishPlan(report(embedded), {
      reportDir: DIR,
      published: [...embedded, ...gone, 'index.html'],
      resolveRef: okAll,
    });
    expect(plan.remove).toEqual(gone);
    plan.batches.forEach((b) => expect(size(b)).toBeLessThanOrEqual(254));
    const entries = plan.batches.flatMap((b) => Object.entries(b));
    expect(entries.map(([k]) => k)).toEqual([...gone, ...embedded]);
    entries.slice(0, r).forEach(([, v]) => expect(v).toBeNull());
    entries.slice(r).forEach(([k, v]) => expect(v).toBe(path.join(DIR, k)));
    expect(plan.rejected).toEqual([]);
  });

  test('remove never includes index.html or non-evidence paths', () => {
    const plan = reportPublishPlan(report([]), {
      reportDir: DIR,
      published: ['index.html', 'notes.txt', 'evidence/x/a.png', 'evidence/../b.png'],
      resolveRef: okAll,
    });
    expect(plan.remove).toEqual(['evidence/x/a.png']);
  });

  test('a still-referenced published path is not removed and is re-sent', () => {
    const plan = reportPublishPlan(report(['evidence/a.png']), {
      reportDir: DIR, published: ['evidence/a.png'], resolveRef: okAll,
    });
    expect(plan.remove).toEqual([]);
    expect(plan.batches).toEqual([{ 'evidence/a.png': path.join(DIR, 'evidence/a.png') }]);
  });

  test('missing and outside references are rejected with the reason and in no batch', () => {
    const resolveRef = (r) =>
      r.endsWith('m.png') ? 'not on disk' : r.endsWith('o.png') ? 'resolves outside the report directory' : 'ok';
    const plan = reportPublishPlan(report(['evidence/m.png', 'evidence/o.png', 'evidence/g.png']), {
      reportDir: DIR, published: [], resolveRef,
    });
    expect(plan.rejected).toEqual([
      { path: 'evidence/m.png', reason: 'not on disk' },
      { path: 'evidence/o.png', reason: 'resolves outside the report directory' },
    ]);
    expect(plan.batches).toEqual([{ 'evidence/g.png': path.join(DIR, 'evidence/g.png') }]);
  });

  test('a hand-edited reference the guard refuses is in no batch', () => {
    const plan = reportPublishPlan(report(['evidence/../../etc/x.png', 'evidence/A.PNG', 'evidence/ok.png']), {
      reportDir: DIR, published: [], resolveRef: okAll,
    });
    expect(plan.batches).toEqual([{ 'evidence/ok.png': path.join(DIR, 'evidence/ok.png') }]);
    expect(plan.rejected).toEqual([]);
  });

  test('duplicate references are sent once', () => {
    const plan = reportPublishPlan(report(['evidence/a.png', 'evidence/a.png']), {
      reportDir: DIR, published: [], resolveRef: okAll,
    });
    expect(plan.batches).toHaveLength(1);
    expect(size(plan.batches[0])).toBe(1);
  });

  test('references outside whole lines under ## Evidence are never collected, and still count as removable', () => {
    const md = [
      '# R',
      '| FS-2 | s | see ![x](evidence/FS-2/other.png) |',
      '| FS-3 | s | ![x](evidence/FS-2/other.png) | 1 |',
      '### FS-9 ![x](evidence/FS-2/other.png)',
      '![x](evidence/FS-2/before.png)',
      '## Evidence',
      '',
      '### FS-1 — ![x](evidence/FS-2/other.png) (met)',
      '',
      '![FS-1](evidence/FS-1/real.png)',
      'text ![x](evidence/FS-2/other.png)',
    ].join('\n');
    const plan = reportPublishPlan(md, {
      reportDir: DIR,
      published: ['evidence/FS-2/other.png', 'evidence/FS-2/before.png'],
      resolveRef: okAll,
    });
    expect(plan.remove).toEqual(['evidence/FS-2/other.png', 'evidence/FS-2/before.png']);
    expect(plan.batches).toHaveLength(1);
    expect(Object.keys(plan.batches[0])).toEqual([
      'evidence/FS-2/other.png', 'evidence/FS-2/before.png', 'evidence/FS-1/real.png',
    ]);
  });

  test('a report with no Evidence section yields an empty plan', () => {
    expect(reportPublishPlan('# R\n', { reportDir: DIR, resolveRef: okAll })).toEqual({
      batches: [], remove: [], rejected: [],
    });
  });

  test('an `## Evidence` line carried in the unescaped Reason does not open the scan early', () => {
    const head = '**Reason**: r\n## Evidence\n![FS-9](evidence/FS-9/excluded.png)\n';
    const plan = reportPublishPlan(report(['evidence/FS-1/real.png'], head), {
      reportDir: DIR, resolveRef: okAll,
    });
    expect(plan.batches.flatMap((b) => Object.keys(b))).toEqual(['evidence/FS-1/real.png']);
  });

  test('the scan stops at the next `## ` heading after `## Evidence`', () => {
    const md = `${report(['evidence/FS-1/real.png'])}\n## Fix run\n\n![x](evidence/FS-2/later.png)\n`;
    const plan = reportPublishPlan(md, { reportDir: DIR, resolveRef: okAll });
    expect(plan.batches.flatMap((b) => Object.keys(b))).toEqual(['evidence/FS-1/real.png']);
  });
});

describe('CLI report-publish-plan', () => {
  let tmpDir;
  const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
  const cli = (args) =>
    spawnSync('node', [MODULE_PATH, ...args], { cwd: tmpDir, encoding: 'utf8' });
  const crit = (id, extra = {}) => ({
    id, statement: `s ${id}`, cites: 'c', status: 'met', artifact: null, reason: null,
    attempts: [], blocker: null, ...extra,
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-plan-test-'));
    fs.mkdirSync(path.join(tmpDir, 'run', 'evidence', 'FS-1'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'run', 'evidence', 'FS-2'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'run', 'evidence', 'FS-1', 'a.png'), PNG);
    fs.writeFileSync(path.join(tmpDir, 'run', 'evidence', 'FS-2', 'b.png'), PNG);
  });
  afterEach(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const renderTo = (criteria) => {
    const input = {
      feature: 'f', prd: 'p', definitionPath: 'd', outcome: 'satisfied', reason: 'r', criteria,
    };
    fs.writeFileSync(path.join(tmpDir, 'input.json'), JSON.stringify(input));
    const r = cli(['render-report', '--file', 'input.json']);
    expect(r.status).toBe(0);
    fs.writeFileSync(path.join(tmpDir, 'run', 'report.md'), r.stdout);
  };

  test('render-report then report-publish-plan: one entry per embedded image, excluded file in no batch', () => {
    renderTo([
      crit('FS-1', { ui: true, image: 'evidence/FS-1/a.png' }),
      crit('FS-2', { ui: true, imageExcluded: 'shows a token' }),
    ]);
    const r = cli(['report-publish-plan', '--report', 'run/report.md']);
    expect(r.status).toBe(0);
    const plan = JSON.parse(r.stdout);
    expect(plan.batches).toEqual([{ 'evidence/FS-1/a.png': path.join('run', 'evidence/FS-1/a.png') }]);
    expect(plan.remove).toEqual([]);
    expect(plan.rejected).toEqual([]);
  });

  test('--published-file drives removals, first in the batch', () => {
    renderTo([crit('FS-1', { image: 'evidence/FS-1/a.png' })]);
    fs.writeFileSync(
      path.join(tmpDir, 'pub.json'),
      JSON.stringify(['index.html', 'evidence/FS-2/b.png', 'evidence/FS-1/a.png'])
    );
    const plan = JSON.parse(cli(['report-publish-plan', '--report', 'run/report.md', '--published-file', 'pub.json']).stdout);
    expect(plan.remove).toEqual(['evidence/FS-2/b.png']);
    expect(Object.entries(plan.batches[0])).toEqual([
      ['evidence/FS-2/b.png', null],
      ['evidence/FS-1/a.png', path.join('run', 'evidence/FS-1/a.png')],
    ]);
  });

  test('a missing file is rejected as not on disk', () => {
    renderTo([crit('FS-1', { image: 'evidence/FS-1/nope.png' })]);
    const plan = JSON.parse(cli(['report-publish-plan', '--report', 'run/report.md']).stdout);
    expect(plan.batches).toEqual([]);
    expect(plan.rejected).toEqual([{ path: 'evidence/FS-1/nope.png', reason: 'not on disk' }]);
  });

  test('a symlink under evidence/ pointing outside the report directory is rejected', () => {
    const outside = path.join(tmpDir, 'secret.png');
    fs.writeFileSync(outside, PNG);
    fs.symlinkSync(outside, path.join(tmpDir, 'run', 'evidence', 'FS-1', 'link.png'));
    renderTo([crit('FS-1', { image: 'evidence/FS-1/link.png' })]);
    const plan = JSON.parse(cli(['report-publish-plan', '--report', 'run/report.md']).stdout);
    expect(plan.batches).toEqual([]);
    expect(plan.rejected).toEqual([
      { path: 'evidence/FS-1/link.png', reason: 'resolves outside the report directory' },
    ]);
  });

  test.each([
    ['an object', '{"a":1}'],
    ['an array with a non-string', '["a", 2]'],
    ['not JSON', 'nope'],
  ])('a --published-file that is %s exits 1', (_n, body) => {
    renderTo([]);
    fs.writeFileSync(path.join(tmpDir, 'pub.json'), body);
    expect(cli(['report-publish-plan', '--report', 'run/report.md', '--published-file', 'pub.json']).status).toBe(1);
  });

  test('--published-file with no value after it exits 1 rather than planning no removals', () => {
    renderTo([]);
    expect(cli(['report-publish-plan', '--report', 'run/report.md', '--published-file']).status).toBe(1);
    expect(cli(['report-publish-plan', '--published-file', '--report', 'run/report.md']).status).toBe(1);
  });

  test('missing --report, or an unreadable report, exits 1', () => {
    expect(cli(['report-publish-plan']).status).toBe(1);
    expect(cli(['report-publish-plan', '--report', 'run/none.md']).status).toBe(1);
  });
});


// ---------------------------------------------------------------------------
// Verification preflight (docs/TRD/verification-preflight.md, VPRE-B001):
// decideSetup, decideNext's refreshFailed guard, the setup-failure report
// ---------------------------------------------------------------------------

describe('decideSetup (§3.1)', () => {
  const HEAD = 'abc1234def5678abc1234def5678abc1234def56';
  const CHECKOUT = '/work/repo';
  const fact = (over = {}) => ({
    environment: 'local',
    refreshable: true,
    reach: { ok: true, detail: '' },
    identity: { command: '', output: null, exitCode: null },
    holderCheck: 'not-applicable',
    listeners: [],
    ...over,
  });
  const input = (over = {}) => ({
    head: HEAD,
    checkout: CHECKOUT,
    facts: [fact()],
    refreshCommand: '',
    refreshCount: 0,
    refreshExitCode: null,
    debugRefresh: null,
    ...over,
  });
  const identity = (output, exitCode = 0) => ({ command: 'cat build.txt', output, exitCode });

  test('no facts proceeds with "no environment to check"', () => {
    const r = decideSetup(input({ facts: [] }));
    expect(r).toMatchObject({ action: 'proceed', reason: 'no environment to check' });
  });

  test('a clean environment proceeds, reason "all setup checks passed" when nothing is unknown', () => {
    const r = decideSetup(input({
      facts: [fact({ identity: identity(HEAD.slice(0, 9)), holderCheck: 'ran', listeners: [{ port: 3000, pid: 1, toplevel: CHECKOUT }] })],
    }));
    expect(r.action).toBe('proceed');
    expect(r.reason).toBe('all setup checks passed');
    expect(r.environments[0]).toEqual({ environment: 'local', reachable: 'yes', build: 'matches', holder: 'this-checkout' });
  });

  test('flags alone return proceed, and the reason counts them', () => {
    const r = decideSetup(input({ facts: [fact({ reach: { ok: null, detail: '' } })] }));
    expect(r.action).toBe('proceed');
    expect(r.problems).toEqual([]);
    expect(r.flags.length).toBeGreaterThan(0);
    expect(r.reason).toMatch(/\d+ flags?, no problems/);
    expect(r.environments[0].reachable).toBe('unknown');
  });

  test('unreachable with no refresh declared is a setup-failure with a fix', () => {
    const r = decideSetup(input({ facts: [fact({ reach: { ok: false, detail: 'connection refused' } })] }));
    expect(r.action).toBe('setup-failure');
    expect(r.problems[0]).toMatchObject({ environment: 'local', fix: 'start local' });
    expect(r.problems[0].problem).toContain('connection refused');
  });

  test('unreachable with a declared refresh on a refreshable environment returns refresh', () => {
    const r = decideSetup(input({ refreshCommand: 'make up', facts: [fact({ reach: { ok: false, detail: '' } })] }));
    expect(r.action).toBe('refresh');
  });

  test('refreshCount 1 with problems returns setup-failure, never refresh', () => {
    const r = decideSetup(input({
      refreshCommand: 'make up', refreshCount: 1, refreshExitCode: 0,
      facts: [fact({ reach: { ok: false, detail: '' } })],
    }));
    expect(r.action).toBe('setup-failure');
    expect(r.problems[0].fix).toContain('did not bring it up');
  });

  test('refreshCount 1 with no problems proceeds', () => {
    const r = decideSetup(input({ refreshCommand: 'make up', refreshCount: 1, refreshExitCode: 0 }));
    expect(r.action).toBe('proceed');
  });

  test('a refresh that exited non-zero is a problem; a null exit code is a flag', () => {
    const bad = decideSetup(input({ refreshCommand: 'make up', refreshCount: 1, refreshExitCode: 2 }));
    expect(bad.action).toBe('setup-failure');
    expect(bad.problems[0].problem).toContain('exited 2');
    const unknown = decideSetup(input({ refreshCommand: 'make up', refreshCount: 1, refreshExitCode: null }));
    expect(unknown.action).toBe('proceed');
    expect(unknown.flags.length).toBeGreaterThan(0);
  });

  test('a problem on a non-refreshable environment is setup-failure even with a declared refresh', () => {
    const r = decideSetup(input({
      refreshCommand: 'make up',
      facts: [fact(), fact({ environment: 'dev', refreshable: false, reach: { ok: false, detail: '' } })],
    }));
    expect(r.action).toBe('setup-failure');
  });

  test('a mixed set (one refreshable problem, one not) is setup-failure', () => {
    const r = decideSetup(input({
      refreshCommand: 'make up',
      facts: [fact({ reach: { ok: false, detail: '' } }), fact({ environment: 'dev', refreshable: false, reach: { ok: false, detail: '' } })],
    }));
    expect(r.action).toBe('setup-failure');
  });

  describe('build identity (D8)', () => {
    const build = (output, exitCode = 0) =>
      decideSetup(input({ facts: [fact({ identity: identity(output, exitCode) })] }));

    test('no command declared reads unknown with a flag', () => {
      const r = decideSetup(input());
      expect(r.environments[0].build).toBe('unknown');
      expect(r.flags[0].flag).toMatch(/no way to read the running build's commit is declared for local/);
    });

    test('a non-zero exit or empty output reads unknown with a flag, not a problem', () => {
      expect(build('abc1234', 1).environments[0].build).toBe('unknown');
      expect(build('   ', 0).environments[0].build).toBe('unknown');
      expect(build('abc1234', 1).problems).toEqual([]);
    });

    test('a token that prefixes HEAD matches', () => {
      expect(build('built from abc1234').environments[0].build).toBe('matches');
    });

    test('a non-matching token with a letter a-f differs and is a problem', () => {
      const r = build('deadbeef');
      expect(r.environments[0].build).toBe('differs');
      expect(r.problems[0].problem).toBe('running build is from deadbeef, not HEAD abc1234');
      expect(r.problems[0].fix).toBe('rebuild or restart local from this checkout');
    });

    test('a build date alone (20261023) reads unknown, not differs', () => {
      const r = build('built 20261023');
      expect(r.environments[0].build).toBe('unknown');
      expect(r.problems).toEqual([]);
    });

    test('an all-digit token that prefixes HEAD matches', () => {
      const r = decideSetup(input({ head: '1234567890abcdef1234567890abcdef12345678', facts: [fact({ identity: identity('1234567') })] }));
      expect(r.environments[0].build).toBe('matches');
    });

    test('an all-digit token that does not prefix HEAD reads unknown', () => {
      expect(build('7654321').environments[0].build).toBe('unknown');
    });

    test('a date beside the matching commit still matches', () => {
      expect(build('abc1234 built 20261023').environments[0].build).toBe('matches');
    });

    test('git describe output reads matches when its g-prefixed SHA prefixes HEAD, differs when not', () => {
      expect(build('v4.13.8-3-gabc1234').environments[0].build).toBe('matches');
      const r = build('v4.13.8-3-gdef9999');
      expect(r.environments[0].build).toBe('differs');
      expect(r.problems[0].problem).toBe('running build is from def9999, not HEAD abc1234');
    });
  });

  describe('holder (D9)', () => {
    const held = (listeners, holderCheck = 'ran', checkout = CHECKOUT) =>
      decideSetup(input({ checkout, facts: [fact({ holderCheck, listeners })] }));

    test('no listener reads none', () => {
      expect(held([]).environments[0].holder).toBe('none');
    });

    test('lsof unavailable reads unknown with a flag', () => {
      const r = held([], 'unavailable');
      expect(r.environments[0].holder).toBe('unknown');
      expect(r.flags.some((f) => /lsof unavailable/.test(f.flag))).toBe(true);
    });

    test('a listener with no git top-level reads unknown with a flag', () => {
      const r = held([{ port: 3000, pid: 9, toplevel: null }]);
      expect(r.environments[0].holder).toBe('unknown');
      expect(r.action).toBe('proceed');
    });

    test('a worktree under <checkout>/.claude/worktrees/x reads other-checkout', () => {
      const r = held([{ port: 3000, pid: 9, toplevel: `${CHECKOUT}/.claude/worktrees/x` }]);
      expect(r.environments[0].holder).toBe('other-checkout');
      expect(r.problems[0].problem).toBe(`port 3000 is held by a process in another checkout (${CHECKOUT}/.claude/worktrees/x)`);
      expect(r.problems[0].fix).toContain('stop the stack in');
    });

    test('trailing slashes do not make the same checkout read as another', () => {
      expect(held([{ port: 3000, pid: 9, toplevel: `${CHECKOUT}/` }]).environments[0].holder).toBe('this-checkout');
      expect(held([{ port: 3000, pid: 9, toplevel: CHECKOUT }], 'ran', `${CHECKOUT}/`).environments[0].holder).toBe('this-checkout');
    });

    test('held-elsewhere with a declared refresh returns setup-failure, not refresh', () => {
      const r = decideSetup(input({
        refreshCommand: 'make up',
        facts: [fact({ holderCheck: 'ran', listeners: [{ port: 3000, pid: 9, toplevel: '/other/repo' }] })],
      }));
      expect(r.action).toBe('setup-failure');
    });
  });

  describe('debugRefresh (D16)', () => {
    const dbg = (debugRefresh, over = {}) => decideSetup(input({ debugRefresh, ...over }));

    test('{ ran: true, exitCode: 1 } is a problem: refresh when one is declared, else setup-failure', () => {
      const withCmd = dbg({ ran: true, exitCode: 1 }, { refreshCommand: 'make up' });
      expect(withCmd.action).toBe('refresh');
      expect(withCmd.problems[0].problem).toMatch(/last Debug pass's refresh .*exited 1/);
      expect(dbg({ ran: true, exitCode: 1 }).action).toBe('setup-failure');
    });

    test('a failed refresh counts only against the refreshable target, so the run can refresh', () => {
      const r = dbg(
        { ran: true, exitCode: 1 },
        { refreshCommand: 'make up', facts: [fact({ environment: 'local', refreshable: true }), fact({ environment: 'staging', refreshable: false })] }
      );
      expect(r.action).toBe('refresh');
      expect(r.problems.map((p) => p.environment)).toEqual(['local']);
    });

    test('{ ran: false } is a flag and proceeds', () => {
      const r = dbg({ ran: false, exitCode: null });
      expect(r.action).toBe('proceed');
      expect(r.problems).toEqual([]);
      expect(r.flags.some((f) => /no fast refresh is declared/.test(f.flag))).toBe(true);
    });

    test('null and { ran: true, exitCode: 0 } yield neither a flag nor a problem', () => {
      for (const d of [null, { ran: true, exitCode: 0 }]) {
        const r = dbg(d, { facts: [fact({ reach: { ok: true, detail: '' }, identity: identity(HEAD.slice(0, 8)), holderCheck: 'ran', listeners: [] })] });
        expect(r.problems).toEqual([]);
        expect(r.flags).toEqual([]);
      }
    });

    test('{ ran: true, exitCode: null } is a flag', () => {
      const r = dbg({ ran: true, exitCode: null });
      expect(r.action).toBe('proceed');
      expect(r.flags.length).toBeGreaterThan(0);
    });

    test('is ignored at refreshCount >= 1 (the setup check\'s own refresh supersedes it)', () => {
      const r = dbg({ ran: true, exitCode: 1 }, { refreshCommand: 'make up', refreshCount: 1, refreshExitCode: 0 });
      expect(r.problems).toEqual([]);
      expect(r.action).toBe('proceed');
    });
  });

  describe('missing fields throw naming the field', () => {
    test.each(['head', 'checkout', 'facts', 'refreshCommand', 'refreshCount', 'refreshExitCode', 'debugRefresh'])('%s', (key) => {
      const bad = input();
      delete bad[key];
      expect(() => decideSetup(bad)).toThrow(TypeError);
      expect(() => decideSetup(bad)).toThrow(new RegExp(`input\\.${key}`));
    });

    test('a fact without a boolean refreshable throws naming it', () => {
      const f = fact();
      delete f.refreshable;
      expect(() => decideSetup(input({ facts: [f] }))).toThrow(/facts\[0\]\.refreshable/);
    });

    test('a negative or fractional refreshCount throws', () => {
      expect(() => decideSetup(input({ refreshCount: -1 }))).toThrow(/refreshCount/);
      expect(() => decideSetup(input({ refreshCount: 0.5 }))).toThrow(/refreshCount/);
    });

    test('debugRefresh without a boolean ran throws', () => {
      expect(() => decideSetup(input({ debugRefresh: { exitCode: 1 } }))).toThrow(/debugRefresh/);
    });
  });

  describe('servedFrom (declared serving checkout)', () => {
    const FH = '479529c032c077900c49458aea066587c680593c';
    const TOK = '930b2d23f71ca7f347c5dafec1d60e35c6211f0f';
    const SERVED = '/Users/james/dev/forge';
    const prod = (over = {}) => fact({
      environment: 'production',
      refreshable: false,
      servedFrom: SERVED,
      reach: { ok: true, detail: '200' },
      identity: { command: `git -C ${SERVED} rev-parse HEAD`, output: `${TOK}\n`, exitCode: 0, ancestry: [{ token: TOK, exitCode: 0 }] },
      holderCheck: 'ran',
      listeners: [{ port: 9800, pid: 123, toplevel: SERVED }],
      ...over,
    });
    const run = (f) => decideSetup(input({ head: FH, checkout: '/private/tmp/forge-vnext-feature-50-fix-slow-plan-read', facts: [f] }));
    const withAncestry = (ancestry) => prod({ identity: { ...prod().identity, ancestry } });

    test('contains-HEAD ancestry and a declared-checkout listener proceed', () => {
      const r = run(prod());
      expect(r.action).toBe('proceed');
      expect(r.problems).toEqual([]);
      expect(r.environments[0]).toMatchObject({ build: 'matches', holder: 'declared-checkout' });
    });

    test('exit 1 differs, naming why and the deploy fix', () => {
      const r = run(withAncestry([{ token: TOK, exitCode: 1 }]));
      expect(r.action).toBe('setup-failure');
      expect(r.environments[0].build).toBe('differs');
      expect(r.problems[0].problem).toContain('does not contain HEAD');
      expect(r.problems[0].fix).toBe(`deploy the branch to ${SERVED}, then run verification again`);
    });

    test.each([[128], [null], ['absent']])('ancestry exit %s could not be shown, still a problem', (code) => {
      for (const f of [code === 'absent' ? withAncestry(undefined) : withAncestry([{ token: TOK, exitCode: code }])]) {
        const r = run(f);
        expect(r.environments[0].build).toBe('differs');
        expect(r.problems[0].problem).toContain('could not be shown');
        expect(r.problems[0].fix).toContain('deploy');
        expect(r.action).toBe('setup-failure');
      }
    });

    test('servedFrom removed: ancestry ignored, pre-fix result', () => {
      const r = run(prod({ servedFrom: '' }));
      expect(r.environments[0]).toMatchObject({ build: 'differs', holder: 'other-checkout' });
      expect(r.problems).toHaveLength(2);
      expect(r.action).toBe('setup-failure');
    });

    test('servedFrom set to a different path: declaration contradicted, pre-fix result', () => {
      const r = run(prod({ servedFrom: '/somewhere/else' }));
      expect(r.environments[0]).toMatchObject({ build: 'differs', holder: 'other-checkout' });
      expect(r.problems).toHaveLength(2);
      expect(r.problems[0].fix).toBe('rebuild or restart production from this checkout');
      expect(r.action).toBe('setup-failure');
    });

    test('servedFrom set, declared listener plus a third-checkout listener: ancestry ignored', () => {
      const r = run(prod({ listeners: [
        { port: 9800, pid: 1, toplevel: SERVED },
        { port: 9801, pid: 2, toplevel: '/third/checkout' },
      ] }));
      expect(r.environments[0]).toMatchObject({ build: 'differs', holder: 'other-checkout' });
      expect(r.problems.find((p) => p.problem.includes('running build')).fix).toBe('rebuild or restart production from this checkout');
      expect(r.problems.some((p) => p.problem.includes('/third/checkout'))).toBe(true);
    });

    test('servedFrom set and no listeners (holder check not applicable): ancestry still matches', () => {
      const r = run(prod({ holderCheck: 'not-applicable', listeners: [] }));
      expect(r.environments[0]).toMatchObject({ build: 'matches', holder: 'not-applicable' });
      expect(r.problems).toEqual([]);
    });

    test('the reason reads only the running token\'s own ancestry entry', () => {
      const other = 'abcdef1234567';
      const r = run(prod({ identity: { ...prod().identity, output: `${TOK} ${other}\n`, ancestry: [{ token: other, exitCode: 1 }] } }));
      expect(r.environments[0].build).toBe('differs');
      expect(r.problems[0].problem).toContain('could not be shown');
    });

    test('ancestry for a token not in the identity output does not count', () => {
      const r = run(withAncestry([{ token: 'deadbeefdeadbeef', exitCode: 0 }]));
      expect(r.environments[0].build).toBe('differs');
    });

    test('a git describe identity whose token contains HEAD matches, with or without the g copied', () => {
      const short = TOK.slice(0, 9);
      for (const token of [short, `g${short}`]) {
        const r = run(prod({ identity: { ...prod().identity, output: `v4.17.13-2-g${short}\n`, ancestry: [{ token, exitCode: 0 }] } }));
        expect(r.environments[0].build).toBe('matches');
        expect(r.action).toBe('proceed');
      }
    });

    test('a listener in this checkout stays this-checkout when servedFrom equals it', () => {
      const r = decideSetup(input({ head: FH, checkout: SERVED, facts: [prod()] }));
      expect(r.environments[0].holder).toBe('this-checkout');
    });

    test('invalid servedFrom or ancestry throws TypeError', () => {
      expect(() => run(prod({ servedFrom: 5 }))).toThrow(TypeError);
      expect(() => run(withAncestry('x'))).toThrow(TypeError);
      expect(() => run(withAncestry([{ token: 1, exitCode: 0 }]))).toThrow(TypeError);
      expect(() => run(withAncestry([{ token: TOK, exitCode: '0' }]))).toThrow(TypeError);
    });
  });
});

describe('CLI: decide-setup (§3.1)', () => {
  test('decide-setup --file prints the result as JSON', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'decide-setup-'));
    try {
      const file = path.join(dir, 'in.json');
      fs.writeFileSync(file, JSON.stringify({
        head: 'abc1234def', checkout: '/r', facts: [], refreshCommand: '', refreshCount: 0,
        refreshExitCode: null, debugRefresh: null,
      }));
      const out = JSON.parse(execFileSync('node', [MODULE_PATH, 'decide-setup', '--file', file]).toString());
      expect(out).toMatchObject({ action: 'proceed', reason: 'no environment to check' });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('decide-setup with no payload prints usage and exits 1', () => {
    const r = spawnSync('node', [MODULE_PATH, 'decide-setup'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('decide-setup');
  });
});

describe('decideNext: the failed-refresh guard (D16, §3.1a)', () => {
  const open = { iteration: 2, gaps: ['FS-1'], unbuilt: [], previousGaps: ['FS-1'], met: [], mustPass: [], mustPassUncovered: [], settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };

  test('refreshFailed with open gaps and nothing closed returns exit-setup-failure, not exit-stalled', () => {
    const r = decideNext({ ...open, refreshFailed: true });
    expect(r.action).toBe('exit-setup-failure');
    expect(r.reason).toMatch(/the environment, not the code/);
  });

  test('the same input with refreshFailed false still returns exit-stalled', () => {
    expect(decideNext({ ...open, refreshFailed: false }).action).toBe('exit-stalled');
  });

  test('refreshFailed also pre-empts exit-stuck and remediate', () => {
    expect(decideNext({ ...open, iteration: 3, previousGaps: null, refreshFailed: true }).action).toBe('exit-setup-failure');
    expect(decideNext({ ...open, iteration: 1, previousGaps: null, refreshFailed: true }).action).toBe('exit-setup-failure');
  });

  test('unbuilt and satisfied still win over refreshFailed', () => {
    expect(decideNext({ ...open, gaps: [], unbuilt: ['FS-2'], refreshFailed: true }).action).toBe('exit-unbuilt');
    expect(decideNext({ ...open, gaps: [], previousGaps: null, refreshFailed: true }).action).toBe('exit-satisfied');
  });

  test('exit-setup-failure is never re-labelled by the coverage floor', () => {
    const r = decideNext({ ...open, total: 10, coverageFloor: 0.9, met: ['FS-2'], refreshFailed: true });
    expect(r.action).toBe('exit-setup-failure');
  });

  test('a missing or non-boolean refreshFailed throws naming it', () => {
    expect(() => decideNext(open)).toThrow(TypeError);
    expect(() => decideNext(open)).toThrow(/input\.refreshFailed is required/);
    expect(() => decideNext({ ...open, refreshFailed: 'yes' })).toThrow(/input\.refreshFailed/);
  });
});

describe('renderReport: setup-failure (§3.3, D11)', () => {
  const base = {
    feature: 'demo', prd: 'docs/PRD/demo.md', definitionPath: '.trd-state/demo/success-definition.md',
    outcome: 'setup-failure', reason: 'local is not reachable',
    criteria: [{ id: 'FS-1', statement: 's', cites: 'c', status: 'not_verifiable', cause: 'never-exercised', artifact: null, reason: 'not exercised: the setup check failed', attempts: [], blocker: null }],
    setup: { problems: [
      { environment: 'local', problem: 'local is not reachable', fix: 'start local' },
      { environment: 'dev', problem: 'port 3000 is held by a process in another checkout (/o)', fix: 'stop the stack in /o' },
    ] },
  };

  test('shows the label, one Setup line per problem after Reason, no Diagnosis, and D11\'s Next', () => {
    const md = renderReport(base);
    expect(md).toContain('**Outcome**: Setup Failure\n');
    const lines = md.split('\n');
    const reasonAt = lines.findIndex((l) => l.startsWith('**Reason**'));
    expect(lines[reasonAt + 1]).toBe('**Setup**: local — local is not reachable; fix: start local');
    expect(lines[reasonAt + 2]).toBe('**Setup**: dev — port 3000 is held by a process in another checkout (/o); fix: stop the stack in /o');
    expect(lines[reasonAt + 3]).toMatch(/^\*\*Criteria\*\*/);
    expect(md).not.toContain('**Diagnosis**');
    expect(md).toContain('**Next**: fix the environment named above, then run `/verify-build`');
    expect(md).not.toContain('/refine-verification');
  });

  test('a sweep file gets the sweep variant', () => {
    const md = renderReport({ ...base, prd: 'docs/sweeps/x.sweep.md' });
    expect(md).toContain('**Next**: fix the environment named above, then run `/verify-build docs/sweeps/x.sweep.md`');
  });

  test('a cell-breaking character in a fact cannot split the line', () => {
    const md = renderReport({ ...base, setup: { problems: [{ environment: 'a|b', problem: 'x\ny', fix: 'z' }] } });
    expect(md).toContain('**Setup**: a\\|b — x y; fix: z');
  });

  test('without setup, the report renders with no Setup line', () => {
    const { setup, ...noSetup } = base;
    expect(renderReport(noSetup)).not.toContain('**Setup**');
  });

  test('setup issues and stale passes are reported under any outcome', () => {
    const md = renderReport({
      ...base,
      outcome: 'stalled',
      setup: {
        issues: ['build identity not checkable: staging (https://s.example) declares no identity command'],
        staleExercises: [{ iteration: 2, environment: 'staging', before: 'abc1234', after: 'def5678' }],
      },
    });
    expect(md).toContain('**Setup issue**: build identity not checkable: staging (https://s.example) declares no identity command');
    expect(md).toContain('**Stale pass**: iteration 2, staging — build identity changed during Exercise (abc1234 to def5678)');
  });

  test('setup is ignored under every other outcome (byte-identical)', () => {
    const other = { ...base, outcome: 'stalled' };
    const { setup, ...withoutSetup } = other;
    expect(renderReport(other)).toBe(renderReport(withoutSetup));
  });
});

describe('readFullDeploy (SHIP-B001)', () => {
  const table = (rows) => [
    '## 2. Bringing the environment to the new code',
    '',
    '| Environment | Fast refresh (per iteration) | Full deploy (end of run) | Roughly how long |',
    '|-------------|------|------|------|',
    ...rows,
    '',
  ].join('\n');

  test('an env with a command returns it, backticks stripped, name matched case-insensitively', () => {
    const text = table(['| local | nothing | | - |', '| Staging | x | `npm run deploy:staging` | 2m |']);
    expect(readFullDeploy(text, 'staging')).toEqual({ command: 'npm run deploy:staging', env: 'Staging', reason: null });
  });

  test('an env without a command is none, naming the environment', () => {
    const text = table(['| local | nothing | | - |']);
    const r = readFullDeploy(text, 'local');
    expect(r.command).toBeNull();
    expect(r.reason).toMatch(/local/);
  });

  test('an unknown env is none with a reason', () => {
    const r = readFullDeploy(table(['| local | x | | - |']), 'production');
    expect(r.command).toBeNull();
    expect(r.reason).toMatch(/production/);
  });

  test('no env: exactly one declared command is returned with its environment', () => {
    const text = table(['| local | x | | - |', '| production | x | ./deploy.sh | 5m |']);
    expect(readFullDeploy(text, null)).toEqual({ command: './deploy.sh', env: 'production', reason: null });
  });

  test('no env: two declared commands is none, never the first', () => {
    const text = table(['| staging | x | ./a.sh | 1m |', '| production | x | ./b.sh | 1m |']);
    const r = readFullDeploy(text);
    expect(r.command).toBeNull();
    expect(r.reason).toMatch(/2 environments/);
  });

  test.each(['-', '\u2014', 'n/a', 'N/A', 'none'])('the placeholder %s means no command', (cell) => {
    const r = readFullDeploy(table([`| production | x | ${cell} | - |`]), 'production');
    expect(r.command).toBeNull();
  });

  test('an older verification.md with no section 2 table is none and does not throw', () => {
    const r = readFullDeploy('# Verification environments\n\n## 1. Environments\n\n| Name | URL |\n|---|---|\n| local | x |\n', 'local');
    expect(r.command).toBeNull();
    expect(r.reason).toMatch(/Full deploy/);
  });

  test('a table inside a code fence is ignored', () => {
    const text = '```\n' + table(['| production | x | ./deploy.sh | 1m |']) + '```\n';
    expect(readFullDeploy(text, 'production').command).toBeNull();
  });

  test('this repository\'s verification.md declares no full deploy', () => {
    const repoFile = path.join(__dirname, '..', '..', '..', '.claude', 'rules', 'verification.md');
    const r = readFullDeploy(fs.readFileSync(repoFile, 'utf8'), null);
    expect(r.command).toBeNull();
  });

  test('a non-string argument throws a TypeError', () => {
    expect(() => readFullDeploy(null, 'x')).toThrow(TypeError);
  });
});

describe('BUILD_TOKEN export (SHIP-B001)', () => {
  test('is the unchanged hex-token pattern and takes a SHA out of git describe output', () => {
    expect(BUILD_TOKEN.source).toBe('(?:\\b|(?<=\\bg))[0-9a-f]{7,40}\\b');
    expect('v4.13.8-3-gabc1234'.match(BUILD_TOKEN)).toEqual(['abc1234']);
    expect('deployed 1234567'.match(BUILD_TOKEN)).toEqual(['1234567']);
  });
});

describe('re-proof retry', () => {
  const first = () => ({
    iteration: 2,
    gapsClosed: 1,
    outcome: 'stalled',
    criteria: [
      { id: 'A', status: 'met' },
      { id: 'B', status: 'not_met' },
      { id: 'C', status: 'not_verifiable' },
      { id: 'D', status: 'unbuilt' },
    ],
  });

  test('retry set is every id whose status is not met', () => {
    expect(reproofRetrySet(first())).toEqual({ retry: ['B', 'C', 'D'] });
  });

  test('retry set is empty when all met or state unreadable', () => {
    expect(reproofRetrySet({ criteria: [{ id: 'A', status: 'met' }] })).toEqual({ retry: [] });
    expect(reproofRetrySet(null)).toEqual({ retry: [] });
    expect(reproofRetrySet({})).toEqual({ retry: [] });
  });

  test('merge replaces only retried entries and flags them', () => {
    const second = {
      outcome: 'stalled',
      criteria: [
        { id: 'B', status: 'met' },
        { id: 'C', status: 'not_verifiable' },
        { id: 'D', status: 'unbuilt' },
      ],
    };
    const m = mergeReproofRetry(first(), second);
    expect(m.criteria.map((c) => c.status)).toEqual(['met', 'met', 'not_verifiable', 'unbuilt']);
    expect(m.criteria[0].retried).toBeUndefined();
    expect(m.criteria.slice(1).every((c) => c.retried === true)).toBe(true);
    expect(m.retried).toEqual(['B', 'C', 'D']);
    expect(m.outcome).toBe('stalled');
    expect(Object.keys(m).sort()).toEqual(['criteria', 'gapsClosed', 'iteration', 'outcome', 'retried']);
  });

  test('outcome is satisfied only when every criterion ends met', () => {
    const second = {
      outcome: 'stalled',
      criteria: ['B', 'C', 'D'].map((id) => ({ id, status: 'met' })),
    };
    expect(mergeReproofRetry(first(), second).outcome).toBe('satisfied');
  });

  test('missing second keeps first statuses and outcome, still marks retried', () => {
    const m = mergeReproofRetry(first(), null);
    expect(m.outcome).toBe('stalled');
    expect(m.criteria.map((c) => c.status)).toEqual(['met', 'not_met', 'not_verifiable', 'unbuilt']);
    expect(m.retried).toEqual(['B', 'C', 'D']);
  });

  test('an already-merged state gets no second retry and merges idempotently', () => {
    const second = { outcome: 'stalled', criteria: [{ id: 'B', status: 'met' }, { id: 'C', status: 'not_met' }, { id: 'D', status: 'unbuilt' }] };
    const merged = mergeReproofRetry(first(), second);
    expect(reproofRetrySet(merged)).toEqual({ retry: [] });
    expect(mergeReproofRetry(merged, null)).toEqual(merged);
  });

  test('a retry reporting satisfied but missing an id does not make the merge satisfied', () => {
    const second = { outcome: 'satisfied', criteria: [{ id: 'B', status: 'met' }, { id: 'C', status: 'met' }] };
    const m = mergeReproofRetry(first(), second);
    expect(m.criteria.find((c) => c.id === 'D').status).toBe('unbuilt');
    expect(m.outcome).toBe('stalled');
  });

  test('a null criterion entry does not throw', () => {
    const f = { ...first(), criteria: [null, ...first().criteria] };
    expect(() => mergeReproofRetry(f, null)).not.toThrow();
  });

  describe('CLI', () => {
    let dir;
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reproof-'));
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
    const run = (args) => spawnSync('node', [MODULE_PATH, ...args], { encoding: 'utf8' });

    test('reproof-retry-set prints the set; missing file gives empty', () => {
      const p = path.join(dir, 's.json');
      fs.writeFileSync(p, JSON.stringify(first()));
      expect(JSON.parse(run(['reproof-retry-set', p]).stdout)).toEqual({ retry: ['B', 'C', 'D'] });
      expect(JSON.parse(run(['reproof-retry-set', path.join(dir, 'nope.json')]).stdout)).toEqual({ retry: [] });
    });

    test('merge-reproof-retry writes the merged state to --first and prints a summary', () => {
      const a = path.join(dir, 'a.json');
      const b = path.join(dir, 'b.json');
      fs.writeFileSync(a, JSON.stringify(first()));
      fs.writeFileSync(
        b,
        JSON.stringify({ outcome: 'stalled', criteria: [{ id: 'B', status: 'met' }, { id: 'C', status: 'not_met' }, { id: 'D', status: 'unbuilt' }] })
      );
      const r = run(['merge-reproof-retry', '--first', a, '--second', b]);
      expect(r.status).toBe(0);
      expect(JSON.parse(r.stdout)).toEqual({ outcome: 'stalled', met: 2, total: 4, retried: ['B', 'C', 'D'] });
      const written = JSON.parse(fs.readFileSync(a, 'utf8'));
      expect(Object.keys(written).sort()).toEqual(['criteria', 'gapsClosed', 'iteration', 'outcome', 'retried']);
      expect(written.criteria[1]).toEqual({ id: 'B', status: 'met', retried: true });
    });

    test('merge-reproof-retry ignores a --second older than --first (stale earlier re-proof)', () => {
      const a = path.join(dir, 'a.json');
      const b = path.join(dir, 'b.json');
      fs.writeFileSync(b, JSON.stringify({ outcome: 'satisfied', criteria: ['B', 'C', 'D'].map((id) => ({ id, status: 'met' })) }));
      fs.writeFileSync(a, JSON.stringify(first()));
      const old = new Date(Date.now() - 60000);
      fs.utimesSync(b, old, old);
      const r = run(['merge-reproof-retry', '--first', a, '--second', b]);
      expect(r.status).toBe(0);
      expect(JSON.parse(r.stdout)).toEqual({ outcome: 'stalled', met: 1, total: 4, retried: ['B', 'C', 'D'] });
    });

    test('merge-reproof-retry tolerates a missing --second and rejects a bad --first', () => {
      const a = path.join(dir, 'a.json');
      fs.writeFileSync(a, JSON.stringify(first()));
      const ok = run(['merge-reproof-retry', '--first', a, '--second', path.join(dir, 'none.json')]);
      expect(ok.status).toBe(0);
      expect(JSON.parse(ok.stdout).outcome).toBe('stalled');
      const bad = run(['merge-reproof-retry', '--first', path.join(dir, 'none.json')]);
      expect(bad.status).not.toBe(0);
      expect(bad.stderr).toMatch(/--first/);
    });
  });
});

// ---------------------------------------------------------------------------
// Triage by kind (TRIAGE-B001): KIND_BY_CAUSE, settledEvidenceGaps, verification-digest
// ---------------------------------------------------------------------------

describe('KIND_BY_CAUSE (triage D1)', () => {
  test('its keys equal CAUSES in order and its values are all in KINDS', () => {
    expect(Object.keys(KIND_BY_CAUSE)).toEqual(CAUSES);
    for (const kind of Object.values(KIND_BY_CAUSE)) expect(KINDS).toContain(kind);
  });

  test('every kind has a label, and kindOf maps causes and returns null otherwise', () => {
    expect(Object.keys(KIND_LABEL).sort()).toEqual([...KINDS].sort());
    expect(kindOf('judged-failed')).toBe('build-defect');
    expect(kindOf('never-exercised')).toBe('evidence-gap');
    expect(kindOf('capability-absent')).toBe('not-checkable-here');
    expect(kindOf(null)).toBeNull();
    expect(kindOf('toString')).toBeNull();
    expect(kindOf('nonsense')).toBeNull();
  });
});

describe('decideNext: settledEvidenceGaps (triage D6)', () => {
  const base = { iteration: 2, unbuilt: [], met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };

  test('throws a TypeError naming the field when absent or not an array', () => {
    const input = { ...base, gaps: [], previousGaps: null };
    expect(() => decideNext(input)).toThrow(TypeError);
    expect(() => decideNext(input)).toThrow(/input\.settledEvidenceGaps is required/);
    expect(() => decideNext({ ...input, settledEvidenceGaps: 'X' })).toThrow(/settledEvidenceGaps/);
  });

  test('a settled id is not a closure: [X,B] after [X,B] with X settled still stalls', () => {
    const r = decideNext({ ...base, gaps: ['X', 'B'], previousGaps: ['X', 'B'], settledEvidenceGaps: ['X'] });
    expect(r.action).toBe('exit-stalled');
    expect(r.closed).toEqual([]);
  });

  test('gaps [X] with X settled exits satisfied', () => {
    const r = decideNext({ ...base, gaps: ['X'], previousGaps: ['X'], settledEvidenceGaps: ['X'] });
    expect(r.action).toBe('exit-satisfied');
  });

  test('the same with X must-pass exits must-pass-unproven', () => {
    const r = decideNext({ ...base, gaps: ['X'], previousGaps: ['X'], settledEvidenceGaps: ['X'], mustPass: ['X'] });
    expect(r.action).toBe('exit-must-pass-unproven');
  });

  test('a settled id does not hold the run to the cap', () => {
    const r = decideNext({ ...base, iteration: 3, gaps: ['X'], previousGaps: null, settledEvidenceGaps: ['X'] });
    expect(r.action).toBe('exit-satisfied');
  });
});

describe('decideNext: causes, previousCauses, awaitingRegression (causes D12)', () => {
  const base = { iteration: 2, unbuilt: [], met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };

  test('each new input throws a TypeError naming it when absent or wrongly typed', () => {
    const input = { ...base, gaps: [], previousGaps: null };
    for (const k of ['causes', 'previousCauses', 'awaitingRegression']) {
      const { [k]: _omit, ...rest } = input;
      expect(() => decideNext(rest)).toThrow(new RegExp(`input\\.${k} is required`));
      expect(() => decideNext({ ...input, [k]: 'X' })).toThrow(TypeError);
    }
  });

  test('an input omitting several fields still reports the earliest one', () => {
    const { causes, previousCauses, awaitingRegression, ...rest } = { ...base, gaps: [], previousGaps: null };
    expect(() => decideNext(rest)).toThrow(/input\.causes is required/);
    expect(() => decideNext({ ...rest, causes: [] })).toThrow(/input\.previousCauses is required/);
    expect(() => decideNext({ ...rest, causes: [], previousCauses: null })).toThrow(/input\.awaitingRegression is required/);
  });

  test('a closed cause with no closed criterion remediates, and is returned as closedCauses', () => {
    const r = decideNext({ ...base, gaps: ['A', 'B'], previousGaps: ['A', 'B'], causes: ['k2'], previousCauses: ['k1', 'k2'] });
    expect(r.action).toBe('remediate');
    expect(r.closed).toEqual([]);
    expect(r.closedCauses).toEqual(['k1']);
  });

  test('no closed criterion and no closed cause stalls, and the reason names both counts', () => {
    const r = decideNext({ ...base, gaps: ['A'], previousGaps: ['A'], causes: ['k1'], previousCauses: ['k1'] });
    expect(r.action).toBe('exit-stalled');
    expect(r.closedCauses).toEqual([]);
    expect(r.reason).toMatch(/no gaps and no causes/);
  });

  test('closedCauses is on every exit result', () => {
    expect(decideNext({ ...base, gaps: [], previousGaps: null }).closedCauses).toEqual([]);
    expect(decideNext({ ...base, gaps: [], unbuilt: ['A'], previousGaps: null }).closedCauses).toEqual([]);
    expect(decideNext({ ...base, iteration: 3, gaps: ['A'], previousGaps: null }).closedCauses).toEqual([]);
    expect(decideNext({ ...base, gaps: ['A'], previousGaps: null, refreshFailed: true }).closedCauses).toEqual([]);
    expect(decideNext({ ...base, gaps: [], previousGaps: null, total: 4, coverageFloor: 0.5, met: ['A'] }).closedCauses).toEqual([]);
    expect(decideNext({ ...base, gaps: [], previousGaps: null, mustPass: ['A'] }).closedCauses).toEqual([]);
  });

  test('awaiting ids neither hold the run open nor count as closed', () => {
    const sat = decideNext({ ...base, gaps: ['B', 'C'], previousGaps: ['A', 'B', 'C'], awaitingRegression: ['B', 'C'] });
    expect(sat.action).toBe('exit-satisfied');
    expect(sat.closed).toEqual(['A']);
    const r = decideNext({ ...base, gaps: ['A', 'B'], previousGaps: ['A', 'B'], awaitingRegression: ['B'] });
    expect(r.action).toBe('exit-stalled');
    expect(r.closed).toEqual([]);
  });
});

describe('verification-digest CLI (triage D9)', () => {
  const digestOf = (p) => JSON.parse(execFileSync('node', [MODULE_PATH, 'verification-digest', p]).toString()).digest;
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vdigest-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  test('is stable across CRLF/LF and surrounding whitespace', () => {
    const a = path.join(dir, 'a.md');
    const b = path.join(dir, 'b.md');
    fs.writeFileSync(a, '# V\nline two\n');
    fs.writeFileSync(b, '\n# V\r\nline two\r\n\n');
    expect(digestOf(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(digestOf(a)).toBe(digestOf(b));
  });

  test('differs when content changes', () => {
    const a = path.join(dir, 'a.md');
    const b = path.join(dir, 'b.md');
    fs.writeFileSync(a, 'one');
    fs.writeFileSync(b, 'two');
    expect(digestOf(a)).not.toBe(digestOf(b));
  });

  test('is "" for an absent file, and a missing path argument prints usage and fails', () => {
    expect(digestOf(path.join(dir, 'nope.md'))).toBe('');
    const bad = spawnSync('node', [MODULE_PATH, 'verification-digest']);
    expect(bad.status).not.toBe(0);
    expect(bad.stderr.toString()).toMatch(/verification-digest/);
  });
});

// ---------------------------------------------------------------------------
// preclassify (TRIAGE-B003)
// ---------------------------------------------------------------------------

describe('readMinifiedEnvironments', () => {
  const table = (rows) =>
    ['## 1. Environments', '', '| Name | URL / how to reach it | What it is for |', '|---|---|---|', ...rows].join('\n');

  test('names production and rows whose text says minified or production build', () => {
    const text = table([
      '| local | http://localhost:3000 | dev |',
      '| production | https://x.example | live |',
      '| staging | https://s.example | Production Build, minified bundle |',
      '| qa | https://q.example | MINIFIED output |',
    ]);
    expect(readMinifiedEnvironments(text).sort()).toEqual(['production', 'qa', 'staging']);
  });

  test('older file without the write column is still read; no table gives none', () => {
    expect(readMinifiedEnvironments(table(['| preview | u | prod build |']))).toEqual(['preview']);
    expect(readMinifiedEnvironments('# nothing here')).toEqual([]);
  });

  test('a negated form ("unminified", "non-minified", "non-production build") is not read as minified', () => {
    const text = table([
      '| local | http://localhost:3000 | dev server, unminified bundle |',
      '| preview | https://p.example | non-minified preview |',
      '| qa | https://q.example | a non-production build |',
      '| dev | https://d.example | dev server, not minified |',
      '| demo | https://e.example | non minified demo |',
    ]);
    expect(readMinifiedEnvironments(text)).toEqual([]);
  });

  test('rejects a non-string', () => {
    expect(() => readMinifiedEnvironments(null)).toThrow(TypeError);
  });
});

describe('preclassifyNotCheckable', () => {
  const crit = (id, derivation, extra = {}) => ({ id, derivation, skill: 'verify-design-structure', ...extra });
  const boards = [
    { id: '01-home', components: ['Header'] },
    { id: '02-parts', components: [] },
  ];

  test('parts board row is classified with the parts-board reason', () => {
    const out = preclassifyNotCheckable({
      criteria: [crit('ST-02-parts', 'check:verify-design-structure')],
      boards, environmentByCriterion: {}, minifiedEnvironments: [],
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: 'ST-02-parts', status: 'not_verifiable', kind: 'not-checkable-here',
      cause: 'capability-absent', preclassified: true,
    });
    expect(out[0].reason).toMatch(/parts board/);
  });

  test('real board on a minified environment is classified with the minified reason', () => {
    const out = preclassifyNotCheckable({
      criteria: [crit('ST-01-home', 'check:verify-design-structure')],
      boards, environmentByCriterion: { 'ST-01-home': 'Production' }, minifiedEnvironments: ['production'],
    });
    expect(out).toHaveLength(1);
    expect(out[0].reason).toMatch(/minified/);
  });

  test('environment row saying minified classifies; real board elsewhere does not', () => {
    const args = (env) => ({
      criteria: [crit('ST-01-home', 'check:verify-design-structure')],
      boards, environmentByCriterion: { 'ST-01-home': env }, minifiedEnvironments: ['staging'],
    });
    expect(preclassifyNotCheckable(args('staging'))).toHaveLength(1);
    expect(preclassifyNotCheckable(args('local'))).toEqual([]);
  });

  test('unknown board id and non-structure rows are left alone', () => {
    const out = preclassifyNotCheckable({
      criteria: [
        crit('ST-99-ghost', 'check:verify-design-structure'),
        crit('ST-02-parts', 'check:verify-flow-as-built'),
        { id: 'C1', derivation: 'prd', skill: null },
      ],
      boards, environmentByCriterion: { 'ST-99-ghost': 'production', C1: 'production' }, minifiedEnvironments: ['production'],
    });
    expect(out).toEqual([]);
  });

  test('throws on bad input', () => {
    expect(() => preclassifyNotCheckable(null)).toThrow(TypeError);
  });
});

describe('CLI: preclassify', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preclassify-cli-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const run = (args) => spawnSync('node', [MODULE_PATH, 'preclassify', ...args], { encoding: 'utf8' });
  const write = (name, obj) => {
    const f = path.join(dir, name);
    fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
    return f;
  };

  test('reads payload, verification and every --design-map; skips an unparseable one with stderr', () => {
    const payload = write('p.json', {
      criteria: [
        { id: 'ST-01-a', derivation: 'check:verify-design-structure' },
        { id: 'ST-02-b', derivation: 'check:verify-design-structure' },
      ],
      environmentByCriterion: {},
    });
    const ver = write('verification.md', '| Name | URL |\n|---|---|\n| local | x |\n');
    const m1 = write('m1.json', { boards: [{ id: '01-a', components: [] }] });
    const m2 = write('m2.json', { boards: [{ id: '02-b', components: [] }] });
    const bad = write('bad.json', '{nope');
    const r = run(['--file', payload, '--verification', ver, '--design-map', m1, '--design-map', bad, '--design-map', m2]);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).map((e) => e.id).sort()).toEqual(['ST-01-a', 'ST-02-b']);
    expect(r.stderr).toMatch(/bad\.json/);
  });

  test('missing --verification is a usage exit', () => {
    const payload = write('p.json', { criteria: [], environmentByCriterion: {} });
    const r = run(['--file', payload]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/Usage/);
  });
});

// ---------------------------------------------------------------------------
// renderReport: kind rendering (triage D16, D24) -- all of it gated on a criterion carrying `kind`
// ---------------------------------------------------------------------------
describe('renderReport: kind rendering', () => {
  const crit = (id, status, extra = {}) => ({
    id,
    statement: `statement for ${id}`,
    cites: 'FR-1',
    status,
    artifact: null,
    reason: `reason ${id}`,
    attempts: [],
    blocker: null,
    ...extra,
  });
  const baseFor = (outcome, criteria, extra = {}) => ({
    feature: 'demo',
    prd: 'docs/PRD/demo.md',
    definitionPath: '.trd-state/demo/success-definition.md',
    outcome,
    reason: 'r',
    criteria,
    ...extra,
  });
  const mixed = [
    crit('FS-1', 'met', { kind: null }),
    crit('FS-2', 'not_met', { cause: 'judged-failed', kind: 'build-defect' }),
    crit('FS-3', 'not_met', { cause: 'not-built', kind: 'build-defect' }),
    crit('FS-4', 'not_met', { cause: 'evidence-missing', kind: 'evidence-gap' }),
    crit('FS-5', 'not_verifiable', { cause: 'capability-absent', kind: 'not-checkable-here' }),
  ];

  test('Diagnosis leads with kind counts, plural rule pinned, then cause counts', () => {
    const report = renderReport(baseFor('stalled', mixed));
    expect(report).toContain(
      '**Diagnosis**: 4 open — 2 build defects, 1 evidence gap, 1 not checkable here — '
    );
    expect(report).toContain('judged failed');
    const two = renderReport(
      baseFor('stalled', [
        crit('A', 'not_verifiable', { cause: 'capability-absent', kind: 'not-checkable-here' }),
        crit('B', 'not_verifiable', { cause: 'capability-absent', kind: 'not-checkable-here' }),
        crit('C', 'not_met', { cause: 'never-exercised', kind: 'evidence-gap' }),
        crit('D', 'not_met', { cause: 'locator-not-found', kind: 'evidence-gap' }),
      ])
    );
    expect(two).toContain('2 evidence gaps, 2 not checkable here');
  });

  test('each non-met row shows its kind', () => {
    const report = renderReport(baseFor('stalled', mixed));
    expect(report).toMatch(/\| FS-2 \|.*build defect/);
    expect(report).toMatch(/\| FS-4 \|.*evidence gap/);
    expect(report).toMatch(/\| FS-5 \|.*not checkable here/);
  });

  test('falls back to the cause-derived kind, else unrecorded, on a mixed input', () => {
    const report = renderReport(
      baseFor('stalled', [
        crit('A', 'not_met', { cause: 'judged-failed', kind: 'build-defect' }),
        crit('B', 'not_met', { cause: 'evidence-stale' }),
        crit('C', 'not_met', {}),
      ])
    );
    expect(report).toContain('1 build defect, 1 evidence gap, 1 unrecorded');
  });

  const settled = crit('FS-9', 'not_met', {
    cause: 'evidence-missing',
    kind: 'evidence-gap',
    settled: 'definition-problem',
    reason: 'no output | names it',
  });

  test('a settled evidence gap is in its own section, not under Not Met', () => {
    const report = renderReport(baseFor('satisfied', [crit('FS-1', 'met', { kind: null }), settled]));
    expect(report).toContain('## Evidence gaps (definition problems)');
    expect(report).toContain(
      'The criterion asks for evidence the build does not produce — change the criterion or the build\'s outputs'
    );
    const section = report.split('## Evidence gaps (definition problems)')[1].split('\n## ')[0];
    expect(section).toContain('FS-9');
    expect(section).toContain('no output \\| names it');
    const notMet = report.split('## Not Met')[1].split('\n## ')[0];
    expect(notMet).not.toContain('FS-9');
    expect(notMet).toContain('_None._');
  });

  test('the section sits before ## Evidence', () => {
    const report = renderReport(
      baseFor('satisfied', [crit('FS-1', 'met', { kind: null, image: 'a.png', ui: true }), settled])
    );
    expect(report.indexOf('## Evidence gaps (definition problems)')).toBeLessThan(report.indexOf('## Evidence\n'));
    expect(report.indexOf('## Evidence\n')).toBeGreaterThan(0);
  });

  test('preclassified rows are marked', () => {
    const report = renderReport(
      baseFor('satisfied', [
        crit('FS-1', 'met', { kind: null }),
        crit('FS-2', 'not_verifiable', {
          cause: 'capability-absent',
          kind: 'not-checkable-here',
          preclassified: true,
          reason: 'parts board',
        }),
      ])
    );
    expect(report).toContain('parts board (classified before exercise)');
  });

  test('satisfied suffix counts settled evidence gaps beside not-verifiable ones', () => {
    const report = renderReport(
      baseFor('satisfied', [
        crit('FS-1', 'met', { kind: null }),
        crit('FS-2', 'not_verifiable', { kind: 'not-checkable-here', cause: 'capability-absent' }),
        settled,
      ])
    );
    expect(report).toContain('**Outcome**: Satisfied (1 of 3 not verifiable, 1 evidence gap — definition problem)');
  });

  test('Next line: refine-verification for a satisfied non-sweep run with a definition problem, the close-or-audit line without', () => {
    const withDp = renderReport(baseFor('satisfied', [crit('FS-1', 'met', { kind: null }), settled]));
    expect(withDp).toContain('/refine-verification');
    expect(withDp).not.toContain(SATISFIED_NEXT);
    const without = renderReport(baseFor('satisfied', [crit('FS-1', 'met', { kind: null })]));
    expect(without).toContain(SATISFIED_NEXT);
    const sweep = renderReport({ ...baseFor('satisfied', [crit('FS-1', 'met', { kind: null }), settled]), prd: 'x.sweep.md' });
    expect(sweep).toContain('commit the swept fixes');
  });

  test('gate: an all-met input with kind: null renders exactly as one with no kind key', () => {
    const withNull = baseFor('satisfied', [crit('FS-1', 'met', { kind: null }), crit('FS-2', 'met', { kind: null })]);
    const without = baseFor('satisfied', [crit('FS-1', 'met'), crit('FS-2', 'met')]);
    expect(renderReport(withNull)).toBe(renderReport(without));
  });

  test('gate closed: no Kind column, no section, old Diagnosis line', () => {
    const old = mixed.map(({ kind, ...rest }) => rest);
    const report = renderReport(baseFor('stalled', old));
    expect(report).not.toContain('Kind');
    expect(report).not.toContain('Evidence gaps (definition problems)');
    expect(report).toContain('**Diagnosis**: 4 open — ');
    expect(report).not.toMatch(/build defects?,/);
  });
});

// ---------------------------------------------------------------------------
// Off-host proof: reader, lookup verb, report line, readout verb (OHP-B001)
// ---------------------------------------------------------------------------
describe('offHostDeclarations (D1, D2)', () => {
  const J = '.github/workflows/ci.yml#read-aloud';
  const obj = (id, offHostProof, mustPass = true) => ({ id, mustPass, ...(offHostProof === undefined ? {} : { offHostProof }) });
  const decl = (objectives, criteria) => offHostDeclarations({ objectives, criteria });

  test('one named must-pass objective declaring a job is declared', () => {
    expect(decl([obj('O3', J)], [{ id: 'FS-3', mustPass: 'O3' }])).toEqual({
      declared: [{ id: 'FS-3', objectives: ['O3'], workflow: '.github/workflows/ci.yml', job: 'read-aloud' }],
      ignored: [],
    });
  });
  test('two named objectives declaring the same job are declared', () => {
    const r = decl([obj('O3', J), obj('O5', J)], [{ id: 'FS-4', mustPass: 'O3, O5' }]);
    expect(r.declared).toEqual([{ id: 'FS-4', objectives: ['O3', 'O5'], workflow: '.github/workflows/ci.yml', job: 'read-aloud' }]);
  });
  test('only one of two named objectives declaring a job is ignored', () => {
    const r = decl([obj('O3', J), obj('O5')], [{ id: 'FS-4', mustPass: 'O3, O5' }]);
    expect(r.declared).toEqual([]);
    expect(r.ignored).toEqual([{ id: 'FS-4', cell: 'O3, O5', reason: 'not declared for every named objective' }]);
  });
  test('two different jobs are ignored', () => {
    const r = decl([obj('O3', J), obj('O5', '.github/workflows/ci.yml#other')], [{ id: 'FS-4', mustPass: 'O3 O5' }]);
    expect(r.declared).toEqual([]);
    expect(r.ignored.map((i) => i.reason)).toEqual(['not declared for every named objective']);
  });
  test('a cell on an objective not marked must-pass is ignored', () => {
    const r = decl([obj('O1', J, false)], [{ id: 'FS-1', mustPass: 'O1' }]);
    expect(r).toEqual({ declared: [], ignored: [{ id: 'O1', cell: J, reason: 'not must-pass' }] });
  });
  test.each([
    ['a non-YAML workflow file', '.github/workflows/ci.sh#job'],
    ['a basename starting with a dash', '.github/workflows/-ci.yml#job'],
    ['an empty job', '.github/workflows/ci.yml#  '],
    ['a job starting with a dash', '.github/workflows/ci.yml#--help'],
    ['no # at all', '.github/workflows/ci.yml'],
  ])('%s is ignored as malformed', (_n, cell) => {
    const r = decl([obj('O3', cell)], [{ id: 'FS-3', mustPass: 'O3' }]);
    expect(r.declared).toEqual([]);
    expect(r.ignored).toEqual([{ id: 'O3', cell, reason: 'malformed' }]);
  });
  test('a job name may contain # and spaces; only the first # splits', () => {
    expect(decl([obj('O3', 'ci.yml#build #2 fast')], [{ id: 'F', mustPass: 'O3' }]).declared[0]).toMatchObject({ workflow: 'ci.yml', job: 'build #2 fast' });
  });
  test('placeholders and a TRD with no column yield nothing', () => {
    expect(decl([obj('O3', 'none')], [{ id: 'F', mustPass: 'O3' }])).toEqual({ declared: [], ignored: [] });
    expect(decl([obj('O3')], [{ id: 'F', mustPass: 'O3' }])).toEqual({ declared: [], ignored: [] });
  });
  test('rejects non-array input', () => {
    expect(() => offHostDeclarations({ objectives: null, criteria: [] })).toThrow(TypeError);
  });
});

describe('off-host-proofs and off-host-proven verbs (D4, D5, D14)', () => {
  const { execFileSync: git } = require('child_process');
  let root; let bin; let log; let env; let head;
  const sh = (cmd, args, cwd = root) => git(cmd, args, { cwd, encoding: 'utf8' }).trim();
  const TRD_TEXT = [
    '# T', '', '## Objectives', '',
    '| ID | Objective | Source | Must pass | Off-host proof |', '|--|--|--|--|--|',
    '| O1 | read aloud | s | yes | .github/workflows/ci.yml#read-aloud |', '',
  ].join('\n');
  const DEF_TEXT = [
    '# D', '',
    '| ID | Functional statement | Cites | Evidence | Derivation | Tier 1 | Parts | Must pass |', '|--|--|--|--|--|--|--|--|',
    '| FS-1 | Speaks the passage | c | e | [read] | judge-only | | O1 |', '',
  ].join('\n');

  // A stub gh that switches on `run list` / `run view`, logs every argv, and takes its replies from files.
  const writeStub = () => {
    fs.writeFileSync(path.join(bin, 'gh'), [
      '#!/bin/sh',
      'echo "$@" >> "$STUB_LOG"',
      '[ -n "$STUB_FAIL" ] && { echo "HTTP 500" >&2; exit 1; }',
      'case "$1 $2" in',
      '  "run list") cat "$STUB_LIST" ;;',
      '  "run view") if [ -f "$STUB_VIEW.$3" ]; then cat "$STUB_VIEW.$3"; else cat "$STUB_VIEW"; fi ;;',
      '  *) exit 1 ;;',
      'esac', '',
    ].join('\n'), { mode: 0o755 });
  };
  const reply = (list, jobs) => {
    fs.writeFileSync(path.join(root, '.stub-list'), JSON.stringify(list));
    fs.writeFileSync(path.join(root, '.stub-view'), JSON.stringify({ jobs }));
  };
  const runOf = (over = {}) => ({ databaseId: 4242, status: 'completed', conclusion: 'success', url: 'https://example.test/runs/4242', headSha: head, createdAt: '2026-11-12T00:00:00Z', ...over });
  const jobOf = (over = {}) => ({ name: 'read-aloud', databaseId: 777, status: 'completed', conclusion: 'success', ...over });
  const proofs = (extra = []) => {
    const r = spawnSync('node', [MODULE_PATH, 'off-host-proofs', '--trd', 'trd.md', '--definition', 'def.md', ...extra], { cwd: root, env, encoding: 'utf8' });
    return { ...r, json: r.stdout ? JSON.parse(r.stdout) : null };
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ohp-'));
    bin = path.join(root, '.bin'); fs.mkdirSync(bin);
    log = path.join(root, '.stub.log');
    sh('git', ['init', '-q']); sh('git', ['config', 'user.email', 't@t']); sh('git', ['config', 'user.name', 't']);
    fs.writeFileSync(path.join(root, 'trd.md'), TRD_TEXT);
    fs.writeFileSync(path.join(root, 'def.md'), DEF_TEXT);
    fs.mkdirSync(path.join(root, 'src')); fs.writeFileSync(path.join(root, 'src', 'a.js'), 'a');
    fs.writeFileSync(path.join(root, '.gitignore'), '.bin\n.stub*\n');
    sh('git', ['add', '-A']); sh('git', ['commit', '-qm', 'init']);
    head = sh('git', ['rev-parse', 'HEAD']);
    writeStub();
    env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, STUB_LOG: log, STUB_LIST: path.join(root, '.stub-list'), STUB_VIEW: path.join(root, '.stub-view') };
    reply([runOf()], [jobOf()]);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  test('green carries the run id, URL and HEAD; argv shows --workflow=ci.yml as one argument and the HEAD sha', () => {
    const { json, status } = proofs();
    expect(status).toBe(0);
    expect(json.proofs).toEqual([expect.objectContaining({ id: 'FS-1', workflow: '.github/workflows/ci.yml', job: 'read-aloud', status: 'green', runId: 4242, url: 'https://example.test/runs/4242', commit: head })]);
    const lines = fs.readFileSync(log, 'utf8').trim().split('\n');
    expect(lines[0]).toMatch(/^run list --workflow=ci\.yml /);
    expect(lines[0]).toContain(`--commit=${head}`);
    expect(lines[1]).toMatch(/^run view 4242 /);
  });
  test('red when the job concluded failure', () => {
    reply([runOf()], [jobOf({ conclusion: 'failure' })]);
    expect(proofs().json.proofs[0]).toMatchObject({ status: 'red', runId: 4242 });
  });
  test('pending when the run, or the job, has not completed', () => {
    reply([runOf({ status: 'in_progress', conclusion: '' })], []);
    expect(proofs().json.proofs[0].status).toBe('pending');
    reply([runOf()], [jobOf({ status: 'in_progress', conclusion: null })]);
    expect(proofs().json.proofs[0].status).toBe('pending');
  });
  test('missing when no run is for HEAD, or the run has no job of that name', () => {
    reply([runOf({ headSha: 'f'.repeat(40) })], []);
    expect(proofs().json.proofs[0].status).toBe('missing');
    reply([runOf()], [jobOf({ name: 'other' })]);
    expect(proofs().json.proofs[0].status).toBe('missing');
  });
  test('the newest run for HEAD wins', () => {
    reply([runOf({ databaseId: 1, createdAt: '2026-11-11T00:00:00Z' }), runOf({ databaseId: 2, createdAt: '2026-11-12T00:00:00Z' })], [jobOf()]);
    expect(proofs().json.proofs[0].runId).toBe(2);
  });
  test('error when gh fails, and when databaseId is not a positive integer (no gh run view call)', () => {
    expect(proofs().json.proofs[0].status).toBe('green');
    env.STUB_FAIL = '1';
    expect(proofs().json.proofs[0].status).toBe('error');
    delete env.STUB_FAIL;
    fs.writeFileSync(log, '');
    reply([runOf({ databaseId: '4242; rm -rf /' })], [jobOf()]);
    expect(proofs().json.proofs[0].status).toBe('error');
    expect(fs.readFileSync(log, 'utf8')).not.toMatch(/run view/);
  });
  test('every entry carries jobId from gh run view, null when there is no job', () => {
    expect(proofs().json.proofs[0]).toMatchObject({ status: 'green', jobId: 777 });
    reply([runOf()], [jobOf({ conclusion: 'failure', databaseId: 991 })]);
    expect(proofs().json.proofs[0]).toMatchObject({ status: 'red', jobId: 991 });
    reply([runOf({ headSha: 'f'.repeat(40) })], []);
    expect(proofs().json.proofs[0]).toMatchObject({ status: 'missing', jobId: null });
  });

  describe('baseline (D13)', () => {
    let baseSha;
    const viewFor = (id, jobs) => fs.writeFileSync(path.join(root, `.stub-view.${id}`), JSON.stringify({ jobs }));
    const logged = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '');
    // HEAD moves one commit past the base, so the merge base is a different commit from HEAD.
    beforeEach(() => {
      baseSha = head;
      sh('git', ['branch', 'base', baseSha]);
      fs.writeFileSync(path.join(root, 'src', 'b.js'), 'b');
      sh('git', ['add', '-A']); sh('git', ['commit', '-qm', 'feature']);
      head = sh('git', ['rev-parse', 'HEAD']);
    });
    const both = (headJob, baseRun) => {
      const runs = [runOf({ databaseId: 4242, headSha: head })];
      if (baseRun) runs.push(runOf({ databaseId: 4343, headSha: baseSha, ...baseRun }));
      fs.writeFileSync(path.join(root, '.stub-list'), JSON.stringify(runs));
      viewFor(4242, [headJob]);
    };

    test('red on HEAD and red on the base head is baseline, and keeps HEAD run and job ids', () => {
      both(jobOf({ conclusion: 'failure', databaseId: 991 }), {});
      viewFor(4343, [jobOf({ conclusion: 'failure', databaseId: 992 })]);
      expect(proofs(['--base', 'base']).json.proofs[0]).toMatchObject({ status: 'baseline', runId: 4242, jobId: 991, commit: head });
      expect(proofs(['--base', 'base']).json.proofs[0].reason).toContain(baseSha.slice(0, 7));
    });
    test('red on HEAD and green on the base head stays red', () => {
      both(jobOf({ conclusion: 'failure' }), {});
      viewFor(4343, [jobOf()]);
      expect(proofs(['--base', 'base']).json.proofs[0].status).toBe('red');
    });
    test('red on HEAD with no base run, or an unfinished one, stays red', () => {
      both(jobOf({ conclusion: 'failure' }), null);
      expect(proofs(['--base', 'base']).json.proofs[0].status).toBe('red');
      both(jobOf({ conclusion: 'failure' }), { status: 'in_progress', conclusion: '' });
      expect(proofs(['--base', 'base']).json.proofs[0].status).toBe('red');
    });
    test('the base is looked up only for a red job', () => {
      both(jobOf(), {});
      expect(proofs(['--base', 'base']).json.proofs[0].status).toBe('green');
      expect(logged()).not.toContain(`--commit=${baseSha}`);
    });
    test('the base commit is the merge base, not the moving tip', () => {
      sh('git', ['checkout', '-q', 'base']);
      fs.writeFileSync(path.join(root, 'src', 'tip.js'), 't');
      sh('git', ['add', '-A']); sh('git', ['commit', '-qm', 'tip moves on']);
      sh('git', ['checkout', '-q', '-']);
      both(jobOf({ conclusion: 'failure' }), {});
      viewFor(4343, [jobOf({ conclusion: 'failure' })]);
      expect(proofs(['--base', 'base']).json.proofs[0].status).toBe('baseline');
      expect(logged()).toContain(`--commit=${baseSha}`);
    });
    test('no --base, no PR and no origin/HEAD is today\'s red, with no base lookup', () => {
      both(jobOf({ conclusion: 'failure' }), {});
      viewFor(4343, [jobOf({ conclusion: 'failure' })]);
      expect(proofs().json.proofs[0].status).toBe('red');
      expect(logged()).not.toContain(`--commit=${baseSha}`);
    });
    test('the open PR\'s base branch is used when --base is absent', () => {
      sh('git', ['update-ref', 'refs/remotes/origin/main', baseSha]);
      fs.writeFileSync(path.join(bin, 'gh'), fs.readFileSync(path.join(bin, 'gh'), 'utf8')
        .replace('case "$1 $2" in', 'case "$1 $2" in\n  "pr view") echo \'{"baseRefName":"main"}\' ;;'));
      both(jobOf({ conclusion: 'failure' }), {});
      viewFor(4343, [jobOf({ conclusion: 'failure' })]);
      expect(proofs().json.proofs[0].status).toBe('baseline');
    });
    test('origin/HEAD is the last fallback', () => {
      sh('git', ['update-ref', 'refs/remotes/origin/main', baseSha]);
      sh('git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
      both(jobOf({ conclusion: 'failure' }), {});
      viewFor(4343, [jobOf({ conclusion: 'failure' })]);
      expect(proofs().json.proofs[0].status).toBe('baseline');
    });
    test('a base that is HEAD itself gives no baseline check', () => {
      sh('git', ['branch', 'same']);
      both(jobOf({ conclusion: 'failure' }), {});
      expect(proofs(['--base', 'same']).json.proofs[0].status).toBe('red');
      expect(logged().match(/^run list /gm)).toHaveLength(1);
    });
    test('--base starting with a dash is refused, and an unknown ref means no baseline', () => {
      const r = proofs(['--base', '-x']);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/Usage/);
      both(jobOf({ conclusion: 'failure' }), {});
      expect(proofs(['--base', 'no-such-ref']).json.proofs[0].status).toBe('red');
    });
  });

  test('error, exit 0, when gh is absent', () => {
    const r = spawnSync('node', [MODULE_PATH, 'off-host-proofs', '--trd', 'trd.md', '--definition', 'def.md'], { cwd: root, env: { ...process.env, PATH: path.dirname(process.execPath) }, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).proofs[0].status).toBe('error');
  });
  test('dirty: an uncommitted change under a covered path, including a new file in a new directory', () => {
    const covers = path.join(root, 'covers.json');
    fs.writeFileSync(covers, JSON.stringify({ 'FS-1': ['src/'] }));
    fs.mkdirSync(path.join(root, 'src', 'deep')); fs.writeFileSync(path.join(root, 'src', 'deep', 'new.js'), 'n');
    expect(proofs(['--covers', covers]).json.proofs[0]).toMatchObject({ status: 'dirty' });
    expect(fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '').toBe('');
  });
  test('an uncommitted change outside the covers does not void a green proof', () => {
    const covers = path.join(root, 'covers.json');
    fs.writeFileSync(covers, JSON.stringify({ 'FS-1': ['src/'] }));
    fs.writeFileSync(path.join(root, 'other.js'), 'x');
    expect(proofs(['--covers', covers]).json.proofs[0].status).toBe('green');
  });
  test('dirty: with no covers record, an uncommitted shipped path voids it; a docs change does not', () => {
    fs.mkdirSync(path.join(root, 'docs')); fs.writeFileSync(path.join(root, 'docs', 'n.md'), 'n');
    expect(proofs().json.proofs[0].status).toBe('green');
    fs.mkdirSync(path.join(root, 'lib')); fs.writeFileSync(path.join(root, 'lib', 'new.js'), 'n');
    expect(proofs().json.proofs[0].status).toBe('dirty');
  });
  test('--ids restricts proofs to the named subset', () => {
    fs.writeFileSync(path.join(root, 'def.md'), DEF_TEXT + '| FS-2 | Other | c | e | [read] | judge-only | | O1 |\n');
    expect(proofs().json.proofs.map((p) => p.id)).toEqual(['FS-1', 'FS-2']);
    expect(proofs(['--ids', 'FS-2']).json.proofs.map((p) => p.id)).toEqual(['FS-2']);
  });
  test('a missing flag and an unreadable TRD each exit 1', () => {
    expect(spawnSync('node', [MODULE_PATH, 'off-host-proofs', '--trd', 'trd.md'], { cwd: root, env, encoding: 'utf8' }).status).toBe(1);
    const r = spawnSync('node', [MODULE_PATH, 'off-host-proofs', '--trd', 'nope.md', '--definition', 'def.md'], { cwd: root, env, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/off-host-proofs/);
  });

  describe('off-host-proven', () => {
    const state = (dir, criteria) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'verification-state.json'), JSON.stringify({ criteria })); };
    const proof = (runId) => ({ kind: 'off-host', workflow: '.github/workflows/ci.yml', job: 'read-aloud', runId, url: `https://example.test/${runId}`, commit: head });
    const proven = (dir) => JSON.parse(execFileSync('node', [MODULE_PATH, 'off-host-proven', '--state-dir', dir]).toString());

    test('prints [] for a missing dir', () => {
      expect(proven(path.join(root, 'nope'))).toEqual([]);
    });
    test('reads the statement from the definition, null when absent', () => {
      const dir = path.join(root, 'sd');
      state(dir, [{ id: 'FS-1', status: 'met', proof: proof(1) }, { id: 'FS-2', status: 'met', proof: proof(2) }, { id: 'FS-3', status: 'met' }]);
      fs.writeFileSync(path.join(dir, 'success-definition.md'), DEF_TEXT);
      expect(proven(dir)).toEqual([
        { id: 'FS-1', statement: 'Speaks the passage', workflow: '.github/workflows/ci.yml', job: 'read-aloud', runId: 1, url: 'https://example.test/1', commit: head },
        expect.objectContaining({ id: 'FS-2', statement: null, runId: 2 }),
      ]);
    });
    test('reverify/ overlays per id: the re-proof wins', () => {
      const dir = path.join(root, 'sd2');
      state(dir, [{ id: 'FS-1', status: 'met', proof: proof(1) }, { id: 'FS-2', status: 'met', proof: proof(2) }]);
      state(path.join(dir, 'reverify'), [{ id: 'FS-1', status: 'met', proof: proof(9) }, { id: 'FS-2', status: 'not_verifiable' }]);
      expect(proven(dir).map((p) => [p.id, p.runId])).toEqual([['FS-1', 9]]);
    });
  });

  test('offHostDeclarationsFromFiles reads the column by header name from a TRD file', () => {
    expect(offHostDeclarationsFromFiles(path.join(root, 'trd.md'), path.join(root, 'def.md')).declared).toEqual([
      { id: 'FS-1', objectives: ['O1'], workflow: '.github/workflows/ci.yml', job: 'read-aloud' },
    ]);
  });
});

describe('renderReport: Proven off-host line (D13)', () => {
  const base = { feature: 'f', prd: 'p', definitionPath: 'd', outcome: 'satisfied', reason: 'r' };
  const met = { id: 'FS-1', status: 'met', tier1: null, artifact: 'u', reason: 'r' };
  test('without any proof the report has no such line', () => {
    expect(renderReport({ ...base, criteria: [met] })).not.toContain('Proven off-host');
  });
  test('with one it prints the line naming the run', () => {
    const proof = { kind: 'off-host', workflow: '.github/workflows/ci.yml', job: 'read-aloud', runId: 4242, url: 'https://example.test/4242', commit: 'abc' };
    const report = renderReport({ ...base, criteria: [{ ...met, proof }] });
    expect(report).toContain('**Proven off-host**: FS-1 — .github/workflows/ci.yml#read-aloud, run 4242 (https://example.test/4242)');
  });
});

describe('recordNonBlockingFollowups and the Not blocking report line (FIX-003)', () => {
  const discovered = require('./discovered');
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nonblocking-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const entries = [
    { id: 'FS-2', reason: 'the export button is missing' },
    { id: 'FS-3', reason: 'the footer wraps' },
  ];

  test('writes one product follow-up row per entry', () => {
    const out = recordNonBlockingFollowups(dir, entries, '2026-11-12T00:00:00.000Z');
    expect(out).toEqual({ recorded: ['FS-2', 'FS-3'], skipped: [], failed: [] });
    const rows = discovered.readAll(dir);
    expect(rows).toHaveLength(2);
    for (const [i, r] of rows.entries()) {
      expect(r).toMatchObject({
        kind: 'gap',
        foundBy: 'verify-functional',
        status: 'not_met',
        ref: entries[i].id,
        rankClass: 'product',
        blocksFeature: false,
      });
      expect(r.summary.startsWith(`[non-blocking] ${entries[i].id}:`)).toBe(true);
    }
    expect(discovered.promotable(rows)).toEqual([]);
  });

  test('a second call writes nothing (dedupe)', () => {
    recordNonBlockingFollowups(dir, entries);
    const again = recordNonBlockingFollowups(dir, entries);
    expect(again).toEqual({ recorded: [], skipped: ['FS-2', 'FS-3'], failed: [] });
    expect(discovered.readAll(dir)).toHaveLength(2);
  });

  test('an empty list writes nothing and creates no file', () => {
    expect(recordNonBlockingFollowups(dir, [])).toEqual({ recorded: [], skipped: [], failed: [] });
    expect(recordNonBlockingFollowups(dir, undefined)).toEqual({ recorded: [], skipped: [], failed: [] });
    expect(fs.existsSync(path.join(dir, 'discovered.jsonl'))).toBe(false);
  });

  test('accepts bare ids from the decide-next result', () => {
    expect(recordNonBlockingFollowups(dir, ['FS-9']).recorded).toEqual(['FS-9']);
    expect(discovered.readAll(dir)[0].summary.startsWith('[non-blocking] FS-9:')).toBe(true);
  });

  test('CLI record-nonblocking prints recorded and skipped', () => {
    const run = () =>
      JSON.parse(
        execFileSync('node', [MODULE_PATH, 'record-nonblocking', '--state-dir', dir, '--payload', JSON.stringify(entries)], {
          encoding: 'utf8',
        })
      );
    expect(run()).toEqual({ recorded: ['FS-2', 'FS-3'], skipped: [], failed: [] });
    expect(run()).toEqual({ recorded: [], skipped: ['FS-2', 'FS-3'], failed: [] });
  });

  test('CLI record-nonblocking --file reads the payload from a file (reasons with quotes)', () => {
    const file = path.join(dir, 'payload.json');
    fs.writeFileSync(file, JSON.stringify([{ id: 'FS-4', reason: "the button doesn't render" }]));
    const out = JSON.parse(execFileSync('node', [MODULE_PATH, 'record-nonblocking', '--state-dir', dir, '--file', file], { encoding: 'utf8' }));
    expect(out).toEqual({ recorded: ['FS-4'], skipped: [], failed: [] });
    expect(discovered.readAll(dir)[0].summary).toContain("doesn't render");
  });

  test('records again once a later row for the ref has superseded the follow-up', () => {
    recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T00:00:00.000Z');
    discovered.record(dir, { kind: 'gap', foundBy: 'verify-build --fix', status: 'met', ref: 'FS-2', summary: 'FS-2 met' }, '2026-11-12T01:00:00.000Z');
    const again = recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T02:00:00.000Z');
    expect(again).toEqual({ recorded: ['FS-2'], skipped: [], failed: [] });
  });

  test('a row resolved "filed <url>" is not re-recorded on a second call', () => {
    recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T00:00:00.000Z');
    const row = discovered.readAll(dir)[0];
    expect(discovered.resolve(dir, { ts: row.ts, summary: row.summary }, 'filed https://github.com/o/r/issues/9')).toBe(true);
    const again = recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T03:00:00.000Z');
    expect(again).toEqual({ recorded: [], skipped: ['FS-2'], failed: [] });
    expect(discovered.readAll(dir).filter((r) => r.ref === 'FS-2' && String(r.summary).startsWith('[non-blocking]'))).toHaveLength(1);
  });

  test('a row resolved some other way (fixed) is recorded afresh', () => {
    recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T00:00:00.000Z');
    const row = discovered.readAll(dir)[0];
    discovered.resolve(dir, { ts: row.ts, summary: row.summary }, 'fixed in abc123');
    expect(recordNonBlockingFollowups(dir, [entries[0]], '2026-11-12T03:00:00.000Z').recorded).toEqual(['FS-2']);
  });

  test('a repeated id in one list writes once', () => {
    expect(recordNonBlockingFollowups(dir, ['FS-5', 'FS-5'])).toEqual({ recorded: ['FS-5'], skipped: ['FS-5'], failed: [] });
  });

  test('a row that cannot be written is failed, never skipped', () => {
    // A state dir under a regular file cannot be created, so record() returns false.
    const blocker = path.join(dir, 'not-a-dir');
    fs.writeFileSync(blocker, '');
    expect(recordNonBlockingFollowups(path.join(blocker, 'state'), ['FS-6'])).toEqual({ recorded: [], skipped: [], failed: ['FS-6'] });
  });

  test('CLI record-nonblocking rejects a payload that is not an array', () => {
    let err;
    try {
      execFileSync('node', [MODULE_PATH, 'record-nonblocking', '--state-dir', dir, '--payload', JSON.stringify({ nonBlocking: entries })], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeDefined();
    expect(err.status).toBe(1);
    expect(String(err.stderr)).toMatch(/must be a JSON array/);
    expect(fs.existsSync(path.join(dir, 'discovered.jsonl'))).toBe(false);
  });

  describe('renderReport', () => {
    const base = {
      feature: 'f',
      prd: 'p',
      definitionPath: 'd',
      outcome: 'satisfied',
      reason: 'all clear',
      criteria: [{ id: 'FS-1', status: 'met', tier1: null, artifact: 'u', reason: 'r' }],
    };
    test('prints the Not blocking line right after Reason', () => {
      const lines = renderReport({ ...base, nonBlocking: entries }).split('\n');
      const i = lines.findIndex((l) => l.startsWith('**Reason**'));
      expect(lines[i + 1]).toBe(
        '**Not blocking**: 2 failure(s) on criteria not marked must-pass, filed as defect issues: the export button is missing (FS-2), the footer wraps (FS-3) (verification.md: Blocking: must-pass only)'
      );
    });
    test('a bare id (no reason) is printed as the id alone', () => {
      expect(renderReport({ ...base, nonBlocking: ['FS-9'] })).toContain('filed as defect issues: FS-9 (verification.md');
    });
    test('blockingNote emits exactly one Blocking line naming the reason, right after Reason', () => {
      const lines = renderReport({ ...base, blockingNote: 'must-pass only was declared but no issue tracker is reachable (Tracker: none)' }).split('\n');
      const hits = lines.filter((l) => l.startsWith('**Blocking**'));
      expect(hits).toEqual([
        '**Blocking**: must-pass only is declared but not applied: must-pass only was declared but no issue tracker is reachable (Tracker: none); every failing criterion blocks',
      ]);
      expect(lines[lines.findIndex((l) => l.startsWith('**Reason**')) + 1]).toBe(hits[0]);
    });
    test('is byte-identical without blockingNote', () => {
      expect(renderReport({ ...base, blockingNote: '' })).toBe(renderReport(base));
      expect(renderReport(base)).not.toContain('**Blocking**');
    });
    test('is byte-identical without nonBlocking', () => {
      expect(renderReport({ ...base, nonBlocking: [] })).toBe(renderReport(base));
      expect(renderReport(base)).not.toContain('Not blocking');
    });
  });
});

// ---------------------------------------------------------------------------
// Core boards (core-boards-in-designs D12, D13, D15): Board class, evidenceOnly, coreMustPass
// ---------------------------------------------------------------------------

describe('CLI: must-pass-coverage reads the Board class column (core-boards D12)', () => {
  const run = (rows, { objectives = [] } = {}) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpc-class-'));
    const trd = path.join(dir, 'trd.md');
    const definition = path.join(dir, 'definition.md');
    fs.writeFileSync(trd, [
      '# T', '', '## Objectives', '',
      '| ID | Objective | Must pass |', '|----|-----------|-----------|',
      ...objectives.map((o) => `| ${o} | thing | yes |`), ...(objectives.length ? [] : ['| O1 | thing | |']), '',
    ].join('\n'));
    fs.writeFileSync(definition, [
      '# D', '',
      '| ID | Functional statement | Must pass | Board class |', '|----|----|----|----|',
      ...rows.map(([id, mp, cls]) => `| ${id} | s | ${mp} | ${cls} |`), '',
    ].join('\n'));
    return JSON.parse(execFileSync('node', [MODULE_PATH, 'must-pass-coverage', '--trd', trd, '--definition', definition]).toString());
  };

  test('2 core, 3 evidence-only and 1 blank row with no must-pass objective', () => {
    const r = run([
      ['DC-1', '', 'core'], ['DC-2', '', '`core`'], ['DC-3', '', 'evidence-only'],
      ['DC-4', '', '**evidence-only**'], ['DC-5', '', 'evidence-only'], ['DC-6', '', ''],
    ]);
    expect(r.criteria).toEqual(['DC-1', 'DC-2']);
    expect(r.coreCriteria).toEqual(['DC-1', 'DC-2']);
    expect(r.evidenceOnly).toEqual(['DC-3', 'DC-4', 'DC-5']);
    expect(r.classIssues).toEqual([]);
  });

  test('a Core-ish value is ordinary and listed in classIssues', () => {
    const r = run([['DC-1', '', 'Core-ish']]);
    expect(r.criteria).toEqual([]);
    expect(r.evidenceOnly).toEqual([]);
    expect(r.classIssues).toMatchObject([{ criterion: 'DC-1', value: 'core-ish' }]);
  });

  test('an evidence-only row naming a declared must-pass objective stays must-pass and is a classIssue', () => {
    const r = run([['DC-1', 'O1', 'evidence-only']], { objectives: ['O1'] });
    expect(r.criteria).toEqual(['DC-1']);
    expect(r.evidenceOnly).toEqual([]);
    expect(r.coreCriteria).toEqual([]);
    expect(r.classIssues).toMatchObject([{ criterion: 'DC-1', value: 'evidence-only' }]);
  });

  test('a core row that also names an objective appears once in criteria and not in coreCriteria', () => {
    const r = run([['DC-1', 'O1', 'core']], { objectives: ['O1'] });
    expect(r.criteria).toEqual(['DC-1']);
    expect(r.coreCriteria).toEqual([]);
  });
});

describe('decideNext: evidenceOnly and coreMustPass (core-boards D13)', () => {
  const base = { iteration: 2, unbuilt: [], previousGaps: null, met: [], mustPass: [], mustPassUncovered: [], refreshFailed: false, settledEvidenceGaps: [], causes: [], previousCauses: null, awaitingRegression: [], evidenceOnly: [], coreMustPass: [] };

  test('absent evidenceOnly or coreMustPass throws naming it', () => {
    const { evidenceOnly, ...noEvidence } = { ...base, gaps: [] };
    expect(() => decideNext(noEvidence)).toThrow(TypeError);
    expect(() => decideNext(noEvidence)).toThrow(/input\.evidenceOnly is required/);
    const { coreMustPass, ...noCore } = { ...base, gaps: [] };
    expect(() => decideNext(noCore)).toThrow(/input\.coreMustPass is required/);
  });

  test('an id in both mustPass and evidenceOnly throws; a coreMustPass id not in mustPass throws', () => {
    expect(() => decideNext({ ...base, gaps: [], mustPass: ['A'], evidenceOnly: ['A'] })).toThrow(/both list A/);
    expect(() => decideNext({ ...base, gaps: [], mustPass: [], coreMustPass: ['A'] })).toThrow(/coreMustPass lists A/);
  });

  test('only evidence-only ids in gaps is exit-satisfied under both policies', () => {
    for (const blocking of ['all', 'must-pass']) {
      const r = decideNext({ ...base, gaps: ['E1', 'E2'], previousGaps: ['E1', 'E2'], evidenceOnly: ['E1', 'E2'], blocking });
      expect(r.action).toBe('exit-satisfied');
    }
  });

  test('an evidence-only id does not hold the run to the cap or count as stalled', () => {
    const r = decideNext({ ...base, iteration: 9, gaps: ['E1'], previousGaps: ['E1'], evidenceOnly: ['E1'] });
    expect(r.action).toBe('exit-satisfied');
  });

  test('a core id in gaps behaves as any must-pass gap under both policies', () => {
    for (const blocking of ['all', 'must-pass']) {
      const input = { ...base, mustPass: ['C1'], coreMustPass: ['C1'], blocking };
      expect(decideNext({ ...input, gaps: ['C1'], previousGaps: null }).action).toBe('remediate');
      expect(decideNext({ ...input, gaps: ['C1'], previousGaps: ['C1'] }).action).toBe('exit-stalled');
      expect(decideNext({ ...input, iteration: 5, gaps: ['C1'], previousGaps: ['C1', 'X'] }).action).toBe('exit-stuck');
    }
  });

  test('a core id not_verifiable (absent from met, not in gaps) is exit-must-pass-unproven under both policies', () => {
    for (const blocking of ['all', 'must-pass']) {
      const r = decideNext({ ...base, gaps: [], mustPass: ['C1'], coreMustPass: ['C1'], blocking });
      expect(r.action).toBe('exit-must-pass-unproven');
    }
  });

  test('the must-pass waiver stays inert when every must-pass id is a Core id', () => {
    const r = decideNext({ ...base, gaps: ['C1', 'O1'], previousGaps: ['C1', 'O1'], mustPass: ['C1'], coreMustPass: ['C1'], blocking: 'must-pass' });
    expect(r.action).toBe('exit-stalled');
    expect(r.nonBlocking).toBeUndefined();
  });

  test('the waiver still converts when a non-Core must-pass id exists and the open gap is ordinary', () => {
    const r = decideNext({ ...base, gaps: ['O1'], previousGaps: ['O1'], met: ['C1', 'M1'], mustPass: ['C1', 'M1'], coreMustPass: ['C1'], blocking: 'must-pass' });
    expect(r.action).toBe('exit-satisfied');
    expect(r.nonBlocking).toEqual(['O1']);
  });

  test('evidence-only rows leave the coverage-floor ratio: 2 of 4 ordinary met with 6 evidence-only unmet does not re-label', () => {
    const ev = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'];
    const r = decideNext({ ...base, gaps: [...ev], previousGaps: null, met: ['A', 'B'], total: 10, coverageFloor: 0.5, evidenceOnly: ev });
    expect(r.action).toBe('exit-satisfied');
    const without = decideNext({ ...base, gaps: [...ev], met: ['A', 'B'], total: 10, coverageFloor: 0.5 });
    expect(without.action).not.toBe('exit-satisfied');
  });

  test('a floor still re-labels when the ordinary criteria fall below it', () => {
    const r = decideNext({ ...base, gaps: [], met: ['A'], total: 10, coverageFloor: 0.5, evidenceOnly: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'] });
    expect(r.action).toBe('exit-insufficient-coverage');
    expect(r.reason).toContain('1/4');
  });
});

describe('renderReport: evidence-only label (core-boards D15)', () => {
  const input = {
    feature: 'f', prd: 'p', definitionPath: 'd', outcome: 'satisfied', reason: 'ok',
    criteria: [
      { id: 'DC-1', statement: 'core', status: 'met', artifact: 'a.png', reason: null, attempts: [], blocker: null },
      { id: 'DC-2', statement: 'state', status: 'not_met', artifact: null, reason: 'differs', attempts: [], blocker: null },
      { id: 'DC-3', statement: 'state met', status: 'met', artifact: 'b.png', reason: null, attempts: [], blocker: null },
    ],
  };

  test('an empty or absent list is byte-identical to today\'s report', () => {
    expect(renderReport({ ...input, evidenceOnly: [] })).toBe(renderReport(input));
  });

  test('a non-empty list adds the line and labels the Met and Not Met rows', () => {
    const out = renderReport({ ...input, evidenceOnly: ['DC-2', 'DC-3'] });
    expect(out).toContain('**Evidence only**: 2 frame(s)');
    const lines = out.split('\n');
    expect(lines.find((l) => l.startsWith('| DC-2 |'))).toContain('evidence only, never blocks');
    expect(lines.find((l) => l.startsWith('| DC-3 |'))).toContain('evidence only, never blocks');
    expect(lines.find((l) => l.startsWith('| DC-1 |'))).not.toContain('evidence only');
  });
});

describe('record-not-run and read-outcome', () => {
  const run = (args) => spawnSync('node', [MODULE_PATH, ...args], { encoding: 'utf8' });
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-notrun-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const args = () => [
    'record-not-run', '--state-dir', dir, '--feature', 'f',
    '--reason', 'no definition produced', '--prd', 'docs/TRD/f.md ## Intended Change',
    '--definition', path.join(dir, 'success-definition.md'),
  ];

  test('writes state and report from the same reason', () => {
    const r = run(args());
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ outcome: 'not-run', stateKept: false });
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'verification-state.json'), 'utf8'));
    expect(state).toEqual({
      iteration: 0, criteria: [], gapsClosed: [], outcome: 'not-run',
      reason: 'no definition produced', causes: [], exercised: [],
    });
    const report = fs.readFileSync(path.join(dir, 'verification-report.md'), 'utf8');
    expect(report).toContain('**Reason**: no definition produced');
    expect(report).toContain('**Source PRD**: docs/TRD/f.md ## Intended Change');
  });

  test('missing --reason exits 1 and writes nothing', () => {
    const a = args();
    a.splice(a.indexOf('--reason'), 2);
    const r = run(a);
    expect(r.status).toBe(1);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('keeps an interrupted (outcome null) state byte-identical but writes the report', () => {
    const sp = path.join(dir, 'verification-state.json');
    fs.writeFileSync(sp, '{"outcome":null,"iteration":2}');
    const r = run(args());
    expect(JSON.parse(r.stdout).stateKept).toBe(true);
    expect(fs.readFileSync(sp, 'utf8')).toBe('{"outcome":null,"iteration":2}');
    expect(fs.existsSync(path.join(dir, 'verification-report.md'))).toBe(true);
  });

  test('overwrites a finished earlier state', () => {
    const sp = path.join(dir, 'verification-state.json');
    fs.writeFileSync(sp, '{"outcome":"satisfied","criteria":[]}');
    run(args());
    expect(JSON.parse(fs.readFileSync(sp, 'utf8')).outcome).toBe('not-run');
  });

  describe('read-outcome', () => {
    const writeImpl = (startedAt) =>
      fs.writeFileSync(
        path.join(dir, 'implement.json'),
        JSON.stringify({ functional_verification: { runs: [{ n: 1, started_at: startedAt }] } })
      );

    test('absent state reports present: false, fresh: false', () => {
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout)).toMatchObject({
        present: false, fresh: false,
      });
    });

    test('state older than the latest run start is not fresh; newer is', () => {
      const sp = path.join(dir, 'verification-state.json');
      fs.writeFileSync(sp, '{"outcome":"satisfied"}');
      const old = new Date(Date.now() - 3600e3);
      fs.utimesSync(sp, old, old);
      writeImpl(new Date().toISOString());
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout)).toMatchObject({
        present: true, outcome: 'satisfied', fresh: false,
      });
      writeImpl(new Date(Date.now() - 7200e3).toISOString());
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout).fresh).toBe(true);
    });

    test('a checkpoint newer than the state file makes it stale even after an older run start', () => {
      const sp = path.join(dir, 'verification-state.json');
      fs.writeFileSync(sp, '{"outcome":"satisfied"}');
      const old = new Date(Date.now() - 3600e3);
      fs.utimesSync(sp, old, old);
      fs.writeFileSync(
        path.join(dir, 'implement.json'),
        JSON.stringify({
          functional_verification: { runs: [{ n: 1, started_at: new Date(Date.now() - 7200e3).toISOString() }] },
          checkpoints: [{ phase: 2, timestamp: new Date().toISOString() }],
        })
      );
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout).fresh).toBe(false);
    });

    test('a later /implement-trd run start (run_started_at) makes an earlier state stale', () => {
      const sp = path.join(dir, 'verification-state.json');
      fs.writeFileSync(sp, '{"outcome":"satisfied"}');
      const old = new Date(Date.now() - 3600e3);
      fs.utimesSync(sp, old, old);
      fs.writeFileSync(
        path.join(dir, 'implement.json'),
        JSON.stringify({
          functional_verification: { runs: [{ n: 1, started_at: new Date(Date.now() - 7200e3).toISOString() }] },
          run_started_at: new Date().toISOString(),
        })
      );
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout).fresh).toBe(false);
    });

    test('unreadable implement.json makes fresh false; reason is reported', () => {
      fs.writeFileSync(path.join(dir, 'verification-state.json'), '{"outcome":"not-run","reason":"why"}');
      fs.writeFileSync(path.join(dir, 'implement.json'), '{not json');
      expect(JSON.parse(run(['read-outcome', '--state-dir', dir]).stdout)).toMatchObject({
        outcome: 'not-run', reason: 'why', fresh: false,
      });
    });

    test('missing --state-dir exits 1', () => {
      expect(run(['read-outcome']).status).toBe(1);
    });
  });
});
