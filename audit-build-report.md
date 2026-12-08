VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (the fix has a defect brief, not a PRD, so the code was checked against the TRD only); tests do not cover five of the seven folder names that make a --plugin-dir count as holding a plugin; the relative-path test checks only agents and hooks, so it does not prove "same content as the absolute form"; nothing tests that a nonexistent --plugin-dir under --rebase still ends with a REBASE_RESULT line; a scaffold run from the installed marketplace plugin cache was not tried

# Audit report: fix-scaffold-relative-plugin-dir

- Date: 2026-12-08
- Audited commit: a1c29649903d2e32d140d97a2377c8c9e3f6c996
- TRD: docs/TRD/fix-scaffold-relative-plugin-dir.md
- PRD: none
- Findings: 4 · applied: 1 · rejected: 0 · still unverified: 2 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-scaffold-relative-plugin-dir.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (the fix has a defect brief, not a PRD, so the code was checked against the TRD only); tests do not cover five of the seven folder names that make a --plugin-dir count as holding a plugin; the relative-path test checks only agents and hooks, so it does not prove "same content as the absolute form"; nothing tests that a nonexistent --plugin-dir under --rebase still ends with a REBASE_RESULT line; a scaffold run from the installed marketplace plugin cache was not tried

TRACEABILITY GAPS — built, but no test proves it
- The rule for which folders count as holding a plugin (DEC-HOLDS-PLUGIN). The loop at packages/core/scripts/scaffold-project.sh:291 lists agents-lib, agents, hooks, commands, skills-lib, skills and ../core/commands. Tests depend on agents-lib or skills-lib alone. A folder containing only agents/, hooks/, commands/, skills/ or a ../core/commands sibling works when run by hand, but no test covers any of those five, so deleting one would leave the suites green. Task FIX-001 covers this, so it goes to /implement-trd --reconcile.

UNTESTED-IN-PRACTICE — a test exists but proves less than the objective
- Relative --plugin-dir installs the same content as the absolute form (O1). The test "a relative --plugin-dir installs the plugin content" (scaffold-project.test.sh:435) checks 13 agent files and a non-empty hooks folder. That is exactly what FIX-001's acceptance criterion (a) asks for. It does not check commands, even though the original reproduction showed "Commands: 0 files". The test does fail against main, so it guards the root cause. By hand, the relative and absolute forms gave identical trees (diff -rq clean). Goes to /implement-trd --reconcile under FIX-001.
- Under --rebase, a bad --plugin-dir still ends with a REBASE_RESULT line (O3). The only new rebase test (rebase-engine.test.sh:160-164) uses an empty folder, and that test already passed on main. No test tries a nonexistent or unreadable folder through the new plugin_dir_error helper (scaffold-project.sh:268). By hand it exits 1 and its last line is the REBASE_RESULT error. Goes to /implement-trd --reconcile under FIX-001.

REJECTED THESE FINDINGS
- none. I re-opened scaffold-project.sh:260-300, scaffold-project.test.sh:430-500 and rebase-engine.test.sh:120-165 and 550-595, and all three test findings match the code.

NO ACTION
- The other 8 of 11 indexed requirements are built and tested. This includes FIX-002 (the v4.17.16 entry in the shipped-file hash list).

Could Not Verify, rewritten in docs/TRD/fix-scaffold-relative-plugin-dir.md:
- Removed: the row saying a ../core/commands sibling is accepted. The audit confirmed that behaviour, and its missing test is now the traceability gap above.
- Narrowed: the marketplace-cache row. I read the installed cache folder (~/.claude/plugins/cache/ensemble-vnext/full/4.17.16/). It holds hooks/, commands/, agents-lib/ and skills-lib/, so it passes the check. A scaffold run from that folder is still not exercised, because it is not an environment listed in verification.md.
- Added: the missing-PRD row.

Coverage of this audit: all 5 verifiers reported; no PRD was supplied, so validation against product requirements was not checked; 11 requirements and 2 tasks were indexed.
