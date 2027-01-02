'use strict';

// DSGN-B006: pins the design-system command prose (documentation-level, like audit-design-prose).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const raw = read('packages/core/commands/design-system.md');
const text = raw.replace(/\s+/g, ' ');

describe('design-system command prose', () => {
  test('is byte-identical in .claude/', () => {
    expect(read('.claude/commands/design-system.md')).toBe(raw);
  });

  test('frontmatter at byte 0, model-invocable, takes --sync and --chained', () => {
    expect(raw.startsWith('---\n')).toBe(true);
    expect(raw.split('---')[1]).not.toContain('disable-model-invocation');
    expect(raw.split('---')[1]).toContain('[--sync] [--chained]');
  });

  test('takes --publish and passes --requested for both kinds', () => {
    expect(raw.split('---')[1]).toContain('[--publish]');
    expect(text).toMatch(/Remove `--sync`, `--chained` and `--publish`/);
    expect(text).toMatch(/adding `--requested` to both when this run carried `--publish`/);
    expect(text).toContain('--kind design-system');
    expect(text).toMatch(/--kind design(?!-)/);
  });

  test('the map one-liner keeps the recorded url and version when run with both empty', () => {
    const code = raw.match(/node -e '(const m=require\("\.\/\.claude\/lib\/design-map\.js"\).*?)' docs\/ui/)[1];
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-record-'));
    try {
      fs.mkdirSync(path.join(root, '.claude'));
      fs.symlinkSync(path.join(__dirname, '..', 'lib'), path.join(root, '.claude', 'lib'));
      fs.mkdirSync(path.join(root, 'docs/ui/x'), { recursive: true });
      const map = path.join(root, 'docs/ui/x/design-map.json');
      fs.writeFileSync(map, JSON.stringify({ design_system: { url: 'U', version: 'V', drift: ['a'] } }));
      const run = (url, version) => {
        const r = spawnSync('node', ['-e', code, 'docs/ui/x', url, version, 'abc', '["src"]'], { cwd: root, encoding: 'utf8' });
        expect(r.stderr).toBe('');
        return JSON.parse(fs.readFileSync(map, 'utf8')).design_system;
      };
      expect(run('', '')).toEqual({ url: 'U', version: 'V', code_commit: 'abc', paths: ['src'] });
      expect(run('U2', 'V2')).toMatchObject({ url: 'U2', version: 'V2' });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test('an off run keeps system.json links and records a file that exists', () => {
    expect(text).toMatch(/keeping a url and version already there when this run published none/);
    expect(text).toMatch(/`system\.json`, or its `README\.md` where there is none/);
  });

  test('an off run keeps the recorded system url and version, never writing them empty', () => {
    expect(text).toMatch(/never written empty/);
    expect(text).toContain('...(process.argv[2]&&{url:process.argv[2]})');
    expect(text).toContain('...(process.argv[3]&&{version:process.argv[3]})');
    expect(text).toMatch(/published system page was not updated/);
  });

  test('writes system.json on every run, so a system first published after an off build is found', () => {
    expect(text).toMatch(/On every run, also write the same four fields to `docs\/ui\/_design-system\/<folder>\/system\.json`/);
    expect(text).toContain('Commit the maps and `system.json` with the system.');
  });

  test('the type-read fallback covers both routes, figma included', () => {
    expect(raw).toMatch(/\n {3}On either route, read that file live,/);
  });

  test('with no system or canvas link to read through, reads the Design System type itself', () => {
    expect(text).toMatch(/With neither \(no system published yet[^)]*\), find the Design System type with `Artifact\(\{ action: "list", scope: "types" \}\)` and read it with `Artifact\(\{ action: "read", type_url \}\)`/);
  });

  test('reads the publishing switch at start; off ends COMPLETE, no Artifact tool ends STUCK (NFR-2)', () => {
    expect(text).toMatch(/Read the publishing switch next\*\* \(contract section 1 step 2\)/);
    expect(text).toMatch(/skip this step and step 7 entirely\*\*: contract section 5 applies/);
    expect(text).toContain('--url ""');
    expect(text).toMatch(/end `COMMAND COMPLETE`/);
    expect(text).toMatch(/Kind on with no Artifact tool[^.]*ends `COMMAND STUCK: \/design-system`/);
  });

  test('each off kind skips only its own publish steps and is not a failure', () => {
    expect(text).toContain('steps 6 and 7 make no publish call at all (no Design System artifact created or updated');
    expect(text).toContain('With only `--kind design` off, step 6 still publishes the Design System artifact and step 7 installs nothing.');
    expect(text).toContain('A kind that reads off is not a failure (contract section 5): the run ends COMPLETE.');
    expect(text).toContain('(With only `--kind design` off, run this step and skip step 7.)');
    expect(text).toContain('Steps 3-5 and 8 still run on disk.');
    expect(text).toContain('Under `--chained`, the RETURN line says `not published` instead.');
  });

  test('cites the contract sections for start, install and publish', () => {
    expect(text).toContain('design-commands.md');
    expect(text).toMatch(/contract section 1/);
    expect(text).toMatch(/contract section 3/);
    expect(text).toMatch(/contract section 4/);
    expect(text).toMatch(/contract section 5/);
  });

  test('gates the build on design.md and stops STUCK when it is not filled', () => {
    expect(text).toContain('design-map.js setup');
    expect(text).toContain('run `/design-setup`');
    expect(text).toMatch(/only if `design\.md` says the build may run/);
  });

  test('commits built files to docs/ui/_design-system/<folder>/ (D4) and lists stubs', () => {
    expect(text).toContain('docs/ui/_design-system/<folder>/');
    expect(text).toMatch(/Commit the built files/);
    expect(text).toMatch(/lists \*\*every stub\*\*/);
  });

  test('records version and commit in each map, never design.md, and clears drift', () => {
    expect(text).toMatch(/Record the system in each `design-map\.json`\*\*, never in `design\.md`/);
    expect(text).toContain('`code_commit`');
    expect(text).toContain('clear `drift`');
  });

  test('takes the Figma route from the main session', () => {
    expect(text).toContain('from-design-tool.md');
    expect(text).toMatch(/main session only/);
  });

  test('install and publish order: build, commit, publish, install, record', () => {
    const i = (s) => text.indexOf(s);
    const order = ['**Build.**', '**Commit the built files**', '**Publish the Design System artifact**', '**Install on every canvas', '**Record the system'].map(i);
    order.forEach((n) => expect(n).toBeGreaterThan(0));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test('--chained ends on a RETURN line, no banner, no notify; plain run has both', () => {
    expect(text).toContain('[STATUS: /design-system] RETURN');
    expect(text).toMatch(/Under `--chained`\*\*, print one line and stop\. No banner, no `notify-complete\.sh`/);
    expect(text).toContain('COMMAND COMPLETE: /design-system');
    expect(text).toContain('notify-complete.sh "design-system"');
  });
});
