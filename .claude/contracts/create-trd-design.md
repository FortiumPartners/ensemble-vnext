### Design input (`--design docs/ui/<slug>`)

**Invocation is approval (AC-F9.4, D18).** Running this command with a design is the owner's
approval of the to-be boards it builds: every to-be board of that design still in `draft` or
`approved`, recorded once the TRD is written (with `--boards`, only the named boards: see below). Nothing else approves a board here (no canvas comment, no chat remark), and no board
outside that set is built.

1. List the boards to build: `node .claude/lib/design-map.js buildable --dir docs/ui/<slug>`
   (to-be boards in `draft` or `approved`; a board already `building` or `shipped` is not
   listed). **Nothing builds from a draft part a board embeds**: parts are not approved by this
   command. Run `node .claude/lib/design-map.js held --dir docs/ui/<slug> --ids <the listed ids>`:
   each board it lists embeds a part board still in `draft`. Drop those boards, and list each
   under ISSUES as "held: <board> embeds draft part <part>; approve it with
   `/refine-design <slug> --approve <part>`". Never approve, pass, cite or build a held board,
   and never justify one in an open question.
2. **Zero boards left is STUCK**, naming the cause: either the design has no to-be board in
   `draft` or `approved`, this design's boards already moved to `building` (a re-run after
   `/refine-trd`), or every one is held by a draft part (name the parts). Do not run the
   workflow with an empty design.
   **With `--boards <ids>`** (comma-separated; only valid with `--design`), the TRD is built from
   those boards and no others, and naming a board is the owner's approval of it. Run steps 1 and 2
   limited to the named ids: `node .claude/lib/design-map.js buildable --dir docs/ui/<slug> --ids <ids>`
   lists the named to-be boards in `draft` or `approved`; a named board it does not list (already
   `building` or `shipped`, not a to-be board, or not in the map) is STUCK, naming it and its status.
   `node .claude/lib/design-map.js held --dir docs/ui/<slug> --ids <ids>` lists each named board that
   embeds a part still in `draft`; a named board it lists is STUCK too, naming the part and
   `/refine-design <slug> --approve <part>`. Only the named ids are approved and moved to `building`
   below. Without `--boards`, the steps above apply unchanged.
3. **Record the source commit, before the workflow.** Commit any uncommitted change under
   `docs/ui/<slug>/` first, then take `git rev-parse HEAD` as the source commit. The TRD author
   reads the design at that commit, and step 5 approves against it.
4. Run the create-trd workflow (the call under "Execution: the workflow is the orchestrator" in create-trd.md) with
   `design: { dir, boards, data }`, where `boards` is the `buildable` output limited to the ids
   step 1 kept (never a board `held` listed; draft boards carry `"status": "draft"`), and `data`
   is `docs/ui/<slug>/grounding/data.md` when that file exists. The listed boards are the to-be
   boards this run builds and approves once the TRD is written. The rules for turning boards
   into tasks are the contract's "Design as a source" (`.claude/contracts/trd-authoring.md`).
5. **After the TRD is written, approve, then move** (see "Design approval" in create-trd.md, just before
   the grounding report). A run that stops before the TRD is written (STUCK, a failed workflow)
   approves nothing.
