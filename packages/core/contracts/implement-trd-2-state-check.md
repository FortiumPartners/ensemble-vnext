### 2.3 State Validation

On every start, once this file and the schema (`.claude/contracts/implement-trd-6-state.md`) have
both been Read, load the state file, then validate what it holds. This load is the check's own first
action: a copy printed earlier in the run does not stand in for it.

```bash
node -e '
  const { load } = require("./.claude/lib/implement-state");
  console.log(JSON.stringify(load(process.argv[1]), null, 2));
' ".trd-state/<feature>/implement.json"
```

Validate:

1. **JSON Structure:** `implement-state.load()` throws on unreadable/malformed JSON — catch
   and treat as corrupted.
2. **Required Fields:** version, trd_file, trd_hash, phase_cursor, tasks
3. **Task ID Match:** Compare TRD task IDs (from Step 3's parse) vs state file. Report mismatches.
4. **Commit Verification:** Check task commits exist in git history.

**A file with every task `pending` and no checkpoint is a fresh run.** It is the start file
Step 1.0 wrote, not progress: treat the run as fresh and let Step 3.6 and Step 4.1 carry on from it
(`.claude/contracts/implement-trd-3-derive.md` and `.claude/contracts/implement-trd-4-phase-loop.md`,
each read when its step starts).

**A stub is not corruption.** `verification-runs.js` (the per-feature run limit) writes
`implement.json` holding only `functional_verification` when `/verify-build` counted a run on a
feature that has none yet. A file with `functional_verification` and no `tasks` is that stub:
start a fresh state from it (keep its `functional_verification.runs`), do not treat it as
corrupted, do not reconstruct from git and do not offer `--reset-state` for it (Error Handling's
"State file corrupted" row is for a file that is unreadable or fails the checks above).

### 2.4 State Repair (Git Reconstruction)

If validation fails, attempt automatic reconstruction:

```bash
git log --oneline --grep="TRD-" -- .
```

Parse commit messages for patterns:
- `feat(TRD-XXX):` -> task completed
- `fix(TRD-XXX):` -> task completed
- `chore(phase N):` -> phase checkpoint

**Reconstruction Limitations:**
- Requires commit messages follow `<type>(TRD-XXX): description` format
- Squashed/rebased commits may lose individual task tracking
- Multiple commits per task: only LAST commit recorded
- Unmatched tasks default to `status: "pending"`

**User Options:**
1. "accept" - Accept partial reconstruction
2. "checkpoint" - Reset to last valid checkpoint
3. "fresh" - Start completely fresh

---

