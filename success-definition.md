# Functional Success Definition: fix-setup-check-served-checkout

**Source**: .trd-state/fix-setup-check-served-checkout/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-03T02:31:27Z
**Criteria**: 6

Line references below are to the source file: line 4 is Steps 1 (the Forge `fix-slow-plan-read`
payload), line 5 is Steps 2 (the `decide-setup` invocation), line 6 is Steps 3 (the ancestry
check), line 9 is Actual, line 12 is Expected, line 14 is the root cause.

"The step-1 payload" means the payload exactly as line 4 describes it: head
`479529c032c077900c49458aea066587c680593c`, checkout
`/private/tmp/forge-vnext-feature-50-fix-slow-plan-read`, environment `production`, reach ok,
identity output `930b2d23f71ca7f347c5dafec1d60e35c6211f0f`, a listener on 9800 with top-level
`/Users/james/dev/forge`, `servedFrom: "/Users/james/dev/forge"` and `identity.ancestry:
[{"token":"930b2d23f71ca7f347c5dafec1d60e35c6211f0f","exitCode":0}]`. Every criterion is
exercised the way line 5 does it: `node packages/core/lib/functional-verification.js
decide-setup --file <payload file>`, capturing stdout as the artifact.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | On the step-1 payload, the setup check decides to proceed and reports no problems | §Reproduction line 12 (Expected: `"action":"proceed"` ... no problems); Steps lines 4-5 | stdout of `decide-setup --file <step-1 payload>`: JSON with `"action":"proceed"` and an empty problems list (neither "running build is from" nor "held by a process in another checkout" present) | [read] | locator | | O1 |
| FS-2 | When the running build's identity is not a prefix of HEAD but the recorded ancestry shows it contains HEAD (the step-1 payload: identity `930b2d23…`, ancestry exit 0), the build is read as `matches`, not `differs` | §Reproduction line 12 (Expected: `"build":"matches"`); line 6 (deployed commit contains the feature HEAD); line 14 (root cause: only a prefix of HEAD reaches `matches`) | stdout of `decide-setup` on the step-1 payload showing `"build":"matches"` | [read] | locator | | O1 |
| FS-3 | A port listener whose git top-level is the environment's declared serving checkout (`servedFrom`) is accepted: holder is `declared-checkout` and no "held by a process in another checkout" problem is raised for it | §Reproduction line 12 (Expected: holder `declared-checkout`, no problems); line 9 (Actual: port 9800 problem naming `/Users/james/dev/forge`); line 14 (root cause: no notion of a checkout the owner declared as the environment's home) | stdout of `decide-setup` on the step-1 payload showing `"holder":"declared-checkout"` and no port-9800 problem | [read] | locator | | O1 |
| FS-4 | A listener whose git top-level is neither this checkout nor the declared serving checkout is still reported as `other-checkout` and raised as a problem, even when `servedFrom` is declared | domain-derived: line 14 locates the defect in the absence of a declared home, not in the other-checkout rule itself; accepting a listener from an arbitrary checkout would let the loop measure a build that is not this feature's, which is what the holder check exists to catch | stdout of `decide-setup` on the step-1 payload with the listener's top-level changed to a third path (e.g. `/tmp/some-other-checkout`), servedFrom unchanged: `"holder":"other-checkout"` and a "held by a process in another checkout" problem naming that path | domain-derived | locator | | O3 |
| FS-5 | An environment with no declared serving checkout behaves as it did before the fix: on the step-1 payload with `servedFrom` removed, the result is the line-9 result (`setup-failure`, build `differs`, holder `other-checkout`, both problems) | domain-derived: line 9 records today's behaviour on this payload, and line 14 confines the defect to products served from their own production checkout; an environment that declares no home gives no evidence a foreign listener or non-prefix build is legitimate, so its outcome must not move | stdout of `decide-setup` on the step-1 payload minus `servedFrom`: `"action":"setup-failure"`, `"build":"differs"`, `"holder":"other-checkout"`, and both problem messages from line 9 | domain-derived | locator | | O3 |
| FS-6 | A running build whose ancestry check shows it does NOT contain HEAD (ancestry exit code non-zero) is still read as `differs` and raised as a problem, even with `servedFrom` declared | domain-derived: line 6 makes containment of HEAD (ancestry exit 0) the fact that justifies `matches`; a deployed build that does not contain the feature HEAD is exactly the stale-build case the setup check exists to stop, so widening `matches` must not reach it | stdout of `decide-setup` on the step-1 payload with `identity.ancestry` exitCode set to 1: `"build":"differs"` and a "running build is from" problem | domain-derived | locator | | |
