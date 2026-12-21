# Inventory: /create-prd split into a core and step files

TRD: `docs/TRD/split-create-trd-and-create-prd.md` (D10). Old file:
`packages/core/commands/create-prd.md` at 35444848 (912 lines, 39,052 bytes). New core: 15,345
bytes; `create-prd-brief.md`, `create-prd-session-fidelity.md` and `create-prd-fallback.md` under
`packages/core/contracts/`, mirrored to `.claude/contracts/`. `prd-authoring.md` is unchanged and is
not a step file. Written by CRSPLIT-B002; no code checks it.

## The one-time diff

Run from the repository root:

```bash
diff <(git show 35444848:packages/core/commands/create-prd.md) \
     <(node -e "process.stdout.write(require('./test/helpers/command-text').commandText('create-prd'))")
```

Every hunk of its output, matched to the rows below (rows are named by their old lines). `diff` pairs
unrelated lines where a block moved far, so one hunk can show the old block leaving and another
arriving: most hunks inside old lines 56-366 are the deleted template lining up against the step
files spliced in after "## Step files".

| Hunk | Row |
|------|-----|
| `25c25` | old 25-31 leaving or edited; the added Step files section arriving |
| `27,28c27` | old 25-31 leaving or edited; the added Step files section arriving |
| `30c29,38` | old 25-31 leaving or edited; the added Step files section arriving |
| `32c40,44` | old 32-55 leaving or edited; the added Step files section arriving |
| `34,53d45` | old 32-55 leaving or edited |
| `56c48` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `58c50,53` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `60,63c55` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `65c57,62` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `67,68c64,65` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `70,75c67` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `77,83d68` | old 56-366 leaving or edited |
| `85c70,73` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `87,90c75,79` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `92,119c81,86` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `121d87` | old 56-366 leaving or edited |
| `123c89,93` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `125,126c95,99` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `128,131c101,104` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `133,156c106,109` | old 56-366 leaving or edited; 580-642 (brief file) arriving |
| `157a111,112` | 741-791 (session-fidelity file) arriving |
| `160c115,119` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `162,163c121,123` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `165,166c125,126` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `168c128` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `170,174c130,146` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `176c148,155` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `178,179c157,163` | old 56-366 leaving or edited; 741-791 (session-fidelity file) arriving |
| `181,185c165` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `187c167,169` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `189,192c171` | old 56-366 leaving or edited; 666-709 arriving |
| `194,195c173,176` | old 56-366 leaving or edited; 666-709 arriving |
| `197d177` | old 56-366 leaving or edited |
| `199,201c179` | old 56-366 leaving or edited; 666-709 arriving |
| `203,225d180` | old 56-366 leaving or edited |
| `227,244c182` | old 56-366 leaving or edited; 666-709 arriving |
| `247,248c185` | old 56-366 leaving or edited; 666-709 arriving |
| `250c187,189` | old 56-366 leaving or edited; 666-709 arriving |
| `252,263c191,192` | old 56-366 leaving or edited; 666-709 arriving |
| `265c194` | old 56-366 leaving or edited; 666-709 arriving |
| `267,290c196,203` | old 56-366 leaving or edited; 666-709 arriving |
| `293c206` | old 56-366 leaving or edited; 666-709 arriving |
| `295c208,209` | old 56-366 leaving or edited; 666-709 arriving |
| `297,298c211,213` | old 56-366 leaving or edited; 666-709 arriving |
| `300,302c215,219` | old 56-366 leaving or edited; 719-731 arriving |
| `304,306c221,226` | old 56-366 leaving or edited; 719-731 arriving |
| `308c228` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `310c230` | old 56-366 leaving or edited; 404-421 arriving |
| `312,313c232` | old 56-366 leaving or edited; 404-421 arriving |
| `315c234,239` | old 56-366 leaving or edited; 404-421 arriving |
| `317c241,242` | old 56-366 leaving or edited; 404-421 arriving |
| `319,322c244,246` | old 56-366 leaving or edited; 404-421 arriving |
| `324,326c248` | old 56-366 leaving or edited; 444-455 arriving |
| `328,329c250,258` | old 56-366 leaving or edited; 444-455 arriving |
| `331,334c260` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `336c262` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `338,339c264,265` | old 56-366 leaving or edited; fallback file (heading, separators, mandate) arriving |
| `341,352d266` | old 56-366 leaving or edited |
| `354,366d267` | old 56-366 leaving or edited |
| `400a302` | pointer or separator (row "added") |
| `402c304,305` | old 400-403 leaving or edited |
| `404,421d306` | old 404-423 leaving or edited |
| `444,455d328` | old 444-457 leaving or edited |
| `526,529c399,400` | old 526-540 leaving or edited |
| `531,544d401` | old 526-540, 541-545 leaving or edited |
| `562c419` | old 547-579 leaving or edited |
| `580c437,438` | old 580-642 leaving or edited |
| `582,642d439` | old 580-642 leaving or edited |
| `653,662d449` | old 653-662 leaving or edited |
| `666,731d452` | old 666-709, 710-718, 719-733 leaving or edited |
| `741,791c462,463` | old 741-794 leaving or edited |

## Rows

Kinds: `kept` (verbatim), `changed` (edited, with the reason), `differs` (the command and the
contract say different things; both are kept), `history` (to `docs/rules-history/create-prd.md`),
`added`.

| Lines | Section | Destination | Kind | Note |
|-------|---------|-------------|------|------|
| 1-24 | Frontmatter, intro, User Input | core | kept | |
| 25-31 | Agent Delegation | core | kept | |
| 32-55 | What a PRD may contain | `prd-authoring.md` "What a PRD may contain" | kept once in contract | Wording identical |
| 56-366 | PRD Document Structure, header through the Appendix C heading and Appendix A and B | `prd-authoring.md` "PRD Document Structure" | kept once in contract | Wording identical |
| 367-399 | Appendix C: "DECIDE FIRST" guidance and four-column table | `create-prd-fallback.md` (end) | differs, changed | Command only. The contract's table is `| Question | Status | Resolution |`; the command's is `| Question | What I assumed | What breaks if that's wrong | Status |`, under four tests a question must survive. The contract is unchanged. Fence lines of its own were added, since the block sat inside the template's fence |
| 400-403 | Template's closing fence and separator | `prd-authoring.md` | kept once in contract | |
| 404-423 | Diagram Requirements | `create-prd-fallback.md` | kept | Command only |
| 424-443 | Output Management: File Location, State Update | core | kept | |
| 444-457 | Validation Checklist | `create-prd-fallback.md` | kept | Command only |
| 458-497 | Usage, Handoff | core | kept | |
| 498-525 | Execution: the workflow is the orchestrator | core | kept | |
| 526-540 | "The script is ..." and "Three things the script gives you" | `docs/rules-history/create-prd.md` | history | Maintainer rationale |
| 541-544 | Fallback paragraph | core (pointer and which-path sentence) and `create-prd-fallback.md` | changed | "run the stages below" now names create-prd.md's "Workflow: source, author, verify" and the sections below; the which-path sentence stays in the core |
| none | The author's mandate | `create-prd-fallback.md` | added | D3: the mandate from `workflows/create-prd.js` |
| 545-579 | Workflow heading, sections 0 and 1 | core | changed | "see supersession below" now names `create-prd-brief.md`; a two-line pointer to the same file follows section 1 |
| 580-642 | 1a. Writing a brief from a long conversation | `create-prd-brief.md` | kept | |
| 643-652 | 2. Author; 3. Verification (heading, first sentence) | core | kept | |
| 653-654 | "Create ends by writing two sections ..." | `docs/rules-history/create-prd.md` | history | Lead-in to the removed table |
| 655-659 | The two-sections table | `prd-authoring.md` "Two sections you MUST emit" | kept once in contract / differs | The command's table is three rows (`## Open Questions`: "I had to decide this without you"; `## Could Not Verify`: "I asserted this but did not check it"). The contract states the same consumers and meanings in prose ("Every decision you made that the source did not settle", "Every claim you made from inference rather than from reading or running"), with its own table columns. Its meaning contains the command's |
| 660-662 | "Both are required output ..." | `docs/rules-history/create-prd.md` | history | Reasoning; "required" is stated by the contract |
| 663-665 | "Say so in the readout" | core | kept | |
| 666-709 | Verifier return contract, 4. Reconcile | `create-prd-fallback.md` | kept | |
| 710-718 | Scope note, 2026-09-20 | `docs/rules-history/create-prd.md` | history | |
| 719-733 | Why findings go to disk; the source package stays in the main agent | `create-prd-fallback.md` | kept | |
| 734-740 | Session fidelity heading and first paragraph | core | kept | A two-line pointer to `create-prd-session-fidelity.md` was added |
| 741-794 | Session fidelity body | `create-prd-session-fidelity.md` | kept | It cites `implement-trd-structure.test.sh:914`, a file that no longer exists; moved verbatim |
| 795-end | Readout, Output discipline, Autonomous-execution discipline | core | kept | |
| none | `## Step files`: rules and table | core | added | TRD 3.1, D8 |

## Tests re-anchored

One. The other tests that read `create-prd.md` compare the core file only (mirror checks) or need no
template text. `implement-trd-split.test.js` already carried the create-prd entries (CRSPLIT-B003).

| Test | Old anchor | New anchor |
|------|------------|------------|
| `verify-command-surface.test.js`, "prd/trd/audit-build commands record through artifacts.js" (the `create-prd` row; the same loop serves the unsplit `refine-prd`, `refine-trd`, `plan`, `audit-build`) | `packages/core/commands/<cmd>.md` | `commandText(cmd)`; every assertion unchanged |

## fix-always-loaded-context check (CRSPLIT-I001, D15)

Checked 2026-12-21 after `git fetch`: it HAS merged. `origin/main` is 2cbbf26b ("fix-always-loaded-context: shrink what Ensemble loads into every session and prompt (#288)"), one squash commit past 35444848. The grounding's "not merged" was true when written and stale at task time.

Carried by merging `origin/main` into this branch (clean, no conflicts). In `create-prd.md` (core and `.claude/` copy) the one hunk is the heading `### Artifact link (see \`command-completion.md\`)`, which merged into the core's Output discipline section; no step file cites `command-status.md`, so no step file needed the hunk. `verify-command-surface.test.js` merged with the re-anchors above intact. After the merge: `wc -c` create-prd.md = 15,335 bytes (budget 20,000); the 4-line delta against the inventory's figure is the citation change only.

Battery after the merge (baseline at 35444848: 180 suites, 7,257 passed, 2 skipped; 175 pytest): the six command suites touching these files, 6 suites, 745 passed; pytest packages/router/tests, 187 passed (175 plus the 12 router tests the merged feature added); check-version-sync.sh, generate-hooks-artifacts.sh --check and lint-command-structure.js over 87 files, all exit 0; bats runtime-integrity.test.sh, 25 ok, 0 not ok. The full `npx jest --runInBand` count and check-test-suites.sh were left to the phase gate (machine load; check-test-suites.sh was still running after 17 minutes).
