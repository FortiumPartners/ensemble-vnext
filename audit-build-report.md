VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the source was the Forge PM's defect report, so the audit never checked the work against product requirements); the /sweep fixer prompt is never tested as built (FIX-004), only for whether its source file contains the shape sentence; two Could Not Verify rows remain open: that these command shapes are what raises Claude Code's dangerous-removal dialog, and that agents actually follow the sentence

# Audit report: fix-dangerous-rm-prompts

- Date: 2026-12-05
- Audited commit: 195bb3b3e146acc7e8ee127794cf461fe1b1658b
- TRD: docs/TRD/fix-dangerous-rm-prompts.md
- PRD: none
- Findings: 8 · applied: 4 · rejected: 2 · still unverified: 0 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-dangerous-rm-prompts.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the source was the Forge PM's defect report, so the audit never checked the work against product requirements); the /sweep fixer prompt is never tested as built (FIX-004), only for whether its source file contains the shape sentence; two Could Not Verify rows remain open: that these command shapes are what raises Claude Code's dangerous-removal dialog, and that agents actually follow the sentence

Audit coverage: all 5 verifiers reported, against 4 objectives and 7 tasks. No PRD was supplied, so the product-requirements check did not run.

UNTESTED-IN-PRACTICE
- /sweep fix prompt (FIX-004, from the rm-shape test finding filed as FIX-007): packages/core/workflows/rm-shape.test.js only checks that the sentence appears somewhere in sweep.js. packages/core/workflows/sweep.test.js never builds fixPrompt and checks it, yet FIX-004's acceptance criterion requires that "a built fix prompt contains rm -rf \"${d:?}\"". The code is correct today. FIX-004 covers this, so it goes to /implement-trd --reconcile. The verify-functional half of the finding is already tested at verify-functional.test.js:1854 and :5173.

FIXED THE CITATION (corrected in docs/TRD/fix-dangerous-rm-prompts.md)
- The audit-docs removal (FIX-001): Reproduction step 2 and the FIX-001 Replaces line now mark line 49 as the pre-fix text (line 49 now reads WORK="$(mktemp -d ...)") and give the finish step as line 212, which was 205.
- The verify-functional test reference (FIX-002): the grounding cited verify-functional.test.js:5171 for the mktemp -d assertion; it is at :5173.
- The verify-functional lane note (FIX-002): Reproduction step 3 cited verify-functional.js:683-687; it is 681-690, with the teardown wording at 686. The step's "prints 0" grep result is now marked as pre-fix.

REJECTED THESE FINDINGS
- Vendored copies (O4, gap-untested) and the design-commands finding (FIX-006, untested): both said no test checks that the .claude/ copies of sweep.js, verify-functional.js, implement-trd.md and task-delegation.md match their sources. That is wrong. test/integration/tests/runtime-integrity.test.sh has a test, "every file mirrored into .claude/ matches its packages/ source", that compares every file under packages/core/{workflows,contracts,commands} and packages/full/agents-lib with its .claude/ copy. I ran it and it passes. Separate tests also pin some copies: verify-command-surface.test.js:1618 for sweep.js, implement-trd-sunstone-prose.test.js:54 for implement-trd.md, and the same runtime-integrity file's parity test for task-delegation.md.

NO ACTION
- O1 (no dangerous removal shape in the commands Ensemble runs), O2 (the shape sentence at every site that dispatches an agent) and O3 (the lint test): all implemented and tested. O4 (nothing else changed, vendored copies updated) is implemented and pinned by the mirror test above.

Could Not Verify, rewritten in the TRD: the two rows the audit could not check are kept (whether the dialog really comes from these shapes, which cannot be raised from this machine, and whether agents follow the sentence). One row is added: no PRD, so fidelity to the source went unchecked.
