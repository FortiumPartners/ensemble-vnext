'use strict';

// VCON-B009: both command surfaces (implement-trd.md, verify-build.md, each with its
// .claude/ mirror) learn lanes/refresh/full-run derivation and insufficient-coverage, AND
// the --verify default flip. This suite asserts on the PROSE those two files carry, because
// the derivation itself is executed by a model reading these files, not by code (D5, D15;
// see docs/TRD/verification-convergence.md's "Could Not Verify": "Lane resolution is done by
// a model reading two tables (§8.1a)").
//
// Split (post-review, VCON-B009 ordering fix): §3.6a runs BEFORE any success-definition
// criteria exist (the derive agent it depends on is dispatched in the background at §3.6 and
// is not read until Step 8), so it resolves ENVIRONMENTS only. The per-criterion three-way
// bucket and the lane/refresh/full-run derivation that reads §1a/§2 both need `criteria` to
// exist, so they moved to §8.1a — the first point after §8.1 where criteria are actually
// resolved, and one both the fresh-run path and the `--resume` path (§8.2) reach.
//
// These are documentation-level assertions, same standing as
// test/integration/tests/runtime-integrity.test.sh's — they prove the command TELLS the
// model what to do, not that a given run obeyed.

const fs = require('fs');
const path = require('path');
const { commandText, commandFiles, contractText, contractFiles } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');

const CORE_IMPLEMENT = path.join(REPO, 'packages/core/commands/implement-trd.md');
const CLAUDE_IMPLEMENT = path.join(REPO, '.claude/commands/implement-trd.md');
const CORE_VERIFY_BUILD = path.join(REPO, 'packages/core/commands/verify-build.md');
const CLAUDE_VERIFY_BUILD = path.join(REPO, '.claude/commands/verify-build.md');
const CORE_PROCESS_TEMPLATE = path.join(REPO, 'packages/core/templates/process.md.template');
const CLAUDE_PROCESS = path.join(REPO, '.claude/rules/process.md');
const CORE_AMEND = path.join(REPO, 'packages/core/commands/amend.md');
const CLAUDE_AMEND = path.join(REPO, '.claude/commands/amend.md');
const CORE_PLAN = path.join(REPO, 'packages/core/commands/plan.md');
const CLAUDE_PLAN = path.join(REPO, '.claude/commands/plan.md');
const CORE_TASK = path.join(REPO, 'packages/core/commands/task.md');
const CLAUDE_TASK = path.join(REPO, '.claude/commands/task.md');

const CORE_TRD_AUTHORING = path.join(REPO, 'packages/core/contracts/trd-authoring.md');
const FULL_TRD_AUTHORING = path.join(REPO, 'packages/full/contracts/trd-authoring.md');

const read = (p) => fs.readFileSync(p, 'utf8');
// Prose wraps at ~80 columns, so a phrase that reads as one sentence to a human can straddle
// a line break in the source. Flatten before matching a multi-word phrase so a cosmetic
// rewrap never fails this suite for a reason that has nothing to do with content.
const flat = (s) => s.replace(/\s+/g, ' ');

// A command's text includes its step files; byte-identity is compared file by file.
const implementText = (tree) => commandText('implement-trd', { tree });
const bodies = (name, tree) => commandFiles(name, { tree }).map(read);
// For path tables that mix implement-trd with files read as they are.
const readText = (p) => {
  if (p === CORE_IMPLEMENT) return implementText();
  if (p === CORE_VERIFY_BUILD) return commandText('verify-build');
  if (p === CLAUDE_VERIFY_BUILD) return commandText('verify-build', { tree: 'claude' });
  return p === CLAUDE_IMPLEMENT ? implementText('claude') : read(p);
};

// ---------------------------------------------------------------------------
// Mirror parity — catches forgetting to `cp` the .claude/ copy (repo_rules).
// ---------------------------------------------------------------------------

describe('packages/core <-> .claude mirror parity', () => {
  test('implement-trd.md is byte-identical to its mirror', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
  });

  test('verify-build.md is byte-identical to its mirror', () => {
    expect(bodies('verify-build', 'claude')).toEqual(bodies('verify-build'));
  });

  test('amend.md is byte-identical to its mirror', () => {
    expect(read(CLAUDE_AMEND)).toBe(read(CORE_AMEND));
  });

  test('plan.md is byte-identical to its mirror', () => {
    expect(read(CLAUDE_PLAN)).toBe(read(CORE_PLAN));
  });

  test('task.md is byte-identical to its mirror', () => {
    expect(read(CLAUDE_TASK)).toBe(read(CORE_TASK));
  });
});

// ---------------------------------------------------------------------------
// FIX-003 (never-unattended-paths TRD): plan.md Step 7 calls the checker instead of having
// the model gather touches and read the never-unattended list from verification.md by hand.
// ---------------------------------------------------------------------------

describe('plan.md Step 7 uses check-never-unattended instead of gathering touches by hand', () => {
  const step7 = () =>
    read(CORE_PLAN).split('## Step 7: Implement, or stop')[1].split('---')[0];

  test('calls the check-never-unattended subcommand', () => {
    expect(step7()).toMatch(/check-never-unattended docs\/TRD\/<slug>\.md \.claude\/rules\/verification\.md/);
  });

  test('passes hits as neverUnattendedHit, not a hand-rolled matchNeverUnattended call', () => {
    expect(step7()).toMatch(/hits.*as `neverUnattendedHit`|Pass `hits` as `neverUnattendedHit`/i);
  });

  test("status: 'invalid' stops the chain and names the unreadable raw line", () => {
    expect(step7()).toMatch(/status: 'invalid'/);
    expect(flat(step7())).toMatch(/stop here; do not chain into `\/implement-trd`/);
    expect(step7()).toMatch(/`raw`/);
  });

  test("status: 'absent' adds one readout line pointing at /verification-setup", () => {
    expect(step7()).toMatch(/status: 'absent'/);
    expect(step7()).toMatch(/\/verification-setup/);
  });

  test('with no core TRD it reads §5b alone and passes an empty neverUnattendedHit', () => {
    expect(flat(step7())).toMatch(/Read §5b on its own instead, so an unreadable list still stops the run/);
    expect(flat(step7())).toMatch(/Pass its `status` as `neverUnattendedStatus` and `"neverUnattendedHit": \[\]`/);
    expect(flat(step7())).toMatch(/`invalid` stops here exactly as described below/);
  });

  test('plan() refuses to chain on invalid, so the stop does not rest on prose alone', () => {
    expect(flat(step7())).toMatch(/`plan\(\)` itself refuses to chain on `'invalid'`/);
  });

  test('describes the list as living in verification.md §5b', () => {
    expect(read(CORE_PLAN)).toMatch(/verification\.md`?\s*§5b|§5b/);
  });
});

// ---------------------------------------------------------------------------
// CLOSE-B003 (docs/TRD/feature-close-out.md D13, §3.5): /implement-trd and /amend refuse a
// closed feature. Both guards sit at the point CLOSE-B003's grounding names -- before the
// pointer write / branch switch / --reset-state deletion for /implement-trd, before Step 1
// for /amend -- and both spell out how to reopen.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The lane / refresh / full-run derivation (§8.1a) -- moved out of §3.6a because no
// criterion exists at §3.6a's point in the run.
// ---------------------------------------------------------------------------

describe('implement-trd.md §8.1a derives exerciseLanes/refreshCommand/fullRunCommand', () => {
  const src = () => implementText();

  test('reads §1a for capacity and nothing else', () => {
    expect(src()).toMatch(/§1a/);
    expect(src()).toMatch(/capacity comes from §1a's counts and from nothing else/i);
  });

  test('a count of 0 (or a §1 "must not be touched" environment) contributes no lane', () => {
    expect(src()).toMatch(/no lane at all/i);
    expect(src()).toMatch(/must not be touched/i);
  });

  test('an environment with no §1a row resolves to a lane of concurrency 1', () => {
    expect(src()).toMatch(/no row in §1a.*count.*`1`|implied count of `1`/is);
  });

  test('a blank create\\/destroy cell yields createCommand: ""', () => {
    expect(src()).toMatch(/createCommand: ""/);
  });

  test('the remainder lane (resource: null) is sized by its own criterion count and omitted when empty', () => {
    expect(src()).toMatch(/resource: null/);
    expect(src()).toMatch(/own criterion count/i);
    expect(flat(src())).toMatch(/[Oo]mit(ted)? the remainder lane entirely when no criterion falls into it/i);
  });

  test('records, per criterion, which environment and which lane it resolved to', () => {
    expect(src()).toMatch(/per criterion.*(which environment|environment.*lane)/is);
  });

  test('reads matchedTemplate and missingSections, the fields check-verification-unfilled emits (VSET-B003, D10)', () => {
    const text = src();
    expect(text).toMatch(/matchedTemplate/);
    expect(text).toMatch(/missingSections/);
  });
});

// ---------------------------------------------------------------------------
// Coverage floor (VSET-B003, D7/D9): §8.1a reads it through a real CLI subcommand and
// branches on a status value that subcommand actually returns.
// ---------------------------------------------------------------------------

describe('implement-trd.md §8.1a reads the coverage floor through read-coverage-floor', () => {
  const section81a = () => implementText()
    .split('### 8.1a Resolve criteria to environments and lanes')[1]
    .split('### 8.3 Assemble the remaining args and dispatch')[0];

  test('§8.1a runs read-coverage-floor and derives coverageFloor', () => {
    expect(section81a()).toMatch(/read-coverage-floor/);
    expect(section81a()).toMatch(/coverageFloor/);
  });

  test("§8.1a branches on status: 'invalid', a value readCoverageFloor returns", () => {
    expect(section81a()).toMatch(/status: 'invalid'/);
  });
});

describe('verify-build.md points at §3.6a for environments and §8.1a for lanes, not one pointer for both', () => {
  const src = () => commandText('verify-build');

  test('step 2 (environment preflight) still points at §3.6a as identical', () => {
    expect(src()).toMatch(/Identical to `\/implement-trd` §3\.6a/);
  });

  test('step 2 no longer claims to also derive lanes/refresh/full-run', () => {
    const step2 = src().split('### 2. Preflight the environment')[1].split('### 3.')[0];
    expect(step2).not.toMatch(/exerciseLanes|refreshCommand|fullRunCommand/);
  });

  test('a later step points at §8.1a and names lanes/refresh/full-run and the digest line', () => {
    expect(src()).toMatch(/Identical to `\/implement-trd` §8\.1a/);
    expect(src()).toMatch(/exerciseLanes/);
    expect(src()).toMatch(/refreshCommand/);
    expect(src()).toMatch(/fullRunCommand/);
  });
});

// ---------------------------------------------------------------------------
// Ordering: §8.1a sits after criteria are resolved (§8.1) and before dispatch (§8.3);
// §3.6a no longer does per-criterion work; §8.2 (the --resume path) runs §8.1a too.
// ---------------------------------------------------------------------------

describe('§8.1a is positioned correctly and §3.6a is environment-only', () => {
  const src = () => implementText();

  test('§8.1a appears after §8.1 and before §8.3', () => {
    const text = src();
    const i81 = text.indexOf('### 8.1 Resolve the definition');
    const i81a = text.indexOf('### 8.1a Resolve criteria to environments and lanes');
    const i83 = text.indexOf('### 8.3 Assemble the remaining args and dispatch');
    expect(i81).toBeGreaterThan(-1);
    expect(i81a).toBeGreaterThan(-1);
    expect(i83).toBeGreaterThan(-1);
    expect(i81a).toBeGreaterThan(i81);
    expect(i83).toBeGreaterThan(i81a);
  });

  test('§8.2 (the --resume composition) names §8.1a', () => {
    const text = src();
    const section82 = text
      .split('### 8.2 The `--resume` composition')[1]
      .split('### 8.1a Resolve criteria to environments and lanes')[0];
    expect(section82).toMatch(/§8\.1a/);
  });

  test('§3.6a contains no per-criterion three-way bucket and no lane derivation', () => {
    const text = src();
    const section36a = text
      .split('### 3.6a Preflight the environment')[1]
      .split('## Step 4:')[0];
    // §3.6a legitimately NAMES the three field names once, pointing readers at §8.1a for the
    // derivation -- what it must not contain is the derivation itself: the remainder lane,
    // the pool/queue rule, or an assignment of any of the three.
    expect(section36a).not.toMatch(/remainder lane/i);
    expect(section36a).not.toMatch(/pool.*lane.*concurrency|queue.*lane.*concurrency/is);
    expect(section36a).not.toMatch(/no lane at all/i);
    expect(section36a).not.toMatch(/createCommand: ""/);
  });
});

// ---------------------------------------------------------------------------
// Both dispatch blocks: 22 fields, same order.
// ---------------------------------------------------------------------------

function extractDispatchFields(source) {
  const match = source.match(/Workflow\(\{ name: "verify-functional", args: \{([\s\S]*?)\} \}\)/);
  if (!match) return null;
  return match[1]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => l.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*[,:]/))
    .filter(Boolean)
    .map((m) => m[1]);
}

describe('both dispatch blocks carry the same 35 fields in the same order (VSET-B002/B003, D8; VPRE-B005 setupTargets)', () => {
  test('implement-trd.md §8.3 lists 35 fields ending in checks/checkComments/pagesDir/mustPassIds/mustPassUncovered/verificationDigest/preclassified/offHostProofs/blocking/blockingNote, with setupTargets after coverageFloor', () => {
    const fields = extractDispatchFields(implementText());
    expect(fields).not.toBeNull();
    expect(fields).toHaveLength(35);
    expect(fields.slice(fields.indexOf('criteria'), fields.indexOf('criteria') + 5)).toEqual(['criteria', 'contractDir', 'notesPath', 'stackHintPaths', 'rulingsPath']);
    expect(fields).not.toContain('contract');
    expect(fields).not.toContain('notes');
    expect(fields).not.toContain('stackHints');
    expect(fields.indexOf('criterionCovers')).toBe(fields.indexOf('liveEvidence') + 1);
    expect(fields.indexOf('setupTargets')).toBe(fields.indexOf('coverageFloor') + 1);
    expect(fields.slice(-12)).toEqual(['checks', 'checkComments', 'pagesDir', 'mustPassIds', 'mustPassUncovered', 'evidenceOnlyIds', 'coreMustPassIds', 'verificationDigest', 'preclassified', 'offHostProofs', 'blocking', 'blockingNote']);
  });

  test('implement-trd.md §8.3 names the derive-criteria command, the sweep-file {} and the failure fallback (REGR-B006)', () => {
    const t = flat(implementText());
    expect(t).toContain('node .claude/lib/live-evidence.js derive-criteria --state-dir <state-dir> --trd <trd> --definition <state-dir>/success-definition.md');
    expect(t).toMatch(/A non-zero exit passes `\{\}` and is one ISSUES line, never STUCK/);
    expect(t).toMatch(/criterionCovers, +\/\/ `node \.claude\/lib\/live-evidence\.js derive-criteria`.*?\{\} for a sweep file/);
  });

  test('implement-trd.md §8.3 runs off-host-proofs before the dispatch, on the fresh and --resume paths (OHP-B003, D11)', () => {
    const t = flat(implementText());
    const call = t.indexOf('functional-verification.js off-host-proofs --trd <trd>');
    expect(call).toBeGreaterThan(t.indexOf('derive-criteria --state-dir'));
    expect(call).toBeLessThan(t.indexOf('Workflow({ name: "verify-functional"'));
    expect(t).toMatch(/--covers <state-dir>\/criterion-covers\.json/);
    expect(t).toMatch(/fresh before every dispatch and never reuse an earlier output/);
    expect(t).toMatch(/on the fresh path and on the §8\.2 `--resume` path alike/);
    expect(t).toMatch(/Put each `ignored` entry .*in ISSUES/);
    expect(t).toMatch(/A non-zero exit passes `\[\]` and is one ISSUES line, never STUCK/);
  });

  test('verify-build.md Step 4 runs off-host-proofs fresh before every dispatch (OHP-B003, D11)', () => {
    const t = flat(commandText('verify-build'));
    expect(t).toMatch(/`offHostProofs` is looked up \*\*fresh before every dispatch\*\*/);
    expect(t).toMatch(/each fix round's step 4/);
    expect(t).toMatch(/Under `--criteria` the call is restricted with `--ids <the named ids>`/);
    expect(t).toMatch(/the retry recomputes it with `--ids <retry set>`/);
    expect(t).toMatch(/A sweep file has no TRD: pass `\[\]`/);
    expect(t).toMatch(/`offHostProofs` is recomputed with `--ids <retry set>`/);
  });

  test('verify-build.md §4 lists the identical 35 fields in the identical order', () => {
    const implFields = extractDispatchFields(implementText());
    const vbFields = extractDispatchFields(commandText('verify-build'));
    expect(vbFields).toEqual(implFields);
  });

  test('verify-build.md §4 intro says 35 fields, not 34, 32, 31, 30, 29, 28, 26, 25, 23, 22, 21 or 18', () => {
    expect(commandText('verify-build')).toMatch(/All 35 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 34 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 30 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 29 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 28 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 26 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 25 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 23 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 22 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 21 fields/);
    expect(commandText('verify-build')).not.toMatch(/All 18 fields/);
  });
});

// ---------------------------------------------------------------------------
// §8.1b (verification-artifacts TRD §3.5): the check-criteria step, its position, and
// what it must and must not touch on either side.
// ---------------------------------------------------------------------------

describe('implement-trd.md §8.1b appends check criteria in the right place, doing the right things', () => {
  const src = () => implementText();

  test('§8.1b sits after §8.1 and before §8.2 and §8.1a', () => {
    const text = src();
    const i81 = text.indexOf('### 8.1 Resolve the definition');
    const i81b = text.indexOf('### 8.1b Append the check criteria');
    const i82 = text.indexOf('### 8.2 The `--resume` composition');
    const i81a = text.indexOf('### 8.1a Resolve criteria to environments and lanes');
    expect(i81).toBeGreaterThan(-1);
    expect(i81b).toBeGreaterThan(-1);
    expect(i82).toBeGreaterThan(-1);
    expect(i81a).toBeGreaterThan(-1);
    expect(i81b).toBeGreaterThan(i81);
    expect(i82).toBeGreaterThan(i81b);
    expect(i81a).toBeGreaterThan(i81b);
  });

  test('§8.1b reads the section, selects with defaults, and honours a stated reason', () => {
    const text = src();
    const section = text
      .split('### 8.1b Append the check criteria')[1]
      .split('### 8.2 The `--resume` composition')[0];
    expect(section).toMatch(/## Verification Artifacts/);
    expect(section).toMatch(/Omitted:|None apply/);
    expect(section).toMatch(/DECISIONS/);
    expect(section).toMatch(/SKILL\.md/);
    expect(section).toMatch(/packages\/skills\//);
  });

  test('§8.1b regenerates check: rows and leaves derived rows untouched', () => {
    const text = src();
    const section = text
      .split('### 8.1b Append the check criteria')[1]
      .split('### 8.2 The `--resume` composition')[0];
    expect(section).toMatch(/verbatim/);
    expect(flat(section)).toMatch(/Tier 1.*Parts|Parts.*Tier 1/i);
  });

  test('§8.1b reads page comments via a deferred ArtifactComments tool, never STUCK on failure', () => {
    const text = src();
    const section = text
      .split('### 8.1b Append the check criteria')[1]
      .split('### 8.2 The `--resume` composition')[0];
    expect(section).toMatch(/ArtifactComments/);
    expect(section).toMatch(/deferred tool/);
    expect(section).toMatch(/checkComments: \[\]/);
    expect(flat(section)).toMatch(/never STUCK/);
  });

  test('§8.2 names §8.1b and filters resume.criteria (unknown IDs, commented criteria)', () => {
    const text = src();
    const section82 = text
      .split('### 8.2 The `--resume` composition')[1]
      .split('### 8.1a Resolve criteria to environments and lanes')[0];
    expect(section82).toMatch(/§8\.1b/);
    expect(flat(section82)).toMatch(/remove from (its|`resume\.criteria`).*(entry|criteria).*not present|not.*regenerated definition/i);
    expect(section82).toMatch(/owner comment/);
  });

  test("§8.1's two not-run exits still continue to Step 9 and do not name §8.1b", () => {
    const text = src();
    const section81 = text
      .split('### 8.1 Resolve the definition')[1]
      .split('### 8.1b Append the check criteria')[0];
    const noSourceExit = section81.split('Skip the rest of this step')[1] || '';
    expect(section81).toMatch(/continue to Step 9/);
    expect(section81).not.toMatch(/§8\.1b/);
  });

  test("Step 8's opening sentence scopes TRD reads to §8.1b (verification-artifacts TRD §3.5)", () => {
    const text = src();
    const step8 = flat(text.split('## Step 8: Functional Verification')[1].split('### 8.1 ')[0]);
    expect(step8).toMatch(/reads the TRD only at §8\.1b/);
    expect(step8).toMatch(/never mutates it/);
    expect(step8).toMatch(/never calls `Agent\(` directly/);
    expect(step8).not.toMatch(/never reads or mutates the TRD/);
  });

  test('§8.4 carries `pages` from the workflow return', () => {
    expect(src()).toMatch(/pages(, setup)?(, nonBlocking)?\s*\}/);
    expect(flat(src())).toMatch(/Carry `pages`/);
  });

  test('§9 STATE names each selected check and any TRD-omitted check with its reason', () => {
    expect(flat(src())).toMatch(/for each selected check.*verdict counts/i);
    expect(flat(src())).toMatch(/omitted an applicable check.*reason/i);
  });

  test('§9.0a asks the resolver per check skill, publishes each check page on publish: on and stores the URL under the skill name', () => {
    const section = flat(src().split('### 9.0a')[1].split('### 9.1')[0]);
    expect(section).toMatch(/publish each selected check's page/);
    expect(section).toContain('artifacts.js publish --kind <skill>');
    expect(section).toContain('artifacts.js publish --kind verification-report');
    expect(section).toMatch(/`--url ""`/);
    expect(section).toMatch(/--no-verify/);
    expect(section).toMatch(/files:/);
    expect(section).toMatch(/ALWAYS record each page that is on disk/);
    expect(section).toContain('--kind <skill> --path <pagesDir>/<skill>/index.html');
  });
});

describe('verify-build.md 3b points at §8.1b, 3c at §8.1a', () => {
  const src = () => commandText('verify-build');

  test('step 3b is "Identical to /implement-trd §8.1b"', () => {
    expect(src()).toMatch(/### 3b\. .*\n\n\*\*Identical to `\/implement-trd` §8\.1b/);
  });

  test('the lane-resolution step is renumbered 3c and still names §8.1a', () => {
    expect(src()).toMatch(/### 3c\. Resolve criteria to environments and lanes/);
    expect(src()).not.toMatch(/### 3b\. Resolve criteria to environments and lanes/);
    const section = src().split('### 3c.')[1].split('### 4.')[0];
    expect(section).toMatch(/Identical to `\/implement-trd` §8\.1a/);
  });

  test('step 3\'s input list resolves lanes at 3c, not 3b', () => {
    const step3 = src().split('### 3. Read the inputs from disk')[1].split('### 3a.')[0];
    expect(step3).toMatch(/resolved at step 3c/);
    expect(step3).toMatch(/checks.*checkComments.*pagesDir.*step 3b/is);
  });

  test('§4 comments point exerciseLanes/refreshCommand/fullRunCommand at step 3c', () => {
    expect(src()).toMatch(/step 3c here/);
    expect(src()).not.toMatch(/step 3b here\).*verification\.md §1a/s);
  });

  test('the artifact-link section publishes pages too', () => {
    const section = flat(src().split('### Artifact link')[1]);
    expect(section).toMatch(/publish each selected check's page/);
    expect(section).toMatch(/identical to `\/implement-trd` §9\.0a/i);
  });
});

describe("command-completion.md's artifacts.json keys sentence names the check-skill keys", () => {
  test('packages/core contract names one key per verification-check skill', () => {
    expect(read(path.join(REPO, 'packages/core/contracts/command-completion.md')))
      .toMatch(/one key per verification-check skill/);
  });

  test('.claude/contracts/command-completion.md matches it identically', () => {
    expect(read(path.join(REPO, '.claude/contracts/command-completion.md'))).toBe(
      read(path.join(REPO, 'packages/core/contracts/command-completion.md'))
    );
  });
});

describe('command-completion.md Artifact links rule names the manifest helper (FIX-005)', () => {
  const copies = {
    'packages/core contract': 'packages/core/contracts/command-completion.md',
    '.claude/contracts': '.claude/contracts/command-completion.md',
  };
  describe.each(Object.entries(copies))('%s', (_label, rel) => {
    const text = () => flat(read(path.join(REPO, rel)));

    test('names artifacts.js as the one helper (record|get|read)', () => {
      expect(text()).toMatch(/the one lib helper, `node \.claude\/lib\/artifacts\.js record\|get\|read`/);
    });

    test('says no command writes the JSON by hand', () => {
      expect(text()).toMatch(/no command writes the JSON by hand/);
    });

    test('states the {path, url, updated_at, command} entry shape', () => {
      expect(text()).toMatch(/\{path, url, updated_at, command\}/);
    });

    test('states "version": 2', () => {
      expect(text()).toMatch(/"version": 2/);
    });

    test('with publishing off, still records the path and leaves url empty', () => {
      expect(text()).toMatch(/With publishing off, still `record` the path and leave `url` empty/);
    });
  });
});

// ---------------------------------------------------------------------------
// §8.4 carries coverage + finalRun; ISSUES gets a failed full run.
// ---------------------------------------------------------------------------

describe('§8.4 / Step 9 readout carries coverage and finalRun', () => {
  const src = () => implementText();

  test('the Workflow return type carries coverage and finalRun', () => {
    expect(src()).toMatch(/coverage.*finalRun|finalRun.*coverage/s);
  });

  test('a failed final full run appears under ISSUES', () => {
    // "ISSUES" also names the readout section in the format legend above the template
    // itself, so take the LAST occurrence -- the actual template block -- not the first.
    const occurrences = src().split('### 9.0a')[0].split('ISSUES');
    const issuesSection = occurrences[occurrences.length - 1] || '';
    expect(flat(issuesSection)).toMatch(/final.*full.*run|full.*environment.*run/i);
  });
});

// ---------------------------------------------------------------------------
// insufficient-coverage is plumbed through every consumer named in the task.
// ---------------------------------------------------------------------------

describe('must-pass-unproven is a sixth terminal outcome everywhere it is enumerated (VMP-B005)', () => {
  test('implement-trd.md §3.6 terminality list names all six, still gated on non-null', () => {
    const src = implementText();
    expect(src).toMatch(/`satisfied`,\s*\n?`?unbuilt`,\s*\n?`?stalled`,\s*\n?`?stuck`,\s*\n?`?insufficient-coverage`,\s*\n?`?must-pass-unproven`/);
    expect(src).toMatch(/[Rr]ead `outcome` and nothing else/);
    expect(src).toMatch(/A non-null `outcome`/);
  });

  test('implement-trd.md §9 renders insufficient-coverage as a sentence, not a glyph', () => {
    expect(implementText()).toMatch(/insufficient-coverage/);
  });

  test('verify-build.md §5 outcome list names all six', () => {
    const src = flat(commandText('verify-build'));
    expect(src).toMatch(/satisfied.*unbuilt.*stalled.*stuck.*insufficient-coverage.*must-pass-unproven/);
    expect(src).toMatch(/`must-pass-unproven` \/ `setup-failure`, or either `not run` case/);
  });

  test('verify-build.md --resume section says "seven" outcome strings and lists setup-failure last', () => {
    const src = flat(commandText('verify-build'));
    expect(src).toMatch(/seven outcome strings \(`satisfied`, `unbuilt`, `stalled`, `stuck`, `insufficient-coverage`, `must-pass-unproven`, `setup-failure`\)/);
    expect(src).not.toMatch(/six outcome strings/);
  });
});

// ---------------------------------------------------------------------------
// The flip: --verify defaults ON, --no-verify opts out.
// ---------------------------------------------------------------------------

describe('the --verify default flip', () => {
  const src = () => implementText();

  test('frontmatter argument-hint carries --no-verify', () => {
    const frontmatter = src().split('---')[1];
    expect(frontmatter).toMatch(/--no-verify/);
  });

  test('the Arguments section documents --no-verify as the opt-out', () => {
    expect(src()).toMatch(/`--no-verify`.*[Oo]pt out/s);
  });

  test('the Parse line mentions --no-verify', () => {
    // The paragraph starting "Parse:" may wrap across lines -- take it up to the next
    // blank line rather than assuming it is a single physical line.
    const paragraph = src().split('Parse: TRD path')[1].split(/\n\n/)[0];
    expect(paragraph).toMatch(/--no-verify/);
  });

  test('every "only when --verify is set" gate is gone; gates read --no-verify instead', () => {
    expect(src()).not.toMatch(/Only when `--verify` is set/);
    expect(flat(src())).toMatch(/skipped only when `--no-verify` is set/i);
  });

  test('the (--verify not set) banner literal is replaced by (--no-verify set)', () => {
    expect(src()).not.toMatch(/--verify not set/);
    expect(src()).toMatch(/--no-verify set/);
  });

  test('§9.0a publishes the report unless --no-verify was used, not "if --verify used"', () => {
    const artifactSection = src().split('### 9.0a')[1].split('### 9.1')[0];
    expect(artifactSection).toMatch(/--no-verify/);
  });

  test('no remaining prose claims the loop is opt-in', () => {
    expect(src()).not.toMatch(/Opt in to the functional-verification pass/);
  });
});

describe('§3.6 step 0 is the one gate that must NOT flip', () => {
  const src = () => implementText();

  test('step 0 requires an EXPLICIT --verify alongside --resume', () => {
    const stepZero = src().split('The `--resume` composition gate')[1].slice(0, 2000);
    expect(stepZero).toMatch(/EXPLICIT `--verify`/);
  });

  test('a bare --resume still runs the whole phase loop even with the default flip', () => {
    expect(src()).toMatch(/bare `\/implement-trd --resume`/);
  });

  test('"--resume without --verify keeps its existing meaning" still reads true', () => {
    expect(flat(src())).toMatch(/without an explicit `--verify` keeps its existing meaning/);
  });
});

describe('verify-build.md "Why this exists separately" is rewritten for a default-on loop', () => {
  const src = () => commandText('verify-build');

  test('no longer frames the ordinary case as a run made WITHOUT --verify', () => {
    expect(src()).not.toMatch(/implementation ran \*\*without\*\* `--verify`/);
    expect(src()).toMatch(/`--no-verify`/);
  });

  test('mentions the now-default verification pass', () => {
    expect(src()).toMatch(/default/i);
  });
});

describe('fix-plan.js is untouched (VCON-B009 grounding: leave this call site alone)', () => {
  test('fix-plan.js still passes an explicit --verify in chainArgs', () => {
    const fixPlan = read(path.join(REPO, 'packages/core/lib/fix-plan.js'));
    expect(fixPlan).toMatch(/--verify/);
  });
});

// ---------------------------------------------------------------------------
// process docs learn the flip too (both copies, same lines).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// VFIX-B004: `--chained` mode (verification-fix-loop TRD §3.3, D2). Only the contracts
// another file or script depends on are held here: the flag is declared where
// /verify-build --fix's chained invocation reaches it, the §3.7 section exists ahead of
// Step 4, and the RETURN lines /verify-build --fix waits for keep their shape.
// ---------------------------------------------------------------------------

describe('implement-trd.md declares --chained for its caller', () => {
  const src = () => implementText();

  test('frontmatter argument-hint carries --chained', () => {
    const frontmatter = src().split('---')[1];
    expect(frontmatter).toMatch(/--chained/);
  });

  test('the §3.7 `--chained` mode section exists, before Step 4', () => {
    const text = src();
    const i37 = text.indexOf("### 3.7 `--chained` mode");
    const i4 = text.indexOf('## Step 4: Main Execution Loop');
    expect(i37).toBeGreaterThan(-1);
    expect(i4).toBeGreaterThan(i37);
  });

  test('§3.7 states the RETURN line shapes /verify-build waits for', () => {
    const section = flat(
      src().split("### 3.7 `--chained` mode")[1].split('## Step 4: Main Execution Loop')[0]
    );
    expect(section).toMatch(
      /\[STATUS: \/implement-trd\] RETURN → chained by <caller: \/verify-build, \/audit-build or \/ship-build>: <n> of <m> tasks built/
    );
    expect(section).toMatch(/RETURN → STUCK: <reason>/);
  });
});

// Step 9's NEXT line must read exactly as renderReport() writes it
// (functional-verification.js), so the readout and the report never disagree.
describe('Step 9 readout NEXT matches renderReport\'s wording (O4)', () => {
  test('non-satisfied branch: NEXT names /refine-verification then /verify-build', () => {
    const text = implementText();
    const step9 = flat(text.split('## Step 9: Completion')[1].split('### 9.0a')[0]);
    expect(step9).toMatch(
      /refine the plan with `\/refine-verification`.*then run `\/verify-build`/
    );
  });

  // ABFV-B003: the audit ran before verification, so a satisfied verification no longer
  // sends the owner to /audit-build; Step 9 closes the feature itself when the audit passed.
  test('satisfied branch: NEXT follows the audit result, not /audit-build for the satisfied outcome alone', () => {
    const text = implementText();
    const step9 = flat(text.split('## Step 9: Completion')[1].split('### 9.0a')[0]);
    expect(step9).not.toMatch(/verify delivery against the TRD and PRD/);
    expect(step9).toMatch(/`\/ship-build`/);
    expect(step9).toMatch(/\/audit-build <trd> --prd <prd>/);
  });
});

describe('process docs describe the new default', () => {
  test('packages/core/templates/process.md.template documents --no-verify', () => {
    expect(read(CORE_PROCESS_TEMPLATE)).toMatch(/`--no-verify`/);
  });

  test('.claude/rules/process.md documents --no-verify identically', () => {
    expect(read(CLAUDE_PROCESS)).toMatch(/`--no-verify`/);
  });

  test('the Staged Execution Loop diagram no longer gates the functional loop as [--verify: ...]', () => {
    expect(read(CORE_PROCESS_TEMPLATE)).not.toMatch(/\[--verify: functional loop\]/);
    expect(read(CLAUDE_PROCESS)).not.toMatch(/\[--verify: functional loop\]/);
  });
});

// ---------------------------------------------------------------------------
// VFIX-B005: verify-build.md's `--fix [plan-path]` outer loop (verification-fix-loop
// TRD §3.6). Held: the flag is declared, the NEXT line matches renderReport(), and the
// names/shapes `--fix` shares with code or with implement-trd.md (the chained flag, the
// decide-fix-round CLI subcommand, discovered.js's record fields, verify-functional.js's
// resume snapshot fields).
// ---------------------------------------------------------------------------

describe('verify-build.md argument-hint', () => {
  test('argument-hint carries --no-fix and --fix [plan-path]', () => {
    expect(commandText('verify-build')).toMatch(
      /argument-hint: "\[trd-path\] \[--resume\] \[--cap N\] \[--no-fix\] \[--fix \[plan-path\]\] \[--criteria <ids>\] \[--publish\] \[--chained\]"/
    );
  });
});

describe('verify-build.md readout NEXT matches renderReport\'s wording (O4)', () => {
  test('non-satisfied branch: NEXT names /refine-verification then /verify-build', () => {
    const section = flat(commandText('verify-build').split('## Readout')[1].split("## `--fix")[0]);
    expect(section).toMatch(
      /refine the plan with `\/refine-verification`.*then run `\/verify-build`/
    );
  });

  // ABFV-B004 (§3.4, D11, D20): a satisfied run completes the held-back close; /audit-build is
  // named only when no usable audit pass is on record.
  test('satisfied branch: NEXT follows the held-back close, /audit-build only with no audit on record', () => {
    const section = flat(commandText('verify-build').split('## Readout')[1].split("## `--fix")[0]);
    expect(section).not.toMatch(/outcome `satisfied` → `\/audit-build`/);
    expect(section).toMatch(/outcome `satisfied` with no criterion carrying `settled: 'definition-problem'`/);
    expect(section).toMatch(/audit-rounds\.js pending-close/);
    expect(section).toMatch(/`audit\.runId`/);
    expect(section).toMatch(/--chained --close-deferred --verified/);
  });
});

describe('verify-build.md `--fix` uses the names code and implement-trd.md define', () => {
  const fixSection = () =>
    flat(commandText('verify-build').split("### The fix loop (default when a plan exists")[1].split('## Output discipline')[0]);

  test('chains /implement-trd with the --chained flag it declares', () => {
    expect(fixSection()).toMatch(/--reconcile --chained/);
  });

  test('invokes functional-verification.js\'s decide-fix-round subcommand', () => {
    expect(fixSection()).toMatch(/decide-fix-round --file <payload>/);
  });

  test('discovery records use discovered.js\'s field names', () => {
    const s = fixSection();
    expect(s).toMatch(/kind: 'gap', foundBy: 'verify-build --fix', blocksFeature: true, ref: 'plan:<id>'/);
    expect(s).toMatch(/kind: 'gap', blocksFeature: false, file: '\.claude\/rules\/verification\.md'/);
  });

  test('the synthesised resume uses verify-functional.js\'s snapshot fields', () => {
    expect(fixSection()).toMatch(
      /iteration: 0, criteria: <the latest state file's entries with status\s*'met', plus those whose `kind` is `not-checkable-here`>, gapsClosed: \[\]/
    );
  });
});

// ---------------------------------------------------------------------------
// pr-at-cycle-end FIX-003: the commands that end the cycle open the PR; merging stays the owner's.
// ---------------------------------------------------------------------------
describe('the cycle-ending commands open the pull request', () => {
  const auditBuild = flat(commandText('audit-build'));
  const closeFeature = flat(read(path.join(REPO, 'packages/core/commands/close-feature.md')));
  const implementTrd = flat(implementText());
  const autonomy = read(path.join(REPO, '.claude/rules/autonomy.md'));

  test('audit-build.md and close-feature.md call pull-request.js ensure', () => {
    expect(auditBuild).toMatch(/pull-request\.js ensure/);
    expect(closeFeature).toMatch(/pull-request\.js ensure/);
  });

  test('both commands pass --expect-branch, so a PR never opens from the wrong branch', () => {
    expect(auditBuild).toMatch(/pull-request\.js ensure[^`]*--expect-branch/);
    expect(closeFeature).toMatch(/pull-request\.js ensure[^`]*--expect-branch/);
  });

  test('audit-build.md ties the PR to --report-only being absent', () => {
    expect(auditBuild).toMatch(/Open the pull request\.\*\* Only when .*the run is not `--report-only`/);
  });

  // WHEN the PR opens: each condition below is a regex over the shipped command text, so
  // removing the wording from the command file fails the matching assertion.
  test('close-feature.md opens the PR only after a successful close commit, never on the already-closed path', () => {
    expect(closeFeature).toMatch(/\*\*Open the pull request\*\* when the close record parsed/);
    expect(closeFeature).toMatch(/The "already closed" path opens nothing\./);
  });

  test('audit-build.md opens the PR only when the TRD commit succeeded when needed', () => {
    expect(auditBuild).toMatch(/Open the pull request\.\*\* Only when [^.]*the TRD commit above succeeded when one was needed/);
    expect(auditBuild).toMatch(/No close, no PR\./);
  });

  test('NEXT says to merge the PR in words, with no gh or git command in its paragraph', () => {
    for (const doc of [auditBuild, closeFeature]) {
      expect(doc).not.toMatch(/gh pr /);
      expect(doc).toMatch(/merge the PR once you\s+have reviewed it/);
    }
    const between = (doc, start, end) => {
      const from = doc.indexOf(start);
      expect(from).toBeGreaterThan(-1);
      const to = doc.indexOf(end, from);
      expect(to).toBeGreaterThan(from);
      return doc.slice(from, to);
    };
    expect(between(auditBuild, '**NEXT.** When `capReached`', ' --- ')).not.toMatch(/git (add|commit)/);
    expect(between(closeFeature, '- **NEXT**', 'Then the banner')).not.toMatch(/git (add|commit)/);
  });

  test('implement-trd.md says the PR opens when the run closes the feature and openPullRequest is auto', () => {
    expect(implementTrd).toMatch(/The PR opens when this run closes the feature[^.]*`ensemble\.openPullRequest` is `auto`/);
    expect(implementTrd).not.toMatch(/passing `\/audit-build` opens the PR/);
  });

  test('autonomy.md names openPullRequest', () => {
    expect(autonomy).toMatch(/openPullRequest/);
  });
});

// ---------------------------------------------------------------------------
// audit-convergence FIX-003: /audit-build chains the fix run itself, and a deterministic
// decision (audit-rounds.js decide) owns whether to re-audit or close.
// ---------------------------------------------------------------------------
describe('audit-build owns the fix run and the round decision', () => {
  const auditBuild = flat(commandText('audit-build'));
  const implementTrd = implementText();
  const section37 = implementTrd.slice(implementTrd.indexOf('### 3.7 `--chained` mode'), implementTrd.indexOf('### 3.7 `--chained` mode') + 4000);

  test('names audit-rounds.js decide, stale-wake and the chained reconcile call', () => {
    expect(auditBuild).toMatch(/audit-rounds\.js decide/);
    expect(auditBuild).toMatch(/stale-wake/);
    expect(auditBuild).toMatch(/--reconcile --chained/);
  });

  test('no longer requires "nothing is chained" to close', () => {
    expect(auditBuild).not.toMatch(/nothing is chained to `\/implement-trd --reconcile` on this run/);
  });

  test('uncovered items are never chained', () => {
    expect(auditBuild).toMatch(/Uncovered items[^.]*are never recorded for the fix run or chained/);
  });

  // audit-convergence AMEND-003: owner rulings 2026-10-01.
  test('a capped feature stays open and NEXT is /close-feature, never /audit-build', () => {
    expect(auditBuild).toMatch(/`capReached` true: \*\*the feature stays open\./);
    expect(auditBuild).toMatch(/`\/close-feature docs\/TRD\/<feature>\.md` alone in its fenced block; never `\/audit-build`/);
    expect(auditBuild).not.toMatch(/closes with a caveat\.?\s*$/m);
  });

  test('records outOfScope items as non-blocking discoveries and never chains them', () => {
    expect(auditBuild).toMatch(/`outOfScope` list/);
    expect(auditBuild).toMatch(/foundBy: "audit-build", blocksFeature: false/);
    expect(auditBuild).toMatch(/never a finding and never chained/);
  });

  test('computes trdHash over Objectives and Master Task List only', () => {
    expect(auditBuild).toMatch(/`trdHash` covers only the TRD's `## Objectives` and `## Master Task List` sections/);
    expect(auditBuild).toMatch(/node \.claude\/lib\/audit-rounds\.js trd-hash '\{"trd":"<trd-path>"\}'/);
  });

  test('test gaps are fixed but never block closing or trigger a re-audit', () => {
    expect(auditBuild).toMatch(/Test gaps are fixed in the fix pass, but they never block closing and never trigger a re-audit/);
  });

  // audit-convergence AMEND-004 (audit round 1 test gap, O3): the command half of re-audit
  // reuse, and the other ledger instructions in the same section, had no assertion.
  test('a re-audit passes previous and trdHash to the workflow', () => {
    expect(auditBuild).toMatch(/trdHash: "<the trdHash, computed as below>", previous: <on a re-audit only: \{ reportPath, auditedCommit, index, trdHash \}>/);
    expect(auditBuild).toMatch(/`\{ reportPath: "\.trd-state\/<feature>\/audit-build-report\.md", auditedCommit, index, trdHash \}`/);
    expect(auditBuild).toMatch(/taking `auditedCommit` and `trdHash` from the last ledger round and `index` from `\.trd-state\/<feature>\/audit-index\.json`/);
  });

  test('records each round to the ledger and the index to audit-index.json', () => {
    expect(auditBuild).toMatch(/audit-rounds\.js tally '\{"handoff":/);
    expect(auditBuild).toMatch(/audit-rounds\.js record '\{"stateDir":"\.trd-state\/<feature>","round":\{"round":<n>,"runId":"<run id>","auditedCommit":/);
    expect(auditBuild).toMatch(/write the workflow's returned `index` to `\.trd-state\/<feature>\/audit-index\.json` \(overwritten each round\)/);
  });

  // audit-notes-not-rounds FIX-003: deferred tasks and notes never reach the fix run or ISSUES.
  test('passes deferred to the workflow, tally, decide and every classify', () => {
    expect(auditBuild).toMatch(/parseTrd\(.*\)\.deferred/);
    expect(auditBuild).toMatch(/index, trdHash \}>, deferred: <the TRD/);
    expect(auditBuild).toMatch(/audit-rounds\.js tally '\{"handoff":<[^>]*>,"deferred":\[[^\]]*\],"index":/);
    expect(auditBuild).toMatch(/audit-rounds\.js decide '\{[^']*"reportOnly":false,"deferred":/);
    expect(auditBuild).toMatch(/classify '\{"action":"<action>","check":"<check>","id":"<id>","deferred":.*"index":/);
    expect(auditBuild).toMatch(/\{ defects, testGaps, uncovered, notes, deferred \}/);
  });

  test('records notes and deferred in the round and keeps them out of ISSUES and NEXT', () => {
    expect(auditBuild).toMatch(/"uncovered":<n>,"notes":<n>,"deferred":<n>,"ts":/);
    expect(auditBuild).toMatch(/Notes and deferrals go in STATE, never ISSUES/);
    expect(auditBuild).toMatch(/never a reason for NEXT `\/audit-build`/);
    expect(auditBuild).not.toMatch(/an `other` item — a citation to fix/);
  });

  test('heading block: citation fix covers the whole TRD and PLANNED, NOT BUILT YET exists', () => {
    expect(auditBuild).toMatch(/PLANNED, NOT BUILT YET/);
    expect(auditBuild).not.toMatch(/this step edits no other section/);
  });

  test('the audit commit names the TRD so in-place fixes travel with the branch', () => {
    expect(auditBuild).toMatch(/git add <trd-path>\s/);
    expect(auditBuild).toMatch(/-- <trd-path>\s/);
    expect(auditBuild).not.toMatch(/git (add|commit) [^`]*\.trd-state\/<feature>\/(audit-build-report|closed|artifacts)/);
    expect(auditBuild).toMatch(/record-ref\.js ensure/);
    expect(auditBuild).toMatch(/record-ref\.js write/);
  });

  test('any wake-up this command schedules carries the run id and re-entry checks stale-wake by run id', () => {
    expect(auditBuild).toMatch(/any `ScheduleWakeup` it\s+does schedule \(an external wait only\) carries the workflow run id in its prompt/);
    expect(auditBuild).toMatch(/stale-wake '\{"stateDir":"\.trd-state\/<feature>","runId":"<run id>"\}'/);
  });

  test('implement-trd.md section 3.7 names /audit-build as a caller of --chained', () => {
    expect(flat(section37)).toMatch(/`\/audit-build` runs the fix/);
    expect(flat(section37)).toMatch(/`\/verify-build`'s fix loop, `\/audit-build` and `\/ship-build` pass it/);
  });

  // custody-anchor-after-audit-fixes FIX-002
  test('the close records anchorCommit from the head after the fix run and its review edits', () => {
    expect(auditBuild).toMatch(/"anchorCommit"/);
    expect(auditBuild).toMatch(/`git rev-parse HEAD` only when this round chained a fix run/);
    expect(auditBuild).toMatch(/not `RETURN → STUCK`/);
    expect(auditBuild).toMatch(/end-of-run review edits/);
    expect(auditBuild).toMatch(/`\[review-pending\]` row for this fix run is still unresolved/);
  });

  test('anchorCommit is null with no fix run, a STUCK return or a pending review; auditedCommit keeps the header value', () => {
    expect(auditBuild).toMatch(/write `null`/);
    expect(auditBuild).toMatch(/no fix run chained, a STUCK return\) write `"anchorCommit": null`/);
    expect(auditBuild).toMatch(/"auditedCommit": "<the header's value>"/);
    expect(auditBuild).toMatch(/`auditedCommit` stays the report header's value/);
  });

  test('anchorCommit sits inside the audit object, where custody.js reads it', () => {
    expect(auditBuild).toMatch(/"audit": \{ "verdict": [^}]*"auditedCommit": "<the header's value>", "anchorCommit": <below> \}/);
    expect(auditBuild).toMatch(/`anchorCommit` goes inside `audit`, never at the top level/);
  });

  test('the wait for the review may span turns, and its completion is not a stale wake', () => {
    expect(auditBuild).toMatch(/Waiting may span turns/);
    expect(auditBuild).toMatch(/stale-wake check does not apply to it/);
    expect(auditBuild).toMatch(/A completion notification from this run's own chained work[^.]*is not a wake-up/);
    expect(auditBuild).not.toMatch(/Wait only within this turn/);
  });

  test('other-commands.md names anchorCommit as nullable', () => {
    expect(flat(read(path.join(REPO, 'docs/reference/other-commands.md')))).toMatch(/anchorCommit[^|]*nullable/);
  });

  test('the mirrors are byte-identical', () => {
    expect(bodies('audit-build', 'claude')).toEqual(bodies('audit-build'));
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
  });
});

describe('implement-trd section 2.1a: audit-promoted tasks fix the class', () => {
  const t = implementText();
  const i = t.indexOf('### 2.1a Handle --reconcile');
  const sec = flat(t.slice(i, t.indexOf('### 2.2 ', i)));

  test('names fixing every instance across touched files and listing each', () => {
    expect(sec).toMatch(/find and fix every instance of this weakness across the feature's touched files, and list each one fixed/);
  });
});

// ---------------------------------------------------------------------------
// verification-reuses-evidence FIX-004: [LIVE] tasks record evidence for the loop, the loop is
// handed it, and the authoring rules no longer claim [LIVE] tasks are set aside by default.
// ---------------------------------------------------------------------------

describe('[LIVE] tasks feed the verification loop (verification-reuses-evidence)', () => {
  const CORE_TRD_AUTHORING = path.join(REPO, 'packages/core/contracts/trd-authoring.md');
  const CORE_CREATE_TRD = path.join(REPO, 'packages/core/commands/create-trd.md');
  const CORE_CONTRACT = path.join(REPO, 'packages/core/contracts/functional-verification.md');
  const impl = flat(implementText());
  const sec35 = flat(implementText().split('### 3.5 ')[1].split('\n### 3.6')[0]);

  test('§3.5 adds a [LIVE]-only element naming live-evidence.js record', () => {
    expect(sec35).toMatch(/task\.live/);
    expect(sec35).toMatch(/node \.claude\/lib\/live-evidence\.js record/);
    expect(sec35).toMatch(/evidence\/live\/\{task_id\}/);
    expect(sec35).toMatch(/--covers/);
  });

  test('§8.3 and verify-build.md pass liveEvidence, read from live-evidence.js read', () => {
    expect(impl).toMatch(/liveEvidence,\s+\/\/[^\n]*live-evidence\.js read/);
    expect(flat(commandText('verify-build'))).toMatch(/liveEvidence,\s+\/\/[^\n]*live-evidence\.js read/);
  });

  test('§8.3 qualifies "produced by THIS run" and line 18 no longer calls [LIVE] deferred', () => {
    expect(impl).toMatch(/unless it qualifies for reuse/);
    expect(impl).not.toMatch(/\(`\[LIVE\]` etc\.\)/);
  });

  test('the contract names the reuse path in the freshness bullet and the evidence-stale row', () => {
    const c = flat(contractText('functional-verification'));
    expect(c).toMatch(/unless it qualifies for reuse/);
    expect(c).toMatch(/\| `evidence-stale` \| `evidence-gap` \|[^|]*reuse[^|]*\|/);
  });

  // /create-trd's template text is held only by trd-authoring.md; the stale claim must stay out of
  // the command's core and step files as well.
  test.each([
    ['trd-authoring.md', () => read(CORE_TRD_AUTHORING)],
    ['create-trd.md', () => commandText('create-trd')],
  ])('%s says [LIVE] tasks record evidence in the live-evidence manifest', (_n, text) => {
    expect(flat(read(CORE_TRD_AUTHORING))).toMatch(/live-manifest\.jsonl/);
    expect(flat(text())).not.toMatch(/already sets `\[LIVE\]` tasks aside by default/);
  });

  test('trd-authoring.md drops the false set-aside claim in §4.1.1', () => {
    expect(flat(read(CORE_TRD_AUTHORING))).not.toMatch(/sets `\[LIVE\]` tasks aside/);
  });

  test.each([
    ['contracts/functional-verification.md', 'contracts/functional-verification.md'],
    ['contracts/trd-authoring.md', 'contracts/trd-authoring.md'],
    ['commands/create-trd.md', 'commands/create-trd.md'],
  ])('%s mirrors byte for byte', (_n, rel) => {
    if (rel === 'contracts/functional-verification.md') {
      // The core and each role file, in both trees.
      const bodiesOf = (tree) => contractFiles('functional-verification', { tree }).map(read);
      expect(bodiesOf('claude')).toEqual(bodiesOf('packages'));
      return;
    }
    expect(read(path.join(REPO, '.claude', rel))).toBe(read(path.join(REPO, 'packages/core', rel)));
  });
});

// ---------------------------------------------------------------------------
// plan-from-spec FIX-002: the locked-scope authoring rule, conditional on `**Source spec**:`.
// ---------------------------------------------------------------------------

describe('trd-authoring.md locked-scope rule (plan-from-spec)', () => {
  const file = path.join(REPO, 'packages/core/contracts/trd-authoring.md');
  const raw = read(file);
  const afterOmission = raw.split('### Omission is a failure too')[1] || '';
  const ruleRaw = afterOmission.split('### Locked scope')[1];
  const rule = ruleRaw ? flat(ruleRaw.split('\n---')[0]) : '';
  const between = flat((afterOmission.split('### Locked scope')[0] || '').trim());

  test('sits right after "Omission is a failure too"', () => {
    expect(rule).not.toBe('');
    expect(afterOmission).toMatch(/### Locked scope/);
    expect(between).not.toMatch(/###/);
  });

  test('applies only when the TRD or its source carries Source spec:', () => {
    expect(rule).toMatch(/TRD, or the source it is authored from, carries a `\*\*Source spec\*\*:` header/);
    expect(rule).toMatch(/TRD without it, including every PRD-sourced TRD, is unchanged/);
    expect(rule).toMatch(/constitution- and domain-derived objectives/);
  });

  test('objectives are verbatim core criteria and guards with ids, no others', () => {
    expect(rule).toMatch(/verbatim with their ids/);
    expect(rule).toMatch(/guards/);
    expect(rule).toMatch(/no others/);
  });

  test('swept criteria go under Non-Goals', () => {
    expect(rule).toMatch(/Non-Goals/);
    expect(rule).toMatch(/handled by `\/sweep <file>`/);
  });

  test('a wrong-looking criterion is an owner-only open question quoting the spec line', () => {
    expect(rule).toMatch(/owner-only open question/);
    expect(rule).toMatch(/quoting the spec line/);
  });

  test('mirror is byte-identical', () => {
    expect(read(path.join(REPO, '.claude/contracts/trd-authoring.md'))).toBe(read(file));
  });
});

// ---------------------------------------------------------------------------
// verification-must-pass VMP-B006: the Must pass column on every authoring surface.
// ---------------------------------------------------------------------------

describe('Must pass column on the TRD authoring surfaces (verification-must-pass)', () => {
  const HEADER = '| ID | Objective | Source | Must pass |';
  const contract = read(path.join(REPO, 'packages/core/contracts/trd-authoring.md'));
  const plan = read(CORE_PLAN);

  test('the contract has an Objectives section with the four-column table and the guidance', () => {
    const section = flat(contract.split('### Section 1a: Objectives')[1].split('### Section 2:')[0]);
    expect(section).toContain(HEADER);
    expect(section).toMatch(/without which the feature does not exist/);
    expect(section).toMatch(/none marked is valid/);
  });

  test('the locked-scope rule says a Must pass mark is not a reword', () => {
    expect(flat(contract)).toMatch(/A `Must pass` mark is not a reword/);
  });

  test('all three plan.md Objectives templates carry the column and the guidance', () => {
    expect(plan.split(HEADER).length - 1).toBe(3);
    expect(plan).not.toMatch(/\| ID \| Objective \| Source \|\n/);
    expect(flat(plan).split('without which the feature does not exist').length - 1).toBe(3);
  });

  test('every authoring surface carries the test for marking must-pass (block-only-on-material-failures FIX-007)', () => {
    // /create-trd's Objectives template is held only by the contract (see the next test), so the
    // contract is the one authoring surface to check here besides plan.md's three.
    const surfaces = {
      contract: contract.split('### Section 1a: Objectives')[1].split('### Section 2:')[0],
    };
    const planMarks = plan.split('**Must pass** marks the objectives');
    expect(planMarks.length - 1).toBe(3);
    planMarks.slice(1).forEach((chunk, i) => {
      surfaces[`plan template ${i + 1}`] = chunk.split('\n\n')[0] + '\n\n' + chunk.split('\n\n')[1];
    });
    for (const text of Object.values(surfaces)) {
      const t = flat(text);
      expect(t).toContain('main user flow');
      expect(t).toContain('lost or corrupted');
      expect(t).toContain('private data');
      expect(t).toContain('AI spend');
      expect(t).toContain('Blocking: must-pass only');
    }
  });

  test('the contract Must pass section states the test and that no stage applies it to a failure', () => {
    const fv = contractText('functional-verification');
    const section = flat(fv.split('## Must pass')[1].split('\n---\n')[0]);
    for (const part of ['main user flow', 'lost or corrupted', 'private data', 'AI spend']) {
      expect(section).toContain(part);
    }
    expect(section).toMatch(/[Nn]either the Judge nor the exerciser applies/);
    expect(flat(fv)).toMatch(/non-blocking failures/);
  });

  test('Step 6a says render-objectives keeps existing marks', () => {
    expect(flat(plan)).toMatch(/keeps any `Must pass` mark/);
  });

  test('the contract /create-trd authors from carries the same section, and the command keeps no second copy', () => {
    expect(contract).toContain(HEADER);
    // O4 of split-create-trd-and-create-prd: a rule kept once, in the contract. A copy put back in
    // the command or a step file would drift from the contract, and the author never reads it.
    const command = commandText('create-trd');
    expect(command).not.toContain(HEADER);
    expect(command).not.toContain('**Must pass** marks the objectives');
  });

  test.each([
    ['contracts/trd-authoring.md'],
    ['commands/plan.md'],
    ['commands/create-trd.md'],
  ])('%s mirror is byte-identical', (rel) => {
    expect(read(path.join(REPO, '.claude', rel))).toBe(read(path.join(REPO, 'packages/core', rel)));
  });
});

// ---------------------------------------------------------------------------
// verification-preflight VPRE-B002 (D15): the optional Verification Environment section.
// ---------------------------------------------------------------------------

describe('Verification Environment on the TRD authoring surfaces (verification-preflight D15)', () => {
  const LINES = ['**Environment**', '**Refresh**', '**Cannot be checked there**'];
  const surfaces = {
    contract: read(path.join(REPO, 'packages/core/contracts/trd-authoring.md')),
    plan: read(CORE_PLAN),
  };

  // /create-trd's Verification Environment template is held only by the contract.
  test('the /create-trd command and its step files keep no second copy of the section', () => {
    const command = commandText('create-trd');
    expect(command).not.toContain('## Verification Environment');
    for (const line of LINES) expect(command).not.toContain(line);
  });

  test.each(Object.entries(surfaces))('%s has the heading and the same three lines', (_name, text) => {
    expect(text).toContain('## Verification Environment');
    for (const line of LINES) expect(text).toContain(line);
  });

  test('each surface says absence is valid', () => {
    for (const text of Object.values(surfaces)) expect(flat(text)).toMatch(/[Aa]bsence is valid/);
  });

  test('the contract says how to fill it from verification.md and that verification.md wins', () => {
    const section = flat(surfaces.contract.split('### Section 9b: Verification Environment')[1].split('### Section 10:')[0]);
    expect(section).toMatch(/section 1/);
    expect(section).toMatch(/section 2/);
    expect(section).toMatch(/section 5/);
    expect(section).toMatch(/`verification\.md` always wins/);
  });

  test('the section sits after Verification Artifacts in the contract and plan template', () => {
    const c = surfaces.contract;
    expect(c.indexOf('### Section 9b:')).toBeGreaterThan(c.indexOf('### Section 9a:'));
    expect(c.indexOf('### Section 9b:')).toBeLessThan(c.indexOf('### Section 10:'));
    const p = surfaces.plan;
    expect(p.indexOf('## Verification Environment')).toBeGreaterThan(p.indexOf('## Verification Artifacts'));
  });

  test.each([
    ['contracts/trd-authoring.md'],
    ['commands/plan.md'],
    ['commands/create-trd.md'],
  ])('%s mirror is byte-identical', (rel) => {
    expect(read(path.join(REPO, '.claude', rel))).toBe(read(path.join(REPO, 'packages/core', rel)));
  });
});

// ---------------------------------------------------------------------------
// next-in-order: NEXT is the few steps to take now, in order, never shell.
// ---------------------------------------------------------------------------

describe('the trimmed rules keep their obligations and pointers (fix-always-loaded-context)', () => {
  const COPIES = {
    'packages/core template': 'packages/core/templates/claude-directory/rules',
    '.claude/rules': '.claude/rules',
  };

  describe.each(Object.entries(COPIES))('%s', (_label, dir) => {
    const rule = (name) => read(path.join(REPO, dir, name));

    test('command-status.md states each moved obligation and names the contract', () => {
      const t = rule('command-status.md');
      const from = t.indexOf('## Every command also');
      expect(from).toBeGreaterThan(-1);
      const s = flat(t.slice(from, t.indexOf('## Enforcement')));
      expect(s).toContain('.claude/contracts/command-completion.md');
      expect(s).toMatch(/go to the records ref, never into a commit/);
      expect(s).toMatch(/read the contract before the first write/);
      expect(s).toContain('.claude/lib/artifacts.js');
      expect(s).toContain('Never publish a document holding a credential');
      expect(s).toMatch(/every command runs `\.claude\/hooks\/notify-complete\.sh/);
      expect(s).toMatch(/long-running ones also push-notify/);
      // AMEND-001: only a --chained run skips the notify call. The /implement-trd that
      // /plan --implement chains to has no flag and must fire it.
      expect(s).toContain('a `--chained` run leaves it to its caller');
    });

    test('command-status.md keeps the three banners, the four readout sections and the PHASE line', () => {
      const t = rule('command-status.md');
      for (const literal of [
        '[STATUS: /<command-name>] DISPATCHED →',
        '[STATUS: /<command-name>] RESUMED →',
        '═══ COMMAND COMPLETE: /<command-name> ═══',
        '═══ COMMAND STUCK: /<command-name> ═══',
        'PHASE <N>/<M> COMPLETE →',
      ]) {
        expect(t).toContain(literal);
      }
      for (const section of ['STATE', 'DECISIONS', 'ISSUES', 'NEXT']) {
        expect(t).toMatch(new RegExp(`^- \\*\\*${section}\\*\\*`, 'm'));
      }
    });

    test('autonomy.md keeps the four cases under the numbers commands cite them by', () => {
      const t = rule('autonomy.md');
      expect(t).toContain("## What's legitimate to ask (the FOUR cases)");
      expect(t).toContain('## Enforcement');
      const s = flat(t);
      expect(s).toMatch(/\*\*\(1\)\*\* a decision [^*]*no reasonable default/);
      expect(s).toMatch(/\*\*\(2\)\*\* a needed value not in the codebase/);
      expect(s).toMatch(/\*\*\(3\)\*\* a truly irreversible destructive operation/);
      expect(s).toMatch(/\*\*\(4\)\*\* STUCK/);
    });

    test('command-status.md keeps the writing heading CLAUDE.md cites', () => {
      expect(rule('command-status.md')).toContain('### Write for someone who was not in the session');
    });

    test('async-discipline.md keeps the heading implement-trd and the hooks reference cite', () => {
      expect(rule('async-discipline.md'))
        .toContain('## Orchestration pattern: dispatch, end the turn, nudge only if late');
      // docs/reference/hooks.md cites this one.
      expect(rule('async-discipline.md')).toContain('\n## Override\n');
    });

    test.each(['command-status', 'autonomy', 'async-discipline'])('%s.md links its history file', (name) => {
      expect(rule(`${name}.md`)).toContain(`docs/rules-history/${name}.md`);
      expect(fs.existsSync(path.join(REPO, 'docs/rules-history', `${name}.md`))).toBe(true);
      const history = read(path.join(REPO, 'docs/rules-history', `${name}.md`));
      expect(history).toMatch(/^## Where each rule went \(2026-12\)$/m);
      expect(history).toMatch(/^### Reviewer verdict \(ALC-T003/m);
    });
  });

  describe('command-completion.md', () => {
    const contract = () => read(path.join(REPO, 'packages/core/contracts/command-completion.md'));

    test.each([
      '## Notification on completion',
      '### Path A',
      '### Path B',
      '### Path C',
      '## Run records go to the records ref',
      '## Artifact links',
    ])('keeps the heading commands cite: %s', (heading) => {
      expect(contract().split('\n').some((line) => line.startsWith(heading))).toBe(true);
    });

    test('says to read it before the first record write, before a publish and when notifying', () => {
      expect(flat(contract())).toMatch(
        /\*\*Read by:\*\* every workflow command: before its first write into `\.trd-state\/`, before any publish call, and on the turn it notifies\./
      );
    });

    // The heading test above passes over an emptied section.
    test.each([
      ['### Path A', ['PushNotification({', 'COMMAND STUCK', 'short one-shot commands']],
      ['### Path B', ['.claude/hooks/notify-complete.sh', 'NOTIFY_ON_COMPLETE', 'EXACTLY ONCE']],
      ['### Path C', ['notify.sh', 'NOTIFY_ON_STOP']],
      ['## Run records go to the records ref', ['record-ref.js ensure', 'record-ref.js write', 'Never `git add`', 'never STUCK']],
    ])('keeps the body of %s', (heading, needles) => {
      const text = contract();
      const from = text.indexOf(`\n${heading}`);
      expect(from).toBeGreaterThan(-1);
      const rest = text.slice(from + 1);
      const to = rest.slice(1).search(/\n##+ /);
      const body = flat(to === -1 ? rest : rest.slice(0, to + 1));
      for (const needle of needles) expect(body.toLowerCase()).toContain(needle.toLowerCase());
    });
  });
});

describe('no citation sends a reader to command-status.md for a moved section (fix-always-loaded-context D2)', () => {
  // A negative check only: it does not require any command to cite anything (D10).
  const MOVED = [
    /command-status\.md`?\)?(?:'s)?,? ?"?(?:Artifact links?|Run records|Path [ABC]|Notification on completion)/g,
    /(?:Artifact links?|Run records[^`"]{0,40}|records-ref rule|failure is never fatal)"?\)? (?:\(?see |in |rule in )`?(?:\.claude\/rules\/)?command-status\.md/g,
    // "under \"Run records\"" after the file name, and "\"Artifact links\" section of command-status.md"
    /command-status\.md`?\)?,? (?:under|in|at|section) "?(?:Artifact links?|Run records|Path [ABC]|Notification on completion)/g,
    /(?:Artifact links?|Run records[^"]{0,40}|Path [ABC]|Notification on completion)"? section (?:of|in) `?(?:\.claude\/rules\/)?command-status\.md/g,
  ];
  const staleIn = (text) => MOVED.flatMap((re) => text.match(re) || []);
  const DIRS = [
    'packages/core/commands',
    'packages/core/contracts',
    'packages/full/commands/plugin-only',
    'docs/reference',
    'docs/guides',
  ];
  const files = DIRS.flatMap((dir) =>
    fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith('.md')).map((f) => `${dir}/${f}`)
  ).concat('packages/core/hooks/hooks.manifest.json');

  test('no stale citation in commands, contracts, the hook manifest or the guides', () => {
    expect(files.length).toBeGreaterThan(30);
    const stale = files.flatMap((rel) => {
      const text = flat(read(path.join(REPO, rel))).replace(/\\"/g, '"');
      return staleIn(text).map((hit) => `${rel}: ${hit}`);
    });
    expect(stale).toEqual([]);
  });

  // A citation check that matches nothing passes whatever the files say.
  test.each([
    'See `.claude/rules/command-status.md` "Artifact links" for more',
    'Artifact link (see `.claude/rules/command-status.md`)',
    'see command-status.md Path B',
    'the rule in command-status.md "Run records go to the records ref"',
    'per command-status.md under "Run records"',
    'see the "Artifact links" section of .claude/rules/command-status.md',
    'Run records go to the records ref (see `.claude/rules/command-status.md`)',
  ])('the patterns catch a stale citation: %s', (sample) => {
    expect(staleIn(sample)).not.toEqual([]);
  });
});

describe("command-status.md defines NEXT as ordered steps, one block per slash command", () => {
  const copies = [
    'packages/core/templates/claude-directory/rules/command-status.md',
    '.claude/rules/command-status.md',
  ];

  test.each(copies)('%s carries the ordered-steps, short and no-shell wording', (rel) => {
    const rule = read(path.join(REPO, rel)).replace(/\s+/g, ' ');
    expect(rule).toMatch(/few steps to take now/);
    expect(rule).toMatch(/in order/);
    expect(rule).toMatch(/one fenced block per slash command/i);
    expect(rule).toMatch(/never a shell command/);
    expect(rule).not.toMatch(/literal next command/);
  });

  test('the two copies are byte-identical', () => {
    expect(read(path.join(REPO, copies[0]))).toBe(read(path.join(REPO, copies[1])));
  });
});

// next-in-order (FIX-003): the two commands whose NEXT text caused the failure list steps in
// order, one fenced block per slash command, with no shell and no "name ONE".
describe('implement-trd.md and verify-build.md NEXT list ordered steps', () => {
  const implementNext = () => {
    const text = implementText();
    const at = text.indexOf('\nNEXT\n');
    const end = text.indexOf('**Rules this template enforces', at);
    expect(at).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(at);
    return text.slice(at, end);
  };

  test('implement-trd.md carries no gh command and no single-command wording', () => {
    const text = implementText();
    expect(text).not.toMatch(/gh pr /);
    expect(text).not.toMatch(/name ONE/);
    expect(text).not.toMatch(/single next command/);
  });

  test('implement-trd.md NEXT is ordered steps with the PR in words', () => {
    const next = flat(implementNext());
    expect(next).toMatch(/in order/);
    expect(next).toMatch(/The PR opens when this run closes the feature[^.]*`ensemble\.openPullRequest` is `auto`/);
  });

  test('verify-build.md states the ordered fenced-steps rule and the first-step-as-text rule', () => {
    const section = flat(commandText('verify-build').split('## Readout')[1].split("## `--fix")[0]);
    expect(section).toMatch(/numbered steps/);
    expect(section).toMatch(/one fenced block per slash command/i);
    expect(section).toMatch(/must come first[^.]*plain text/i);
  });

  test.each([
    ['implement-trd.md', CORE_IMPLEMENT, CLAUDE_IMPLEMENT],
    ['verify-build.md', CORE_VERIFY_BUILD, CLAUDE_VERIFY_BUILD],
  ])('%s mirror is byte-identical', (_n, core, mirror) => {
    const name = path.basename(core, '.md');
    expect(bodies(name, 'claude')).toEqual(bodies(name));
  });
});

// ---------------------------------------------------------------------------
// plan-from-spec FIX-003: plan.md's spec path (locked criteria, sweep/core split, objectives
// written by the library after the last model writer, plan() told about the sweep list).
// ---------------------------------------------------------------------------

describe('plan.md spec path (plan-from-spec)', () => {
  const raw = read(CORE_PLAN);
  const specPath = flat((raw.split('### 2g.')[1] || '').split('\n---')[0]);
  const lockStep = flat((raw.split('## Step 6a')[1] || '').split('\n---')[0]);
  const step7 = flat((raw.split('## Step 7:')[1] || '').split('\n## Readout')[0]);

  test('sits at the end of Step 2, applies only when extract finds criteria', () => {
    expect(specPath).not.toBe('');
    expect(raw.indexOf('### 2g.')).toBeGreaterThan(raw.indexOf('### 2f.'));
    expect(raw.indexOf('### 2g.')).toBeLessThan(raw.indexOf('## Step 3:'));
    expect(specPath).toMatch(/spec-scope\.js extract --file <spec> --section "<section heading>"/);
    expect(specPath).toMatch(/`\[\]`[^.]*does not apply/);
  });

  test('the scope is locked: verbatim ids, nothing added, a wrong-looking one is an owner-only question', () => {
    expect(specPath).toMatch(/scope is locked/i);
    expect(specPath).toMatch(/verbatim with its id/);
    expect(specPath).toMatch(/nothing is added, reworded, merged, narrowed or widened/i);
    expect(specPath).toMatch(/owner-only open question quoting the spec line/);
  });

  test('the exit test passes prdWouldHaveContent false', () => {
    expect(specPath).toMatch(/prdWouldHaveContent: false/);
  });

  test('classifies by the owner\'s three conditions, in the owner\'s words', () => {
    expect(specPath).toContain(
      '"no file shared with the core, no dependency on it, no auth/data/shared-contract change"'
    );
    expect(specPath).toMatch(/independent low-risk finding/);
  });

  test('uncertain, guarded and open-question criteria stay in the core; guards sit outside the split', () => {
    expect(specPath).toMatch(/uncertain, guarded or open-question criteria stay in the core/i);
    expect(specPath).toMatch(/guards? (are|is) outside the split/i);
  });

  test('Step 4 weighs the core only', () => {
    expect(specPath).toMatch(/Step 4 weighs the core only/);
  });

  test('the sweep list is written by render-sweep, never typed', () => {
    expect(specPath).toMatch(/spec-scope\.js render-sweep --spec <spec> --section "<section heading>" --ids <swept ids> --core-trd docs\/TRD\/<slug>\.md --out docs\/plan\/<slug>\.sweep\.md/);
    expect(specPath).toMatch(/never types criterion text/);
  });

  test('the investigation record carries the Source spec header and lists only core criteria', () => {
    expect(specPath).toMatch(/investigation record[^.]*`\*\*Source spec\*\*: <spec path> § <section heading>`/);
    expect(specPath).toMatch(/lists only the core criteria/);
  });

  test('all swept: no TRD; all core: no sweep file', () => {
    expect(specPath).toMatch(/every criterion is swept[^.]*no TRD/i);
    expect(specPath).toMatch(/every criterion is core[^.]*no sweep file/i);
  });

  test('plan() is called with sweepList and coreTrd', () => {
    expect(specPath).toMatch(/`sweepList`/);
    expect(specPath).toMatch(/`coreTrd`/);
    expect(step7).toMatch(/"sweepList": true/);
    expect(step7).toMatch(/"coreTrd": true/);
    expect(step7).not.toMatch(/never chains/);
    expect(step7).toMatch(/With `--implement` and an empty brake it returns `chain: true` with `chainSkill: null`/);
  });

  test('Step 7 reads §5b on its own when there is no core TRD, and passes its status', () => {
    expect(step7).not.toMatch(/skip it and pass/);
    expect(step7).toMatch(/no core TRD[\s\S]{0,120}Read §5b on its own/);
    expect(step7).toMatch(/read-never-unattended \.claude\/rules\/verification\.md/);
    expect(step7).toMatch(/Pass its `status` as `neverUnattendedStatus`/);
  });

  describe('Step 7a: the sweep chain', () => {
    const chain = flat((raw.split('### Step 7a')[1] || '').split('\n## Readout')[0]);
    const idx = (re) => chain.search(re);
    // Guarded like `chain`: a reworded marker yields '' and fails the tests that read it,
    // instead of a TypeError at collection time that takes the whole suite down.
    const between = (start, end) => (chain.split(start)[1] || '').split(end)[0];
    const loop = between('**Loop.**', '**`fold-back`**');
    const fold = between('**`fold-back`**', '**`commit`.**');
    const commit = between('**`commit`.**', '**`stop`.**');

    test('switches to the feature branch before /sweep, then prints the handoff line', () => {
      expect(chain).not.toBe('');
      expect(chain).toMatch(/git switch feature\/<slug>\/impl 2>\/dev\/null \|\| git switch -c feature\/<slug>\/impl/);
      expect(idx(/\*\*Branch\.\*\*/)).toBeLessThan(idx(/\*\*Loop\.\*\*/));
      expect(chain).toMatch(/print `handoffLine`/);
    });

    test('sweepChainNext is the only sequencer and plan.md reads coreTrdExists, not fix-plan.js', () => {
      expect(chain).toMatch(/`sweepChainNext` in `fix-plan\.js` is the only sequencer/);
      expect(chain).toMatch(/Immediately before every call, check whether `docs\/TRD\/<slug>\.md` exists[^.]*`coreTrdExists`/);
      expect(chain).toMatch(/`fix-plan\.js` never looks/);
    });

    test('the call payload carries exactly the SWEEP_CHAIN_INPUTS keys', () => {
      const { SWEEP_CHAIN_INPUTS } = require('../lib/fix-plan');
      expect(chain).toMatch(/exactly the keys in `SWEEP_CHAIN_INPUTS`/);
      // Every key is named somewhere in the step, so the prose cannot drift from the list.
      for (const key of SWEEP_CHAIN_INPUTS.filter((k) => k !== 'after')) {
        expect(chain).toContain(key);
      }
      expect(chain).toContain('`after`');
    });

    test('--chained appears on the sweep and verify calls only', () => {
      expect(chain).toMatch(/those args are the only calls that carry `--chained`/);
      expect(chain).not.toMatch(/chainSteps\.implement[^.]*--chained/);
      const { plan } = require('../lib/fix-plan');
      // plan() refuses an implementing hand-off whose records are not on disk.
      const root = fs.mkdtempSync(path.join(require('os').tmpdir(), 'surface-plan-'));
      let r;
      try {
        for (const f of ['docs/TRD/s.md', 'docs/plan/s.sweep.md']) {
          fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
          fs.writeFileSync(path.join(root, f), '# record\n');
        }
        r = plan({ weight: 'small', route: 'plan', implement: true, kind: 'defect', slug: 's', root,
          sweepList: true, coreTrd: true, neverUnattendedHit: [], neverUnattendedStatus: 'none' });
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
      expect(r.chainSteps.sweep.args).toMatch(/--chained/);
      expect(r.chainSteps.verify.args).toMatch(/--chained/);
      expect(r.chainSteps.implement.args).not.toMatch(/--chained/);
    });

    test('state file must be newer than the step start; otherwise no outcome', () => {
      expect(chain).toMatch(/Before `\/verify-build`, record the time/);
      expect(chain).toMatch(/only if it is newer than the time recorded/);
      expect(chain).toMatch(/not newer is no outcome: pass `null`/);
      expect(chain).toMatch(/exactly `satisfied`/);
    });

    test('changed files compare status lines and content hashes with --untracked-files=all', () => {
      expect(chain).toMatch(/git status --porcelain --untracked-files=all/);
      expect(chain).toMatch(/git hash-object/);
      expect(chain).toMatch(/status line is new or different, or its `git hash-object` differs/);
      expect(chain).toMatch(/already dirty before the sweep[^.]*readout names it/);
    });

    test('fold-back runs in Step 6a order, once, and never re-runs /sweep', () => {
      expect(fold).not.toBe('');
      const order = [/render-sweep[^;]*--core-trd docs\/TRD\/<slug>\.md/, /task row and grounding block/,
        /`audit-trd` once more, at medium only/, /`render-objectives`/, /§5a\.1's checks/,
        /Step 6a's `check`/, /never-unattended check on the core TRD/];
      let at = -1;
      for (const re of order) {
        const m = fold.search(re);
        expect(m).toBeGreaterThan(at);
        at = m;
      }
      expect(fold).toMatch(/skipped when no sweep id remains/);
      expect(fold).toMatch(/at most once per run and never re-runs `\/sweep`/);
    });

    test('commit stages by pathspec, never git add -A, and skips when nothing is staged', () => {
      expect(commit).not.toBe('');
      expect(commit).toMatch(/git add -- <list>/);
      expect(commit).toMatch(/git commit -m "[^"]*" -- <list>/);
      expect(commit).toMatch(/never\s+`git add -A`/);
      expect(commit).not.toMatch(/git add -A`?\s+then/);
      expect(commit).toMatch(/git diff --cached --quiet -- <list>/);
      expect(commit).toMatch(/skip the commit/);
    });

    describe('the never-unattended brake in the chain', () => {
      test('commit runs the brake over the whole list, quoted, with the sweep file and sweep directory', () => {
        expect(commit).toMatch(/check-never-unattended --files "<changed,paths>,<sweep file>,\.trd-state\/<slug>-sweep\/" \.claude\/rules\/verification\.md/);
        expect(commit).toMatch(/run the brake over that whole list\*\*, not just the changed paths/);
      });

      test('commit runs the brake before git add and git commit', () => {
        const brake = commit.search(/check-never-unattended --files/);
        expect(brake).toBeGreaterThanOrEqual(0);
        expect(brake).toBeLessThan(commit.search(/git add --/));
        expect(brake).toBeLessThan(commit.search(/git commit -m/));
        expect(commit).toMatch(/\*\*Before `git add`, run the brake/);
      });

      test('a hit or an invalid status stages and commits nothing and ends COMMAND STUCK: /plan', () => {
        expect(commit).toMatch(/When `hits` is non-empty or `status` is `invalid`, do not stage or commit/);
        expect(commit).toMatch(/leave the fixes uncommitted/);
        expect(commit).toMatch(/print the readout naming the matched paths \(or the invalid list\)/);
        expect(commit).toMatch(/end with `COMMAND STUCK: \/plan`/);
        expect(commit).toMatch(/notify-complete\.sh "plan" "stuck"/);
        // the stop clause precedes the staging clause, so a hit never reaches git add
        expect(commit.search(/do not stage or commit/)).toBeLessThan(commit.search(/git add --/));
      });

      test('the changed-paths brake is scoped to the loop, quoted, and feeds sweepNeverUnattended*', () => {
        expect(loop).toMatch(/\*\*The brake over the changed paths\*\*/);
        expect(loop).toMatch(/check-never-unattended --files "<changed,paths>" \.claude\/rules\/verification\.md/);
        expect(loop).toMatch(/pass `hits` as `sweepNeverUnattendedHit` and `status` as `sweepNeverUnattendedStatus`/);
        expect(loop).toMatch(/Always quote the list: when the sweep changed nothing it is `--files ""`/);
        expect(loop).toMatch(/before `verify`'s and `fold-back`'s next call/);
      });

      test('fold-back runs the core-TRD brake and passes coreNeverUnattendedHit and Status', () => {
        expect(fold).toMatch(/check-never-unattended docs\/TRD\/<slug>\.md \.claude\/rules\/verification\.md/);
        expect(fold).toMatch(/passed as `coreNeverUnattendedHit` and `coreNeverUnattendedStatus`/);
      });
    });

    test('stop prints readout and banner and notifies; implement hands off and emits nothing', () => {
      expect(chain).toMatch(/\*\*`stop`\.\*\* Print the readout, then the returned `banner` and `bannerBody`, and run `\.claude\/hooks\/notify-complete\.sh "plan"/);
      expect(chain).toMatch(/\*\*`implement`\.\*\* Run the `implement` step's `Skill\(\)` and emit nothing after it/);
    });

    test('the "run is over" sentence applies to the implement step only', () => {
      expect(step7).toMatch(/after the `implement` step's `Skill\(\)`[^.]*returns, the run is over\. Emit nothing/);
      expect(step7).toMatch(/This applies to that step only/);
      expect(step7).not.toMatch(/when it does, the run is over/);
    });

    test('the generic chainSkill row is guarded against chainSkill: null', () => {
      expect(step7).toMatch(/when `chainSkill` is not `null`: `Skill\(\{ skill: chainSkill, args: chainArgs \}\)`/);
    });
  });

  test('Step 6a runs after audit-trd (medium) and after Step 6 (small), after the last model writer', () => {
    expect(lockStep).not.toBe('');
    expect(raw.indexOf('## Step 6a')).toBeGreaterThan(raw.indexOf('## Step 6:'));
    expect(raw.indexOf('## Step 6a')).toBeLessThan(raw.indexOf('## Step 7:'));
    expect(lockStep).toMatch(/after `audit-trd` at medium/);
    expect(lockStep).toMatch(/after Step 6's findings are applied at small/);
    expect(lockStep).toMatch(/last model writer/);
  });

  test('Step 6a runs render-objectives --trd and then check, and a failure stops the plan naming each problem', () => {
    expect(lockStep).toMatch(/spec-scope\.js render-objectives --spec <spec> --section "<section heading>" --ids <core ids> --trd docs\/TRD\/<slug>\.md/);
    const checkAt = lockStep.indexOf('spec-scope.js check');
    expect(checkAt).toBeGreaterThan(lockStep.indexOf('spec-scope.js render-objectives'));
    expect(lockStep).toMatch(/--sweep docs\/plan\/<slug>\.sweep\.md --trd docs\/TRD\/<slug>\.md/);
    expect(lockStep).toMatch(/COMMAND STUCK: \/plan/);
    expect(lockStep).toMatch(/naming each (problem|id)/);
  });

  test('Step 5b points at Step 6a before Step 7', () => {
    const fiveB = flat(raw.split('### 5b.')[1].split('## Step 6:')[0]);
    expect(fiveB).toMatch(/Step 6a/);
  });

  test('plan.md is still byte-identical to its mirror', () => {
    expect(read(CLAUDE_PLAN)).toBe(raw);
  });
});

// ---------------------------------------------------------------------------
// plan-from-spec FIX-004: /sweep keeps every criterion accounted for.
// ---------------------------------------------------------------------------

describe('sweep.md criterion accounting (plan-from-spec)', () => {
  const raw = read(path.join(path.dirname(CORE_PLAN), 'sweep.md'));
  const step = flat((raw.split('## Step 3a:')[1] || '').split('\n## Step 4')[0]);

  test('sits between attestation and recording, and applies only with criterion ids', () => {
    expect(step).not.toBe('');
    expect(raw.indexOf('## Step 3a:')).toBeGreaterThan(raw.indexOf('## Step 3:'));
    expect(raw.indexOf('## Step 3a:')).toBeLessThan(raw.indexOf('## Step 4:'));
    expect(step).toMatch(/without criterion ids skips this whole step/);
  });

  test('every id lands in fixed, already fine or failed; deferred or too-big is STUCK', () => {
    expect(step).toMatch(/exactly one of: fixed \(attested\), already fine, or failed/);
    expect(step).toMatch(/COMMAND STUCK: \/sweep[^.]*is not a sweep item[^.]*re-run `\/plan`/);
  });

  test('writes sweep-result.json mapping criterion id to changed files', () => {
    expect(step).toMatch(/\.trd-state\/<slug>-sweep\/sweep-result\.json/);
    expect(step).toMatch(/"fixed": \{ "AC-4\.1": \[/);
    expect(step).toMatch(/whether or not the run ends STUCK/);
  });

  test('runs overlap against the core TRD and stops on any shared file', () => {
    expect(step).toMatch(/spec-scope\.js overlap --sweep-files <every changed file, comma-separated> --trd <core TRD>/);
    expect(step).toMatch(/`\*\*Core TRD\*\*:` line/);
    expect(step).toMatch(/Unless it is `none`/);
    expect(step).toMatch(/Any shared file ends the run `COMMAND STUCK: \/sweep`/);
  });

  test('sweep.md is byte-identical to its mirror', () => {
    expect(read(path.join(path.dirname(CLAUDE_PLAN), 'sweep.md'))).toBe(raw);
  });
});

// ---------------------------------------------------------------------------
// plan-sweep-chain FIX-003: /sweep --chained, called as a step of /plan --implement.
// ---------------------------------------------------------------------------

describe('sweep.md --chained (plan-sweep-chain)', () => {
  const raw = read(path.join(path.dirname(CORE_PLAN), 'sweep.md'));
  const step1 = flat(raw.split('## Step 1:')[1].split('\n## Step 2')[0]);
  const step3a = flat(raw.split('## Step 3a:')[1].split('\n## Step 4')[0]);
  const step4 = flat(raw.split('## Step 4:')[1].split('\n## Readout')[0]);
  const completion = flat(raw.split('## Completion signal')[1].split('\n## Autonomous')[0]);

  test('argument-hint lists --chained', () => {
    expect(raw.split('\n')[3]).toMatch(/^argument-hint:.*\[--chained\]/);
  });

  test('Step 1 strips --chained and --project before reading the list', () => {
    expect(step1).toMatch(/Strip the flags first\.\*\* Remove `--chained` and `--project <dir>`/);
    expect(step1).toMatch(/`<file> --chained` is not a readable path/);
  });

  test('--chained reads the fragments and hands them to the workflow', () => {
    expect(step1).toMatch(/read-never-unattended \.claude\/rules\/verification\.md/);
    expect(raw).toMatch(/fragments: \[/);
  });

  test('--chained keeps the read paths and defers items touching them; unchained passes no fragments', () => {
    expect(step1).toMatch(/Under `--chained`, read the owner's never-unattended fragments once/);
    expect(step1).toMatch(/and keep its `paths`/);
    expect(raw).toMatch(/fragments: \[<the `paths` list, under --chained only>\]/);
    expect(flat(raw)).toMatch(/With `fragments`, triage and every fixer are told to defer any item whose fix would touch a path containing one; leave it out without `--chained`/);
  });

  test('Step 3a always writes notSweepItems and overlap; chained records instead of STUCK', () => {
    expect(step3a).toMatch(/"notSweepItems": \["AC-4\.3"\]/);
    expect(step3a).toMatch(/"overlap": \{ "AC-4\.2": \["src\/shared\.ts"\] \}/);
    expect(step3a).toMatch(/always written, empty when there are none/);
    expect(step3a).toMatch(/Under `--chained` it does not end the run/);
    expect(step3a).toMatch(/Under `--chained`\*\* record each in `overlap`/);
  });

  test('the STUCK wording still applies without --chained', () => {
    expect(step3a).toMatch(/end the run `COMMAND STUCK: \/sweep` with the reason "`<id>` is not a sweep item/);
    expect(step3a).toMatch(/Any shared file ends the run `COMMAND STUCK: \/sweep`/);
  });

  test('Step 4 records no discovery for folded ids', () => {
    expect(step4).toMatch(/Under `--chained`, skip the ids listed in `notSweepItems` or `overlap`/);
  });

  test('chained ends on the RETURN line with no banner and no notify-complete.sh', () => {
    expect(completion).toMatch(/Under `--chained`\*\* there is no banner and no `notify-complete\.sh`/);
    expect(completion).toContain(
      '[STATUS: /sweep] RETURN → <n> fixed, <n> already fine, <n> not sweep items, <n> overlapping, <n> failed'
    );
    // the unchained banner and notify call are still there
    expect(completion).toMatch(/Without `--chained`:/);
    expect(completion).toContain('COMMAND COMPLETE: /sweep');
    expect(completion).toContain('notify-complete.sh "sweep" "complete"');
  });

  test('workflow mirror is byte-identical', () => {
    const core = read(path.join(REPO, 'packages/core/workflows/sweep.js'));
    expect(read(path.join(REPO, '.claude/workflows/sweep.js'))).toBe(core);
  });
});

// ---------------------------------------------------------------------------
// plan-from-spec FIX-005: a sweep file or a `**Source spec**:` TRD is verified from spec-scope
// criteria (never derived); a sweep file runs as <slug>-sweep, one iteration, no fix loop.
// ---------------------------------------------------------------------------

describe('verify-build.md verifies spec-sourced inputs without deriving', () => {
  const body = () => flat(commandText('verify-build'));
  const step3a = () => body().split('### 3a.')[1].split('### 3b.')[0];

  test('both inputs write the definition with spec-scope.js criteria and skip the derive', () => {
    const s = step3a();
    expect(s).toMatch(/A spec-sourced input is never derived/);
    expect(s).toMatch(/a sweep file \(`\.sweep\.md`\), and a TRD whose header has a `\*\*Source spec\*\*: <path> § <section>` line/);
    expect(s).toMatch(/node \.claude\/lib\/spec-scope\.js criteria --spec <spec> --section <section> --ids <ids>/);
    expect(s).toMatch(/\*\*Source kind\*\*: spec/);
  });

  test('a sweep file runs as <slug>-sweep with cap 1 and prd set to the sweep file', () => {
    const s = step3a();
    expect(s).toMatch(/feature: "<slug>-sweep"`, `cap: 1`, `prd: <the sweep file's path>`/);
  });

  test('a sweep file skips the fix loop and never points at /refine-verification or /audit-build', () => {
    expect(step3a()).toMatch(/Skip the fix\s+loop entirely/);
    expect(step3a()).toMatch(/never point NEXT at `\/refine-verification` or `\/audit-build`/);
  });

  test('a sweep readout NEXT gives renderReport\'s steps as literal commands, core TRD from spec-scope.js source', () => {
    const readout = flat(body().split('## Readout')[1].split("## `--fix")[0]);
    expect(readout).toContain('node .claude/lib/spec-scope.js source --file <sweep file>');
    expect(readout).toContain(
      "\"commit the swept fixes, then build the core TRD named on the sweep file's `**Core TRD**:` line\""
    );
    expect(readout).toContain('`/implement-trd <coreTrd>`');
    expect(readout).toMatch(/When `coreTrd` is `none`, drop the `\/implement-trd` step/);
    expect(readout).toContain(
      '"re-run `/sweep <sweep file>` for the failed criteria, then `/verify-build <sweep file>`"'
    );
    expect(readout).toContain('Step 1 is `/sweep <sweep file>`, step 2 is `/verify-build <sweep file>`');
  });

  test('each met swept criterion is recorded in the CORE feature manifest, covering its changed files', () => {
    const s = step3a();
    expect(s).toMatch(/live-evidence\.js record --state-dir \.trd-state\/<core-slug>/);
    expect(s).toMatch(/--covers <that criterion's files from sweep-result\.json/);
    expect(s).toMatch(/sweep-result\.json/);
  });
});

// plan-sweep-chain FIX-004: `/verify-build <sweep file> --chained` is one step of /plan's run.
describe('verify-build.md --chained (a sweep file, or a TRD with --criteria)', () => {
  const body = () => flat(commandText('verify-build'));
  const section = () => body().split('## `--chained`')[1].split('## `--fix [plan-path]`')[0];

  test('flag is stripped before the path is read and honoured for a sweep file or a TRD with --criteria', () => {
    const b = body();
    expect(b).toMatch(/Strip it from the arguments before reading the path/);
    expect(b).toMatch(/honoured \*\*for a sweep file, or for a TRD run with `--criteria`\*\*/);
    expect(section()).toMatch(/with a TRD alone the flag is ignored/);
  });

  test('Step 2 asks nothing in any mode: the default is taken and recorded as a verification.md need', () => {
    const step2 = body().split('### 2. Preflight')[1].split('### 3. Read')[0];
    expect(step2).toMatch(/Nothing is asked in any mode \(D1\)/);
    expect(step2).toMatch(/under `--chained`/);
    expect(step2).toMatch(/kind: 'gap', blocksFeature: false, file: '\.claude\/rules\/verification\.md'/);
    expect(section()).toMatch(/Asks nothing, as in every mode/);
    expect(section()).toMatch(/No `AskUserQuestion` reaches the owner/);
  });

  test('ends with the RETURN line carrying the outcome and met-of-total, and no banner or notification', () => {
    const s = section();
    expect(s).toContain('[STATUS: /verify-build] RETURN → <outcome>, <met> of <total> met');
    expect(s).toMatch(/No banner, no `notify-complete\.sh`, no `PushNotification`/);
    expect(s).toMatch(/exactly `satisfied`/);
  });

  test('the report is still written and the evidence carry-over still runs', () => {
    const s = section();
    expect(s).toMatch(/Still does the work/);
    expect(s).toMatch(/verification-report\.md/);
    expect(s).toMatch(/evidence step in 3a.*still runs/);
  });

  test('output discipline and autonomy sections defer to it', () => {
    const b = body();
    expect(b.split('## Output discipline')[1]).toMatch(/Under `--chained` \(a sweep file, or a TRD with `--criteria`\) none of the rest of this section applies/);
    expect(b.split('## Autonomous-execution discipline')[1]).toMatch(/Under `--chained` and under the fix loop it asks the owner no questions from start to finish/);
  });

  test('without the flag the banner and notify-complete.sh instructions are intact', () => {
    const b = commandText('verify-build');
    expect(b).toContain('═══ COMMAND COMPLETE: /verify-build ═══');
    expect(b).toContain('.claude/hooks/notify-complete.sh "verify-build" "complete"');
  });
});

describe('functional-verification contract lists the spec source kind', () => {
  test('Source kind includes spec', () => {
    const c = contractText('functional-verification');
    expect(c).toMatch(/\*\*Source kind\*\*: prd \| reproduction \| intended-change \| behaviour-preserved \| spec/);
  });
});

// ---------------------------------------------------------------------------
// plan-from-spec FIX-006: a `**Source spec**:` TRD gets its definition from spec-scope criteria
// (Objectives ids plus the sweep file's ids), source_kind "spec", and no derive agent.
// ---------------------------------------------------------------------------

describe('implement-trd.md writes a spec-sourced definition without deriving (plan-from-spec)', () => {
  const body = () => flat(implementText());
  const step1 = () => body().split('**1. Resolve the PRD path**')[1].split('**2. Dispatch the derive pass')[0];

  test('the header check precedes the PRD fallbacks and applies only to a Source spec TRD', () => {
    const s = step1();
    expect(s).toMatch(/spec-scope\.js source --file <TRD>/);
    expect(s.indexOf('spec-scope.js source')).toBeLessThan(s.indexOf("1. Read the TRD's"));
    expect(s).toMatch(/applies \*\*only\*\* to a TRD with the `\*\*Source spec\*\*:` header/);
  });

  test('the library call carries Objectives ids plus the sweep file ids when it exists', () => {
    const s = step1();
    expect(s).toMatch(/spec-scope\.js criteria --spec <spec> --section <section> --ids <ids>/);
    expect(s).toMatch(/--out \.trd-state\/<feature>\/success-definition\.md/);
    expect(s).toMatch(/Objectives table, plus every id the sweep file lists when `docs\/plan\/<feature>\.sweep\.md` exists/);
  });

  test('records source_kind "spec" and skips the derive agent in that case only', () => {
    const s = step1();
    expect(s).toMatch(/source_kind: "spec"/);
    expect(s).toMatch(/skip step 2 and step 3's dispatch entirely\*\* \(no agent\)/);
    expect(body()).toMatch(/\(`prd` \| `spec` \| `reproduction`/);
  });

  test("swept criteria reuse evidence through §8.3's existing liveEvidence read", () => {
    expect(step1()).toMatch(/§8\.3's existing `liveEvidence` read/);
    expect(body()).toMatch(/liveEvidence,\s+\/\/ `node \.claude\/lib\/live-evidence\.js read/);
  });

  test('§8.1b reads the spec section as its source text for a spec source', () => {
    const s81b = body().split('### 8.1b')[1].split('### 8.2')[0];
    expect(s81b).toMatch(/For `source_kind: "spec"` the source text is the spec section/);
  });

  test('implement-trd.md mirror stays byte-identical', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
  });
});

// AMEND-003: audit-docs.md's NEXT (and its Stuck-case Next text) says what to do in words;
// the push-and-PR command text belongs in STATE, never as a NEXT step.
describe('audit-docs.md NEXT carries no shell command', () => {
  const CORE_AUDIT_DOCS = path.join(REPO, 'packages/core/commands/audit-docs.md');
  const CLAUDE_AUDIT_DOCS = path.join(REPO, '.claude/commands/audit-docs.md');
  const nextBullet = () => {
    const readout = read(CORE_AUDIT_DOCS).split('\n## Readout')[1].split('\n## Output discipline')[0];
    const at = readout.indexOf('- **NEXT**');
    expect(at).toBeGreaterThan(-1);
    return flat(readout.slice(at));
  };

  test('the NEXT bullet names push and PR in words and has no git push / gh pr text', () => {
    const next = nextBullet();
    expect(next).toMatch(/push that branch and open a pull request/);
    expect(next).not.toMatch(/\bgit (push|switch|checkout|branch)\b/);
    expect(next).not.toMatch(/\bgh pr\b/);
  });

  test('STATE carries the printed push-and-PR command text', () => {
    const state = flat(read(CORE_AUDIT_DOCS).split('- **STATE**')[1].split('- **DECISIONS**')[0]);
    expect(state).toMatch(/push-and-PR command text/);
  });

  test('the stuck-case Next text gives no git command', () => {
    const text = read(CORE_AUDIT_DOCS);
    expect(text).not.toMatch(/\bgit (switch|checkout|branch -[dD])\b/);
  });

  test('mirror is byte-identical', () => {
    expect(read(CLAUDE_AUDIT_DOCS)).toBe(read(CORE_AUDIT_DOCS));
  });
});

// audit-docs-prd-handling FIX-005: the readout names skipped PRDs, the confirm list, broken
// non-goals and changelog defects, and the .claude/ copies of the command and libs match.
describe('audit-docs.md readout covers PRD handling', () => {
  const CORE_AUDIT_DOCS = path.join(REPO, 'packages/core/commands/audit-docs.md');
  const step7 = () => flat(read(CORE_AUDIT_DOCS).split('### 7. Read the outcome')[1].split('## Stuck cases')[0]);
  const readoutSection = (name, next) =>
    flat(read(CORE_AUDIT_DOCS).split('\n## Readout')[1].split(name)[1].split(next)[0]);

  test('step 7 collects behaviour changes, broken non-goals and changelog defects', () => {
    const text = step7();
    expect(text).toMatch(/behaviourChanges/);
    expect(text).toMatch(/brokenNonGoals/);
    expect(text).toMatch(/changelogDefects/);
    expect(text).toMatch(/skipped TRDs and PRDs/);
  });

  test('STATE names skipped PRDs in-flight and the old TRD-only wording is gone', () => {
    const state = readoutSection('- **STATE**', '- **DECISIONS**');
    expect(state).toMatch(/TRDs and PRDs skipped/);
    expect(state).toMatch(/in-flight/);
    expect(state).not.toMatch(/; TRDs skipped, with the reason/);
  });

  test('ISSUES carries the confirm list, because confirming is the owner\'s action, and STATE does not', () => {
    const issues = readoutSection('- **ISSUES**', '- **NEXT**');
    expect(issues).toMatch(/listed\s+to confirm/);
    expect(issues).toMatch(/behaviourChanges/);
    const state = readoutSection('- **STATE**', '- **DECISIONS**');
    expect(state).not.toMatch(/confirm/i);
  });

  test('ISSUES names broken non-goals and changelog defects', () => {
    const issues = readoutSection('- **ISSUES**', '- **NEXT**');
    expect(issues).toMatch(/non-goal/);
    expect(issues).toMatch(/brokenNonGoals/);
    expect(issues).toMatch(/changelog/);
    expect(issues).toMatch(/changelogDefects/);
  });

  test('libs are byte-identical to their .claude/ mirrors', () => {
    for (const f of ['assemble', 'apply', 'deliver']) {
      const name = `docs-audit-${f}.js`;
      expect(read(path.join(REPO, '.claude/lib', name))).toBe(read(path.join(REPO, 'packages/core/lib', name)));
    }
  });
});

// ---------------------------------------------------------------------------
// VMP-B005: the must-pass plumbing in both commands.
// ---------------------------------------------------------------------------

describe('must-pass is plumbed through both commands (VMP-B005)', () => {
  const impl = () => implementText();
  const vb = () => commandText('verify-build');

  test('implement-trd runs the objectives and must-pass-coverage CLIs and passes their output unchanged', () => {
    expect(impl()).toMatch(/spec-scope\.js objectives --trd/);
    expect(impl()).toMatch(/must-pass-coverage[\s\\]+--trd <TRD>[\s\\]+--definition/);
    expect(impl()).toMatch(/spec-scope\.js criteria[^`]*--trd <TRD>/);
  });

  test('the deriver gets objectives as id plus text only, no TRD path', () => {
    expect(impl()).toMatch(/id and text only/);
    expect(impl()).not.toMatch(/nothing else — no TRD path, no TRD excerpt, no task list/);
  });

  test('both readouts carry the Must pass STATE line with its none-declared form', () => {
    for (const src of [flat(impl()), flat(vb())]) {
      expect(src).toMatch(/Must pass: none declared in the TRD's Objectives/);
      expect(src).toMatch(/Must pass: \{?<?k\}? of \{?<?n\}? proven/);
    }
  });

  test('NEXT routes must-pass-unproven to refine-verification then verify-build in renderReport wording', () => {
    for (const src of [flat(impl()), flat(vb())]) {
      expect(src).toMatch(/stalled\/stuck\/unbuilt\/insufficient-coverage\/must-pass-unproven|`insufficient-coverage`, `must-pass-unproven`|insufficient-coverage` or `must-pass-unproven/);
      expect(src).toMatch(/refine the plan\s+with `\/refine-verification` \(add `--auto` to let an agent answer\), then run\s+`\/verify-build`/);
    }
  });

  test('the fix loop never records must-pass-unproven as a failing row', () => {
    expect(vb()).toMatch(/`insufficient-coverage` and `must-pass-unproven` included/);
  });
});

describe('report publish sequence (verification-report-images D10): one written sequence, in §9.0a', () => {
  const implSection = () => flat(implementText().split('### 9.0a')[1].split('### 9.1')[0]);
  const vbLink = () => flat(commandText('verify-build').split('### Artifact link')[1]);
  const vbReportParagraph = () => vbLink().split('Then, under the same switch')[0];

  test('§9.0a names report-publish-plan, --published-file and a files listing', () => {
    expect(implSection()).toMatch(/report-publish-plan/);
    expect(implSection()).toMatch(/--published-file/);
    expect(implSection()).toMatch(/scope: "files"/);
  });

  test('§9.0a writes the one ISSUES line when the listing fails', () => {
    expect(implSection()).toMatch(/report images not updated: could not list the published artifact/);
  });

  test('§9.0a never sends a files map to a stored URL without a successful listing', () => {
    expect(implSection()).toMatch(/never (send|sends) a `files` map[^.]*without a (successful|fresh) listing/i);
  });

  test("/verify-build's report paragraph defers to §9.0a", () => {
    expect(vbReportParagraph()).toMatch(/identical to `\/implement-trd` §9\.0a — read that section and follow it/i);
  });

  test("/verify-build no longer carries its own bare report publish call", () => {
    expect(commandText('verify-build')).not.toContain(
      'Artifact({ file_path: ".trd-state/<feature>/verification-report.md", icon: "check" })'
    );
  });

  test("/verify-build step 6's republish points at the Artifact link section", () => {
    const step6 = flat(commandText('verify-build').split('6. **Render and close.**')[1].split('Its `criteria` input')[0]);
    expect(step6).toMatch(/republish it.*publish --kind verification-report.*Artifact link/i);
  });
});

// ---------------------------------------------------------------------------
// artifact-manifest FIX-002: commands record through artifacts.js, never by hand.
// ---------------------------------------------------------------------------
describe('no command tells the model to edit artifacts.json by hand', () => {
  const COMMANDS_DIR = path.join(REPO, 'packages/core/commands');
  const HAND_EDIT = [
    /Store the returned URL back into/,
    /artifacts\.json's .* key/,
    /reusing the stored URL from `\.trd-state\/<feature>\/artifacts\.json`/,
    /under its own name in `artifacts\.json`/,
    /under the skill's own name in `artifacts\.json`/,
  ];
  const files = fs.readdirSync(COMMANDS_DIR).filter((f) => f.endsWith('.md'));

  test.each(files)('%s has no hand-edit instruction', (f) => {
    const text = flat(commandText(path.basename(f, '.md')));
    for (const re of HAND_EDIT) expect(text).not.toMatch(re);
  });
});

describe('prd/trd/audit-build commands record through artifacts.js', () => {
  const cases = [
    ['create-prd', 'prd', '/create-prd'],
    ['refine-prd', 'prd', '/refine-prd'],
    ['create-trd', 'trd', '/create-trd'],
    ['refine-trd', 'trd', '/refine-trd'],
    ['plan', 'trd', '/plan'],
    ['audit-build', 'audit-build', '/audit-build'],
  ];
  test.each(cases)('%s names record, --kind %s and --command %s', (cmd, kind, command) => {
    const text = flat(commandText(cmd));
    expect(text).toContain('artifacts.js record');
    expect(text).toContain('artifacts.js get');
    expect(text).toContain(`--kind ${kind}`);
    expect(text).toContain(`--command ${command}`);
    expect(text).toMatch(/no command writes `artifacts\.json` by hand/i);
  });

  test('audit-build no longer uses the audit-build-report key and commits artifacts.json unconditionally', () => {
    const text = flat(commandText('audit-build'));
    expect(text).not.toMatch(/audit-build-report` key|under\s+`audit-build-report`/);
    expect(text).not.toMatch(/When "Publish it" just changed `artifacts\.json`/);
    expect(text).toMatch(/The manifest is a record too: it is not committed/);
    expect(text).not.toMatch(/git add \.trd-state\/<feature>\/artifacts\.json/);
  });
});

// artifact-manifest FIX-003: /audit-prd and /audit-trd write a report file, then record it.
describe.each([
  ['audit-prd', 'PRD'],
  ['audit-trd', 'TRD'],
])('%s writes and records its report', (cmd, doc) => {
  const text = flat(read(path.join(REPO, 'packages/core/commands', `${cmd}.md`)));

  test('names the report path under .trd-state/<feature>/', () => {
    expect(text).toContain(`.trd-state/<feature>/${cmd}-report.md`);
    expect(text).toMatch(/basename without (its )?extension/);
  });

  test('writes right after the workflow returns, before the readout', () => {
    expect(text).toMatch(/Right after the workflow call above returns[^.]*before printing the readout/);
  });

  test('report order: VERDICT line, header with date, commit, document path, source, then the readout verbatim', () => {
    expect(text).toContain("<the readout's VERDICT: line, copied");
    expect(text).toContain('# Audit report: <feature>');
    expect(text).toContain('- Date: <YYYY-MM-DD>');
    expect(text).toContain('git rev-parse --short HEAD');
    expect(text).toContain(`- ${doc}: <${doc.toLowerCase()} path>`);
    expect(text).toContain('- Source: <source path, or "none">');
    const i = (s) => text.indexOf(s);
    expect(i('VERDICT: line, copied')).toBeLessThan(i('# Audit report: <feature>'));
    expect(i('# Audit report: <feature>')).toBeLessThan(i('- Source: <source path'));
    expect(i('- Source: <source path')).toBeLessThan(i('the readout, verbatim'));
  });

  test('one text, written once, printed as written', () => {
    expect(text).toContain('One text, written once, printed as written.');
  });

  test(`asks the resolver with --kind ${cmd}, then records through artifacts.js, clearing the link on publish: off`, () => {
    expect(text).toContain(`node .claude/lib/artifacts.js publish --kind ${cmd}`);
    expect(text).toContain('--requested');
    expect(text).toContain('`publish: on`');
    expect(text).toContain('`publish: off (…)`');
    expect(text).not.toMatch(/never published/);
    expect(text).not.toContain('publishArtifacts');
    expect(text).toContain(
      `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind ${cmd} --path .trd-state/<feature>/${cmd}-report.md --command /${cmd} --url ""`,
    );
  });

  test('a failed write or record is one line in STATE, never STUCK; no commit step', () => {
    expect(text).toMatch(/failed write or record is one line in STATE; it never turns the run STUCK/);
  });

  test('both copies are byte-identical', () => {
    expect(bodies(cmd, 'claude')).toEqual(bodies(cmd));
  });
});

// artifact-manifest FIX-004: success-definition, verification-plan, verification-report and
// check pages are recorded through artifacts.js; stored URLs are read through `get`.
describe('verification commands record and read through artifacts.js', () => {
  const REC = 'node .claude/lib/artifacts.js record --state-dir .trd-state/<feature>';
  const GET = 'node .claude/lib/artifacts.js get --state-dir .trd-state/<feature>';
  const implement = flat(implementText());
  const verify = flat(commandText('verify-build'));
  const refine = flat(read(path.join(REPO, 'packages/core/commands/refine-verification.md')));
  const between = (t, a, b) => t.split(a)[1].split(b)[0];

  test('/implement-trd §8.1 Present branch records the success definition', () => {
    const sec = between(implement, 'Present → first record the file', '### 8.1b');
    expect(sec).toContain(`${REC} --kind success-definition --path .trd-state/<feature>/success-definition.md --command /implement-trd`);
  });

  test('/verify-build records the success definition (present or derived)', () => {
    expect(verify).toContain(`${REC} --kind success-definition --path .trd-state/<feature>/success-definition.md --command /verify-build`);
    // The record call sits in the "Record the success definition" paragraph, not elsewhere.
    const para = between(verify, '**Record the success definition.**', '### 3b.');
    expect(para).toContain('--kind success-definition');
  });

  test('/verify-build records it on the spec-scope path too', () => {
    const spec = between(verify, '**A spec-sourced input is never derived.**', '**A sweep file runs as its own feature');
    expect(spec).toContain('Record the success definition');
    expect(verify).toMatch(/\*\*Record the success definition\.\*\* Once the file exists, whether found present at step 3, written by the spec-scope path or just derived/);
  });

  test('/refine-verification records the plan after writing it, clearing any stale link', () => {
    expect(refine).toContain(`${REC} --kind verification-plan --path .trd-state/<feature>/verification-plan.md --command /refine-verification --url ""`);
    expect(refine).not.toContain(`${GET} --kind verification-plan`);
    expect(refine).not.toMatch(/keeps a stored URL/);
  });

  test('/implement-trd §9.0a reads the report URL via get and records the report outside the publish switch', () => {
    const sec = between(implement, '### 9.0a Artifact link', '### 9.1');
    expect(sec).toContain(`${GET} --kind verification-report`);
    expect(sec).toContain(`${REC} --kind verification-report --path .trd-state/<feature>/verification-report.md --command /implement-trd`);
    expect(sec).toMatch(/whether or not publishing is on|publishing is off/i);
    expect(sec).toMatch(/--url <returned URL>/);
    expect(sec).toContain('--kind <skill> --path <pagesDir>/<skill>/index.html --command /implement-trd');
    expect(sec).toContain(`${GET} --kind <skill>`);
    expect(sec).toMatch(/empty output means no stored URL|With no stored `verification-report` URL/);
  });

  test('/verify-build Artifact link records report and pages with --command /verify-build', () => {
    const sec = between(verify, '### Artifact link', 'Emit the link ABOVE the banner');
    expect(sec).toContain(`${GET} --kind verification-report`);
    expect(sec).toContain(`${REC} --kind verification-report --path .trd-state/<feature>/verification-report.md --command /verify-build`);
    expect(sec).toContain('--kind <skill> --path <pagesDir>/<skill>/index.html --command /verify-build');
  });

  test('/implement-trd §8.1b step 5 reads each skill URL through get', () => {
    const sec = between(implement, '5. **Collect the texts and comments.**', '6. **Add the rows');
    expect(sec).toContain('artifacts.js get');
    expect(sec).toContain('--kind <skill>');
    expect(sec).not.toContain('artifacts.json');
  });

  test('/verify-build fix-loop step 4 reads stored URLs through get', () => {
    const sec = between(verify, '4. **Verify.**', '5. **Close the round.**');
    expect(sec).toContain('artifacts.js get');
    expect(sec).not.toMatch(/artifacts\.json/);
  });

  test.each(['implement-trd', 'verify-build', 'refine-verification'])('%s copies are byte-identical', (cmd) => {
    expect(bodies(cmd, 'claude')).toEqual(bodies(cmd));
  });
});

// ---------------------------------------------------------------------------
// VPRE-B005 (verification-preflight D1, D11, D14, D15, D17): §3.6a classifies policy only and
// asks nothing; --sweep-flag is parsed; the loop's setup result reaches Step 9.
// ---------------------------------------------------------------------------

describe('implement-trd.md verification-preflight surface (VPRE-B005)', () => {
  const src = () => implementText();
  const s36a = () => src().split('### 3.6a Preflight the environment')[1].split('### 3.7')[0];
  const s81a = () => src().split('### 8.1a Resolve criteria to environments and lanes')[1].split('### 8.3')[0];
  const step9 = () => src().split('## Step 9: Completion')[1].split('## Step 10:')[0];

  test('needs-owner-declined appears nowhere, and no AskUserQuestion is reachable from §3.6a or §8.1a', () => {
    expect(src()).not.toMatch(/needs-owner-declined/);
    expect(s36a()).not.toMatch(/AskUserQuestion/);
    expect(flat(s36a())).not.toMatch(/ONLY legitimate/);
    expect(s81a()).not.toMatch(/AskUserQuestion\`? (here|is)/);
    expect(flat(s81a())).not.toMatch(/already asked/);
    expect(flat(implementText())).not.toMatch(/ask its one batched question a second time/);
  });

  test('§3.6a classifies policy only: no reachability probe and no hand-started service in a bucket', () => {
    const t = flat(s36a());
    expect(t).toMatch(/\*\*usable\*\* — §1 declares it and lets the loop exercise it, and the tooling and credentials/);
    expect(t).toMatch(/does not mean "it is up"/);
    expect(t).not.toMatch(/started by hand/);
    expect(t).not.toMatch(/it is reachable/);
    expect(t).not.toMatch(/resolve whether it can be reached/);
    expect(t).not.toMatch(/caught before the phase loop/);
  });

  test('§3.6a persists needs-owner with need and default, and the target', () => {
    const t = s36a();
    expect(t).toMatch(/"usable" \| "unusable" \| "needs-owner"/);
    expect(t).toMatch(/need: "<what the owner must do>"/);
    expect(t).toMatch(/default: "criteria needing it resolve not_verifiable"/);
    expect(t).toMatch(/target: \{ environment: "<name>" \| null, source: "trd" \| "none" \}/);
    expect(t).toMatch(/## Verification Environment/);
    expect(t).toMatch(/implement-state\.save\(\)/);
  });

  test('the state-schema block carries needs-owner, need, default and target', () => {
    const block = src().split('"functional_verification": {')[1].split('```')[0];
    expect(block).toMatch(/"usable \| unusable \| needs-owner"/);
    expect(block).toMatch(/"need":/);
    expect(block).toMatch(/"default":/);
    expect(block).toMatch(/"target":/);
  });

  test('--sweep-flag is in the argument-hint, the usage list and the parse line, for callers only', () => {
    const t = src();
    expect(t.split('\n')[3]).toMatch(/\[--sweep-flag <text>\]/);
    expect(flat(t)).toMatch(/`--sweep-flag "<text>"` - \*\*For callers only\*\*/);
    expect(flat(t.split('## User Input')[1].split('## Execution Model')[0])).toMatch(/`--chained`, `--publish`, `--shipping`, `--sweep-flag "<text>"`/);
  });

  test('outcome lists name setup-failure', () => {
    expect(flat(src())).toMatch(/`must-pass-unproven`\/`setup-failure` one/);
    expect(flat(src())).toMatch(/`must-pass-unproven`, `setup-failure`\) means the loop finished/);
  });

  test('§8.1a: needs-owner resolves not_verifiable; step 4 prefers the TRD target; step 7 resolves setupTargets', () => {
    const t = flat(s81a());
    expect(t).toMatch(/resolved `unusable` or `needs-owner` at §3\.6a/);
    expect(t).toMatch(/prefer the TRD's `target`/);
    expect(t).toMatch(/7\. \*\*Resolve `setupTargets`/);
    expect(t).toMatch(/refreshable: <true only for the environment step 4 took refreshCommand from/);
    expect(t).toMatch(/"none declared"/);
    expect(t).toMatch(/At most one entry is `refreshable`/);
  });

  test('§8.1a step 7: servedFrom is copied never inferred, "" when unwritten, non-absolute passed as ""', () => {
    const t = flat(s81a());
    expect(t).toMatch(/servedFrom: "<the absolute path the owner already wrote as the checkout this environment runs from, or \\"\\">"/);
    expect(t).toMatch(/copied, never inferred/);
    expect(t).toMatch(/`""` when the owner wrote none/);
    expect(t).toMatch(/not absolute \(`~\/…`, relative\) is not expanded: pass `""`/);
    expect(t).toMatch(/Step 9's ISSUES names the path/);
    expect(t).toMatch(/its serving checkout \(or "none declared" when `""`\)/);
  });

  test('§8.3 passes setupTargets and §8.4 carries setup', () => {
    expect(src()).toMatch(/\n\s+setupTargets,\s+\/\/ §8\.1a step 7/);
    const s84 = src().split('### 8.4 Render the outcome')[1].split('### 8.5')[0];
    expect(s84).toMatch(/pages, setup, nonBlocking \}/);
    expect(flat(s84)).toMatch(/\*\*Carry `setup`\*\*/);
  });

  test('Step 9 has the setup-failure STATE, ISSUES, NEXT and banner lines, kept off the refine-verification branch', () => {
    const t = flat(step9());
    expect(t).toMatch(/if outcome is setup-failure \(preflight D11\): "The software was not checked: the environment it needs is broken, not the code\."/);
    expect(t).toMatch(/never setup-failure \(verification-fix-loop TRD §3\.1, D3\): a Diagnosis line/);
    expect(t).toMatch(/for each entry in `setup\.flags`/);
    expect(t).toMatch(/for each entry in `setup\.problems`/);
    expect(t).toMatch(/for each environment §3\.6a recorded `needs-owner`/);
    expect(t).toMatch(/`--sweep-flag "<text>"`: the text, verbatim/);
    expect(t).toMatch(/if outcome is setup-failure \(D11\) — this replaces both branches below/);
    expect(t).toMatch(/\(any other outcome, `setup-failure` excepted\)/);
    expect(t).toMatch(/summary line names the outcome and its problem when the loop ended `setup-failure`/);
    expect(t).toMatch(/`COMMAND COMPLETE` \(not STUCK/);
  });

  test('the mirror matches', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
  });
});

// VPRE-B006 (preflight D1, D11, D12, D13, D17): /verify-build and /refine-verification on a setup failure.
describe('verify-build.md and refine-verification.md handle setup-failure (VPRE-B006)', () => {
  const vb = () => flat(commandText('verify-build'));
  const rv = () => flat(read(path.join(REPO, 'packages/core/commands/refine-verification.md')));

  test('step 2 classifies policy only and delegates to §3.6a; the old question paragraphs are gone', () => {
    const step2 = vb().split('### 2. Preflight')[1].split('### 3. Read')[0];
    expect(step2).toMatch(/Identical to `\/implement-trd` §3\.6a/);
    expect(step2).toMatch(/by policy \(D17\)/);
    expect(step2).toMatch(/`usable`, `unusable` or `needs-owner`/);
    expect(step2).not.toMatch(/batch that last bucket|that one question|needs-one-thing/);
    expect(vb()).not.toMatch(/the realistic one is §2's preflight batch|Step 2's question takes its stated default/);
    expect(vb()).not.toMatch(/the one question already ran at step 2/);
  });

  test('args block carries setupTargets right after coverageFloor', () => {
    expect(vb()).toMatch(/coverageFloor,[^\n]*\/\/[^/]*?setupTargets,/);
  });

  test('NEXT: setup-failure is carved out before the other-outcomes rule, and the sweep NEXT never says /sweep', () => {
    const t = vb();
    expect(t).toMatch(/Outcome `setup-failure` is the one exception \(D11\)/);
    expect(t.indexOf('`setup-failure` is the one exception')).toBeLessThan(t.indexOf('Any other outcome (`stalled`'));
    expect(t).toMatch(/refine the plan with `\/refine-verification`/);
    expect(t).toMatch(/`setup-failure` → "fix the environment named above, then `\/verify-build <sweep file>`"/);
    expect(t).toMatch(/Never `\/sweep`/);
  });

  test('--chained RETURN carries setup-failure in the exact string /plan consumes', () => {
    expect(vb()).toContain('`RETURN → setup-failure, <met> of <total> met`');
  });

  test('fix loop: no setup-failure branch; step 6 lists "setup failure: <problem>" ahead of "not verifiable here"', () => {
    const t = vb();
    const i = t.indexOf('`setup failure: <problem>`');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(t.indexOf('`not verifiable here: <the Judge\'s reason>`'));
    expect(t).toMatch(/no other branch exists for a setup failure, and steps 4 and 5 run as for any outcome/);
  });

  test('refine-verification diagnoses a setup failure as the environment and builds nothing from never-exercised criteria', () => {
    const t = rv();
    expect(t).toMatch(/lead with "the environment, not the code" \(D13\)/);
    expect(t).toMatch(/its `\*\*Setup\*\*:` lines are the diagnosis/);
    expect(t).toMatch(/none is a Blocker/);
    expect(t).toMatch(/none is Accepted as not verifiable/);
    expect(t).toMatch(/re-verified by the next `\/verify-build`/);
  });
});

// ---------------------------------------------------------------------------
// task-command TASK-003: TRD selection must never resolve an interrupted /task run as a TRD.
// Keyed on trd_file null / kind "task", never on the `task-` directory prefix.
// ---------------------------------------------------------------------------

describe('implement-trd.md step 1.2 skips /task state directories', () => {
  const doc = flat(implementText());
  const sec = doc.slice(doc.indexOf('**Branch-derived**'), doc.indexOf('**STUCK** — emit'));
  const branch = sec.slice(0, sec.indexOf('**Single in-progress**'));
  const single = sec.slice(sec.indexOf('**Single in-progress**'));

  test('both Branch-derived and Single in-progress carry the skip rule', () => {
    for (const part of [branch, single]) {
      expect(part).toMatch(/`trd_file` (is )?null/);
      expect(part).toContain('"task"');
    }
  });

  test('the rule is not keyed on a task- name prefix', () => {
    expect(sec).not.toMatch(/task-/);
  });
});

// ---------------------------------------------------------------------------
// task-command TASK-005: pins task.md's contract (TASK-001 acceptance criteria 2-7).
// TASK_MD_PATH lets the failure demonstration point the block at an altered copy.
// ---------------------------------------------------------------------------

describe('task.md contract (task-command TASK-001 criteria 2-7)', () => {
  const doc = flat(read(process.env.TASK_MD_PATH || CORE_TASK));

  test('(2) names each state write by the library call that performs it', () => {
    expect(doc).toContain('`implement-state.js` `save(`');
    expect(doc).toMatch(/`recordResult\(` with `"success"`/);
    expect(doc).toContain('"status": "deferred"');
    expect(doc).toContain('`checkpoint(`');
    expect(doc).toMatch(/artifacts\.js record --state-dir \S+ --kind report/);
  });

  test('(3) states the closed.json keys closedBy, reason, outputs and followups', () => {
    expect(doc).toContain('"closedBy": "task"');
    expect(doc).toContain('"reason": "task-complete"');
    expect(doc).toContain('"outputs":');
    expect(doc).toContain('"followups":');
  });

  test('(4) a failed step is recorded deferred, not retried; zero completed steps is STUCK', () => {
    expect(doc).toMatch(/recorded `deferred` with its reason and is not retried/);
    expect(doc).toMatch(/Zero completed steps ends `COMMAND STUCK`/);
  });

  test('(5) current.json is written only with no feature in flight, cleared after notify-complete and only if it still points at the task', () => {
    expect(doc).toMatch(/Point `\.trd-state\/current\.json` at the task only when no feature is in flight/);
    expect(doc).toMatch(/Only after that, clear `current\.json`\*\*, and only if its `status` still points at this task's `implement\.json`/);
    expect(doc.indexOf('notify-complete.sh "task"')).toBeLessThan(doc.indexOf('clear `current.json`'));
  });

  test('(6) states the report-only default', () => {
    expect(doc).toMatch(/Report-only by default\.\*\* No product-code change, branch push or PR unless the prompt explicitly asks/);
  });

  test('(7) carries the notify call, PushNotification and the COMPLETE banner', () => {
    expect(doc).toContain('notify-complete.sh "task"');
    expect(doc).toContain('PushNotification');
    expect(doc).toContain('═══ COMMAND COMPLETE: /task ═══');
  });
});

describe('no fallback wake-up for harness-tracked work (cancel-backup-wakeup FIX-001, FIX-002; AMEND-001)', () => {
  const RULES = 'packages/core/templates/claude-directory/rules';
  const COPIES = { 'packages/core template': RULES, '.claude/rules': '.claude/rules' };
  const cmd = (n) => flat(commandText(n));

  describe.each(Object.entries(COPIES))('rules in %s', (_label, dir) => {
    const status = () => flat(read(path.join(REPO, dir, 'command-status.md')));
    const asyncd = () => flat(read(path.join(REPO, dir, 'async-discipline.md')));

    test('command-status.md DISPATCHED: no fallback wake-up for harness-tracked work; external state is the remaining use', () => {
      const t = status();
      const dispatched = t.slice(t.indexOf('### 1. DISPATCHED'), t.indexOf('### 2. RESUMED'));
      expect(dispatched).toMatch(/next wake: <"auto-deliver on completion"/);
      expect(dispatched).toMatch(/Schedule no fallback wake-up for work Claude Code already tracks/);
      expect(dispatched).toMatch(/`ScheduleWakeup` is for state the harness cannot see[^.]{0,80}CI run/);
    });

    test('async-discipline.md scheduled-nudge section no longer tells the lead to schedule a wake after a dispatch', () => {
      const t = asyncd();
      const start = t.indexOf('## Orchestration pattern');
      expect(start).toBeGreaterThan(-1);
      const section = t.slice(start);
      expect(section).toMatch(/end the turn/i);
      expect(section).toMatch(/external waits only/);
      expect(section).not.toMatch(/\*\*schedule a wake\*\*/i);
      expect(section).not.toMatch(/re-schedule/i);
      expect(section).toContain('dispatch-ledger.js --open');
    });

    test('no `stop: true` cancel anywhere in the two rule files', () => {
      expect(status()).not.toMatch(/stop: true/);
      expect(asyncd()).not.toMatch(/stop: true/);
    });
  });

  test.each(['command-status.md', 'async-discipline.md'])('%s: .claude/rules copy is byte-identical to its template', (f) => {
    expect(read(path.join(REPO, '.claude/rules', f))).toBe(read(path.join(REPO, RULES, f)));
  });

  describe.each(['audit-build', 'implement-trd', 'verify-build', 'plan'])('%s.md', (name) => {
    test('carries no `stop: true` cancel step', () => {
      expect(cmd(name)).not.toMatch(/stop: true/);
      expect(cmd(name)).not.toMatch(/Cancel the fallback wake-up/i);
    });

    test('.claude/commands copy is byte-identical to its source', () => {
      expect(bodies(name, 'claude')).toEqual(bodies(name));
    });
  });

  test('implement-trd: DISPATCHED says auto-deliver on completion; RESUMED item 2 ends the turn instead of scheduling the next wake', () => {
    const t = cmd('implement-trd');
    expect(t).toMatch(/next wake: <"auto-deliver on completion" \| ScheduleWakeup ETA, external waits only>/);
    expect(t).not.toMatch(/schedule the next wake/);
    expect(t).toMatch(/leave it alone and end the turn; its completion re-invokes the session/);
  });

  test('audit-build: step 0 still runs stale-wake, restated as the backstop for a wake-up scheduled anyway', () => {
    const t = cmd('audit-build');
    expect(t).toContain('audit-rounds.js stale-wake');
    expect(t).toMatch(/schedules no fallback for them; any `ScheduleWakeup` it does schedule \(an external wait only\) carries the workflow run id/);
    expect(t).toMatch(/backstop for such a wake-up scheduled anyway whose round was already recorded/);
  });

  test('plan: the notify-complete.sh paragraph keeps its handoff substance', () => {
    const t = cmd('plan');
    expect(t).toContain('**Never on a handoff to a chained command.**');
    expect(t).toMatch(/Call it on every turn that prints \*this\* run's banner/);
  });
});

// ---------------------------------------------------------------------------
// ship-build SHIP-B004: /implement-trd --shipping, /ship-build as a --chained caller,
// Step 7.2's recording rule (D14, D25); /audit-build's full audited commit id and its
// NEXT naming /ship-build (AC-F11.1, AC-F14.6).
// ---------------------------------------------------------------------------
describe('ship-build: implement-trd --shipping and Step 7.2 recording', () => {
  const text = implementText();
  const sec = (from, to) => flat(text.split(from)[1].split(to)[0]);

  test('argument-hint and User Input carry --shipping', () => {
    expect(text).toMatch(/argument-hint: "[^"]*\[--chained\] \[--publish\] \[--shipping\] \[--sweep-flag <text>\]"/);
    expect(flat(text.split('## User Input')[1].split('## Execution Model')[0])).toMatch(/`--shipping`/);
  });

  test('the closed-feature guard lets --reconcile --chained --shipping through; a lone --shipping gets none', () => {
    const guard = sec('**Closed-feature guard', '### 1.3 Git Branch Management');
    expect(guard).toMatch(/`--shipping`, and only together with `--reconcile --chained`/);
    expect(guard).toMatch(/no `### 1\.3` branch switch, no `### 1\.3a` write and `closed\.json` left exactly as it is/);
    expect(guard).toMatch(/run stays on the current branch/);
    expect(guard).toMatch(/A lone `--shipping`[^.]*gets no exception/);
  });

  test('§3.7 names /ship-build as a caller and skips §9.0 under --shipping', () => {
    const s37 = sec('### 3.7 `--chained` mode', '## Step 4: Main Execution Loop');
    expect(s37).toMatch(/`\/ship-build` runs the fix/);
    expect(s37).toMatch(/only `\/verify-build`'s fix loop, `\/audit-build` and `\/ship-build` pass it/);
    expect(s37).toMatch(/§9\.0's push is skipped/);
    expect(s37).toMatch(/A lone `--shipping`/);
    expect(sec('### 9.0 Final push', '```bash')).toMatch(/Under `--shipping` \(§3\.7\) skip this push entirely/);
  });

  test('Step 7.2 keeps "does not block" and records pending and unapplied review rows', () => {
    const s72 = sec('### 7.2 End-of-run full-branch code review', '## Step 8');
    expect(s72).toMatch(/does not block waiting for it to finish/);
    expect(s72).toMatch(/\[review-pending\] \/code-review on <full commit id>/);
    expect(s72).toMatch(/`git rev-parse HEAD`[^.]*never `--short`/);
    expect(s72).toMatch(/\[review:<label>\] <summary>/);
    expect(s72).toMatch(/discovered\.resolve/);
    expect(s72).toMatch(/still running/);
  });

  test('Step 7.2 records the pending row in its own call with the base, written without it when {branch_base} is unset', () => {
    const s72 = flat(sec('### 7.2 End-of-run full-branch code review', '## Step 8'));
    expect(s72).toMatch(/Record it in its own tool call, \*\*before and never in the same message as\*\* the `Skill` call/);
    expect(s72).toMatch(/\[review-pending\] \/code-review on <full commit id> base <full base id>/);
    expect(s72).toMatch(/`git merge-base \{branch_base\} HEAD` \(never `--short`, and never the tip/);
    expect(s72).toMatch(/When `\{branch_base\}` is unset .*write the row without ` base …`; never drop the row/);
  });

  test('the openPullRequest NEXT wording says the closing run opens the PR, and `never` is told in words', () => {
    expect(flat(text)).toMatch(/The PR opens when this run closes the feature \(the audit passed and verification allowed it\) and `ensemble\.openPullRequest` is `auto`; when it is `never`, NEXT says in words to open it once the feature has closed/);
  });
});

describe('ship-build: audit-build full audited commit and NEXT', () => {
  const ab = commandText('audit-build');

  test('both header mentions use git rev-parse HEAD, not --short', () => {
    expect(ab).not.toContain('git rev-parse --short HEAD');
    expect(ab.match(/git rev-parse HEAD/g).length).toBeGreaterThanOrEqual(2);
  });

  test('NEXT names /ship-build alone in a fenced block and never runs it', () => {
    expect(ab).toMatch(/When the audit closed the feature: first a step saying to ship it, then `\/ship-build docs\/TRD\/<feature>\.md` alone in its fenced block \(this command never runs it\)/);
  });

  test('both copies are byte-identical', () => {
    for (const n of ['audit-build', 'implement-trd']) {
      expect(bodies(n, 'claude')).toEqual(bodies(n));
    }
  });
});

// ---------------------------------------------------------------------------
// TRIAGE-B008: kind-keyed triage wiring (digest, preclassify, fix loop reads kind)
// ---------------------------------------------------------------------------

describe('triage by kind: command wiring (TRIAGE-B008, D14, D20, D24, D25)', () => {
  const impl = () => implementText();
  const vb = () => commandText('verify-build');
  const s81a = () => flat(impl().split('### 8.1a Resolve criteria to environments and lanes')[1].split('### 8.3 Assemble')[0]);
  const fixLoop = () => vb().split('### The fix loop')[1].split('## Output discipline')[0];
  const step = (n) => {
    const t = fixLoop();
    return flat(t.split(new RegExp(`\\n${n}\\. \\*\\*`))[1].split(/\n\d\. \*\*/)[0]);
  };

  test('§8.1a runs both CLI calls through the owner-rules path, never the raw path', () => {
    const t = s81a();
    expect(t).toContain('node .claude/lib/functional-verification.js verification-digest "$(node .claude/lib/owner-rules.js path verification.md)"');
    expect(t).toMatch(/functional-verification\.js preclassify --file \.trd-state\/<feature>\/preclassify-input\.json \\ --verification "\$\(node \.claude\/lib\/owner-rules\.js path verification\.md\)"/);
    expect(t).toMatch(/--design-map/);
    expect(t).toMatch(/`verificationDigest`/);
    expect(t).toMatch(/`preclassified`/);
  });

  test('§8.1b records the design-map paths it resolved', () => {
    expect(impl()).toMatch(/design-map\.json/);
  });

  test('the dispatch blocks comment the two new fields', () => {
    expect(impl()).toMatch(/verificationDigest,\s+\/\//);
    expect(impl()).toMatch(/preclassified,\s+\/\//);
    expect(vb()).toMatch(/verificationDigest,\s+\/\//);
    expect(vb()).toMatch(/preclassified,\s+\/\//);
  });

  test('--criteria and the re-proof retry pass preclassified: [] (D25)', () => {
    const t = vb();
    expect(t).toMatch(/`mustPassUncovered: \[\]`, `preclassified: \[\]`/);
    expect(t).toMatch(/`resume: null`, `preclassified: \[\]`/);
  });

  test('--resume prose: not-checkable-here entries carry forward on a digest match, no longer "only met"', () => {
    const t = vb();
    expect(t).not.toMatch(/Only the file's `met` entries carry forward/);
    expect(t).toMatch(/`not-checkable-here`/);
    expect(t).toMatch(/the workflow alone applies the digest/);
  });

  test('step 2 keys buildability on the criterion\'s kind, with a cause fallback', () => {
    const t = step(2);
    expect(t).toMatch(/`kind: 'build-defect'`/);
    expect(t).toMatch(/the criterion's `kind` in the state file/);
    expect(t).toMatch(/`kind` is absent/);
    expect(t).toMatch(/`judged-failed`/);
    expect(t).toMatch(/kindOf\(cause\)/);
  });

  test('step 4 synthesised resume carries met and not-checkable-here entries', () => {
    const t = step(4);
    expect(t).toMatch(/status 'met'/);
    expect(t).toMatch(/`not-checkable-here`/);
    expect(t).not.toMatch(/<the latest state file's entries with status\s+'met'>/);
  });

  test('step 6 checks the new forms before the old ones, keeping the pinned phrases', () => {
    const t = step(6);
    const iEv = t.indexOf('evidence gap — definition problem: <reason>');
    const iNc = t.indexOf('not checkable here: <reason>');
    const iSetup = t.indexOf('setup failure: <problem>');
    const iNv = t.indexOf("not verifiable here: <the Judge's reason>");
    expect(iEv).toBeGreaterThan(-1);
    expect(iNc).toBeGreaterThan(-1);
    expect(iSetup).toBeGreaterThan(-1);
    expect(iNc).toBeLessThan(iNv);
    expect(iEv).toBeLessThan(t.indexOf('not buildable by cause'));
    expect(iSetup).toBeLessThan(iNv);
    expect(t).toMatch(/by cause: <cause in words> — re-verified each round, never built/);
  });

  test('CAUSE-B005 (D18): §8.2 passes exercised by name, only when present, unfiltered by id', () => {
    const t = flat(impl().split('### 8.2 The `--resume` composition')[1].split('**After resolving `criteria` here')[0]);
    expect(t).toMatch(/resume: \{ iteration, criteria, gapsClosed \}/);
    expect(t).toMatch(/adds `exercised` to it by name, only when the state file has it/);
    expect(t).toMatch(/`exercised` is not filtered by id/);
  });

  test('CAUSE-B005 (D18): /verify-build --resume gains no exercised composition', () => {
    const t = flat(vb().split('### `--resume`')[1].split('\n### ')[0]);
    expect(t).not.toMatch(/exercised/);
  });

  test('CAUSE-B005 (D21): step 2 records no failing row for an awaiting entry', () => {
    const t = step(2);
    expect(t).toMatch(/An entry carrying `awaiting`[^]*is `kind: 'build-defect'` but is not buildable/);
    expect(t).toMatch(/records no failing row/);
    expect(t).toMatch(/not in the active slice/);
  });

  test('CAUSE-B005 (D21): step 5 counts exclude awaiting entries from buildableOpen', () => {
    const t = step(5);
    expect(t).toMatch(/`awaiting` entries are not counted in `buildable` or `buildableOpen`/);
  });

  test('CAUSE-B005 (D21): step 6 gives the awaiting stop reason after setup failure, before not verifiable here', () => {
    const t = step(6);
    const iSetup = t.indexOf('setup failure: <problem>');
    const iAw = t.indexOf('awaiting re-check: its cause was fixed through <representative>');
    const iNv = t.indexOf("not verifiable here: <the Judge's reason>");
    expect(iAw).toBeGreaterThan(-1);
    expect(iSetup).toBeLessThan(iAw);
    expect(iAw).toBeLessThan(iNv);
    expect(t).toMatch(/top-level `causes`/);
  });

  test('D24: definition problems reach ISSUES and route NEXT to /refine-verification', () => {
    expect(vb()).toMatch(/settled: 'definition-problem'/);
    expect(impl()).toMatch(/settled: 'definition-problem'/);
  });

  test('D20: readers trust a non-null kindOf(cause) over a disagreeing stored kind', () => {
    expect(vb()).toMatch(/non-null `kindOf\(cause\)`/);
  });

  test('readout Diagnosis leads with kind counts, not "exactly as renderReport counts them" alone', () => {
    for (const t of [impl(), vb()]) {
      expect(t).toMatch(/leads with counts by kind/);
    }
  });
});

describe('implement-trd.md §8.3 derives criterionCovers with derive-criteria (REGR-B006)', () => {
  const derive = () => {
    const t = flat(implementText());
    return t.split('**Derive `criterionCovers` first')[1].split('Workflow({ name: "verify-functional"')[0];
  };
  const block = () => flat(implementText()).split('**Derive `criterionCovers` first')[1].split('Workflow({ name: "verify-functional"')[1];

  test('names the derive-criteria command with its three flags', () => {
    expect(derive()).toContain('node .claude/lib/live-evidence.js derive-criteria --state-dir <state-dir> --trd <trd> --definition <state-dir>/success-definition.md');
  });

  test('a non-zero exit passes {} and is one ISSUES line, never STUCK', () => {
    expect(derive()).toMatch(/A non-zero exit passes `\{\}` and is one ISSUES line, never STUCK/);
  });

  test('an unmappable criterion is absent and re-walked only on a code-class change; {} widens, never narrows', () => {
    expect(derive()).toMatch(/is absent and is re-walked only when a Debug pass changed\s+a code-class file/);
    expect(derive()).toMatch(/`\{\}` widens the regression pass's scope, it never narrows it/);
  });

  test('the dispatch-block comment for criterionCovers says {} for a sweep file', () => {
    expect(block()).toMatch(/criterionCovers,\s+\/\/ `node \.claude\/lib\/live-evidence\.js derive-criteria`.*\{\} for a sweep file or when the derive fails/);
  });
});

describe('trd-authoring.md documents the Off-host proof column (OHP-B003, D1, D6)', () => {
  const t = () => flat(read(path.join(__dirname, '..', 'contracts', 'trd-authoring.md')));
  test('names the optional column, its cell format, must-pass-only and the same-job rule', () => {
    expect(t()).toContain('**Off-host proof** is an optional fifth column');
    expect(t()).toContain('<workflow file>#<job name>');
    expect(t()).toMatch(/on must-pass objectives only/);
    expect(t()).toMatch(/every\*\* must-pass objective its `Must pass` cell names carries the same job/);
    expect(t()).toMatch(/Only the TRD's author, or the owner through `\/refine-verification`, writes it/);
  });
});

// ---------------------------------------------------------------------------
// Blocking policy (block-only-on-material-failures FIX-005): both commands read the owner's
// policy, stop on an invalid line, pass `blocking` last, and write the follow-up rows.
// ---------------------------------------------------------------------------

describe('blocking policy wiring in implement-trd.md and verify-build.md', () => {
  const impl = () => flat(implementText());
  const vb = () => flat(commandText('verify-build'));
  const POLICY_CMD = 'node .claude/lib/functional-verification.js read-blocking-policy "$(node .claude/lib/owner-rules.js path verification.md)" --stack "$(node .claude/lib/owner-rules.js path stack.md)"';

  test('both commands run read-blocking-policy through owner-rules.js path verification.md', () => {
    expect(impl()).toContain(POLICY_CMD);
    expect(vb()).toContain('read-blocking-policy');
    expect(vb()).toContain('owner-rules.js path verification.md');
  });

  test('implement-trd.md §8.1a stops dispatch on an invalid policy, naming the raw line and /verification-setup', () => {
    const t = impl();
    expect(t).toMatch(/status: 'invalid'[^.]*workflow is not dispatched/);
    expect(t).toContain('verification.md\'s blocking policy does not parse');
    expect(t).toMatch(/fix it with `\/verification-setup`/);
  });

  test('verify-build.md 3c stops with COMMAND STUCK on an invalid policy, naming the raw line, Next /verification-setup', () => {
    const t = vb();
    expect(t).toMatch(/`status: 'invalid'` the run ends `═══ COMMAND STUCK: \/verify-build ═══`/);
    expect(t).toMatch(/`Reason:` naming the raw line/);
    expect(t).toMatch(/`Next:` `\/verification-setup`/);
  });

  test('both args blocks end offHostProofs, blocking, blockingNote', () => {
    for (const p of [CORE_IMPLEMENT, CORE_VERIFY_BUILD]) {
      const f = extractDispatchFields(readText(p));
      expect(f.slice(-3)).toEqual(['offHostProofs', 'blocking', 'blockingNote']);
    }
  });

  test('the field-count prose says 35 in verify-build.md', () => {
    const t = vb();
    expect(t).toMatch(/the list is the 35 fields, `blockingNote` last/);
    expect(t).toMatch(/with the same 35 fields except/);
    expect(t).not.toMatch(/34 fields/);
    expect(t).not.toMatch(/the 31 fields|same 31 fields/);
  });

  test('both commands run record-nonblocking beside record-criteria', () => {
    for (const t of [impl(), vb()]) {
      expect(t).toContain('functional-verification.js record-nonblocking --state-dir <state-dir> --file');
      expect(t).toMatch(/`nonBlocking`/);
    }
    expect(vb()).toMatch(/after each workflow return/);
  });

  test('both readouts name nonBlocking', () => {
    expect(impl().split('{if `nonBlocking` is non-empty: "Not blocking')[1]).toBeDefined();
    expect(vb().split('## Readout')[1]).toMatch(/nonBlocking/);
  });

  test('verify-build.md fix-round step 2 never records nor counts a nonBlocking id', () => {
    const t = vb();
    expect(t).toMatch(/every id in the latest state's `nonBlocking`[^.]*never recorded as a failing row[^.]*nor counted[^.]*`buildableOpen`/);
  });

  test('.claude copies stay identical', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
    expect(bodies('verify-build', 'claude')).toEqual(bodies('verify-build'));
  });
});

// ---------------------------------------------------------------------------
// O7: a red CI proof is re-run (single job or --failed), never restarted with
// `gh workflow run`. Pins the wording so losing it fails this suite.
// ---------------------------------------------------------------------------

describe('O7 CI re-run wording', () => {
  const authoring = [
    ['core trd-authoring.md', CORE_TRD_AUTHORING],
    ['full trd-authoring.md', FULL_TRD_AUTHORING],
  ];
  const commands = [
    ['core verify-build.md', CORE_VERIFY_BUILD],
    ['.claude verify-build.md', CLAUDE_VERIFY_BUILD],
    ['core implement-trd.md', CORE_IMPLEMENT],
    ['.claude implement-trd.md', CLAUDE_IMPLEMENT],
  ];

  test.each(authoring)('%s names a full manual CI run and the single-job re-run', (_n, p) => {
    const t = flat(read(p));
    expect(t).toContain('full manual CI run');
    expect(t).toContain('re-run alone with `gh run rerun <run-id> --job <job-id>`');
  });

  test.each(commands)('%s re-runs a red proof, never gh workflow run', (_n, p) => {
    const t = flat(readText(p));
    expect(t).toContain('`gh run rerun <run-id> --job <job-id>`');
    expect(t).toContain('`gh run rerun <run-id> --failed` when `jobId` is null');
    expect(t).toContain('never `gh workflow run`, which starts a full manual CI run');
  });
});

// ---------------------------------------------------------------------------
// ABFV-B002 (audit-before-functional-verification): /audit-build gains two caller-only modes,
// `--chained --defer-close` (audit, record the close on the ledger) and `--chained
// --close-deferred` (perform it later). Standalone /audit-build is unchanged (O4).
// ---------------------------------------------------------------------------
describe('audit-build caller-only modes (ABFV-B002)', () => {
  const raw = commandText('audit-build');
  const ab = flat(raw);
  const between = (text, start, end) => {
    const from = text.indexOf(start);
    expect(from).toBeGreaterThan(-1);
    const to = end === undefined ? text.length : text.indexOf(end, from + start.length);
    expect(to).toBeGreaterThan(from);
    return text.slice(from, to);
  };
  const modes = () => between(ab, '## Caller-only modes', '## Readout');
  const deferMode = () => between(modes(), '### `--chained --defer-close`', '### `--chained --close-deferred`');
  const closeMode = () => between(modes(), '### `--chained --close-deferred`', undefined);

  test('the argument-hint names --chained, --defer-close, --close-deferred and --verified', () => {
    const hint = raw.split('\n').find((l) => l.startsWith('argument-hint:'));
    for (const f of ['--chained', '--defer-close', '--close-deferred', '--verified']) expect(hint).toContain(f);
  });

  test('User Input says both modes are for callers only and parses them', () => {
    expect(between(ab, '## User Input', '## What this command is for')).toMatch(/for callers only, never typed by hand/);
  });

  test.each([
    'RETURN → passed, close deferred',
    'RETURN → re-audit needed',
    'RETURN → cap reached',
    'RETURN → open: ',
    'RETURN → STUCK: ',
    'RETURN → closed; PR ',
    'RETURN → nothing to close',
    'RETURN → stale: the TRD changed since the audit',
    'RETURN → STUCK: close refused: ',
  ])('the RETURN line "%s" is present', (line) => {
    expect(modes()).toContain(`[STATUS: /audit-build] ${line}`);
  });

  test('--defer-close: trd-hash after the fix run RETURN and the anchorCommit wait, then closeDeferred through record', () => {
    const t = deferMode();
    expect(t).toMatch(/trd-hash[^.]*after the fix run's RETURN line and the `anchorCommit` wait/);
    expect(t).toContain('closeDeferred');
    expect(t).toMatch(/audit-rounds\.js record/);
  });

  test('--defer-close makes its own one records write, after the deferred-close record line and before the RETURN lines', () => {
    const t = deferMode();
    const recordLine = t.indexOf('"closeDeferred":true');
    const write = t.indexOf('"Write the records, once, last"');
    const ret = t.indexOf('`RETURN → passed, close deferred`');
    expect(recordLine).toBeGreaterThan(-1);
    expect(write).toBeGreaterThan(recordLine);
    expect(ret).toBeGreaterThan(write);
    expect(t).toMatch(/artifacts\.js record` as today, then "Write the records, once, last", then end/);
  });

  test('"Write the records, once, last" is one record-ref.js write per run, re-audit, capped and --report-only included', () => {
    const t = between(ab, '**Write the records, once, last.**', '**With `publish: off`');
    expect(t).toContain('node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /audit-build');
    expect(t).toMatch(/exactly one, a re-audit, a capped audit and `--report-only` included/);
    expect(t).toMatch(/never a gate and never STUCK/);
  });

  test('--close-deferred does not write records itself: the caller makes the one write', () => {
    const t = closeMode();
    expect(t).toMatch(/Skip the TRD commit and the publish \(the `--defer-close` run made them\) and "Write the records, once, last"/);
    expect(t).toMatch(/the caller makes the one records write, and it carries `closed\.json`/);
    // That this mode's text runs no `record-ref.js write` is pinned for both modes below.
  });

  test('--defer-close skips the gate, the close step and the PR', () => {
    const t = deferMode();
    expect(t).toMatch(/skips? the full-suite check, the waived-defect gate, the close step, the unsynced-boards check and the pull request/);
  });

  test('step 4 close-true bullet carries the deferred branch', () => {
    const step4 = between(ab, '**4. Close, or re-audit.**', '- `reaudit` true');
    expect(step4).toContain('`--chained --defer-close`');
    expect(step4).toContain('closeDeferred');
  });

  test('the PR paragraph and step 4 each say what --defer-close skips', () => {
    expect(between(ab, '**Open the pull request.**', '## Caller-only modes')).toMatch(/`--defer-close` opens no PR/);
  });

  test('--close-deferred reads pending-close with audit.runId, checks trd-hash, closes by audit', () => {
    const t = closeMode();
    expect(t).toContain('pending-close');
    expect(t).toContain('audit.runId');
    expect(t).toContain('trd-hash');
    expect(t).toContain('--closed-by audit');
    expect(t).toContain('closedBy: "audit"');
    expect(t).toMatch(/`--verified`.{0,200}`git rev-parse HEAD`/);
    expect(t).toContain('pull-request.js ensure');
    expect(t).toMatch(/stale/);
    expect(t).toMatch(/nothing to close/);
  });

  test('--close-deferred dispatches no workflow', () => {
    expect(closeMode()).not.toContain('Workflow(');
  });

  test('the new text writes no records and sends no completion notification', () => {
    expect(modes()).not.toContain('record-ref.js write');
    expect(modes()).not.toContain('notify-complete.sh');
  });

  test('--chained exits read RETURN → STUCK: trd-guard, gate refusal, rerun scope', () => {
    expect(between(ab, '## Guarding the TRD edit', '## Writing the audit report')).toMatch(/Under `--chained`[^.]*RETURN → STUCK: the audit's TRD edit deleted/);
    expect(modes()).toMatch(/RETURN → STUCK: close refused/);
    expect(between(ab, '**Before a re-audit, choose its scope.**', '**On a re-audit**')).toMatch(/under `--chained`[^.]*RETURN → STUCK: <the question>; default: <the default>/i);
  });

  test('Output discipline says neither mode emits a banner or notification', () => {
    expect(between(ab, '## Output discipline', '## Autonomous-execution discipline')).toMatch(/Under `--chained` \(either mode\), emit no banner/);
  });

  test('step 2 counts rounds readRounds returns, not ledger lines', () => {
    expect(ab).not.toMatch(/`round` is the number of ledger lines/);
    expect(ab).toMatch(/`round` is the number of rounds `readRounds` returns since the last close, counting this one/);
  });

  test('the mirror is byte-identical', () => {
    expect(bodies('audit-build', 'claude')).toEqual(bodies('audit-build'));
  });
});

// ---------------------------------------------------------------------------
// ABFV-B003 (audit-before-functional-verification): /implement-trd runs the code audit
// (Step 7.3, `/audit-build --chained --defer-close`) after the end-of-run review and BEFORE
// the functional-verification loop, and Step 9 performs the held-back close
// (`--chained --close-deferred`) only when verification allows it (D4, D5, D9, D10, D12,
// D13, D14, D18, D19).
// ---------------------------------------------------------------------------
describe('implement-trd audit before verification (ABFV-B003)', () => {
  const raw = implementText();
  const text = flat(raw);
  const between = (src, start, end) => {
    const from = src.indexOf(start);
    expect(from).toBeGreaterThan(-1);
    const to = src.indexOf(end, from + start.length);
    expect(to).toBeGreaterThan(from);
    return src.slice(from, to);
  };
  const s73 = () => between(text, '### 7.3', '## Step 8');
  const step9 = () => between(text, '## Step 9: Completion', '### 9.0a');
  const header = () => text.split('## User Input')[0];

  test('mirror is byte-identical', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
  });

  test('a ### 7.3 section sits between ### 7.2 and ## Step 8', () => {
    const i72 = raw.indexOf('### 7.2 ');
    const i73 = raw.indexOf('### 7.3');
    const i8 = raw.indexOf('## Step 8');
    expect(i72).toBeGreaterThan(-1);
    expect(i73).toBeGreaterThan(i72);
    expect(i8).toBeGreaterThan(i73);
  });

  test('Step 7.3 makes the --defer-close call, bounded at three calls, and records the audit field', () => {
    const t = s73();
    expect(t).toMatch(/Skill\(\{ skill: "audit-build", args: "<trd> --prd <prd> --chained --defer-close" \}\)/);
    expect(t).toMatch(/re-audit needed/);
    expect(t).toMatch(/at most three calls/);
    expect(t).toMatch(/`MAX_REAUDITS`/);
    expect(t).toMatch(/skipped under `--chained`/);
    expect(t).toMatch(/not by `--no-verify`/);
    expect(t).toMatch(/`implement\.json`[^.]*`audit`/);
    expect(t).toMatch(/audit-rounds\.js pending-close/);
    expect(t).toMatch(/the review's completion re-invokes the session/);
    expect(t).not.toMatch(/Workflow\(/);
  });

  test('Step 7.3 passes --chained immediately before the mode, with no wake-up claim', () => {
    expect(s73()).not.toMatch(/--defer-close --chained/);
    expect(s73()).not.toMatch(/ScheduleWakeup/);
  });

  test('Step 7.2 still says it does not block, and Step 7 intro names Step 7.3 between 7.2 and 8', () => {
    const intro = between(text, '## Step 7: End-of-Run Review', '### 7.2 ');
    // The intro's own ordering sentence: the moved AUDIT block also says "Step 7.3".
    expect(intro).toMatch(/then Step 7\.3's audit \(§7\.3, between §7\.2 and Step 8\)/);
    expect(intro).not.toMatch(/before Step 8's functional verification \(unless `--no-verify` was set\) and Step 9's completion report/);
    const s72 = between(text, '### 7.2 End-of-run full-branch code review', '## Step 8');
    expect(s72).toMatch(/does not block waiting for it to finish/);
  });

  test('section 3.7 lists Step 7.3 among what --chained skips and keeps its two pinned phrases within 4000 characters', () => {
    const start = raw.indexOf('### 3.7 `--chained` mode');
    const win = flat(raw.slice(start, start + 4000));
    expect(win).toMatch(/`\/audit-build` runs the fix/);
    expect(win).toMatch(/`\/verify-build`'s fix loop, `\/audit-build` and `\/ship-build` pass it/);
    const s37 = between(text, '### 3.7 `--chained` mode', '## Step 4: Main Execution Loop');
    expect(s37).toMatch(/\*\*Step 7\.3's audit is skipped\.\*\*/);
    expect(s37).toMatch(/§7\.2's review still runs and Step 7\.3 does not/);
  });

  test('the Execution Model orders REVIEW -> AUDIT -> FUNCTIONAL VERIFICATION -> CLOSE', () => {
    const model = between(text, '## Execution Model', '## Step 1');
    expect(model).toMatch(/END-OF-RUN REVIEW -> AUDIT -> FUNCTIONAL VERIFICATION -> CLOSE \(when verification allows\) -> COMPLETE/);
    // The split moved the AUDIT block from the Execution Model to the Step 7 file.
    const step7 = between(text, '## Step 7: End-of-Run Review', '### 7.2 ');
    expect(step7).toMatch(/AUDIT \(Step 7\.3/);
  });

  test('the usage header and User Input say --chained skips Step 7.3 and --no-verify does not', () => {
    expect(header()).toMatch(/Step 7\.3's audit/);
    // The split moved User Input's audit paragraph to the Step 7 file.
    const step7 = between(text, '## Step 7: End-of-Run Review', '### 7.2 ');
    expect(step7).toMatch(/A default run \(no `--chained`\) audits its own delivered code at Step 7\.3/);
    expect(step7).toMatch(/`--no-verify` does not skip/);
  });

  test('section 1.5 lets a --chained run in the same session proceed under its caller lock', () => {
    const s15 = between(text, '### 1.5 Concurrent Execution Check', '### 1.6');
    expect(s15).toMatch(/`session_id` is this session/);
    expect(s15).toMatch(/`--chained` run in the same session proceeds without the wait\/force\/abort prompt/);
  });

  test('the state-file schema carries the audit field', () => {
    const schema = between(raw, '### State File Schema', '## Step 7');
    expect(schema).toMatch(/"audit": \{/);
    expect(schema).toMatch(/"return":/);
    expect(schema).toMatch(/"runId":/);
    expect(schema).toMatch(/"calls":/);
  });

  test('Step 9 holds the --close-deferred call, reads audit.return, names both close conditions and --verified', () => {
    const t = step9();
    expect(t).toMatch(/`audit\.return`/);
    expect(t).toMatch(/Skill\(\{ skill: "audit-build", args: "<trd> --chained --close-deferred --verified" \}\)/);
    expect(t).toMatch(/--chained --close-deferred"/);
    expect(t).toMatch(/`--verified`/);
    expect(t).toMatch(/`passed, close deferred`/);
    expect(t).toMatch(/read-outcome --state-dir/);
    expect(t).toMatch(/outcome: "satisfied"` AND `fresh: true`/);
    expect(t).toMatch(/settled: 'definition-problem'/);
    expect(t).toMatch(/`--no-verify`/);
  });

  test('Step 9 handles every RETURN of the close call', () => {
    const t = step9();
    expect(t).toMatch(/`closed; PR /);
    expect(t).toMatch(/`stale/);
    expect(t).toMatch(/`nothing to close`/);
    expect(t).toMatch(/`STUCK: close refused/);
    expect(t).toMatch(/any other `STUCK: <why>`/);
  });

  test('Step 9 NEXT names the two not-run branches of D10 and has no re-audit needed branch', () => {
    const t = step9();
    expect(t).toMatch(/not run: no definition produced`[^.]*`\/verify-build`/);
    expect(t).toMatch(/not run: no success definition derivable`[^.]*`\/close-feature docs\/TRD\/<feature>\.md`/);
    expect(t).not.toMatch(/re-audit needed/);
    expect(t).not.toMatch(/verify delivery against the TRD and PRD/);
  });

  test('Step 9 STATE gains an audit line and the PR paragraph is rewritten', () => {
    const t = step9();
    expect(t).toMatch(/audit line/i);
    expect(t).toMatch(/artifacts\.js get[^`]*--kind audit-build/);
    expect(t).toMatch(/The PR opens when this run closes the feature/);
    expect(t).not.toMatch(/A passing `\/audit-build` opens the PR/);
  });

  test('Step 8 is not given an audit call and the write count is unchanged', () => {
    const s8 = between(text, '## Step 8: Functional Verification', '## Step 9');
    expect(s8).not.toMatch(/audit-build/);
    expect((raw.match(/record-ref\.js write/g) || []).length).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// ABFV-B004 (audit-before-functional-verification §3.4, D11, D20): /verify-build completes the
// held-back close at exactly the two places it routed to /audit-build before -- readout rule O4
// and the fix loop's step 6 -- and nowhere else.
// ---------------------------------------------------------------------------

describe('verify-build.md completes the held-back close (ABFV-B004)', () => {
  const raw = commandText('verify-build');
  const readout = () => flat(raw.split('## Readout')[1].split('## `--chained`')[0]);
  const step6 = () => flat(raw.split('6. **Render and close.**')[1].split('## Output discipline')[0]);
  const nonSweepReadout = () => readout().split('A sweep file\'s NEXT replaces the rule above.')[0];

  test('O4 runs pending-close with audit.runId and the --verified close call', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/audit-rounds\.js pending-close/);
    expect(t).toMatch(/Skill\(\{ skill: "audit-build", args: "<trd> --chained --close-deferred --verified" \}\)/);
  });

  test('O4 maps every RETURN of the close call to a NEXT', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/`closed; PR [^`]*`.*`\/ship-build`/);
    expect(t).toMatch(/`stale[^`]*`[^.]*`\/audit-build <trd>`/);
    expect(t).toMatch(/the TRD changed since the audit/);
    expect(t).toMatch(/`nothing to close`[^.]*`closed\.json`/);
    expect(t).toMatch(/`STUCK: close refused/);
    expect(t).toMatch(/any other `STUCK: <why>`/i);
  });

  test('O4 with no pending close: shipping when closed.json exists, else /audit-build', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/no pending close[^.]*shipping[^.]*`closed\.json` exists[^.]*`\/audit-build <trd>`/i);
  });

  test('O4 never closes under an explicit --no-fix, and a --resume run may', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/explicit `--no-fix`[^.]*never closes/);
    expect(t).toMatch(/plain `\/verify-build`/);
    expect(t).toMatch(/`--resume`[^.]*may (complete|close)/);
  });

  test('O4 says closing happens after the report and before the readout, and states the stale reason', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/after the report is written and before the readout/i);
    expect(t).toMatch(/closes directly only when its fix loop built nothing/);
  });

  test('step 6 names the same close at its nothing-buildable point and routes the rest unchanged', () => {
    const t = step6();
    expect(t).toMatch(/otherwise the held-back close/);
    // The fix loop carries `met` verdicts forward (step 4's synthesised resume), so it never
    // walked every criterion afresh: its close call drops --verified (AMEND-002's rule).
    expect(t).toMatch(/--chained --close-deferred`/);
    expect(t).toMatch(/never with `--verified` here/);
    expect(t).not.toMatch(/otherwise `\/audit-build`/);
    expect(t).toMatch(/`\/refine-verification`, then `\/verify-build`/);
  });

  test('the close call appears only in the Readout and the fix loop step 6', () => {
    const calls = raw.split('--close-deferred').length - 1;
    const inReadout = nonSweepReadout().split('--close-deferred').length - 1;
    const inStep6 = step6().split('--close-deferred').length - 1;
    expect(inReadout).toBeGreaterThan(0);
    expect(inStep6).toBeGreaterThan(0);
    // every other mention sits in the Readout section's refusal/STATE prose or step 6; none in --chained or --criteria
    const chained = flat(raw.split('## `--chained`')[1].split('## `--criteria')[0]);
    expect(chained).not.toMatch(/close-deferred/);
    expect(flat(raw.split('## `--criteria <ids>`')[1].split('## `--fix')[0])).not.toMatch(/close-deferred/);
    expect(calls).toBeGreaterThanOrEqual(inReadout + inStep6);
  });

  test('the sweep NEXT still never points at /audit-build and the write count is unchanged', () => {
    expect(readout()).toMatch(/Never `\/refine-verification` or `\/audit-build`\./);
    expect((raw.match(/record-ref\.js write/g) || []).length).toBe(2);
  });

  test('a refused close ends COMMAND STUCK after the records write', () => {
    const t = nonSweepReadout();
    expect(t).toMatch(/COMMAND STUCK/);
    expect(t).toMatch(/records write[^.]*(still runs|runs first|before the banner)/i);
  });

  test('mirror is byte-identical', () => {
    expect(bodies('verify-build', 'claude')).toEqual(bodies('verify-build'));
  });
});

// CBD-B008 (core-boards-in-designs D16, D17): where must-pass coverage is read, and the class fields.
describe('Core boards: coverage read at the end of 8.1b, class fields dispatched (CBD-B008)', () => {
  const impl = () => flat(implementText());
  const sec = (a, b) => {
    const t = implementText();
    return flat(t.slice(t.indexOf(a), t.indexOf(b)));
  };
  const s81 = () => sec('### 8.1 Resolve the definition', '### 8.1b Append the check criteria');
  const s81b = () => sec('### 8.1b Append the check criteria', '### 8.2 The `--resume` composition');

  test('the must-pass-coverage call lives once, in 8.1b, not in 8.1', () => {
    expect(s81()).not.toMatch(/functional-verification\.js must-pass-coverage/);
    expect(s81b()).toMatch(/functional-verification\.js must-pass-coverage/);
    expect(impl().match(/functional-verification\.js must-pass-coverage/g)).toHaveLength(1);
  });

  test('the stale "nothing here needs redoing" sentence is gone and 8.1 maps Board class', () => {
    expect(impl()).not.toMatch(/nothing here needs redoing/);
    expect(s81()).toMatch(/`Board class` → `boardClass`/);
  });

  test('8.1b runs comparison-rows, reports missing frames, adds the column and cross-checks sets', () => {
    const t = s81b();
    expect(t).toMatch(/design-criteria\.js comparison-rows --dir docs\/ui\/<slug>/);
    expect(t).toMatch(/`missing`/);
    expect(t).toMatch(/add the header, its separator cell and a blank cell/);
    expect(t).toMatch(/compare sets, not counts/);
    expect(t).toMatch(/second mismatch is one ISSUES line/);
    expect(t).toMatch(/pass `\[\]`\s+for all four/);
  });

  test('8.2 repoints to 8.1b and 8.3 lists the class fields right after mustPassUncovered', () => {
    expect(flat(implementText())).toMatch(/also runs §8\.1b's `must-pass-coverage` call/);
    const f = extractDispatchFields(implementText());
    const i = f.indexOf('mustPassUncovered');
    expect(f.slice(i, i + 3)).toEqual(['mustPassUncovered', 'evidenceOnlyIds', 'coreMustPassIds']);
  });

  test('verify-build holds both fields, runs the tail at 3c only, and restricts both under --criteria', () => {
    const vb = flat(commandText('verify-build'));
    expect(vb).toMatch(/Stop before §8\.1b's last two steps/);
    expect(vb).toMatch(/§8\.1b steps 7 and 8/);
    expect(vb).toMatch(/`evidenceOnly` \(sent as `evidenceOnlyIds`\)/);
    expect(vb).toMatch(/`evidenceOnlyIds` is `evidenceOnly` and `coreMustPassIds` is `coreCriteria`, each restricted/);
    expect(vb).toMatch(/Restrict `mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` to them/);
    expect(vb).toMatch(/`mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` are restricted to it/);
  });

  test('package and .claude copies are identical', () => {
    expect(bodies('implement-trd', 'claude')).toEqual(bodies('implement-trd'));
    expect(bodies('verify-build', 'claude')).toEqual(bodies('verify-build'));
  });
});
