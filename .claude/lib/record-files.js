'use strict';

/**
 * record-files.js -- the one definition of a "record file" (a file the framework itself writes
 * while a feature runs) and the merge step that resolves clashes in them.
 *
 * WHY ONE MODULE: custody.classifyPath (what counts as unshipped) and /ship-build's merge-base
 * step (what may be auto-resolved) must agree on which files are record files, so both read
 * `isRecordFile` from here. This file must not require custody.js (that would be a cycle).
 *
 * RECORD FILES: `.claude/verification-notes.md`, the root `OWNER-CALLS.md`, `.trd-state`, anything under `.trd-state/`.
 * (`.trd-statex/...` is not one.)
 *
 * mergeBase decides what clashes with a REAL local `git merge --no-ff --no-commit`, so the
 * project's own `.gitattributes` (a union line included) applies exactly as for a person.
 * Union order is "ours, then theirs" (`git merge-file --union`).
 *
 * CLI (run from the project root; prints ONE JSON line and exits 0, even on refusal):
 *   node record-files.js merge-base-in --base <ref> --branch <name> --pr-head <sha>
 *   node record-files.js commit-notes --branch <work branch> [--message <text>]
 *
 * Every process call goes through `run`: `spawnSync` with an argument array (no shell).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const NOTES_FILE = '.claude/verification-notes.md';
// The owner-call log is append-only, so a clash keeps both sides (union). Root path only.
const OWNER_CALLS_FILE = 'OWNER-CALLS.md';

/** True for a repo-relative, forward-slash path the framework writes itself. */
function isRecordFile(p) {
  return p === NOTES_FILE || p === OWNER_CALLS_FILE || p === '.trd-state' || String(p).startsWith('.trd-state/');
}

/** @returns {{recordOnly: boolean, notRecord: string[]}} for a list of unmerged paths. */
function classifyClash(paths) {
  const notRecord = paths.filter((p) => !isRecordFile(p));
  return { recordOnly: notRecord.length === 0, notRecord };
}

/**
 * Runs one process without a shell (merge-up.js uses it too). Never throws.
 * Lives here, not in a new module: ci-baseline.js is copied elsewhere with only this file beside it.
 * @example run('gh', ['pr', 'view', '7', '--json', 'state'], cwd)
 * @returns {{ok: boolean, status: number|null, out: string, raw: string, stderr: string, err: string}}
 *   `out` is trimmed stdout, `raw` and `stderr` are untrimmed; `err` is trimmed stderr, or the
 *   spawn error when there is no stderr (a missing binary).
 */
function run(cmd, args, cwd, input) {
  const r = spawnSync(cmd, args, { cwd, env: process.env, encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  return {
    ok: !r.error && r.status === 0,
    status: r.status,
    out: (r.stdout || '').trim(),
    raw: r.stdout || '',
    stderr: r.stderr || '',
    err: (r.stderr || (r.error && r.error.message) || '').trim(),
  };
}

function git(args, cwd, input) {
  const r = run('git', args, cwd, input);
  // git puts some failure text on stdout (merge conflicts), so a non-zero exit reports both.
  return r.status && r.raw ? { ...r, err: (r.stderr + r.raw).trim() } : r;
}

const refuse = (reason, extra) => ({ ok: false, outcome: 'refused', reason, ...extra });
const stopped = (reason, extra) => ({ ok: false, outcome: 'stopped', reason, ...extra });

/** Tracked paths with uncommitted changes (rename sources included). */
function dirtyTracked(cwd) {
  const r = git(['status', '--porcelain=v1', '-z', '--untracked-files=no', '--no-renames'], cwd);
  if (!r.ok) return null;
  return r.raw
    .split('\0')
    .filter(Boolean)
    .map((e) => e.slice(3));
}

/** Content of an index stage, or null when that stage is absent. */
function stage(n, p, cwd) {
  const r = git(['show', `:${n}:${p}`], cwd);
  return r.ok ? r.raw : null;
}

/** The union of both sides of one clashing record file, or {error}. */
function unionOf(p, cwd, tmpDir) {
  const base = stage(1, p, cwd) || '';
  const ours = stage(2, p, cwd);
  const theirs = stage(3, p, cwd);
  if (ours === null || theirs === null) return { error: `${p}: deleted on one side, cannot be merged` };
  const files = { ours, base, theirs };
  for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(tmpDir, k), v);
  const r = git(['merge-file', '--union', '-p', path.join(tmpDir, 'ours'), path.join(tmpDir, 'base'), path.join(tmpDir, 'theirs')], cwd);
  // merge-file exits with the number of conflicts (0 under --union) and a negative/255 on error.
  if (!r.ok) return { error: `${p}: git merge-file failed: ${r.err}` };
  return { text: r.raw };
}

/**
 * Merges `base` into the current branch, keeping both sides of any clashing record file.
 * @param {{base: string, branch: string, prHead: string}} opts
 * @param {string} [cwd]
 * @returns {{ok: true, outcome: 'clean'|'resolved', head: string, resolved?: string[]}
 *   | {ok: false, outcome: 'refused'|'stopped', reason: string, notRecord?: string[], invalidJson?: string[]}}
 *   `refused` means nothing was attempted; `stopped` means the merge was attempted and aborted.
 *   Either way HEAD and the working tree are as they were.
 */
function mergeBase({ base, branch, prHead }, dir = process.cwd()) {
  if (!base || !branch || !prHead) return refuse('merge-base-in needs --base, --branch and --pr-head');
  // git reports unmerged paths relative to the top level; work from there so writes land on them.
  const top = git(['rev-parse', '--show-toplevel'], dir);
  if (!top.ok) return refuse(`not a git work tree: ${top.err}`);
  const cwd = top.out;
  const cur = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  if (!cur.ok || cur.out !== branch) return refuse(`current branch is ${cur.out || 'unknown'}, not ${branch}`);
  if (!git(['merge-base', '--is-ancestor', prHead, 'HEAD'], cwd).ok) {
    return refuse(`HEAD does not contain the PR head ${prHead}`);
  }
  const dirty = dirtyTracked(cwd);
  if (dirty === null) return refuse('git status failed');
  const dirtyCode = dirty.filter((p) => !isRecordFile(p));
  if (dirtyCode.length) return refuse(`uncommitted changes outside the record files: ${dirtyCode.join(', ')}`, { notRecord: dirtyCode });

  const m = git(['merge', '--no-ff', '--no-commit', base], cwd);
  const mergeInProgress = git(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], cwd).ok;
  const unmerged = git(['diff', '--name-only', '--diff-filter=U', '-z'], cwd).raw.split('\0').filter(Boolean);

  if (!m.ok && !mergeInProgress && unmerged.length === 0) {
    // git refused before merging (for example a dirty record file the merge would overwrite).
    return stopped(`git merge refused: ${m.err}`);
  }
  const abort = (reason, extra) => {
    git(['merge', '--abort'], cwd);
    return stopped(reason, extra);
  };

  if (unmerged.length === 0) {
    if (mergeInProgress) {
      const c = git(['commit', '--no-edit'], cwd);
      if (!c.ok) return abort(`git commit failed: ${c.err}`);
    }
    return { ok: true, outcome: 'clean', head: git(['rev-parse', 'HEAD'], cwd).out };
  }

  const { recordOnly, notRecord } = classifyClash(unmerged);
  if (!recordOnly) return abort(`clashes outside the record files: ${notRecord.join(', ')}`, { notRecord });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-files-'));
  try {
    const resolved = [];
    for (const p of unmerged) {
      const u = unionOf(p, cwd, tmpDir);
      if (u.error) return abort(u.error);
      if (p.endsWith('.json')) {
        try {
          JSON.parse(u.text);
        } catch (e) {
          return abort(`${p}: both sides kept is not valid JSON`, { invalidJson: [p] });
        }
      }
      resolved.push({ p, text: u.text });
    }
    for (const { p, text } of resolved) {
      fs.writeFileSync(path.join(cwd, p), text);
      const a = git(['add', '--', p], cwd);
      if (!a.ok) return abort(`git add ${p} failed: ${a.err}`);
    }
    const c = git(['commit', '--no-edit'], cwd);
    if (!c.ok) return abort(`git commit failed: ${c.err}`);
    return { ok: true, outcome: 'resolved', head: git(['rev-parse', 'HEAD'], cwd).out, resolved: unmerged };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/** Branch names that count as "the default branch": origin/HEAD, else main / master / init.defaultBranch.
 * Same rule as record-ref.js defaultBranches, copied here because this file must not require other libs. */
function defaultBranches(top) {
  const prefix = 'refs/remotes/origin/';
  const head = git(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], top);
  if (head.ok && head.out.startsWith(prefix) && head.out.length > prefix.length) return [head.out.slice(prefix.length)];
  const names = ['main', 'master'];
  const cfg = git(['config', '--get', 'init.defaultBranch'], top);
  if (cfg.ok && cfg.out) names.push(cfg.out);
  return names;
}

/**
 * Commits the verification-notes file, and only that path, on the work branch so a later push carries it.
 * Other staged or unstaged changes are left exactly as they were (`git commit -- <path>` is "only" mode).
 * @example commitNotes({ branch: 'feature/x' }, process.cwd()) // => { ok: true, outcome: 'committed', commit: '<sha>' }
 * @returns {{ok: boolean, outcome: 'committed'|'unchanged'|'skipped'|'refused', reason?: string, commit?: string}}
 *   `skipped`: on the default branch (nothing staged or committed). `refused`: wrong or no branch, or git failed.
 */
function commitNotes({ branch, message } = {}, dir = process.cwd()) {
  if (!branch) return refuse('commit-notes needs --branch');
  const top = git(['rev-parse', '--show-toplevel'], dir);
  if (!top.ok) return refuse(`not a git work tree: ${top.err}`);
  const cwd = top.out;
  const cur = git(['symbolic-ref', '--quiet', '--short', 'HEAD'], cwd);
  if (!cur.ok || !cur.out) return refuse('HEAD is detached');
  if (defaultBranches(cwd).includes(cur.out)) return { ok: true, outcome: 'skipped', reason: `on the default branch ${cur.out}` };
  if (cur.out !== branch) return refuse(`current branch is ${cur.out}, not ${branch}`);
  const st = git(['status', '--porcelain', '--', NOTES_FILE], cwd);
  if (!st.ok) return refuse(`git status failed: ${st.err}`);
  if (!st.out) return { ok: true, outcome: 'unchanged' };
  // `git add` would mark a conflicted notes file resolved, and a merge in progress refuses a
  // partial commit anyway: refuse both before touching the index.
  if (/^(DD|AU|UD|UA|DU|AA|UU)/.test(st.out)) return refuse(`${NOTES_FILE} has an unresolved merge conflict`);
  if (git(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], cwd).ok) return refuse('a merge is in progress');
  // The index entry before `git add`, so a failed commit can put it back exactly ("" = not in the index).
  const before = git(['ls-files', '-s', '--', NOTES_FILE], cwd);
  if (!before.ok) return refuse(`git ls-files failed: ${before.err}`);
  const restore = () =>
    before.out
      ? git(['update-index', '--index-info'], cwd, `${before.out}\n`)
      : git(['rm', '--cached', '-q', '--', NOTES_FILE], cwd);
  // `git commit -- <path>` fails on an untracked path, so add it first.
  const a = git(['add', '--', NOTES_FILE], cwd);
  if (!a.ok) {
    restore();
    return refuse(`git add failed: ${a.err}`);
  }
  const msg = message || `docs(${branch}): verification notes from the run`;
  const c = git(['commit', '-m', msg, '--', NOTES_FILE], cwd);
  if (!c.ok) {
    restore(); // a failed commit (a hook, no identity) leaves the index as it was
    return refuse(`git commit failed: ${c.err}`);
  }
  return { ok: true, outcome: 'committed', commit: git(['rev-parse', 'HEAD'], cwd).out };
}

function flag(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

const USAGE = 'usage: record-files.js merge-base-in --base REF --branch NAME --pr-head SHA | commit-notes --branch NAME [--message TEXT]';

function main(argv) {
  const emit = (o) => {
    process.stdout.write(JSON.stringify(o) + '\n');
    return 0;
  };
  if (argv[0] === 'merge-base-in') {
    return emit(mergeBase({ base: flag(argv, '--base'), branch: flag(argv, '--branch'), prHead: flag(argv, '--pr-head') }));
  }
  if (argv[0] === 'commit-notes') {
    return emit(commitNotes({ branch: flag(argv, '--branch'), message: flag(argv, '--message') }));
  }
  return emit({ ok: false, outcome: 'refused', reason: USAGE });
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { isRecordFile, classifyClash, mergeBase, commitNotes, run, main };
