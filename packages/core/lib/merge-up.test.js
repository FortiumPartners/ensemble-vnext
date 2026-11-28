'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decide, preCi } = require('./merge-up');

const LIB = path.join(__dirname, 'merge-up.js');
const origPath = process.env.PATH;
let bin;

beforeAll(() => {
  bin = fs.mkdtempSync(path.join(os.tmpdir(), 'merge-up-'));
  fs.writeFileSync(
    path.join(bin, 'gh'),
    '#!/bin/sh\n[ -n "$STUB_GH_LOG" ] && echo "$*" >> "$STUB_GH_LOG"\n[ -n "$STUB_PR_FAIL" ] && { echo "HTTP 404" >&2; exit 1; }\necho "$STUB_PR_JSON"\n',
    { mode: 0o755 },
  );
  process.env.PATH = `${bin}${path.delimiter}${origPath}`;
});
afterAll(() => {
  process.env.PATH = origPath;
  fs.rmSync(bin, { recursive: true, force: true });
});
afterEach(() => {
  delete process.env.STUB_PR_JSON;
  delete process.env.STUB_PR_FAIL;
  delete process.env.STUB_GH_LOG;
});

const pr = (state, mergeable, mergeStateStatus) => {
  process.env.STUB_PR_JSON = JSON.stringify({ state, mergeable, mergeStateStatus });
};

describe('decide', () => {
  test('a merged PR is skipped even though it reads UNKNOWN', () => {
    pr('MERGED', 'UNKNOWN', 'UNKNOWN');
    expect(decide({ pr: 7 })).toMatchObject({ ok: true, action: 'skip' });
  });

  test('a closed, unmerged PR is refused, never merged into or polled', () => {
    pr('CLOSED', 'CONFLICTING', 'DIRTY');
    expect(decide({ pr: 7 })).toMatchObject({ ok: false, action: 'refused' });
    pr('CLOSED', 'UNKNOWN', 'UNKNOWN');
    expect(decide({ pr: 7 }).reason).toMatch(/closed/);
  });

  test('UNKNOWN mergeable on an open PR is poll', () => {
    pr('OPEN', 'UNKNOWN', 'UNKNOWN');
    expect(decide({ pr: 7 })).toMatchObject({ ok: true, action: 'poll' });
  });

  test('MERGEABLE with an uncomputed status is poll, not skip', () => {
    pr('OPEN', 'MERGEABLE', 'UNKNOWN');
    expect(decide({ pr: 7 }).action).toBe('poll');
  });

  test('CONFLICTING is merge-in', () => {
    pr('OPEN', 'CONFLICTING', 'DIRTY');
    expect(decide({ pr: 7 })).toMatchObject({ ok: true, action: 'merge-in' });
  });

  test('MERGEABLE and BEHIND is merge-in, naming the up-to-date requirement', () => {
    pr('OPEN', 'MERGEABLE', 'BEHIND');
    const r = decide({ pr: 7 });
    expect(r.action).toBe('merge-in');
    expect(r.reason).toMatch(/up to date/i);
  });

  test.each(['CLEAN', 'BLOCKED', 'UNSTABLE'])('MERGEABLE and %s is skip', (status) => {
    pr('OPEN', 'MERGEABLE', status);
    expect(decide({ pr: 7 })).toMatchObject({ ok: true, action: 'skip' });
  });

  test('a failing gh is ok: false with the reason', () => {
    process.env.STUB_PR_FAIL = '1';
    const r = decide({ pr: 7 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/HTTP 404/);
  });

  test('unparseable gh output is ok: false', () => {
    process.env.STUB_PR_JSON = 'not json';
    const r = decide({ pr: 7 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/parse/i);
  });

  test('a non-integer PR is refused', () => {
    expect(decide({ pr: 'x1' })).toMatchObject({ ok: false });
    expect(decide({})).toMatchObject({ ok: false });
  });
});

describe('preCi (the check wait-ci makes before waiting)', () => {
  test('CONFLICTING sends the run to the merge step: conflicted, never a wait', () => {
    pr('OPEN', 'CONFLICTING', 'DIRTY');
    const r = preCi({ pr: 7 });
    expect(r).toMatchObject({ ok: true, action: 'conflicted' });
    expect(r.reason).toMatch(/conflicts with its base/);
  });
  test('MERGEABLE goes on to the CI wait, even when behind (a behind head still gets CI)', () => {
    pr('OPEN', 'MERGEABLE', 'CLEAN');
    expect(preCi({ pr: 7 })).toMatchObject({ ok: true, action: 'proceed' });
    pr('OPEN', 'MERGEABLE', 'BEHIND');
    expect(preCi({ pr: 7 })).toMatchObject({ ok: true, action: 'proceed' });
  });
  test('UNKNOWN polls', () => {
    pr('OPEN', 'UNKNOWN', 'UNKNOWN');
    expect(preCi({ pr: 7 })).toMatchObject({ ok: true, action: 'poll' });
  });
  test('a merged PR proceeds despite reading UNKNOWN; a closed one is refused', () => {
    pr('MERGED', 'UNKNOWN', 'UNKNOWN');
    expect(preCi({ pr: 7 }).action).toBe('proceed');
    pr('CLOSED', 'CONFLICTING', 'DIRTY');
    expect(preCi({ pr: 7 })).toMatchObject({ ok: false, action: 'refused' });
  });
  test('a failing gh and a bad PR number are ok: false', () => {
    process.env.STUB_PR_FAIL = '1';
    expect(preCi({ pr: 7 }).ok).toBe(false);
    delete process.env.STUB_PR_FAIL;
    expect(preCi({ pr: 'x' })).toMatchObject({ ok: false, action: 'refused' });
  });
  test('the CLI prints one JSON line', () => {
    pr('OPEN', 'CONFLICTING', 'DIRTY');
    const r = spawnSync('node', [LIB, 'pre-ci', '--pr', '7'], { encoding: 'utf8', env: process.env });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ action: 'conflicted' });
  });
});

describe('CLI', () => {
  const cli = (...args) => spawnSync('node', [LIB, ...args], { encoding: 'utf8', env: process.env });

  test('prints one JSON line and exits 0', () => {
    pr('OPEN', 'MERGEABLE', 'BEHIND');
    const r = cli('decide', '--pr', '7');
    expect(r.status).toBe(0);
    expect(r.stdout.trim().split('\n')).toHaveLength(1);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, action: 'merge-in' });
  });

  test('a non-integer --pr prints a usage refusal and exits 0', () => {
    const r = cli('decide', '--pr', 'abc');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false, action: 'refused' });
  });

  test('an unknown verb prints a usage refusal', () => {
    expect(JSON.parse(cli('nope').stdout)).toMatchObject({ ok: false, action: 'refused' });
  });

  test('packages/full/lib/merge-up.js is a symlink to the core file', () => {
    const link = path.join(__dirname, '..', '..', 'full', 'lib', 'merge-up.js');
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(link)).toBe('../../core/lib/merge-up.js');
  });
});

describe('sync-head', () => {
  const { syncHead } = require('./merge-up');
  const g = (cwd, ...a) => {
    const r = spawnSync('git', a, { cwd, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const write = (cwd, f, c) => {
    fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true });
    fs.writeFileSync(path.join(cwd, f), c);
  };
  const commit = (cwd, f, c, msg = 'c') => {
    write(cwd, f, c);
    g(cwd, 'add', '-A');
    g(cwd, 'commit', '-q', '-m', msg);
    return g(cwd, 'rev-parse', 'HEAD');
  };
  let root, origin, local, other, A;
  const clone = (dir) => {
    g(root, 'clone', '-q', origin, dir);
    g(path.join(root, dir), 'config', 'user.email', 't@t');
    g(path.join(root, dir), 'config', 'user.name', 't');
    return path.join(root, dir);
  };
  const sync = (judged, extra = {}) => syncHead({ pr: 7, branch: 'feat', base: 'main', judged, cwd: local, ...extra });

  beforeEach(() => {
    process.env.STUB_PR_JSON = JSON.stringify({ state: 'OPEN', headRefName: 'feat' });
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-head-'));
    origin = path.join(root, 'origin.git');
    g(root, 'init', '-q', '--bare', '-b', 'main', origin);
    const seed = clone('seed');
    commit(seed, 'README.md', 'x');
    commit(seed, 'src/a.js', '1');
    g(seed, 'push', '-q', 'origin', 'main');
    g(seed, 'checkout', '-q', '-b', 'feat');
    A = commit(seed, 'src/feature.js', 'f');
    g(seed, 'push', '-q', 'origin', 'feat');
    local = clone('local');
    g(local, 'checkout', '-q', 'feat');
    other = clone('other');
    g(other, 'checkout', '-q', 'feat');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  const baseMergeOnOther = () => {
    g(other, 'checkout', '-q', 'main');
    commit(other, 'src/base.js', 'b');
    g(other, 'push', '-q', 'origin', 'main');
    g(other, 'checkout', '-q', 'feat');
    g(other, 'merge', '-q', '--no-ff', '--no-edit', 'main');
    g(other, 'push', '-q', 'origin', 'feat');
    return g(other, 'rev-parse', 'HEAD');
  };

  test('(a) tip equals judged and local: not moved, HEAD untouched', () => {
    const r = sync(A);
    expect(r).toMatchObject({ ok: true, head: A, moved: false, sync: 'none' });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(A);
  });

  test('(b) a base merge pushed by another clone: moved, baseOnly, fast-forwarded', () => {
    const B = baseMergeOnOther();
    const r = sync(A);
    expect(r).toMatchObject({ ok: true, head: B, moved: true, baseOnly: true, sync: 'fast-forward', changed: [] });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(B);
  });

  test('(c) a feature-file edit, and a test-only commit, are not base-only', () => {
    const B = commit(other, 'src/feature.js', 'f2');
    g(other, 'push', '-q', 'origin', 'feat');
    expect(sync(A)).toMatchObject({ moved: true, baseOnly: false, changed: ['src/feature.js'], head: B });
    g(local, 'reset', '-q', '--hard', A);
    commit(other, 'src/thing.test.js', 't');
    g(other, 'push', '-q', 'origin', 'feat');
    const r = sync(B);
    expect(r).toMatchObject({ moved: true, baseOnly: false, changed: ['src/thing.test.js'] });
  });

  test('(d) judged equals the tip but local is behind: not moved, still fast-forwarded', () => {
    const B = commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    expect(sync(B)).toMatchObject({ moved: false, sync: 'fast-forward' });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(B);
  });

  test('(e) a local record-file commit is merged, and custody no longer refuses', () => {
    const { reconcile } = require('./custody');
    commit(local, '.trd-state/f/implement.json', '{}', 'record');
    const B = commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    const custodyArgs = { stateDir: path.join(local, '.trd-state', 'f'), trdPath: null, cwd: local, head: B };
    // Before the sync: local sits behind the tip (it lacks src/more.js), so custody sees a
    // shipped-file mismatch between the local tree and the PR head and refuses.
    const before = reconcile(custodyArgs);
    expect(before.action).toBe('refused');
    expect(before.differing).toEqual(['src/more.js']);
    const r = sync(A);
    expect(r).toMatchObject({ ok: true, sync: 'merged', head: B });
    // The merge brought the tip in; only the record file differs from it, and custody ignores that.
    expect(g(local, 'diff', '--name-only', B, 'HEAD')).toBe('.trd-state/f/implement.json');
    expect(g(local, 'merge-base', '--is-ancestor', B, 'HEAD') ?? '').toBe('');
    expect(reconcile(custodyArgs).action).not.toBe('refused');
  });

  test('(f) a local source commit not on the tip is a divergence; HEAD unchanged', () => {
    const L = commit(local, 'src/mine.js', 'x');
    commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    const r = sync(A);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/src\/mine\.js/);
    expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
  });

  test('a conflicting record-file merge is aborted', () => {
    commit(local, '.trd-state/f/a.json', 'local', 'record');
    commit(other, '.trd-state/f/a.json', 'remote');
    g(other, 'push', '-q', 'origin', 'feat');
    const before = g(local, 'rev-parse', 'HEAD');
    expect(sync(A).ok).toBe(false);
    expect(g(local, 'rev-parse', 'HEAD')).toBe(before);
    expect(g(local, 'status', '--porcelain')).toBe('');
  });

  test('(g) a MERGED PR touches nothing; a CLOSED one is refused', () => {
    commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    process.env.STUB_PR_JSON = JSON.stringify({ state: 'MERGED' });
    expect(sync(A)).toMatchObject({ ok: true, moved: false, unjudged: false, onGreen: 'go-on', dropped: [], issues: [] });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(A);
    expect(g(local, 'rev-parse', '--verify', '-q', 'origin/feat')).toBe(A);
    process.env.STUB_PR_JSON = JSON.stringify({ state: 'CLOSED' });
    expect(sync(A).ok).toBe(false);
  });

  test('(h) a failing gh is ok: false', () => {
    process.env.STUB_PR_FAIL = '1';
    expect(sync(A).ok).toBe(false);
  });

  test('(i) --judged none is not reported as moved: moved is null, unjudged', () => {
    expect(sync('none')).toMatchObject({ ok: true, moved: null, unjudged: true, judged: 'none', baseOnly: false, changed: [] });
  });

  test('an abbreviated or upper-case --judged naming the tip is not moved', () => {
    expect(sync(A.slice(0, 10))).toMatchObject({ ok: true, moved: false });
    expect(sync(A.toUpperCase())).toMatchObject({ ok: true, moved: false });
  });

  test('an unresolvable --judged is not "another writer pushed": moved null, no base excuse', () => {
    expect(sync('deadbeefdeadbeef')).toMatchObject({ ok: true, moved: null, unjudged: true, baseOnly: false, changed: [] });
  });

  const pushOther = (file) => {
    const sha = commit(other, file, 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    return sha;
  };

  test.each(['deadbeefdeadbeef', 'dead'.repeat(10)])('an unresolvable recorded judged id %s is unjudged: go-on, and one sentence naming it', (id) => {
    const r = sync(id, { roundsLeft: '0' });
    expect(r).toMatchObject({ ok: true, branch: 'feat', moved: null, unjudged: true, onGreen: 'go-on', dropped: [] });
    expect(r.issues).toEqual([`the recorded judged head ${id} could not be resolved, so on green CI the merge goes ahead with no findings round for what changed since it`]);
  });

  test('--judged none is unjudged: go-on, with nothing to say', () => {
    expect(sync('none', { roundsLeft: '1' })).toMatchObject({ ok: true, moved: null, unjudged: true, onGreen: 'go-on', issues: [] });
  });

  test('another writer\'s change with a round left is moved', () => {
    pushOther('src/more.js');
    expect(sync(A, { roundsLeft: '1' })).toMatchObject({ ok: true, moved: true, unjudged: false, onGreen: 'moved', issues: [] });
  });

  test.each(['0', 'none', undefined])('another writer\'s change with rounds left %p is merge-with-issue, with one sentence', (roundsLeft) => {
    const B = pushOther('src/more.js');
    const r = sync(A, { roundsLeft });
    expect(r).toMatchObject({ ok: true, unjudged: false, onGreen: 'merge-with-issue' });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]).toContain(B);
    expect(r.issues[0]).toMatch(/another writer.*no findings/);
  });

  test('base-only and not-moved are go-on, with nothing to say', () => {
    expect(sync(A)).toMatchObject({ moved: false, unjudged: false, onGreen: 'go-on', issues: [] });
    baseMergeOnOther();
    expect(sync(A)).toMatchObject({ moved: true, baseOnly: true, unjudged: false, onGreen: 'go-on', issues: [] });
  });

  test('a full judged id on origin but not in the checkout is fetched and compared', () => {
    // Judged, then force-pushed over: no branch reaches it, so fetching the branch does not bring it.
    const judged = pushOther('src/judged.js');
    g(other, 'reset', '-q', '--hard', A);
    commit(other, 'src/more.js', 'm');
    g(origin, 'config', 'receive.denyNonFastForwards', 'false'); // some machines' git config denies it
    g(other, 'push', '-q', '--force', 'origin', 'feat');
    expect(spawnSync('git', ['cat-file', '-e', `${judged}^{commit}`], { cwd: local }).status).not.toBe(0);
    const r = sync(judged, { roundsLeft: '1' });
    expect(r).toMatchObject({ ok: true, moved: true, unjudged: false, onGreen: 'moved' });
    expect(r.changed).toEqual(['src/judged.js', 'src/more.js']);
  });

  test.each(['-1', 'two', ''])('a --rounds-left of %p is refused', (roundsLeft) => {
    const r = sync(A, { roundsLeft });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/rounds-left/);
  });

  test('the CLI passes --rounds-left through', () => {
    pushOther('src/more.js');
    const r = spawnSync('node', [LIB, 'sync-head', '--pr', '7', '--base', 'main', '--judged', A, '--rounds-left', '2'], { cwd: local, encoding: 'utf8', env: process.env });
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, onGreen: 'moved' });
  });

  test('diff.relative run from a subdirectory neither hides a local source commit nor a peer change', () => {
    g(local, 'config', 'diff.relative', 'true');
    const B = commit(other, 'top.js', 'peer');
    g(other, 'push', '-q', 'origin', 'feat');
    const sub = path.join(local, 'src');
    expect(sync(A, { cwd: sub })).toMatchObject({ ok: true, head: B, baseOnly: false, changed: ['top.js'] });
    const L = commit(local, 'mine.js', 'x');
    commit(other, 'top.js', 'peer again');
    g(other, 'push', '-q', 'origin', 'feat');
    const r = sync(B, { cwd: sub });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Two writers/);
    expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
  });

  describe('an unpushed merge-in on a diverged branch', () => {
    /** Pushes `file` to `branch` from the other clone, then returns that clone to feat. */
    const pushTo = (branch, file) => {
      g(other, 'checkout', '-q', '-B', branch, 'origin/main');
      commit(other, file, 'b');
      g(other, 'push', '-q', 'origin', branch);
      g(other, 'checkout', '-q', 'feat');
    };
    /** This run's own merge of `origin/<branch>` into local feat, never pushed. */
    const mergeLocally = (branch) => {
      g(local, 'fetch', '-q', 'origin');
      g(local, 'merge', '-q', '--no-ff', '--no-edit', `origin/${branch}`);
      return g(local, 'rev-parse', 'HEAD');
    };
    const peerPush = (file = 'src/more.js') => {
      const sha = commit(other, file, 'peer');
      g(other, 'push', '-q', 'origin', 'feat');
      return sha;
    };
    const kept = (id) => spawnSync('git', ['rev-parse', '--verify', '-q', `refs/ensemble/dropped/${id}`], { cwd: local, encoding: 'utf8' }).stdout.trim();

    test('is dropped for the tip: redo-merge-in, the merge named and kept under refs/ensemble/dropped', () => {
      pushTo('main', 'src/base.js');
      const M = mergeLocally('main');
      const B = peerPush();
      const r = sync(A, { roundsLeft: '1' });
      expect(r).toMatchObject({ ok: true, head: B, sync: 'redo-merge-in', dropped: [M], moved: true, onGreen: 'moved', changed: ['src/more.js'] });
      expect(g(local, 'rev-parse', 'HEAD')).toBe(B);
      expect(g(local, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('feat');
      expect(g(local, 'status', '--porcelain')).toBe('');
      expect(kept(M)).toBe(M);
      expect(r.issues).toHaveLength(1);
      expect(r.issues[0]).toContain(`refs/ensemble/dropped/${M}`);
    });

    const stillADivergence = (L, r) => {
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/Two writers/);
      expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
      expect(g(local, 'for-each-ref', 'refs/ensemble/dropped')).toBe('');
    };

    test('with a source commit on top still stops the run', () => {
      pushTo('main', 'src/base.js');
      mergeLocally('main');
      const L = commit(local, 'src/mine.js', 'x');
      peerPush();
      stillADivergence(L, sync(A));
    });

    test('a local source commit under the merge-in still stops the run', () => {
      commit(local, 'src/mine.js', 'x');
      pushTo('main', 'src/base.js');
      const L = mergeLocally('main');
      peerPush();
      stillADivergence(L, sync(A));
    });

    test('of a branch that is not the base still stops the run', () => {
      pushTo('side', 'src/side.js');
      const L = mergeLocally('side');
      peerPush();
      stillADivergence(L, sync(A));
    });

    // The next three leave only merge commits that are on neither the tip nor the base, so the
    // parent-count check passes and one clause of mergeInsToRedo is all that stops the drop.

    // Only the first-parent clause: the second merge's first parent is the first, unpushed, one.
    test('stacked on another unpushed merge-in still stops the run (first parent not in the tip)', () => {
      pushTo('main', 'src/base.js');
      mergeLocally('main');
      pushTo('main', 'src/base2.js'); // from origin/main, so the base moves forward
      const L = mergeLocally('main');
      peerPush();
      stillADivergence(L, sync(A));
    });

    // Only the second-parent clause. The hand-added file keeps the record-file path from merging.
    test('of a commit from the branch itself, not the base, still stops the run', () => {
      const B = peerPush('src/one.js');
      g(local, 'fetch', '-q', 'origin');
      g(local, 'merge', '-q', '--no-ff', '--no-commit', B);
      const L = commit(local, 'src/mine.js', 'x', 'merge with a hand edit');
      expect(g(local, 'rev-list', '--parents', '-n', '1', L).split(' ')).toEqual([L, A, B]);
      peerPush('src/two.js');
      stillADivergence(L, sync(A));
    });

    // Only the two-parent limit: both clauses hold, and a third parent comes on top.
    test('with a third parent still stops the run', () => {
      pushTo('main', 'src/base.js');
      const M = mergeLocally('main');
      const parents = [A, 'origin/main', 'origin/main~1'].flatMap((p) => ['-p', p]);
      const L = g(local, 'commit-tree', `${M}^{tree}`, ...parents, '-m', 'octopus');
      g(local, 'reset', '-q', '--hard', L);
      peerPush();
      stillADivergence(L, sync(A));
    });

    test('that cannot be kept under refs/ensemble/dropped is not dropped', () => {
      pushTo('main', 'src/base.js');
      const M = mergeLocally('main');
      peerPush();
      write(local, `.git/refs/ensemble/dropped/${M}.lock`, ''); // makes git update-ref fail
      const r = sync(A);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/could not keep/);
      expect(g(local, 'rev-parse', 'HEAD')).toBe(M);
      expect(g(local, 'for-each-ref', 'refs/ensemble/dropped')).toBe('');
    });

    test('a file staged and then edited again is refused, and both versions survive', () => {
      pushTo('main', 'src/base.js');
      const L = mergeLocally('main');
      peerPush();
      write(local, 'src/a.js', 'staged'); // the move itself does not touch src/a.js
      g(local, 'add', 'src/a.js');
      write(local, 'src/a.js', 'edited again');
      const r = sync(A);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/could not move[^]*src\/a\.js/);
      expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
      expect(g(local, 'show', ':src/a.js')).toBe('staged');
      expect(fs.readFileSync(path.join(local, 'src/a.js'), 'utf8')).toBe('edited again');
      expect(g(local, 'for-each-ref', 'refs/ensemble/dropped')).toBe('');
    });

    test('staged changes the move does not touch stay staged: a modification, a deletion and an addition', () => {
      pushTo('main', 'src/base.js');
      mergeLocally('main');
      const B = peerPush();
      write(local, 'src/a.js', 'staged modification');
      write(local, 'src/new.js', 'staged new');
      g(local, 'add', 'src/a.js', 'src/new.js');
      g(local, 'rm', '-q', 'README.md');
      const before = g(local, 'diff', '--cached', '--name-status');
      const r = sync(A);
      expect(r).toMatchObject({ ok: true, sync: 'redo-merge-in', head: B });
      expect(g(local, 'rev-parse', 'HEAD')).toBe(B);
      expect(g(local, 'diff', '--cached', '--name-status')).toBe(before);
      expect(g(local, 'show', ':src/a.js')).toBe('staged modification');
      expect(g(local, 'show', ':src/new.js')).toBe('staged new');
      expect(fs.existsSync(path.join(local, 'README.md'))).toBe(false);
    });

    // Intent-to-add entries cannot survive the move, so any of them stops it before anything changes.
    test.each([
      ['from the top of the checkout', '.', 'src/ita.js', false],
      ['from a subdirectory', 'src', 'src/ita.js', false],
      ['outside the subdirectory, with diff.relative set', 'src', 'docs/ita.md', true],
      ['whose name is also a glob over an untracked file', '.', 'src/[ab].js', false],
      ['whose working copy was then deleted', '.', 'src/gone.js', false, () => fs.unlinkSync(path.join(local, 'src/gone.js'))],
      ['also marked skip-worktree', '.', 'src/ita.js', false, () => g(local, 'update-index', '--skip-worktree', 'src/ita.js')],
      ['also marked assume-unchanged', '.', 'src/ita.js', false, () => g(local, 'update-index', '--assume-unchanged', 'src/ita.js')],
    ])('an intent-to-add (git add -N) file %s is refused by name, and nothing changes', (_, dir, ita, relative, then = () => {}) => {
      pushTo('main', 'src/base.js');
      const L = mergeLocally('main');
      peerPush();
      write(local, ita, 'intent');
      g(local, '--literal-pathspecs', 'add', '-N', ita);
      then();
      write(local, 'src/b.js', 'untracked');
      if (relative) g(local, 'config', 'diff.relative', 'true');
      const state = () => ['status --porcelain', 'diff --no-relative', 'diff --cached --no-relative', 'ls-files --stage -v'].map((c) => g(local, ...c.split(' ')));
      const before = state();
      const r = sync(A, { cwd: path.join(local, dir) });
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/could not move[^]*intent-to-add[^]*Add or unstage/);
      expect(r.reason).toContain(ita);
      expect(r.reason).not.toContain('src/b.js');
      expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
      expect(state()).toEqual(before);
      expect(g(local, 'for-each-ref', 'refs/ensemble/dropped')).toBe('');
    });

    // A path HEAD already has lists as a staged change, not an addition, once it is intent-to-add.
    test.each([
      ['with content in HEAD', 'src/a.js'],
      ['that is empty in HEAD', 'src/empty.js'],
    ])('an intent-to-add entry over a tracked file %s is refused as intent-to-add', (_, ita) => {
      commit(local, 'src/empty.js', '');
      g(local, 'push', '-q', 'origin', 'feat');
      g(other, 'pull', '-q', '--ff-only', 'origin', 'feat');
      pushTo('main', 'src/base.js');
      const L = mergeLocally('main');
      peerPush();
      g(local, 'rm', '-q', '--cached', ita);
      g(local, 'add', '-N', ita);
      const before = g(local, 'status', '--porcelain');
      const r = sync(A);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/could not move[^]*intent-to-add[^]*Add or unstage/);
      expect(r.reason).toContain(ita);
      expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
      expect(g(local, 'status', '--porcelain')).toBe(before);
      expect(g(local, 'for-each-ref', 'refs/ensemble/dropped')).toBe('');
    });

    test('from a subdirectory with diff.relative set, staged changes outside it stay staged', () => {
      pushTo('main', 'src/base.js');
      mergeLocally('main');
      const B = peerPush();
      write(local, 'README.md', 'staged');
      g(local, 'add', 'README.md');
      g(local, 'config', 'diff.relative', 'true');
      expect(sync(A, { cwd: path.join(local, 'src') })).toMatchObject({ ok: true, sync: 'redo-merge-in', head: B });
      expect(g(local, 'show', ':README.md')).toBe('staged');
    });

    test('an uncommitted edit the move would overwrite is refused and survives', () => {
      pushTo('main', 'src/base.js');
      const L = mergeLocally('main');
      peerPush('src/a.js');
      write(local, 'src/a.js', 'uncommitted');
      const r = sync(A);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/could not move/);
      expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
      expect(fs.readFileSync(path.join(local, 'src/a.js'), 'utf8')).toBe('uncommitted');
    });
  });

  // `ignore = all` hides a submodule pointer from every `git diff` unless the caller overrides it.
  describe('a submodule marked ignore = all', () => {
    const bump = (cwd, sha) => g(cwd, 'update-index', '--add', '--cacheinfo', `160000,${sha},sub`);
    const staged = () => g(local, 'ls-files', '--stage', 'sub').split(' ')[1];
    let withSub;

    beforeEach(() => {
      write(other, '.gitmodules', '[submodule "sub"]\n\tpath = sub\n\turl = ../sub\n\tignore = all\n');
      g(other, 'add', '.gitmodules');
      bump(other, A);
      g(other, 'commit', '-q', '-m', 'add sub');
      fs.mkdirSync(path.join(other, 'sub'), { recursive: true });
      g(other, 'push', '-q', 'origin', 'feat');
      g(local, 'pull', '-q', '--ff-only', 'origin', 'feat');
      withSub = g(local, 'rev-parse', 'HEAD');
    });

    test('a peer bump of it is a change', () => {
      bump(other, withSub);
      g(other, 'commit', '-q', '-m', 'bump');
      g(other, 'push', '-q', 'origin', 'feat');
      expect(sync(withSub)).toMatchObject({ ok: true, baseOnly: false, changed: ['sub'] });
    });

    test('a local commit bumping it is a second writer', () => {
      bump(local, withSub);
      g(local, 'commit', '-q', '-m', 'bump');
      commit(other, 'src/more.js', 'm');
      g(other, 'push', '-q', 'origin', 'feat');
      const r = sync(withSub);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/\(sub\)[^]*Two writers/);
    });

    test('a staged bump stays staged through redo-merge-in', () => {
      g(other, 'checkout', '-q', 'main');
      commit(other, 'src/base.js', 'b');
      g(other, 'push', '-q', 'origin', 'main');
      g(other, 'checkout', '-q', 'feat');
      g(local, 'fetch', '-q', 'origin');
      g(local, 'merge', '-q', '--no-ff', '--no-edit', 'origin/main');
      commit(other, 'src/more.js', 'peer');
      g(other, 'push', '-q', 'origin', 'feat');
      bump(local, withSub);
      expect(sync(withSub)).toMatchObject({ ok: true, sync: 'redo-merge-in' });
      expect(staged()).toBe(withSub);
    });
  });

  test('local strictly ahead of the tip (an unpushed own commit) is not a divergence', () => {
    const L = commit(local, 'src/mine.js', 'x');
    expect(sync(A)).toMatchObject({ ok: true, head: A, moved: false, sync: 'none' });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(L);
  });

  test('a checkout on another branch is refused and nothing moves', () => {
    commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    g(local, 'checkout', '-q', 'main');
    const before = g(local, 'rev-parse', 'HEAD');
    const r = sync(A);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/not feat/);
    expect(g(local, 'rev-parse', 'HEAD')).toBe(before);
  });

  test('one run makes exactly one gh call, asking for state and the branch name', () => {
    process.env.STUB_GH_LOG = path.join(root, 'gh.log');
    expect(sync(A).ok).toBe(true);
    expect(fs.readFileSync(process.env.STUB_GH_LOG, 'utf8').trim().split('\n')).toEqual(['pr view 7 --json state,headRefName']);
  });

  test('no --branch: the branch is the PR\'s own', () => {
    const B = commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    const r = syncHead({ pr: 7, base: 'main', judged: A, cwd: local });
    expect(r).toMatchObject({ ok: true, head: B, moved: true, sync: 'fast-forward' });
    expect(g(local, 'rev-parse', 'HEAD')).toBe(B);
  });

  test('a --branch that differs from the PR\'s is refused naming both, and nothing moves', () => {
    commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    // The checkout agrees with the wrong --branch, so only the PR's own name can refuse it.
    g(local, 'checkout', '-q', '-b', 'elsewhere');
    const r = sync(A, { branch: 'elsewhere' });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("--branch is elsewhere, but PR 7's branch is feat");
    expect(g(local, 'rev-parse', 'HEAD')).toBe(A);
    expect(g(local, 'rev-parse', 'origin/feat')).toBe(A);
  });

  test.each([undefined, '', '--upload-pack=x'])('a headRefName of %p is refused before any git call', (headRefName) => {
    commit(other, 'src/more.js', 'm');
    g(other, 'push', '-q', 'origin', 'feat');
    process.env.STUB_PR_JSON = JSON.stringify({ state: 'OPEN', headRefName });
    // Outside a repository any git call would fail with its own reason.
    const r = syncHead({ pr: 7, base: 'main', judged: A, cwd: root });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/branch name/);
  });

  test('arguments are validated', () => {
    expect(sync(A, { pr: 'x' }).ok).toBe(false);
    expect(sync(A, { branch: '--upload-pack=x' }).ok).toBe(false);
    expect(sync('--bad').ok).toBe(false);
    expect(sync(A, { base: '-x' }).ok).toBe(false);
  });

  test('the CLI prints one JSON line and exits 0, ignoring an old caller\'s --trd', () => {
    const r = spawnSync('node', [LIB, 'sync-head', '--pr', '7', '--branch', 'feat', '--base', 'main', '--judged', A, '--trd', 'x'], { cwd: local, encoding: 'utf8', env: process.env });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, moved: false });
  });
});
