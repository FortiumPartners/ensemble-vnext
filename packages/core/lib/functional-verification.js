'use strict';

/**
 * functional-verification.js — the deterministic half of functional verification (D3).
 *
 * Exports `checkEvidence()`, `decideNext()`, `decideSetup()` and `renderReport()`, plus a CLI
 * entry point exposing them as subcommands. `decideSetup()` (docs/TRD/verification-preflight.md
 * §3.1) turns the facts a setup agent gathered about each environment into proceed / refresh /
 * setup-failure, the way `decideNext()` turns the Judge's facts into a loop action. See `docs/TRD/functional-verification.md` §3.2, §3.4
 * and §3.6 for the binding interface specs, and its `### FV-B001` grounding block in §9.
 *
 * The `--fix` loop (`docs/TRD/verification-fix-loop.md` §3.1, §3.5, D10) adds `CAUSES`,
 * `readStopRule()`, `decideFixRound()` and `renderFixSummary()`. `readStopRule()` is called
 * directly (it is exported for a caller with real `require`, not routed through the CLI);
 * `decideFixRound()` and `renderFixSummary()` get `decide-fix-round` and `render-fix-summary`
 * CLI subcommands, for the same prompt-DSL reason `decideNext()` and `renderReport()` do.
 *
 * This module is pure apart from `fs.statSync` and, now that `checkEvidence()` matches a
 * locator (VCON-B001), reading the artifact's own content — both gated by a byte cap
 * (`LOCATOR_SCAN_BYTES`), so no read is unbounded. The reuse path (an old artifact whose
 * declared `covers` files are byte-identical) additionally reads and hashes those covered
 * files, each under its own cap (`COVERS_HASH_BYTES`). It still uses no clock and no git —
 * `sinceSec` and `cap` are parameters, not internally computed — which is what the purity
 * claim is load-bearing for: every function here is testable without a repository or a wall
 * clock.
 *
 * Workflow scripts (`packages/core/workflows/*.js`) have no `require` — they are prompt-DSL
 * source text wrapped by `test-harness.js`, not a real Node module (D3). The CLI below is
 * therefore not a convenience: it is the *only* way `verify-functional.js`'s judge stage
 * reaches `decideNext()` and `renderReport()` (and the only way any agent reaches
 * `checkEvidence()`). A function exported here but absent from the CLI is unreachable from
 * the feature that needs it.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { maskFencedLines, findSection, findTables, parseTrd } = require('./trd-parser');
const { objectiveRows } = require('./spec-scope');
const { matchNeverUnattended } = require('./fix-sizing');
const { hashFile, COVERS_HASH_BYTES } = require('./live-evidence');
const discovered = require('./discovered');

// ---------------------------------------------------------------------------
// checkEvidence — tier 1 of FR-3 (§3.2)
// ---------------------------------------------------------------------------

// The most an artifact's content is scanned for a locator match (D6). Keeps `checkEvidence`
// usable against a large artifact (e.g. a video) without a new failure mode for its size --
// the scan just stops here and the result says so via `truncated: true`.
const LOCATOR_SCAN_BYTES = 2_000_000;

// The most a single covered file is read for hashing on the reuse path is COVERS_HASH_BYTES,
// shared with live-evidence.js so the recorder rejects what this checker would never accept. A
// covered file larger than it is not reusable (it reads as changed) rather than hashed from a
// partial read, which could report identical bytes after a change past the cap.

/**
 * Whether every file in `covers` still has the sha256 recorded when the evidence was captured.
 * Content hash, not mtime: a checkout or rebase rewrites mtimes (false staleness) and a
 * retargeted symlink can dodge them (false freshness). Through the CLI, `covers` comes only from
 * the live-evidence manifest (`check-evidence --state-dir`), never from any agent's payload. Anything short of a
 * non-empty list of absolute, existing regular files with matching hashes is "not reusable".
 *
 * @param {unknown} covers - `[{path, sha256}]`
 * @param {Map<string, string|null>} [digests] - per-call memo, path -> digest: one live artifact
 *   often proves several criteria, and each claim on it would otherwise re-read and re-hash the
 *   same covered files (up to COVERS_HASH_BYTES each).
 * @returns {boolean}
 */
function coversUnchanged(covers, digests = new Map()) {
  if (!Array.isArray(covers) || covers.length === 0) return false;
  for (const entry of covers) {
    if (!entry || typeof entry.path !== 'string' || typeof entry.sha256 !== 'string') return false;
    if (!path.isAbsolute(entry.path)) return false;
    // hashFile returns null for a directory, socket or device (no bytes to compare), a file over
    // the cap, or an unreadable path -- all "not reusable".
    if (!digests.has(entry.path)) digests.set(entry.path, hashFile(entry.path, COVERS_HASH_BYTES));
    const digest = digests.get(entry.path);
    if (digest === null || digest !== entry.sha256) return false;
  }
  return true;
}

/**
 * Deterministic, cheap tier-1 evidence check. Not settable by an agent: it only looks at
 * what is actually on disk, and — for a locator — what is actually inside it (D6).
 *
 * @param {Array<{criterion: string, artifact: string|null, locator?: string|null,
 *   reason?: string, judgeOnly?: boolean}>} claims - `locator` is a literal string the
 *   EXERCISER claims to have seen inside `artifact` (supplied via `EXERCISE_SCHEMA`,
 *   VCON-B001). `judgeOnly` is stamped by `reconcileClaims` from the criterion's own
 *   definition, never by the agent (D7), and short-circuits this claim to `tier1: 'skipped'`
 *   before anything else is checked. `covers` (`[{path, sha256}]`) is attached by the CLI from
 *   the live-evidence manifest (`--state-dir`) — never from an agent's payload — and enables reuse of an
 *   artifact older than `sinceSec` (see below).
 * @param {number} sinceSec - The freshness floor, in seconds:
 *   `max(HEAD commit time, this run's verification-loop start time)`, derived by the command
 *   (`/implement-trd` Step 8.3, TRD §3.2) and passed in whole. An artifact whose mtime is not
 *   strictly greater than this is stale — unless the claim carries `covers` and every covered
 *   file is absolute, exists, and hashes (sha256) to its recorded value: then the old artifact
 *   still passes tier 1 with `reused: true`, because the code it exercised has not changed.
 *   Any other old artifact is `stale`. A fresh artifact passes with or without `covers`.
 *   The locator gate still runs on a reused artifact.
 *
 *   It is NOT HEAD's commit time alone. That is only a proxy for "when the code last changed",
 *   and it breaks on `--verify --resume`: the phase loop is skipped, no new commit
 *   exists, HEAD dates from the prior run, and that run's leftover evidence at the same paths
 *   all postdates it -- clearing this check having proved nothing about the current run. The
 *   `max` also is not redundant: a commit authored on a skewed clock can carry a timestamp
 *   ahead of local now, and the floor must not fall below HEAD.
 *
 *   Deriving it here is not an option and not an oversight: this function is required to be
 *   pure (no clock, no git) so it is testable without a repository or a wall clock.
 *
 *   KNOWN LIMIT: the floor is per-RUN, not per-ITERATION. It cannot distinguish iteration 1's
 *   artifact from iteration 3's at the same path, and since the Debug stage never commits it
 *   can never establish that an artifact postdates an uncommitted debug fix. Stated in the
 *   TRD's `## Could Not Verify`; the remedy (a per-iteration floor from a Judge-written marker
 *   file) changes this parameter's meaning and so is `/refine-trd` work.
 * @returns {Array<{criterion: string, tier1: 'pass'|'fail'|'skipped', artifact: string|null,
 *   bytes: number|null, mtimeSec: number|null, locator?: string|null, truncated?: boolean,
 *   reused?: true, stale?: boolean,   // `stale` is reported on skipped (judge-only) rows only
 *   failure?: 'missing'|'empty'|'stale'|'no-artifact'|'not-a-file'|'no-locator'|
 *     'locator-not-found'}>}
 */
function checkEvidence(claims, sinceSec) {
  const digests = new Map(); // covered-file hashes, computed once per call (see coversUnchanged)
  return claims.map((claim) => {
    const { criterion, artifact, locator, judgeOnly } = claim;

    // A judge-only criterion never gets a tier-1 verdict at all (D7) -- the Judge reads its
    // content or its stated reason directly and rules. Checked first, before any stat, so a
    // judge-only claim carrying no artifact (or a nonexistent one) never surfaces a failure
    // that would mean nothing for a tier this criterion was never meant to pass through.
    if (judgeOnly) {
      const skipped = {
        criterion,
        tier1: 'skipped',
        artifact: artifact ?? null,
        bytes: null,
        mtimeSec: null,
      };
      // Information for the Judge only; tier 1 is still not applied. Reported when the artifact
      // can be stat-ed: whether it predates the floor and, if so, whether reuse conditions hold.
      if (artifact) {
        try {
          const st = fs.statSync(artifact);
          if (st.isFile()) {
            if (Math.floor(st.mtimeMs / 1000) > sinceSec) {
              skipped.stale = false;
            } else if (coversUnchanged(claim.covers, digests)) {
              skipped.stale = false;
              skipped.reused = true;
            } else {
              skipped.stale = true;
            }
          }
        } catch {
          // Missing artifact: nothing to say about staleness; the Judge reads the reason.
        }
      }
      return skipped;
    }

    if (!artifact) {
      // No artifact was claimed at all. Tier 1 fails, but this is not itself a verdict —
      // the judge may still read `claim.reason` and decide `not_verifiable` (§3.2).
      return {
        criterion,
        tier1: 'fail',
        artifact: null,
        bytes: null,
        mtimeSec: null,
        failure: 'no-artifact',
      };
    }

    let stat;
    try {
      stat = fs.statSync(artifact);
    } catch {
      return {
        criterion,
        tier1: 'fail',
        artifact,
        bytes: null,
        mtimeSec: null,
        failure: 'missing',
      };
    }

    const bytes = stat.size;
    const mtimeSec = Math.floor(stat.mtimeMs / 1000);

    if (!stat.isFile()) {
      // A directory passes every other condition in this function -- statSync reports a
      // non-zero size for one and its mtime is whatever the run just made it -- while holding
      // nothing a judge can read. So does a socket, a fifo, or a device node. The contract
      // defines an artifact as "a file on disk that a deterministic check can gate before any
      // agent reads its content"; anything the judge cannot open and read is not that, and
      // waving it through here is a vacuous pass in the one check an agent cannot set.
      // statSync follows symlinks, so a symlink pointing at a real file is still a file.
      return { criterion, tier1: 'fail', artifact, bytes, mtimeSec, failure: 'not-a-file' };
    }

    if (bytes === 0) {
      return { criterion, tier1: 'fail', artifact, bytes, mtimeSec, failure: 'empty' };
    }

    // Older than the floor is stale unless the files this evidence depends on are unchanged.
    let reused = false;
    if (!(mtimeSec > sinceSec)) {
      if (!coversUnchanged(claim.covers, digests)) {
        return { criterion, tier1: 'fail', artifact, bytes, mtimeSec, failure: 'stale' };
      }
      reused = true;
    }

    // Tier 1's final gate (D6, VCON-B001): a literal locator string the exerciser claims to
    // have actually SEEN inside the artifact. Appended last, after every cheaper condition,
    // so it only ever runs against a file that already cleared no-artifact/missing/
    // not-a-file/empty/stale.
    // A whitespace-only locator is treated as absent: " " is a substring of nearly any text
    // artifact, so accepting it would pass tier 1 on an artifact nothing was actually seen in.
    if (typeof locator !== 'string' || locator.trim() === '') {
      // A claim-shape failure, not a verdict (§3.1): the Judge may still read `claim.reason`.
      // Making this pass instead would reinstate the hole the locator closes -- an artifact
      // with nothing proving it says anything about the criterion still "passing" tier 1.
      return { criterion, tier1: 'fail', artifact, bytes, mtimeSec, failure: 'no-locator' };
    }

    let content;
    let truncated = false;
    try {
      if (bytes > LOCATOR_SCAN_BYTES) {
        truncated = true;
        const buf = Buffer.alloc(LOCATOR_SCAN_BYTES);
        const fd = fs.openSync(artifact, 'r');
        try {
          fs.readSync(fd, buf, 0, LOCATOR_SCAN_BYTES, 0);
        } finally {
          fs.closeSync(fd);
        }
        content = buf.toString('utf8');
      } else {
        content = fs.readFileSync(artifact, 'utf8');
      }
    } catch {
      // Unreadable after a successful stat -- permissions, a race. Same as a failed stat; the
      // distinction is not useful to a judge and inventing a new failure for it is not (§3.1).
      return { criterion, tier1: 'fail', artifact, bytes: null, mtimeSec: null, failure: 'missing' };
    }

    // Literal substring match (D6), not a regex -- a regex an agent supplies can be made to
    // match anything (`.*`), which reinstates the hole this check closes. A non-UTF-8
    // artifact decodes lossily and the search runs on the result, so a binary artifact fails
    // here, which is the correct answer for a criterion that should have been judge-only.
    if (!content.includes(locator)) {
      return {
        criterion,
        tier1: 'fail',
        artifact,
        bytes,
        mtimeSec,
        locator,
        truncated,
        failure: 'locator-not-found',
      };
    }

    // A pass found in a truncated scan still says so -- the remainder was never read.
    const pass = { criterion, tier1: 'pass', artifact, bytes, mtimeSec, locator };
    if (truncated) pass.truncated = true;
    if (reused) pass.reused = true;
    return pass;
  });
}

// ---------------------------------------------------------------------------
// decideNext — the loop-exit decision, FR-4 + D14, as arithmetic (§3.4, AC-5)
// ---------------------------------------------------------------------------

const DEFAULT_CAP = 3;

// The coverage floor `decideNext` re-labels against (D9, OQ-1). Explicitly unset: the owner
// has not picked a number, and picking one here would be inventing policy rather than reading
// it (NG10). `decideNext` reads `input.coverageFloor ?? COVERAGE_FLOOR`, so a caller that never
// supplies `coverageFloor` gets this constant, and with it `null` the re-label in step 4 below
// never fires — the whole branch ships built and unit-tested against an explicit floor, but
// dormant in production until the owner sets one (D8).
const COVERAGE_FLOOR = null;

// Base actions eligible for the coverage re-label (D8, step 4). `exit-unbuilt` is excluded
// because "most of this was never built" is the truer statement and must win; `remediate` is
// excluded because a coverage rule that stopped a converging run would undo O1. Both exclusions
// are structural (an allow-list), not a consequence of where this check sits in the chain.
const COVERAGE_RELABELABLE_ACTIONS = new Set(['exit-satisfied', 'exit-stalled', 'exit-stuck']);

// Renders a 0-1 fraction as the percentage the owner reads (D19). `toFixed(2)` then a numeric
// round-trip drops trailing zeroes -- 0.6 -> "60%", 0.125 -> "12.5%" -- rather than a fixed
// decimal count that would print "60.00%" for the common whole-percent case.
function formatCoveragePercent(fraction) {
  return `${Number((fraction * 100).toFixed(2))}%`;
}

/**
 * @param {{
 *   iteration: number,
 *   gaps: string[],
 *   unbuilt: string[],
 *   previousGaps: string[]|null,
 *   met: string[],              // NEW (D8) — settled-met membership; the reason can name the ratio
 *   mustPass: string[],         // NEW (D10) — ids of the must-pass criteria; required, `[]` when none
 *   mustPassUncovered: string[],// NEW (D10) — ids of must-pass objectives no criterion covers; required
 *   settledEvidenceGaps: string[], // NEW (triage D6) — ids settled as evidence gaps; removed from `gaps` and
 *                               //     `previousGaps` before closed/stall/cap; required, `[]` when none
 *   causes: string[],           // NEW (causes D12) -- open cause keys after this ruling; required, `[]` when none
 *   previousCauses: string[]|null, // NEW (causes D12) -- the cause keys open last iteration; null on the first
 *   awaitingRegression: string[], // NEW (causes D12) -- ids of closed causes' other members; removed from
 *                               //     `gaps` and `previousGaps` up front, like settledEvidenceGaps; required
 *   evidenceOnly: string[],     // NEW (core-boards D13) -- ids of evidence-only comparison rows; dropped from
 *                               //     `gaps` and `previousGaps` up front and left out of the coverage-floor
 *                               //     ratio; required, `[]` when none; an id also in `mustPass` throws
 *   coreMustPass: string[],     // NEW (core-boards D13) -- the `mustPass` ids that are must-pass only because
 *                               //     their Board class is `core`; required, `[]` when none; each must be in
 *                               //     `mustPass`. They block under both policies but never switch on step 3b
 *   refreshFailed: boolean,     // NEW (preflight D16) — the last Debug pass's refresh ran and exited
 *                               //     non-zero, and no Setup check consumed that fact; required
 *   blocking?: 'all'|'must-pass', // NEW (block-only-on-material-failures) — defaults to 'all'; under
 *                               //     'must-pass' (and a non-empty `mustPass`) a stall or cap exit whose
 *                               //     open gaps are all outside `mustPass` becomes exit-satisfied; any
 *                               //     other value throws
 *   total?: number,             // NEW (D8) — the definition's whole criterion count
 *   coverageFloor?: number|null,// NEW (D9) — defaults to COVERAGE_FLOOR (null, unset)
 *   cap?: number,
 * }} input
 * @returns {{action: 'exit-satisfied'|'exit-unbuilt'|'exit-stalled'|'exit-stuck'|
 *   'exit-insufficient-coverage'|'exit-must-pass-unproven'|'exit-setup-failure'|'remediate',
 *   reason: string, closed: string[], closedCauses: string[], nonBlocking?: string[]}}
 *   `nonBlocking` is present only when the 'must-pass' conversion fired AND the result is still
 *   `exit-satisfied` after steps 4 and 5: a converted exit the coverage re-label or the must-pass
 *   step turns into something else carries no `nonBlocking` (nothing is filed as a follow-up).
 */
function decideNext(input) {
  const { iteration, gaps, unbuilt, previousGaps: inputPreviousGaps, met, total } = input;

  // Validate rather than default. Found twice independently by the phase review and the
  // end-of-run review on the 2026-08-19 live smoke run, where an omitted key died with a bare
  // `TypeError: Cannot read properties of undefined (reading 'length')` and no indication of
  // which field was missing.
  //
  // Defaulting to [] would be WORSE than throwing: an absent `unbuilt` would silently read as
  // "nothing is unbuilt", so criteria that were never built would fall through to `remediate`
  // and be handed to the debugger — exactly what D14 exists to prevent. A missing field is a
  // caller bug, and the loop must not paper over it.
  if (!Array.isArray(gaps)) {
    throw new TypeError('decideNext: input.gaps is required and must be an array');
  }
  if (!Array.isArray(unbuilt)) {
    throw new TypeError('decideNext: input.unbuilt is required and must be an array (an absent value would silently read as "nothing unbuilt" and remediate never-built criteria — D14)');
  }
  // Same style, and the same reasoning (D8, §3.2): defaulting `met` to [] would read as
  // "nothing proven", which could re-label a genuinely healthy exit down to
  // `exit-insufficient-coverage` on a caller bug rather than on real evidence.
  if (!Array.isArray(met)) {
    throw new TypeError('decideNext: input.met is required and must be an array (an absent value would read as "nothing proven" and could re-label a healthy exit — D8)');
  }
  // Required, never defaulted (D10): an absent `mustPass` would read as "nothing is must-pass"
  // and let an unproven core item through as `satisfied` -- the lenient answer.
  const { mustPass, mustPassUncovered } = input;
  if (!Array.isArray(mustPass)) {
    throw new TypeError('decideNext: input.mustPass is required and must be an array (an absent value would read as "nothing is must-pass" and let an unproven core item pass as satisfied — D10)');
  }
  if (!Array.isArray(mustPassUncovered)) {
    throw new TypeError('decideNext: input.mustPassUncovered is required and must be an array (an absent value would read as "every must-pass objective has a criterion" — D10)');
  }
  // Required, never defaulted (preflight D16): an absent `refreshFailed` would read as "the last
  // fix reached the running build", so a gap that is really a stale build would fall through to
  // `exit-stalled` and blame the code.
  const { refreshFailed } = input;
  if (typeof refreshFailed !== 'boolean') {
    throw new TypeError('decideNext: input.refreshFailed is required and must be a boolean (an absent value would read as "the last Debug refresh succeeded" and blame the code for a stale build — D16)');
  }
  // Required, never defaulted (triage D6): an absent list would silently read as "none settled",
  // so a settled evidence gap would hold the run to the cap. Checked after `refreshFailed` so
  // callers that omit several fields still see the earlier field's message.
  const { settledEvidenceGaps } = input;
  if (!Array.isArray(settledEvidenceGaps)) {
    throw new TypeError('decideNext: input.settledEvidenceGaps is required and must be an array (an absent value would read as "no evidence gap is settled" and hold the run to the iteration cap — D6)');
  }
  // Required, never defaulted (causes D12), checked after `settledEvidenceGaps` so callers that
  // omit several fields still see the earlier field's message. An absent `causes` would read as
  // "no cause is open"; an absent `awaitingRegression` would hold every closed cause's members
  // open until the cap.
  const { causes, previousCauses, awaitingRegression } = input;
  if (!Array.isArray(causes)) {
    throw new TypeError('decideNext: input.causes is required and must be an array (an absent value would read as "no cause is open" and hide a stalled cause — D12)');
  }
  if (previousCauses !== null && !Array.isArray(previousCauses)) {
    throw new TypeError('decideNext: input.previousCauses is required and must be an array or null (an absent value would read as "no cause was open last iteration" and hide a closed cause — D12)');
  }
  if (!Array.isArray(awaitingRegression)) {
    throw new TypeError('decideNext: input.awaitingRegression is required and must be an array (an absent value would hold every closed cause\'s members open until the iteration cap — D12)');
  }
  // Required, never defaulted (core-boards D13), checked after `awaitingRegression` so earlier
  // fields' messages are unchanged. An absent `evidenceOnly` would read as "nothing is evidence-only"
  // and every non-default state frame of a Core board would block the run again.
  const { evidenceOnly, coreMustPass } = input;
  if (!Array.isArray(evidenceOnly)) {
    throw new TypeError('decideNext: input.evidenceOnly is required and must be an array (an absent value would read as "nothing is evidence-only" and let every state frame block the run — D13)');
  }
  const bothLists = evidenceOnly.filter((id) => mustPass.includes(id));
  if (bothLists.length > 0) {
    throw new TypeError(`decideNext: input.evidenceOnly and input.mustPass both list ${bothLists.join(', ')} (a criterion cannot be both must-pass and evidence-only — D13)`);
  }
  // Required for the same reason: an absent list would read as "no must-pass id is a Core row",
  // which switches the must-pass-only waiver on for a design whose only must-pass ids are Core rows.
  if (!Array.isArray(coreMustPass)) {
    throw new TypeError('decideNext: input.coreMustPass is required and must be an array (an absent value would read as "no must-pass id is a Core row" and switch on the must-pass-only waiver for Core ids — D13)');
  }
  const notMustPass = coreMustPass.filter((id) => !mustPass.includes(id));
  if (notMustPass.length > 0) {
    throw new TypeError(`decideNext: input.coreMustPass lists ${notMustPass.join(', ')} which input.mustPass does not (coreMustPass must be a subset of mustPass — D13)`);
  }
  // Optional, and the default is the strict direction ('all'), so an absent key defaults; only a
  // present-but-wrong value throws (a typo must not silently pick either policy).
  const blocking = input.blocking ?? 'all';
  if (blocking !== 'all' && blocking !== 'must-pass') {
    throw new TypeError(`decideNext: input.blocking must be 'all' or 'must-pass', got ${JSON.stringify(blocking)}`);
  }
  const cap = input.cap ?? DEFAULT_CAP;
  const coverageFloor = input.coverageFloor ?? COVERAGE_FLOOR;

  // A settled evidence gap is neither a closure (it must not fake progress past the stall rule)
  // nor an open gap (it must not hold the run to the cap): drop it from both lists up front.
  // A member awaiting the regression pass (causes D12) is treated the same way: it was not
  // re-checked this iteration, so it is neither closed nor open.
  // An evidence-only id (core-boards D13) is dropped the same way: it is shown on the report, never
  // blocks, and must not count as a closure or hold the run to the cap. `unbuilt` is not filtered.
  // A Set, so a repeated id is subtracted from the coverage ratio once (below) and membership is O(1).
  const evidenceOnlySet = new Set(evidenceOnly);
  const dropped = (id) => settledEvidenceGaps.includes(id) || awaitingRegression.includes(id) || evidenceOnlySet.has(id);
  const openGaps = gaps.filter((id) => !dropped(id));
  const previousGaps = inputPreviousGaps == null ? inputPreviousGaps : inputPreviousGaps.filter((id) => !dropped(id));

  // `closed` is previousGaps \ openGaps — computed unconditionally so it is always accurate on
  // the returned object, regardless of which branch below fires.
  const closed = previousGaps == null ? [] : previousGaps.filter((id) => !openGaps.includes(id));
  // Causes that were open last iteration and are not now (causes D12): a closed cause is progress
  // even when no single criterion id left the gap set.
  const closedCauses = previousCauses == null ? [] : previousCauses.filter((key) => !causes.includes(key));

  // Evaluation order is the specification (D14; preflight D16): unbuilt, satisfied, setup-failure,
  // stalled, stuck, remediate. Unbuilt wins even over a clean gap set,
  // because a report that iterates on the fixable half while withholding "this was never
  // built" is the more misleading of the two outputs. This chain captures a BASE action —
  // the coverage re-label (step 4, below) is applied to it afterward, never inserted as a
  // sixth early-return branch ahead of these four.
  let result;
  if (unbuilt.length > 0) {
    result = {
      action: 'exit-unbuilt',
      reason: `${unbuilt.length} criterion/criteria absent (unbuilt), not misbehaving — loop stops rather than debugging missing code`,
      closed,
      closedCauses,
    };
  } else if (openGaps.length === 0) {
    result = {
      action: 'exit-satisfied',
      reason: 'no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap',
      closed,
      closedCauses,
    };
  } else if (refreshFailed) {
    // After the satisfied branch (no gap, nothing to blame) and before the stall branch: a gap
    // that survived Debug because its refresh failed is the environment, not the code. Not in
    // COVERAGE_RELABELABLE_ACTIONS, so the coverage re-label never rewrites it.
    result = {
      action: 'exit-setup-failure',
      reason: "the last Debug pass's refresh failed, so this attempt measured a build without its fixes — the environment, not the code",
      closed,
      closedCauses,
    };
  } else if (
    // `previousGaps.length > 0` is load-bearing, not defensive. An empty previousGaps is
    // reachable -- verify-functional.js seeds it by filtering a resume snapshot for `not_met`,
    // so a snapshot from a run that exited satisfied or unbuilt yields [] rather than null --
    // and with no gap to close, "closed no gaps" is vacuously true. Without this clause a
    // resumed run exits `stalled` ("remediation is not converging") on its first iteration,
    // before the Debug stage has been dispatched even once.
    previousGaps != null && previousGaps.length > 0 && closed.length === 0 && closedCauses.length === 0
  ) {
    result = {
      action: 'exit-stalled',
      reason: 'iteration closed no gaps and no causes — remediation is not converging',
      closed,
      closedCauses,
    };
  } else if (iteration >= cap) {
    result = {
      action: 'exit-stuck',
      reason: `iteration cap (${cap}) reached with ${openGaps.length} gap(s) still open`,
      closed,
      closedCauses,
    };
  } else {
    result = {
      action: 'remediate',
      reason: `${openGaps.length} gap(s) open — dispatching debug stage`,
      closed,
      closedCauses,
    };
  }

  // Step 3b (block-only-on-material-failures): under 'must-pass', a stall or cap exit whose open
  // gaps are all outside `mustPass` is let through as satisfied, and the ids are returned so the
  // command can record follow-ups. Inert with no must-pass criterion (nothing marks a failure
  // material, so letting every one through would change behaviour for unmarked work). Only these
  // two base actions convert: `remediate` must keep iterating, `exit-unbuilt` is missing work
  // (not a follow-up), `exit-setup-failure` is the environment. The re-label and must-pass step
  // below still run on the converted result.
  if (
    blocking === 'must-pass' &&
    // Core ids block under both policies but never make the waiver active (core-boards D12/D13).
    mustPass.some((id) => !coreMustPass.includes(id)) &&
    (result.action === 'exit-stalled' || result.action === 'exit-stuck') &&
    openGaps.every((id) => !mustPass.includes(id))
  ) {
    result = {
      action: 'exit-satisfied',
      reason:
        `no must-pass criterion is failing; ${openGaps.length} non-blocking gap(s) left open as ` +
        `follow-ups under the must-pass-only policy: ${openGaps.join(', ')}; base cause: ${result.reason}`,
      closed,
      closedCauses,
      nonBlocking: [...openGaps],
    };
  }

  // Step 4 (D8): the coverage re-label. Only base actions in COVERAGE_RELABELABLE_ACTIONS are
  // eligible, `coverageFloor` must be explicitly set (non-null), and `total` must be a positive
  // number — a missing or zero `total` skips the re-label rather than dividing by it, which is
  // the safe direction (never re-label on a denominator nobody supplied). `total` is optional at
  // the type level for that same reason: unlike `met`, its absence cannot fabricate a false
  // "nothing proven" reading -- it just leaves the ratio uncomputed and the re-label dormant.
  // Evidence-only rows leave both sides of the ratio (core-boards D13): a Core design's state frames
  // are shown for review, so their being unmet must not read as thin coverage.
  const countedMet = met.filter((id) => !evidenceOnlySet.has(id)).length;
  const countedTotal = typeof total === 'number' ? total - evidenceOnlySet.size : total;
  if (
    COVERAGE_RELABELABLE_ACTIONS.has(result.action) &&
    coverageFloor != null &&
    typeof total === 'number' &&
    countedTotal > 0 &&
    countedMet / countedTotal < coverageFloor
  ) {
    const ratio = countedMet / countedTotal;
    const uncoveredCount = countedTotal - countedMet;
    result = {
      action: 'exit-insufficient-coverage',
      reason:
        `proven ratio ${countedMet}/${countedTotal} (${(ratio * 100).toFixed(1)}%) is below the ` +
        // D19: the owner reads percentages (verification.md §5a is written as one), and the
        // readout that quotes this reason prints percentages elsewhere too -- a bare fraction
        // here would be the one place a ratio surfaced unitless.
        `coverage floor ${formatCoveragePercent(coverageFloor)} — ${uncoveredCount} ` +
        `criterion/criteria uncovered; base cause: ${result.reason}`,
      closed,
      closedCauses,
    };
  }

  // Step 5 (D8, D9): the must-pass step. It runs AFTER the re-label so that precedence falls out
  // of the order: a missed floor keeps `exit-insufficient-coverage` (verification.md §5a says a
  // run below the floor reports that), and only a clean base `exit-satisfied` that cleared the
  // floor becomes `exit-must-pass-unproven`. Other base actions are untouched: an unproven
  // must-pass criterion that is not_met/unbuilt already prevented `satisfied`.
  const unprovenMustPass = mustPass.filter((id) => !met.includes(id));
  if (unprovenMustPass.length > 0 || mustPassUncovered.length > 0) {
    const named = [
      unprovenMustPass.length > 0 ? `must-pass criteria not proven: ${unprovenMustPass.join(', ')}` : null,
      mustPassUncovered.length > 0 ? `must-pass objectives with no criterion: ${mustPassUncovered.join(', ')}` : null,
    ].filter(Boolean).join('; ');
    if (result.action === 'exit-satisfied') {
      result = { action: 'exit-must-pass-unproven', reason: `${named} — the core was not shown to work`, closed, closedCauses };
    } else if (result.action === 'exit-insufficient-coverage') {
      result = { ...result, reason: `${result.reason}; ${named}` };
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// decideSetup — the setup check's decision (docs/TRD/verification-preflight.md §3.1, D3-D9, D16)
// ---------------------------------------------------------------------------

// A word-delimited token of 7-40 lowercase hex characters: the shape of a (short) git SHA. The
// lookbehind also takes the SHA out of `git describe` output (`v4.13.8-3-gabc1234`), where the
// `g` prefix leaves no word boundary in front of it.
const BUILD_TOKEN = /(?:\b|(?<=\bg))[0-9a-f]{7,40}\b/g;

function trimSlashes(p) {
  return String(p).replace(/\/+$/, '');
}

/**
 * Classifies the facts a setup agent gathered about each environment into one of three
 * actions, the way `decideNext` classifies the Judge's facts. Pure: no git, no lsof, no clock.
 *
 * Unknown facts (no identity method declared, no `lsof`, a listener outside any git checkout,
 * nothing to probe) are flags, never problems (D4): failing on them would make the check a
 * new rig failure. `refresh` is returned only at `refreshCount: 0`, so refresh-once is
 * arithmetic here, not an instruction an agent can exceed (D5).
 *
 * With a `servedFrom` fact, a running build that is not a prefix of HEAD still `matches` when
 * `identity.ancestry` shows (exit 0) that HEAD is contained in it, and a listener in that checkout
 * reads `declared-checkout` instead of `other-checkout`. Ancestry is ignored without `servedFrom`,
 * when a known listener sits in a checkout that is neither this one nor `servedFrom` (the declaration
 * is contradicted), and for tokens not extracted from the identity output. A missing ancestry fact is never a flag.
 *
 * @param {{
 *   head: string, checkout: string,
 *   facts: Array<{
 *     environment: string, refreshable: boolean,
 *     reach: {ok: boolean|null, detail: string},
 *     servedFrom?: string,   // optional owner-declared checkout the environment is served from ("" or absent = none)
 *     identity: {command: string, output: string|null, exitCode: number|null,
 *                ancestry?: Array<{token: string, exitCode: number|null}>},  // `git -C <servedFrom> merge-base --is-ancestor <head> <token>`; read only with servedFrom
 *     holderCheck: 'ran'|'unavailable'|'not-applicable',
 *     listeners: Array<{port: number, pid: number|null, toplevel: string|null}>,
 *   }>,
 *   refreshCommand: string, refreshCount: number, refreshExitCode: number|null,
 *   debugRefresh: {ran: boolean, exitCode: number|null}|null,
 * }} input
 * @returns {{
 *   action: 'proceed'|'refresh'|'setup-failure', reason: string,
 *   environments: Array<{environment: string, reachable: string, build: string, holder: string}>,
 *   problems: Array<{environment: string, problem: string, fix: string}>,
 *   flags: Array<{environment: string, flag: string, default: string}>,
 * }}
 * @example
 *   decideSetup({ head: 'abc1234def', checkout: '/r', facts: [], refreshCommand: '',
 *                 refreshCount: 0, refreshExitCode: null, debugRefresh: null }).action // 'proceed'
 */
function decideSetup(input) {
  const inp = input ?? {};
  // Validate rather than default (the decideNext discipline). A defaulted `refreshCount` would
  // authorize a second refresh; a defaulted `debugRefresh` would read as "the last fix reached
  // the running build".
  if (typeof inp.head !== 'string' || inp.head === '') {
    throw new TypeError('decideSetup: input.head is required and must be a non-empty string');
  }
  if (typeof inp.checkout !== 'string' || inp.checkout === '') {
    throw new TypeError('decideSetup: input.checkout is required and must be a non-empty string');
  }
  if (!Array.isArray(inp.facts)) {
    throw new TypeError('decideSetup: input.facts is required and must be an array');
  }
  inp.facts.forEach((f, i) => {
    const at = `input.facts[${i}]`;
    if (f === null || typeof f !== 'object') throw new TypeError(`decideSetup: ${at} must be an object`);
    if (typeof f.environment !== 'string') throw new TypeError(`decideSetup: ${at}.environment is required and must be a string`);
    if (typeof f.refreshable !== 'boolean') throw new TypeError(`decideSetup: ${at}.refreshable is required and must be a boolean (D5)`);
    if (f.reach === null || typeof f.reach !== 'object') throw new TypeError(`decideSetup: ${at}.reach is required and must be an object`);
    if (f.identity === null || typeof f.identity !== 'object') throw new TypeError(`decideSetup: ${at}.identity is required and must be an object`);
    if (f.servedFrom !== undefined && typeof f.servedFrom !== 'string') {
      throw new TypeError(`decideSetup: ${at}.servedFrom must be a string when present ("" means none)`);
    }
    if (f.identity.ancestry !== undefined) {
      const okAncestry = Array.isArray(f.identity.ancestry) && f.identity.ancestry.every((a) =>
        a !== null && typeof a === 'object' && typeof a.token === 'string' &&
        (a.exitCode === null || typeof a.exitCode === 'number'));
      if (!okAncestry) {
        throw new TypeError(`decideSetup: ${at}.identity.ancestry must be an array of {token: string, exitCode: number|null} when present`);
      }
    }
    if (!['ran', 'unavailable', 'not-applicable'].includes(f.holderCheck)) {
      throw new TypeError(`decideSetup: ${at}.holderCheck is required and must be 'ran', 'unavailable' or 'not-applicable'`);
    }
    if (!Array.isArray(f.listeners)) throw new TypeError(`decideSetup: ${at}.listeners is required and must be an array`);
  });
  if (typeof inp.refreshCommand !== 'string') {
    throw new TypeError('decideSetup: input.refreshCommand is required and must be a string ("" when none is declared)');
  }
  if (!Number.isInteger(inp.refreshCount) || inp.refreshCount < 0) {
    throw new TypeError('decideSetup: input.refreshCount is required and must be a non-negative integer (a defaulted value would allow a second refresh — D5)');
  }
  if (!('refreshExitCode' in inp) || (inp.refreshExitCode !== null && typeof inp.refreshExitCode !== 'number')) {
    throw new TypeError('decideSetup: input.refreshExitCode is required and must be a number or null');
  }
  const dr = inp.debugRefresh;
  if (!('debugRefresh' in inp) || (dr !== null && (typeof dr !== 'object' || typeof dr.ran !== 'boolean'))) {
    throw new TypeError('decideSetup: input.debugRefresh is required and must be null or {ran: boolean, exitCode} (a defaulted value would read as "the last fix reached the build" — D16)');
  }

  const { head, checkout, facts, refreshCommand, refreshCount, refreshExitCode } = inp;
  const head7 = head.slice(0, 7);
  const cmdText = refreshCommand === '' ? 'the declared refresh' : `the declared refresh (\`${refreshCommand}\`)`;
  const refreshFix = refreshCommand ? `run \`${refreshCommand}\` by hand and fix what stops it` : 'run the declared refresh by hand and fix what stops it';
  const problems = [];
  const flags = [];
  const addProblem = (environment, problem, fix) => problems.push({ environment, problem, fix });
  const addFlag = (environment, flag) => flags.push({ environment, flag, default: 'treated as fine for this attempt' });
  const refreshableEnv = new Map(facts.map((f) => [f.environment, f.refreshable]));
  let heldElsewhere = false;

  const environments = facts.map((f) => {
    const env = f.environment;

    // reachable
    let reachable;
    if (f.reach.ok === true) reachable = 'yes';
    else if (f.reach.ok === false) {
      reachable = 'no';
      addProblem(
        env,
        `${env} is not reachable${f.reach.detail ? ` (${f.reach.detail})` : ''}`,
        refreshCount >= 1 && f.refreshable ? `start ${env}; ${cmdText} did not bring it up` : `start ${env}`
      );
    } else {
      reachable = 'unknown';
      addFlag(env, `no way to test whether ${env} is reachable`);
    }

    // Which listeners sit in a checkout that is neither this one nor the declared serving one.
    // Computed once: the build rule below reads it as "the declaration is contradicted", the
    // holder rule reads it as the problem list, so the two cannot disagree.
    const here = trimSlashes(checkout);
    const served = trimSlashes(f.servedFrom ?? '');
    const holderRan = f.holderCheck !== 'not-applicable' && f.holderCheck !== 'unavailable';
    const known = holderRan ? f.listeners.filter((l) => typeof l.toplevel === 'string' && l.toplevel !== '') : [];
    const inDeclared = (l) => served !== '' && trimSlashes(l.toplevel) === served && trimSlashes(l.toplevel) !== here;
    const others = known.filter((l) => trimSlashes(l.toplevel) !== here && !inDeclared(l));
    const declaredServed = served !== '' && others.length === 0;

    // build identity (D8)
    let build = 'unknown';
    const { command, output, exitCode } = f.identity;
    if (!command) {
      addFlag(env, `no way to read the running build's commit is declared for ${env}`);
    } else if (exitCode !== 0 || typeof output !== 'string' || output.trim() === '') {
      addFlag(env, `the build-identity command for ${env} (\`${command}\`) gave no usable output`);
    } else {
      const tokens = output.match(BUILD_TOKEN) ?? [];
      const headLower = head.toLowerCase();
      const hit = tokens.find((t) => headLower.startsWith(t));
      const wrong = tokens.find((t) => /[a-f]/.test(t));
      // An agent may copy a `git describe` token with its `g` (`gabc1234`); BUILD_TOKEN drops it,
      // and no hex token starts with `g`, so dropping it here is unambiguous.
      const tokenOf = (a) => a.token.trim().toLowerCase().replace(/^g(?=[0-9a-f]{7,40}$)/, '');
      const ancestry = declaredServed && Array.isArray(f.identity.ancestry)
        ? f.identity.ancestry.filter((a) => tokens.includes(tokenOf(a)))
        : [];
      if (hit || ancestry.some((a) => a.exitCode === 0)) build = 'matches';
      else if (wrong) {
        build = 'differs';
        if (!declaredServed) {
          addProblem(env, `running build is from ${wrong}, not HEAD ${head7}`, `rebuild or restart ${env} from this checkout`);
        } else {
          const entry = ancestry.find((a) => tokenOf(a) === wrong);
          const why = entry && entry.exitCode === 1 ? `does not contain HEAD ${head7}` : `could not be shown to contain HEAD ${head7}`;
          addProblem(env, `running build is from ${wrong}, which ${why}`, `deploy the branch to ${served}, then run verification again`);
        }
      } else {
        addFlag(env, `the build-identity output for ${env} names no commit`);
      }
    }

    // holder (D9)
    let holder;
    if (f.holderCheck === 'not-applicable') holder = 'not-applicable';
    else if (f.holderCheck === 'unavailable') {
      holder = 'unknown';
      addFlag(env, `could not list the processes holding ${env}'s port (lsof unavailable)`);
    } else if (f.listeners.length === 0) holder = 'none';
    else {
      if (others.length > 0) {
        holder = 'other-checkout';
        heldElsewhere = true;
        for (const l of others) {
          addProblem(
            env,
            `port ${l.port} is held by a process in another checkout (${l.toplevel})`,
            `stop the stack in ${l.toplevel}, or run verification from that checkout`
          );
        }
      } else if (known.some(inDeclared)) holder = 'declared-checkout';
      else if (known.length > 0) holder = 'this-checkout';
      else {
        holder = 'unknown';
        addFlag(env, `the process holding ${env}'s port is not in a git checkout`);
      }
    }
    return { environment: env, reachable, build, holder };
  });

  // The one refreshCommand serves the refreshable target, so a refresh's outcome is that
  // target's fact only. Charging it to a target the loop cannot refresh would turn a repairable
  // problem into a setup-failure.
  const refreshTargets = facts.some((f) => f.refreshable) ? facts.filter((f) => f.refreshable) : facts;

  // The last Debug pass's refresh (D16), read only before the setup check's own refresh: at
  // refreshCount >= 1 that refresh supersedes it.
  if (refreshCount === 0 && dr !== null) {
    for (const f of refreshTargets) {
      if (dr.ran === false) {
        addFlag(f.environment, 'Debug changed code and no fast refresh is declared, so the running build may not include its fixes');
      } else if (dr.exitCode === null || dr.exitCode === undefined) {
        addFlag(f.environment, "the last Debug pass's refresh reported no exit code");
      } else if (dr.exitCode !== 0) {
        addProblem(
          f.environment,
          `the last Debug pass's refresh${refreshCommand ? ` (\`${refreshCommand}\`)` : ''} exited ${dr.exitCode}, so the running build may not include its fixes`,
          refreshFix
        );
      }
    }
  }

  // The setup check's own refresh (D5).
  if (refreshCount >= 1) {
    for (const f of refreshTargets) {
      if (refreshExitCode === null) addFlag(f.environment, `the exit code of ${cmdText} was not reported`);
      else if (refreshExitCode !== 0) {
        addProblem(f.environment, `${cmdText} exited ${refreshExitCode}`, refreshFix);
      }
    }
  }

  let action;
  if (problems.length === 0) action = 'proceed';
  else if (
    refreshCount === 0 &&
    refreshCommand !== '' &&
    !heldElsewhere &&
    problems.every((p) => refreshableEnv.get(p.environment) === true)
  ) action = 'refresh';
  else action = 'setup-failure';

  let reason;
  if (facts.length === 0) reason = 'no environment to check';
  else if (problems.length > 0) reason = problems.map((p) => `${p.environment}: ${p.problem}`).join('; ');
  else if (flags.length > 0) reason = `${flags.length} flag${flags.length === 1 ? '' : 's'}, no problems`;
  else reason = 'all setup checks passed';

  return { action, reason, environments, problems, flags };
}

// ---------------------------------------------------------------------------
// mustPassCoverage — which criteria carry the must-pass marking, and which must-pass
// objectives no criterion covers (D6)
// ---------------------------------------------------------------------------

/**
 * The objective ids a `Must pass` cell names (raw string or already split). A placeholder
 * (`no`, `none`, `n/a`, a dash) is blank, as the Objectives table reads `no`: reporting it as an
 * unknown objective id would put one false ISSUES line on every row. One tokenizer, shared by
 * `mustPassCoverage` and `offHostDeclarations`, so the off-host join can never drift from the
 * reading that decides which criteria are must-pass.
 */
function mustPassCellIds(cell) {
  const text = Array.isArray(cell) ? cell.join(',') : String(cell ?? '');
  return text
    .replace(/\*\*|`/g, '')
    .split(/[\s,;]+/)
    .filter((t) => t && !/^(no|none|n\/a|[-–—])$/i.test(t));
}

/**
 * Pure arithmetic over the TRD's must-pass objectives and the definition's `Must pass` cells.
 *
 * @param {{
 *   objectives: Array<{id: string, text: string}>,       // the TRD's must-pass objectives
 *   criteria: Array<{id: string, mustPass?: string|string[]}>, // the definition's rows; cell raw or split
 * }} input
 * @returns {{
 *   criteria: string[],                                    // ids of criteria naming a must-pass objective
 *   uncovered: Array<{id: string, text: string}>,          // must-pass objectives no criterion names
 *   unknown: Array<{criterion: string, objective: string}>, // cell ids that are not declared must-pass objectives
 * }}
 * @example
 * mustPassCoverage({ objectives: [{id:'O3', text:'x'}], criteria: [{id:'FS-1', mustPass:'O3, O9'}] })
 * // => { criteria: ['FS-1'], uncovered: [], unknown: [{criterion:'FS-1', objective:'O9'}] }
 */
function mustPassCoverage({ objectives, criteria }) {
  if (!Array.isArray(objectives)) throw new TypeError('mustPassCoverage: objectives must be an array');
  if (!Array.isArray(criteria)) throw new TypeError('mustPassCoverage: criteria must be an array');
  const declared = new Set(objectives.map((o) => o.id));
  const covered = new Set();
  const mustPassIds = [];
  const unknown = [];
  for (const c of criteria) {
    const ids = mustPassCellIds(c.mustPass);
    let marks = false;
    for (const id of ids) {
      if (declared.has(id)) {
        covered.add(id);
        marks = true;
      } else {
        // Treated as ordinary (D6): a typo must not turn a criterion into a must-pass one.
        unknown.push({ criterion: c.id, objective: id });
      }
    }
    if (marks) mustPassIds.push(c.id);
  }
  return {
    criteria: mustPassIds,
    uncovered: objectives.filter((o) => !covered.has(o.id)).map(({ id, text }) => ({ id, text })),
    unknown,
  };
}

/**
 * Reads the success definition's first table with an `ID` column into rows of
 * `{ id, cells }`, where `cells` maps each header, folded (bold/backticks stripped, hyphens and
 * underscores to spaces, lower-cased), to its raw cell. Hyphens fold so a `Must-pass` header is
 * not silently a missing column. `[]` when there is no such table.
 */
function readDefinitionRows(definitionText) {
  const lines = maskFencedLines(definitionText.split(/\r?\n/));
  const clean = (h) => String(h ?? '').replace(/\*\*|`/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const table = findTables(lines, 0, lines.length).find((t) => t.headerCells.some((h) => clean(h) === 'id'));
  if (!table) return [];
  const headers = table.headerCells.map(clean);
  const idCol = headers.indexOf('id');
  const rows = [];
  for (const row of table.dataRows) {
    const id = String(row.cells[idCol] ?? '').replace(/\*\*|`/g, '').trim();
    if (!id) continue;
    const cells = {};
    headers.forEach((h, i) => { if (!(h in cells)) cells[h] = row.cells[i] ?? ''; });
    rows.push({ id, cells });
  }
  return rows;
}

/**
 * Reads the TRD and the success definition from disk (D11), so the must-pass set never depends on
 * a model parsing the table. Columns are found by header name; a definition with no `Must pass`
 * column yields blank cells, so every declared must-pass objective comes back uncovered (fail closed).
 *
 * Also reads the `Board class` column (core-boards D12): a `core` row joins `criteria`; an
 * `evidence-only` row that names no declared objective goes to `evidenceOnly`; any other value is
 * ordinary and listed in `classIssues`, as is an evidence-only row that is also must-pass.
 * `mustPassCoverage()` itself is unchanged.
 * @returns {{criteria: string[], uncovered: Array<{id: string, text: string}>,
 *   unknown: Array<{criterion: string, objective: string}>, evidenceOnly: string[],
 *   classIssues: Array<{criterion: string, value: string, reason: string}>, coreCriteria: string[]}}
 *   `coreCriteria` is the subset of `criteria` that is must-pass only because its class is `core`.
 */
function mustPassCoverageFromFiles(trdPath, definitionPath) {
  const objectives = objectiveRows(fs.readFileSync(trdPath, 'utf8'))
    .filter((r) => r.mustPass)
    .map(({ id, text }) => ({ id, text }));
  const rows = readDefinitionRows(fs.readFileSync(definitionPath, 'utf8'));
  const base = mustPassCoverage({
    objectives,
    criteria: rows.map((r) => ({ id: r.id, mustPass: r.cells['must pass'] ?? '' })),
  });
  // The Board class column (core-boards D11, D12). Normalised like `mustPassCellIds`: a model-written
  // `core` or **core** cell must not read as an unknown value.
  const named = new Set(base.criteria);
  const criteria = [...base.criteria];
  const coreCriteria = [];
  const evidenceOnly = [];
  const classIssues = [];
  // A repeated id is classed once (its first classed row), so no list carries it twice and a
  // duplicated row cannot land in both `criteria` and `evidenceOnly`.
  const classed = new Set();
  for (const r of rows) {
    const value = String(r.cells['board class'] ?? '').replace(/\*\*|`/g, '').trim().toLowerCase();
    if (value === '') continue;
    if (classed.has(r.id)) continue;
    classed.add(r.id);
    if (value === 'core') {
      // A Core row that also names an objective is already must-pass, and not "only because" of its class.
      if (!named.has(r.id)) {
        criteria.push(r.id);
        coreCriteria.push(r.id);
      }
    } else if (value === 'evidence-only') {
      if (named.has(r.id)) {
        classIssues.push({ criterion: r.id, value, reason: 'evidence-only row also names a declared must-pass objective; it stays must-pass' });
      } else {
        evidenceOnly.push(r.id);
      }
    } else {
      classIssues.push({ criterion: r.id, value, reason: 'unknown Board class value; the row is treated as ordinary' });
    }
  }
  return { ...base, criteria, evidenceOnly, classIssues, coreCriteria };
}

// ---------------------------------------------------------------------------
// offHostDeclarations — which must-pass criteria name a CI job that can prove them
// (docs/TRD/accepted-gaps-for-not-checkable-must-pass-criteria.md D1, D2)
// ---------------------------------------------------------------------------

const WORKFLOW_BASENAME = /^[A-Za-z0-9._][A-Za-z0-9._-]*\.ya?ml$/;

/**
 * Parses one `Off-host proof` cell, `<workflow file>#<job name>`. Returns `null` for a blank
 * or placeholder cell (no declaration), `{ malformed: true }` for one that fails the rules
 * (a non-YAML workflow, a basename starting with `-`, an empty job, a job starting with `-`),
 * else `{ workflow, job }`. The checks are what keep a declaration from becoming a `gh` flag.
 */
function parseOffHostCell(raw) {
  const cell = String(raw ?? '').replace(/\*\*|`/g, '').trim();
  if (!cell || /^(no|none|n\/a|[-–—])$/i.test(cell)) return null;
  const hash = cell.indexOf('#');
  if (hash === -1) return { malformed: true };
  const workflow = cell.slice(0, hash).trim();
  const job = cell.slice(hash + 1).trim();
  const base = workflow.split('/').pop();
  if (!WORKFLOW_BASENAME.test(base) || !job || job.startsWith('-')) return { malformed: true };
  return { workflow, job };
}

/**
 * Joins the TRD's per-objective `Off-host proof` cells to the definition's must-pass criteria
 * through each criterion's `Must pass` cell (criterion -> objective -> job). A criterion is
 * `declared` only when every must-pass objective its cell names declares the same job.
 *
 * @param {{
 *   objectives: Array<{id: string, mustPass: boolean, offHostProof?: string}>, // spec-scope objectiveRows
 *   criteria: Array<{id: string, mustPass?: string|string[]}>,
 * }} input
 * @returns {{
 *   declared: Array<{id: string, objectives: string[], workflow: string, job: string}>,
 *   ignored: Array<{id: string, cell: string, reason: 'not must-pass'|'malformed'|'not declared for every named objective'}>,
 * }}
 * @example
 * offHostDeclarations({
 *   objectives: [{ id: 'O3', mustPass: true, offHostProof: '.github/workflows/ci.yml#read-aloud' }],
 *   criteria: [{ id: 'FS-3', mustPass: 'O3' }],
 * })
 * // => { declared: [{ id: 'FS-3', objectives: ['O3'], workflow: '.github/workflows/ci.yml', job: 'read-aloud' }], ignored: [] }
 */
function offHostDeclarations({ objectives, criteria }) {
  if (!Array.isArray(objectives)) throw new TypeError('offHostDeclarations: objectives must be an array');
  if (!Array.isArray(criteria)) throw new TypeError('offHostDeclarations: criteria must be an array');
  const declared = [];
  const ignored = [];
  const valid = new Map(); // must-pass objective id -> { workflow, job }
  for (const o of objectives) {
    const parsed = o.offHostProof === undefined ? null : parseOffHostCell(o.offHostProof);
    if (!parsed) continue;
    if (!o.mustPass) ignored.push({ id: o.id, cell: o.offHostProof, reason: 'not must-pass' });
    else if (parsed.malformed) ignored.push({ id: o.id, cell: o.offHostProof, reason: 'malformed' });
    else valid.set(o.id, parsed);
  }
  const mustPassObjectives = objectives.filter((o) => o.mustPass).map(({ id }) => ({ id, text: '' }));
  const mp = mustPassCoverage({ objectives: mustPassObjectives, criteria });
  const known = new Set(mustPassObjectives.map((o) => o.id));
  for (const c of criteria) {
    if (!mp.criteria.includes(c.id)) continue;
    const named = [...new Set(mustPassCellIds(c.mustPass).filter((id) => known.has(id)))];
    const decls = named.map((id) => valid.get(id));
    if (!decls.some(Boolean)) continue;
    const first = decls[0];
    if (decls.every((d) => d && d.workflow === first.workflow && d.job === first.job)) {
      declared.push({ id: c.id, objectives: named, workflow: first.workflow, job: first.job });
    } else {
      const cell = Array.isArray(c.mustPass) ? c.mustPass.join(',') : String(c.mustPass ?? '');
      ignored.push({ id: c.id, cell, reason: 'not declared for every named objective' });
    }
  }
  return { declared, ignored };
}

/** Reads the TRD and the definition from disk and runs `offHostDeclarations` (throws on an unreadable file). */
function offHostDeclarationsFromFiles(trdPath, definitionPath) {
  const objectives = objectiveRows(fs.readFileSync(trdPath, 'utf8'));
  const criteria = readDefinitionRows(fs.readFileSync(definitionPath, 'utf8'))
    .map((r) => ({ id: r.id, mustPass: r.cells['must pass'] ?? '' }));
  return offHostDeclarations({ objectives, criteria });
}

// ---------------------------------------------------------------------------
// lookupOffHostProofs — what CI says about each declared job on HEAD (D4, D5)
// ---------------------------------------------------------------------------

// Argument-array spawn, no shell, same shape as custody.js's private `run` (which is not exported).
function runCmd(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return { ok: !r.error && r.status === 0, out: r.stdout || '', err: r.error ? r.error.message : r.stderr || '' };
}

/** Paths `git status` lists as uncommitted, new files in new directories included; null on failure. */
function uncommittedPaths(cwd) {
  const r = runCmd('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], cwd);
  if (!r.ok) return null;
  const parts = r.out.split('\0').filter(Boolean);
  const paths = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    paths.push(entry.slice(3));
    // A rename or copy is followed by its source path as a separate NUL field.
    if (/^[RC]/.test(entry) || /^.[RC]/.test(entry)) paths.push(parts[++i]);
  }
  return paths.filter(Boolean);
}

/**
 * What CI says about one declared job on one commit: the newest run of the workflow whose head is
 * `commit`, then that run's job by name. Used for HEAD and, when HEAD's job is red, for the base
 * branch head (D13), so both read CI the same way.
 *
 * @returns {{status: 'green'|'red'|'pending'|'missing'|'error', run: object, job: object|null, reason: string}}
 */
function lookupJobOnCommit(d, commit, cwd) {
  const wf = path.basename(d.workflow);
  const words = `job ${d.job} of ${wf}`;
  const out = (status, reason, run = {}, job = null) => ({ status, run, job, reason });
  const list = runCmd('gh', ['run', 'list', `--workflow=${wf}`, `--commit=${commit}`,
    '--json', 'databaseId,status,conclusion,url,headSha,createdAt'], cwd);
  let runs;
  try { runs = JSON.parse(list.out); } catch { runs = null; }
  if (!list.ok || !Array.isArray(runs)) return out('error', `gh run list failed: ${(list.err || 'unparseable output').trim()}`);
  const run = runs
    .filter((r) => r && r.headSha === commit)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  if (!run) return out('missing', `no run of ${wf} exists for ${commit.slice(0, 7)}`);
  if (!Number.isInteger(run.databaseId) || run.databaseId <= 0) return out('error', 'gh returned a run without a usable id');
  if (run.status !== 'completed') return out('pending', `the run of ${wf} had not finished`, run);
  const view = runCmd('gh', ['run', 'view', String(run.databaseId), '--json', 'jobs'], cwd);
  let jobs;
  try { jobs = JSON.parse(view.out).jobs; } catch { jobs = null; }
  if (!view.ok || !Array.isArray(jobs)) return out('error', `gh run view failed: ${(view.err || 'unparseable output').trim()}`, run);
  const job = jobs.find((j) => j && j.name === d.job);
  if (!job) return out('missing', `the run has no job named ${d.job}`, run);
  if (job.status !== 'completed') return out('pending', `${words} had not finished`, run, job);
  if (job.conclusion === 'success') return out('green', `${words} succeeded on ${commit.slice(0, 7)}`, run, job);
  return out('red', `${words} concluded ${job.conclusion || 'unknown'}`, run, job);
}

/**
 * The commit a red job is compared against (D13): the merge base of HEAD and the base ref, never
 * the moving tip. The ref is `base` when given, else the open PR's base branch, else
 * `origin/HEAD`. Null (no baseline check) when no ref resolves, or when the merge base is HEAD
 * itself: a run on the base branch would otherwise read every red job as baseline.
 */
function resolveBaseCommit(base, commit, cwd) {
  const candidates = [];
  const add = (ref) => { if (ref && !ref.startsWith('-')) candidates.push(ref); };
  if (base) {
    add(base);
  } else {
    const pr = runCmd('gh', ['pr', 'view', '--json', 'baseRefName'], cwd);
    let name = null;
    try { name = JSON.parse(pr.out).baseRefName; } catch { /* no open PR */ }
    if (pr.ok && typeof name === 'string' && name) { add(`origin/${name}`); add(name); }
    if (candidates.length === 0) {
      const sym = runCmd('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], cwd);
      if (sym.ok) add(sym.out.trim());
    }
  }
  for (const ref of candidates) {
    // --verify and ^{commit} so a ref that is not a commit is never accepted (custody.js resolveRef does the same).
    const sha = runCmd('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
    if (!sha.ok) continue;
    const mb = runCmd('git', ['merge-base', commit, sha.out.trim()], cwd);
    if (!mb.ok) continue;
    const baseCommit = mb.out.trim();
    return baseCommit && baseCommit !== commit ? baseCommit : null;
  }
  return null;
}

/**
 * Looks up each declaration's CI job on `HEAD` with `gh` and checks the working tree (D5).
 * A job red on HEAD is looked up again on the base branch head (D13): red there too is
 * `baseline`, not this feature's failure. `base` is a ref name; see `resolveBaseCommit` for the
 * fallbacks. `custody.js` is required here, not at the top: it requires this module at load for
 * `BUILD_TOKEN`, so a top-level require is a cycle.
 *
 * @returns {Array<{id, workflow, job, status: 'green'|'red'|'pending'|'missing'|'dirty'|'error'|'baseline',
 *   runId: number|null, jobId: number|null, url: string|null, commit: string, reason: string}>}
 */
function lookupOffHostProofs({ declared, covers = {}, cwd = process.cwd(), trdPath = null, base = null }) {
  const { coverMatcher, classifyPath, trdRelative } = require('./custody');
  const headRes = runCmd('git', ['rev-parse', 'HEAD'], cwd);
  const commit = headRes.ok ? headRes.out.trim() : '';
  const changed = headRes.ok ? uncommittedPaths(cwd) : null;
  const trdRel = trdRelative(trdPath, cwd);
  const build = (d, status, reason, run = {}, job = null) => ({
    id: d.id, workflow: d.workflow, job: d.job, status,
    runId: Number.isInteger(run.databaseId) ? run.databaseId : null,
    jobId: job && Number.isInteger(job.databaseId) ? job.databaseId : null,
    url: run.url || null, commit, reason,
  });
  // Resolved once, and only when some job is red on HEAD (a green job costs no extra gh call).
  let baseCommit;
  const baseOf = () => (baseCommit === undefined ? (baseCommit = resolveBaseCommit(base, commit, cwd)) : baseCommit);

  return declared.map((d) => {
    if (!commit || changed === null) return build(d, 'error', `could not read the git state: ${headRes.ok ? 'git status failed' : headRes.err.trim()}`);
    const matchers = (Array.isArray(covers[d.id]) ? covers[d.id] : []).map(coverMatcher);
    const touched = matchers.length > 0
      ? changed.filter((p) => matchers.some((m) => m(p)))
      : changed.filter((p) => classifyPath(p, trdRel) === 'shipped');
    if (touched.length > 0) {
      return build(d, 'dirty', `uncommitted change to ${touched[0]}${touched.length > 1 ? ` and ${touched.length - 1} more` : ''}, which CI never saw`);
    }
    const head = lookupJobOnCommit(d, commit, cwd);
    if (head.status !== 'red') return build(d, head.status, head.reason, head.run, head.job);
    const baseSha = baseOf();
    if (baseSha) {
      const onBase = lookupJobOnCommit(d, baseSha, cwd);
      if (onBase.status === 'red') {
        return build(d, 'baseline', `${head.reason}, and it is red on the base branch head ${baseSha.slice(0, 7)} too`, head.run, head.job);
      }
    }
    return build(d, 'red', head.reason, head.run, head.job);
  });
}

/**
 * The criteria proven off host, from `<dir>/verification-state.json` overlaid by
 * `<dir>/reverify/verification-state.json` (the re-proof's entry wins per id, being the later
 * proof). `statement` is read from `<dir>/success-definition.md`; `null` when absent.
 */
function offHostProven(stateDir) {
  const readCriteria = (f) => {
    let state = null;
    try { state = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* absent or unparseable */ }
    return state && Array.isArray(state.criteria) ? state.criteria : [];
  };
  const byId = new Map();
  for (const c of [...readCriteria(path.join(stateDir, 'verification-state.json')),
    ...readCriteria(path.join(stateDir, 'reverify', 'verification-state.json'))]) {
    if (c && c.id) byId.set(c.id, c);
  }
  let statements = new Map();
  try {
    statements = new Map(readDefinitionRows(fs.readFileSync(path.join(stateDir, 'success-definition.md'), 'utf8'))
      .map((r) => [r.id, r.cells['functional statement'] ?? null]));
  } catch { /* no definition: statements stay null */ }
  return [...byId.values()]
    .filter((c) => c.status === 'met' && c.proof && c.proof.kind === 'off-host')
    .map((c) => ({
      id: c.id,
      statement: statements.get(c.id) == null ? null : String(statements.get(c.id)).trim() || null,
      workflow: c.proof.workflow, job: c.proof.job, runId: c.proof.runId, url: c.proof.url, commit: c.proof.commit,
    }));
}

// ---------------------------------------------------------------------------
// readCoverageFloor / recommendCoverageFloor — the owner's coverage floor (D6, D7)
// ---------------------------------------------------------------------------

/**
 * Parses the `Coverage floor:` line inside the heading containing "coverage floor" (D7),
 * case-insensitively on both the heading text and the line's own prefix. The line is read
 * from within that heading's own section (up to the next heading of the same or a shallower
 * level), so a stray mention of "coverage floor" elsewhere in the file cannot be mistaken for
 * the declaration.
 *
 * @param {string} content - the full contents of a `verification.md`.
 * @returns {{ floor: number|null, status: 'declared'|'none'|'absent'|'invalid', raw: string|null }}
 *   `floor` is a fraction in [0, 1] ("60%" -> 0.6) -- percent in the file, fraction on the wire.
 *   `none` (any case) -> `{ floor: null, status: 'none' }`. No such heading, or no such line
 *   under it, -> `status: 'absent'`. Anything else (out of range, unparseable) -> `'invalid'`.
 */
function readCoverageFloor(content) {
  if (typeof content !== 'string') {
    throw new TypeError('readCoverageFloor: content must be a string');
  }
  // Same fence-aware pair readStopRule uses, so a "## Coverage floor" quoted inside a code
  // block elsewhere in the file cannot be mistaken for the section itself.
  const lines = maskFencedLines(content.replace(/\r\n?/g, '\n').split('\n'));
  const section = findSection(lines, 'coverage floor');
  if (!section) {
    return { floor: null, status: 'absent', raw: null };
  }

  // Tolerate the Markdown an owner reaches for when hand-editing -- `**Coverage floor**: 60%`,
  // `Coverage floor: `60%``, a list marker -- exactly as readStopRule does. Without this, a bold
  // key read as `absent` (no line found), which nothing reports: the owner's floor would be
  // silently dropped rather than flagged `invalid`.
  const floorLine = lines
    .slice(section.start, section.end)
    .map((line) => line.trim().replace(/^[-*+]\s+/, '').replace(/[*`]/g, '').trim())
    .find((line) => /coverage floor\s*:/i.test(line));
  if (!floorLine) {
    return { floor: null, status: 'absent', raw: null };
  }

  const raw = floorLine.replace(/^.*?coverage floor\s*:\s*/i, '').trim();

  if (/^none$/i.test(raw)) {
    return { floor: null, status: 'none', raw };
  }

  const percentMatch = raw.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (percentMatch) {
    const value = parseFloat(percentMatch[1]);
    if (value >= 0 && value <= 100) {
      return { floor: value / 100, status: 'declared', raw };
    }
  }

  return { floor: null, status: 'invalid', raw };
}

// ---------------------------------------------------------------------------
// readBlockingPolicy — parses verification.md §5c (block-only-on-material-failures FIX-001)
// ---------------------------------------------------------------------------

/**
 * Parses the `Blocking:` line inside the heading containing "blocking policy", the same
 * fence-aware, section-scoped shape `readCoverageFloor` uses. Accepts `all criteria` / `all`
 * and `must-pass only` / `must pass only` (any case, bold key, code-wrapped value, list
 * marker); nothing else.
 *
 * @param {string} content - the full contents of a `verification.md`.
 * @returns {{ policy: 'all'|'must-pass'|null, status: 'declared'|'absent'|'invalid', raw: string|null }}
 *   No heading, or no line under it, -> `{ policy: 'all', status: 'absent' }` (absence is the
 *   default, not an error). An unrecognised value, or two `Blocking:` lines -> `policy: null`,
 *   `status: 'invalid'`, `raw` naming the line(s): an invalid line is never defaulted, because
 *   either default would silently misread what the owner meant.
 */
function readBlockingPolicy(content) {
  if (typeof content !== 'string') {
    throw new TypeError('readBlockingPolicy: content must be a string');
  }
  const lines = maskFencedLines(content.replace(/\r\n?/g, '\n').split('\n'));
  const section = findSection(lines, 'blocking policy');
  if (!section) {
    return { policy: 'all', status: 'absent', raw: null };
  }

  const found = lines
    .slice(section.start, section.end)
    .map((line) => line.trim().replace(/^[-*+]\s+/, '').replace(/[*`]/g, '').trim())
    .filter((line) => /^blocking\s*:/i.test(line));
  if (found.length === 0) {
    return { policy: 'all', status: 'absent', raw: null };
  }
  if (found.length > 1) {
    return {
      policy: null,
      status: 'invalid',
      raw: `more than one "Blocking:" line: ${found.map((l) => `"${l}"`).join(' and ')}`,
    };
  }

  const raw = found[0].replace(/^blocking\s*:\s*/i, '').trim();
  if (/^all(\s+criteria)?$/i.test(raw)) return { policy: 'all', status: 'declared', raw };
  if (/^must[-\s]pass\s+only$/i.test(raw)) return { policy: 'must-pass', status: 'declared', raw };
  return { policy: null, status: 'invalid', raw: found[0] };
}

function readTextOrEmpty(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}

/**
 * The must-pass-only waiver is only safe when every waived failure can be filed as a defect issue,
 * so a declared `must-pass` with no reachable tracker is refused: the policy falls back to `all`.
 * Pure over its inputs except `runner` (the reachability probe, injectable): `gh repo view` is
 * read-only. Linear and Jira count as reachable from the declaration alone (no read-only probe
 * exists without their skills).
 *
 * @param {{policy: string|null, status: string, raw: string|null}} result  readBlockingPolicy output
 * @param {string} stackText  stack.md content ('' when absent)
 * @param {(cmd: string, args: string[]) => {status: number}} [runner]
 * @returns {object}  `result` unchanged, or on a downgrade `{...result, policy: 'all', declared: 'must-pass', waiverRefused}`
 */
function applyTrackerGate(result, stackText, runner) {
  if (!result || result.policy !== 'must-pass') return result;
  const { parseTracker, defaultRunner } = require('./waived-defects'); // lazy: mutual require
  const { tracker, project } = parseTracker(stackText);
  let refused = null;
  if (tracker === 'none') {
    refused = 'must-pass only needs an issue tracker to file the waived failures in, and stack.md declares none (Tracker: none)';
  } else if (!project) {
    refused = `stack.md declares Tracker: ${tracker} with no Project, so waived failures cannot be filed`;
  } else if (tracker === 'github') {
    // The gate's own bounded runner: a hung `gh` must not hang the verification start.
    const r = (runner || defaultRunner)('gh', ['repo', 'view', project, '--json', 'name']);
    if (!r || r.status !== 0) refused = `the GitHub tracker ${project} is not reachable, so waived failures cannot be filed`;
  }
  if (!refused) return result;
  return { ...result, policy: 'all', declared: 'must-pass', waiverRefused: refused };
}

// Rounding is floor-to-5% (D6): the recommendation must never sit ABOVE any past satisfied
// run's proven share, or that run would fail to re-pass its own history. The epsilon guards
// against a share such as 0.35 rounding down to 0.30 through floating-point error
// (0.35 * 20 can evaluate to 6.999999999999999 rather than 7).
function floorToFivePercent(share) {
  return Math.floor(share * 20 + 1e-9) / 20;
}

/**
 * Recommends a coverage floor from this project's own past verification runs (D6): the lowest
 * proven share among runs that ended `satisfied`, rounded down to a multiple of 5% so every
 * past satisfied run still clears it.
 *
 * @param {Array<{ feature: string, outcome: string|null, criteria: Array<{status: string}> }>} runs
 * @returns {{
 *   runs: Array<{ feature, outcome, proven, total, share }>,
 *   eligible: number,
 *   recommended: number|null,
 *   lowest: { feature, proven, total, share } | null,
 * }}
 */
function recommendCoverageFloor(runs) {
  if (!Array.isArray(runs)) {
    throw new TypeError('recommendCoverageFloor: runs must be an array');
  }

  const computed = runs.map((run) => {
    const criteria = Array.isArray(run && run.criteria) ? run.criteria : [];
    const total = criteria.length;
    const proven = criteria.filter((c) => c && c.status === 'met').length;
    return {
      feature: run && run.feature,
      outcome: run && run.outcome,
      proven,
      total,
      share: total > 0 ? proven / total : null,
    };
  });

  // Eligible: ended `satisfied` AND has at least one criterion (D6) -- `total: 0` is excluded
  // rather than treated as a vacuous 100%, which would recommend a floor no run actually earned.
  const eligible = computed.filter((r) => r.outcome === 'satisfied' && r.total > 0);

  let lowest = null;
  for (const r of eligible) {
    if (lowest === null || r.share < lowest.share) lowest = r;
  }

  return {
    runs: computed,
    eligible: eligible.length,
    recommended: lowest === null ? null : floorToFivePercent(lowest.share),
    lowest:
      lowest === null
        ? null
        : { feature: lowest.feature, proven: lowest.proven, total: lowest.total, share: lowest.share },
  };
}

// ---------------------------------------------------------------------------
// readNeverUnattended — parses verification.md §5b (never-unattended-paths FIX-001)
// ---------------------------------------------------------------------------

/**
 * Parses the owner-governed "never unattended" path list out of the heading containing
 * "never unattended" (case-insensitive), the same fence-aware, section-scoped shape
 * `readCoverageFloor` uses -- so a stray mention of the phrase elsewhere in the file, or an
 * example quoted inside a fenced block, cannot be mistaken for the declaration.
 *
 * Two accepted forms, per the template: one `- <fragment>` bullet per path, or a single
 * `Paths: a, b` line. `/plan --implement` never builds a task touching one of these paths
 * without the owner watching (substring match, done by the caller via `matchNeverUnattended`
 * -- this function only reads the list).
 *
 * @param {string} content - the full contents of a `verification.md`.
 * @returns {{ paths: string[], status: 'declared'|'none'|'absent'|'invalid', raw: string|null }}
 *   No heading containing "never unattended" -> `absent`. A section holding only prose (no
 *   bullets, no `Paths:` line) -> `absent` (nothing declared). One or more bullets, with no
 *   `Paths:` line -> `declared`, `paths` the stripped bullet text, in document order. A single
 *   `Paths: a, b` line, with no bullets -> `declared`, split on commas, trimmed, empties
 *   dropped. `Paths: none` (case-insensitive), alone -> `none`. Both bullets AND a `Paths:`
 *   line present (any value, including `none`), or two `Paths:` lines -> `invalid` -- two
 *   conflicting declarations
 *   in one file is never resolved by guessing which one the owner meant. A `Paths:` line with
 *   an empty value, or a bullet that is empty after stripping markup, is also `invalid`, with
 *   `raw` naming the offending line -- an unreadable list must never silently read as `none`
 *   (D: "an unreadable list stops the build; invalid is never 'no brake'").
 */
function readNeverUnattended(content) {
  if (typeof content !== 'string') {
    throw new TypeError('readNeverUnattended: content must be a string');
  }
  const lines = maskFencedLines(content.replace(/\r\n?/g, '\n').split('\n'));
  // The house spelling elsewhere is hyphenated ("never-unattended paths"); an owner who
  // titles the heading that way must not read as `absent`.
  const section = findSection(lines, 'never unattended') || findSection(lines, 'never-unattended');
  if (!section) {
    return { paths: [], status: 'absent', raw: null };
  }

  const sectionLines = lines.slice(section.start, section.end);

  const bullets = [];
  let emptyBulletRaw = null;
  let pathsLine = null; // { raw: '<original Paths: line>', value: '<text after the colon>' }

  for (const rawLine of sectionLines) {
    const trimmed = rawLine.trim();
    if (trimmed === '') continue;

    // Numbered items are list items too -- an owner writing "1. auth" must not have the
    // entry silently dropped as prose. A bare marker ("- " trims to "-") is a list item with
    // nothing in it -- an unreadable entry, so `invalid` below, never prose read as `absent`.
    // The marker must be followed by whitespace or end of line, so "---" is not a bullet.
    const bulletMatch = /^(?:[-*+]|\d+[.)])(?:\s+(.*))?$/.exec(trimmed);
    // A trailing note ("- auth — the login flow", "- auth # why") is cut at the first ' — ',
    // ' - ' or ' #', so it cannot become part of the fragment and never match any path.
    const body = (bulletMatch ? bulletMatch[1] ?? '' : trimmed)
      .replace(/[*`]/g, '')
      .split(/ — | - | #/)[0]
      .trim();

    // Tolerate bold/code wrap and a list marker around the key, as readCoverageFloor does
    // for "Coverage floor" -- `- Paths: auth` is a Paths line, not a fragment literally
    // named "Paths: auth" that could never match anything.
    const pathsMatch = /^paths?\s*:\s*(.*)$/i.exec(body);
    if (pathsMatch) {
      if (pathsLine !== null) {
        // Two Paths: lines (the template's `Paths: none` left in place above an added
        // `Paths: auth`) is two conflicting declarations -- never resolve it to the first.
        return {
          paths: [],
          status: 'invalid',
          raw: `more than one "Paths:" line: "${pathsLine.raw}" and "${trimmed}"`,
        };
      }
      pathsLine = { raw: trimmed, value: pathsMatch[1].trim() };
      continue;
    }

    if (bulletMatch) {
      // A bullet may list several fragments comma-separated, exactly as a Paths: line may.
      const fragments = body
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p !== '');
      if (fragments.length === 0) {
        emptyBulletRaw = emptyBulletRaw ?? trimmed;
      } else {
        bullets.push(...fragments);
      }
      continue;
    }

    // Anything else, non-blank, is treated as prose explanation (the template's own
    // introductory sentences) and ignored -- it is neither a bullet nor a `Paths:` line, and
    // nothing it could say would hide a declared path.
  }

  // Both forms present is ambiguous by construction -- conservative per spec: never guess
  // which one the owner meant, even when the `Paths:` line reads `none`.
  if (bullets.length > 0 && pathsLine !== null) {
    return {
      paths: [],
      status: 'invalid',
      raw: `both a "- " bullet list and "${pathsLine.raw}" are present`,
    };
  }

  if (emptyBulletRaw !== null) {
    return { paths: [], status: 'invalid', raw: emptyBulletRaw };
  }

  if (pathsLine !== null) {
    // `Paths: none — no brake` / `Paths: none.` still mean none; a comma after `none`
    // means a list and stays a declaration.
    if (/^none\b[^,]*$/i.test(pathsLine.value)) {
      return { paths: [], status: 'none', raw: pathsLine.raw };
    }
    if (pathsLine.value === '') {
      return { paths: [], status: 'invalid', raw: pathsLine.raw };
    }
    const paths = pathsLine.value
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p !== '');
    if (paths.length === 0) {
      return { paths: [], status: 'invalid', raw: pathsLine.raw };
    }
    return { paths, status: 'declared', raw: pathsLine.raw };
  }

  if (bullets.length > 0) {
    return { paths: bullets, status: 'declared', raw: null };
  }

  return { paths: [], status: 'absent', raw: null };
}

// ---------------------------------------------------------------------------
// renderReport — FR-6, AC-9 (§3.6)
// ---------------------------------------------------------------------------

const OUTCOME_LABEL = {
  satisfied: 'Satisfied',
  unbuilt: 'Unbuilt',
  stalled: 'Stalled',
  stuck: 'Stuck',
  'insufficient-coverage': 'Insufficient Coverage',
  'must-pass-unproven': 'Must-Pass Unproven',
  'not-run': 'Not Run',
  'setup-failure': 'Setup Failure',
};

// The cause vocabulary (D3, §3.1), exported as `CAUSES` so `JUDGE_CRITERION_SCHEMA`'s `cause`
// enum (VFIX-B002) is matched exactly against ONE list rather than kept in step by hand across
// two files. Order is the TRD's own table order, which is also the order ties are broken in
// when the Diagnosis line's descending-count sort leaves two causes equal (Array#sort is
// stable, and this is the array `renderReport` iterates when seeding the count map, so a tie
// resolves to this order rather than to whatever order criteria happened to appear in).
const CAUSES = [
  'evidence-missing',
  'evidence-stale',
  'locator-not-found',
  'never-exercised',
  'judged-failed',
  'not-built',
  'environment-unreachable',
  'capability-absent',
];

// The three kinds a not-met result falls into (triage D1). Kind is a function of cause: the
// workflow's own copy of this map is pinned equal to this export by a test, because the script
// cannot `require` this file. Keys are in `CAUSES` order (a test pins that too).
const KINDS = ['build-defect', 'evidence-gap', 'not-checkable-here'];
const KIND_BY_CAUSE = {
  'evidence-missing': 'evidence-gap',
  'evidence-stale': 'evidence-gap',
  'locator-not-found': 'evidence-gap',
  'never-exercised': 'evidence-gap',
  'judged-failed': 'build-defect',
  'not-built': 'build-defect',
  'environment-unreachable': 'not-checkable-here',
  'capability-absent': 'not-checkable-here',
};
const KIND_LABEL = {
  'build-defect': 'build defect',
  'evidence-gap': 'evidence gap',
  'not-checkable-here': 'not checkable here',
};

/** @returns {string|null} the kind for a cause, or null when the cause is null or unknown. */
function kindOf(cause) {
  return Object.prototype.hasOwnProperty.call(KIND_BY_CAUSE, cause) ? KIND_BY_CAUSE[cause] : null;
}

// Words a Diagnosis line and the Fix run table render instead of the enum spelling (§3.1:
// "environment not reachable", not `environment-unreachable`) -- the same fixed small-
// vocabulary table-lookup shape as `OUTCOME_LABEL`, per this task's own `<follow>` grounding,
// rather than a string-transform function that would drift the moment a cause's wording
// diverges from its slug (e.g. `evidence-stale` -> "stale evidence" reads better than the
// mechanical "evidence stale" a hyphen-replace would produce for every entry uniformly).
const CAUSE_LABEL = {
  'evidence-missing': 'evidence missing',
  'evidence-stale': 'evidence stale',
  'locator-not-found': 'locator not found',
  'never-exercised': 'never exercised',
  'judged-failed': 'judged failed',
  'not-built': 'not built',
  'environment-unreachable': 'environment not reachable',
  'capability-absent': 'capability absent',
  // Not itself a CAUSES member -- assigned by `renderReport`/`renderFixSummary` to a
  // non-`met` criterion whose report input carries no `cause` at all (an older input, or one
  // composed before VFIX-B002 wired the field through). §3.1: "counted as unrecorded, never
  // guessed."
  unrecorded: 'unrecorded',
};

// The five outcomes the Diagnosis/Next lines render under (§3.1, D13). `satisfied` and `not-run`
// are excluded deliberately: `satisfied` already has its own not-verifiable suffix above, and
// `not-run` has no criteria to diagnose yet.
const DIAGNOSIS_OUTCOMES = new Set(['stalled', 'stuck', 'unbuilt', 'insufficient-coverage', 'must-pass-unproven']);

function escapeCell(text) {
  // Order matters: the backslash MUST be escaped before the pipe, or a statement containing
  // `\` immediately before `|` produces `\\|` — a literal backslash followed by an
  // UNescaped cell break, which shifts every later column in that row. Found on the
  // 2026-08-19 live run. `\r` is normalised alongside `\n` so CRLF content cannot split a row.
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r\n?|\n/g, ' ');
}

// The only image paths a report may embed (verification-report-images D8): `evidence/`, then
// one or more `/`-separated segments that start with a letter, digit, `_` or `-` and otherwise
// hold only `[A-Za-z0-9._-]`, ending in a lower-case .png/.jpg/.jpeg. That rules out `..`, a
// leading `.`, absolute paths, spaces and the brackets a Markdown link cannot carry. The report
// input is hand-composed and unvalidated, so the renderer -- the last point before a page is
// published -- applies this itself. `reportPublishPlan` must use this same helper.
const EMBEDDABLE_IMAGE_PATH = /^evidence\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:png|jpe?g)$/;

/** @param {unknown} p @returns {boolean} true when `p` is a path renderReport may embed. */
function isEmbeddableImagePath(p) {
  return typeof p === 'string' && EMBEDDABLE_IMAGE_PATH.test(p);
}

// Largest `files` map one Artifact call carries. 254, not 255: every call re-sends the page as
// `file_path`, and whether the page or a `null` counts toward the platform's 255-file limit is
// untested, so one entry of headroom is kept.
const PUBLISH_BATCH_MAX = 254;
// A whole line that is only an image reference, the form renderReport writes under `## Evidence`.
const EVIDENCE_IMAGE_LINE = /^!\[[^\]]*\]\(([^()\s]+)\)$/;

/**
 * Plans the `files` maps that publish a verification report's images (verification-report-images
 * D9). Pure: the caller supplies `resolveRef`, which does the filesystem check.
 *
 * Only whole `![id](path)` lines from the `## Evidence` heading onward are collected -- never a
 * reference in a table cell or heading, which `escapeCell` leaves intact and Judge-written free
 * text can carry. Each collected path must pass `isEmbeddableImagePath`.
 *
 * @param {string} reportMarkdown
 * @param {{
 *   reportDir: string,
 *   published?: string[],   // paths from a fresh listing of the published artifact
 *   resolveRef: (ref: string) => 'ok'|'not on disk'|'resolves outside the report directory',
 * }} opts
 * @returns {{
 *   batches: Array<Record<string, string|null>>,  // <= 254 entries each; removal nulls first
 *   remove: string[],                              // published paths the report no longer references
 *   rejected: Array<{path: string, reason: string}>,
 * }}
 * @example
 *   reportPublishPlan(md, { reportDir: '.trd-state/f', published: [], resolveRef: () => 'ok' })
 *   // => { batches: [{ 'evidence/FS-1/a.png': '.trd-state/f/evidence/FS-1/a.png' }], remove: [], rejected: [] }
 */
function reportPublishPlan(reportMarkdown, { reportDir, published = [], resolveRef }) {
  const lines = String(reportMarkdown).split('\n');
  // The LAST `## Evidence` heading, and only up to the next `## ` heading (`## Fix run`): the
  // renderer writes the section last, while the `**Reason**` line above it is unescaped Judge
  // text that could carry its own `## Evidence` line and image lines after it.
  const start = lines.findLastIndex((l) => l.trimEnd() === '## Evidence');
  const referenced = new Set();
  if (start !== -1) {
    for (const line of lines.slice(start + 1)) {
      if (line.startsWith('## ')) break;
      const m = EVIDENCE_IMAGE_LINE.exec(line.trimEnd());
      if (m && isEmbeddableImagePath(m[1])) referenced.add(m[1]);
    }
  }
  // Only guard-accepted paths are ever nulled, so `index.html` and anything outside `evidence/`
  // survive. Removals go first: a failure on a later call must not leave a withdrawn image up.
  const remove = published.filter((p) => isEmbeddableImagePath(p) && !referenced.has(p));
  const rejected = [];
  const entries = remove.map((p) => [p, null]);
  for (const ref of referenced) {
    const verdict = resolveRef(ref);
    if (verdict === 'ok') entries.push([ref, path.join(reportDir, ref)]);
    else rejected.push({ path: ref, reason: verdict });
  }
  const batches = [];
  for (let i = 0; i < entries.length; i += PUBLISH_BATCH_MAX) {
    batches.push(Object.fromEntries(entries.slice(i, i + PUBLISH_BATCH_MAX)));
  }
  return { batches, remove, rejected };
}

const UI_NO_SCREENSHOT_FLAG = ' — UI criterion proven without a screenshot';
const NOT_EMBEDDABLE_REASON = 'not an embeddable image path';

// Which criteria show an image and which leave one out (D7). `imageExcluded` wins over `image`
// (the safer reading); a non-null `image` the guard refuses is left out, never embedded.
function classifyImages(criteria) {
  const present = (v) => v !== undefined && v !== null;
  const shown = [];
  const leftOut = [];
  for (const c of criteria) {
    if (present(c.imageExcluded)) leftOut.push({ c, reason: c.imageExcluded });
    else if (present(c.image)) {
      if (isEmbeddableImagePath(c.image)) shown.push(c);
      else leftOut.push({ c, reason: NOT_EMBEDDABLE_REASON });
    }
  }
  const gate = criteria.some((c) => present(c.image) || c.ui === true || present(c.imageExcluded));
  const shownSet = new Set(shown);
  const flagged = criteria.filter((c) => c.status === 'met' && c.ui === true && !shownSet.has(c));
  return { gate, shown, leftOut, flagged, flaggedSet: new Set(flagged) };
}

/**
 * Record the failures the must-pass-only policy let through as product follow-ups, one
 * `discovered.jsonl` row per entry (block-only-on-material-failures). `blocksFeature: false`
 * keeps `promotable()` from turning a row into a TRD task. An id whose LATEST open row for that
 * `ref` is already a `[non-blocking]` one is skipped, so a resumed run or a fix round writes no
 * duplicate; one whose latest row is something else (a later `met` that retired it, a failing
 * row) is recorded again, because the ledger reads only the latest row per ref and an older
 * follow-up would otherwise be lost. An empty list writes nothing and creates no file.
 *
 * @param {string} stateDir
 * @param {Array<string|{id: string, reason?: string}>} nonBlocking  the result's `nonBlocking`
 * @param {string} [nowIso]
 * @returns {{recorded: string[], skipped: string[], failed: string[]}}  `skipped` is an id already
 *   recorded as a follow-up; `failed` is one whose row could not be written.
 */
function recordNonBlockingFollowups(stateDir, nonBlocking, nowIso) {
  const out = { recorded: [], skipped: [], failed: [] };
  if (!stateDir || !Array.isArray(nonBlocking) || nonBlocking.length === 0) return out;
  // The latest open row per ref, in the ledger's own ordering (by `ts`, later wins).
  const latest = new Map();
  // Resolved rows are kept: a row resolved by `filed <url>` is already filed as a defect issue
  // and must not be re-recorded (and so re-filed) on the next run. A row resolved any other way
  // (fixed) is finished, so a later failure of the same criterion records afresh.
  const { listWaived } = require('./waived-defects'); // lazy: mutual require
  const filedRefs = new Set(listWaived(stateDir).filter((w) => w.url).map((w) => w.ref));
  for (const r of discovered.latestPerRef(discovered.readAll(stateDir))) {
    if (!r || !r.ref) continue;
    if (!r.resolvedAt || filedRefs.has(r.ref)) latest.set(r.ref, r);
  }
  for (const e of nonBlocking) {
    const id = e && typeof e === 'object' ? e.id : e;
    if (typeof id !== 'string' || !id) continue;
    const reason =
      e && typeof e === 'object' && e.reason
        ? String(e.reason)
        : 'failing criterion left open under the must-pass-only blocking policy';
    const last = latest.get(id);
    const already = Boolean(last) && String(last.summary).startsWith('[non-blocking] ');
    if (already) {
      out.skipped.push(id);
      continue;
    }
    const ok = discovered.record(
      stateDir,
      {
        kind: 'gap',
        foundBy: 'verify-functional',
        status: 'not_met',
        ref: id,
        rankClass: 'product',
        blocksFeature: false,
        summary: `[non-blocking] ${id}: ${reason}`,
      },
      nowIso
    );
    if (ok) latest.set(id, { ref: id, summary: `[non-blocking] ${id}` }); // a repeated id in one list writes once
    // A write that did not land is `failed`, never `skipped`: a skip means "already recorded", and
    // folding a lost write into it would hide a follow-up the command must report.
    (ok ? out.recorded : out.failed).push(id);
  }
  return out;
}

/**
 * @param {{
 *   feature: string, prd: string, definitionPath: string,
 *   outcome: 'satisfied'|'unbuilt'|'stalled'|'stuck'|'insufficient-coverage'|'must-pass-unproven'|'not-run'|'setup-failure',
 *   reason: string,
 *   criteria: Array<{
 *     id: string, statement: string, cites: string,
 *     status: 'met'|'not_met'|'not_verifiable'|'unbuilt',
 *     artifact: string|null, reason: string|null,
 *     attempts: Array<{iteration: number, result: string}>,
 *     blocker: string|null,
 *     tier1?: string,       // NEW (D8, §3.6) — the state file's tier1 verdict; rendered on
 *                           //     the Not Met table so "never reached" reads apart from
 *                           //     "reached and failed". Absent on older report inputs.
 *     provenAt?: number,    // NEW (D8, §3.6) — the iteration a `met` verdict was proven at,
 *                           //     rendered on the Met table. Absent on older report inputs.
 *     image?: string|null,  // NEW (verification-report-images D7) — "evidence/<path>" of the one
 *                           //     image cited as proof; embedded only if isEmbeddableImagePath.
 *     ui?: boolean,         // NEW — the criterion is about UI; a met one with no shown image is flagged.
 *     imageExcluded?: string|null, // NEW — why an image was found but not cited; wins over `image`.
 *   }>,
 *   finalEnvironmentRun?: {command: string, status: 'pass'|'fail'|'skipped'} | null,  // NEW (D14)
 *   evidenceOnly?: string[],                          // NEW (core-boards D15) — ids labelled "evidence only, never blocks"
 *   mustPass?: string[],                              // NEW (D13) — must-pass criterion ids
 *   mustPassUncovered?: Array<{id: string, text: string}>, // NEW (D13) — must-pass objectives with no criterion
 *   setup?: {problems: Array<{environment: string, problem: string, fix: string}>}, // NEW (preflight §3.3) — rendered only under `setup-failure`
 * }} input
 * @returns {string} markdown
 */
function renderReport(input) {
  const { feature, prd, definitionPath, outcome, reason, criteria, finalEnvironmentRun } = input;

  const met = criteria.filter((c) => c.status === 'met');
  const notMet = criteria.filter((c) => c.status === 'not_met');
  const notVerifiable = criteria.filter((c) => c.status === 'not_verifiable');
  const unbuilt = criteria.filter((c) => c.status === 'unbuilt');
  // Anything that is none of the four. The report-input file is composed by hand by the Judge
  // agent and is NOT covered by verify-functional.js's JUDGE_SCHEMA (that schema constrains
  // the agent's return value, not the file it writes in STEP 5), so a one-character slip --
  // `not-met` for `not_met` -- reaches here intact. Filtered into no section and counted in
  // no tally, such a criterion vanished from the report entirely while the header still
  // counted it in the total: a report reading "Satisfied / 2 total / 1 met" with the failing
  // criterion nowhere on the page. The contract requires every criterion in the definition to
  // appear in the report, so surface it as the anomaly it is rather than inventing a verdict
  // for it.
  const KNOWN = ['met', 'not_met', 'not_verifiable', 'unbuilt'];
  const unrecognised = criteria.filter((c) => !KNOWN.includes(c.status));
  // Image layout (verification-report-images D7). When no criterion carries an image field the
  // gate is closed and every line below is skipped, so older reports stay byte-identical.
  const images = classifyImages(criteria);
  // Kind rendering (triage D16) is gated on SOME criterion carrying a non-null `kind`, not on the
  // key existing: a state written for an all-`met` run has `kind: null` throughout and must keep
  // its old bytes. A closed gate skips every line below that mentions kind.
  const kindGate = criteria.some((c) => c.kind != null);
  // The kind a row shows, read the D20 way: a non-null kind of the cause wins over a disagreeing
  // recorded one; else the recorded one; else "unrecorded" (mirrors the `unrecorded` cause bucket).
  const rowKind = (c) => kindOf(c.cause) ?? c.kind ?? 'unrecorded';
  const kindWords = (c) => KIND_LABEL[rowKind(c)] ?? rowKind(c);
  // Settled evidence gaps (D5, D7): listed in their own section, never under Not Met.
  const isSettledGap = (c) => c.settled === 'definition-problem';
  const settledGaps = kindGate ? criteria.filter((c) => c.status === 'not_met' && isSettledGap(c)) : [];

  // Cause rendering (causes D19) is gated on the input carrying `causes` or any `awaiting`, so an
  // older input renders byte-identically.
  const causeRows = Array.isArray(input.causes) ? input.causes : [];
  // Evidence-only rendering (core-boards D15) is gated on the input carrying a non-empty
  // `evidenceOnly` list, so an older input, or an empty list, renders byte-identically.
  const evidenceOnlyIds = new Set(Array.isArray(input.evidenceOnly) ? input.evidenceOnly.map(String) : []);
  const evidenceMark = (c) => (evidenceOnlyIds.has(String(c.id)) ? ' — evidence only, never blocks' : '');
  const awaitingMark = (c) => (c.awaiting === 'regression' ? ' — awaiting the regression pass, not re-checked' : '');

  // Regression pass rendering (one-full-regression-pass-at-the-end D14) is gated on the input
  // carrying a `regression` object, so an older input renders byte-identically. The record is
  // hand-composed by the sync agent and not schema-checked, so every list is tolerated as a
  // non-array and every string goes through escapeCell where it is printed.
  const regression =
    input.regression !== null && typeof input.regression === 'object' && !Array.isArray(input.regression)
      ? input.regression
      : null;
  const listOf = (v) => (Array.isArray(v) ? v : []);
  const regressionRounds = regression ? listOf(regression.rounds).filter((r) => r && typeof r === 'object') : [];
  // Ids a round caught. No iteration number is shown for them: an open not_met entry carries
  // no provenAt, and a carried one belongs to an earlier invocation (D14).
  const caughtIds = new Set(regressionRounds.flatMap((r) => listOf(r.caught)).map(String));
  // A `cause-member` was never met: it was open, waiting on a cause the run fixed, so the
  // "was met earlier" wording would misstate its history.
  const causeMemberIds = new Set(
    regressionRounds
      .flatMap((r) => listOf(r.scope))
      .filter((e) => e && typeof e === 'object' && e.reason === 'cause-member')
      .map((e) => String(e.id))
  );
  const caughtMark = (c) => {
    if (!regression || c.status !== 'not_met' || !caughtIds.has(String(c.id))) return '';
    return causeMemberIds.has(String(c.id))
      ? ' — still failing in the regression pass (its cause was fixed while it was not re-checked)'
      : ' — caught by the regression pass (was met earlier in the run)';
  };
  const provenAtCell = (c) => {
    const hasIteration = c.provenAt !== undefined && c.provenAt !== null;
    if (regression && (c.regression === 1 || c.regression === 2)) {
      return `${hasIteration ? `iteration ${c.provenAt} ` : ''}(regression pass ${c.regression})`.trim();
    }
    return hasIteration ? c.provenAt : '';
  };
  // Captures a round could not make (D10): shown in the Regression pass section, never in the
  // definition-problems list.
  const uncheckedByPass = regression
    ? criteria.filter((c) => c.status === 'not_met' && c.settled === 'regression-unchecked')
    : [];

  const lines = [];
  lines.push(`# Functional Verification Report: ${feature}`);
  lines.push('');
  lines.push(`**Source PRD**: ${prd}`);
  lines.push(`**Success definition**: ${definitionPath}`);
  // `satisfied` means "no gaps" (decideNext), not "everything was exercised" -- a not_met
  // criterion blocks satisfied, but a not_verifiable one does not (§3.4). Left unqualified,
  // the headline reads as a clean pass even when a chunk of the criteria were never checked.
  // Surface that count on the outcome line itself, not just in the `Criteria` tally three
  // lines down, since a banner quoting this line alone must not imply full coverage.
  let outcomeSuffix =
    outcome === 'satisfied' && notVerifiable.length > 0
      ? ` (${notVerifiable.length} of ${criteria.length} not verifiable)`
      : '';
  if (outcome === 'satisfied' && settledGaps.length > 0) {
    // A satisfied run gets no Diagnosis line, so this suffix and the section below are the only
    // places a settled evidence gap shows (D7, D16).
    const parts = [];
    if (notVerifiable.length > 0) parts.push(`${notVerifiable.length} of ${criteria.length} not verifiable`);
    parts.push(`${settledGaps.length} evidence gap${settledGaps.length === 1 ? '' : 's'} — definition problem`);
    outcomeSuffix = ` (${parts.join(', ')})`;
  }
  // The full-environment gate's own suffix (D14, §3.6), appended to whatever the coverage
  // suffix above already produced. Three renderings, not two: a `fail` carries the failure
  // even when the outcome is `satisfied` — that combination is the one the suffix exists for,
  // since the criteria really were proven and only the rebuild failed; a `skipped` run with no
  // command declared says so explicitly, so "nobody declared one" is never read as "one
  // passed"; a `pass` adds nothing, because a clean line is already the existing meaning of a
  // clean result.
  let finalRunSuffix = '';
  if (finalEnvironmentRun && finalEnvironmentRun.status === 'fail') {
    finalRunSuffix = ' (final full-environment run FAILED)';
  } else if (
    finalEnvironmentRun &&
    finalEnvironmentRun.status === 'skipped' &&
    !finalEnvironmentRun.command
  ) {
    finalRunSuffix = ' (no full-environment run declared)';
  }
  lines.push(`**Outcome**: ${OUTCOME_LABEL[outcome] ?? outcome}${outcomeSuffix}${finalRunSuffix}`);
  lines.push(`**Reason**: ${reason}`);
  // Why the declared must-pass-only policy was not honoured (no reachable tracker to file the
  // waived failures in). Absent when there is nothing to say, so other reports stay byte-identical.
  if (typeof input.blockingNote === 'string' && input.blockingNote.trim()) {
    const why = escapeCell(input.blockingNote.trim().replace(/[.;]+$/, ''));
    lines.push(`**Blocking**: must-pass only is declared but not applied: ${why}; every failing criterion blocks`);
  }
  // Failures the must-pass-only policy let through (block-only-on-material-failures). Gated on a
  // non-empty list so every other report stays byte-identical; a header line, not a section,
  // because `## Evidence` must stay last. Entries are ids or {id, reason}; ids are Judge-free
  // criterion ids but still escaped since the input is hand-composed.
  // Each one is named by its failure first, then its id (an id alone is a lookup key, not a description).
  const nonBlockingItems = (Array.isArray(input.nonBlocking) ? input.nonBlocking : [])
    .map((e) => (e && typeof e === 'object' ? { id: e.id, reason: e.reason } : { id: e, reason: null }))
    .filter((e) => typeof e.id === 'string' && e.id)
    .map((e) => (e.reason ? `${escapeCell(e.reason)} (${escapeCell(e.id)})` : escapeCell(e.id)));
  if (nonBlockingItems.length > 0) {
    lines.push(
      `**Not blocking**: ${nonBlockingItems.length} failure(s) on criteria not marked must-pass, filed as defect issues: ${nonBlockingItems.join(', ')} (verification.md: Blocking: must-pass only)`
    );
  }
  // One line per setup problem (preflight §3.3), only under `setup-failure`, so every other
  // report stays byte-identical. Facts are free text (git top-levels, command output), hence escapeCell.
  if (outcome === 'setup-failure' && input.setup && Array.isArray(input.setup.problems)) {
    for (const p of input.setup.problems) {
      lines.push(`**Setup**: ${escapeCell(p.environment)} — ${escapeCell(p.problem)}; fix: ${escapeCell(p.fix)}`);
    }
  }
  // Build-identity findings from the workflow's setup block, on every outcome (absent -> nothing,
  // so other reports stay byte-identical): a remote target whose build cannot be re-identified, and
  // each pass whose evidence went stale because the deployed build changed under Exercise.
  if (input.setup && Array.isArray(input.setup.issues)) {
    for (const i of input.setup.issues) lines.push(`**Setup issue**: ${escapeCell(i)}`);
  }
  if (input.setup && Array.isArray(input.setup.staleExercises)) {
    for (const s of input.setup.staleExercises) {
      lines.push(
        `**Stale pass**: iteration ${escapeCell(s.iteration)}, ${escapeCell(s.environment)} — build identity changed during Exercise (${escapeCell(s.before)} to ${escapeCell(s.after)}); that pass's evidence was not judged and was re-exercised`
      );
    }
  }
  lines.push(
    `**Criteria**: ${criteria.length} total — ${met.length} met, ${notMet.length} not met, ${notVerifiable.length} not verifiable, ${unbuilt.length} unbuilt` +
      (unrecognised.length > 0 ? `, ${unrecognised.length} unrecognised status` : '')
  );
  // The coverage line (D8, §3.6): counts alone let an iteration hold at "4 met" while swapping
  // WHICH 4 — this names the ratio and the membership of the uncovered set (every criterion not
  // `met`, regardless of which of the other statuses it carries) so that drift is visible.
  const uncoveredIds = criteria.filter((c) => c.status !== 'met').map((c) => c.id);
  lines.push(
    `**Coverage**: ${met.length} of ${criteria.length} proven` +
      (uncoveredIds.length > 0
        ? ` — uncovered: ${uncoveredIds.map(escapeCell).join(', ')}`
        : ' — uncovered: none')
  );
  if (evidenceOnlyIds.size > 0) {
    lines.push(`**Evidence only**: ${evidenceOnlyIds.size} frame(s) shown for review, never blocking`);
  }
  // The must-pass line (D13): only when any must-pass is declared, so every report written
  // before this feature stays byte-identical. The report input is hand-composed and unvalidated,
  // so a must-pass id absent from `criteria` renders as `missing` rather than throwing.
  const mustPassIds = Array.isArray(input.mustPass) ? input.mustPass : [];
  const mustPassUncovered = Array.isArray(input.mustPassUncovered) ? input.mustPassUncovered : [];
  if (mustPassIds.length > 0 || mustPassUncovered.length > 0) {
    const statusOf = new Map(criteria.map((c) => [c.id, c.status]));
    const unproven = mustPassIds
      .map((id) => [id, statusOf.get(id) ?? 'missing'])
      .filter(([, status]) => status !== 'met');
    lines.push(
      `**Must pass**: ${mustPassIds.length - unproven.length} of ${mustPassIds.length} proven` +
        (unproven.length > 0
          ? ` — unproven: ${unproven.map(([id, st]) => `${escapeCell(id)} (${String(st).replace(/_/g, ' ')})`).join(', ')}`
          : '') +
        (mustPassUncovered.length > 0
          ? ` — no criterion for: ${mustPassUncovered.map((o) => escapeCell(typeof o === 'string' ? o : o.id)).join(', ')}`
          : '')
    );
  }

  // The off-host line: only when a criterion carries an off-host proof (D13), so every earlier
  // report stays byte-identical.
  // Status too: a hand-composed report input can keep a proof on an entry later re-ruled not met.
  const offHost = criteria.filter((c) => c.status === 'met' && c.proof && c.proof.kind === 'off-host');
  if (offHost.length > 0) {
    lines.push(
      `**Proven off-host**: ${offHost
        .map((c) => `${escapeCell(c.id)} — ${escapeCell(c.proof.workflow)}#${escapeCell(c.proof.job)}, run ${escapeCell(c.proof.runId)} (${escapeCell(c.proof.url)})`)
        .join(', ')}`
    );
  }

  if (images.gate) {
    const ids = (list) => list.map((c) => escapeCell(c.id)).join(', ');
    lines.push(
      `**Screenshots**: ${images.shown.length} shown` +
        (images.flagged.length > 0
          ? ` — ${images.flagged.length} UI criteria proven without a screenshot: ${ids(images.flagged)}`
          : '') +
        (images.leftOut.length > 0
          ? ` — ${images.leftOut.length} left out: ${ids(images.leftOut.map((x) => x.c))}`
          : '')
    );
  }

  // Diagnosis + Next (D3, §3.1): only under the four outcomes a stalled/stuck/unbuilt/
  // insufficient-coverage run can end with, and never for `satisfied` (already covered by
  // `outcomeSuffix` above) or `not-run` (nothing yet to diagnose). Counts every non-`met`
  // criterion by its `cause`, defaulting an absent field to `unrecorded` rather than guessing
  // one (§3.1) -- the same defensive read `tier1 ?? ''` already uses a few lines up, per this
  // task's own `<careful>` grounding. Sorted by count, descending; `Array#sort` is stable, so
  // a tie between two causes breaks in `CAUSES`' own table order (seeded into the map below),
  // not in criteria-array order.
  // A sweep file's run has no fix loop and no plan: a failure is a sweep item that did not work,
  // so it goes back through /sweep. Pointing it at /refine-verification or /audit-build would hand
  // a sweep file to commands that expect a TRD. The sweep file is recognised by its name.
  const isSweep = typeof prd === 'string' && /\.sweep\.md$/.test(prd.trim());
  if (DIAGNOSIS_OUTCOMES.has(outcome)) {
    const open = criteria.filter((c) => c.status !== 'met');
    const counts = new Map();
    for (const cause of CAUSES) counts.set(cause, 0);
    counts.set('unrecorded', 0);
    for (const c of open) {
      const cause = c.cause ?? 'unrecorded';
      counts.set(cause, (counts.get(cause) ?? 0) + 1);
    }
    // Kind counts lead the line when the gate is open (D16). One plural rule: append "s" unless
    // the label ends in "here" ("not checkable here" has no plural form).
    let kindPrefix = '';
    if (kindGate) {
      const kindCounts = new Map();
      for (const c of open) kindCounts.set(rowKind(c), (kindCounts.get(rowKind(c)) ?? 0) + 1);
      kindPrefix = [...KINDS, 'unrecorded']
        .filter((k) => kindCounts.get(k) > 0)
        .map((k) => {
          const n = kindCounts.get(k);
          const label = KIND_LABEL[k] ?? k;
          return `${n} ${n === 1 || label.endsWith('here') ? label : `${label}s`}`;
        })
        .join(', ');
    }
    const causeWords = Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([cause, count]) => `${count} ${CAUSE_LABEL[cause] ?? cause}`)
      .join(', ');
    lines.push(
      `**Diagnosis**: ${open.length} open` +
        (kindPrefix ? ` — ${kindPrefix}` : '') +
        (causeWords ? ` — ${causeWords}` : '')
    );
    lines.push(
      isSweep
        ? `**Next**: re-run \`/sweep ${prd.trim()}\` for the failed criteria, then \`/verify-build ${prd.trim()}\``
        : '**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`'
    );
  } else if (outcome === 'setup-failure') {
    // D11: no Diagnosis line and not `/refine-verification` -- that writes a build plan and there
    // is nothing to build. The wording is quoted by verify-command-surface.test.js; keep it exact.
    lines.push(
      isSweep
        ? `**Next**: fix the environment named above, then run \`/verify-build ${prd.trim()}\``
        : '**Next**: fix the environment named above, then run `/verify-build`'
    );
  } else if (outcome === 'satisfied' && isSweep) {
    // A sweep file whose `**Core TRD**:` is `none` has no core to build: the commit is the end
    // (the command's readout resolves that line and drops the build step; the report only names it).
    lines.push("**Next**: commit the swept fixes, then build the core TRD named on the sweep file's `**Core TRD**:` line");
  } else if (outcome === 'satisfied') {
    // O4 (docs/TRD/refine-verification.md): the report's Next line follows the same rule as
    // both commands' readouts, so a satisfied run names its successor too. A settled definition
    // problem is the owner's to rule on first (D16, D24), same Next as a run that fell short.
    lines.push(
      settledGaps.length > 0
        ? '**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`'
        // ABFV §3.5: the audit now runs before verification, so a satisfied run closes the feature
        // when an audit already passed. The report is written before the close, so the line names
        // both branches the readouts take.
        : '**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`'
    );
  }

  lines.push('');

  if (unrecognised.length > 0) {
    lines.push('## Unrecognised Status');
    lines.push('');
    lines.push(
      'These criteria carry a status that is none of `met` / `not_met` / `not_verifiable` / ' +
        '`unbuilt`. No verdict has been assigned to them and none is implied here — the ' +
        'report renders them so they cannot go missing, and whoever composed the report input ' +
        'has to resolve them.'
    );
    lines.push('');
    lines.push('| ID | Statement | Status as written | Reason |');
    lines.push('|----|-----------|-------------------|--------|');
    for (const c of unrecognised) {
      lines.push(
        `| ${c.id} | ${escapeCell(c.statement)} | ${escapeCell(c.status)} | ${escapeCell(c.reason)} |`
      );
    }
    lines.push('');
  }

  if (unbuilt.length > 0) {
    lines.push('## Unbuilt');
    lines.push('');
    lines.push(
      'Implementation did not deliver these criteria. The loop stopped rather than debugging absent code (D14).'
    );
    lines.push('');
    lines.push(kindGate ? '| ID | Statement | Reason | Kind |' : '| ID | Statement | Reason |');
    lines.push(kindGate ? '|----|-----------|--------|------|' : '|----|-----------|--------|');
    for (const c of unbuilt) {
      lines.push(
        `| ${c.id} | ${escapeCell(c.statement)} | ${escapeCell(c.reason)} |` + (kindGate ? ` ${kindWords(c)} |` : '')
      );
    }
    lines.push('');
  }

  lines.push('## Met');
  lines.push('');
  if (met.length === 0) {
    lines.push('_None._');
  } else {
    // `Proven at` (D8, §3.6), from `provenAt` -- under carry-forward a `met` verdict may be
    // several iterations old, and this is the column that says which one. Blank, not "0", when
    // absent -- an older report input carries no `provenAt` at all, and 0 would misread as
    // "proven at iteration 0."
    lines.push('| ID | Statement | Artifact | Proven at |');
    lines.push('|----|-----------|----------|-----------|');
    for (const c of met) {
      const provenAt = provenAtCell(c);
      // The flag is appended after escaping: it is ours, not Judge text.
      const flag = images.flaggedSet.has(c) ? UI_NO_SCREENSHOT_FLAG : '';
      lines.push(
        `| ${c.id} | ${escapeCell(c.statement)} | ${escapeCell(c.artifact)}${flag}${evidenceMark(c)} | ${escapeCell(provenAt)} |`
      );
    }
  }
  lines.push('');

  lines.push('## Not Met');
  lines.push('');
  // Settled evidence gaps have their own section below (D16), so the gate-open table skips them.
  const notMetShown = kindGate ? notMet.filter((c) => !isSettledGap(c)) : notMet;
  if (notMetShown.length === 0) {
    lines.push('_None._');
  } else {
    // `Tier 1` (D8, §3.6), sourced from the state file's persisted `tier1` verdict -- it is
    // what separates a criterion that was never reached from one that was reached and failed.
    // Blank, not a fabricated value, when the report input carries no `tier1` at all.
    lines.push(
      kindGate
        ? '| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |'
        : '| ID | Statement | Tier 1 | Reason | Blocker | Attempts |'
    );
    lines.push(
      kindGate
        ? '|----|-----------|------|--------|--------|---------|----------|'
        : '|----|-----------|--------|--------|---------|----------|'
    );
    for (const c of notMetShown) {
      const attempts = (c.attempts || [])
        .map((a) => `iter ${a.iteration}: ${a.result}`)
        .join('; ');
      lines.push(
        `| ${c.id} | ${escapeCell(c.statement)} | ${kindGate ? `${kindWords(c)} | ` : ''}${escapeCell(c.tier1 ?? '')} | ${escapeCell(c.reason)}${awaitingMark(c)}${caughtMark(c)}${evidenceMark(c)} | ${escapeCell(c.blocker)} | ${escapeCell(attempts)} |`
      );
    }
  }
  lines.push('');

  if (causeRows.length > 0) {
    lines.push('## Causes');
    lines.push('');
    lines.push('| Cause | Representative | Members | Status |');
    lines.push('|-------|----------------|---------|--------|');
    for (const k of causeRows) {
      const members = Array.isArray(k.members) ? k.members : [];
      const awaiting = criteria.filter((c) => c.awaiting === 'regression' && members.includes(c.id)).length;
      let status = k.status === 'closed' ? `closed at iteration ${k.closedAt ?? '?'}` : 'open';
      if (awaiting > 0) status += `, ${awaiting} member${awaiting === 1 ? '' : 's'} awaiting the regression pass`;
      lines.push(
        `| ${escapeCell(k.key)} | ${escapeCell(k.representative)} | ${members.length} (${escapeCell(members.join(', '))}) | ${status} |`
      );
    }
    lines.push('');
  }

  lines.push('## Not Verifiable');
  lines.push('');
  if (notVerifiable.length === 0) {
    lines.push('_None._');
  } else {
    lines.push(kindGate ? '| ID | Statement | Kind | Reason |' : '| ID | Statement | Reason |');
    lines.push(kindGate ? '|----|-----------|------|--------|' : '|----|-----------|--------|');
    for (const c of notVerifiable) {
      // The mark is ours, appended after escaping (D16).
      const mark = kindGate && c.preclassified === true ? ' (classified before exercise)' : '';
      lines.push(
        `| ${c.id} | ${escapeCell(c.statement)} | ${kindGate ? `${kindWords(c)} | ` : ''}${escapeCell(c.reason)}${mark} |`
      );
    }
  }
  lines.push('');

  // After the Not Verifiable table and before `## Evidence gaps` / `## Evidence`: `## Evidence`
  // must stay the report's last section (/verify-build step 6 appends `## Fix run` after it,
  // and report-publish-plan scans the lines under it).
  if (regression) {
    const ids = (v) => listOf(v).map((x) => escapeCell(x)).join(', ');
    lines.push('## Regression pass');
    lines.push('');
    lines.push(
      'After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.'
    );
    lines.push('');
    if (regressionRounds.length === 0) {
      lines.push('_No round ran._');
      lines.push('');
    }
    for (const r of regressionRounds) {
      lines.push(`### Round ${escapeCell(r.round)} (iteration ${escapeCell(r.iteration)})`);
      lines.push('');
      // `scopeWord` and `counts` are written by verify-functional.js (D12); a round without them renders as before.
      if (typeof r.scopeWord === 'string' && r.scopeWord) {
        const counts = r.counts && typeof r.counts === 'object' && !Array.isArray(r.counts) ? Object.entries(r.counts) : [];
        const total = counts.reduce((n, [, v]) => n + (Number.isInteger(v) ? v : 0), 0);
        lines.push(`Scope: ${escapeCell(r.scopeWord)} — re-checked ${total}${counts.length > 0 ? `: ${counts.map(([k, v]) => `${escapeCell(k)} ${escapeCell(v)}`).join(', ')}` : ''}`);
        lines.push('');
      }
      const scope = listOf(r.scope).filter((e) => e && typeof e === 'object');
      if (scope.length === 0) {
        lines.push('Re-checked: _none._');
      } else {
        lines.push('| ID | Why re-checked | Changed files |');
        lines.push('|----|----------------|---------------|');
        for (const e of scope) {
          lines.push(`| ${escapeCell(e.id)} | ${escapeCell(e.reason)} | ${ids(e.files)} |`);
        }
      }
      lines.push('');
      const caught = listOf(r.caught);
      lines.push(`Caught: ${caught.length > 0 ? ids(caught) : '_none._'}`);
      if (r.debug && typeof r.debug === 'object') {
        const files = Array.isArray(r.debug.filesChanged) ? ids(r.debug.filesChanged) : 'unknown';
        lines.push(`Repair round: causes ${listOf(r.debug.causes).length > 0 ? ids(r.debug.causes) : '_none_'}; files changed: ${files}`);
      }
      lines.push('');
    }
    const notRewalked = listOf(regression.notRewalked);
    lines.push(`Not re-walked (covered files unchanged): ${notRewalked.length > 0 ? ids(notRewalked) : '_none._'}`);
    lines.push('');
    const unclaimed = listOf(regression.unclaimedChanges);
    lines.push(`Changed files no criterion covers: ${unclaimed.length > 0 ? ids(unclaimed) : '_none._'}`);
    lines.push('');
    if (regression.gateBeforeEdits === true) {
      lines.push(
        'The full-environment gate ran before the repair round\'s edits, so it did not measure the repaired code.'
      );
      lines.push('');
    }
    if (uncheckedByPass.length > 0) {
      lines.push('Captures the pass could not make (recorded, not retried):');
      lines.push('');
      lines.push('| ID | Statement | Reason |');
      lines.push('|----|-----------|--------|');
      for (const c of uncheckedByPass) {
        lines.push(`| ${c.id} | ${escapeCell(c.statement)} | ${escapeCell(c.reason)} |`);
      }
      lines.push('');
    }
  }

  // Before `## Evidence`: images.gate makes that the report's last section (/verify-build step 6
  // appends `## Fix run` after it).
  if (settledGaps.length > 0) {
    lines.push('## Evidence gaps (definition problems)');
    lines.push('');
    lines.push(
      'The criterion asks for evidence the build does not produce — change the criterion or the build\'s outputs.'
    );
    lines.push('');
    lines.push('| ID | Statement | Reason |');
    lines.push('|----|-----------|--------|');
    for (const c of settledGaps) {
      lines.push(`| ${c.id} | ${escapeCell(c.statement)} | ${escapeCell(c.reason)} |`);
    }
    lines.push('');
  }

  if (images.gate) {
    // The report's last section (D7c): /verify-build step 6 appends `## Fix run` after it, and
    // report-publish-plan scans only the lines solely `![id](path)` in here (D9). Headings go
    // through escapeCell so a statement with `|` or a newline cannot break them.
    lines.push('## Evidence');
    lines.push('');
    if (images.shown.length === 0 && images.leftOut.length === 0) {
      lines.push('_None._');
      lines.push('');
    }
    for (const c of images.shown) {
      // An id holding `]` or `(` would break the link, so it falls back to a plain word.
      const alt = /^[A-Za-z0-9._-]+$/.test(String(c.id)) ? c.id : 'image';
      lines.push(`### ${escapeCell(c.id)} — ${escapeCell(c.statement)} (${escapeCell(c.status)})`);
      lines.push('');
      lines.push(`![${alt}](${c.image})`);
      lines.push('');
    }
    if (images.leftOut.length > 0) {
      lines.push('### Images left out');
      lines.push('');
      lines.push('| ID | Image left out because |');
      lines.push('|----|------------------------|');
      for (const { c, reason } of images.leftOut) {
        lines.push(`| ${escapeCell(c.id)} | ${escapeCell(reason)} |`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// readStopRule — §3.5, D6, D7
// ---------------------------------------------------------------------------

/**
 * Reads the "max-rounds" and "stop-when-closed-below" fields out of a `verification-plan.md`'s
 * `## Stop rule` section (§3.4) -- deterministically, in code, per D6: the stop rule is the only
 * termination story of a multi-hour unattended `--fix` run (O7), and a model re-reading prose
 * after a compaction is exactly how a second, drifting termination story would appear. Every
 * other section of the plan is still read by a model, once per round.
 *
 * Reuses `trd-parser.js`'s fence-aware pair rather than a local scan (`maskFencedLines` +
 * `findSection(..., {strategy: 'last'})`), per this task's own `<reuse>` grounding: it is the
 * closest existing fence-aware section-finder in the repo, already exported and already tested,
 * and `fix-audit.js` establishes the same reuse precedent for a different heading in this same
 * `lib/` directory. `discovered.js`'s counter-precedent (a local, non-fence-aware regex scan, to
 * avoid a parse-time dependency from a promote-time module) was weighed and set aside: this
 * function's whole job IS fence-aware section parsing, so writing a second, weaker version of
 * `trd-parser.js`'s own pair beside it would be the wrong economy.
 *
 * "Last" section outside a fence, not "first": a plan document can quote
 * `` `## Stop rule` `` inline in prose describing itself (the same collision `trd-parser.js`'s
 * own `strategy: 'last'` doc-comment names for "Could Not Verify" / "Open Questions"), and the
 * canonical, terminal section should win over an accidental earlier match.
 *
 * @param {string} planText - the full contents of `verification-plan.md`.
 * @returns {{maxRounds: number|null, closedBelow: number|null, errors: string[]}} `maxRounds`
 *   is `null` when missing or not a positive integer (with a matching entry in `errors`).
 *   `closedBelow` is `null` both when the field reads `none` (a legitimate value, §3.4) and
 *   when it is missing or unparseable (also `errors`) -- callers needing to tell those apart
 *   inspect `errors`, not the field alone.
 */
function readStopRule(planText) {
  const errors = [];
  const rawLines = String(planText).replace(/\r\n?/g, '\n').split('\n');
  const maskedLines = maskFencedLines(rawLines);
  const section = findSection(maskedLines, 'Stop rule', { strategy: 'last' });

  if (!section) {
    errors.push('no "## Stop rule" section found');
    return { maxRounds: null, closedBelow: null, errors };
  }

  const sectionLines = maskedLines.slice(section.start, section.end);

  let maxRounds = null;
  let closedBelow = null;
  let sawMaxRounds = false;

  for (const raw of sectionLines) {
    // Tolerate the Markdown a model writing the plan reaches for -- a list marker, bold or
    // code-span around the key (`- **max-rounds**: 3`) -- rather than rejecting the whole stop
    // rule and silently falling back to one round. The values themselves are digits or `none`.
    const line = raw.trim().replace(/^[-*+]\s+/, '').replace(/[*`]/g, '').trim();

    const maxRoundsMatch = /^max-rounds:\s*(.*)$/i.exec(line);
    if (maxRoundsMatch) {
      sawMaxRounds = true;
      const value = maxRoundsMatch[1].trim();
      const n = Number(value);
      if (Number.isInteger(n) && n > 0) {
        maxRounds = n;
      } else {
        errors.push(`max-rounds must be a positive integer, got "${value}"`);
      }
      continue;
    }

    const closedBelowMatch = /^stop-when-closed-below:\s*(.*)$/i.exec(line);
    if (closedBelowMatch) {
      const value = closedBelowMatch[1].trim();
      if (/^none$/i.test(value) || value === '') {
        closedBelow = null;
      } else {
        const n = Number(value);
        if (Number.isInteger(n) && n >= 0) {
          closedBelow = n;
        } else {
          errors.push(`stop-when-closed-below must be a non-negative integer or "none", got "${value}"`);
        }
      }
    }
  }

  if (!sawMaxRounds) {
    errors.push('max-rounds is missing from the "## Stop rule" section');
  }

  return { maxRounds, closedBelow, errors };
}

// ---------------------------------------------------------------------------
// decideFixRound — §3.5, D7
// ---------------------------------------------------------------------------

/**
 * The `--fix` loop's per-round exit decision -- the same "arithmetic, not judgement" shape as
 * `decideNext` (§3.4), and the same validate-then-throw discipline (this task's own `<reuse>`
 * grounding names `decideNext`'s pattern explicitly): a caller bug that omits a field must not
 * silently read as a benign default and let the outer loop run away or stop early on the wrong
 * evidence.
 *
 * Evaluation order (§3.5, fixed): nothing buildable left wins first, over even a round still
 * within its cap -- continuing to "fix" when nothing open can be built would just re-run verify
 * passes against a ceiling nothing can lower. Then the round cap. Then the closed-below floor,
 * which only applies once a `stop-when-closed-below` rule exists at all (`closedBelow` may be
 * legitimately `null`, meaning no such rule -- §3.4's "any section may hold `none`").
 *
 * @param {{
 *   round: number,           // the fix round just finished, 1-based
 *   maxRounds: number,       // 1 when there is no plan or its stop rule is unreadable
 *   closedBelow: number|null,
 *   closedThisRound: number, // criteria not met before this round and met after it
 *   buildableOpen: number,   // open criteria with a buildable cause, not accepted-not-verifiable
 * }} input
 * @returns {{action: 'continue'|'stop', reason: string}}
 */
function decideFixRound(input) {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('decideFixRound: input is required and must be an object');
  }
  const { round, maxRounds, closedThisRound, buildableOpen } = input;

  if (typeof round !== 'number' || !Number.isFinite(round)) {
    throw new TypeError('decideFixRound: input.round is required and must be a number');
  }
  if (typeof maxRounds !== 'number' || !Number.isFinite(maxRounds)) {
    throw new TypeError('decideFixRound: input.maxRounds is required and must be a number');
  }
  // `closedBelow` may legitimately be `null` (no stop-when-closed-below rule) -- checked with
  // `in` rather than `?? `, which would swallow the distinction between "explicitly null" and
  // "the caller forgot the key entirely", exactly the caller-bug case `decideNext` throws on.
  if (!('closedBelow' in input)) {
    throw new TypeError('decideFixRound: input.closedBelow is required (a number, or null when there is no stop-when-closed-below rule)');
  }
  const closedBelow = input.closedBelow;
  if (closedBelow !== null && (typeof closedBelow !== 'number' || !Number.isFinite(closedBelow))) {
    throw new TypeError('decideFixRound: input.closedBelow must be a number or null');
  }
  if (typeof closedThisRound !== 'number' || !Number.isFinite(closedThisRound)) {
    throw new TypeError('decideFixRound: input.closedThisRound is required and must be a number');
  }
  if (typeof buildableOpen !== 'number' || !Number.isFinite(buildableOpen)) {
    throw new TypeError('decideFixRound: input.buildableOpen is required and must be a number');
  }

  if (buildableOpen === 0) {
    return { action: 'stop', reason: 'nothing left to build' };
  }
  if (round >= maxRounds) {
    return { action: 'stop', reason: `round ${round} reached max-rounds (${maxRounds})` };
  }
  // Round 0 builds the plan's blockers, not failing criteria, so it is not judged by the
  // closed-below rule -- the same reason it does not count toward max-rounds (TRD OQ-6).
  if (round >= 1 && closedBelow !== null && closedThisRound < closedBelow) {
    return {
      action: 'stop',
      reason: `closed ${closedThisRound} this round, below stop-when-closed-below (${closedBelow})`,
    };
  }
  return {
    action: 'continue',
    reason: `${closedThisRound} closed this round, ${buildableOpen} buildable still open, round ${round} of ${maxRounds}`,
  };
}

// ---------------------------------------------------------------------------
// renderFixSummary — the "## Fix run" section (D10)
// ---------------------------------------------------------------------------

/**
 * Renders the `## Fix run` section `--fix` appends to `verification-report.md` after its final
 * round (D10): one row per round (tasks promoted, criteria closed, still open), then every
 * criterion still not `met` with its status, cause (in words, via `CAUSE_LABEL` -- the same
 * table-lookup rendering `renderReport`'s Diagnosis line uses) and the reason `--fix` stopped on
 * it. Pure formatting, like `renderReport` -- the decision of WHICH stop reason applies to a
 * given criterion (not buildable by cause / accepted as not verifiable by ruling / stop rule
 * reached / not verifiable here) is `/verify-build`'s (VFIX-B005), composed into `stopReason`
 * before this function ever sees it.
 *
 * @param {{
 *   rounds: Array<{round: number, tasksPromoted: number, criteriaClosed: number, criteriaOpen: number}>,
 *   criteria: Array<{id: string, statement: string, status: string, cause: string|null, stopReason: string}>,
 * }} input
 * @returns {string} markdown for the `## Fix run` section
 */
/** Rendered in place of a blank `stopReason`, so an omission is visible in the report. */
const NO_STOP_REASON = 'no stop reason recorded';

function renderFixSummary(input) {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('renderFixSummary: input is required and must be an object');
  }
  const { rounds, criteria } = input;
  if (!Array.isArray(rounds)) {
    throw new TypeError('renderFixSummary: input.rounds is required and must be an array');
  }
  if (!Array.isArray(criteria)) {
    throw new TypeError('renderFixSummary: input.criteria is required and must be an array');
  }

  const lines = [];
  lines.push('## Fix run');
  lines.push('');

  if (rounds.length === 0) {
    lines.push('_No rounds ran._');
  } else {
    lines.push('| Round | Tasks promoted | Criteria closed | Still open |');
    lines.push('|-------|-----------------|------------------|-------------|');
    for (const r of rounds) {
      lines.push(
        `| ${escapeCell(r.round)} | ${escapeCell(r.tasksPromoted)} | ${escapeCell(r.criteriaClosed)} | ${escapeCell(r.criteriaOpen)} |`
      );
    }
  }
  lines.push('');

  if (criteria.length === 0) {
    lines.push('_None still open._');
  } else {
    lines.push('| ID | Statement | Status | Cause | Stop reason |');
    lines.push('|----|-----------|--------|-------|-------------|');
    for (const c of criteria) {
      const causeWords = c.cause == null ? CAUSE_LABEL.unrecorded : (CAUSE_LABEL[c.cause] ?? c.cause);
      // Every row carries a reason (O3: "reports the remainder, each with a reason"). A blank
      // stopReason is a composition defect upstream (verify-build.md --fix step 6); render it
      // as a visible placeholder rather than an empty cell that reads as "no reason needed".
      const stopReason =
        typeof c.stopReason === 'string' && c.stopReason.trim() !== ''
          ? c.stopReason
          : NO_STOP_REASON;
      lines.push(
        `| ${escapeCell(c.id)} | ${escapeCell(c.statement)} | ${escapeCell(c.status)} | ${escapeCell(causeWords)} | ${escapeCell(stopReason)} |`
      );
    }
  }
  lines.push('');

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// isVerificationUnfilled — preflight for `/implement-trd` §3.6a and `/verify-build` §2
// ---------------------------------------------------------------------------

/**
 * One entry per PRIOR shipped `verification.md` template — i.e. every version that existed
 * before the live template this module ships alongside (D13, VCON-B008). Keyed by a short
 * label `/implement-trd` §3.6a can quote in its preflight message (e.g. "your
 * verification.md predates the resource / read-only / fast-refresh sections"); valued by the
 * sha256 hex digest of that prior template's content run through the SAME `normalize()`
 * helper `isVerificationUnfilled` already uses for its live-template comparison, so a digest
 * means exactly what the current equality means.
 *
 * **Digests only — never the prior template's prose.** A project holding an old, unfilled
 * copy of `verification.md` must keep being recognised as unfilled after the live template
 * changes; embedding roughly 4 KB of retired template text in this module to make that check
 * would be the wrong half of the fix. A 64-character hash answers the same yes/no question.
 *
 * `pre-resource-table` is the template as it shipped before §1a (the resource table), the
 * `Loop may WRITE data?` column and §2's fast-refresh/full-deploy split existed — i.e. every
 * `verification.md` in the field before this change (`packages/core/lib/__fixtures__/
 * verification.pre-1.5.0.md` keeps a byte-for-byte copy for the test that proves this digest).
 */
const KNOWN_UNFILLED_DIGESTS = {
  'pre-resource-table': 'f783eac9043329f3730b819758625efaa95ec7dd982e90565cb0e66b24451690',
  // The first resource-table template (verification-convergence 1.5.0), before §1a said how
  // parallel checks pick distinct existing instances. Shipped live from 005c389 onward.
  'resource-table-v1': '67900ffeed4a7dad60e1557afcdba4ac7e5e04d2db38ee5bc9cfcb7bb60bf10d',
  // The second resource-table template (verification-md-setup D14), frozen the moment before
  // this change adds §5a (the coverage floor) and reworks the header (D13). Every project
  // scaffolded between the two changes holds exactly this copy
  // (`packages/core/lib/__fixtures__/verification.resource-table-v2.md`).
  'resource-table-v2': 'd1495d8d3240e6f413a96fc2a6b394978ebc8efe3425124dbe33226a1a51df97',
  // The coverage-floor template (never-unattended-paths FIX-001), frozen the moment before
  // this change adds §5b (the never-unattended paths brake). Every project scaffolded
  // between the two changes holds exactly this copy
  // (`packages/core/lib/__fixtures__/verification.coverage-floor-v1.md`).
  'coverage-floor-v1': 'f561757a678a062e375b9678d2798e85fb97fbbfe116548490498ec393f1e69b',
  // The never-unattended template (never-unattended-paths FIX-001), frozen the moment before
  // the claude.ai artifact service was declared an always-authorized environment (4.13.3).
  // Every project scaffolded between the two changes holds exactly this copy
  // (`packages/core/lib/__fixtures__/verification.never-unattended-v1.md`).
  'never-unattended-v1': 'bad5ae5f15732f14e98bd3989b303f097632c7e785a2d482a5821fb4570611a2',
  // The artifact-service template (4.13.3), frozen the moment before this change adds §5c
  // (the blocking policy). Every project scaffolded between the two changes holds exactly
  // this copy (`packages/core/lib/__fixtures__/verification.artifact-service-v1.md`).
  'artifact-service-v1': '6853f36058f3a1e8c69c89835b6fcaed76fa55cf781444b3e97116be4128d786',
};

/**
 * Detects whether the project's `.claude/rules/verification.md` is still a shipped
 * template, unmodified — i.e. nobody has filled it in with real environments, credentials
 * and gaps. Both preflight steps read this file to decide, per criterion, whether it can be
 * exercised; an unfilled file resolves every criterion to "not verifiable here" exactly as a
 * genuinely-filled-but-empty-environments file would, so without this check the loop reports
 * a clean-looking `not_verifiable` tally with no hint that the emptiness is the owner's, not
 * the loop's.
 *
 * Compares content with surrounding whitespace and line-ending differences normalised away,
 * so re-saving the file in an editor that changes CRLF/LF or trims a trailing blank line does
 * not itself count as "filled in". Checked against the CURRENT template first (the primary,
 * unchanged check); when that fails, checked against every digest in
 * `KNOWN_UNFILLED_DIGESTS` (D13), so a project whose copy still matches an OLDER template is
 * still reported unfilled rather than silently reading as filled once the template moves on.
 *
 * @param {string} projectContent - contents of the project's own verification.md
 * @param {string} templateContent - contents of the shipped (current) template
 * @returns {{unfilled: boolean, matchedTemplate: string|null}} `matchedTemplate` is
 *   `'current'` when the project copy matches the live template, the `KNOWN_UNFILLED_DIGESTS`
 *   label of whichever prior template it matches instead, or `null` when the copy has been
 *   filled in and matches nothing known.
 */
// Shared with the CLI's template-missing fallback (D11), which needs the same digest match
// without a template to compare against first.
function normalizeVerificationContent(s) {
  return String(s).replace(/\r\n?/g, '\n').trim();
}

// @returns {string|null} the `KNOWN_UNFILLED_DIGESTS` label matching this (already-normalized)
// content, or `null` when it matches no known prior template.
function matchKnownUnfilledDigest(normalizedContent) {
  const digest = crypto.createHash('sha256').update(normalizedContent).digest('hex');
  for (const [label, knownDigest] of Object.entries(KNOWN_UNFILLED_DIGESTS)) {
    if (digest === knownDigest) return label;
  }
  return null;
}

function isVerificationUnfilled(projectContent, templateContent) {
  const normalizedProject = normalizeVerificationContent(projectContent);

  if (normalizedProject === normalizeVerificationContent(templateContent)) {
    return { unfilled: true, matchedTemplate: 'current' };
  }

  const matched = matchKnownUnfilledDigest(normalizedProject);
  if (matched) {
    return { unfilled: true, matchedTemplate: matched };
  }

  return { unfilled: false, matchedTemplate: null };
}

// ---------------------------------------------------------------------------
// missingVerificationSections — old-shape detection (D10)
// ---------------------------------------------------------------------------

// Current-shape sections a verification.md may lack, in file order (D10). Keyed by id;
// valued by the readout wording `/implement-trd` §3.6a and `/verify-build` §2 quote.
const VERIFICATION_SECTION_LABELS = {
  'resource-capacity': '§1a resource capacity (how many of each resource may exist at once)',
  'write-permission-column': "§1's `Loop may WRITE data?` column",
  'refresh-split': "§2's fast refresh / full deploy split",
  'coverage-floor': '§5a coverage floor',
  'never-unattended': '§5b never-unattended paths',
};

/**
 * Names, in file order, the current-shape sections a `verification.md` lacks (D10). Matching
 * is case-insensitive and structural — it looks at heading lines and table-header lines rather
 * than the whole document, so renumbering a heading (e.g. `## 1a.` -> `## 2.`) does not count
 * as missing, and a table cell that happens to mention "coverage floor" in prose does not
 * count as the section either.
 *
 * @param {string} content
 * @returns {string[]} ids from `VERIFICATION_SECTION_LABELS` the content lacks, in file order.
 */
function missingVerificationSections(content) {
  if (typeof content !== 'string') {
    throw new TypeError('missingVerificationSections: content must be a string');
  }
  const lines = maskFencedLines(content.replace(/\r\n?/g, '\n').split('\n'));

  const hasHeadingContaining = (needle) =>
    lines.some((line) => /^#{1,6}\s/.test(line) && line.toLowerCase().includes(needle));
  // Table rows only, as the doc comment above promises: the current template's own prose
  // names both columns ("Permitted values for **Loop may WRITE data?**", "a **fast refresh**
  // ... and a **full deploy**"), so an any-line match would call a file whose table lacks the
  // column complete merely because that prose survived.
  const hasTableRowContainingAll = (needles) =>
    lines.some((line) => {
      if (!line.trimStart().startsWith('|')) return false;
      const lower = line.toLowerCase();
      return needles.every((needle) => lower.includes(needle));
    });

  const missing = [];
  if (!hasHeadingContaining('resource capacity')) missing.push('resource-capacity');
  if (!hasTableRowContainingAll(['loop may write data?'])) missing.push('write-permission-column');
  if (!hasTableRowContainingAll(['fast refresh', 'full deploy'])) missing.push('refresh-split');
  if (!hasHeadingContaining('coverage floor')) missing.push('coverage-floor');
  if (!hasHeadingContaining('never unattended') && !hasHeadingContaining('never-unattended')) {
    missing.push('never-unattended');
  }
  return missing;
}

// ---------------------------------------------------------------------------
// readFullDeploy -- the full-deploy command in verification.md section 2 (SHIP D23)
// ---------------------------------------------------------------------------

/**
 * Reads the "Full deploy (end of run)" column of `verification.md` section 2 so `/ship-build`'s
 * `release` step never guesses a release command. With `env`, that environment's cell
 * (case-insensitive match on the first column). Without `env`, the command only when EXACTLY ONE
 * environment declares one -- two or more is ambiguous and returns none, never the first.
 *
 * A blank cell, a dash or `n/a` is "no command". A file with no such table (an older
 * `verification.md`) returns none; it never throws on content.
 *
 * @param {string} verificationText - the full contents of a `verification.md`
 * @param {string|null} [env] - the environment name, or null/undefined for "the only one"
 * @returns {{ command: string|null, env: string|null, reason: string|null }}
 *   `reason` is set exactly when `command` is null.
 * @example
 *   readFullDeploy(text, 'production') // { command: 'npm run deploy', env: 'production', reason: null }
 *   readFullDeploy(text, null)         // none with a reason when 0 or 2+ environments declare one
 */
function readFullDeploy(verificationText, env) {
  if (typeof verificationText !== 'string') {
    throw new TypeError('readFullDeploy: verificationText must be a string');
  }
  const none = (reason, name = null) => ({ command: null, env: name, reason });
  const clean = (h) => String(h ?? '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const lines = maskFencedLines(verificationText.replace(/\r\n?/g, '\n').split('\n'));
  const table = findTables(lines, 0, lines.length).find((t) =>
    t.headerCells.some((h) => clean(h).startsWith('full deploy')));
  if (!table) return none('verification.md has no section 2 table with a "Full deploy" column');

  const col = table.headerCells.findIndex((h) => clean(h).startsWith('full deploy'));
  const rows = table.dataRows.map((r) => {
    const name = String(r.cells[0] ?? '').replace(/\*\*|`/g, '').trim();
    const cell = String(r.cells[col] ?? '').replace(/`/g, '').trim();
    const declared = cell !== '' && !/^(?:[-\u2013\u2014]+|n\/a|none)$/i.test(cell);
    return { name, command: declared ? cell : null };
  }).filter((r) => r.name);

  if (env != null && String(env).trim() !== '') {
    const want = String(env).trim().toLowerCase();
    const row = rows.find((r) => r.name.toLowerCase() === want);
    if (!row) return none(`verification.md section 2 has no environment named "${env}"`, String(env));
    if (!row.command) return none(`environment "${row.name}" declares no full-deploy command`, row.name);
    return { command: row.command, env: row.name, reason: null };
  }

  const declared = rows.filter((r) => r.command);
  if (declared.length === 1) return { command: declared[0].command, env: declared[0].name, reason: null };
  if (declared.length === 0) return none('no environment in verification.md section 2 declares a full-deploy command');
  return none(`${declared.length} environments declare a full-deploy command (${declared.map((r) => r.name).join(', ')}); name one with env=`);
}

// ---------------------------------------------------------------------------
// Re-proof retry -- one re-run of only the criteria that were not met
// ---------------------------------------------------------------------------

/**
 * The ids a re-proof retry re-runs: every criterion whose status is anything but `met`
 * (not_met, not_verifiable, unbuilt). Pure; an unreadable state yields an empty set, and so
 * does a state already merged (it carries a top-level `retried` list): a re-proof gets at most
 * one retry, even when the command is re-entered after its merge.
 *
 * @example
 *   reproofRetrySet({ criteria: [{ id: 'A', status: 'met' }, { id: 'B', status: 'unbuilt' }] })
 *   // { retry: ['B'] }
 * @param {Object|null|undefined} state - parsed verification state
 * @returns {{retry: string[]}}
 */
function reproofRetrySet(state) {
  if (!state || !Array.isArray(state.criteria) || Array.isArray(state.retried)) return { retry: [] };
  return { retry: state.criteria.filter((c) => c && c.status !== 'met').map((c) => c.id) };
}

/**
 * Merges a retry run into the first run. Only the retried criteria are replaced by their
 * retry entry (flagged `retried: true`, met or not); the rest keep first-run order and values.
 * Outcome is `satisfied` when every criterion ends `met`, else the retry's outcome, else the
 * first's when the retry state is absent or unusable. Keeps the workflow's four keys plus a
 * top-level `retried` id list.
 *
 * @example
 *   mergeReproofRetry(first, second) // { iteration, criteria, gapsClosed, outcome, retried: ['B'] }
 * @param {Object} first - parsed first-run state
 * @param {Object|null|undefined} second - parsed retry state (may be missing)
 * @returns {Object}
 */
function mergeReproofRetry(first, second) {
  // Already merged (a re-entered command): merging again would shrink `retried` to the ids
  // still failing and drop the record of which criteria passed only on the retry.
  if (Array.isArray(first.retried)) return first;
  const retried = reproofRetrySet(first).retry;
  const retriedIds = new Set(retried);
  const retryById = new Map();
  if (second && Array.isArray(second.criteria)) {
    for (const c of second.criteria) if (c) retryById.set(c.id, c);
  }
  const criteria = (first.criteria || []).map((c) => {
    if (!c || !retriedIds.has(c.id)) return c;
    return { ...(retryById.get(c.id) || c), retried: true };
  });
  const allMet = criteria.length > 0 && criteria.every((c) => c && c.status === 'met');
  // The retry's own `satisfied` covers only the entries it returned; when the merged list is
  // not all met (an id missing from the retry), it must not be reported as satisfied.
  const retryOutcome = second && second.outcome !== 'satisfied' ? second.outcome : null;
  const outcome = allMet ? 'satisfied' : retryOutcome || first.outcome;
  return {
    iteration: first.iteration,
    criteria,
    gapsClosed: first.gapsClosed,
    outcome,
    retried,
  };
}

// ---------------------------------------------------------------------------
// readMinifiedEnvironments / preclassifyNotCheckable -- TRIAGE D10
// ---------------------------------------------------------------------------

/**
 * Names of the environments in `verification.md` section 1 that serve minified component names
 * (so the design-structure walk cannot match them): one named `production`, or whose row text
 * contains `production build`, `prod build` or `minified` (case-insensitive). The table is the
 * one whose first header cell is `Name`; the "Loop may WRITE data?" column is not keyed on, so an
 * older file still reads. No such table returns `[]`; it never throws on content.
 *
 * @param {string} verificationText - the full contents of a `verification.md`
 * @returns {string[]} environment names, as written (backticks and bold stripped)
 * @example
 *   readMinifiedEnvironments('| Name | URL |\n|---|---|\n| production | https://x |') // ['production']
 */
function readMinifiedEnvironments(verificationText) {
  if (typeof verificationText !== 'string') {
    throw new TypeError('readMinifiedEnvironments: verificationText must be a string');
  }
  const clean = (h) => String(h ?? '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
  const lines = maskFencedLines(verificationText.replace(/\r\n?/g, '\n').split('\n'));
  const table = findTables(lines, 0, lines.length).find((t) => clean(t.headerCells[0]).toLowerCase() === 'name');
  if (!table) return [];
  const names = [];
  for (const r of table.dataRows) {
    const name = clean(r.cells[0]);
    if (!name) continue;
    const text = r.cells.join(' ').toLowerCase();
    // The lookbehinds keep a negated form ("unminified", "non-minified", "non-production build",
    // "not minified", "non minified") from reading as the thing it negates.
    if (name.toLowerCase() === 'production' || /(?<![\w-])(?<!\b(?:not|non)\s+)(?:production build|prod build|minified)\b/.test(text)) names.push(name);
  }
  return names;
}

/**
 * Classifies, before Exercise, the design-structure criteria that cannot be checked: a row for a
 * parts board (empty `components`: the structure check does not run) or one resolved to a minified
 * environment. A row is a design-structure row when its derivation is `check:verify-design-structure`;
 * its board is the id after exactly one leading `ST-`, compared whole to `boards[].id`. An unknown
 * board is left alone.
 *
 * @param {{criteria: Array<{id: string, derivation?: string}>, boards: Array<{id: string, components?: string[]}>,
 *   environmentByCriterion: Object<string,string>, minifiedEnvironments: string[]}} input
 * @returns {Array<{id: string, status: 'not_verifiable', kind: 'not-checkable-here', cause: 'capability-absent',
 *   reason: string, preclassified: true}>}
 */
function preclassifyNotCheckable(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.criteria)) {
    throw new TypeError('preclassifyNotCheckable: input.criteria must be an array');
  }
  const boards = Array.isArray(input.boards) ? input.boards : [];
  const envs = input.environmentByCriterion && typeof input.environmentByCriterion === 'object' ? input.environmentByCriterion : {};
  const minified = new Set((Array.isArray(input.minifiedEnvironments) ? input.minifiedEnvironments : []).map((e) => String(e).toLowerCase()));
  const out = [];
  for (const c of input.criteria) {
    const m = /^check:([\w-]+)/.exec(String((c && c.derivation) || ''));
    if (!m || m[1] !== 'verify-design-structure' || typeof c.id !== 'string') continue;
    const boardId = c.id.replace(/^ST-/, '');
    const board = boards.find((b) => b && b.id === boardId);
    if (!board) continue;
    const entry = (reason) => ({
      id: c.id, status: 'not_verifiable', kind: 'not-checkable-here', cause: 'capability-absent', reason, preclassified: true,
    });
    if (!Array.isArray(board.components) || board.components.length === 0) {
      out.push(entry(`parts board ${board.id}: the structure check does not run`));
      continue;
    }
    const env = envs[c.id];
    if (typeof env === 'string' && minified.has(env.toLowerCase())) {
      out.push(entry(`environment ${env} serves minified component names, so the structure walk cannot match board ${board.id}`));
    }
  }
  return out;
}

/**
 * Records that a verification run did not happen, for state and report together.
 *
 * Writes `<stateDir>/verification-state.json` (the setup-failure state's shape plus `reason`)
 * and `<stateDir>/verification-report.md` rendered from the same `reason`, so the two cannot
 * disagree. When the state file on disk has `outcome: null` (an interrupted run), the state is
 * left untouched so the run stays resumable; the report is still written. A finished earlier
 * state is overwritten: readers of the file then fail toward re-proving.
 *
 * @example
 *   recordNotRun({ stateDir: '.trd-state/f', feature: 'f', reason: 'no definition produced',
 *                  prd: 'docs/TRD/f.md ## Intended Change', definition: '.trd-state/f/success-definition.md' })
 *   // => { outcome: 'not-run', reason: 'no definition produced', stateKept: false, ... }
 *
 * @returns {{outcome: string, reason: string, statePath: string, reportPath: string, stateKept: boolean}}
 */
function recordNotRun({
  stateDir,
  feature,
  reason,
  prd = '',
  definition = '',
}) {
  if (!stateDir || !feature || !reason)
    throw new Error('recordNotRun needs stateDir, feature and reason');
  const statePath = path.join(stateDir, 'verification-state.json');
  const reportPath = path.join(stateDir, 'verification-report.md');
  const prior = readTextOrEmpty(statePath);
  let interrupted = false;
  if (prior) {
    try {
      interrupted = JSON.parse(prior).outcome === null;
    } catch (e) {
      interrupted = false; // unparseable is not a resumable run; overwrite it
    }
  }
  const implementState = require('./implement-state'); // lazy, sibling of this file
  if (!interrupted) {
    implementState.save(statePath, {
      iteration: 0,
      criteria: [],
      gapsClosed: [],
      outcome: 'not-run',
      reason,
      causes: [],
      exercised: [],
    });
  }
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(
    reportPath,
    renderReport({
      feature,
      prd,
      definitionPath: definition,
      outcome: 'not-run',
      reason,
      criteria: [],
    }) + '\n',
  );
  return {
    outcome: 'not-run',
    reason,
    statePath,
    reportPath,
    stateKept: interrupted,
  };
}

/**
 * Reads the verification outcome from disk, so a close decision never trusts remembered state.
 * `fresh` is true only when the state file was written at or after BOTH the latest verification
 * run's `started_at` and the latest phase checkpoint's timestamp in implement.json. The checkpoint
 * floor is what catches a run that built new phases and then skipped the loop: the earlier run's
 * state file is newer than that run's own start, but older than the work built since. An
 * unreadable implement.json, no recorded run, or an unreadable state file makes it false.
 *
 * @returns {{present: boolean, outcome: *, reason: *, startedAt: ?string, fresh: boolean}}
 */
function readOutcome(stateDir) {
  const statePath = path.join(stateDir, 'verification-state.json');
  let state = null;
  let mtimeMs = null;
  try {
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    mtimeMs = fs.statSync(statePath).mtimeMs;
  } catch (e) {
    return {
      present: false,
      outcome: null,
      reason: null,
      startedAt: null,
      fresh: false,
    };
  }
  // The latest parseable timestamp among `values`, as [iso, ms]; [null, NaN] when none parses.
  const latest = (values) =>
    values.reduce(
      (best, v) => {
        const ms = typeof v === 'string' ? Date.parse(v) : NaN;
        return Number.isFinite(ms) && !(ms <= best[1]) ? [v, ms] : best;
      },
      [null, NaN],
    );
  let startedAt = null;
  let startMs = NaN;
  let checkpointMs = NaN;
  try {
    const impl = JSON.parse(
      fs.readFileSync(path.join(stateDir, 'implement.json'), 'utf8'),
    );
    const runs =
      (impl.functional_verification && impl.functional_verification.runs) || [];
    [startedAt, startMs] = latest(runs.map((r) => r && r.started_at));
    const checkpoints = Array.isArray(impl.checkpoints) ? impl.checkpoints : [];
    [, checkpointMs] = latest([
      ...checkpoints.map((c) => c && c.timestamp),
      impl.recovery && impl.recovery.last_checkpoint_timestamp,
      // The /implement-trd run's own start (§3.6): a run that builds nothing new and skips the
      // loop must not read an earlier run's state as its own.
      impl.run_started_at,
    ]);
  } catch (e) {
    startedAt = null;
    startMs = NaN;
  }
  return {
    present: true,
    outcome: state && state.outcome !== undefined ? state.outcome : null,
    reason: state && state.reason !== undefined ? state.reason : null,
    startedAt,
    fresh:
      Number.isFinite(startMs) &&
      mtimeMs >= startMs &&
      (!Number.isFinite(checkpointMs) || mtimeMs >= checkpointMs),
  };
}

module.exports = {
  recordNotRun,
  readOutcome,
  checkEvidence,
  decideNext,
  decideSetup,
  mustPassCoverage,
  offHostDeclarations,
  offHostDeclarationsFromFiles,
  lookupOffHostProofs,
  offHostProven,
  renderReport,
  recordNonBlockingFollowups,
  readDefinitionRows,
  applyTrackerGate,
  isEmbeddableImagePath,
  reportPublishPlan,
  readStopRule,
  decideFixRound,
  renderFixSummary,
  isVerificationUnfilled,
  missingVerificationSections,
  readCoverageFloor,
  readBlockingPolicy,
  recommendCoverageFloor,
  readNeverUnattended,
  readFullDeploy,
  readMinifiedEnvironments,
  preclassifyNotCheckable,
  reproofRetrySet,
  mergeReproofRetry,
  // Exported for custody.js's deploy link. Global flag: use String.prototype.match only,
  // never .test()/.exec(), whose lastIndex would carry between calls.
  BUILD_TOKEN,
  VERIFICATION_SECTION_LABELS,
  CAUSES,
  KINDS,
  KIND_BY_CAUSE,
  KIND_LABEL,
  kindOf,
  DEFAULT_CAP,
  COVERAGE_FLOOR,
  LOCATOR_SCAN_BYTES,
};

// ---------------------------------------------------------------------------
// CLI — the only way the loop workflow reaches this module (D3)
// ---------------------------------------------------------------------------
//
// Follows trd-parser.js's manual entry point shape (`:741`): a usage line on stderr and
// `process.exit(1)` on misuse.
//
// The JSON payload for every subcommand accepts three forms, so the caller (the judge agent,
// per §3.3a) is never forced to interpolate free-text `reason` strings into a shell-quoted
// argument -- a single apostrophe in an exerciser's claim ("couldn't start the server") would
// otherwise terminate the shell quote and break the command:
//
//   '<json>'          the JSON text itself, inline (kept working -- phase 1's tests use it)
//   --file <path>     read the JSON payload from a file (the judge already writes files, so
//                      it can write the payload first, then pass the path)
//   -                 read the JSON payload from stdin
//
//   node functional-verification.js check-evidence '<claims-json>' <sinceSec>
//   node functional-verification.js check-evidence --file <path> <sinceSec>
//   node functional-verification.js check-evidence --state-dir <dir> --file <path> <sinceSec>   (covers from <dir>'s live-evidence manifest)
//   node functional-verification.js check-evidence - <sinceSec>        (payload piped on stdin)
//   node functional-verification.js decide-next '<input-json>'
//   node functional-verification.js decide-next --file <path>
//   node functional-verification.js decide-next -
//   node functional-verification.js decide-setup '<input-json>'
//   node functional-verification.js decide-setup --file <path>
//   node functional-verification.js decide-setup -
//   node functional-verification.js render-report '<input-json>'
//   node functional-verification.js render-report --file <path>
//   node functional-verification.js render-report -
//   node functional-verification.js decide-fix-round '<input-json>'
//   node functional-verification.js decide-fix-round --file <path>
//   node functional-verification.js decide-fix-round -
//   node functional-verification.js render-fix-summary '<input-json>'
//   node functional-verification.js record-not-run --state-dir <dir> --feature <slug> --reason <text> [--prd <source line>] [--definition <path>]
//       (writes verification-state.json and verification-report.md; prints {outcome, reason, stateKept};
//        exit 1 for a missing required flag, writing nothing; a state file with outcome null is kept)
//   node functional-verification.js read-outcome --state-dir <dir>
//       (prints {present, outcome, reason, startedAt, fresh})
//   node functional-verification.js render-fix-summary --file <path>
//   node functional-verification.js render-fix-summary -
//   node functional-verification.js report-publish-plan --report <path> [--published-file <path>]
//       (reads the report itself; --published-file is a JSON array of the paths a fresh listing
//        returned; prints {batches, remove, rejected})
//   node functional-verification.js must-pass-coverage --trd <TRD path> --definition <definition path>
//       (reads both files itself — not a JSON payload; prints {criteria, uncovered, unknown,
//        evidenceOnly, classIssues, coreCriteria}: `criteria` also holds every `Board class: core` row,
//        `evidenceOnly` the `evidence-only` rows that are not must-pass)
//   node functional-verification.js off-host-proofs --trd <TRD path> --definition <definition path> [--covers <json file>] [--ids <id,id,...>] [--base <ref>]
//       (reads both files itself; prints {proofs, ignored}, one proof per declared CI job with a
//        status of green, red, pending, missing, dirty, baseline or error; each carries runId and
//        jobId; exit 1 for a missing flag, a --base starting with `-`, or an unreadable input)
//   node functional-verification.js off-host-proven --state-dir <dir>
//       (prints [{id, statement, workflow, job, runId, url, commit}] for criteria proven off host)
//   node functional-verification.js preclassify --file <payload> --verification <path> [--design-map <path> ...]
//       (payload {criteria, environmentByCriterion}; prints the preclassified entries; an unparseable
//        --design-map is skipped with a stderr line)
//   node functional-verification.js reproof-retry-set <statePath>
//       (prints {retry: [ids not met]}; {retry: []} when the file is missing or unparseable)
//   node functional-verification.js merge-reproof-retry --first <path> --second <path>
//       (writes the merged state to the --first path via implement-state.save; prints
//        {outcome, met, total, retried}; a --second older than --first is stale and ignored)

if (require.main === module) {
  const usage = () => {
    console.error(
      'Usage (JSON payload arg accepts inline JSON, `--file <path>`, or `-` for stdin):\n' +
        "  node functional-verification.js check-evidence [--state-dir <dir>] '<claims-json>'|--file <path>|- <sinceSec>\n" +
        "  node functional-verification.js decide-next '<input-json>'|--file <path>|-\n" +
        "  node functional-verification.js decide-setup '<input-json>'|--file <path>|-\n" +
        "  node functional-verification.js render-report '<input-json>'|--file <path>|-\n" +
        "  node functional-verification.js decide-fix-round '<input-json>'|--file <path>|-\n" +
        "  node functional-verification.js render-fix-summary '<input-json>'|--file <path>|-\n" +
        '  node functional-verification.js must-pass-coverage --trd <TRD path> --definition <definition path>\n' +
        '  node functional-verification.js off-host-proofs --trd <TRD path> --definition <definition path> [--covers <json file>] [--ids <id,id,...>] [--base <ref>]\n' +
        '  node functional-verification.js off-host-proven --state-dir <dir>\n' +
        '  node functional-verification.js record-nonblocking --state-dir <dir> (--payload <json> | --file <json file>)\n' +
        '  node functional-verification.js report-publish-plan --report <path> [--published-file <path>]\n' +
        '  node functional-verification.js check-verification-unfilled <projectPath> [templatePath]\n' +
        '  node functional-verification.js read-coverage-floor <projectPath>\n' +
        '  node functional-verification.js read-blocking-policy <projectPath> [--stack <stack.md>]\n' +
        '  node functional-verification.js verification-digest <verificationPath>\n' +
        '  node functional-verification.js preclassify --file <payload> --verification <path> [--design-map <path> ...]\n' +
        '  node functional-verification.js reproof-retry-set <statePath>\n' +
        '  node functional-verification.js merge-reproof-retry --first <path> --second <path>\n' +
        '  node functional-verification.js recommend-coverage-floor <trdStateDir>\n' +
        '  node functional-verification.js read-never-unattended <verificationPath>\n' +
        '  node functional-verification.js check-never-unattended <trdPath> <verificationPath>\n' +
        '  node functional-verification.js check-never-unattended --files <comma-separated> <verificationPath>'
    );
    process.exit(1);
  };

  // Reads a JSON file; null when absent or unparseable (callers decide whether that is fatal).
  function readJsonOrNull(filePath) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (e) {
      return null;
    }
  }

  // Resolves the JSON payload from the head of `rest`, whichever of the three forms it is,
  // and returns [jsonText|undefined, remainingArgs]. `jsonText` is undefined (not thrown) when
  // the form was well-formed but nothing was actually supplied, so callers can still run their
  // existing "was it provided" check and call usage() uniformly.
  function resolveJsonPayload(rest) {
    const [head, ...tail] = rest;
    if (head === '--file') {
      const [filePath, ...remaining] = tail;
      if (!filePath) return [undefined, remaining];
      return [fs.readFileSync(filePath, 'utf8'), remaining];
    }
    if (head === '-') {
      return [fs.readFileSync(0, 'utf8'), tail];
    }
    return [head, tail];
  }

  const [, , subcommand, ...rest] = process.argv;
  // `--name <value>` from `rest`; undefined when the flag is absent or has no value after it.
  const flag = (name) => {
    const i = rest.indexOf(name);
    const v = i === -1 ? undefined : rest[i + 1];
    return v === undefined || v.startsWith('--') ? undefined : v;
  };

  if (subcommand === 'check-evidence') {
    // `--state-dir <dir>` (verification-reuses-evidence AMEND-001): `covers` reaches the checker
    // ONLY from that feature's live-evidence manifest, matched by resolved artifact path. Any
    // `covers` in the claims payload is discarded, so no agent -- exerciser or Judge -- can
    // supply the hashes that decide whether old evidence is reused.
    let stateDir = null;
    const sd = rest.indexOf('--state-dir');
    if (sd !== -1) {
      stateDir = rest[sd + 1];
      rest.splice(sd, 2);
    }
    const [claimsJson, remaining] = resolveJsonPayload(rest);
    const [sinceSecArg] = remaining;
    const sinceSec = Number(sinceSecArg);
    if (!claimsJson || sinceSecArg === undefined || !Number.isFinite(sinceSec) || sinceSec <= 0) {
      // A non-numeric sinceSec would make every `mtimeSec > NaN` comparison false, silently
      // reporting every artifact as `stale`. Fail loudly instead of fabricating gaps.
      //
      // `<= 0` is the same guard against the strictly worse direction. `Number('')` is 0 and
      // finite, so an empty or zeroed sinceSec slipped past the finiteness check and made
      // every mtime since 1970 "strictly greater than" it — the staleness rule, the one part
      // of tier 1 that ties evidence to the code it claims to prove, silently passing an
      // artifact of any age. A real HEAD commit time is never zero or negative.
      usage();
    } else {
      const coversByArtifact = new Map(
        stateDir
          ? require('./live-evidence').read(stateDir).map((e) => [path.resolve(e.artifact), e.covers])
          : []
      );
      const claims = JSON.parse(claimsJson).map((claim) => {
        const { covers: _discarded, ...rest } = claim || {};
        const covers =
          typeof rest.artifact === 'string' ? coversByArtifact.get(path.resolve(rest.artifact)) : undefined;
        return covers ? { ...rest, covers } : rest;
      });
      console.log(JSON.stringify(checkEvidence(claims, sinceSec)));
    }
  } else if (subcommand === 'decide-next') {
    const [inputJson] = resolveJsonPayload(rest);
    if (!inputJson) {
      usage();
    } else {
      console.log(JSON.stringify(decideNext(JSON.parse(inputJson))));
    }
  } else if (subcommand === 'decide-setup') {
    const [inputJson] = resolveJsonPayload(rest);
    if (!inputJson) {
      usage();
    } else {
      console.log(JSON.stringify(decideSetup(JSON.parse(inputJson))));
    }
  } else if (subcommand === 'render-report') {
    const [inputJson] = resolveJsonPayload(rest);
    if (!inputJson) {
      usage();
    } else {
      console.log(renderReport(JSON.parse(inputJson)));
    }
  } else if (subcommand === 'record-not-run') {
    // Free text arrives as argv values, never through a shell-interpolated JSON string.
    const stateDir = flag('--state-dir');
    const feature = flag('--feature');
    const reason = flag('--reason');
    if (!stateDir || !feature || !reason) {
      usage();
    } else {
      const r = recordNotRun({
        stateDir,
        feature,
        reason,
        prd: flag('--prd') || '',
        definition: flag('--definition') || '',
      });
      console.log(JSON.stringify({ outcome: r.outcome, reason: r.reason, stateKept: r.stateKept }));
    }
  } else if (subcommand === 'read-outcome') {
    const stateDir = flag('--state-dir');
    if (!stateDir) {
      usage();
    } else {
      console.log(JSON.stringify(readOutcome(stateDir)));
    }
  } else if (subcommand === 'decide-fix-round') {
    const [inputJson] = resolveJsonPayload(rest);
    if (!inputJson) {
      usage();
    } else {
      console.log(JSON.stringify(decideFixRound(JSON.parse(inputJson))));
    }
  } else if (subcommand === 'render-fix-summary') {
    const [inputJson] = resolveJsonPayload(rest);
    if (!inputJson) {
      usage();
    } else {
      console.log(renderFixSummary(JSON.parse(inputJson)));
    }
  } else if (subcommand === 'must-pass-coverage') {
    // File paths, not a JSON payload (D6, D11): the command passes paths and never has to parse
    // the definition table in prose, so a dropped column cannot fail open.
    const trdPath = flag('--trd');
    const definitionPath = flag('--definition');
    if (!trdPath || !definitionPath) {
      usage();
    } else {
      console.log(JSON.stringify(mustPassCoverageFromFiles(trdPath, definitionPath)));
    }
  } else if (subcommand === 'off-host-proofs') {
    // Run fresh before every workflow dispatch (D11); the result is never reused. Exit 0 even
    // when gh is absent (each entry then reads `error`); exit 1 only for bad input.
    const trdPath = flag('--trd');
    const definitionPath = flag('--definition');
    // `flag` hides a value starting `--`; a single dash is caught here so a ref can never read as an option to git.
    const baseIdx = rest.indexOf('--base');
    const baseFlag = baseIdx === -1 ? null : rest[baseIdx + 1];
    if (!trdPath || !definitionPath || (baseIdx !== -1 && (!baseFlag || baseFlag.startsWith('-')))) {
      usage();
    } else {
      let decl;
      try {
        decl = offHostDeclarationsFromFiles(trdPath, definitionPath);
      } catch (err) {
        console.error(`off-host-proofs: cannot read the TRD or definition: ${err.message}`);
        process.exit(1);
      }
      const coversFile = flag('--covers');
      const covers = (coversFile && readJsonOrNull(coversFile)) || {};
      const idsFlag = flag('--ids');
      const only = idsFlag ? new Set(idsFlag.split(',').map((x) => x.trim()).filter(Boolean)) : null;
      const declared = only ? decl.declared.filter((d) => only.has(d.id)) : decl.declared;
      console.log(JSON.stringify({ proofs: lookupOffHostProofs({ declared, covers, trdPath, base: baseFlag }), ignored: decl.ignored }));
    }
  } else if (subcommand === 'record-nonblocking') {
    const stateDir = flag('--state-dir');
    // `--file` takes the JSON from a file: the entries carry Judge-written reasons, whose quotes
    // would break a single-quoted `--payload` on the command line.
    const payloadFile = flag('--file');
    const payload = payloadFile !== undefined ? undefined : flag('--payload');
    if (!stateDir || (payload === undefined && payloadFile === undefined)) {
      usage();
    } else {
      let list;
      try {
        list = JSON.parse(payloadFile !== undefined ? fs.readFileSync(payloadFile, 'utf8') : payload);
      } catch (err) {
        console.error(`record-nonblocking: ${payloadFile !== undefined ? `--file ${payloadFile}` : '--payload'} is not readable JSON: ${err.message}`);
        process.exit(1);
      }
      // An object (say, the whole workflow result instead of its `nonBlocking`) would otherwise
      // read as an empty list and print a clean `{"recorded":[]}` with every follow-up lost.
      if (!Array.isArray(list)) {
        console.error('record-nonblocking: the payload must be a JSON array of ids or {id, reason} entries (the result\'s `nonBlocking`)');
        process.exit(1);
      }
      console.log(JSON.stringify(recordNonBlockingFollowups(stateDir, list)));
    }
  } else if (subcommand === 'off-host-proven') {
    const stateDir = flag('--state-dir');
    if (!stateDir) usage();
    else console.log(JSON.stringify(offHostProven(stateDir)));
  } else if (subcommand === 'preclassify') {
    // Files read here, in code, as with must-pass-coverage. --design-map repeats, so collect
    // every occurrence (flag() returns only the first); each names a FILE.
    const payloadPath = flag('--file');
    const verificationPath = flag('--verification');
    if (!payloadPath || !verificationPath) {
      usage();
    } else {
      const payload = readJsonOrNull(payloadPath);
      if (!payload || !Array.isArray(payload.criteria)) {
        console.error(`preclassify: cannot read a payload with criteria from ${payloadPath}`);
        process.exit(1);
      }
      const boards = [];
      rest.forEach((arg, i) => {
        const p = arg === '--design-map' ? rest[i + 1] : undefined;
        if (!p || p.startsWith('--')) return;
        const map = readJsonOrNull(p);
        if (map && Array.isArray(map.boards)) boards.push(...map.boards);
        else console.error(`preclassify: skipping unparseable --design-map ${p}`);
      });
      let verificationText = '';
      try {
        verificationText = fs.readFileSync(verificationPath, 'utf8');
      } catch (err) {
        console.error(`preclassify: cannot read ${verificationPath}: ${err.message}`);
        process.exit(1);
      }
      console.log(JSON.stringify(preclassifyNotCheckable({
        criteria: payload.criteria,
        boards,
        environmentByCriterion: payload.environmentByCriterion || {},
        minifiedEnvironments: readMinifiedEnvironments(verificationText),
      })));
    }
  } else if (subcommand === 'report-publish-plan') {
    const reportPath = flag('--report');
    const publishedPath = flag('--published-file');
    // A `--published-file` named without a value must not read as "nothing published": that
    // would plan no removals and leave a withdrawn image up.
    if (rest.includes('--published-file') && !publishedPath) usage();
    let reportMarkdown;
    let published = [];
    try {
      if (reportPath) reportMarkdown = fs.readFileSync(reportPath, 'utf8');
      if (publishedPath) published = JSON.parse(fs.readFileSync(publishedPath, 'utf8'));
    } catch (err) {
      console.error(`report-publish-plan: ${err.message}`);
      process.exit(1);
    }
    if (!reportPath || !Array.isArray(published) || !published.every((p) => typeof p === 'string')) {
      usage();
    } else {
      const reportDir = path.dirname(reportPath);
      // Real paths on both sides: os.tmpdir() on macOS sits under a symlink, and a symlink under
      // evidence/ must not smuggle in a file from outside the report directory.
      const realDir = fs.realpathSync(reportDir);
      const resolveRef = (ref) => {
        let real;
        try {
          real = fs.realpathSync(path.join(reportDir, ref));
        } catch {
          return 'not on disk';
        }
        return real.startsWith(realDir + path.sep) ? 'ok' : 'resolves outside the report directory';
      };
      console.log(JSON.stringify(reportPublishPlan(reportMarkdown, { reportDir, published, resolveRef })));
    }
  } else if (subcommand === 'check-verification-unfilled') {
    // templatePath is optional (D11): a scaffolded project has no
    // `packages/core/templates/...` tree to pass, and §3.6a's call site would otherwise throw
    // on `readFileSync` there. Missing it degrades the check rather than crashing it.
    const [projectPath, templatePath] = rest;
    if (!projectPath) {
      usage();
    } else if (!fs.existsSync(projectPath)) {
      // Missing entirely is a distinct case from "present but unfilled" -- report it rather
      // than silently treating "no file" as either verdict. Unchanged shape (D11): there is no
      // project content to derive `missingSections` from.
      console.log(JSON.stringify({ unfilled: null, reason: 'missing', path: projectPath }));
    } else {
      const projectContent = fs.readFileSync(projectPath, 'utf8');
      const missingSections = missingVerificationSections(projectContent);
      // In a scaffolded project this module lives at `.claude/lib/`, and the one current copy
      // of the template there is the verification-setup skill's own `template.md` (a symlink
      // in the plugin, dereferenced by `cp -RL` at install and replaced on every --refresh).
      // Without this fallback the CURRENT unfilled template -- the commonest case in a fresh
      // project -- matches no prior-template digest and reports `template-missing` instead of
      // "never filled in".
      const skillTemplatePath = path.join(__dirname, '..', 'skills', 'verification-setup', 'template.md');
      const resolvedTemplatePath =
        templatePath && fs.existsSync(templatePath)
          ? templatePath
          : fs.existsSync(skillTemplatePath)
            ? skillTemplatePath
            : null;
      if (resolvedTemplatePath) {
        const templateContent = fs.readFileSync(resolvedTemplatePath, 'utf8');
        const result = isVerificationUnfilled(projectContent, templateContent);
        console.log(JSON.stringify({ ...result, missingSections }));
      } else {
        // No current template to compare against -- still check the prior-template digests
        // (D11), so a project holding an old, unfilled copy is still caught.
        const matched = matchKnownUnfilledDigest(normalizeVerificationContent(projectContent));
        if (matched) {
          console.log(JSON.stringify({ unfilled: true, matchedTemplate: matched, missingSections }));
        } else {
          console.log(
            JSON.stringify({
              unfilled: null,
              reason: 'template-missing',
              matchedTemplate: null,
              missingSections,
            })
          );
        }
      }
    }
  } else if (subcommand === 'verification-digest') {
    // Triage D9: sha256 of the normalised file; "" for an absent file, which never matches.
    const [digestPath] = rest;
    if (!digestPath) {
      usage();
    } else if (!fs.existsSync(digestPath)) {
      console.log(JSON.stringify({ digest: '' }));
    } else {
      const normalized = normalizeVerificationContent(fs.readFileSync(digestPath, 'utf8'));
      console.log(JSON.stringify({ digest: crypto.createHash('sha256').update(normalized).digest('hex') }));
    }
  } else if (subcommand === 'read-coverage-floor') {
    const [projectPath] = rest;
    if (!projectPath) {
      usage();
    } else if (!fs.existsSync(projectPath)) {
      console.log(JSON.stringify({ floor: null, status: 'absent', raw: null, reason: 'missing' }));
    } else {
      // A path that exists but cannot be read (a directory, no permission) reads as absent,
      // like a missing file, rather than throwing a stack trace.
      let content = null;
      try { content = fs.readFileSync(projectPath, 'utf8'); } catch { /* unreadable */ }
      console.log(JSON.stringify(
        content === null
          ? { floor: null, status: 'absent', raw: null, reason: 'unreadable' }
          : readCoverageFloor(content)
      ));
    }
  } else if (subcommand === 'read-blocking-policy') {
    const [projectPath] = rest;
    const sti = rest.indexOf('--stack');
    // `--stack` with no value reads as an empty stack.md (no tracker), never as "no --stack": a
    // dropped value must not let a must-pass waiver through unchecked.
    const stackPath = sti >= 0 ? rest[sti + 1] ?? '' : undefined;
    if (!projectPath) {
      usage();
    } else if (!fs.existsSync(projectPath)) {
      console.log(JSON.stringify({ policy: 'all', status: 'absent', raw: null, reason: 'missing' }));
    } else {
      // Exists but unreadable (a directory, no permission): the default, `all`, not a crash.
      let content = null;
      try { content = fs.readFileSync(projectPath, 'utf8'); } catch { /* unreadable */ }
      console.log(JSON.stringify(
        content === null
          ? { policy: 'all', status: 'absent', raw: null, reason: 'unreadable' }
          : stackPath === undefined
            ? readBlockingPolicy(content)
            : applyTrackerGate(readBlockingPolicy(content), readTextOrEmpty(stackPath))
      ));
    }
  } else if (subcommand === 'reproof-retry-set') {
    const [statePath] = rest;
    if (!statePath) {
      usage();
    } else {
      console.log(JSON.stringify(reproofRetrySet(readJsonOrNull(statePath))));
    }
  } else if (subcommand === 'merge-reproof-retry') {
    const fi = rest.indexOf('--first');
    const si = rest.indexOf('--second');
    const firstPath = fi >= 0 ? rest[fi + 1] : undefined;
    const secondPath = si >= 0 ? rest[si + 1] : undefined;
    if (!firstPath) {
      usage();
    } else {
      const first = readJsonOrNull(firstPath);
      if (!first || !Array.isArray(first.criteria)) {
        console.error(`merge-reproof-retry: --first state missing or unparseable: ${firstPath}`);
        process.exit(1);
      }
      // A missing/unparseable second state is not an error: first statuses and outcome stand.
      // Nor is a stale one: a retry state older than the first run's is left over from an
      // earlier re-proof (the retry dispatch died before writing its own), so it is ignored
      // rather than allowed to pass a criterion this re-proof never re-judged.
      let second = secondPath ? readJsonOrNull(secondPath) : null;
      if (second) {
        try {
          if (fs.statSync(secondPath).mtimeMs < fs.statSync(firstPath).mtimeMs) second = null;
        } catch (e) {
          second = null;
        }
      }
      const merged = mergeReproofRetry(first, second);
      require('./implement-state').save(firstPath, merged);
      console.log(
        JSON.stringify({
          outcome: merged.outcome,
          met: merged.criteria.filter((c) => c && c.status === 'met').length,
          total: merged.criteria.length,
          retried: merged.retried,
        })
      );
    }
  } else if (subcommand === 'recommend-coverage-floor') {
    const [trdStateDir] = rest;
    if (!trdStateDir) {
      usage();
    } else if (!fs.existsSync(trdStateDir)) {
      // Distinct from "a directory with no satisfied runs": a wrong path (or a wrong cwd)
      // must not read as "this project has no history", which recommends no floor at all.
      console.log(
        JSON.stringify({ ...recommendCoverageFloor([]), skipped: [], reason: 'missing', path: trdStateDir })
      );
    } else {
      let entries = [];
      try {
        entries = fs.readdirSync(trdStateDir, { withFileTypes: true });
      } catch (e) {
        entries = [];
      }
      const runs = [];
      const skipped = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const statePath = path.join(trdStateDir, entry.name, 'verification-state.json');
        if (!fs.existsSync(statePath)) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
          runs.push({
            feature: entry.name,
            outcome: parsed.outcome ?? null,
            criteria: Array.isArray(parsed.criteria) ? parsed.criteria : [],
          });
        } catch (e) {
          skipped.push(statePath);
        }
      }
      console.log(JSON.stringify({ ...recommendCoverageFloor(runs), skipped }));
    }
  } else if (subcommand === 'read-never-unattended') {
    const [verificationPath] = rest;
    if (!verificationPath) {
      usage();
    } else if (!fs.existsSync(verificationPath)) {
      console.log(JSON.stringify({ paths: [], status: 'absent', raw: null, reason: 'missing' }));
    } else {
      const content = fs.readFileSync(verificationPath, 'utf8');
      console.log(JSON.stringify(readNeverUnattended(content)));
    }
  } else if (subcommand === 'check-never-unattended') {
    // `--files <list>` stands in for the TRD path: match the given files (e.g. a sweep's
    // actual changed files) instead of a TRD's grounding. An empty list is valid -- nothing
    // can hit nothing, but the list's status is still reported.
    const filesForm = rest[0] === '--files';
    const trdPath = filesForm ? null : rest[0];
    const verificationPath = filesForm ? rest[2] : rest[1];
    if ((!filesForm && !trdPath) || !verificationPath) {
      usage();
    } else {
      let touches;
      if (filesForm) {
        touches = (rest[1] || '')
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean);
      } else {
        try {
          const trdMarkdown = fs.readFileSync(trdPath, 'utf8');
          const { tasks, grounding } = parseTrd(trdMarkdown, { path: trdPath });
          // A task with no grounding block, or one with no Touches, contributes nothing to
          // match -- so a TRD of such tasks would read "no hits" and pass the brake silently.
          // The brake cannot be evaluated for them: report invalid, naming each task.
          const ungrounded = tasks
            .filter((t) => !grounding[t.id] || !(grounding[t.id].touches || []).length)
            .map((t) => t.id);
          if (ungrounded.length > 0) {
            throw Object.assign(new Error(`no grounding Touches for: ${ungrounded.join(', ')}`), {
              ungrounded: true,
            });
          }
          // Every task's grounding `touches`, flattened, in grounding-block order -- the same
          // source `/plan --implement`'s brake reads (D: "gather touched files in code, never
          // have the model do either").
          touches = Object.values(grounding).flatMap((g) => g.touches || []);
        } catch (err) {
          // A TRD that cannot be read yields no touches to check, so the brake cannot be
          // evaluated -- report it as `invalid` (which stops the chain), never a stack trace
          // the caller has no instruction for.
          console.log(
            JSON.stringify({
              hits: [],
              status: 'invalid',
              raw: err.ungrounded ? err.message : `cannot read TRD ${trdPath}: ${err.message}`,
              touches: [],
            })
          );
          process.exitCode = 1;
        }
      }

      if (touches !== undefined) {
        if (!fs.existsSync(verificationPath)) {
          console.log(JSON.stringify({ hits: [], status: 'absent', raw: null, touches }));
        } else {
          const verificationContent = fs.readFileSync(verificationPath, 'utf8');
          const { paths, status, raw } = readNeverUnattended(verificationContent);
          const hits = matchNeverUnattended(touches, paths);
          console.log(JSON.stringify({ hits, status, raw, touches }));
        }
      }
    }
  } else {
    usage();
  }
}
