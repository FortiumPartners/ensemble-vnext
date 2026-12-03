'use strict';

/**
 * Pins the 60 s registration timeouts of the command-lifecycle hooks
 * (router.py on UserPromptSubmit, command-log.js on SessionEnd and Stop)
 * in the manifest and in all three generated settings files. The
 * platform cuts a hook off at its registration timeout, so a revert to
 * the old 10 s / 5 s values would truncate the 45 s handler budget.
 */

const fs = require('fs');
const path = require('path');
const { HANDLER_BUDGET_MS } = require('./lib/sunstone-lifecycle');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const EXPECTED_TIMEOUT_S = 60;

const TARGETS = [
  { file: 'router.py', event: 'UserPromptSubmit' },
  { file: 'command-log.js', event: 'SessionEnd' },
  { file: 'command-log.js', event: 'Stop' },
];

const SETTINGS_FILES = [
  '.claude/settings.json',
  'packages/core/templates/claude-directory/settings.json',
  'packages/full/.claude/settings.json',
];

const readJson = (rel) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

describe('lifecycle hook timeouts', () => {
  it('the handler budget is shorter than the registration timeout', () => {
    expect(typeof HANDLER_BUDGET_MS).toBe('number');
    expect(HANDLER_BUDGET_MS).toBe(45000);
    expect(EXPECTED_TIMEOUT_S * 1000).toBeGreaterThan(HANDLER_BUDGET_MS);
  });

  describe('hooks.manifest.json', () => {
    const manifest = readJson('packages/core/hooks/hooks.manifest.json');
    it.each(TARGETS)('$file on $event is 60 s', ({ file, event }) => {
      const entries = manifest.hooks.filter(
        (h) => h.file === file && h.event === event
      );
      expect(entries).toHaveLength(1);
      expect(entries[0].timeout).toBe(EXPECTED_TIMEOUT_S);
      expect(entries[0].timeout * 1000).toBeGreaterThan(HANDLER_BUDGET_MS);
    });
  });

  describe.each(SETTINGS_FILES)('%s', (rel) => {
    const settings = readJson(rel);
    it.each(TARGETS)('$file on $event is 60 s', ({ file, event }) => {
      const hooks = (settings.hooks[event] || [])
        .flatMap((g) => g.hooks || [])
        .filter((h) => (h.command || '').includes(`.claude/hooks/${file}`));
      expect(hooks).toHaveLength(1);
      expect(hooks[0].timeout).toBe(EXPECTED_TIMEOUT_S);
      expect(hooks[0].timeout * 1000).toBeGreaterThan(HANDLER_BUDGET_MS);
    });
  });
});
