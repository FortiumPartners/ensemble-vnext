'use strict';

/** Prose checks for FIX-002: each end-of-run site commits the verification notes before it pushes or opens the PR. */
const fs = require('fs');
const path = require('path');
const { commandText } = require('../../../test/helpers/command-text');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\s+/g, ' ');
const CALL = 'record-files.js commit-notes --branch';

describe('close-feature step 5', () => {
  const t = read('close-feature.md');
  test('commits the notes before pull-request.js ensure, skipping with a STATE line when no branch', () => {
    const i = t.indexOf(CALL);
    expect(i).toBeGreaterThan(-1);
    expect(t.indexOf('pull-request.js ensure')).toBeGreaterThan(i);
    expect(t).toMatch(/With no `branch` in `implement\.json`, do not call it and say so in one STATE line/);
    expect(t).toMatch(/`refused` is one ISSUES line; `skipped` and `unchanged` are silent; never STUCK/);
  });
});

describe('implement-trd 9.0', () => {
  const raw = commandText('implement-trd');
  const s = raw.slice(raw.indexOf('### 9.0 Final push'), raw.indexOf('**The held-back close.**')).replace(/\s+/g, ' ');
  test('commits the notes after the Sunstone report commit and before the push, not under --shipping', () => {
    const iSun = s.indexOf('requirement traceability and completion reports');
    const iCall = s.indexOf(CALL + ' {branch_name}');
    const iPush = s.indexOf('git push -u origin {branch_name}');
    for (const i of [iSun, iCall, iPush]) expect(i).toBeGreaterThan(-1);
    expect(iCall).toBeGreaterThan(iSun);
    expect(iPush).toBeGreaterThan(iCall);
    expect(s).toMatch(/Not under `--shipping`/);
    expect(s).toMatch(/`refused` is one ISSUES line; `skipped` and `unchanged` are silent; never STUCK/);
  });
});

describe('verify-build', () => {
  const t = commandText('verify-build').replace(/\s+/g, ' ');
  test('commits the notes beside the finish call, with its exemptions', () => {
    const iFinish = t.indexOf('verification-runs.js finish');
    const iCall = t.indexOf(CALL);
    expect(iFinish).toBeGreaterThan(-1);
    expect(iCall).toBeGreaterThan(iFinish);
    const seg = t.slice(iCall - 400, iCall + 600);
    expect(seg).toMatch(/never under `--criteria` or `--chained`, never for a sweep file/);
    expect(seg).toMatch(/With no recorded `branch`, do not call it and say so in one STATE line/);
    expect(seg).toMatch(/never STUCK/);
  });
});
