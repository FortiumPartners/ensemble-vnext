'use strict';

// Guard for the per-kind publishing switch (docs/TRD/publish-artifacts-per-kind.md).
// `ensemble.publishArtifacts` is read ONLY by `node .claude/lib/artifacts.js publish --kind K`.
// A command or contract that reads the old boolean itself would skip the per-kind defaults and
// the --publish request, so this suite fails on those sentences, and on a publish site (a
// section holding an `Artifact({ file_path` call) that never asks the resolver first.
// Prose-level assertions: they prove the files TELL the model the right thing, not that a run obeyed.

const fs = require('fs');
const path = require('path');
const { commandText, commandFiles } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');

const read = (p) => fs.readFileSync(p, 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');

const mdNames = (d) => fs.readdirSync(path.join(REPO, d)).filter((f) => f.endsWith('.md'));
const commandNames = mdNames('packages/core/commands').map((f) => path.basename(f, '.md'));
// A step file is scanned as part of its command, not again as a contract.
const stepFiles = new Set(commandNames.flatMap((n) => commandFiles(n).slice(1).map((p) => path.basename(p))));
const files = [
  ...commandNames.map((n) => ({ name: `packages/core/commands/${n}.md`, text: commandText(n) })),
  ...mdNames('packages/core/contracts')
    .filter((f) => !stepFiles.has(f))
    .map((f) => ({ name: `packages/core/contracts/${f}`, text: read(path.join(REPO, 'packages/core/contracts', f)) })),
];

/** Split a document into its ## / ### sections (the heading line starts each one). */
const sections = (text) => text.split(/^(?=#{2,3} )/m);

describe('publish switch prose', () => {
  test('the scan finds the command and contract files', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  // The old reading: the setting treated as one boolean that a command parses itself.
  const OLD_BOOLEAN = [
    /publishArtifacts\s*:\s*false/,
    /publishArtifacts\s*===\s*false/,
    /publishArtifacts\s+is\s+false/,
  ];

  test.each(files.map((f) => [f.name, f.text]))('%s never reads the old boolean', (name, text) => {
    // Two things are not a read of the setting: "`ensemble.publishArtifacts: false` still wins"
    // (the rule for a --publish request) and a STUCK `Reason:` line that quotes the resolver's
    // own printed reason (the resolver prints "publishArtifacts is false"). Strip both.
    const stripped = text
      .split('\n').filter((l) => !/^Reason:/.test(l)).join('\n')
      .replace(/\s+/g, ' ')
      .replace(/`?ensemble\.publishArtifacts: false`? still wins/g, '');
    const hits = OLD_BOOLEAN.filter((re) => re.test(stripped)).map(String);
    expect(hits).toEqual([]);
  });

  test('the matcher fails when an old sentence is restored', () => {
    const restored = 'Unless `ensemble.publishArtifacts: false`, publish the TRD.';
    expect(OLD_BOOLEAN.some((re) => re.test(flat(restored)))).toBe(true);
    expect(OLD_BOOLEAN.some((re) => re.test('the publishArtifacts is false case'))).toBe(true);
  });

  test('every publish site asks the resolver before its Artifact call', () => {
    const sites = [];
    for (const f of files) {
      for (const s of sections(f.text)) {
        if (!/Artifact\(\{\s*file_path/.test(s)) continue;
        sites.push({ where: `${f.name} :: ${s.split('\n')[0]}`, asks: /artifacts\.js\s+publish\b/.test(flat(s)) });
      }
    }
    expect(sites.length).toBeGreaterThan(0);
    expect(sites.filter((x) => !x.asks).map((x) => x.where)).toEqual([]);
  });
});

// Publishing is opt-in (docs/TRD/fix-publish-opt-in.md, O6): no prompt, rule, guide or reference may
// still say a kind publishes by default, or that a design run with publishing off ends STUCK.
describe('docs and prompts say publishing is off unless asked for', () => {
  const walk = (d) => fs.readdirSync(path.join(REPO, d), { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(`${d}/${e.name}`);
    return e.name.endsWith('.md') ? [`${d}/${e.name}`] : [];
  });
  const docs = ['packages/core', 'docs/guides', 'docs/reference', '.claude/rules'].flatMap(walk);
  const OLD_DEFAULT = [
    /(?<!not )(?<!nothing )(?<!nothing is )publish(es|ed)? by default/i,
    /per-kind defaults/i,
    /design rounds by default/i,
    /design commands? ends? STUCK(?! with)/i,
    /publishing off[^|.]*\|[^]{0,250}end `COMMAND STUCK`/i,
    /`publishArtifacts` \| `true`/,
    /shipped value `true`|`true` \(shipped\)/,
    /\(unless publishing is off\)/,
    /publishing (is )?on by default/i,
  ];
  // Blockquote markers go first: a sentence wrapped inside a `>` block is still one sentence.
  const hits = (text) => OLD_DEFAULT.filter((re) => re.test(flat(text.replace(/^>[ \t]?/gm, '')))).map(String);

  test.each(docs)('%s does not describe the old default', (name) => {
    expect(hits(read(path.join(REPO, name)))).toEqual([]);
  });

  test('the matcher fails on the old sentences and passes the new ones', () => {
    expect(hits('TRDs and design rounds publish by default.')).not.toEqual([]);
    expect(hits('With publishing off, a design command ends STUCK.')).not.toEqual([]);
    expect(hits('A PRD does not publish by default; nothing publishes by default.')).toEqual([]);
    expect(hits('Nothing is published by default, and a PRD is not published by default.')).toEqual([]);
    expect(hits('TRDs are published by default.')).not.toEqual([]);
    expect(hits("> a task's report publishes by\n> default")).not.toEqual([]);
  });

  // One old sentence per pattern, in OLD_DEFAULT order, so a broken pattern cannot pass quietly.
  const OLD_SENTENCES = [
    'TRDs publish by default.',
    'meaning "the per-kind defaults"',
    'TRDs, task reports and design rounds by default',
    'the design commands end STUCK at their publish step',
    '| Publishing off | No publish call, and end `COMMAND STUCK` |',
    '| `publishArtifacts` | `true` | Publish documents |',
    'shipped value `true`',
    'It is published as a link (unless publishing is off).',
    'Publishing is ON by default.',
  ];

  test('every pattern has an old sentence', () => {
    expect(OLD_SENTENCES).toHaveLength(OLD_DEFAULT.length);
  });

  test.each(OLD_SENTENCES.map((s, i) => [i, s]))('pattern %i matches its old sentence', (i, sentence) => {
    expect(OLD_DEFAULT[i].test(sentence)).toBe(true);
  });

  test('the always-loaded rule, the contract and the changelog state the new default', () => {
    const rule = flat(read(path.join(REPO, 'packages/core/templates/claude-directory/rules/command-status.md')));
    expect(rule).toMatch(/\*\*Documents\*\* publish only if asked \(`--publish`/);
    expect(flat(read(path.join(REPO, 'packages/core/contracts/command-completion.md')))).toMatch(/Publishing is opt-in/);
    const log = read(path.join(REPO, 'CHANGELOG.md'));
    // Find the entry wherever it is: a release moves it out of [Unreleased].
    const entry = log.split(/^(?=## \[)/m).find((s) => s.includes('Publishing is now opt-in'));
    expect(entry).toBeDefined();
    expect(flat(entry)).toMatch(/existing project/i);
    expect(flat(entry)).toContain('`--publish`');
    expect(flat(entry)).toMatch(/"design": true, "design-system": true/);
  });

  test('the docs say a canvas needs both design kinds on, and how to ask', () => {
    for (const f of ['docs/guides/INSTALL.md', 'docs/reference/design.md']) {
      const text = flat(read(path.join(REPO, f)));
      // The sentence, not only the JSON example beside it.
      expect(text).toMatch(/canvas needs both[^{]{0,80}"design": true, "design-system": true/);
      expect(text).toContain('`--publish`');
    }
  });
});

// `--resume` takes no spec, so a run's `--publish` has to live in the task's own state file.
describe('/task keeps a --publish request across --resume', () => {
  const task = flat(read(path.join(REPO, 'packages/core/commands/task.md')));
  test('seeds it into implement.json and reads it back on resume', () => {
    expect(task).toContain('publish: spec.publish === true,');
    expect(task).toContain('"publish": <true with --publish, else false>');
    expect(task).toMatch(/A loaded file with `"publish": true` was started with `--publish`: the resumed run carries it\./);
  });
});

// A command that chains another hands its `--publish` on, or the chained run silently
// publishes nothing (TRD Decision: plan -> implement-trd, verify-build -> implement-trd --chained,
// audit-build -> implement-trd --reconcile). `[--publish]` in an args string is the optional
// token: the surrounding prose must say it goes in only when THIS run carried it.
describe('publish pass-through on chained commands', () => {
  const cmd = (n) => flat(commandText(path.basename(n, '.md')));
  const hasToken = (line) => /(?:^|[\s\[`])--publish\b/.test(line);
  const IMPLEMENT_CHAIN = /Skill\(\{ skill: "implement-trd", args: "<trd(?:-path)?> --reconcile --chained \[--publish\]" \}\)/g;

  test('audit-build: both implement-trd chain lines carry [--publish], conditioned on this run', () => {
    const t = cmd('audit-build.md');
    expect(t.match(IMPLEMENT_CHAIN)).toHaveLength(2);
    expect(t).toMatch(/`--publish` goes in the args only when this run carried it/);
    expect(t).toMatch(/\(add `--publish` only when this run carried it\)/);
  });

  test('verify-build: both implement-trd chain lines carry [--publish]', () => {
    const t = cmd('verify-build.md');
    // The round-k line wraps in the source; flat() joins it.
    expect(t.match(IMPLEMENT_CHAIN)).toHaveLength(2);
  });

  test('plan: generic chain and the verify step append --publish when this run carried it, never to /sweep', () => {
    const t = cmd('plan.md');
    expect(t).toMatch(/Skill\(\{ skill: chainSkill, args: chainArgs \}\)` \(append `--publish` to `chainArgs` when this run carried it\)/);
    expect(t).toMatch(/When this run carried `--publish`, append it to the `verify` step's args and to the `implement` step's args \(step 7\), never to `\/sweep`'s/);
    // The sweep chain's implement step reads chainSteps.implement.args, not chainArgs (null there).
    expect(t).toMatch(/append `--sweep-flag "<flag>"`[^]*When this run carried `--publish`, append it to those args too/);
  });

  test('the matcher fails when the --publish token is removed from a chain line', () => {
    const line = 'Skill({ skill: "implement-trd", args: "<trd-path> --reconcile --chained [--publish]" })';
    expect(IMPLEMENT_CHAIN.test(line)).toBe(true);
    IMPLEMENT_CHAIN.lastIndex = 0;
    expect(IMPLEMENT_CHAIN.test(line.replace(' [--publish]', ''))).toBe(false);
    IMPLEMENT_CHAIN.lastIndex = 0;
    expect(hasToken('append `--publish` to chainArgs')).toBe(true);
    expect(hasToken('append it to chainArgs')).toBe(false);
  });
});

// A kind whose resolver prints `publish: off` makes no publish call but still records its path
// with an empty url, so a stale page is never republished (TRD Decision: 'A switched-off kind
// clears its stored link (--url "")'). Checked per publish site: a section that calls
// `artifacts.js record` AND either asks the resolver (`artifacts.js publish`) or makes the
// `Artifact({ file_path` call. Some commands (verify-build, task, the design contract) state the
// publish in prose without a literal Artifact call, so the resolver ask counts as a site too.
describe('every publish site clears the stored link when its kind is off', () => {
  const EMPTY_URL = /--url\s+""/;
  const sites = [];
  for (const f of files) {
    for (const s of sections(f.text)) {
      const t = flat(s);
      if (!/Artifact\(\{\s*file_path|artifacts\.js\s+publish\b/.test(t) || !/artifacts\.js\s+record\b/.test(t)) continue;
      sites.push({ file: f.name, where: `${f.name} :: ${s.split('\n')[0]}`, text: t });
    }
  }

  test('the scan finds the publish sites, and covers the named commands and the design contract', () => {
    const covered = new Set(sites.map((x) => x.file));
    for (const n of ['create-prd', 'refine-prd', 'create-trd', 'refine-trd', 'plan', 'verify-build',
      'task', 'audit-build', 'audit-prd', 'audit-trd', 'implement-trd']) {
      expect(covered).toContain(`packages/core/commands/${n}.md`);
    }
    expect(covered).toContain('packages/core/contracts/design-commands.md');
    // audit-docs has no artifacts.js record step, and refine-verification never publishes (it only
    // records with --url "", asserted in verify-command-surface.test.js), so neither is a site.
    expect(covered).not.toContain('packages/core/commands/audit-docs.md');
  });

  test('each site states the off case records --url ""', () => {
    expect(sites.filter((x) => !EMPTY_URL.test(x.text)).map((x) => x.where)).toEqual([]);
  });

  test('the matcher fails when the --url "" sentence is removed', () => {
    const sentence = 'When it reads `publish: off`, make no publish call and record with `--url ""`.';
    expect(EMPTY_URL.test(sentence)).toBe(true);
    expect(EMPTY_URL.test(sentence.replace(/ and record with `--url ""`/, ''))).toBe(false);
  });
});
