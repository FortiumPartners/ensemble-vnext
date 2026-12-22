### 3a. Absent definition → derive it, in the FOREGROUND

**A spec-sourced input is never derived.** Two inputs carry criteria that are already written
down, verbatim, in a spec: a sweep file (`.sweep.md`), and a TRD whose header has a
`**Source spec**: <path> § <section>` line. For either, write the definition with the library
and **skip the rest of 3a** (no source resolution, no agent, no `prd_path` table):

```
node .claude/lib/spec-scope.js source --file <sweep file or TRD>          # → {spec, section[, coreTrd]}
node .claude/lib/spec-scope.js extract --file <sweep file>                # sweep: the ids it lists
node .claude/lib/spec-scope.js criteria --spec <spec> --section <section> --ids <ids> \
     --feature <feature> [--trd <TRD>] --out .trd-state/<feature>/success-definition.md
```

Once `criteria` has written the file, record it (see "Record the success definition" in
`.claude/contracts/verify-build-3-checks-lanes.md`).

Pass `--trd <TRD>` for a TRD only (it copies each must-pass objective's id into its criterion's
`Must pass` cell, exactly as `/implement-trd` §3.6 step 1 (`.claude/contracts/implement-trd-3-derive.md`) does); never for a sweep file, which
has no Objectives and declares no must-pass (D19).

For a TRD, `<ids>` are the Objectives table's ids (guards included — the library skips them
and adds every guard itself), plus every id the sweep file lists when `docs/plan/<feature>.sweep.md`
exists, exactly as `/implement-trd` §3.6 step 1 (`.claude/contracts/implement-trd-3-derive.md`) does — the two commands must write the same
definition for the same TRD. The file carries `**Source kind**: spec`. A sweep file's ids are the criteria it
lists under `## Acceptance criteria`. An exit 1 from `source` on a TRD means it has no
`**Source spec**:` line, which sends you back to the ordinary derive below.

**A sweep file runs as its own feature, one iteration, no fix.** Dispatch Step 4
(`.claude/contracts/verify-build-4-dispatch.md`, read when that step starts) with
`feature: "<slug>-sweep"`, `cap: 1`, `prd: <the sweep file's path>`, and `definitionPath` /
`statePath` / `reportPath` / `evidenceDir` under `.trd-state/<slug>-sweep/`. With `cap: 1`
`decideNext` stops before it would dispatch Debug, so nothing is fixed in place: a criterion
that fails is a sweep item that did not work, and goes back through `/sweep`. **Skip the fix
loop entirely** (it would chain `implement-trd <trd> --reconcile`, which must never be handed
a sweep file), and never point NEXT at `/refine-verification` or `/audit-build`.

**After a satisfied sweep run, carry the evidence to the core.** The core TRD is the sweep
file's `coreTrd` (from `source` above); unless it is `none`, its feature slug is that TRD's
basename. Read `.trd-state/<slug>-sweep/sweep-result.json` (`fixed`: criterion id → files its
fix changed; written by `/sweep`) and the run's `verification-state.json`. For each criterion
that is `met` and has an `artifact`, record it in the CORE feature's manifest — not the
sweep's, because the core's own run reads `liveEvidence` from there (§8.3):

```
node .claude/lib/live-evidence.js record --state-dir .trd-state/<core-slug> --task <criterion id> \
     --artifact <that criterion's artifact> --covers <that criterion's files from sweep-result.json, comma-separated>
```

The core's success definition includes the swept criteria and the evidence checker reuses an
artifact while its covered files are byte-identical, so nothing is captured twice when the
split was right, and a swept criterion is re-proven if the core touched its files. A criterion
with no entry in `fixed` (already fine) has no changed files to cover and is not recorded. A
record the library rejects goes in ISSUES with its reason; it does not fail the run.

Resolve the source exactly as `/implement-trd` §3.6 step 1 does (read it in `.claude/contracts/implement-trd-3-derive.md`) — PRD, else the TRD's
`## Reproduction`, `## Intended Change` or `## Behaviour Preserved`. **No source at all →
`not run: no success definition derivable`, and STOP**; that one is a real dead end, because
nothing states what success means.

With a source, write it to a file and pass the file's path, never the pasted text: a TRD
section source goes to `.trd-state/<feature>/derive-source.md` (the section only, never the
TRD), and a PRD source is passed by its own path. Then dispatch the same agent
`/implement-trd` §3.6 (`.claude/contracts/implement-trd-3-derive.md`) dispatches, with the same contract files, and **wait for it**:

```
Agent(subagent_type="product-manager",
      prompt="Read .claude/contracts/functional-verification.md, then its role files for the deriver, .claude/contracts/functional-verification-derive.md and .claude/contracts/functional-verification-evidence.md + <source file path: .trd-state/<feature>/derive-source.md, or the PRD's path> + <objectives: id and text only, listed by source kind as below> + <output path .trd-state/<feature>/success-definition.md>")
```

The objectives are read and passed exactly as `/implement-trd` §3.6 step 2a (`.claude/contracts/implement-trd-3-derive.md`) does it
(`node .claude/lib/spec-scope.js objectives --trd <TRD>`), each as its `id` and `text` and
nothing else. For a TRD section source (`reproduction`, `intended-change`,
`behaviour-preserved`) pass every objective, in two lists labelled "Must-pass objectives"
(entries with `mustPass: true`) and "Other objectives" (the rest). For a PRD source pass only the
entries with `mustPass: true`, an empty block when none is marked. The prompt still carries no
Source column, no plan, no task list, no TRD path and no TRD excerpt beyond the section file.
It names no value for the definition's `**Source**` header either: on a section source the
deriver writes the section label alone (`§Reproduction`, `§Intended Change`, `§Behaviour
Preserved`), as the contract says. The TRD path goes only into `prd_path`, below, which the
report header reads.

**Foreground, not background — the same fallback `/implement-trd` §8.1 (`.claude/contracts/implement-trd-8-verify.md`) now takes.** §3.6
backgrounds the derive because it has a phase loop to get on with; Step 8 cannot wait for that
background agent, since no attested primitive lets a lead block on a specific background
`Agent`, so when its file is missing §8.1 re-derives once in the foreground, as this step does.
This command has nothing else to do, so it simply waits, and both objections evaporate:

- *nothing to race* — no derive was dispatched earlier in this run, so an absent file here
  means "never asked for", not "the agent died".
- *not a second production path* — it is the SAME agent with the SAME contract, invoked from a
  different command. §8.1 objects to deriving **inline**, without the contract's
  mandatory-citation discipline; the contract's own agent is that discipline.

**Bind `prd_path` when you resolve the source — 3a is the branch that knows it.** Step 3's
read yields `""` here by construction (no run's verification pass wrote the key — `--no-verify`
was set, or the run predates this command's invocation), so if 3a does not set it the header
goes blank even though a source WAS found — the one case this whole binding exists for.

Set it exactly as `/implement-trd` §3.6 (`.claude/contracts/implement-trd-3-derive.md`) does, and note the shape differs by source kind:

| Source kind | `prd_path` |
|---|---|
| `prd` | the PRD path |
| `reproduction` / `intended-change` / `behaviour-preserved` | the **TRD path plus the section name** — e.g. `docs/TRD/foo.md ## Reproduction` |

**Never the section's body text.** It is a one-line display string, interpolated into the
report header without escaping; a multi-line section body would break the header block. The
qualification matters because "the source it resolved" reads naturally as the extracted TEXT
for section kinds — which is what you pass to the derive AGENT, and is not what you pass here.

**`not run: no definition produced` survives, narrowed:** it now means the derive ran and wrote
nothing — the agent died, or found no criterion satisfying the citation rule and wrote a file
you should read. It no longer means "nobody ever asked".

