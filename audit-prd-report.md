VERDICT: proceed with these caveats: the PRD's own "stop and ask the owner" step for the case where task close times can't be recorded per task (R1 contingency) needs the owner to confirm it is wanted; whether `br`, and the Rust toolchain needed to install it, gets listed in the owner-governed stack.md is the owner's call (OQ-13); 8 claims are still unchecked (see CAVEAT)

# Audit report: optional-beads-tracking

- Date: 2026-12-02
- Audited commit: 419b6fc4
- PRD: docs/PRD/optional-beads-tracking.md
- Source: docs/plans/sunstone-metrics/roadmap.md

AUDIT: docs/PRD/optional-beads-tracking.md    SOURCE: docs/plans/sunstone-metrics/roadmap.md

VERDICT: proceed with these caveats: the PRD's own "stop and ask the owner" step for the case where task close times can't be recorded per task (R1 contingency) needs the owner to confirm it is wanted; whether `br`, and the Rust toolchain needed to install it, gets listed in the owner-governed stack.md is the owner's call (OQ-13); 8 claims are still unchecked (see CAVEAT)

All 7 findings were checked against their sources, and 7 were applied. The PRD at /private/tmp/ensemble-vnext-feature-140-optional-beads-tracking/docs/PRD/optional-beads-tracking.md is now version 1.0.1, with a new changelog row.

ADDED BACK — in the source, missing from this PRD
- Roadmap item 14's brief names Sunstone's `workstream-status` as a consumer that must run unchanged on our store, but no criterion checked it. Added AC-F7.4 (live, deferred until `br` 0.6.0 is installed), plus a row in the summary table, and extended the success metric for the goal that Sunstone's metrics run unchanged on our store (G1).

PICK ONE — these contradict
- F5, the hour estimate on every task in beads mode, conflicts with `/create-trd`'s own rule "Execution plans contain NO timing estimates" and its checklist line "No timing estimates in execution plan". Both are in packages/core/commands/create-trd.md at lines 84 and 837, mirrored at the same lines in .claude/commands/create-trd.md. Picked: the owner's words "only as part of this option" win inside beads mode. Added AC-F5.5, which scopes both lines so a task's estimate passes them; the execution plan keeps its no-timing rule in both modes. `/plan` has no such rule: grep for `estimate|duration|timing` in packages/core/commands/plan.md found nothing, and only create-trd.md in packages/core contains "timing estimates".
- The rejected option of making the lifecycle `br` calls after each phase returns (§8). The roadmap's wording ("from the per-task start and end times") can be read two ways. The row now says this resolves that ambiguity, that it is the PRD's own reasoning and not a roadmap owner decision, and that it is recorded as an OWNER-CALL. The after-the-fact reading becomes valid if `br close` accepts an explicit time (CNV-3).

CONFIRM THESE ARE WANTED — no source names them
- R1 contingency, "stop and raise it with the owner before shipping the lifecycle half": no source asks for this stop. It is now marked as needing owner confirmation, with what happens if it is not wanted: ship, and name the shared close-time distortion in the readout.
- `br` and Rust/cargo as an optional runtime dependency. The install route is sourced (roadmap OWNER-CALL), but stack.md doesn't list it. Added a stack note to F6 and OQ-13; stack.md itself was not edited.

FIXED THE CITATION — referenced ID did not resolve
- AC-F5.1: the quoted estimate pattern was missing Sunstone's case-insensitive `/i` flag. formats-beads.md:228 has it, so `(3H)` and `(Est: 3H)` match too. Added.
- NG12: the stated reason ("no Sunstone library parses bead comments") was wrong for epic `req-verified:` tokens, which `trd-cli req-status` does read (formats-beads.md §4.4). The exclusion still stands, for a different reason: requirement status is roadmap item 12, built from our own records, and item 15 compares req-status against that, not against bead comments.

REJECTED THESE FINDINGS — and the file that refutes each
- none. Every path cited resolved in this repository, and each finding matched its source.

CAVEAT — what this run did NOT check
- 8 claims left unchecked (see the PRD's ## Could Not Verify, CNV-1 to CNV-8). Sunstone's source was never opened (everything rests on formats-beads.md), `br` is not installed, and the Rust toolchain on this machine is broken. CNV-8, whether `workstream-status` takes `br list` output directly, is new and comes with AC-F7.4.
- Verifier coverage was complete: 3 of 3 reported, and the source was supplied.

NO ACTION — sourced, listed for completeness
- The remaining requirements (F1–F7, NG1–NG17, NFR-1 to NFR-3) were not challenged by any verifier.
