VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; two loose tests on the ledger-times change (FIX-002) (see UNTESTED-IN-PRACTICE); end-to-end stamps from a real headless /implement-trd run not yet observed (left to functional verification in the fixtures environment)

# Audit report: per-task-start-and-end-times

- Date: 2026-12-02
- Audited commit: 1bdeb1574ce7689c27174eb82f06f56cc06fdedc
- TRD: docs/TRD/per-task-start-and-end-times.md
- PRD: none
- Findings: 2 · applied: 1 · rejected: 0 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/per-task-start-and-end-times.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; two loose tests on the ledger-times change (FIX-002) (see UNTESTED-IN-PRACTICE); end-to-end stamps from a real headless /implement-trd run not yet observed (left to functional verification in the fixtures environment)

UNTESTED-IN-PRACTICE
- Pre-change implement.json case (FIX-002, objective O3): the test 'loads the pre-change fixture and records a result on it' (packages/core/lib/implement-state.test.js) records a FAILED result and asserts only that nothing throws. The TRD asks for a successful recordResult on that fixture. The behaviour is right: a task with no dispatched_at still gets completed_at = now on success, and the separate hand-set started_at test proves that. The proof on the old fixture itself is just weak. Chains to /implement-trd --reconcile: tighten the test to a success result and assert the stamps.
- Degrade-to-nulls guard (FIX-002, objective O2): ledgerTimes() in packages/core/lib/implement-state.js returns nulls when the ledger module is missing, its taskTimes is not a function, or it throws. No test exercises those branches. Re-read and confirmed: no jest.mock or taskTimes stub in the test file. Chains to /implement-trd --reconcile: add a mocked-module case.

REJECTED THESE FINDINGS
none. I re-opened both disputed areas (the test file diff and the fixture, which has no dispatched_at) and both findings hold.

NO ACTION
- The dispatch-ledger label and taskTimes work (FIX-001) is built and tested. The stop row reads its label from .meta.json, the trim keeps label, and taskTimes reads the rotated .1 file. dispatch-ledger.test.js gains 129 lines of cases.
- The /implement-trd prose (FIX-003) is in place: Step 4.1 calls markDispatched, the retry branch goes back through Step 4.1, and the schema lists dispatched_at.
- All four vendored copies under .claude/ are byte-identical to their packages/core sources (objective O4).
- Re-run here: implement-state.test.js and dispatch-ledger.test.js, 122 of 122 tests pass.

COULD NOT VERIFY (rewritten in docs/TRD/per-task-start-and-end-times.md)
Four rows. No PRD, so fidelity is unchecked. The .meta.json file is Claude Code's behaviour and outside a code audit. The ENSEMBLE_DISPATCH_LEDGER_DISABLE=1 operating note is kept. The headless end-to-end stamp check is left to the fixtures environment.

FIXED THE CITATION
none. The line numbers cited in the TRD's "Today" paragraph and its grounding blocks describe the code before the change. They were correct when written, so they stay.
