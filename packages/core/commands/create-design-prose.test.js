'use strict';

// DSGN-B007: pins the create-design command prose (documentation-level, like design-system-prose).

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const raw = read('packages/core/commands/create-design.md');
const text = raw.replace(/\s+/g, ' ');
const at = (s) => text.indexOf(s);

describe('create-design command prose', () => {
  test('command and workflow are byte-identical in .claude/', () => {
    expect(read('.claude/commands/create-design.md')).toBe(raw);
    expect(read('.claude/workflows/create-design.js')).toBe(read('packages/core/workflows/create-design.js'));
  });

  test('frontmatter at byte 0, not model-invocable, takes --new and --auto', () => {
    expect(raw.startsWith('---\n')).toBe(true);
    const fm = raw.split('---')[1];
    expect(fm).toContain('disable-model-invocation: true');
    expect(fm).toContain('[--new] [--auto]');
    expect(fm).toContain('[--explore] [--style <pack>]');
  });

  test('states the full Core rule: cap of 8 and only to-be/as-is boards', () => {
    expect(text).toContain(
      'The Core rule: at most 8 boards are Core, and only `to-be` and `as-is` boards may be Core (never a part or a flow board).'
    );
  });

  test('ends STUCK on a missing or unfilled design.md', () => {
    expect(text).toMatch(/`missing` or `unfilled` ends the command STUCK with "run `\/design-setup`"/);
  });

  test('unsynced boards: runs the check and names /sync-design <slug> in NEXT (USB-003)', () => {
    expect(text).toContain('design-map.js unsynced --dir docs/ui/<slug>');
    expect(text).toMatch(/then `\/sync-design <slug>` when boards are\s+unsynced/);
  });

  test('carries on past a stale system and puts /design-system --sync first in NEXT, asking nothing', () => {
    expect(text).toContain('design-map.js stale --dir docs/ui/<slug> --record');
    expect(text).toMatch(/carry on against the installed system, list the drift\s+under \*\*ISSUES\*\* \(not only STATE\), and put `\/design-system --sync` first in NEXT\. Ask nothing/);
    expect(text).toMatch(/on every run\s+\(including a re-run that draws nothing\)/);
  });

  test('runs ground, then the question round, then draw', () => {
    const ground = at('stage: "ground"');
    const round = at('The question round');
    const draw = at('stage: "draw"');
    expect(ground).toBeGreaterThan(0);
    expect(round).toBeGreaterThan(ground);
    expect(draw).toBeGreaterThan(round);
  });

  // FS-34: an as-is board was judged against a screenshot captured from a wider layout.
  test('as-is comparison needs a fresh capture via design-grounding; a width mismatch is a capture error (FS-34)', () => {
    expect(text).toMatch(/captured fresh at the board's viewport by the `design-grounding` skill's Capture section/);
    expect(text).toMatch(/never a stored screenshot/);
    expect(text).toMatch(/`window\.innerWidth` differing from the board's width is a capture error, not a board difference/);
  });

  // FS-34 round 1: a home screenshot with a repeated nav and card was flagged, kept and committed.
  test('a screenshot showing what the page does not render is recaptured, never committed (FS-34)', () => {
    expect(text).toMatch(/shows anything the page does not render \(a repeated nav or card/);
    expect(text).toMatch(/recapture it now, so the canvas never\s+keeps it, and never commit a screenshot any agent's note calls wrong/);
  });

  // DSGN-T004 follow-up: the recapture ran after the publish, so the canvas kept the wrong screenshot.
  test('the mismatched as-is recapture runs before any publish call, publishing on or off', () => {
    const recapture = text.indexOf("Before any publish call, check every as-is board's `mismatch_note`");
    expect(recapture).toBeGreaterThan(0);
    expect(recapture).toBeLessThan(text.indexOf('publish `canvas.json` and the parts, then the boards in order'));
    expect(text).toMatch(/This runs even with publishing off/);
  });

  test('asks at most four questions, only with a person present and not --auto, each with a recommended option', () => {
    expect(text).toContain('at most four questions');
    expect(text).toMatch(/Only with a person present and not `--auto`/);
    expect(text).toMatch(/cannot be, treat the run as `--auto`/);
    expect(text).toContain('"(Recommended)"');
    expect(text).toMatch(/never a checkpoint/);
  });

  test('publishes in the AC-F8.9 order: adopted edits, publish and install, render, commit, record', () => {
    const order = ['Commit adopted canvas edits first', 'whole-artifact read', 'publish `canvas.json` and the parts, then the boards in order',
      'Install the design system', 'Render and export', 'Commit `docs/ui/<slug>/`', '--kind design --path'].map(at);
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });

  test('writes the map once with status draft, and not from an agent', () => {
    expect(text).toContain('Write the map once');
    expect(text).toContain('`status: "draft"`');
    expect(text).toContain('Write `design-map.json` from a drawing agent');
  });

  test('exports screens/png with design-render.js', () => {
    expect(text).toContain('design-render.js render --dir docs/ui/<slug>');
    expect(text).toContain('--out docs/ui/<slug>/screens/png');
  });

  test('takes --publish and passes --requested for both kinds', () => {
    expect(raw.split('---')[1]).toContain('[--publish]');
    expect(text).toMatch(/Remove `--new`,[^.]*`--publish`/);
    expect(text).toMatch(/adding\s+`--requested` to both when this run carried `--publish`/);
    expect(text).toMatch(/for `--kind design` and `--kind design-system`, adding/);
  });

  test('with publishing off it ends COMPLETE; on with no artifact access it ends STUCK', () => {
    expect(text).toMatch(/Read the publishing switch\s+next\*\*/);
    expect(text).toMatch(/With `publish: off` or no\s+Artifact tool, skip the publish\*\* \(no publish call, no canvas created, no system installed;\s+the recapture above still runs\)/);
    expect(text).toMatch(/contract section 5 applies, so finish steps 8 and 9 on disk \(url recorded\s+empty\): kind off ends `COMMAND COMPLETE`; kind on with no Artifact tool ends `COMMAND STUCK` naming the\s+publish step/);
  });

  test('records the canvas link from the map, empty when contract section 5 says so', () => {
    expect(text).toContain('--command /create-design --url "<the map\'s canvas url; empty under contract §5>"');
  });

  test('with a kind off it makes no publish call of that kind and creates no canvas', () => {
    expect(text).toMatch(/with `publish: off`\s+this run makes no publish call of that kind \(contract section 5\)/);
    expect(text).toMatch(/With `publish: off` or no\s+Artifact tool, create no canvas/);
  });

  test('records kind design against a file, with the canvas link above the banner', () => {
    expect(text).toContain('--kind design --path docs/ui/<slug>/design-map.json');
    expect(text).toMatch(/canvas link goes \*\*above\*\* the banner/);
  });

  test('cites the contract and ends with its own banner and notify call', () => {
    expect(text).toContain('design-commands.md');
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(text.toLowerCase()).toContain(`contract section ${n}`);
    expect(text).toContain('COMMAND COMPLETE: /create-design');
    expect(text).toContain('notify-complete.sh "create-design"');
  });

  // DORCH-B003 (O6, D8, D16): every decision nobody answered is recorded before the boards are drawn.
  describe('decisions taken by default (DORCH-B003)', () => {
    const draw = () => at('stage: "draw"');
    test('fixed heading and the record lines are written before the draw stage', () => {
      for (const s of ['## Decisions taken by default', '### OD-<n>: <question>', '- Options:', '- Taken:', '- Why:', '- Affects:']) {
        expect(at(s)).toBeGreaterThan(0);
        expect(at(s)).toBeLessThan(draw());
      }
    });
    test('covers decisions beyond the four asked and asked-but-unanswered ones, in both branches', () => {
      expect(text).toMatch(/Every returned decision nobody answered is recorded/);
      expect(text).toMatch(/all of them under `--auto`/);
      expect(text).toMatch(/beyond the four asked/);
      expect(text).toMatch(/asked but not answered/);
    });
    test('numbers from the highest existing OD-n in brief.md, OD-1 on a new brief', () => {
      expect(text).toMatch(/one more than the highest `OD-n` already in `brief\.md`/);
      expect(text).toContain('`OD-1` on a new brief');
    });
    test('keeps an existing section word for word and the --auto bullet still covers plain assumptions', () => {
      expect(text).toMatch(/keep it word for word/);
      expect(text).toMatch(/Every assumption goes into `brief\.md` instead \(AC-F8\.3\)/);
    });
    test('step 5 writes brief_items per board (parts []) and the top-level item list from the ground stage', () => {
      const step5 = text.slice(at('Write the map once'), at('Commit adopted canvas edits first'));
      expect(step5).toMatch(/`brief_items` from the returned board/);
      expect(step5).toMatch(/parts `\[\]`/);
      expect(step5).toMatch(/top-level `brief_items`.*`items`/);
      expect(step5.indexOf('brief_items')).toBeLessThan(step5.indexOf('`validate`'));
    });
    test('core: steps 3/4 pass it through, step 5 writes it as returned, step 7 marks it before publish (D20)', () => {
      const step2 = text.slice(at('Ground and brief.'), at('The question round'));
      expect(step2).toMatch(/`core_left_out`/);
      expect(step2).toMatch(/at most 8/);
      expect(step2).toMatch(/missing `core` reads false/);
      expect(text).toMatch(/boardsInScope: <the returned screens, `core` included>/);
      const step5 = text.slice(at('Write the map once'), at('Commit adopted canvas edits first'));
      expect(step5).toMatch(/board's `core` exactly as the workflow returned it/);
      expect(step5).toMatch(/never choose or change the set here/);
      expect(step5).not.toContain('core-marks');
      const step7 = text.slice(at('Before any publish call'), at('Render and export'));
      const marks = step7.indexOf('design-map.js core-marks --dir docs/ui/<slug>');
      expect(marks).toBeGreaterThan(-1);
      expect(step7.indexOf('canvas.json')).toBeLessThan(marks);
      expect(marks).toBeLessThan(step7.indexOf('**Publish**'));
      expect(step7).toMatch(/every run, publishing on or off/);
      expect(step7).not.toMatch(/Only when publishing runs/);
      expect(step7.replace(/\s+/g, ' ')).toMatch(/newly created canvas[^.]*whole repository mirror/);
      expect(step7).toMatch(/`missing` array is one ISSUES line/);
    });
    test('readout names the Core set and the screens left out of it', () => {
      const readout = text.slice(at('## Readout'), at('## Completion signal'));
      expect(readout).toMatch(/names the Core set/);
      expect(readout).toMatch(/left out of Core: <screen>, over the cap of 8/);
    });
    test('readout lists defaults by id in DECISIONS and weak ones in ISSUES', () => {
      const readout = text.slice(at('## Readout'), at('## Completion signal'));
      expect(readout).toMatch(/DECISIONS lists each default taken by its id and its question/);
      expect(readout).toMatch(/`weak: true`.*ISSUES instead/);
    });
    test('names no product or orchestrator', () => {
      expect(text).not.toMatch(/forge|orchestrator/i);
    });
  });

  // DQ-B007 (D8, D11, D14, D15, D18)
  describe('design quality (DQ-B007)', () => {
    test('flags --explore and --style, and refine-design has neither', () => {
      expect(text).toMatch(/\*\*`--explore`\*\* draws three to-be boards/);
      expect(text).toMatch(/\*\*`--style <pack>`\*\* names the style pack/);
      const refine = read('packages/core/commands/refine-design.md').split('---')[1];
      expect(refine).not.toMatch(/--explore|--style/);
    });
    test('step 1 runs all seven contract steps including the direction step, and passes the four args', () => {
      expect(text).toContain('every one of its seven steps');
      expect(text).toContain('contract section 1 step 7');
      for (const a of ['direction: <direction JSON>', 'craft: "<craft text>"', 'stylePack:', 'rubric: "<contract section 8 text>"']) expect(text).toContain(a);
    });
    test('no saved-runtime read for rendering; canvas rules come from the Design type when no canvas exists', () => {
      expect(text).not.toMatch(/skip rendering|saved runtime path|--runtime/);
      expect(text).toMatch(/names the Design type as where the canvas rules come from when no canvas exists/);
      expect(text).toMatch(/Renders use the pinned runtime/);
    });
    test('--style is recorded as a Style pack line at the top of brief.md', () => {
      expect(text).toContain('**Style pack:** <pack> (from --style)');
    });
    test('explore: attended question marks Recommended; unattended records an OD-n with three options; unchosen move to explore/', () => {
      const ex = text.slice(at('**Explore choice**'), at('**Write `docs/ui/<slug>/critique.md`**'));
      expect(ex).toMatch(/at most four screens per round, the ranked first marked "\(Recommended\)"/);
      expect(ex).toMatch(/autonomy\.md` case 1/);
      expect(ex).toMatch(/the directions by letter\s+as Options \(`a \| b \| c`\), the ranked first as Taken, the rank reason as Why/);
      // /refine-design tells an explore answer from an ordinary one by this marker.
      expect(ex).toMatch(/`Explore: NN-key` line/);
      expect(ex).toMatch(/highest `OD-n` in `brief\.md` at this moment/);
      expect(ex).toContain('docs/ui/<slug>/explore/');
      expect(ex).toMatch(/rename the chosen file to `NN-key\.dc\.html`/);
      expect(ex).toMatch(/`findings_open` entry/);
      expect(ex).toContain('it skipped the fix round: run `/audit-design <slug>`');
      expect(at('**Explore choice**')).toBeLessThan(at('Write the map once'));
    });
    test('writes critique.md and commits it with explore/', () => {
      expect(text).toContain('docs/ui/<slug>/critique.md');
      expect(text).toMatch(/then that board's measured values/);
      expect(text).toMatch(/\(brief, grounding, canvas, map, screens, `critique\.md` and `explore\/`\)/);
    });
    test('readout ISSUES names the new lines', () => {
      const readout = text.slice(at('## Readout'), at('## Completion signal'));
      expect(readout).toMatch(/blank design-direction fields,\s*visual critique not run, pinned-runtime drift and the explore swap line/);
    });
  });
});
