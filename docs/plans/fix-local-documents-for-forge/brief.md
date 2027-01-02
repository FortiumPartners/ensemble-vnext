# Brief: Every document Ensemble produces is a complete local document, recorded in the manifest, so Forge can host it

Shape: small change. One wanted change (the local document is the deliverable) with coupled parts: one rule, one manifest helper, one records-ref rule, and the few commands that do not meet the rule yet.

Owner ruling, 2027-01-01: documents and reports are hosted in Forge behind tailnet links, with comments, and are published to claude.ai only when the owner explicitly says a document is to be shared outside.

Builds on: fix-publish-opt-in (packages/core/lib/artifacts.js publish defaults, packages/core/contracts/design-commands.md section 5, packages/core/contracts/command-completion.md "Artifact links"). That feature turns publishing off by default and makes a design run with publishing off end COMPLETE. Start from its merged code, and do not redo it. Line numbers below are from commit f43bfeeb, before it; find the text, not the line.

Terms: the **manifest** is `.trd-state/<feature>/artifacts.json`, written only by `.claude/lib/artifacts.js record`. The **records ref** is `refs/ensemble/records/<slug>`, a git ref that carries a feature's `.trd-state/` folder without putting it on the branch. Forge reads a document by its manifest path from the worktree, then the records ref, the branch and the base branch, and serves the png, jpeg, gif and webp images (never svg) that the document references by relative path.

## Steps
1. List what each publish step records. Probed on 2027-01-01 (sources under `packages/core/`):

| Document | Local path recorded today | Complete? |
|---|---|---|
| PRD, TRD | `docs/PRD/`, `docs/TRD/` (create, refine and plan commands) | yes |
| PRD, TRD and build audit reports | `.trd-state/<feature>/audit-prd-report.md`, `audit-trd-report.md`, `audit-build-report.md` | yes |
| Success definition, verification plan, ruling request | `.trd-state/<feature>/<name>.md` | yes |
| Design audit | `.trd-state/<slug>/audit-design-report.md` | yes |
| Verification report | `.trd-state/<feature>/verification-report.md`, images in `evidence/` | yes: the records ref carries the images it references |
| Check pages | `.trd-state/<feature>/verification-artifacts/<skill>/index.html`, images in `img/` beside it | yes |
| Task reports | whatever path the prompt names | **no**: gaps A and B |
| Design boards | `docs/ui/<slug>/design-map.json` | **no**: gap C |
| Design system | a link; no path stated | **no**: gap D |
| Docs-audit change set | nothing | **no**: gap E |

2. From the repository root, run the command under "How to check", item 1. It builds a throwaway repository with a task report that shows `evidence/a.png`, records it, writes the records ref and lists what arrived.

## Expected
Every document in the table is a file (or a file with its images beside it, referenced relatively) at a stable project-relative path, readable without claude.ai. Each run records it in the manifest with that path, whether or not it is also published; the url is empty when it was not. Publishing stays an extra step after the local write and the record.

Where documents live, stated once in `command-completion.md` and cited elsewhere:
- **Committed on the branch:** PRDs and TRDs (`docs/PRD/`, `docs/TRD/`); designs and the design system (`docs/ui/`).
- **Kept on the records ref, never committed on the branch:** everything under `.trd-state/<feature>/`: audit reports, success definition, verification plan and report with their images, check pages, ruling requests, task reports.

## Actual
- **A. Task report images are lost.** Step 2 lists `artifacts.json`, `record.json` and `report.md`, without `evidence/a.png`, and exits 1. The records ref carries `evidence/` images only when `verification-report.md` references them, so any other document that shows one is broken once the worktree is gone. An image in another subfolder (`img/`) does arrive.
- **B. A task report outside the task's folder is recorded but kept nowhere.** `/task` commits nothing, so a report at `docs/research/out.md` is on neither the branch nor the records ref. An output outside the project is not recorded at all.
- **C. The design entry points at a JSON map.** The boards and rendered frames (`docs/ui/<slug>/screens/png/`) are committed, but no page shows them, so the readable version is the claude.ai canvas.
- **D. The design system is recorded only as a link.** `design-system.md` step 9 names the kind and the url but no path, although `record` refuses a call without one. The built files, a `README.md` among them, are committed in `docs/ui/_design-system/<folder>/`.
- **E. The docs-audit change set is published from a temporary copy** (`$WORK/change-set.md`) and never recorded. The original is committed on the review branch only.
- **F. A missing image is silent.** `record` accepts a document that references an image that does not exist.

## Where
Edit the sources under `packages/core/`; refresh the vendored `.claude/` copies the way this repository normally does.

- **The rule:** `packages/core/contracts/command-completion.md:69` "Artifact links". State the order: write the local document, record it, then publish only if the resolver says on, and record the returned url. Add where documents live, and that images sit in the document's folder or below and are referenced relatively.
- **A:** `packages/core/lib/record-ref.js:778-783` (reads only `verification-report.md`), `:189-226` `referencedImages`, `:436-446` and `:484` (what stays in the ref's `evidence/`), `:808` (the fallback commit). Use the union of images referenced by `verification-report.md` and by every manifest document inside the same state folder. Keep the existing limits (image extensions, 10 MB, no `..`, no symlinks) and keep unreferenced evidence out.
- **B:** `packages/core/commands/task.md:158-178` (Step 3) and the matching line in its Rules. A report belongs in `.trd-state/task-<slug>/`. When the prompt names a path elsewhere, still write it there, and also copy it with its images into `.trd-state/task-<slug>/outputs/` and record the copy.
- **C:** `packages/core/commands/create-design.md:183-192`, `refine-design.md:246-255`, `sync-design.md:87-91`, and the record calls in `packages/core/contracts/design-commands.md` section 1. Generate `docs/ui/<slug>/index.md` from the map after the render: per page, each current board's title, status and frame, as relative links into `screens/png/`. Generate it in code (a verb on `packages/core/lib/design-map.js` fits), not by prompt. Commit it with the design and record it as the path of kind `design`. Forge and Ensemble read only the url of that entry today, and both open the map by its fixed path, so changing the path breaks neither.
- **D:** `packages/core/commands/design-system.md:100-105` (step 9) and the design-system record calls in `refine-design.md:251-255` and `design-commands.md:105`. Record `docs/ui/_design-system/<folder>/README.md` on every run, published or not.
- **E:** `packages/core/commands/audit-docs.md:140-155` (step 6). Write the copy to `.trd-state/docs-audit-<run-id>/change-set.md`, record it as kind `docs-audit` in that folder, and write that folder to its records ref. Publish from that file when asked.
- **F:** `packages/core/lib/artifacts.js:163-216` `record`. Still record the entry, and print one line per relative image reference that does not resolve to a file inside the project. Commands report such a line in ISSUES. It never stops a run.
- **Order only:** the other publish steps already write and record locally, so they need at most a wording change: `create-prd.md:271`, `refine-prd.md:252`, `create-trd.md:344`, `refine-trd.md:327`, `plan.md:1370`, `audit-prd.md:149`, `audit-trd.md:137`, `refine-verification.md:108`, `verify-build.md:164-183`, and in contracts `audit-build-finish.md:30`, `implement-trd-9-completion.md:335-412`.
- **Docs:** `docs/guides/PROCESS.md:626-633` and `:675`, `CONCEPTS.md:80`, `QUICK-REFERENCE.md:96` ("Links to the published artifact pages"), `docs/reference/design.md:261`, `verification.md:109`, `CHANGELOG.md` under Unreleased.
- **Do not edit** `.claude/rules/verification.md` or its template (owner-governed), or the Forge repository.

## How to check
1. This exits 1 today and must exit 0 after:
   `node -e 'const fs=require("fs"),os=require("os"),p=require("path"),{execFileSync:x}=require("child_process");const L=p.resolve("packages/core/lib");const A=require(L+"/artifacts.js"),R=require(L+"/record-ref.js");const d=fs.realpathSync(fs.mkdtempSync(p.join(os.tmpdir(),"doc-")));process.chdir(d);const g=(...a)=>x("git",a,{encoding:"utf8"});g("init","-q","-b","feature/x");g("config","user.email","t@example.invalid");g("config","user.name","t");fs.mkdirSync(".trd-state/task-demo/evidence",{recursive:true});fs.writeFileSync(".trd-state/task-demo/evidence/a.png","PNG");fs.writeFileSync(".trd-state/task-demo/report.md","![a](evidence/a.png)\n");g("add","-f",".trd-state/task-demo/report.md");g("commit","-q","-m","i");A.record(".trd-state/task-demo","report",{path:".trd-state/task-demo/report.md",command:"/task",url:""});R.write({stateDir:".trd-state/task-demo",command:"/task",step:"s",push:false});const t=g("ls-tree","-r","refs/ensemble/records/task-demo");console.log(t);process.exit(t.includes("evidence/a.png")?0:1)'`
2. New Jest tests for the manifest entries, in `packages/core/lib/artifacts.test.js` and `record-ref.test.js`: for each kind in the table, `record` with an empty url stores the project-relative path; recording again with a url keeps the path; a missing image is named in the output and the entry is still stored; an `evidence/` image referenced by a task report reaches the ref and an unreferenced one does not; the existing verification-report image tests still pass.
3. A test of the generated design page on a fixture design: every frame it links exists, all links are relative, and a design with no rendered frames still gives a page that lists its boards.
4. Prose tests: every section that can publish also records a path outside the publish condition. `packages/core/commands/publish-switch-prose.test.js:141-143` excludes `audit-docs.md` today and must cover it.
5. Live, in the fixtures environment: a `/task` run whose prompt asks for a report with one image, publishing off. From a fresh clone, with the records ref fetched, the report and its image are both readable at the manifest path.
6. Jest, pytest and the BATS suites pass.

## Open questions
None blocking. These defaults were taken without asking; each is the owner's to change.

Decisions: records stay off the branch, as today; only PRDs, TRDs and designs are committed (owner's call, default taken, 2027-01-01).
Decisions: the design page is a generated Markdown page of rendered frames, not a working copy of the canvas; Forge's existing design viewer already serves the live boards (owner's call, default taken, 2027-01-01).
Decisions: documents from features already finished are not backfilled (owner's call, default taken, 2027-01-01).

Waits on Forge, not part of this feature: Forge's manifest reader accepts eight fixed kinds plus task reports. Until Forge adds them, `design`, `design-system`, `audit-design`, `ruling-request`, `docs-audit` and the check pages are recorded here but get no reader link. Check pages also keep their images in `img/`, while the reader plan describes HTML reports as self-contained. Name both in the pull request.
