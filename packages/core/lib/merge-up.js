'use strict';

/**
 * merge-up.js -- decides whether /ship-build must merge the base branch into a PR's head before
 * the custody gate and the merge (TRD merge-up-reproves-only-changed).
 *
 * WHY A SCRIPT: the answer is GitHub's own verdict on the PR, read the same way every run; a
 * prompt would re-derive it differently. Branch protection is never read: `mergeStateStatus`
 * BEHIND is GitHub's statement that the head is out of date under a rule or ruleset that
 * requires it, and the protection API would miss rulesets and need admin scope.
 *
 * RULES (state is checked first: a merged PR reads mergeable UNKNOWN forever)
 *   MERGED                              -> skip
 *   CLOSED (not merged)                 -> refused (ok: false; nothing to bring the base into)
 *   mergeable UNKNOWN                   -> poll   (GitHub has not computed it yet)
 *   mergeable CONFLICTING               -> merge-in
 *   mergeable MERGEABLE + BEHIND        -> merge-in (up-to-date requirement)
 *   mergeable MERGEABLE + UNKNOWN       -> poll   (a not-yet-computed BEHIND must not be missed)
 *   mergeable MERGEABLE + anything else -> skip
 *
 * CLI (each prints ONE JSON line and exits 0, even on a refusal or gh failure):
 *   node merge-up.js decide --pr N
 *   node merge-up.js pre-ci --pr N
 *   node merge-up.js sync-head --pr N --base <base> --judged <sha|none> [--rounds-left <n|none>] [--branch B]
 *
 * PRE-CI (feature check-mergeability-before-wait-ci): the question `wait-ci` asks before it waits.
 * A PR that conflicts with its base gets no `pull_request` CI from GitHub, so a wait on it never
 * ends (issue #136). Only CONFLICTING matters here: a head that is merely BEHIND still gets CI.
 *   MERGED                 -> proceed (a merged PR reads UNKNOWN forever; its checks are the merge commit's)
 *   CLOSED (not merged)    -> refused
 *   mergeable CONFLICTING  -> conflicted (the run goes to the merge step, which brings the base in)
 *   mergeable UNKNOWN      -> poll (GitHub has not computed it yet)
 *   mergeable MERGEABLE    -> proceed
 *
 * SYNC-HEAD (TRD resume-re-proves-a-moved-pr-head): brings local HEAD up to the PR branch's pushed
 * tip and says whether that tip is a head CI has not judged. Stateless: the caller passes the head
 * its steps last judged (`none` when it has none). The branch is the PR's `headRefName`, read with
 * the state in one gh call; `--branch` is only a cross-check, refused when it differs. The head is
 * the fetched `origin/<branch>` tip, not GitHub's `headRefOid`, which trails a push by about 80s.
 * Local HEAD moves only by `--ff-only`, by a local `--no-ff` merge whose own side touched only
 * record files (a fallback run-record commit; a conflicting merge is aborted), or, for
 * `redo-merge-in`, back to the tip. Other local-only commits are a conflict.
 * REDO-MERGE-IN: on divergence, when every commit in HEAD that is on neither the tip nor the base
 * is a merge of the base into the tip's history (the run's own merge-in whose push never landed),
 * the branch is moved to the tip with `git reset --keep` (an uncommitted edit in the way refuses, as
 * does a file staged and then edited again, whose staged version the move would discard, and any
 * intent-to-add (`git add -N`) entry, which the move would unmark; what was staged is staged again
 * after the move, since `--keep` rewrites the index),
 * and the merge step redoes the merge-in if GitHub still asks for one. Each dropped commit is first
 * kept at the local ref `refs/ensemble/dropped/<id>`: an unpushed hand merge has the same shape.
 * Returns {ok, branch, head, judged, moved, unjudged, sync, baseOnly, changed, onGreen, dropped,
 * issues}; `moved` is `head !== judged`, and `null` when unjudged.
 *   unjudged  `judged` is `none` or does not resolve, even after a fetch: nobody's commits can be
 *             named, so `moved` is `null` (unknown, not "another writer pushed") and `changed`
 *             is []; CI is still waited on, because the tip is not a judged head.
 *   onGreen   what to do once a wait on `head` is green: `go-on` (not moved, unjudged or base-only);
 *             else `moved` while `--rounds-left` (the fix loop's remaining rounds; absent is none) is
 *             above 0, else `merge-with-issue`.
 *   issues    plain sentences the caller records as they are.
 *   dropped   full ids of local commits this call removed from the branch.
 */

const { diffAgainstBase, resolveCommit } = require('./custody');
const { isRecordFile, run } = require('./record-files');

const USAGE = 'usage: merge-up.js decide --pr <integer> | pre-ci --pr <integer> | sync-head --pr <integer> --base <name> --judged <sha|none> [--rounds-left <n|none>] [--branch <name>]';

/** Reads the PR's state and mergeability. @returns {{refused: object}|{prNum: string, pr: object}} */
function readPr(args) {
  const prNum = args && args.pr;
  if (!/^[0-9]+$/.test(String(prNum === undefined ? '' : prNum))) return { refused: { ok: false, action: 'refused', reason: USAGE } };
  const v = run('gh', ['pr', 'view', String(prNum), '--json', 'state,mergeable,mergeStateStatus'], args.cwd);
  if (!v.ok) return { refused: { ok: false, action: 'refused', reason: `could not read PR ${prNum}: ${v.err || 'gh failed'}` } };
  try {
    return { prNum: String(prNum), pr: JSON.parse(v.out) };
  } catch {
    return { refused: { ok: false, action: 'refused', reason: `could not parse gh output for PR ${prNum}` } };
  }
}

/**
 * Whether `wait-ci` may wait on this PR. Only a conflict stops it: GitHub starts no
 * `pull_request` run for a conflicted PR, so the wait would never end.
 * @param {{pr: number|string, cwd?: string}} args @returns {{ok: boolean, action: string, reason: string}}
 */
function preCi(args) {
  const r = readPr(args || {});
  if (r.refused) return r.refused;
  const { prNum, pr } = r;
  if (pr.state === 'MERGED') return { ok: true, action: 'proceed', reason: 'PR already merged' };
  if (pr.state === 'CLOSED') return { ok: false, action: 'refused', reason: `PR ${prNum} is closed without being merged` };
  if (pr.mergeable === 'CONFLICTING') {
    return { ok: true, action: 'conflicted', reason: `PR ${prNum} conflicts with its base branch, so GitHub starts no CI for it; the merge step must bring the base in` };
  }
  if (pr.mergeable === 'MERGEABLE') return { ok: true, action: 'proceed', reason: 'PR is mergeable' };
  return { ok: true, action: 'poll', reason: 'GitHub has not finished computing mergeability' };
}

/** @param {{pr: number|string, cwd?: string}} args @returns {{ok: boolean, action: string, reason: string}} */
function decide(args) {
  const r = readPr(args || {});
  if (r.refused) return r.refused;
  const { prNum, pr } = r;
  const state = pr.state;
  const mergeable = pr.mergeable;
  const status = pr.mergeStateStatus;
  if (state === 'MERGED') return { ok: true, action: 'skip', reason: 'PR already merged' };
  // A closed PR must not be merged into, pushed to, or polled: stop now, not after 8 polls.
  if (state === 'CLOSED') return { ok: false, action: 'refused', reason: `PR ${prNum} is closed without being merged` };
  if (mergeable === 'CONFLICTING') return { ok: true, action: 'merge-in', reason: 'PR conflicts with the base' };
  if (mergeable === 'MERGEABLE' && status === 'BEHIND') {
    return { ok: true, action: 'merge-in', reason: 'the base requires the head to be up to date and the head is behind' };
  }
  if (mergeable === 'MERGEABLE' && status !== 'UNKNOWN') {
    return { ok: true, action: 'skip', reason: `mergeable, status ${status}` };
  }
  return { ok: true, action: 'poll', reason: 'GitHub has not finished computing mergeability' };
}

const gitRun = (args, cwd) => run('git', args, cwd);
// A submodule's `ignore = all` hides its pointer from `git diff`, staged or committed; this shows it.
const SEE_SUBMODULES = '--ignore-submodules=dirty';
const names = (out) => out.split('\n').filter(Boolean);
const isAncestor = (a, b, cwd) => gitRun(['merge-base', '--is-ancestor', a, b], cwd).ok;

/**
 * The commits a `redo-merge-in` may drop: those in HEAD on neither the tip nor the base, when there
 * is at least one and each has exactly two parents, the first in the tip's history and the second in
 * the base's. Anything else, or git not answering, is [].
 * @example mergeInsToRedo(tipSha, 'refs/remotes/origin/main', cwd) // ['<merge id>'] or []
 * @returns {string[]} full commit ids
 */
function mergeInsToRedo(tip, baseRef, cwd) {
  const list = gitRun(['rev-list', '--parents', 'HEAD', `^${tip}`, `^${baseRef}`], cwd);
  if (!list.ok) return [];
  const commits = names(list.out).map((line) => line.split(' '));
  const isMergeIn = ([, first, second, ...more]) =>
    second !== undefined && more.length === 0 && isAncestor(first, tip, cwd) && isAncestor(second, baseRef, cwd);
  return commits.every(isMergeIn) ? commits.map(([id]) => id) : [];
}

/**
 * The paths whose record differs between two `git diff --name-status -z --no-renames` listings,
 * including a path only one of them has.
 * @example pathsThatDiffer('A\0new\0D\0gone\0', 'D\0gone\0') // ['new']
 * @returns {string[]} sorted paths
 */
function pathsThatDiffer(oneZ, otherZ) {
  const records = (z) => {
    const parts = z.split('\0');
    const byPath = new Map();
    for (let i = 0; i + 1 < parts.length; i += 2) byPath.set(parts[i + 1], parts[i]);
    return byPath;
  };
  const one = records(oneZ);
  const other = records(otherZ);
  return [...new Set([...one.keys(), ...other.keys()])].filter((p) => one.get(p) !== other.get(p)).sort();
}

/**
 * `git update-index -z --index-info` input that re-stages what `git diff --cached --raw -z` lists:
 * each entry's staged mode and blob, or mode 0 (removal) for a staged deletion.
 * @example stagedIndexInfo(':100644 100644 aaa bbb M\0src/a.js\0') // {entries: 1, input: '100644 bbb\tsrc/a.js\0', paths: ['src/a.js']}
 * @returns {{entries: number, input: string, paths: string[]}}
 */
function stagedIndexInfo(rawZ) {
  const parts = rawZ.split('\0');
  let input = '';
  const paths = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = parts[i].replace(/^:/, '').split(' ');
    const p = parts[i + 1];
    if (meta.length < 5 || !p) continue;
    input += `${meta[1]} ${meta[3]}\t${p}\0`;
    paths.push(p);
  }
  return { entries: paths.length, input, paths };
}

/**
 * @param {{pr: number|string, base: string, judged: string, roundsLeft?: number|string, branch?: string, cwd?: string}} args
 * @example syncHead({ pr: 7, base: 'main', judged: 'none', roundsLeft: 1 })
 * @returns {{ok: boolean, reason?: string, branch?: string|null, head?: string|null, judged?: string, moved?: boolean|null, unjudged?: boolean,
 *   sync?: string, baseOnly?: boolean, changed?: string[], onGreen?: 'go-on'|'moved'|'merge-with-issue', dropped?: string[], issues?: string[]}}
 */
function syncHead(args) {
  const a = args || {};
  const fail = (reason) => ({ ok: false, reason });
  if (!/^[0-9]+$/.test(String(a.pr === undefined ? '' : a.pr))) return fail(USAGE);
  const isName = (s) => typeof s === 'string' && s !== '' && !s.startsWith('-');
  for (const k of ['base', 'judged', 'branch']) {
    if (k === 'branch' && a[k] === undefined) continue; // optional
    if (!isName(a[k])) return fail(`${USAGE} (bad --${k})`);
  }
  if (a.judged !== 'none' && !/^[0-9a-f]{7,64}$/i.test(a.judged)) return fail(`${USAGE} (--judged must be a sha or none)`);
  const roundsLeft = a.roundsLeft === undefined ? 'none' : String(a.roundsLeft);
  if (!/^([0-9]+|none)$/.test(roundsLeft)) return fail(`${USAGE} (--rounds-left must be a number or none)`);
  const cwd = a.cwd;

  const v = run('gh', ['pr', 'view', String(a.pr), '--json', 'state,headRefName'], cwd);
  if (!v.ok) return fail(`could not read PR ${a.pr}: ${v.err || 'gh failed'}`);
  let state;
  let branch;
  try {
    ({ state, headRefName: branch } = JSON.parse(v.out));
  } catch {
    return fail(`could not parse gh output for PR ${a.pr}`);
  }
  if (state === 'MERGED') {
    return { ok: true, branch: isName(branch) ? branch : null, head: null, judged: a.judged, moved: false, unjudged: false, sync: 'none', baseOnly: false, changed: [], onGreen: 'go-on', dropped: [], issues: [] };
  }
  if (state === 'CLOSED') return fail(`PR ${a.pr} is closed without being merged`);
  // The name goes into git arguments below, so an option-shaped one is refused before any git call.
  if (!isName(branch)) return fail(`PR ${a.pr} has no usable head branch name`);
  if (a.branch !== undefined && a.branch !== branch) return fail(`--branch is ${a.branch}, but PR ${a.pr}'s branch is ${branch}`);
  // Only the PR's own branch may be moved: a fast-forward or merge on any other checkout would
  // rewrite the wrong branch (record-files merge-base-in refuses the same way).
  const cur = gitRun(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  if (!cur.ok || cur.out !== branch) return fail(`current branch is ${cur.out || 'unknown'}, not ${branch}`);

  const f = gitRun(['fetch', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`, `+refs/heads/${a.base}:refs/remotes/origin/${a.base}`], cwd);
  if (!f.ok) return fail(`could not fetch origin ${branch} and ${a.base}: ${f.err}`);
  const tipR = gitRun(['rev-parse', '--verify', `refs/remotes/origin/${branch}^{commit}`], cwd);
  if (!tipR.ok) return fail(`origin/${branch} does not name a commit`);
  const tip = tipR.out;
  const localR = gitRun(['rev-parse', '--verify', 'HEAD'], cwd);
  if (!localR.ok) return fail('could not read local HEAD');
  const local = localR.out;

  let sync = 'none';
  let dropped = [];
  const issues = [];
  // Local strictly ahead of the tip (this run's own commit whose push has not landed yet, e.g. a
  // merge-in whose push failed before a resume): origin has not moved, there is nothing to catch
  // up with, and it is not two writers. Custody's local-versus-head check still guards the merge.
  if (local !== tip && !isAncestor(tip, local, cwd)) {
    if (isAncestor(local, tip, cwd)) {
      const ff = gitRun(['merge', '--ff-only', tip], cwd);
      if (!ff.ok) return fail(`could not fast-forward to ${tip}: ${ff.err}`);
      sync = 'fast-forward';
    } else if ((dropped = mergeInsToRedo(tip, `refs/remotes/origin/${a.base}`, cwd)).length > 0) {
      // Intent-to-add entries (`git add -N`): `reset --keep` would unmark them, so any of them refuses
      // before a ref or the index changes. Read from the index (the working copy may be deleted, or
      // hidden by skip-worktree or assume-unchanged): they are the paths whose staged record differs
      // between git's two views of such entries, new or already in HEAD.
      const list = (view) => gitRun(['diff', '--cached', '--name-status', '-z', '--no-renames', '--no-relative', SEE_SUBMODULES, view], cwd);
      const shown = list('--ita-visible-in-index');
      const hidden = list('--ita-invisible-in-index');
      if (!shown.ok || !hidden.ok) return fail(`could not move ${branch} to ${tip} to redo the merge-in: ${shown.err || hidden.err}`);
      const intentToAdd = pathsThatDiffer(shown.out, hidden.out);
      if (intentToAdd.length > 0) return fail(`could not move ${branch} to ${tip} to redo the merge-in: marked intent-to-add (git add -N), and the move would unmark them: ${intentToAdd.join(', ')}. Add or unstage them yourself`);
      // `reset --keep` keeps the working tree but rewrites the whole index, so a path staged and then
      // edited again would lose its staged version even when the move does not touch it.
      // --no-relative on every listing: diff.relative would narrow it to the caller's subdirectory.
      const staged = gitRun(['diff', '--cached', '--name-only', '--no-renames', '--no-relative', SEE_SUBMODULES], cwd);
      const unstaged = gitRun(['diff', '--name-only', '--no-renames', '--no-relative', SEE_SUBMODULES], cwd);
      if (!staged.ok || !unstaged.ok) return fail(`could not move ${branch} to ${tip} to redo the merge-in: ${staged.err || unstaged.err}`);
      const edited = new Set(names(unstaged.out));
      const both = names(staged.out).filter((p) => edited.has(p));
      if (both.length > 0) return fail(`could not move ${branch} to ${tip} to redo the merge-in: staged and then edited again, so the staged version would be lost: ${both.join(', ')}. Commit them or unstage them yourself`);
      // What is staged, as index entries, so it is staged again after the move: `reset --keep` keeps
      // these paths' content in the working tree (it refuses when the move touches one of them) but
      // leaves them unstaged. Each line carries the staged mode and blob, or mode 0 for a deletion.
      const raw = gitRun(['diff', '--cached', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-relative', SEE_SUBMODULES], cwd);
      if (!raw.ok) return fail(`could not move ${branch} to ${tip} to redo the merge-in: ${raw.err}`);
      const indexInfo = stagedIndexInfo(raw.out);
      // Kept before the move, so a dropped commit is never reachable only through the reflog.
      for (const id of dropped) {
        const k = gitRun(['update-ref', `refs/ensemble/dropped/${id}`, id], cwd);
        if (!k.ok) return fail(`could not keep ${id} under refs/ensemble/dropped, so it was not dropped: ${k.err}`);
      }
      // --keep, never --hard: git refuses rather than overwrite an uncommitted edit.
      const reset = gitRun(['reset', '--keep', tip], cwd);
      if (!reset.ok) return fail(`could not move ${branch} to ${tip} to redo the merge-in: ${reset.err}`);
      const refs = dropped.map((id) => `refs/ensemble/dropped/${id}`).join(', ');
      if (indexInfo.entries > 0) {
        const re = run('git', ['update-index', '-z', '--index-info'], cwd, indexInfo.input);
        // The drop has happened and a resume will not report it, so this reason names where it is kept.
        if (!re.ok) return fail(`moved ${branch} to ${tip} to redo the merge-in (the dropped merge is kept at ${refs}), but could not stage again what was staged before (${indexInfo.paths.join(', ')}); the changes are in the working tree, unstaged: ${re.err}`);
      }
      sync = 'redo-merge-in';
      issues.push(`dropped this checkout's unpushed merge of ${a.base} (${dropped.join(', ')}) to take origin/${branch}; it is kept locally at ${refs}. If it was a hand merge or hand repair of ${a.base}, recover it from there`);
    } else {
      // Three-dot: what local changed since it left the tip's history. diff.relative off, or a
      // run from a subdirectory would not see a commit outside it.
      const own = gitRun(['-c', 'diff.relative=false', 'diff', '--name-only', '--no-renames', SEE_SUBMODULES, `${tip}...HEAD`], cwd);
      const ownPaths = own.ok ? names(own.out) : null;
      const bad = ownPaths ? ownPaths.filter((p) => !isRecordFile(p)) : null;
      if (!ownPaths || bad.length > 0) {
        const commits = names(gitRun(['rev-list', '--oneline', `${tip}..HEAD`], cwd).out).join('; ');
        return fail(`local branch has commits that are not on origin/${branch} and change non-record files${bad ? ` (${bad.join(', ')})` : ''}: ${commits}. Two writers on one branch is a conflict, not a moved head: push or rebase them yourself`);
      }
      const m = gitRun(['merge', '--no-ff', '--no-edit', tip], cwd);
      if (!m.ok) {
        gitRun(['merge', '--abort'], cwd);
        return fail(`merging origin/${branch} into the local record-file commits conflicted; the merge was aborted: ${m.err}`);
      }
      sync = 'merged';
    }
  }

  // Compare full ids: an abbreviated or upper-case --judged naming the tip is not a move.
  // resolveCommit fetches an id this checkout lacks, so a judged head that was force-pushed over is
  // compared. Unresolvable (or `none`) is unknown, and unknown means wait.
  const judgedFull = a.judged === 'none' ? null : resolveCommit(a.judged, cwd).sha || null;
  const unjudged = !judgedFull;
  // Unjudged is not "another writer pushed": with nothing to compare the tip with, `moved` is null
  // (unknown), never true. The caller still waits for CI on the tip, as it does on any head that is
  // not the judged one.
  const moved = unjudged ? null : tip !== judgedFull;
  let baseOnly = false;
  let changed = [];
  if (moved && judgedFull) {
    // Which changes since the judged head are NOT from the base? custody's base rule, applied to
    // every class but record files (a test-only commit from another session is more than a base
    // merge). When git cannot answer, every non-record path counts as changed.
    const mb = gitRun(['merge-base', tip, `origin/${a.base}`], cwd);
    const d = diffAgainstBase(judgedFull, tip, mb.ok ? mb.out : null, (p) => !isRecordFile(p), cwd);
    changed = d.kept.filter((p) => !d.fromBase.has(p));
    baseOnly = !d.error && changed.length === 0;
  }
  let onGreen = 'go-on';
  if (moved && !unjudged && !baseOnly) onGreen = Number(roundsLeft) > 0 ? 'moved' : 'merge-with-issue';
  // Conditional wording: the caller records it before the wait, which may still come back red.
  if (onGreen === 'merge-with-issue') {
    // `tip` is not named as the merged head: the merge step may push a merge-in on top of it.
    issues.push(`no fix-loop round is available, so on green CI the merge goes ahead with another writer's commits (since ${judgedFull}, branch tip ${tip}) and no findings collected on them`);
  }
  if (unjudged && a.judged !== 'none') {
    issues.push(`the recorded judged head ${a.judged} could not be resolved, so on green CI the merge goes ahead with no findings round for what changed since it`);
  }
  return { ok: true, branch, head: tip, judged: a.judged, moved, unjudged, sync, baseOnly, changed, onGreen, dropped, issues };
}

function flag(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main(argv) {
  const emit = (o) => {
    process.stdout.write(JSON.stringify(o) + '\n');
    return 0;
  };
  if (argv[0] === 'decide') return emit(decide({ pr: flag(argv, '--pr') }));
  if (argv[0] === 'pre-ci') return emit(preCi({ pr: flag(argv, '--pr') }));
  if (argv[0] === 'sync-head') {
    return emit(syncHead({ pr: flag(argv, '--pr'), branch: flag(argv, '--branch'), base: flag(argv, '--base'), judged: flag(argv, '--judged'), roundsLeft: flag(argv, '--rounds-left') }));
  }
  return emit({ ok: false, action: 'refused', reason: USAGE });
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { decide, preCi, syncHead, main };
