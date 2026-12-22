'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  commandText,
  commandFiles,
  contractText,
  contractFiles,
  stepIndex,
} = require('./command-text');

const HEAD = [
  '---',
  'name: demo',
  '---',
  '## Execution Model',
  '',
  'Run the steps.',
  '',
  '',
].join('\n');

const index = (readWhen = 'always') => [
  '## Step files',
  '',
  'Open a step file when the step starts.',
  '',
  '| Sections | File | Read when |',
  '|----------|------|-----------|',
  '| Step 1 | `.claude/contracts/demo-1-first.md` | always |',
  `| Step 2 | \`.claude/contracts/demo-2-second.md\` | ${readWhen} |`,
  '',
  '---',
  '',
  '',
].join('\n');

const TAIL = '## Output discipline\n\nBanners.  \n';
const FIRST = '## Step 1: First\n\nOne.\n\n';
const SECOND = '## Step 2: Second\n\nTwo.\n\n---\n';

describe('command-text', () => {
  let root;

  const put = (rel, text) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  };

  const split = (base = 'packages/core', readWhen) => {
    put(`${base}/commands/demo.md`, HEAD + index(readWhen) + TAIL);
    // Written out of index order: order must come from the table alone.
    put(`${base}/contracts/demo-2-second.md`, SECOND);
    put(`${base}/contracts/demo-1-first.md`, FIRST);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'command-text-'));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('returns a core with no index byte-for-byte', () => {
    const core = '## Step 1\r\n\r\nNo index here.  \n\n';
    const corePath = put('packages/core/commands/demo.md', core);
    expect(commandText('demo', { root })).toBe(core);
    expect(commandFiles('demo', { root })).toEqual([corePath]);
  });

  it('ignores a Step files heading that is quoted in a fence or only contains the words', () => {
    const core = [
      '```markdown', '## Step files', '```', '### Step files', '## Old Step files', '',
    ].join('\n');
    put('packages/core/commands/demo.md', core);
    expect(commandText('demo', { root })).toBe(core);
  });

  it('joins indexed files in index order between the core head and tail', () => {
    split();
    expect(commandText('demo', { root })).toBe(HEAD + index() + FIRST + SECOND + TAIL);
    expect(commandFiles('demo', { root })).toEqual([
      path.join(root, 'packages/core/commands/demo.md'),
      path.join(root, 'packages/core/contracts/demo-1-first.md'),
      path.join(root, 'packages/core/contracts/demo-2-second.md'),
    ]);
  });

  it('appends the steps when the index is the last section of the core', () => {
    split();
    const core = HEAD + index().trimEnd();
    put('packages/core/commands/demo.md', core);
    expect(commandText('demo', { root })).toBe(core + FIRST + SECOND);
  });

  it('throws naming a missing indexed file', () => {
    split();
    fs.rmSync(path.join(root, 'packages/core/contracts/demo-2-second.md'));
    expect(() => commandText('demo', { root })).toThrow('demo-2-second.md');
    expect(() => commandFiles('demo', { root })).toThrow('demo-2-second.md');
  });

  it('never reads an unrelated contracts/<name>-x.md', () => {
    split();
    put('packages/core/contracts/demo-x.md', 'UNRELATED');
    expect(commandText('demo', { root })).not.toContain('UNRELATED');
    expect(commandFiles('demo', { root }).join()).not.toContain('demo-x.md');
  });

  it('takes nothing from a free-prose Read when cell', () => {
    const prose = 'only with --chained; see §3.7 and demo-x.md';
    split('packages/core', prose);
    expect(commandText('demo', { root })).toBe(HEAD + index(prose) + FIRST + SECOND + TAIL);
    expect(commandFiles('demo', { root })).toHaveLength(3);
  });

  it("reads .claude/ with tree 'claude'", () => {
    split('.claude');
    expect(commandText('demo', { root, tree: 'claude' })).toBe(
      HEAD + index() + FIRST + SECOND + TAIL
    );
    expect(commandFiles('demo', { root, tree: 'claude' })[1]).toBe(
      path.join(root, '.claude/contracts/demo-1-first.md')
    );
  });

  it('throws when the index section has no File column', () => {
    put('packages/core/commands/demo.md', '## Step files\n\nNone yet.\n');
    expect(() => commandText('demo', { root })).toThrow('File column');
  });

  describe('stepIndex', () => {
    it('returns [] for a core with no index', () => {
      put('packages/core/commands/demo.md', '## Step 1\n\nNo index.\n');
      expect(stepIndex('demo', { root })).toEqual([]);
    });

    it('returns the rows in index order with basename and prose cells', () => {
      split('packages/core', 'only with --chained');
      expect(stepIndex('demo', { root })).toEqual([
        { sections: 'Step 1', file: 'demo-1-first.md', readWhen: 'always' },
        { sections: 'Step 2', file: 'demo-2-second.md', readWhen: 'only with --chained' },
      ]);
    });

    it('throws naming the core when Sections or Read when is missing', () => {
      const core = '## Step files\n\n| File |\n|---|\n| `.claude/contracts/demo-1-first.md\` |\n';
      put('packages/core/commands/demo.md', core);
      put('packages/core/contracts/demo-1-first.md', FIRST);
      expect(() => stepIndex('demo', { root })).toThrow(
        path.join(root, 'packages/core/commands/demo.md')
      );
      expect(() => stepIndex('demo', { root })).toThrow('Read when');
      // The other helpers still work on a File-only table.
      expect(commandFiles('demo', { root })).toHaveLength(2);
      expect(commandText('demo', { root })).toContain(FIRST);
    });

    it('ignores a table quoted in a fenced block', () => {
      put('packages/core/commands/demo.md', '```\n' + index() + '```\n');
      expect(stepIndex('demo', { root })).toEqual([]);
    });

    it("reads .claude/ with tree 'claude'", () => {
      split('.claude');
      expect(stepIndex('demo', { root, tree: 'claude' })).toHaveLength(2);
      expect(() => stepIndex('demo', { root })).toThrow('demo.md');
    });
  });

  it('rejects an unknown tree', () => {
    expect(() => commandText('demo', { root, tree: 'full' })).toThrow('unknown tree');
  });

  it('defaults to this repository and its packages tree', () => {
    expect(commandFiles('implement-trd')[0]).toBe(
      path.resolve(__dirname, '../../packages/core/commands/implement-trd.md')
    );
  });

  describe('contracts', () => {
    const CORE = [
      '# Demo contract',
      '',
      'Read every file listed for your role.',
      '',
      '## Role files',
      '',
      '| File | Read by |',
      '|------|---------|',
      '| `.claude/contracts/demo-first.md` | deriver, see demo-x.md |',
      '| `.claude/contracts/demo-second.md` | debugger |',
      '',
    ].join('\n');

    const contract = (base = 'packages/core') => {
      put(`${base}/contracts/demo.md`, CORE);
      // Written out of table order: order must come from the table alone.
      put(`${base}/contracts/demo-second.md`, SECOND);
      put(`${base}/contracts/demo-first.md`, FIRST);
    };

    it('returns a core with no Role files section byte-for-byte', () => {
      // "## Step files" is the command index, not a contract's.
      const core = '# Demo\r\n\r\n## Step files\r\n\r\nNo role table.  \n\n';
      const corePath = put('packages/core/contracts/demo.md', core);
      expect(contractText('demo', { root })).toBe(core);
      expect(contractFiles('demo', { root })).toEqual([corePath]);
    });

    it('joins the whole core and then the indexed files in table order', () => {
      contract();
      expect(contractText('demo', { root })).toBe(CORE + FIRST + SECOND);
      expect(contractFiles('demo', { root })).toEqual(
        ['demo.md', 'demo-first.md', 'demo-second.md'].map((file) =>
          path.join(root, 'packages/core/contracts', file)
        )
      );
    });

    it('does not splice the files in ahead of a later core section', () => {
      contract();
      put('packages/core/contracts/demo.md', CORE + TAIL);
      expect(contractText('demo', { root })).toBe(CORE + TAIL + FIRST + SECOND);
    });

    it('throws naming a missing indexed file', () => {
      contract();
      fs.rmSync(path.join(root, 'packages/core/contracts/demo-second.md'));
      expect(() => contractText('demo', { root })).toThrow('demo-second.md');
      expect(() => contractFiles('demo', { root })).toThrow('demo-second.md');
    });

    it('never reads an unrelated contracts/<name>-x.md', () => {
      contract();
      put('packages/core/contracts/demo-x.md', 'UNRELATED');
      expect(contractText('demo', { root })).not.toContain('UNRELATED');
      expect(contractFiles('demo', { root }).join()).not.toContain('demo-x.md');
    });

    it("reads .claude/ with tree 'claude'", () => {
      contract('.claude');
      expect(contractText('demo', { root, tree: 'claude' })).toBe(CORE + FIRST + SECOND);
      expect(contractFiles('demo', { root, tree: 'claude' })[1]).toBe(
        path.join(root, '.claude/contracts/demo-first.md')
      );
    });

    it('throws when the Role files section has no File column', () => {
      put('packages/core/contracts/demo.md', '## Role files\n\nNone yet.\n');
      expect(() => contractText('demo', { root })).toThrow('"## Role files" has no table');
    });
  });
});
