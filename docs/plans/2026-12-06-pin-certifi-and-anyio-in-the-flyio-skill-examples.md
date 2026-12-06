---
Date: 2026-12-06
Session: cb2f7791-99a1-4fcb-81c0-f749f836fffd
Branch: deps/pin-certifi-anyio
Source: wondrous-foraging-lollipop-of-cb2f7791-99a1-4fcb-81c0-f749f836fffd.md
---

# Pin certifi and anyio in the flyio skill examples

## Context
zrgdd (cc-bus d5dd968d, 2026-12-06) reports 8 osv CRITICAL rows for ensemble-vnext in Titan's rerun
(`/Users/burkestudio/projects/titan/.scratch/lockaudit/rerun-1206.txt` lines 51-58). They are the last
Python-side items holding the ZRG CIO package. Each row is `transitive-guess`: the example
requirements files don't pin certifi or anyio, so osv guessed the newest version it knew, which
is vulnerable.

- certifi (GHSA-6q48-6c7w-9gw2 / PYSEC-2026-4320, compromised emSign CA roots): fixed in 2026.10.18.
  Flagged in background-worker, python-django-web, python-fastapi-async.
- anyio (GHSA-82r6-8w77-94w6 / PYSEC-2026-4025, TLS host name spoofing): fixed in 4.14.2
  (requires Python >= 3.10). Flagged in python-fastapi-async.

All three examples build on `python:3.12-slim`. They are documentation for the flyio skill;
nothing in this repo deploys them, so "deploy" in zrgdd's ask has no target here.
#233 (gunicorn 22) is already merged (James, 2026-12-05), so this PR is independent of it.

## Change
Worktree `/Users/burkestudio/projects/.worktrees/ensemble-vnext-pins` off `origin/main`,
branch `deps/pin-certifi-anyio`. Add explicit `==` pins at the current patched releases, under a
`# Security pins (transitive)` comment, matching the files' existing `==` style:

- `packages/skills/flyio/examples/background-worker/requirements.txt`: `certifi==2026.11.20`
- `packages/skills/flyio/examples/python-django-web/requirements.txt`: `certifi==2026.11.20`
- `packages/skills/flyio/examples/python-fastapi-async/requirements.txt`: `certifi==2026.11.20`, `anyio==4.14.2`

certifi 2026.11.20 is the latest on PyPI and is >= the 2026.10.18 fix. anyio 4.14.2 is the fixed release.

## Verification
1. Resolve each file with pip's resolver without installing: in a throwaway venv under
   `.scratch/`, `pip install --dry-run --ignore-installed -r <file>` for each of the three, exit 0
   (proves the new pins don't conflict, e.g. starlette under fastapi 0.109 needs anyio<5).
2. Re-run osv-scanner (if installed) on the three files; expect no certifi/anyio rows.
3. Open the PR (label `claude-session`, `Plan:` line pointing at this plan file), run
   `/loop-pr-review`, then once CI is green ask Burke the merge question (`Merge #N`, alone).
4. After merge: main CI green; cc-bus titan + zrgdd "merged" with the SHA and pinned versions,
   noting there is no deploy target.
