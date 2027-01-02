## Intended Change

Kind: change. Owner ruling 2027-01-01: documents are hosted in Forge from the project's files, and published to claude.ai only when asked.

Checkable outcomes:

1. The probe in the brief ("How to check", item 1) exits 0. It exits 1 today [ran 2027-01-02]: the ref holds `artifacts.json`, `record.json` and `report.md`, without `evidence/a.png`.
2. For each kind in the brief's table, `record` with an empty url stores the project-relative path, and recording again with a url keeps the path.
3. A generated design page links only frames that exist, by relative links, and still lists the boards of a design with no rendered frames.
4. Every command or contract section that can publish also records a path outside the publish condition, `audit-docs.md` included.
5. Live, in the fixtures environment: a `/task` run asking for a report with one image, publishing off; from a fresh clone with the records ref fetched, the report and its image are readable at the manifest path.
6. Jest, pytest and the BATS suites pass.

