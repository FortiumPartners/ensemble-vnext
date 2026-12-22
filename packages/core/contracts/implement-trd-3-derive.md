### 3.6 Dispatch the background success-definition derive pass (skipped only by `--no-verify`)

```
  DERIVE (Step 3.6, D5): right after the graph is built, before the phase
  loop, dispatch the success-definition derive pass in the background —
  Agent({subagent_type: "product-manager", run_in_background: true, ...}) — and continue
  with no wait to §3.6a (.claude/contracts/implement-trd-3-environment.md), then the phase loop
  (Step 4, .claude/contracts/implement-trd-4-phase-loop.md). Only when `--no-verify` is set is no
  derive agent dispatched and no .trd-state/<feature>/success-definition.md produced.
```

`--resume` composition with an EXPLICIT `--verify` (functional-verification TRD §3.7, D13): `--resume` alone -- without
an explicit `--verify` on the same command line -- keeps its existing meaning (resume the
implementation checkpoint) and runs the phase loop as usual; the default-on verification pass
still follows it at Step 8 unless `--no-verify` was also given. Only when `--verify` is passed
EXPLICITLY alongside `--resume`/`--continue`, AND `.trd-state/<feature>/verification-state.json`
exists with a non-terminal outcome, does the run skip the derive pass and the whole phase loop
and re-enter the verification loop directly at the iteration after the last completed one
(§3.6 step 0). This is the one gate the default flip does not touch: a bare
`/implement-trd --resume` must never take this branch merely because verification now runs by
default.

**Runs by default (VCON O6, supersedes D11's opt-in default). Skipped only when `--no-verify`
is set** — skip this step entirely, dispatch no derive agent, and produce no
`.trd-state/<feature>/success-definition.md` (functional-verification TRD AC-6, default
superseded).

**0. The `--resume` composition gate (functional-verification TRD §3.7, D13) — requires an EXPLICIT `--verify` flag; the
new default does NOT satisfy it.** This is the one gate the default flip must not touch: a
bare `/implement-trd --resume` — the commonest recovery command there is — must still run the
whole phase loop, not silently re-enter verification only because a stale non-terminal state
file happens to be on disk. The gate fires ONLY when `--verify` is passed EXPLICITLY on the
command line AND `--resume`/`--continue` is also set AND
`.trd-state/<feature>/verification-state.json` exists with a **non-terminal** outcome — that
is, its top-level `outcome` key is `null` (the run stopped mid-loop). When it fires, this run
re-enters the verification loop and nothing else: **skip this step entirely — dispatch no
derive agent — and skip §3.6a's environment preflight, the phase loop (Steps 4–6) and the
end-of-run review (Step 7)**, going straight to Step 8 (read
`.claude/contracts/implement-trd-8-verify-intro.md` and then `.claude/contracts/implement-trd-8-verify.md`
now, before anything else in that step), which reads that state file as its
`resume` argument. A definition already exists from the run that wrote the state file;
deriving a second one would overwrite it mid-loop. §3.6a never having run on this path is not
a gap left unaddressed: §8.2 checks for its recorded environment results and, finding none,
runs §3.6a's checks itself before §8.1a resolves criteria to lanes. Every other combination is
unaffected: an explicit `--verify` with no state file (or a terminal one) derives and runs the
phase loop as usual; `--resume` without an explicit `--verify` keeps its existing meaning
(resume the implementation checkpoint) and runs the phase loop as usual — the default-on
verification pass still follows it at Step 8 unless `--no-verify` was also given.

**Read `outcome` and nothing else to decide this.** A non-null `outcome` (`satisfied`,
`unbuilt`, `stalled`, `stuck`, `insufficient-coverage`, `must-pass-unproven`, `setup-failure`) means the loop finished and MUST NOT be
re-entered; a `null` one means it stopped mid-loop and should be. A state file with no
`outcome` key at all is a file written by a Judge that did not follow its instructions — treat
it as terminal (do not resume) and say so in the banner, because the alternative reading
resumes forever.

Do NOT try to infer terminality from `criteria` instead: `unbuilt` and `stalled` runs both
finish with `not_met` criteria still on the books at an iteration below the cap, so any
"there are still open gaps, therefore resumable" rule misreads both as resumable and re-enters
a loop that already gave its final answer.

**1. Resolve the PRD path**, in order. **First, a spec source** (plan-from-spec): when the TRD
header has a `**Source spec**: <path> § <section>` line, the criteria are already written down
verbatim in that spec, so none are derived. Check with
`node .claude/lib/spec-scope.js source --file <TRD>` (exit 0 → spec source; exit 1 → no such
line, continue below). Write the definition with the library and **skip step 2 and step 3's
dispatch entirely** (no agent):

```
node .claude/lib/spec-scope.js criteria --spec <spec> --section <section> --ids <ids> \
     --feature <feature> --trd <TRD> --out .trd-state/<feature>/success-definition.md
```

`--trd <TRD>` copies each must-pass objective's id into its criterion's `Must pass` cell (the
criterion ids equal the objective ids on this path). `<ids>` are the ids in the TRD's Objectives table, plus every id the sweep file lists when
`docs/plan/<feature>.sweep.md` exists (read them with `spec-scope.js extract --file <that
file>`). The swept criteria belong in the core's definition: the evidence checker reuses the
artifact `/verify-build` recorded for each one (§8.3's existing `liveEvidence` read) while the
files its fix changed are byte-identical, and re-proves it if the core touched them. Guards are
added by the library. Record `source_kind: "spec"`, `prd_resolved: true` and `prd_path` as the
TRD path plus the section name (report header only), then persist as below. This applies **only**
to a TRD with the `**Source spec**:` header; every other TRD resolves as follows.

1. Read the TRD's `**Source PRD**:` header (the line parsed in Step 1). Its on-disk form is
   not uniform — handle all of these:
   - a bare backticked path: `` **Source PRD**: `docs/PRD/<feature>.md` ``
   - a markdown link: `**Source PRD**: [docs/PRD/<feature>.md](docs/PRD/<feature>.md)`
   - a backticked link: `` **Source PRD**: [`docs/PRD/<feature>.md`](docs/PRD/<feature>.md) ``
   - the literal `**Source PRD**: None — <reason>` — this resolves to **no PRD**, not to a
     file literally named `None`.
   - no header at all — treat as **no PRD** and fall through to step 2.
2. If step 1 yields no PRD, fall back to `.trd-state/current.json`'s `prd` field (written by
   Step 1.3a). This file is gitignored — present in-session, absent on a fresh clone — so its
   absence is a normal fallback miss, not an error.
3. If neither resolves to an existing file path there is **no PRD** — but that is no longer
   the end of it. Fall through to the TRD's own sections, in order:

   a. **`## Reproduction`** (a defect): extract the section text — steps, actual, expected.
      Source kind `reproduction`.
   b. **`## Intended Change`** (a small change decided in conversation): extract the section
      text. Source kind `intended-change`.
   c. **`## Behaviour Preserved`** (a refactor): extract the section text — the test command
      that passed before, and the public surface that must not move. Source kind
      `behaviour-preserved`. The criterion a refactor yields is *"the named tests still pass
      and the named surface is unchanged"*, which is a real, checkable statement even though
      nothing about the system's behaviour was meant to change.

   **Extract the SECTION TEXT. Never pass the TRD path.** The dispatch below is required to
   carry the source and the objectives block (step 2a, id and text only) and nothing else —
   no TRD path, no TRD excerpt, no task list (FR-1, AC-1, D5, D3 of the must-pass TRD), and that
   isolation is what stops the deriver writing criteria the plan satisfies by construction. A reproduction and a recorded decision are statements of *outcome* and are
   legitimate sources; the TRD file containing them also contains the *plan*, and handing that
   over would make verification circular. Passing the extracted section honours D5 exactly.

4. If none of the three resolves, no success definition can be derived: record
   `not run: no success definition derivable` for Step 8 to report later
   (functional-verification TRD §3.1, §3.7) and skip the rest of this step — dispatch nothing.

**Record which source won.** Write `functional_verification` with `source_kind`
(`prd` | `spec` | `reproduction` | `intended-change` | `behaviour-preserved` | `none`) alongside the existing keys. `prd_path`
keeps its meaning when `source_kind` is `prd`; for the three section kinds it holds the TRD path
plus the section name (for the report header only — Step 8 renders it, nothing resolves it).
`prd_resolved` stays for compatibility and means "a source resolved", true for all four.

   **Persist it — this is the only place the fact exists.** Step 8 runs hundreds of tool
   calls later, possibly after a compaction; in-context memory does not survive that (the
   same reasoning `.claude/rules/async-discipline.md`'s dispatch ledger exists for). Record
   the fact in `implement.json` (Step 6's state file) so Step 8 reads it back rather than
   inferring it from an absent `success-definition.md` — that absence is a **different,
   distinct** outcome (`not run: no definition produced`, when the PRD resolved but the
   background derive agent died) that must not be conflated with this one.

   **Set it on the in-memory state object first, then persist — in that order, and never as
   a bare `writeFileSync` to disk.** Two facts about this step's position in the run make the
   obvious "read the file, add the key, write it back" wrong in both directions:

   - On a fresh run, `.trd-state/<feature>/implement.json` holds only Step 1.0's start file: every
     task `pending`, and at most a `functional_verification` a run-limit stub left there. A bare `readFileSync` and write-back
     is still wrong here: the file may be absent (Step 1.0 reported an `error` or `closed`).
   - Even where the file does exist (a `--resume`), Step 4.1 writes the **whole** in-memory
     `state` object through `implement-state.save()`. A key that exists only on disk is
     clobbered by that first phase write (the one exception is `functional_verification.runs`,
     which `implement-state.save()` merges back from disk), hundreds of tool calls before Step 8 reads it —
     silently, and precisely into the `prd_resolved`-absent case Step 8 treats as "the PRD
     resolved". That turns `not run: no success definition derivable` into `not run: no definition produced`,
     which is the exact conflation this field exists to prevent (TR3).

   So mutate the state object the command is already carrying:

   ```javascript
   // PRD unresolvable:
   state.functional_verification = { ...state.functional_verification, prd_resolved: false, prd_path: null, derive_dispatched: false };
   // PRD resolved (set before the step-2 dispatch below):
   state.functional_verification = { ...state.functional_verification, prd_resolved: true, prd_path: "<resolved PRD path>", derive_dispatched: false };
   ```

   In the same mutation, set `state.run_started_at` to the current time (ISO 8601). It marks
   when THIS `/implement-trd` run began: Step 9's `read-outcome` treats any
   `verification-state.json` older than it as an earlier run's, so a run that builds nothing new
   and then skips the loop can never close on the previous run's `satisfied`.

   then persist it with the only sanctioned writer, which needs no prior file to exist:

   ```bash
   node -e '
     const { save } = require("./.claude/lib/implement-state");
     save(process.argv[1], JSON.parse(process.argv[2]));
   ' ".trd-state/<feature>/implement.json" "<the full state object as JSON>"
   ```

   Because the key now lives on the in-memory object, every later `save()` — Step 4.1's and
   every checkpoint's — carries it forward instead of dropping it. The spread keeps whatever
   `functional_verification` already holds (the run count in `runs` above all), so a re-run
   or a `--reconcile` never resets it.

**1b. Check the run limit before spending a derive agent** (cap-verification-runs-per-feature
D7). Skipped under `--chained` (§3.7: a caller's re-build is not a counted run; `--no-verify`
already skips this whole step):

```bash
node .claude/lib/verification-runs.js check --state-dir .trd-state/<feature>
```

It prints `{"count","limit","allowed","continuing","runs"}`. Copy the printed `runs` into
`state.functional_verification.runs` before the next `save()` (the merge in `save()` is only the
backstop). `allowed: false` means this feature has already had `limit` verification runs: a
refused run spends no derive agent, so skip steps 2 and 2a below and go on to §3.6a (read
`.claude/contracts/implement-trd-3-environment.md` now, before anything else in that step) and then the
phase loop (Step 4, `.claude/contracts/implement-trd-4-phase-loop.md`);
Step 8 re-runs this check and ends the verification as `not run: verification run limit
reached`. Exit code 2 means `ensemble.verificationRunLimit` is invalid: end `COMMAND STUCK`
with the printed `error` as the Reason.

**2. Dispatch the derive pass in the background** with
`Agent(subagent_type=..., prompt="…")`. **The source goes by file path, always, never pasted**
(whatever its size: the prompt names the contract files by path and carries none of their text, and one mode is the testable one).
A section source (`reproduction` / `intended-change` / `behaviour-preserved`) is written first to
`.trd-state/<feature>/derive-source.md` — the extracted section only, never the TRD — and that
path is passed; a PRD source is passed by the PRD's own path:

```
Agent(subagent_type="product-manager", run_in_background: true,
      prompt="Read .claude/contracts/functional-verification.md, then its role files for the deriver, .claude/contracts/functional-verification-derive.md and .claude/contracts/functional-verification-evidence.md + <source file path: .trd-state/<feature>/derive-source.md, or the PRD's path> + <objectives block from step 2a: id and text only> + <output path .trd-state/<feature>/success-definition.md>")
```

**Record that the dispatch happened**, straight after the `Agent` call, the same way the source
kind is recorded (in memory first, then `save()`, as above):
`state.functional_verification = { ...state.functional_verification, derive_dispatched: true };`.
§8.1 reads it to say whether a missing definition was never asked for or was asked for and not
written. A run that skipped the dispatch (the run-limit refusal in step 1b, an unresolved
source) leaves it `false`, as step 1 reset it: the spread would otherwise carry an earlier run's
`true` forward.

**2a. The objectives.** Read them with the library, never by parsing the table in
prose:

```
node .claude/lib/spec-scope.js objectives --trd <TRD>      # → [{id, text, mustPass[, invalidValue]}]
```

The block depends on `source_kind`. Pass each entry as its `id` and `text` and nothing else.

- `reproduction`, `intended-change`, `behaviour-preserved`: every row, in two lists labelled
  `Must-pass objectives` (`mustPass: true`) and `Other objectives` (the rest).
- `prd`: only the `Must-pass objectives` list (`mustPass: true`).

An empty list is passed as an empty block, so a TRD with no `## Objectives` table passes empty
blocks. A sweep file has no Objectives and declares none (D19): skip this call for it.

`<source file path>` is whatever step 1 resolved: the **PRD path** for `source_kind: prd`, or the
**path of `derive-source.md`** (holding the extracted section text) for `reproduction` /
`intended-change` / `behaviour-preserved`.

The prompt carries the source path, the objectives block from step 2a (id and text only) and the
output path, and **nothing else** — no TRD path, no TRD excerpt, no task list
(functional-verification TRD FR-1, AC-1, D5). The objectives are outcome statements, not plan. On a
section source an objective is a citable source, and each one gets a criterion or an untestable
note; on a PRD source the must-pass objectives only fill each criterion's `Must pass` cell, never
as a citable source, and one the PRD does not support is left uncovered rather than invented
(must-pass TRD D3). Nor does the prompt name a value for the definition's `**Source**` header:
on a section source the deriver writes the section label alone (`§Reproduction`, `§Intended
Change`, `§Behaviour Preserved`), as the contract says, and the TRD path stays in `prd_path`,
which the report header reads. `product-manager` is
already on `constitution.md`'s 13-agent roster and its frontmatter already declares
`background: true`; this step adds no agent, no roster edit, and no change to
`product-manager.md` — the contract files the prompt names are the entire instruction set.

**3. Do not wait.** This is a fire-and-forget dispatch: the command continues straight to
§3.6a (read `.claude/contracts/implement-trd-3-environment.md` now, before anything else in that step) and
then the phase loop (Step 4, `.claude/contracts/implement-trd-4-phase-loop.md`) in the same turn. Nothing here blocks on the derive agent, and nothing here
reads its output — that happens at Step 8, hundreds of tool calls later, which reads
whatever `success-definition.md` contains (or reports `not run: no definition produced` if
the agent never wrote one).

---

