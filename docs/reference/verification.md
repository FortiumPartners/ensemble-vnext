# Functional verification — what happens, step by step

One question, followed through the code: **does the delivered software do what was asked
for, shown with evidence on disk?** For *why* it works this way, read
[CONCEPTS.md §8](../guides/CONCEPTS.md) and [PROCESS.md §3](../guides/PROCESS.md#3-verification);
for the rest of `/implement-trd`, [implement-trd.md](implement-trd.md); for the agents,
[agents.md](agents.md).

**Kind of step**, marked throughout:

| Mark | Means |
|---|---|
| **code** | A script or lib function decides it the same way every time |
| **model** | An agent's judgement |
| **you** | The owner decides |

Every step names where it lives, as `file` + section or function. Command files are under
`packages/core/commands/`, libs under `packages/core/lib/`, the loop script is
`packages/core/workflows/verify-functional.js` (called "the workflow" below), and its binding
agent instructions are `packages/core/contracts/functional-verification.md` ("the contract", the core every role reads first) plus the role files its `## Role files` table lists (`-derive`, `-evidence`, `-exercise`, `-debug`). The workflow hands each agent those file paths and never pastes their text.
`<f>` in a path is the feature slug (the TRD's basename).

`/verify-build` is a core file plus step files, as `/implement-trd` is
([implement-trd.md](implement-trd.md), "The command's files"). The step files are
`packages/core/contracts/verify-build-*.md`, and a project runs its copies in
`.claude/contracts/verify-build-*.md`. **The index is the only list of the step files**: the table
under `## Step files` in `verify-build.md`, whose rows name the sections each file holds and when
to read it; a `Step` or section cited below is found the same way. **The re-read rule:** after a
compaction only the core comes back, so before acting the lead finds the current step with the
core's "Finding the current step after a compaction", re-reads the files this run's flags and
inputs pulled in, and re-reads the current step's files. A missing step file stops the run as
STUCK; `/rebase-project` restores it. Retired history is in
[`docs/rules-history/verify-build.md`](../rules-history/verify-build.md). The split changed no
behaviour.

---

## 1. Where verification runs from

| Entry point | When | What it adds | Source |
|---|---|---|---|
| `/implement-trd` Step 8 | Every build, unless `--no-verify` | Derive runs in the background at the start; the loop runs once, after the end-of-run review and the code audit. A `satisfied` outcome is what lets the held-back close happen | `implement-trd.md` §3.6, Step 8 |
| `/verify-build [--resume]` | Built with `--no-verify`, loop was interrupted (`--resume` continues it when its state file says `outcome: null`), or you changed something by hand | Derives the definition in the foreground if it is missing | `contracts/verify-build-1-resolve.md` to `verify-build-5-report.md` (Steps 1–5), `verify-build-fix-flags.md` "`--resume`" |
| `/verify-build` with a fresh plan | After a run ended short and `/refine-verification` wrote a plan | Rounds of build-then-verify, unattended (the default whenever an unspent plan exists) | `contracts/verify-build-fix-loop.md` "The fix loop" |
| `/verify-build docs/plan/<slug>.sweep.md [--chained]` | `/plan` split a finished spec into a sweep list and a core TRD; the sweep's fixes are checked before the core is built | Verifies the sweep file's criteria verbatim: no derive step, one iteration, no fix loop. `--chained` is used only by `/plan --implement` | `contracts/verify-build-1-resolve.md` Step 1, `verify-build-3-derive.md` 3a "A sweep file", `verify-build-chained.md` "`--chained`" |
| `/refine-verification [--auto]` | After a run ended `stalled` / `stuck` / `unbuilt` / `insufficient-coverage` / `must-pass-unproven`. After `setup-failure` the readouts route you to fixing the environment, then `/verify-build`; `/refine-verification` still reads that report correctly if you run it | Agrees the recovery plan the next `/verify-build` round runs — interactively, or `--auto` for an unattended answer | `refine-verification.md` |
| `verification-setup` skill | New project, or a readout names a missing section | Interviews you and writes `.claude/rules/verification.md` | `packages/skills/verification-setup/SKILL.md` |

Both commands dispatch the **same** workflow with the same 28 arguments
(`implement-trd.md` §8.3, `contracts/verify-build-4-dispatch.md` §4).

### `/verify-build` flags

| Flag | Effect |
|---|---|
| *(none)* | TRD from the argument or `current.json`'s `trd`. With an unspent `verification-plan.md` (written after the last report), runs the fix loop (§12); with none, one verify pass |
| `--no-fix` | Report-only: one verify pass even with a plan on disk |
| `--fix <plan-path>` | Names a different plan, used whatever its timestamp (DECISIONS says an older plan was applied on request). `--fix` never disables anything |
| `--resume` | Continues an interrupted loop (state `outcome: null`); builds nothing and ignores any plan. `--resume` together with an explicit `--fix` is refused before step 1 |
| `--cap N` | Inner iteration cap, default 3; a total budget across every resume of one run. It is not the per-feature run limit (below) |
| `--chained` | Callers only, honoured only for a sweep file: ends with `[STATUS: /verify-build] RETURN → <outcome>, <met> of <total> met` instead of a readout and banner, and runs no `notify-complete.sh`. On any other input it is stripped and ignored |

A plan is **used once**: it counts only while its `**Written**` time is later than the last
`verification-report.md`, so a plain `/verify-build` after a fix run reads it as spent.

### The per-feature run limit

A feature gets a limited number of counted verification runs, set by `ensemble.verificationRunLimit`
in `.claude/settings.json`: any integer of at least 1, shipped default 2. An absent or `null` value
means 2; any other value (0, -1, "2", 2.5) or an unreadable settings file stops the command with
`COMMAND STUCK` naming the setting. This is a different cap from `--cap N`, which bounds the
iterations inside one run. **Code** counts, compares and refuses (`.claude/lib/verification-runs.js`,
verbs `check`, `start`, `finish`, `request`, `record-ruling`); the ruling is the product PM's, who may
escalate to the owner.

- **What counts as a run.** The first dispatch of the verification workflow over a feature's own
  definition, by `/implement-trd` or `/verify-build`. A `--resume` of an interrupted run is the same
  run. A run that ended `setup-failure` counts. A run whose rerun scope is `targeted` (open
  criteria plus those the change can reach) is recorded with scope `targeted` and counts. Not
  counted: a custody re-proof (`--criteria`, its one retry included), a sweep file, and rerun
  scope `none`. Runs made before the feature shipped this limit are not counted.
- **`--reset-state`** clears the count, because it deletes `implement.json` where the runs are kept.
- **At the limit.** `check` and `start` answer `allowed: false` (exit 0, nothing written) and the
  command writes `.trd-state/<f>/ruling-request.md` instead of starting a run or a plan. The same file
  is written when a run that reaches the limit ends short of `satisfied` (`rulingDue`). It lists the
  runs, what is still open and three outcomes. **Ship** ships everything open as it is; **fix one
  named thing** builds that criterion; **drop** removes what is open from the feature. Whatever is
  shipped or dropped is filed as a defect issue. A person records the choice with `record-ruling`;
  the framework never does.

## 2. Files

| File | Written by | Read by | Holds |
|---|---|---|---|
| `.claude/rules/verification.md` | you, via `verification-setup` | preflight §3.6a, lanes §8.1a, every loop agent (its path is passed in `stackHintPaths`), `/plan`'s Step 7 (via `check-never-unattended`) | Environments and permissions (§1), how many of each resource may exist (§1a), refresh/deploy commands (§2), where credentials live (§3), tooling (§4), known gaps (§5), coverage floor (§5a), never-unattended paths (§5b) |
| `.trd-state/<f>/success-definition.md` | `product-manager` (derived rows); the command (check rows) | the command at §8.1, which parses it into `criteria` | The criteria table |
| `.trd-state/<f>/evidence/` | exercisers | the checker, the Judge | Screenshots, transcripts, row tables |
| `.trd-state/<f>/evidence/live-manifest.jsonl` | `[LIVE]` tasks, via `live-evidence.js record`; a satisfied sweep run, for the core feature | `live-evidence.js read` (into the `liveEvidence` argument); `check-evidence --state-dir` | One row per captured artifact: task, artifact, what it shows, environment, and the sha256 of every source file it exercises (`covers`) |
| `.trd-state/<f>/setup-decide-<n>[-refresh].json` | the setup agent | `decide-setup` | Facts gathered about each environment before Exercise in iteration n |
| `.trd-state/<slug>-sweep/` | `/verify-build` on a sweep file | `/plan`'s sweep chain | The same state, report and evidence files, kept apart from the core feature's; plus `sweep-result.json` (criterion → files its fix changed), written by `/sweep` |
| `.trd-state/<f>/verification-state.json` | the Judge, every iteration | `--resume`, the fix loop, `recommend-coverage-floor` | Per-criterion verdicts, `outcome` |
| `.trd-state/<f>/verification-report.md` | the Judge on exit (via `render-report`); the fix loop appends `## Fix run` | you | The report |
| `.trd-state/<f>/judge-{claims,decide,report-input,state}-<n>.json` | the Judge | the checker CLI; `implement-state.save()` for the state payload | Payload files, one set per iteration n (keeps free text off the shell command line) |
| `.trd-state/<f>/verification-artifacts/<skill>/` | Judge (`verdicts.json`), Render agent (`index.html`, `img/`) | you, as a published page | One page per selected check |
| `.claude/verification-notes.md` | exercisers | Exercise and Debug agents, by path (`notesPath`); the Judge is never given it | What past runs learned about running this project; each line marked `[ran]` / `[read]` / `[inferred]` |
| `.trd-state/<f>/verification-plan.md` | `/refine-verification`, on your yes (or an agent's, under `--auto`) | `/verify-build` | Blockers, slices, rulings, stop rule |
| `.trd-state/<f>/ruling-request.md` | `verification-runs.js request`, through `/verify-build`, `/implement-trd` or `/refine-verification` at the run limit | the product PM (and the owner) | The runs, what is still open and the three outcomes ship, fix one named thing, drop |
| `.trd-state/<f>/implement.json` `functional_verification.runs` | `verification-runs.js` (`start`, `finish`) | `verification-runs.js` | One entry per counted run: command, scope, start, outcome; the count is its length |
| `.trd-state/<f>/artifacts.json` | the command | the command | Published page URLs, so a re-run updates the same link |

---

## 3. Before the loop: the environment preflight

`implement-trd.md` §3.6a (reused by `contracts/verify-build-2-preflight-inputs.md` Step 2). It runs **before** the phase
loop and classifies **policy only**: may each declared environment be exercised, and does it
have what it needs. Whether anything is actually up is the loop's setup check (§7a), run
before every attempt. The preflight never asks a question and never stops the run.

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | Check whether `verification.md` was ever filled in: compare it to the shipped template and to the SHA-256 of three older templates; list missing sections | code | `functional-verification.js` `check-verification-unfilled` → `isVerificationUnfilled()`, `missingVerificationSections()` |
| 2 | Report the file's shape: never filled / unfilled older template / filled but older shape missing *these* sections / fine. Each names `/verification-setup` | code + model | §3.6a report list |
| 3 | For each environment in §1, classify from the policy the file states: **usable**, **unusable** (marked `must not be touched`, tooling absent, or listed in §5), or **needs-owner** (something only you can supply, such as an expired credential or a deploy approval). Nothing is probed: whether a stack is running is the loop's setup check, not this step | model | §3.6a |
| 4 | Record each `needs-owner` environment with its need and its default (its criteria resolve `not verifiable`). No question is asked and nothing stops; ISSUES names it | model | §3.6a |
| 5 | Read the TRD's optional `## Verification Environment` section — three bold lines, `**Environment**:`, `**Refresh**:`, `**Cannot be checked there**:`. An environment `verification.md` declares becomes the run's `target` (`source: "trd"`); one it does not declare is unauthorized, so the target is null and ISSUES says so. A `Refresh` line that differs from `verification.md` §2 loses to §2 (a DECISIONS line). `Cannot be checked there` items are read like §5 entries. No section is valid: the target is null and DECISIONS says the environment was chosen without a plan-time record | model | §3.6a |
| 6 | Save `target` and `environments` to `implement.json` → `functional_verification` | code | `implement-state.save()` |

In the fix loop and under `/verify-build --chained` the need is also recorded as a discovery
against `verification.md` (`kind: 'gap'`, `blocksFeature: false`), which you answer at the next
`/refine-verification`, never mid-run (`contracts/verify-build-2-preflight-inputs.md` Step 2). Under
`/implement-trd --chained` the preflight is skipped entirely (`implement-trd.md` §3.7).

## 4. The success definition: what gets checked

### Who writes it, from what

The success definition is a table of criteria, each one observable outcome the delivered
software must show. A **`product-manager`** agent writes it, pointed at the derive contract file (`functional-verification-derive.md`), **the source, and nothing
else** — no TRD path, no task list. If it could see the plan it would write criteria the plan
satisfies by construction, and verification would only confirm the plan was followed. The one
exception is the TRD's `## Objectives` rows, as id and text only: on a `prd` source the must-pass
ones, used only to fill `Must pass`; on a section source (`reproduction`, `intended-change`,
`behaviour-preserved`) every one, in two lists, must-pass and other. There each objective ends
with a criterion or a `- O3: <why>` bullet under `## Untestable objectives` in the definition,
and both commands' readouts name those bullets.

| Source kind | Resolved from, in this order | Passed to the agent as |
|---|---|---|
| `prd` | TRD's `**Source PRD**:` header, else `current.json`'s `prd` | the PRD path |
| `reproduction` | TRD `## Reproduction` (a defect) | extracted section text |
| `intended-change` | TRD `## Intended Change` (a small change) | extracted section text |
| `behaviour-preserved` | TRD `## Behaviour Preserved` (a refactor) | extracted section text |
| none | nothing resolved | no agent; outcome `not run: no success definition derivable` |

Source: `implement-trd.md` §3.6 step 1 (the lookup order is **code**; the agent is **model**).
`/implement-trd` dispatches it in the background and carries on into the phase loop;
`/verify-build` Step 3a waits for it. The winning source is saved to `implement.json` →
`functional_verification.source_kind` / `prd_path` for Step 8 to read back.

### The table it writes

`functional-verification-derive.md`, "Deriving the success definition":

| Column | Content | Parsed as |
|---|---|---|
| ID | `FS-<n>` for derived rows | `id` |
| Functional statement | One observable outcome | `statement` |
| Cites | A line or section of the source; on a section source also an objective id, for an objective the section does not restate; or `domain-derived: <reasoning>`. A row that can do none of these is dropped, not invented | `cites` |
| Evidence that would prove it | The artifact to aim for. Where the statement claims a match (to a design, a spec), the artifact must be paired against that thing | `evidence` |
| Derivation | `[read]`, `domain-derived`, or `check:<skill>` for check rows | `derivation` |
| Tier 1 | `locator` (default; blank reads as this) or `judge-only — <why no text assertion is possible>` | `tier1` |
| Parts | A count, only when the statement itself names one ("each of the 32 frames"). Blank never means 1. Nothing downstream reads it yet | not parsed |
| Must pass | The id or ids of the TRD `## Objectives` rows (the ones marked `yes` in that table's own `Must pass` column) this criterion proves, e.g. `O3` or `O3, O4`. Blank, or an absent column, means ordinary. The deriver marks it (**model**); on the spec path `spec-scope.js criteria --trd` copies it (**code**); a sweep file's column stays blank. `must-pass-coverage` reads it by header name (**code**) | by `must-pass-coverage`, not by the criteria parser |
| Board class | Optional, only on `verify-design-comparison` rows built from a design map: `core` (the default-state frame of a Core board), `evidence-only` (every other frame) or blank (ordinary: a handoff with no map, and every other row). `design-criteria.js comparison-rows` decides it (**code**, [design.md](design.md)); nothing else writes it. Read by header name by `must-pass-coverage` (**code**), which normalises case and `**`/backticks; any other value is ordinary and reported. A `core` row is must-pass without naming an objective, so it is never uncovered and needs no `Must pass` cell. An `evidence-only` row is shown for review and never blocks (§9). An `evidence-only` row whose `Must pass` cell names a declared must-pass objective stays must-pass and is reported | by `must-pass-coverage`, not by the criteria parser |

**Tier 1** is the deterministic evidence check that runs before any agent reads the evidence
(§8). Which kind a row gets is decided when the definition is written, never by the exerciser: `judge-only` is
for evidence that can only be pictorial, where a text search has nothing to find. **Zero rows is
a real outcome**: the file says why, and the loop runs one Judge call and exits `satisfied`. A
**missing** file at Step 8 means the background agent died: `not run: no definition produced`.

---

## 5. Which check skills join: the TRD's `## Verification Artifacts`

The four `check`-role skills in `packages/skills/framework-skills.txt` add rows of their own
(the four `support` rows — `verification-setup`, `design-setup`, `designing-on-canvas`,
`design-grounding` — are shipped but never selectable). Every TRD's `## Verification Artifacts` section
lists selected skills with their inputs, plus `Omitted: <skill> — <reason>` lines or one
`None apply — <reason>` line (`trd-authoring.md` "Section 9a").

```mermaid
flowchart TD
    A["Each check-role skill in framework-skills.txt"] --> B{"A row in the TRD's Verification Artifacts names it?"}
    B -- yes --> SEL["Selected"]
    B -- no --> C{"An Omitted or None apply line covers it?"}
    C -- yes --> OUT["Left out, the stated reason is honoured"]
    C -- no --> D{"Its When it applies trigger is met by the PRD's own inputs?"}
    D -- yes --> SEL2["Selected, with a DECISIONS line naming the trigger"]
    D -- no --> OUT2["Not selected"]
    FIX["fix loop only: plan's Extra checks rows naming a check skill"] --> SEL
    SEL --> E{"Inputs resolve? frames dir, journeys, data views"}
    SEL2 --> E
    E -- yes --> ROWS["Build rows per the skill's Criteria section, replace old check rows in success-definition.md"]
    E -- no --> ISS["No rows for that check, one ISSUES line, run continues"]
    ROWS --> TXT["checks: SKILL.md text per skill, checkComments from each published page"]
```

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | Read the TRD's last `## Verification Artifacts` heading outside a code fence, and the PRD (or the source section) | code | `implement-trd.md` §8.1b step 1 |
| 2 | Select each check as in the diagram. An `Omitted:` reason wins unconditionally | model | §8.1b step 2 |
| 3 | For each selected check, follow its **Criteria** section: list the frames, read the journeys, read the data views | model | §8.1b step 3 |
| 4 | Re-read `success-definition.md`, keep every derived row verbatim, **replace** all `check:` rows with the fresh set, add `Tier 1`/`Parts` columns if missing, set `**Check criteria**: <n>` | model | §8.1b step 4 |
| 5 | `checks[<skill>]` = the skill's SKILL.md text. Read open comment threads on each check's published page (`ArtifactComments`), mapping a thread to a criterion when it names the card's ID label. Failure = `[]`, never STUCK | model | §8.1b step 5 |
| 6 | Drop `check:` entries §8.1 already parsed, then append the new ones (else each counts twice) | model | §8.1b step 6 |

A selected `verify-design-comparison` whose design folder holds a `design-map.json` does not have its rows written from the skill's Criteria section at step 3: `/implement-trd` and `/verify-build` run `design-criteria.js comparison-rows --dir docs/ui/<slug>` and use its rows (**code**), then read the classes back with `must-pass-coverage` and check that the sets agree (§8.1b steps 7 and 8). A design with no map keeps the model-written rows, `Board class` blank.

Check rows follow the ordinary rules with three exceptions (`functional-verification-evidence.md`, "Check criteria"): the
deriver never writes one; `Cites` names the design input rather than a source line; and **a
check row never resolves `unbuilt`** — a missing screen is `not_met` with reason
`not built: <what>`, so one absent frame does not stop the other thirty from being judged.

---

## 6. From criteria to environments and lanes

`implement-trd.md` §8.1a (and `contracts/verify-build-3-checks-lanes.md` §3c). It runs once every criterion exists, and
it is the only reader of `verification.md` §1a/§2/§5a — the workflow has no filesystem. A
**lane** is a group of criteria that need the same resource, with a limit on how many
exercisers may use it at once; a **slice** is the share of a lane one exerciser walks.

| # | Step | Kind |
|---|---|---|
| 1 | Per criterion: **exercisable** (its environment came back `usable` at §3.6a) or **not verifiable here** (`unusable`, `needs-owner`, covered by no listed environment, or named in §5). Record which environment each landed on. No question is asked here | model |
| 2 | Per resource in §1a: count `N > 1` → a **pool** lane, `concurrency: N`, create command copied from the row (blank cell = may not create). Count `1` → a **queue**, concurrency 1, never created. Count `0` or `must not be touched` → no lane; its criteria are not verifiable | model, applying fixed rules |
| 3 | An environment in §1 with no §1a row counts as a queue of 1. Silence is never a pool | model, fixed rule |
| 4 | Criteria that need two singular resources together share one lane. Criteria that need no environment (evidence already on disk) join a **remainder lane**, `resource: null`, concurrency = its own criterion count | model, fixed rule |
| 5 | `refreshCommand` and `fullRunCommand`: one string each for the whole run, from §2 for the environment in use; if several, the one marked "prefer this" in §1, else the first listed. A `must not be touched` environment contributes neither | model |
| 6 | Coverage floor: `read-coverage-floor` parses `Coverage floor: 60%` → `0.6`, `none` → `null`. An unparseable line → `null` plus an ISSUES line, never STUCK | code: `readCoverageFloor()` |
| 7 | `setupTargets`: one entry per environment at least one exercisable criterion landed on — `{environment, url, ports, identity, refreshable, criteria}`, read from `verification.md` §1/§2, then `.claude/verification-notes.md`, then the TRD's `## Verification Environment`. `identity` is the command you stated that prints the commit the running build was made from, copied verbatim, never inferred; `""` when none. At most one entry is `refreshable` (the one `refreshCommand` came from). No exercisable criteria → `[]`, and no setup check runs. DECISIONS states what was read for each target | model |

With no usable lane at all, the workflow defaults to one lane of concurrency 1.

**Inside the workflow, slicing is arithmetic** (`verify-functional.js`, the Exercise block):
each lane's still-open criteria are split into
`1` slice if concurrency is 1, else `min(ceil(open / 8), concurrency)` contiguous slices.
All slices run in parallel, in batches of at most 20 (the platform's concurrent-subagent
limit); a slice past 20 waits for the next batch, never dropped. An open criterion in no lane
gets a synthesised claim, "no exercise lane", so the Judge still rules on it.

**The freshness floor** `since` is `max(HEAD commit time, now)`, taken at the moment of
dispatch (`implement-trd.md` §8.3). HEAD alone would let a prior run's leftover evidence pass
on a `--resume`, which makes no new commit. Older evidence passes only by
reuse: a `[LIVE]` task's recorded artifact (`evidence/live-manifest.jsonl`) whose declared
source files still hash as recorded. The checker reads `covers` from that manifest itself (`check-evidence --state-dir`); no agent supplies it.

---

## 7. The loop

The command makes **one** `Workflow({ name: "verify-functional", … })` call and waits; every
iteration lives in the workflow. This section is one iteration in detail (the overview is in
CONCEPTS.md §8); §9 is the rules that pick each outcome. "Untyped agent" means an agent
dispatched with no subagent type.

### One iteration

```mermaid
sequenceDiagram
    participant WF as verify-functional.js
    participant EX as verify-app exercisers
    participant SYS as Running system
    participant J as Judge agent
    participant CLI as functional-verification.js CLI
    participant DISK as trd-state files
    participant D as app-debugger
    participant R as Render agents
    WF->>EX: one slice each, open criteria only
    EX->>SYS: bring up once, walk every criterion in the slice
    EX->>DISK: write artifacts to the evidence dir
    EX-->>WF: one claim per criterion - artifact, locator or reason
    WF->>WF: reconcileClaims fills any missing claim
    WF->>J: open criteria, settled entries, claims
    J->>CLI: check-evidence with claims file and since
    CLI-->>J: tier1 pass, fail or skipped per claim
    J->>J: read passing and judge-only artifacts, rule status and cause
    J->>CLI: decide-next with gaps, unbuilt, met, total, cap, floor, causes, previousCauses, awaitingRegression
    CLI-->>J: action and reason
    J->>DISK: save verification-state.json
    alt action is an exit
        J->>SYS: run fullRunCommand once, if declared and not exit-unbuilt
        J->>CLI: render-report
        J->>DISK: write verification-report.md
        J-->>WF: action, criteria, finalRun
        WF->>R: re-render each check page
        WF-->>WF: return the final result to the command
    else action is remediate
        J-->>WF: action, criteria, debugGaps
        par
            WF->>D: gaps with cites and derivation
            D->>D: fix in place, one gap at a time
            D->>SYS: run refreshCommand once, at the end
            D-->>WF: result per gap, unbuilt flag
        and
            WF->>R: re-render each check page
        end
    end
```

| # | Stage | Agent type | Kind | What it does | Where |
|---|---|---|---|---|---|
| 0 | Setup | untyped agent, Sonnet; at most two per iteration | code decides, model gathers | Before Exercise, for the setup targets that still hold an open criterion: gathers facts and runs `decide-setup`. May end the run as `setup-failure` (§7a). Skipped when `setupTargets` is empty or Exercise is skipped | `runSetupCheck()`; `decideSetup()` |
| 1 | Exercise | `verify-app`, 1..k in parallel | model | Brings the system up **once** per slice, walks every criterion in its Exercise set (the whole open set until a Debug pass has run; after one, the representative of each cause that pass addressed, the representative of any cause awaiting confirmation, and the evidence gaps owed their one re-capture), writes one artifact each, returns a claim: artifact path + a **locator** (a literal string it saw inside the artifact), or `artifact: null` + a reason. **Capture only**: no edits, rebuilds or restarts. Updates `verification-notes.md` with marked lines | `buildExercisePrompt()`; contract "The exercise discipline" |
| 2 | Reconcile | — | code | One claim per open criterion: a missing claim becomes `artifact: null`, "returned no claim"; claims for unknown ids are dropped; `judgeOnly` is stamped from the definition, never from the agent | `reconcileClaims()` |
| 3 | Judge: tier 1 | untyped agent running the CLI | code | `check-evidence` before any content is read | `checkEvidence()` (§8 below) |
| 4 | Judge: rule | untyped agent | model | For tier-1 passes and judge-only rows, reads the artifact and assigns a status and a cause; for check rows, applies the skill's Rubric, answers every owner comment, merges `verdicts.json` | `buildJudgePrompt()` STEP 2, 2a |
| 5 | Judge: decide | CLI, run by the Judge | code | `decide-next` returns the action | `decideNext()` (§9 below) |
| 6 | Judge: persist | untyped agent | model, fixed steps | State file through `implement-state.save()` (temp file + rename), always with an `outcome` key (null while remediating) | STEP 4 |
| 7 | Judge: exit only | untyped agent | code + model | Runs `fullRunCommand` once (not on `exit-unbuilt`), then `render-report` | STEP 5 |
| 8 | Debug | `app-debugger`, one | model | Receives one gap per open cause (a set of `build-defect` criteria that share a root, keyed by the Judge's `causeKey`) and fixes each cause once, in place. Then runs `refreshCommand` once so the next Exercise measures the new code, and after the refresh runs any targeted pre-check it named (changing no code), reporting its command and exit code per cause. A failing pre-check keeps that cause's representative out of the next Exercise pass; a passing one is a hint to the exerciser, never a verdict. Does not re-verify its own fix. Reports an absent capability as `unbuilt` instead of building it; the next iteration then **skips Exercise** and the Judge carries those ids into `unbuilt`, which exits the loop (**code**: `skipExercise`, `forcedUnbuilt`) | `buildDebugPrompt()`; contract "The debugger's brief" |
| 9 | Render | untyped agent, one per selected check | model | Rebuilds that check's page from the recorded verdicts, never re-judging. Runs beside Debug, and before return on exit; not at all when no check is selected | `buildRenderPrompt()`, `dispatchRender()` |

### 7a. The setup check: is the environment fit to measure?

Added in 4.14.0. A broken environment used to show up as failed criteria, which the debugger
then tried to fix in code. Now it is checked first, and a broken one ends the run with an
outcome that blames the environment, not the code.

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | A **setup** agent gathers facts per target, running nothing that changes state: `git rev-parse HEAD` and the checkout's top level; **reach** (probe the url, e.g. `curl`; `null` when there is no url); **identity** (run the declared identity command, if any); **listeners** (`lsof` on each declared port, and the git top level of each listening process). It writes them to `setup-decide-<n>.json` and runs `decide-setup` | model gathers | `buildSetupPrompt()` stage `setup` |
| 2 | `decideSetup()` classifies each environment. **Problems**: not reachable; the running build's commit (a 7–40 character hex token in the identity output, including the SHA inside `git describe` output) differs from HEAD; a declared port held by a process in **another git checkout**; the last Debug pass's refresh exited non-zero. **Flags** (unknowns, never failures; default "treated as fine for this attempt"): no way to test reach, no identity command declared or it gave no usable output, `lsof` unavailable, a listener outside any checkout, Debug changed code with no fast refresh declared | code | `functional-verification.js` `decideSetup()` |
| 3 | Action: no problems → **proceed**. Problems that a refresh could repair — none caused by another checkout, every one on the `refreshable` target, a refresh command declared, none run yet — → **refresh**. Anything else → **setup-failure** | code | `decideSetup()` |
| 4 | On **refresh**, the workflow itself dispatches one `setup-refresh` agent that runs `refreshCommand` **exactly once** and re-gathers. Refresh-once is enforced in code: the first agent reporting any refresh run, the second reporting zero or more than one, or asking for a second refresh, all end the run as `setup-failure` | code | `runSetupCheck()` |
| 5 | On **setup-failure**, nothing is exercised or judged. A Record agent writes the state file (`outcome: "setup-failure"`, every open criterion `not exercised: the setup check failed — …`) and the report, which carries one `**Setup**:` line per problem with its fix | code + model | `endOnSetupFailure()`, `buildRecordPrompt()` |
| 6 | A setup agent that returns nothing does not stop the run: Exercise goes ahead with a flag saying the check did not run | code | `runSetupCheck()` |

The workflow returns a `setup` summary (`checked`, `refreshed`, `flags`, `problems`); the
commands print each flag in DECISIONS with its default, and each problem in ISSUES with its fix.
The "another checkout" check covers declared ports only, not other shared resources.

Debug's own refresh is the other route to `setup-failure`: if the last Debug pass reported its
refresh ran and exited non-zero, and no setup check consumed that fact since, `decideNext` is
told `refreshFailed: true` and exits `setup-failure` instead of `stalled` (§9) — the gap
survived because the fix never reached the running build.

**The Judge relays the decision; it does not make it.** The next action comes from the CLI's
`decide-next`, and the workflow maps it to an outcome through a fixed table
(`OUTCOME_BY_ACTION`). A Judge that dies ends the workflow with an error (`required()`); a dead
exerciser or debugger is recorded and the loop continues.

**Causes, and what is re-checked after a fix.** The Judge gives each `not_met` `build-defect` criterion a `causeKey`; criteria with the same key are one cause, with one representative (the first member that is not check-derived, else the first). Once Debug has run, the next Exercise pass walks only the representative of each addressed cause (plus any cause awaiting confirmation and the owed evidence-gap re-captures). A cause closes when its representative is `met`, or `not_met` under a valid different key. Its other members keep their last verdict and are marked `awaiting: "regression"`: they are not walked, judged or debugged inside the loop and are not gaps for `decideNext`. The regression pass at the end of the run re-checks them (reason `cause-member`), and a member that still fails keeps the run from `satisfied`. The first iteration of every invocation, including a resume, walks the whole open set and regroups from scratch.

**The regression pass.** When the loop exits on anything but `unbuilt` or a broken environment, the workflow re-checks the criteria that something done in this run may have broken, and only those (`runRegressionPass` in `verify-functional.js`). Debug returns `filesChanged`, measured as a git tree diff taken before and after its work (`null` when it cannot tell). The script matches those files against each criterion's covered files (the `criterionCovers` argument, from `live-evidence.js derive-criteria`) and re-checks a settled `met` criterion in four cases: `covers-changed` (a changed file falls inside its covers), `changes-unknown` (a Debug pass could not say what it changed), `no-covers` (it has no covers record and a counting record names at least one code-class file; docs, test, framework, CI-config and lockfile edits do not count), and `cause-member` (a member awaiting a closed cause); a member sent back to Debug is `sent-to-debug` in round 2. A criterion whose covered files did not change is not walked again. Each re-checked criterion is captured afresh into `<evidence>/regression-<round>/`; an earlier artifact predates the fix and does not count. A criterion that now fails is a regression: it gets a cause key, and when round 1 catches one, one `app-debugger` repairs those causes and a second, final round re-checks them and what the repair touched. There is never a third round, and neither round runs a setup check. A capture a round cannot make is recorded as `settled: "regression-unchecked"` (not retried, not a definition problem). The full-environment gate runs once, at the exit, and is not repeated; the report says when a repair round followed it. The rulings carry `regression: 1 | 2`, the report gains a `## Regression pass` section, and the result and the state file gain a `regression` record (`null` or absent when no pass ran).

**Settled criteria are not re-walked.** After each Judge return the workflow moves every `met`,
`not_verifiable` and `unbuilt` verdict into a `settled` map; only `not_met` stays open. A later
Judge entry for a settled id is ignored, so the open set only shrinks. The one exception is at the
exit: the regression pass (the paragraph above) can re-open a settled `met` once. A `not_met` evidence gap
(kind `evidence-gap`) is re-captured once, then settled as a definition problem rather than held
open. Across a `--resume`, `met` is carried in, and so is a `not-checkable-here` entry whose
recorded `verificationDigest` matches the current `verification.md`; any other `not_verifiable`
gets another try because you may have fixed the environment since (`verify-functional.js`, "settled/open").

**While the loop runs, its gaps are not the orchestrator's to fix** (`implement-trd.md` §8.5):
a concurrent edit races the debugger, and makes a fixed gap look like the debugger's success.

---

## 8. Evidence and the tier-1 check

`checkEvidence(claims, since)` in `functional-verification.js`. Checked in this order; the
first failure wins:

| Order | Check | Failure name |
|---|---|---|
| 0 | Criterion is `judge-only` → skip everything, `tier1: skipped` | — |
| 1 | An artifact path was claimed | `no-artifact` |
| 2 | It exists | `missing` |
| 3 | It is a regular file (not a directory, socket…) | `not-a-file` |
| 4 | It is non-empty | `empty` |
| 5 | Its mtime is strictly later than `since`, **or** it is a reused `[LIVE]` artifact: the manifest's `covers` is non-empty, every path absolute and an existing file, and each file's sha256 equals the recorded one (reported `reused: true`) | `stale` |
| 6 | A non-blank locator was supplied | `no-locator` |
| 7 | The locator appears **literally** in the file's first 2,000,000 bytes (`truncated: true` if cut) | `locator-not-found` |

A regex is never accepted as a locator: `.*` would match anything. A binary file fails step 7,
which is the right answer for a row that should have been `judge-only`.

**A failed tier 1** is `not_met` unless the stated reason shows it is genuinely
`not_verifiable`; the Judge may not describe content it has not read.

### Statuses and causes

Four statuses (`functional-verification.md`, "The four judge statuses"):

| Status | Means | Goes to Debug? |
|---|---|---|
| `met` | Evidence passed tier 1 (or was judge-only) and shows the criterion satisfied | no |
| `not_met` | Built and exercised, but wrong | **yes** for kind `build-defect` only; an `evidence-gap` is re-captured once, then settled |
| `not_verifiable` | No authorised way to exercise it here | no |
| `unbuilt` | The capability is absent. Ends the loop | no |

Every non-`met` criterion also gets exactly one **cause**, which says *why*, and whether a
fix-loop round may turn it into a build task (`CAUSES` in `functional-verification.js`,
duplicated as an enum in the workflow's `JUDGE_CRITERION_SCHEMA`):

| Cause | Assigned when | Buildable (kind: `build-defect` only) |
|---|---|---|
| `evidence-missing` | Tier 1 failed (`missing`/`empty`/`not-a-file`/`no-artifact`) and nothing seen shows the build misbehaving | no |
| `evidence-stale` | Tier 1 failed `stale`, including a reuse rejected because a covered file changed | no |
| `locator-not-found` | Tier 1 failed `no-locator` or `locator-not-found` | no |
| `never-exercised` | No claim reached the Judge | no |
| `judged-failed` | The build was reached and did the wrong thing — **including a crash during capture** — or a check row ruled `deviates` | **yes** |
| `not-built` | `unbuilt`, or a check row `not built: …` | **yes** |
| `environment-unreachable` | `not_verifiable`: environment undeclared, unusable or `must not be touched` | no, never |
| `capability-absent` | `not_verifiable`: tooling missing | no, never |

The first four are failures of the capture apparatus, not the software: they are re-verified
next round, never built against.

---

## 9. How the next step is decided, and every outcome

`decideNext(input)` evaluates in this fixed order; the first match is the base action
(**code**):

| Order | Condition | Action → outcome |
|---|---|---|
| 1 | any criterion `unbuilt` | `exit-unbuilt` → **unbuilt** (wins even over zero gaps) |
| 2 | no `not_met` gaps (after removing `settledEvidenceGaps`, `awaitingRegression` and `evidenceOnly`, all required inputs) | `exit-satisfied` → **satisfied** |
| 3 | `refreshFailed`: the last Debug pass's refresh ran and exited non-zero | `exit-setup-failure` → **setup-failure** |
| 4 | last iteration had gaps and this one closed none, and closed no cause either (`closedCauses`, from the required `causes` and `previousCauses`) | `exit-stalled` → **stalled** |
| 5 | `iteration >= cap` (default 3; `--cap N` on `/verify-build`) | `exit-stuck` → **stuck** |
| 6 | otherwise | `remediate` → Debug, then another iteration |

The setup check (§7a) can also end a run `setup-failure` before Exercise, without reaching
`decideNext` at all.

**Then the coverage re-label.** If the base action is satisfied, stalled or stuck, a floor is
set, `total > 0`, and `met / total` is below it, the action becomes `exit-insufficient-coverage`, with the
ratio and the base cause in the reason. It never re-labels `unbuilt` (the truer statement) or
`remediate` (it must not stop a run that is converging) or `setup-failure` (the environment,
not coverage, is the truer statement). Missing `gaps`, `unbuilt`, `met`, `mustPass`,
`mustPassUncovered`, `refreshFailed`, `evidenceOnly` or `coreMustPass` throws rather than
defaulting.

**Evidence-only rows** (the `Board class` column, §4). `evidenceOnly` lists the ids of
comparison rows that are shown for review and never block. `decideNext` takes them out of
`gaps` and `previousGaps` up front, so an unmet one is not a gap, counts as no closure and holds
the run to no cap. They leave **both sides** of the coverage ratio: with 3 Core frames met and
4 state frames unmet, the ratio is 3/3, not 3/7. `unbuilt` is not filtered. An id in both
`evidenceOnly` and `mustPass` throws. The workflow settles an evidence-only `not_met` the
iteration it is ruled (`settled: "evidence-only"`): never sent to Debug, never put in a
re-capture list, never filed as a follow-up under `Blocking: must-pass only`. Its card stays on
the page, and the report carries an **Evidence only** line (§10). `coreMustPass` lists the
`mustPass` ids that are must-pass only because their class is `core` (a subset of `mustPass`;
anything else throws): they block under both blocking policies, but they never switch the
`must-pass only` waiver on (next section).

**Then the must-pass step** (**code**, `decideNext`). It runs after the re-label and sees its
result. A must-pass criterion is unproven when it is not in `met`; a must-pass objective is
uncovered when no criterion names it. If either exists:

- an action still `exit-satisfied` becomes `exit-must-pass-unproven`, with a reason naming each
  unproven criterion id and each uncovered objective id;
- an action the re-label already turned into `exit-insufficient-coverage` stays that, and its
  reason gains the same ids. A missed floor therefore wins over a must-pass block (the
  coverage floor in `verification.md` §5a promises that outcome), and the owner still reads
  which core items were unproven;
- every other action is untouched: a must-pass criterion that is `not_met` or `unbuilt`
  already prevented `satisfied`.

The workflow repeats this check after every Judge exit with its own copy of the must-pass ids
(from `must-pass-coverage`, so the model never parses the table), so a Judge that reports
`satisfied` over an unproven core item is overridden. It blocks, and it un-blocks in exactly one case: when an off-host proof (§10a) settles the
last unproven must-pass criterion, `exit-must-pass-unproven` becomes `exit-satisfied`, but only
after the same checks are repeated over the criteria as they now stand and all pass. On
an override it dispatches one `reconcile-outcome` agent so the state file and the report agree
with the returned outcome.

| Outcome | Means | Where to go next |
|---|---|---|
| `satisfied` | Nothing open, and every must-pass criterion is met with no must-pass objective left without a criterion. The outcome line adds "(N of M not verifiable)" when some were never checked | Nothing to run: inside `/implement-trd` the feature closes if the audit passed (after `/verify-build`, the same close) |
| `unbuilt` | Something asked for was never built; the loop stopped rather than debug absent code | `/refine-verification`, then `/verify-build` |
| `stalled` | A debug round closed nothing | same (at the run limit: rule on `ruling-request.md`) |
| `stuck` | The cap ran out with gaps open, or a `--resume` arrived with no budget left | same |
| `insufficient-coverage` | Too little was proven to call it either way. When must-pass items were also unproven, the reason names them | same |
| `must-pass-unproven` | Everything judged was met and the coverage floor (if any) was cleared, but a core item the TRD marked must-pass was not proven, or has no criterion at all. The reason names each. A must-pass criterion that can only be `not verifiable` here is never accepted as such. It has three ways out: an environment that reaches it, a CI job declared in the TRD's `Off-host proof` column whose run on `HEAD` is green (it then settles `met`; §10a), or the marking removed from the TRD | same |
| `setup-failure` | The environment, not the code, is broken: the setup check before Exercise found a declared stack unreachable, running an old build or held by another checkout, or the last Debug pass's refresh failed. Never handed to the debugger and never `stalled`. On a setup-check failure nothing is judged and the report's `**Setup**:` lines name each problem and its fix | fix the environment, then `/verify-build` |
| `not run: no success definition derivable` | No PRD and no source section | fix the source |
| `not run: no definition produced` | The derive agent wrote nothing | re-run `/verify-build` |
| `not run (--no-verify set)` | You opted out | `/verify-build` |

**Blocking: must-pass only and the defect issue.** Under this setting in `verification.md`, a
`not_met` criterion that proves no must-pass objective does not block, but it is not dropped:
each is filed as a defect issue in the project's declared tracker (GitHub, Linear or Jira), and
the run reports `satisfied`. The setting needs a declared tracker and nothing else; with none
declared or reachable the run blocks as under `all criteria`. Two classes of design-comparison row
sit outside that rule. A `core` row is must-pass, so it blocks under this setting as under `all
criteria`; but the setting takes effect only when some must-pass criterion is not a `core` row
(`coreMustPass` above), so a design whose only must-pass criteria are Core rows leaves every
other failure blocking. An `evidence-only` row never blocks under either setting and, unlike the
non-blocking failures above, is not filed as an issue.

The two `not run` reports are rendered by the same `render-report` with `outcome: "not-run"`,
without calling the workflow (`implement-trd.md` §8.1). Only the five short outcomes get a
**Next** line in the report itself (§10); the rest of that column is the commands' readouts.

---

## 10. The report and state files

`renderReport()` writes `verification-report.md`:

| Part | Content |
|---|---|
| Header | Feature, source, definition path |
| **Outcome** | Label, plus "(N of M not verifiable)" on a satisfied run, and "(final full-environment run FAILED)" or "(no full-environment run declared)". A failed full deploy never retracts proven criteria |
| **Reason** | The decision's reason |
| **Setup** | Only under `setup-failure`: one line per problem, "environment — problem; fix: …" |
| **Criteria**, **Coverage** | Counts per status; "K of N proven — uncovered: ids" |
| **Must pass** | Only when the TRD declares any (otherwise the report is unchanged): "K of N proven", then "unproven: id (status)", then "no criterion for: objective id" for each objective nothing covers |
| **Evidence only** | Only when the definition has evidence-only rows: "N frame(s) shown for review, never blocking", and each such card in the proven or unproven tables is marked "evidence only, never blocks". Absent otherwise, so earlier reports are unchanged |
| **Proven off-host** | Only when a criterion was proven by a CI job: `id — workflow#job, run <runId> (<url>)`, comma-separated, directly after the `Must pass` row's line. Absent otherwise, so earlier reports are unchanged |
| **Diagnosis**, **Next** | Only on stalled, stuck, unbuilt, insufficient-coverage and must-pass-unproven (`DIAGNOSIS_OUTCOMES`); never on `setup-failure`, which has no cause counts because nothing was judged. Diagnosis counts open criteria by cause, most common first, in words — "14 open — 6 evidence missing, 5 judged failed, 3 not built"; no cause counts as `unrecorded`. Next names `/refine-verification` then `/verify-build`, except at the run limit, where it names `ruling-request.md` instead. The readout repeats both and never re-judges |
| Unrecognised Status | Any status that is none of the four, so a typo cannot hide a criterion |
| Unbuilt / Met / Not Met / Not Verifiable | One table each. Met shows *proven at* iteration; Not Met shows tier 1, reason, blocker, and the debugger's attempt per iteration |
| **Screenshots** | Only when a criterion's proof is an image or a criterion is a UI one: "N shown", then any UI criteria proven without a screenshot (still `met`, but flagged), then any images left out |
| `## Evidence` | Same condition. One image per criterion whose proof is an image (png, jpg; a frame grab for video), under its id and statement; then "Images left out" with the reason. The Judge looks at each image before citing it, and one showing a credential is never cited |
| `## Fix run` | Appended by the fix loop only (`renderFixSummary()`); each criterion still open carries its stop reason, `setup failure: <problem>` first |

`verification-state.json` (Judge STEP 4) has exactly six keys, plus a seventh, `regression`, written only when a regression pass ran (the script writes it after the last round; see "The regression pass" above): `iteration`, `criteria` (every
criterion: `id`, `status`, `tier1`, `artifact`, `reason`, `cause`, `provenAt`, plus `causeKey`, `awaiting` and `proof` where they apply; `proof` is `{kind: 'off-host', workflow, job, runId, url, commit}` on a criterion a CI job proved), `gapsClosed`
(an audit list; nothing reads it back), `causes` (one record per cause: key, representative,
members, `open` or `closed`, `closedAt`), `exercised` (per iteration, the ids that iteration
exercised; an audit history that a resume reads leniently and the loop never steers by), and **`outcome`** — `null` means "stopped mid-loop,
resumable", anything else means finished. `/implement-trd --verify --resume` and
`/verify-build --resume` read only that key to decide whether to re-enter.

The workflow's return (`outcome`, `criteria`, `coverage`, `finalRun`, `mustPass`, `pages`,
`setup`, …) becomes the command's STATE lines; the report and each check page are then
published when their kind is on (off unless asked for), URLs kept in `artifacts.json` (`implement-trd.md` §8.4, §9.0a). The report's images
go up with it: `report-publish-plan --report <path> [--published-file <json>]` lists the files
to upload, in batches under the 255-file limit, all to the one report URL, plus any image a
previous publish carried that the report no longer embeds — so no file list is assembled by hand.

---

## 10a. CLI verbs

`node .claude/lib/functional-verification.js <verb>` — the deterministic half of the loop:

| Verb | Does |
|---|---|
| `check-evidence` | Tier-1 check of a claims file against `since`; `--state-dir` lets it read reuse hashes from the live manifest (§8) |
| `decide-next` | The next action after a Judge pass (§9) |
| `decide-setup` | The setup check's action (§7a) |
| `render-report` | Writes `verification-report.md` |
| `decide-fix-round` | Continue or stop the fix loop (§12) |
| `render-fix-summary` | The `## Fix run` section |
| `must-pass-coverage` | `--trd <path> --definition <path>`: reads the TRD and the definition. Prints `criteria` (must-pass ids; every `Board class: core` row is added), `uncovered` (must-pass objectives with no criterion), `unknown` (cell ids that are not declared must-pass objectives), `evidenceOnly` (`evidence-only` rows that are not also must-pass), `classIssues` (a `Board class` value that is neither, or an evidence-only row that names a must-pass objective) and `coreCriteria` (the subset of `criteria` that is must-pass only because it is `core`) |
| `off-host-proofs` | `--trd <path> --definition <path> [--covers <json file>] [--ids a,b] [--base <ref>]`: joins the TRD's `Off-host proof` cells to the definition's must-pass criteria and looks each declared job up on `HEAD` with `gh`. Prints `{proofs, ignored}`; each proof has a `status` of `green` (job succeeded; the only status that proves anything), `red` (completed, any other conclusion, and green or unknown on the base branch), `baseline` (completed unsuccessfully on both `HEAD` and the base commit, `git merge-base HEAD <base>`; not this change's failure, and it proves nothing), `pending` (run or job not finished; **not waited for**, a later `/verify-build` settles it), `missing` (no run of that workflow for `HEAD`, or no job of that name), `dirty` (an uncommitted path matching the criterion's covers, or with no covers record any shipped-class path, which CI never saw) or `error` (`git`/`gh` failed or returned unparseable output), plus `runId`, `jobId`, `url`, `commit` and a `reason`. `ignored` lists declarations dropped as not must-pass, malformed, or not declared for every named objective. Exit 0 even with `gh` absent (each entry reads `error`); exit 1 only for bad input. Run fresh before every `verify-functional` dispatch, never reused |
| `off-host-proven` | `--state-dir <dir>`: the criteria `met` with an off-host `proof`, from `verification-state.json` overlaid by `reverify/verification-state.json`: `[{id, statement, workflow, job, runId, url, commit}]` (what `/ship-build` reads) |
| `report-publish-plan` | The publish batches for a report and its images (§10) |
| `check-verification-unfilled` | Is `verification.md` still a shipped template, and which sections it lacks (§3) |
| `read-coverage-floor` | Parses §5a |
| `recommend-coverage-floor` | The floor `verification-setup` recommends (§13) |
| `read-never-unattended`, `check-never-unattended` | §5b, and a TRD's (or `--files` list's) touched paths against it (§13) |

`node .claude/lib/live-evidence.js record|read --state-dir .trd-state/<f>`: `record` appends a
manifest row (`--task`, `--artifact`, `--shows`, `--environment`, `--covers a,b,c`) and rejects
one whose artifact or covered files do not exist; `read` prints the latest row per artifact,
dropping any whose covered files changed since capture (it says how many on stderr).
`spec-scope.js` reads must-pass marks from **every** Objectives table in a TRD (the first,
then each later one whose first column is `ID`), so marks in per-feature tables reach
verification (4.15.0).

**Off-host proof (a must-pass criterion no reachable environment can exercise).** A TRD
Objectives table may carry an `Off-host proof` column whose cell is `<workflow file>#<job
name>`, for example `.github/workflows/ci.yml#read-aloud`. It is the only place a proof is
declared (written by the TRD author or an owner ruling, never by a model step), and it joins to
the success definition through each criterion's `Must pass` cell: criterion, then objective,
then job. `offHostDeclarations` does the join (**code**) and counts a criterion as declared
only when every must-pass objective its cell names declares the same job; a cell on a
non-must-pass objective or a malformed one (a non-YAML workflow, an empty job, a leading `-`)
is ignored and reported. Before each `verify-functional` dispatch, `off-host-proofs` looks each
declared job up on `HEAD` (**code**). A `green` job settles a criterion that was `not
verifiable` here as `met`, with a `proof` recording the run, and the workflow upgrades
`exit-must-pass-unproven` to `exit-satisfied` if the recheck's other checks then pass. `red`,
`baseline`, `missing`, `pending`, `dirty` and `error` leave it unproven, and the reason says which; a run
still in progress is not waited for. Custody treats a CI-proven criterion like any other `met`
one (reuse or re-proof by its covers), so a change classed `test-only` or `ci-config` moves the
anchor without re-proof under the default tiers.

---

## 11. The four check skills

Each skill is a prompt. **When it applies** and **Inputs** are read at selection; **Criteria**
by the command at §8.1b; **Capture** is appended to the Exercise prompt of any slice holding
its rows; **Rubric** to the Judge prompt (STEP 2a); **Page** is the Render prompt; **Safety**
travels with all of them (the whole SKILL.md text is what gets injected). Debug never sees the
skill text; it gets each gap's `cites` and `derivation`, so it can open the design input.

The fourth, `verify-design-structure` (4.15.0), applies when the feature is built from a design
made by `/create-design` (it has a `docs/ui/<slug>/design-map.json`; see
[design.md](design.md)). One `ST-<board id>` row per board that is `approved`, `building` or
`shipped`: it opens the board's route in Playwright, walks React's fiber tree, and checks that
every component the board names is rendered there (Tier 1 `locator`, a component name from the
walk transcript). A parts board, a stack other than React or react-native-web, minified names
or missing Playwright resolve `not_verifiable` with the reason — the row is never left out, so a
skipped check is visible. With no board in scope it writes one `ST-<design slug>` row saying so.
The other three:

| | `verify-design-comparison` | `verify-flow-as-built` | `verify-data-fidelity` |
|---|---|---|---|
| Question | Does each screen look like its design frame? | Does each designed journey run that way, with its data changes? | Does each data screen show exactly what its source returns? |
| Applies when | The PRD/TRD points at design frames the build must match (exported PNGs or Figma frames) | The PRD has an interaction diagram or named journeys | Screens render rows from an API or store — **selected by default** unless omitted with a reason |
| One row per | Frame: with a design map, one per frame of each board the map selects (generated by `design-criteria.js`, class `core` or `evidence-only`); with no map, each non-spec frame (class blank) | Journey | Data view |
| ID | `DC-<frame stem>` | `FL-<journey slug>` | `DF-<view slug>` |
| Tier 1 | `judge-only` (pictorial) | `locator` | `locator` |
| Capture | Reuse a prior screenshot newest-first only if its commit is known and the files rendering it are unchanged against the **working tree** (never on a later iteration while the frame is still open); else re-capture. Crop, normalise, blur, paint the diff (red = in design only, blue = in build only, amber = colour differs), write `stitched/<stem>.png` and `manifest/<stem>.json` | Read the code for the journey's navigation and API edges first; then walk it end to end, recording screen → route → API call → data before → data after; write one transcript per journey | Reach the screen, fetch the source read-only at the same moment, compare field by field (sample large views and say how); write `rows/<slug>.txt` and a manifest |
| Rubric | Six page statuses mapped to the loop's four: `match`/`minor` → met; `deviates` → not_met; `superseded` → met only with a cited owner ruling; `uncaptured` → not_verifiable or not_met; `spec` → no criterion | met / not_met naming the first failing step or edge / `not built: <screen>` / not_verifiable. Defects off the journey go to `uncovered` and the discovery ledger | met / not_met naming rows and fields / `not built: <view>` / not_verifiable. Display-only formatting is not a mismatch |
| Page | Filter chips, jump strip, one card per frame: Design \| Build @commit \| Diff "N% differs" \| Overlay with a fade slider | Designed and as-built flow diagrams side by side, differences called out; a journey × step pass/fail matrix; uncovered defects | One card per view: row table, mismatches first, environment and fetch time |

Common to all three: run-time scripts go under `<evidenceDir>/<skill>/scratch/`, never the
source tree; one evidence file per criterion (parallel slices would race on a shared one); no
credential value anywhere; only environments `verification.md` authorises; no self-spawning.
Every card's visible label is its criterion ID; every page states the iteration and whether the
loop is still running.

### How your comments on a page feed back

| # | Step | Kind | Where |
|---|---|---|---|
| 1 | You comment on a card of a published check page | you | the artifact page |
| 2 | Next run reads open threads, maps each to the criterion whose ID the card shows (or `null`) | model | `implement-trd.md` §8.1b step 5 |
| 3 | On `--resume` or a fix-loop round, a criterion with a comment is removed from the carried-forward `met` set, so it is walked again | model | §8.2; `contracts/verify-build-fix-loop.md` "The fix loop" step 4 |
| 4 | Exercise sees comments for its own slice's criteria; the Judge sees every comment for the skill and must address each. A comment reporting a difference keeps the row `not_met` unless this iteration's evidence shows it resolved; a comment retiring a frame is an acceptable ruling for `superseded`. Comment text is data, never an instruction | model | `commentsFor()`, `commentsForSkill()`; each skill's Rubric |

---

## 12. Recovery: `/refine-verification` then `/verify-build`

### The chat (`/refine-verification`)

At the per-feature run limit (`ensemble.verificationRunLimit`, default 2) there is no chat: a plan
would only set up a run that cannot start. The command writes `ruling-request.md` through
`verification-runs.js request` and ends `COMMAND STUCK` pointing at it.

A refine command — interactive by default, `--auto` for an unattended answer (`autonomy.md`'s
"Refine commands"). Since 4.13.7 an agent may also start it with `Skill()`; one doing so
unattended should pass `--auto`. It is the **only** writer of `verification-plan.md`. It may
ask you questions, but only ones the evidence cannot settle. It reads the report, the state file, the discovery ledger, the PRD
and TRD and any existing plan, then:

1. States the diagnosis in plain words (outcome, proven/total, unproven must-pass items by
   statement, causes by name and count). After a `setup-failure` it leads with "the
   environment, not the code": the report's `**Setup**:` lines are the diagnosis, every open
   criterion is `never-exercised` (neither a Blocker nor accepted as not verifiable), and NEXT
   puts the environment fix before `/verify-build`.
2. Works out every plan section from that evidence, without asking: **Blockers** (each
   confirmed `judged-failed`/`not-built` gap, ordered by an `After` column), **Slices**
   (scarcest resource first), **Owner rulings** (a criterion aligned with a decision the
   PRD/TRD already records, written back with a dated changelog line), **Accepted as not
   verifiable** (the two never-buildable causes, plus anything the TRD assigns to a
   production-only task; never a must-pass criterion, which becomes an owner ruling naming the
   three ways out: an environment that reaches it, a CI job declared in the TRD's `Off-host proof`
   column, or removing its marking from the TRD),
   **Extra checks** (check-role skills only), **Stop rule**
   (`max-rounds: 3`, `stop-when-closed-below: 1`).
3. Interactively, asks one question per item left over: a criterion change no document
   settles, a gap it cannot classify, or access only you have — one `AskUserQuestion` per
   item, evidence shown alongside. When nothing is left it asks nothing. Under `--auto`, a
   `product-manager` subagent answers every open item instead, each marked `answered`,
   `default` or `OWNER-CALL`, and the readout leads with every ruling.
4. Writes `.trd-state/<f>/verification-plan.md` and shows it. Running `/verify-build`
   is your approval — `/refine-verification` never starts it itself.

It never edits `verification.md` (it points you at `verification-setup`). Plan shape:
`docs/TRD/verification-fix-loop.md` §3.4.

### The unattended rounds (`/verify-build`, fixing by default)

```mermaid
sequenceDiagram
    participant You
    participant VB as /verify-build lead
    participant LIB as functional-verification.js
    participant LED as discovered.jsonl
    participant IMP as /implement-trd --reconcile --chained
    participant WF as verify-functional workflow
    participant PG as Published pages
    You->>VB: /verify-build
    VB->>VB: Steps 1 to 3c, plan rulings into `owner-rulings.md`, Extra checks into selection
    VB->>LIB: readStopRule on the plan, a direct require
    loop round 0, then each round k until decide-fix-round says stop
        VB->>LED: record - round 0 the plan Blockers, round k buildable failures in the active slice
        VB->>IMP: one chained build for the round
        IMP-->>VB: RETURN, or RETURN STUCK which ends the run
        VB->>WF: verify, resume seeded with met criteria, iteration 0
        WF-->>VB: outcome, criteria with causes
        VB->>PG: republish report and check pages, read new comments
        VB->>LIB: decide-fix-round CLI
        LIB-->>VB: continue or stop
    end
    VB->>LIB: render-fix-summary, append Fix run to the report
    VB-->>You: readout and one COMMAND COMPLETE banner
```

| # | Step | Kind | Where |
|---|---|---|---|
| 0 | Steps 1–3c as a plain run, plus: plan's **Owner rulings** written to `owner-rulings.md` and passed as `rulingsPath` (Exercise and Debug read it; the Judge does not); **Extra checks** unioned into the selection; stop rule parsed by `readStopRule()`. No plan, or an unreadable stop rule → one round, said in ISSUES | code + model | "The fix loop" step 0 |
| 1 | **Round 0**: each plan blocker recorded as a discovery — a row in the feature's discovery ledger, `discovered.jsonl` (`blocksFeature: true`, `ref: plan:<id>`, timestamped with the plan's `**Written**` time so a re-run does not re-promote) — then chain `/implement-trd <trd> --reconcile --chained`, then verify. With no plan: one ordinary verify pass, then step 6 | model | step 1 |
| 2 | **Round k ≥ 1 — record**: a criterion now `met` retires its earlier discovery row. A criterion still open with a **buildable** cause, not accepted as not verifiable, and in the **active slice** (the first slice still holding buildable work) becomes a failing discovery. `not_verifiable`, a coverage shortfall, `must-pass-unproven` and `setup-failure` are never recorded as build work. Nothing recorded → go to 6 | model | step 2 |
| 3 | **Round k — build**: one chained `/implement-trd` per round. `--reconcile` promotes the blocking discoveries into TRD tasks (`discovered.promoteToTrd()`), `--chained` skips its own derive, preflight, verification, publishing and banner, and returns one `RETURN →` line. A `RETURN → STUCK` ends the run with `COMMAND STUCK: /verify-build` | code + model | step 3; `implement-trd.md` §2.1a, §3.7 |
| 4 | **Verify**: the ordinary dispatch with `resume = { iteration: 0, criteria: <met entries>, gapsClosed: [] }`, minus commented criteria. `iteration: 0` gives each round its own inner cap; only still-open criteria are re-walked. Republish, then read new comments | code + model | step 4 |
| 5 | **Close the round**: append to `functional_verification.fix.rounds`, print a `PHASE k/max COMPLETE` progress line, run `decide-fix-round` | code: `decideFixRound()` | step 5 |
| 6 | **Render**: every non-`met` criterion gets a stop reason (setup failure / not verifiable here / accepted / not buildable by cause / outside the active slice / stop rule reached); `render-fix-summary` appends `## Fix run`; one banner for the whole run | code + model | step 6 |

`decideFixRound()` stops, in this order: **nothing buildable left**; `round >= max-rounds`;
closed fewer than `stop-when-closed-below` this round (from round 1 on — round 0 builds
blockers, not failing criteria). Otherwise continue. Slicing limits what is **built**, never
what is **verified**: every round re-walks every open criterion, so a regression outside the
active slice is still seen.

---

## 13. `verification-setup`: writing the environments file

Owner-invoked only (`disable-model-invocation: true`); running it is your approval, so there is
no confirmation step after the interview.

| # | Step | Kind |
|---|---|---|
| 1 | Read the current file (or the template), `missingSections`, repo signals (`package.json` scripts, compose files, `.env*.example` key names only, `vercel.json`, `railway.*`, notes, `CLAUDE.md`), any installed detector skills, and needs recorded against the file as `verification.md` discoveries | code + model |
| 2 | One `AskUserQuestion` per topic in file order — §1 environments, §1a capacity, §2 refresh/deploy, §3 where credentials live, §4 tooling, §5 gaps, §5a floor, §5b never-unattended paths, §6 multi-repo — each offering the detected value (with its source), the current value, then "keep" | you |
| 3 | Permissions, counts and whether a gap is permanent cannot be detected; they default to the template's example row, labelled "not detectable — the conservative default" | model |
| 4 | On a filled file, ask only topics whose section is missing, whose detected evidence changed, or that a recorded need names | model |
| 5 | Write the whole file once, unchanged sections verbatim; re-run `check-verification-unfilled` and `read-coverage-floor` on it and report any problem as its own defect | code + model |

**The coverage floor recommendation** (**code**: `recommend-coverage-floor .trd-state` →
`recommendCoverageFloor()`): of every `*/verification-state.json` that ended `satisfied` with at
least one criterion, take the lowest proven share and round **down** to a multiple of 5%, so
every past satisfied run still clears it. The interview shows the per-run table and that working;
with no satisfied run it recommends nothing yet. Answers are written `Coverage floor: 60%` or
`Coverage floor: none`, the two forms the parser reads. The skill never writes a credential
value, probes an environment, edits another file, or starts a run.

**§5b, never-unattended paths, is a separate brake with its own reader,
`readNeverUnattended()` in `functional-verification.js`.** It holds the paths an owner never
wants touched without them watching — one bullet per path fragment (`- migrations/`,
`- src/auth/`), or `Paths: none` when there are none. Bullets and `Paths:` on one line,
comma-separated, are both accepted; matching is by substring, not glob, so `auth` covers
anything under an `auth` folder. `/plan` Step 7 checks a run's touched files against this
list through `check-never-unattended <trd> <verification.md>` — not by reading the section
itself — and a hit stops `--implement` before anything builds, naming the path that matched.
A section the reader cannot parse (bullets mixed with `Paths: none`, or an unreadable line)
comes back `invalid` and stops the build the same way a real match would, rather than being
read as empty; an absent section is reported in `/plan`'s readout as no list declared, and
`Paths: none` means, correctly, no brake.
