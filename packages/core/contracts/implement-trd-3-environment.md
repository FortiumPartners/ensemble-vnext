### 3.6a Preflight the environment BEFORE spending iterations

**First, resolve which copy of each owner-governed rule file to read.** Run
`node .claude/lib/owner-rules.js resolve` and print each notice it returns. Every later read of
`verification.md` or `stack.md` in this pass uses the path `node .claude/lib/owner-rules.js path
<file>` prints, recomputed at the read, never a path remembered from here. Each notice becomes an
ISSUES line in Step 9 (an "owner-rules notice": who acts is the owner, who pushes or merges the rule
change, or rebases the branch). A notice never stops the run. **This `resolve` runs even when the
rest of §3.6a does not:** on the `--verify --resume` path (§3.6 step 0) §8.2 runs it first, before
it reads the recorded environments, so a resumed verification still fetches the base and still
reports its notices.

**Moved here from the tail of the run (formerly §8.4a). It classifies POLICY only (preflight
D17): whether each environment `verification.md` declares may be exercised and has what it
needs. It never asks whether anything is up — that is the setup check's job, inside the
verification loop, before every attempt — and it never stops the run or asks the owner a
question (D1).**

**This step resolves ENVIRONMENTS only — nothing per criterion.** No success definition
exists yet at this point in the run: the derive agent dispatched at §3.6 is running in the
background, and its output is not read until Step 8.1a, hundreds of tool calls later. Any
check that needs a criterion id — which bucket a criterion falls into, which lane it joins,
`refreshCommand`/`fullRunCommand` for the run — belongs at §8.1a, not here (moved there; see
that section in `.claude/contracts/implement-trd-8-verify.md`). What this step CAN do now, and should, is classify the environments
the copy `node .claude/lib/owner-rules.js path verification.md` prints declares by what the file and the installed tooling say about
them, so §8.1a can look each one up.

**Then, check whether `verification.md` was ever filled in at all:**

```bash
node .claude/lib/functional-verification.js check-verification-unfilled \
  "$(node .claude/lib/owner-rules.js path verification.md)" packages/core/templates/claude-directory/rules/verification.md
```

If this prints `"unfilled": true` — the project's copy is still byte-for-byte (modulo
whitespace) the current shipped template or a prior one (`matchedTemplate` names which) — say so plainly in the readout rather than letting every
environment quietly resolve to unusable as if it had been declared and simply didn't cover
this project. Then continue: an unfilled file is not a reason to skip the loop, it is a
reason to name the gap.

Read §1 of the copy `node .claude/lib/owner-rules.js path verification.md` prints and, **for each environment it declares**, classify
it by policy, before the `Workflow` call at §8.3. This reads the file and checks what is
installed; it runs nothing against the environment. For each declared environment, one of:

- **usable** — §1 declares it and lets the loop exercise it, and the tooling and credentials
  §3/§4 name for it are present. This does not mean "it is up": whether a declared stack is
  running is decided only by the loop's setup check (D17).
- **unusable** — §1 marks it `must not be touched`, the tooling it needs is not installed, or
  §5 already names it as unverifiable outright. Record the reason; any criterion that turns
  out to need this environment resolves `not_verifiable` at §8.1a, and is never handed to the
  debugger.
- **needs-owner** — something only the owner can supply: a credential that has expired, an
  approval to deploy to a shared environment. Record `reason`, `need` (what the owner must
  do, one line) and `default` (`criteria needing it resolve not_verifiable`).

**Nothing is asked and nothing stops (D1).** A `needs-owner` environment is a flag: its
criteria resolve `not_verifiable` at §8.1a, the build and the rest of the verification run
carry on, and Step 9's ISSUES names the environment and its `need`. (Under `--chained` this
step is skipped, §3.7; the caller recorded the need as a `verification.md` discovery in its
own step 2.)

**Then read the TRD's `## Verification Environment` section, when it has one (D15)** — three
bold lines: `**Environment**:`, `**Refresh**:`, `**Cannot be checked there**:`. When it names
an environment `verification.md` declares, that is the run's `target`: `{ environment:
"<name>", source: "trd" }`. `verification.md` stays authoritative: a named environment it
does not declare is not authorized (S-2), so the target is `{ environment: null, source:
"none" }` and ISSUES says the TRD named an environment `verification.md` does not declare; a
`Refresh` line that differs from §2 is a DECISIONS line saying §2 wins. With no such section
(absence is valid) the target is `{ environment: null, source: "none" }` and DECISIONS says
the environment was chosen without a plan-time record. §8.1a reads `Cannot be checked there`
items like `verification.md`'s §5 entries.

**Persist the result — this is what §8.1a reads back, hundreds of tool calls later.** Set it
on the in-memory state object first, then persist with `implement-state.save()` — follow
EXACTLY the pattern §3.6 ("Set it on the in-memory state object first…", in §3.6, `.claude/contracts/implement-trd-3-derive.md`) already
documents for `functional_verification`: never a bare `writeFileSync`, never a read-modify-write
of the file on disk.

```javascript
state.functional_verification = {
  ...state.functional_verification,   // keep source_kind / prd_path / prd_resolved from §3.6
  target: { environment: "<name>" | null, source: "trd" | "none" },
  environments: {
    // one entry per environment declared in verification.md §1
    "<environment name>": {
      status: "usable" | "unusable" | "needs-owner",
      reason: "<one line>",
      need: "<what the owner must do>",                          // needs-owner only
      default: "criteria needing it resolve not_verifiable",     // needs-owner only
    },
  },
};
```

**Report what the file's shape actually is, derived from `missingSections` (D10) — not a
fixed sentence.** The `check-verification-unfilled` call already run at the top of this step
returns `matchedTemplate` and `missingSections` together (D10, D11) — read both, and report
one of:

- `unfilled: true`, `matchedTemplate: "current"` — the file has never been filled in at all.
  Say: *"`verification.md` has never been filled in. Run `/verification-setup`."*
- `unfilled: true`, `matchedTemplate` any OTHER label (e.g. `"pre-resource-table"`) — an
  unfilled copy of an OLDER template. Say: *"`verification.md` is an unfilled copy of an
  older template. It lacks <labels>. Run `/verification-setup`."*, where `<labels>` is
  `missingSections`' ids rendered through `VERIFICATION_SECTION_LABELS` and joined with ", ".
- `unfilled: false` (the file IS filled in) with `missingSections` non-empty — a FILLED file
  written to an older template shape. Say: *"`verification.md` was written to an older
  template shape. It lacks <labels>. Run `/verification-setup`; it asks only about what
  is missing."* This keeps the one-line consequence for whichever of these are actually
  missing: without §1a resource capacity, every lane resolves to concurrency 1; without §2's
  fast refresh / full deploy split, no refresh or full run is declared; without §5a coverage
  floor, no coverage floor is applied.
- `reason: 'template-missing'` (D11 — the shipped template path does not exist, e.g. in a
  scaffolded project) — say the unfilled check could not run: the shipped template was not
  found, then add the same `<labels>` line above when `missingSections` is non-empty.
- `matchedTemplate: null` with `unfilled: false` and `missingSections` empty — an ordinary
  filled-in, current-shape file. Nothing to report.

`scaffold-project.sh --refresh` will not rewrite this file (correctly — it is
owner-governed), so these lines are how an owner learns the current sections exist at all —
including an owner who filled the file in against an OLD shape, which a digest alone could
never tell them (a digest only recognises an unmodified template; `missingSections` is
derived from the file's actual headings and tables, filled or not).

**Then, when this ran as Step 3 of an ordinary `/implement-trd` run, continue straight into the
phase loop, Step 4: read `.claude/contracts/implement-trd-4-phase-loop.md` now, before anything else
in that step.** A run that came here only for these checks (a resumed verification, or another
command) goes back to where it came from and opens no phase-loop file. This step never blocks on the derive agent
and never produces `exerciseLanes`/`refreshCommand`/`fullRunCommand` itself — those are
derived once criteria actually exist, at §8.1a, from the environment results recorded here.

Observed 2026-08-20 (fanfare): a run reached iteration 1, discovered an expired Salesforce
token blocking four criteria, and reported those four as `not_met` — recording them as code
failures when the code was never exercised. Both halves were avoidable here: the expiry was
discoverable before the loop started, and `not_verifiable` is the status that distinguishes
"we could not look" from "we looked and it is broken".

---

