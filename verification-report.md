# Functional Verification Report: pr-cohort-review-metrics

**Source PRD**: docs/TRD/pr-cohort-review-metrics.md § Intended Change
**Success definition**: .trd-state/pr-cohort-review-metrics/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 26 total — 26 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 26 of 26 proven — uncovered: none
**Must pass**: 10 of 10 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | `pr-metrics.js metrics`, given on stdin the synthetic cohort (`capture/out-cohort/metrics-input-synthetic.json`) with `revertCommitsOnDefaultBranch: 2` added as the capture passed it, prints one compact JSON line plus a newline that equals the captured `metrics-output-synthetic.json` byte for byte, and exits 0 | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-2 | `pr-metrics.js metrics-compare`, given `{baseline: <the committed baseline file>, current: <the synthetic cohort with revertCommitsOnDefaultBranch 2>}`, prints the captured `metrics-compare-vs-committed-baseline.json` byte for byte in compact form, exit 0 | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-3 | `pr-metrics.js metrics-compare`, given the same committed baseline and the thin current cohort the capture used, prints the captured `metrics-compare-thin.json` byte for byte in compact form, exit 0 | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-4 | `capture/inputs/review-baseline-2026-10-27.json` is a verbatim copy of Sunstone's `docs/guides/review-baseline-2026-10-27.json` at commit c9a147fe | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-5 | `pr-metrics.js` exports `computeMetrics`, `compareCohorts` and `redact` as functions, alongside its CLI | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-6 | `pr-metrics.js` is a repository-local maintainer script: a freshly scaffolded project does not receive it | .trd-state/pr-cohort-review-metrics/evidence/fs6-run.txt | 1 |
| FS-7 | `redact` gives the same result as Sunstone's `pr-review-state.js` redaction for token-shaped strings, generic secrets and sensitive keys, and is applied to every result before printing | .trd-state/pr-cohort-review-metrics/evidence/fs7-run.txt | 1 |
| FS-8 | Output far larger than 64 KiB written to a pipe arrives whole: the exit code is set with `process.exitCode`, never `process.exit()`, so the output is not cut at 65,536 bytes | .trd-state/pr-cohort-review-metrics/evidence/fs8-run.txt | 1 |
| FS-9 | A `metrics` or `metrics-compare` result carrying `ok: false` is still printed and exits 0 | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-10 | An unknown subcommand prints `{"error":"Unknown subcommand ..."}` and exits 1 | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-11 | Unparseable stdin prints `{"error":"invalid JSON on stdin: <message>"}` and exits 1 | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-12 | An error thrown while computing prints `{"error": <message>}` with the message redacted, and exits 1 | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-3.txt | 1 |
| FS-13 | `first-review-latency`, given a `{prs}` payload, prints the runbook's per-PR first-review-latency records, hours computed as `(t − createdAt)/3600` over whole-second timestamps | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-14 | `open-to-merge`, given a `{prs}` payload, prints the runbook's per-PR open-to-merge hours, computed as `(t − createdAt)/3600` over whole-second timestamps | .trd-state/pr-cohort-review-metrics/evidence/fs-misc-1.txt | 1 |
| FS-15 | `capture/cohort-capture-rich.js` is committed and deterministic: run against the read-only Sunstone clone it writes `capture/inputs/metrics-input-rich.json` and Sunstone's outputs to `capture/out-cohort-rich/`, and a re-run reproduces the committed files unchanged | .trd-state/pr-cohort-review-metrics/evidence/fs15-run.txt | 1 |
| FS-16 | The rich cohort contains each of the 14 cases the first capture leaves at zero: `[bot]`-suffixed logins; `app/`-prefixed logins; the author's own reviews and comments, some earlier than any other response; empty bodies; a PR with a null author; reviews with `submittedAt: null`; PRs needing 5 or more fix rounds; a PR with 100 or more commits; a commit exactly at a review time; a ` Revert` title with a leading space; `findingResponses` in every class plus an unclassified one; an `incidents` count; a `bots` override; mixed tiers including upper-case | .trd-state/pr-cohort-review-metrics/evidence/fs16-run.txt | 1 |
| FS-17 | `pr-metrics.js metrics` over the rich cohort reproduces the rich capture's `metrics` output byte for byte, exit 0 | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-18 | Each of the 4 compare cases in the rich capture is captured and reproduced byte for byte by `pr-metrics.js metrics-compare`: a non-zero computed baseline against a smaller current, with targets graded by required reduction, some met and some not; a guardrail breach; a baseline file with no `pr_count`, reported as "cohort size or span was not recorded"; and a 20-PR cohort under 30 days | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-19 | `pr-metrics.js first-review-latency` over the rich cohort prints the stored output of the runbook's §3.1 `jq` recipe, `first-review-latency.jsonl`, byte for byte | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-20 | `pr-metrics.js open-to-merge` over the rich cohort prints the stored output of the runbook's §3.3 `jq` recipe, `open-to-merge-hours.txt`, byte for byte | .trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.txt | 1 |
| FS-21 | `collect` rejects a malformed `--since` or `--until` (not `YYYY-MM-DD`) or `--repo` (not `owner/name` of `[\\w.-]` characters) with a message and exit 2, and makes every external call through `spawnSync` with an argument array, each with `maxBuffer` set to 64 MiB | .trd-state/pr-cohort-review-metrics/evidence/fs21-23-run.txt | 1 |
| FS-22 | With no flags, `collect` uses `--until` = today (UTC), `--since` = 30 days before it, and `--repo` from `gh repo view --json nameWithOwner -q .nameWithOwner` | .trd-state/pr-cohort-review-metrics/evidence/fs21-23-run.txt | 1 |
| FS-23 | When the PR list is as long as `--limit` 1000, `collect` writes Sunstone's truncation warning to stderr | .trd-state/pr-cohort-review-metrics/evidence/fs21-23-run.txt | 1 |
| FS-24 | Each of the 3 ways a `gh` call can fail (non-zero status, a `spawnSync` error, output that is not JSON) stops `collect` with exit 1 and names the failing command on stderr, rather than dropping a PR and continuing | .trd-state/pr-cohort-review-metrics/evidence/fs24-25-run.txt | 1 |
| FS-25 | `collect` prints `{"prs":[...],"revertCommitsOnDefaultBranch":N}` as compact JSON plus a newline, which `metrics` reads unchanged; in each of 2 cases (`origin/HEAD` cannot be read; `--repo` names a repository other than the local `origin` remote's) it omits `revertCommitsOnDefaultBranch`, says why on stderr, and `metrics` then reports it as null | .trd-state/pr-cohort-review-metrics/evidence/fs24-25-run.txt | 1 |
| FS-26 | The fixtures housekeeping is in place and passes: `test/fixtures/sunstone/README.md` carries the new script's recipe, lists the two inputs under "Not outputs (inputs and helpers)" and notes that `capture/inputs/` and `capture/out-cohort-rich/` exist only in this copy; `test/helpers/sunstone-form.test.js` skips `capture/inputs/` and `capture/cohort-capture-rich.js` and passes with the baseline file present; `packages/core/scripts/pr-metrics.test.js` runs its checks through the CLI with byte comparison and passes | .trd-state/pr-cohort-review-metrics/evidence/fs26-jest.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

