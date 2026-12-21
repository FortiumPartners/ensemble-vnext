'use strict';

// Dangerous-rm prompts: Claude Code stops an unattended run to ask about an rm that sits inside
// bash -c, shares a command with a heredoc, or targets a glob or an unguarded variable. This test
// scans what Ensemble itself writes for an agent (workflow prompts, command bash blocks) for those
// shapes, and checks the one shape sentence is present wherever an agent is told how to remove a
// scratch folder.

const fs = require('fs');
const path = require('path');
const { commandText, contractText } = require('../../../test/helpers/command-text');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');
// A core command is read with its step files; any other path as it is.
// task-delegation is read through its role files too.
const readWhole = (p) => {
  if (path.dirname(p) === 'packages/core/commands') return commandText(path.basename(p, '.md'));
  if (p === 'packages/core/contracts/task-delegation.md') return contractText('task-delegation');
  return read(p);
};
const TICK = String.fromCharCode(96);
const FENCE = TICK.repeat(3);

// An rm command, not prose: rm followed by a flag or a path-like token, and not git rm.
const RM = /(?<![\w-])(?<!git )rm\s+(?=[-"'$./~*]|\w[\w.-]*\/)/;

// Drop ${...} expansions (JS-escaped or not): their ":?" is a guard, not a glob.
const stripExpansions = (s) => s.replace(/\\?\$\{[^}]*\}/g, '');

// The text after each rm command on a line, up to the next backtick or pipe.
function rmCommands(line) {
  return rmMatches(line).map((m) => m.rest.split(/[`|]/)[0]);
}

// Each rm command on a line: the text before it (from the last backtick) and the raw text after it.
function rmMatches(line) {
  const out = [];
  const re = new RegExp(RM.source, 'g');
  let m;
  while ((m = re.exec(line))) {
    out.push({ before: line.slice(0, m.index).split(TICK).pop(), rest: line.slice(m.index + m[0].length).split(TICK)[0] });
  }
  return out;
}

const targets = (rest) => rest.split(/&&|;/)[0].split(/\s+/).filter((t) => t && !t.startsWith('-'));

/** Shapes valid in both workflow .js and command .md blocks. */
function commonShapes(text) {
  const found = [];
  if (/bash\s+-c\s+\\?["'][^"'\n]*\brm\s+-/.test(text)) found.push('bash -c with rm');
  for (const line of text.split('\n')) {
    if (!RM.test(line)) continue;
    if (line.includes('<<')) found.push('rm with heredoc: ' + line.trim());
    for (const c of rmCommands(line)) {
      if (targets(stripExpansions(c)).some((t) => /[*?]/.test(t))) found.push('rm on glob: ' + line.trim());
    }
  }
  return found;
}

/** Shapes checked in a fenced bash/sh block: adds chaining, unguarded variable, whole-block heredoc. */
function blockShapes(raw) {
  const block = raw.replace(/\\\n/g, ' '); // join continuation lines: one command, one line
  const found = commonShapes(block);
  const hasRm = block.split('\n').some((l) => RM.test(l));
  if (hasRm && /<<-?\s*['"]?\w/.test(block)) found.push('rm in a block with a heredoc');
  for (const line of block.split('\n')) {
    for (const { before, rest } of rmMatches(line)) {
      if (/(&&|\|\||;)\s*$/.test(before) || /^[^|]*?(&&|;)\s*\S/.test(rest) || /^[^|]*?\|\|/.test(rest)) {
        found.push('rm chained: ' + line.trim());
      }
    }
    for (const c of rmCommands(line)) {
      if (targets(c).some((t) => t.includes('$') && !t.includes(':?'))) found.push('rm on unguarded variable: ' + line.trim());
    }
  }
  return [...new Set(found)];
}

function fencedShellBlocks(md) {
  const blocks = [];
  const re = new RegExp('^[ \\t]*' + FENCE + '(?:bash|sh)\\b[^\\n]*\\n([\\s\\S]*?)^[ \\t]*' + FENCE, 'gm');
  let m;
  while ((m = re.exec(md))) blocks.push(m[1]);
  return blocks;
}

describe('detector fixtures', () => {
  test.each([
    ['bash -c "rm -rf x; mkdir x"'],
    ["bash -c 'rm -rf x'"],
    ['rm -rf "$d" <<EOF'],
    ['rm -f $F/*'],
    ['rm build/*'],
    ['rm -f *.log'],
  ])('flags %s', (line) => {
    expect(commonShapes(line)).not.toHaveLength(0);
  });

  test('flags a block with a heredoc on one line and rm on another', () => {
    expect(blockShapes('cat > f <<EOF\nhi\nEOF\nrm -rf /tmp/x/y')).not.toHaveLength(0);
  });

  test('flags rm chained with mkdir', () => {
    expect(blockShapes('rm -rf "$WORK" && mkdir -p "$WORK"')).not.toHaveLength(0);
  });

  test.each([
    ['cd /tmp/x && rm -rf /tmp/x/y'],
    ['rm -rf /tmp/x || true'],
    ['rm -rf /tmp/x \\\n  && mkdir -p /tmp/x'],
  ])('flags rm chained before, with ||, or across a continuation: %s', (b) => {
    expect(blockShapes(b)).not.toHaveLength(0);
  });

  test('flags an unguarded variable target', () => {
    expect(blockShapes('rm -rf "$WORK"')).not.toHaveLength(0);
    expect(blockShapes('rm -rf $WORK')).not.toHaveLength(0);
  });

  test.each([
    ['rm -rf "${d:?}"'],
    ['rm -rf <literal path>'],
    ['rm -rf .trd-state/x/work/2026-01-01.abc123'],
    ['never run rm on a glob; leave cleanup to the scratchpad'],
    ['git rm --cached foo'],
    ['Not even inside bash -c or in the same command as a heredoc: an rm there raises the same prompt.'],
  ])('does not flag %s', (line) => {
    expect(blockShapes(line)).toEqual([]);
  });

  const SENTENCE =
    'To remove a scratch folder, run ' + TICK + 'rm -rf <literal path>' + TICK + ' (or ' + TICK + 'rm -rf "${d:?}"' + TICK +
    ') as a command by itself: never inside ' + TICK + 'bash -c' + TICK +
    ', never in the same command as a heredoc or other commands, never on a glob. Where a folder is only scratch, make it with ' +
    TICK + 'mktemp -d' + TICK + ' and leave it.';

  test('does not flag the shape sentence itself (plain and JS-escaped)', () => {
    expect(commonShapes(SENTENCE)).toEqual([]);
    expect(commonShapes(SENTENCE.replace('${d:?}', '\\${d:?}'))).toEqual([]);
  });

  test('extracts only bash and sh fenced blocks', () => {
    const md = FENCE + 'bash\nrm -rf "$X"\n' + FENCE + '\n' + FENCE + 'text\nrm -rf "$Y"\n' + FENCE + '\n';
    expect(fencedShellBlocks(md)).toEqual(['rm -rf "$X"\n']);
  });

  describe('the shape sentence is present at every site that tells an agent how to remove a folder', () => {
    const norm = (s) => flat(s).replace(/\\([`"$])/g, '$1'); // undo JS-source escapes
    const AGENTS = ['agent-implementer', 'app-debugger', 'backend-implementer', 'frontend-implementer', 'mobile-implementer', 'verify-app'];
    const SITES = [
      'packages/core/contracts/task-delegation.md',
      'packages/core/commands/implement-trd.md',
      'packages/core/workflows/sweep.js',
      'packages/core/workflows/verify-functional.js',
      ...AGENTS.map((a) => 'packages/full/agents-lib/' + a + '.md'),
      ...AGENTS.map((a) => '.claude/agents/' + a + '.md'),
    ];

    test.each(SITES)('%s', (f) => {
      expect(norm(readWhole(f))).toContain(SENTENCE);
    });

    test('audit-docs finish step removes the literal path by itself, never inside bash -c', () => {
      const t = flat(read('packages/core/commands/audit-docs.md'));
      expect(t).toMatch(/rm -rf <the literal work path[^`]*` as a command by itself: never inside `bash -c`, never in the same command as a heredoc/);
    });

    test.each([
      'packages/core/workflows/audit-design.js',
      'packages/core/workflows/create-design.js',
      'packages/core/commands/refine-design.md',
      'packages/core/contracts/design-commands.md',
    ])('%s gives the reason (bash -c / heredoc raise the same prompt)', (f) => {
      expect(flat(read(f))).toMatch(/Not even inside \`?bash -c\`? or in the same command as a heredoc/);
    });
  });
});

describe('workflow prompts carry no dangerous rm shape', () => {
  const dir = path.join(REPO, 'packages/core/workflows');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !/\.test\.js$/.test(f));

  test('there are workflow files to scan', () => {
    expect(files.length).toBeGreaterThan(5);
  });

  test.each(files)('%s', (f) => {
    expect(commonShapes(fs.readFileSync(path.join(dir, f), 'utf8'))).toEqual([]);
  });
});

describe('command bash blocks carry no dangerous rm shape', () => {
  const files = ['packages/core/commands', 'packages/full/commands/plugin-only'].flatMap((d) =>
    fs.readdirSync(path.join(REPO, d)).filter((f) => f.endsWith('.md')).map((f) => d + '/' + f),
  );

  test.each(files)('%s', (f) => {
    const bad = fencedShellBlocks(readWhole(f)).flatMap(blockShapes);
    expect(bad).toEqual([]);
  });
});
