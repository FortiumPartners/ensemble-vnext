---
name: cleanup-project
description: Review and prune CLAUDE.md and project artifacts with backup and dry-run support
version: 1.0.0
category: project-memory
argument-hint: "[--dry-run] [--auto]"
---

> **Usage:** Invoke `/cleanup-project` to review and prune accumulated learnings and artifacts.
> Arguments: Optional flags to control behavior.

---

## User Input

```text
$ARGUMENTS
```

Supported flags:
- (no args) - Interactive cleanup with confirmation
- `--dry-run` - Preview changes without modifying files
- `--auto` - Apply recommended cleanup without confirmation
- `--backup-only` - Create backup without cleanup
- `--aggressive` - More aggressive pruning (removes older entries)

---

## Goals

- Review accumulated content in CLAUDE.md for relevance and freshness
- Prune outdated or superseded learnings
- Move design notes to `docs/claude-md-notes.md`, so every session loads less
- Consolidate duplicate or similar entries
- Create backup before making changes
- Support dry-run for previewing changes

---

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session. Any
section may be "none". STATE gives the CLAUDE.md size before and after in bytes (`wc -c`). Run
`node .claude/lib/claude-md-size.js` only as yes or no: any output means CLAUDE.md is still over
the limit. Then ISSUES says so and names what still takes the space (the largest sections left).
Never relay the library's sentence: it tells the user to run this command again. If it cannot
run, still give both sizes. On a dry run the size after, and whether it is still over, are Step 4's
estimate. STATE names each learning removed or consolidated, not only the counts. No section for what was dispatched or which stages ran: that is in the
transcript and does not change what the owner does next.

## Workflow

### Step 1: Pre-Flight Checks

<pre-flight>

1. **Parse arguments:**
   - Check for `--dry-run`, `--auto`, `--backup-only`, `--aggressive` flags
   - Set execution mode accordingly

2. **Verify CLAUDE.md exists:**
   - If missing, report and exit: "No CLAUDE.md found. Nothing to clean up."

3. **Read current content:**
   - Parse CLAUDE.md into sections
   - Identify learnings section
   - Count total entries

4. **Report initial state:**
   ```
   Cleanup Target: CLAUDE.md
   Current size: [X] lines, [B] bytes
   Learnings entries: [Y]
   Last modified: [date]
   ```

</pre-flight>

### Step 2: Create Backup

<backup-creation>

**Always create backup before any cleanup operation.**

1. **Generate backup filename:**
   ```
   .claude/backups/CLAUDE.md.backup.[timestamp]
   ```

2. **Create backup directory if needed:**
   ```bash
   mkdir -p .claude/backups
   ```

3. **Copy current CLAUDE.md to backup:**
   - Preserve exact content (later steps take every line number from this backup)
   - Record backup location

4. **Report:**
   ```
   Backup created: .claude/backups/CLAUDE.md.backup.2024-01-15T10:30:00
   ```

5. **If `--backup-only` flag:**
   - Report backup created
   - Exit without cleanup

</backup-creation>

### Step 3: Analyze Content for Cleanup

<content-analysis>

**Identify entries that should be pruned or consolidated.**

1. **Categorize each learning entry:**

| Category | Action | Criteria |
|----------|--------|----------|
| **Current** | Keep | Recently added, still relevant |
| **Outdated** | Remove | Superseded by newer entries |
| **Duplicate** | Consolidate | Same or similar to another entry |
| **Temporary** | Remove | Workaround for fixed issue |
| **Obsolete** | Remove | References removed code/features |
| **Design note** | Move | How one feature works, or why it was built so; not needed by other work |

2. **Find design notes in every section, Learnings included.** A design note is text about how one feature or component works, or why it was built that way, that a session working on something else does not need. Note each as a line range of the backup. Text that mixes a note with a rule or command every session needs stays whole, and so does anything unclear. A design note under Learnings is moved, never removed, `--aggressive` included. The Outdated, Temporary and Obsolete removals and the 30-day rule apply to learning entries only. Moved notes go to `docs/claude-md-notes.md`.

3. **Apply aggressiveness based on flag:**

| Flag | Behavior |
|------|----------|
| (default) | Only remove clearly outdated/duplicate |
| `--aggressive` | Also remove entries older than 30 days if not referenced |

4. **Build cleanup plan:**

   ```
   Cleanup Analysis:

   KEEP (current, relevant):
   - [entry 1]
   - [entry 2]

   REMOVE (outdated):
   - [entry 3] - Reason: Superseded by [entry 1]

   CONSOLIDATE (duplicates):
   - [entry 4] + [entry 5] -> [merged entry]

   REMOVE (temporary workaround):
   - [entry 6] - Reason: Issue fixed in commit abc123

   MOVE (design notes, to docs/claude-md-notes.md):
   - lines [a-b] of [section or table]
   ```

5. **Calculate impact:**
   ```
   Cleanup Impact:
   - Entries before: [X]
   - Entries after: [Y]
   - Entries removed: [Z]
   - Lines reduced: [N]
   - Notes moved: [W]
   - Bytes before: [X], estimated after: [Y]
   ```

</content-analysis>

### Step 4: Preview Changes (Dry Run)

<dry-run>

**If `--dry-run` flag is set, show changes without applying.**

1. **Display cleanup plan:**
   ```
   ## Dry Run - Proposed Changes

   ### Entries to Remove
   [list with reasons]

   ### Entries to Consolidate
   [before/after pairs]

   ### Notes to Move to docs/claude-md-notes.md
   [line range, section or table, pointer to leave]

   ### Entries to Keep
   [count]

   ---

   Would reduce CLAUDE.md from [X] to [Y] entries, and from [B] to about [C] bytes (an estimate).
   [If the estimate is still over `LIMIT_BYTES` from `.claude/lib/claude-md-size.js`, say so.]

   To apply these changes, run: /cleanup-project
   ```

2. **Exit without modifying files**

</dry-run>

### Step 5: Confirm and Apply (Interactive)

<interactive-cleanup>

**If neither `--dry-run` nor `--auto`, get user confirmation.**

1. **Present cleanup summary:**
   ```
   ## Proposed Cleanup

   Entries to remove: [X]
   Entries to consolidate: [Y]
   Notes to move to docs/claude-md-notes.md: [W]
   Estimated reduction: [Z]%

   Backup already created at: [path]
   ```

2. **Use AskUserQuestion for confirmation:**
   ```yaml
   Question: "Apply this cleanup?"
   Options:
     - "Yes, apply cleanup"
     - "Show detailed changes first"
     - "No, keep current content"
   ```

3. **Handle responses:**

| Response | Action |
|----------|--------|
| "Yes, apply cleanup" | Proceed to Step 6 |
| "Show detailed changes first" | Show diff and each note to move (line range, section or table), then re-ask |
| "No, keep current content" | Report "Cleanup cancelled" and exit |

</interactive-cleanup>

### Step 6: Apply Cleanup

<apply-cleanup>

**Move the design notes first, then write the shorter CLAUDE.md. Keep this order.** Take every line number from the Step 2 backup, never from a half-edited file. Write the backup path out in full in each command: shell variables do not last between tool calls.

1. **Choose the notes** as line ranges of the backup. With no notes to move, skip 2 and 3, start 4 from a plain copy of the backup, and in 5 run only the first `grep`.

2. **Append them to `docs/claude-md-notes.md`** by copying, never by retyping. The block creates the file if absent, ends its last line, adds the sentence about paths if it is missing, and leaves a blank line before the notes. If the file already exists, an earlier run may have stopped after this point: before the block, run the check in 3 on each range. Exit 1 with no output means that range is already there, so leave it out of this `sed -n` (with none left, skip the block); lines printed only mean it still has to be appended.
   ```bash
   mkdir -p docs
   [ -e docs/claude-md-notes.md ] || printf '# CLAUDE.md design notes\n' > docs/claude-md-notes.md
   [ -n "$(tail -c1 docs/claude-md-notes.md)" ] && echo >> docs/claude-md-notes.md
   grep -qF 'Paths are relative to the repository root.' docs/claude-md-notes.md || printf '\nPaths are relative to the repository root.\n' >> docs/claude-md-notes.md
   echo >> docs/claude-md-notes.md
   sed -n '[a],[b]p;[c],[d]p' [backup] >> docs/claude-md-notes.md
   ```
   Notes taken from part of a section need that section's heading line first, and moved table rows need the table's header and separator rows first (when every row moves, they are in the range already). Include the blank line after each range too, or the next note can render as part of a table. Add those line numbers to this `sed -n` only. They stay in `CLAUDE.md`: never put them in the delete in 4, because the check in 5 cannot see that mistake.

3. **Check the copy.** Pipe the same ranges into `grep`; it prints every moved line missing from the notes file:
   ```bash
   sed -n '[a],[b]p;[c],[d]p' [backup] | grep -vxFf docs/claude-md-notes.md -
   ```
   Exit 1 with no output means every line is there. Exit 0 (lines printed) or exit 2 or more: stop, leave `CLAUDE.md` unchanged and report it.

4. **Build the shorter file** from the backup into a temporary file, deleting exactly the ranges chosen in 1:
   ```bash
   sed '[a],[b]d;[c],[d]d' [backup] > .claude/backups/CLAUDE.md.new
   ```
   Then, in that temporary file only, add the pointers and prune the learnings (Step 3). Every other line stays as it was. One pointer per section or table the notes came from, not one per note; sections at the same level that moved whole share one pointer under their parent (one for the whole file when top-level). Place it by what moved, never inside a section no note came from:
   - Part of a section, or table rows: in that section, where the notes stood.
   - Whole subsections: directly under the parent's heading, before any subsection that stays.
   - Whole top-level sections: under its own `## Design notes` heading, where the first of them stood. Without that heading the line would join the section above, such as Rules.

   A pointer is plain text with the path, for example "Design notes for [section]: docs/claude-md-notes.md", never `@docs/claude-md-notes.md`: an `@` path is an import and would load the notes into every session again. After a table that keeps some rows, put the pointer after a blank line, or it renders as a row. A pointer from an earlier run, and its `## Design notes` heading, are not notes: do not move them and do not add them twice.

5. **Check what is gone.** Every backup line missing from the temporary file must be in the notes file or be a planned learnings change:
   ```bash
   grep -vxFf .claude/backups/CLAUDE.md.new [backup] | grep -vxFf docs/claude-md-notes.md -
   ```
   Anything printed that is not a planned learnings change: stop, leave `CLAUDE.md` unchanged and report it.

6. **Replace CLAUDE.md** with the temporary file, then confirm it. Use `cp`, not `mv`: it keeps a symlinked `CLAUDE.md` and the file's permissions. Leave the temporary file where it is; the next run overwrites it.
   ```bash
   cmp [backup] CLAUDE.md && cp .claude/backups/CLAUDE.md.new CLAUDE.md && wc -c < CLAUDE.md
   ```
   If `cmp` reports a difference, `CLAUDE.md` was edited after the backup: stop, leave `CLAUDE.md` unchanged and report it.

7. **Report completion:**
   ```
   Cleanup Applied:

   - Entries removed: [X]
   - Entries consolidated: [Y]
   - Each learning removed or consolidated, named: [list]
   - Notes moved to docs/claude-md-notes.md: [W]
   - Size: [before] bytes, now [after] bytes

   Backup preserved at: [path]

   To restore: cp [backup-path] CLAUDE.md
   ```

</apply-cleanup>

### Step 7: Auto Mode

<auto-cleanup>

**If `--auto` flag, apply recommended cleanup without confirmation.**

1. **Apply only conservative cleanup:**
   - Remove only clearly outdated entries
   - Consolidate exact duplicates
   - Move clear design notes, through Step 6 in its order
   - Skip ambiguous cases, ambiguous moves included

2. **Apply changes directly**

3. **Report:**
   ```
   Auto-cleanup applied:
   - Entries removed: [X]
   - Entries consolidated: [Y]
   - Each learning removed or consolidated, named: [list]
   - Notes moved to docs/claude-md-notes.md: [W]
   - Size: [before] bytes, now [after] bytes

   Backup at: [path]
   ```

</auto-cleanup>

---

## Expected Output

**Dry Run Mode:**
- Preview of proposed changes
- No files modified

**Interactive Mode:**
- Backup created
- User confirmation received
- CLAUDE.md updated, design notes moved to docs/claude-md-notes.md
- Summary of changes

**Auto Mode:**
- Backup created
- Conservative cleanup applied
- Summary of changes

---

## Error Handling

| Condition | Action |
|-----------|--------|
| CLAUDE.md missing | Report "Nothing to clean" and exit |
| Backup directory creation fails | Error and abort |
| Write fails | Report error, point to backup |
| Notes file cannot be written, a Step 6 check fails, or CLAUDE.md changed since the backup | Leave CLAUDE.md unchanged, report it and any notes already appended |
| Parse error in CLAUDE.md | Warn and skip affected section |

---

## Examples

### Example 1: Dry run

```
> /cleanup-project --dry-run

Analyzing CLAUDE.md...

Current state:
- Total lines: 150
- Learnings entries: 25

## Dry Run - Proposed Changes

### Entries to Remove (5)

1. "API requires pagination" - Superseded by entry from Jan 12
2. "Workaround for auth bug" - Bug fixed in v2.1
3. "Temp: Use mock service" - Mock service replaced

### Entries to Consolidate (2)

- "Use factory pattern" + "Factories for test data" -> "Use factory pattern for test data"

### Notes to Move to docs/claude-md-notes.md (1)

- Lines 40-62, "Billing design": pointer left in CLAUDE.md

---

Would reduce CLAUDE.md from 25 to 18 entries, and from 9120 to about 6500 bytes (an estimate).

To apply, run: /cleanup-project
```

### Example 2: Interactive cleanup

```
> /cleanup-project

Creating backup...
Backup created: .claude/backups/CLAUDE.md.backup.2024-01-15T10:30:00

Analyzing CLAUDE.md...

## Proposed Cleanup

Entries to remove: 5
Entries to consolidate: 2
Notes to move to docs/claude-md-notes.md: 1
Estimated reduction: 28%

Apply this cleanup?
> Yes, apply cleanup

Cleanup Applied:
- Entries removed: 5
- Entries consolidated: 2
- Each learning removed or consolidated, named: [one line each]
- Notes moved to docs/claude-md-notes.md: 1
- Size: 9120 bytes, now 6566 bytes

Backup preserved at: .claude/backups/CLAUDE.md.backup.2024-01-15T10:30:00
```

### Example 3: Auto cleanup

```
> /cleanup-project --auto

Creating backup...
Backup created: .claude/backups/CLAUDE.md.backup.2024-01-15T10:30:00

Auto-cleanup applied:
- Entries removed: 3 (exact duplicates and clearly outdated)
- Entries consolidated: 1
- Each learning removed or consolidated, named: [one line each]
- Notes moved to docs/claude-md-notes.md: 1
- Size: 9120 bytes, now 7304 bytes

Backup preserved at: .claude/backups/CLAUDE.md.backup.2024-01-15T10:30:00
```

---

## Notes

- Backup is ALWAYS created before any cleanup
- Dry run makes no changes to any files
- Auto mode is conservative to avoid removing valuable learnings
- Aggressive mode should be used sparingly
- Backups are kept indefinitely (user can clean up manually)
- This command only changes CLAUDE.md and docs/claude-md-notes.md, not constitution.md or stack.md

---

## Related Commands

- `/update-project`: Capture new learnings
- `/init-project`: Initial project setup
- `/fold-prompt`: Context optimization (different purpose)

---

*This command implements TRD tasks: TRD-C702 through TRD-C704*


---

## Output discipline (see `.claude/rules/command-status.md`)

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /cleanup-project ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /cleanup-project ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "cleanup-project" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`. The bracket-guard makes this a no-op when not configured.


---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner.
**Do NOT pause mid-flow to ask the user to confirm decisions, review artifacts, verify
checkpoints, or defer to stakeholders.** The user already authorized the run by invoking
the command; do not ask them to authorize it again, in pieces.

`AskUserQuestion` is permitted ONLY in these four cases:

1. **Genuine requirement ambiguity** — the PRD/TRD/stack.md is silent on a decision
   that MUST be made, AND no reasonable default exists from documented constraints.
   *Try a default first; ask only if none fits.*
2. **Missing information that cannot be derived** — a value not in the codebase, env,
   config, or anywhere derivable (a user-specific URL, API key not in env, etc.).
3. **Truly irreversible destructive operations** — `--reset-state` with progress,
   `git push --force`, deleting user-authored files. Routine state mutations do NOT
   qualify.
4. **STUCK conditions** — retry exhaustion after the documented mitigations have run.

Outside these four cases: **decide based on documented constraints, document the
rationale in the artifact, and proceed.** The user iterates via `/refine-prd`,
`/refine-trd`, or `/implement-trd --resume` — not via mid-loop confirmation prompts.

Forbidden patterns:
- "Should I proceed to phase N+1?" → no — emit PHASE banner, proceed.
- "Please review this artifact before I continue." → no — finish the artifact, emit
  COMMAND COMPLETE.
- "Multiple approaches possible; which do you prefer?" → pick the best fit, document
  why, mention alternatives in the artifact if useful.
- "Should I check with product/legal/stakeholders?" → no — decide based on documented
  goals; the user can correct via /refine-*.
- "Checkpoint reached. Continue?" → continue. Always.
- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- "Given the previous step went cleanly, do you want me to pause and review?" → self-defeating: you just acknowledged there's nothing to address. PROCEED.

### Autonomy is the default, not a mode

The COMMAND COMPLETE banner is the first and only return of control. A STUCK condition after
retry exhaustion is the one thing that stops a run early. Everything in the table above is
forbidden unconditionally — there is no flag that turns this on, and none that turns it off.
