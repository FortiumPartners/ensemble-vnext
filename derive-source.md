## Reproduction

### Steps
From the repository root: `T=$(mktemp -d); bash packages/core/scripts/scaffold-project.sh --plugin-dir packages/full "$T"`

### Actual
[ran 2026-12-08, HEAD 2987669c] exit 0, `Agents: 0 files`, `Commands: 0 files`, `Hooks: 0 files/dirs`. `--plugin-dir /nonexistent` and `--plugin-dir ''` also exit 0 with an empty `.claude/hooks/`.

### Expected
The same counts as `--plugin-dir "$PWD/packages/full"`; a bad path exits non-zero.

Root cause [read]: `scaffold_project` and `refresh_project` `cd` into the target before copying, so a relative `$PLUGIN_DIR` is read against the target. Only the `--rebase` branch of argument validation resolves it first.

