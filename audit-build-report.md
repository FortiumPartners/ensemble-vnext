VERDICT: do not proceed until the first `/design-system --publish` after a design was drawn with the system page unpublished also installs the system on the canvas. Also open: no source supplied — fidelity and omission unchecked; this re-audit covered only the previous round's defects and the files changed since 26fde720; no design command was run in a live session; the whole BATS suite has not been run since before the phase 1 checkpoint (d2e2db74).

# Audit report: fix-publish-opt-in

- Date: 2027-01-02
- Audited commit: c1757937b289749616c08685fc6b255ca9e5e43d
- TRD: docs/TRD/fix-publish-opt-in.md
- PRD: none
- Findings: 3 · applied: 1 · rejected: 0 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-publish-opt-in.md    PRD: none

VERDICT: do not proceed until the first `/design-system --publish` after a design was drawn with the system page unpublished also installs the system on the canvas. Also open: no source supplied — fidelity and omission unchecked; this re-audit covered only the previous round's defects and the files changed since 26fde720; no design command was run in a live session; the whole BATS suite has not been run since before the phase 1 checkpoint (d2e2db74).

STATE
Both defects from the previous round are fixed. `/refine-design` may now record a canvas it creates (AMEND-001), and the two rules for a design run with publishing off have tests (AMEND-002). I re-ran Jest over the core contracts and commands at c1757937: 2602 passed, 0 failed. The last review commit, c1757937, added one new defect.

  MISMATCH — built, but does something other than what was required
  - The publishing run meant to install the design system skips the install (the design-command task, FIX-002; objective O5: work done while publishing was off reaches the canvas later).
    - The new rule at packages/core/contracts/design-commands.md:174-177 says: if the design map has no system url, install nothing and tell the owner to run `/design-system --publish`.
    - `/design-system` publishes the page at step 6 (packages/core/commands/design-system.md:73) and installs under that rule at step 7 (:92). It writes the url into the map only at step 8 (:96).
    - Read literally, the first publishing run skips the canvas and tells the owner to run the command that just ran. Only a second run installs it.
    - The new test checks the rule's wording, not this order. Two verifiers reported this; it is one defect, found by reading, not by a live run.
    - Chains to /implement-trd --reconcile.

  NO ACTION
  - No other problem was reported in the files changed since 26fde720. The index holds 15 requirements and 5 tasks; those outside this re-audit's scope rest on the first audit.

DECISIONS
- The two reports of the install defect are handed on as one item, so it is fixed once.
- The TRD's "Could Not Verify" section now states this re-audit's narrower scope and the current shell-test position. No requirement or task text changed.

ISSUES
- No product requirements document was supplied, so nothing was validated against one.
- Nothing proves the design commands' live behaviour; the evidence is tests of the prompt text.
- The full BATS suite is stale, though commits after 26fde720 changed only Markdown and Jest test files.

NEXT
1. Fix the install rule through the reconcile pass: a system page published earlier in the same run must count as recorded. Add a test for that order.
