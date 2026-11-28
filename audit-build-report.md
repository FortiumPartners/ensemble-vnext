VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this defect has an owner-approved brief, no PRD); nothing has yet tested that a /plan --implement run on a README-only change leaves a TRD that /close-feature can close (objective O3), because no headless run has been made; no test keeps the vendored copy .claude/lib/fix-plan.js identical to packages/core/lib/fix-plan.js

# Audit report: fix-plan-docs-only-closable

- Date: 2026-11-28
- Audited commit: 536eec743ab316c449cf5ccca9a1aaab316ee780
- TRD: docs/TRD/fix-plan-docs-only-closable.md
- PRD: none
- Findings: 3 · applied: 2 · rejected: 0 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-plan-docs-only-closable.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this defect has an owner-approved brief, no PRD); nothing has yet tested that a /plan --implement run on a README-only change leaves a TRD that /close-feature can close (objective O3), because no headless run has been made; no test keeps the vendored copy .claude/lib/fix-plan.js identical to packages/core/lib/fix-plan.js

All 5 of 5 verifiers reported, covering 12 requirements and 2 tasks. Validation against product requirements was UNCHECKED: no PRD was supplied, so this audit checked only whether the code matches the TRD.

TRACEABILITY GAPS — implemented, but no test proves it
- The end-to-end docs-only outcome (O3): a README-only /plan --implement should leave docs/TRD/<slug>.md, point .trd-state/current.json at it, and let /close-feature write closed.json. The plan.md wording that should produce this is in place, and the verifier found no defect in it. The only automated checks are text matches on plan.md (packages/core/commands/plan-always-trd-prose.test.js) and on plan()'s return values (packages/core/lib/fix-plan.test.js). implement.json records functional_verification.runs as an empty list. The proof is the headless fixture run that success-definition.md FS-1 to FS-3 describe. Task FIX-002 covers this, so it goes to /implement-trd --reconcile.
- The vendored-copy rule in task FIX-001's acceptance criteria: ".claude/lib/fix-plan.js equals the core file". I re-checked: the two files are byte-identical today (cmp exit 0). But no test asserts it. The plan.md parity check covers .claude/commands/plan.md only, and scaffold-delivery.test.sh checks a scaffolded tree, not this repository. plan.md calls the .claude/lib copy, so if the copies drift, this repository would silently lose the missing-TRD refusal. Task FIX-001 covers this, so it goes to /implement-trd --reconcile.

FIXED THE CITATION
- In the TRD's Task Grounding for FIX-001, the plan() call with sweepList: true in verify-command-surface.test.js is now at about line 1388, not 1378. I corrected the line number. The other two line references (about 1362 and about 93) still resolve.

REJECTED THESE FINDINGS
- none

NO ACTION — the other 10 of 12 requirements are implemented and tested. They include O1 (the plan() disk refusal, which wins over the never-unattended and invalid endings) and O2 (the plan.md wording), each checked against fix-plan.test.js, verify-command-surface.test.js and plan-always-trd-prose.test.js.

The Could Not Verify section in docs/TRD/fix-plan-docs-only-closable.md has been rewritten. It now carries three rows: no PRD, so validation is unchecked; a prose rule cannot force a model to reach Step 7; one live run proves the path once, not every time.
