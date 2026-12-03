VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this is a /plan TRD with no PRD, so the code was checked against the TRD only); review runs proven on fixture records only, never on a live /implement-trd or /ship-build close; whether /code-review's own child agents still show up with no start row in live runs is unmeasured

# Audit report: review-runs-in-sunstone-form

- Date: 2026-12-03
- Audited commit: 956bcf664f3c30b1824d9ebad6816baa6993ee99
- TRD: docs/TRD/review-runs-in-sunstone-form.md
- PRD: none
- Findings: 6 · applied: 5 · rejected: 2 · still unverified: 7 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/review-runs-in-sunstone-form.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this is a /plan TRD with no PRD, so the code was checked against the TRD only); review runs proven on fixture records only, never on a live /implement-trd or /ship-build close; whether /code-review's own child agents still show up with no start row in live runs is unmeasured

Audit coverage: 5 of 5 verifiers reported. 6 objectives and 5 tasks indexed. Validation against a PRD was not checked because no PRD was supplied.

FIXED THE CITATION (in docs/TRD/review-runs-in-sunstone-form.md; descriptive text only, no requirement changed)
- Stale ship-sequencer line numbers in the TRD-003 grounding: this branch's own edits moved them, so they now point at the code as it is. next() :846-905 -> :861-923, record() :922-1046 -> :940-1057, now() :549 -> :554, early returns -> :864-873, the not-authorized save -> :879-889, the hand-out save -> :914-918, parseState -> :560-566. In the TRD-004 grounding, loadState's recordRef.ensure :571 -> :576.
- The command-log.js traceClosedRun citation (Intended Change, "Before") was 236-251. It is now 237-253. The file is unchanged on this branch, so this one was off by a line even at the base commit.
- The run-trace-writer.js citations in the TRD-005 grounding now say they describe the base commit f9293069. The writeRunTrace range there was wrong (:326-341, now :331-345). The branch-head positions are added: writeRunTrace :333-347, the new writeRunRecords :354-366, the CLI :370-376. The hooks.md "Span traces" citation (:504-513) is still correct and was left alone.
- Bare fixture paths in the TRD-001 and TRD-004 acceptance criteria (capture/out-run/trace-run1.jsonl, timing.json, .../run1/final.json) now carry their real prefix, test/fixtures/sunstone/.

REJECTED THESE FINDINGS
- The "Sunstone sources not in this repo" finding (TRD-002): mostly wrong.
  - pr-review-timing.js :13-26 and :576-596, pr-review-load.js :51-128 and pr-review-run-support.js :604-643 all resolve in the vendored copies under test/fixtures/sunstone/reference/development/. Those copies are byte-identical to Sunstone at commit c9a147fe.
  - packages/development/lib/... is the path in Sunstone's repository, and the TRD presents it that way. Resolving it against this repository is the wrong-repo error.
  - Only pr-review-run.js (:332, :1973-2008) is not vendored. I checked it in the read-only clone at /private/tmp/claude-501/sunstone-ref/ensemble (c9a147fe): :332 is logCall's calls.push, and :1973-2008 is the answer literal plus its writeAtomic. It is recorded under Could Not Verify as checkable only outside this repository.
- The roadmap-item finding (F-9): wrong. docs/plans/sunstone-metrics/roadmap.md:126 is "### 9. Review runs in Sunstone form". The verifier searched for the strings "item 9" and "F-9" and missed that heading. "Feature F-9" is in workplan-input.json:140, as the TRD's source line also says.

NO ACTION
- Stack and constitution check: no new technology, git is called with spawnSync and array arguments (review-run-writer.js:242), and the .claude/lib copies and packages/full/lib symlinks match.
- All 6 objectives (O1-O6) and all 5 tasks (TRD-001..005): no verifier found an unbuilt, untested or mismatched item. Every delivered file the tasks name exists.

The Could Not Verify section is rewritten:
- added: the missing PRD, and the pr-review-run.js citations that can only be checked outside this repository;
- kept, with the reason each is out of scope: the two behaviours that only a live run can show, and the two orchestratorOnlyMs caveats that have no Sunstone counterpart to check against.

None of these items needs a build pass. The citation fixes are notes, not work.
