'use strict';

/** Prompt-surface checks for BEADS-B006: /implement-trd's optional beads mirror (ensemble.beads). */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');
const raw = fs.readFileSync(path.join(__dirname, 'implement-trd.md'), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');
const between = (from, to) => {
  const a = raw.indexOf(from);
  const b = raw.indexOf(to, a + 1);
  if (a < 0 || b < 0) throw new Error(`cannot slice ${from} .. ${to}`);
  return flat(raw.slice(a, b));
};

const s31b = between('### 3.1b', '### 3.2');
const s35 = between('### 3.5 Assemble', '### 3.6 Dispatch');
const s44 = between('### 4.4 Interpret', '## Step 5: Phase Checkpoint');
const s51 = between('### 5.1 Git Checkpoint', '### 5.2');
const s52 = between('### 5.2 Update State', '### 5.3');
const s90 = between('**The held-back close.**', '**Format: the four-section readout');
const readout = between('**Format: the four-section readout', '### 9.0a');
const schema = between('### Beads mirror files', '### Session vs Persistent State');

describe('implement-trd beads wiring (BEADS-B006)', () => {
  test('Step 3.1b sits between 3.1 and 3.2 and scaffolds with the trd and the state dir', () => {
    expect(raw.indexOf('### 3.1 Parse')).toBeLessThan(raw.indexOf('### 3.1b'));
    expect(raw.indexOf('### 3.1b')).toBeLessThan(raw.indexOf('### 3.2 Surface'));
    expect(s31b).toContain('node .claude/lib/beads.js scaffold --trd <trd> --state-dir .trd-state/<feature>');
    expect(s31b).toMatch(/\*\*every\*\* start/);
    expect(s31b).toMatch(/--no-verify/);
    expect(s31b).toMatch(/--resume --verify/);
  });

  test('3.1b keeps startedAt', () => {
    expect(s31b).toMatch(/keep its `startedAt`/i);
  });

  test('3.1b ends STUCK on versionError before Step 3.6 dispatches anything, and says how under --chained', () => {
    expect(s31b).toContain('`versionError`');
    expect(s31b).toContain('COMMAND STUCK');
    expect(s31b).toMatch(/before Step 3\.6 dispatches anything/);
    expect(s31b).toContain('[STATUS: /implement-trd] RETURN → STUCK: <line>');
    expect(s31b).toMatch(/§9\.1's records write still runs first/);
  });

  test('3.1b turns noFeature into one ISSUES line and no further beads call', () => {
    expect(s31b).toContain('`noFeature: true`');
    expect(s31b).toContain('beads mirror skipped: `.trd-state/current.json` names no feature');
    expect(s31b).toMatch(/no further beads call/);
  });

  test('3.1b says every beads step is skipped, with no br call, when beads.js reports enabled: false', () => {
    expect(s31b).toContain('`enabled: false`');
    expect(s31b).toMatch(/no `br` call is made/);
    expect(s31b).toMatch(/every beads step in this command/i);
  });

  test('3.5 adds the claim line only in beads mode, as one more appended element', () => {
    expect(s35).toContain('node .claude/lib/beads.js claim --task {task_id} --state-dir .trd-state/{feature}');
    expect(s35).toMatch(/only in beads mode/);
    expect(s35).toMatch(/first action/);
    expect(s35.indexOf('<discovered>')).toBeLessThan(s35.indexOf('beads.js claim'));
  });

  test('4.4 saves implement.json before settle, only in beads mode', () => {
    const save = s44.indexOf('implement-state.save()');
    const settle = s44.indexOf('beads.js settle');
    expect(save).toBeGreaterThan(-1);
    expect(settle).toBeGreaterThan(save);
    expect(s44).toMatch(/only in beads mode/);
    expect(s44).toMatch(/`recordResult` results and `cycle_position`/);
    expect(s44).toMatch(/would reopen every task the hook just closed/);
  });

  test('4.4 settle and the FAIL phase call name every phase of the group', () => {
    expect(s44).toContain('beads.js settle --phase <group phases> --state .trd-state/<feature>/implement.json --state-dir .trd-state/<feature>');
    expect(s44).toMatch(/beads\.js phase --phase <group phases> --result FAIL[^\n]*--coverage "\$COVERAGE_JSON"/);
    expect(s44).not.toMatch(/--coverage '/);
    expect(s44.indexOf("read -r COVERAGE_JSON <<'COVERAGE_EOF'")).toBeGreaterThan(-1);
    expect(s44.indexOf('read -r COVERAGE_JSON')).toBeLessThan(s44.indexOf('--result FAIL'));
    expect(s44).toMatch(/--result FAIL[^\n]*--state-dir \.trd-state\/<feature>/);
    expect(s44).toContain('--strategy <strategy>');
    expect(s44).toMatch(/comma list of every phase number in the group/);
    expect(s44).toMatch(/retry or STUCK branch/);
  });

  test('5.1 excludes .beads only in beads mode and leaves the mode-off line as written', () => {
    expect(raw).toContain("git add -A -- . ':(exclude).trd-state'\n");
    expect(s51).toContain("git add -A -- . ':(exclude).trd-state' ':(exclude).beads'");
    expect(s51).toMatch(/only with `ensemble\.beads` on/);
    expect(s51).toContain('git commit -m "chore(phase {N}): checkpoint');
  });

  test('5.2 calls phase --result PASS after the save, with the stored coverage', () => {
    expect(s52).toContain('beads.js phase --phase <group phases> --result PASS --coverage "$COVERAGE_JSON"');
    expect(s52).not.toMatch(/--coverage '/);
    expect(s52.indexOf('COVERAGE_JSON=$(node -e')).toBeGreaterThan(-1);
    expect(s52.indexOf('COVERAGE_JSON=$(node -e')).toBeLessThan(s52.indexOf('--result PASS'));
    expect(s52).toMatch(/--result PASS[^\n]*--state-dir \.trd-state\/<feature>/);
    expect(s52.indexOf('save(process.argv[1], state)')).toBeLessThan(s52.indexOf('--result PASS'));
    expect(s52).toMatch(/only in beads mode/);
    expect(s52).toMatch(/stored `coverage`/);
  });

  test('Step 9 calls close-epic after the held-back close, not under --chained, and after the closed; PR branch', () => {
    expect(s90).toContain('node .claude/lib/beads.js close-epic');
    expect(s90).toMatch(/not under `--chained`/);
    expect(s90.indexOf('closed; PR')).toBeLessThan(s90.indexOf('beads.js close-epic'));
    expect(s90.indexOf('beads.js close-epic')).toBeLessThan(s90.indexOf('A skill that is unavailable or errors closes nothing'));
  });

  test('the readout names beads-log.jsonl and takes --since from the scaffold startedAt', () => {
    expect(readout).toContain('beads.js failures --since <startedAt from Step 3.1b>');
    expect(readout).toContain('beads-log.jsonl');
    expect(readout).toMatch(/<n> beads calls failed; the build went on/);
    expect(readout).toMatch(/closed_at/);
    expect(readout).toMatch(/not `state\.run_started_at`/);
  });

  test('beads.json and beads-log.jsonl are documented beside the State File Schema', () => {
    expect(raw.indexOf('### State File Schema')).toBeLessThan(raw.indexOf('### Beads mirror files'));
    expect(schema).toContain('beads.json');
    expect(schema).toContain('beads-log.jsonl');
    expect(schema).toContain('_beads-log.jsonl');
  });

  test('with the mode off, the prose says nothing beads runs and no br call is made', () => {
    expect(raw).toMatch(/With `ensemble\.beads` off[^.]*no `br` call is made/);
    expect(raw).not.toMatch(/beads\.js (settle|phase|claim|close-epic|failures)[^`]*`[^`]*mode off/);
  });

  test('the .claude copy is byte-identical to packages/core', () => {
    expect(fs.readFileSync(path.join(root, '.claude/commands/implement-trd.md')).equals(fs.readFileSync(path.join(root, 'packages/core/commands/implement-trd.md')))).toBe(true);
  });
});
