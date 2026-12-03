# Brief: optional beads tracking (F-14) — in-session delta only

The baseline source is item 14 of `docs/plans/sunstone-metrics/roadmap.md` (section
"### 14. Optional beads tracking"), with its design note
`docs/plans/sunstone-metrics/formats/formats-beads.md`. This brief does not restate them.
It records only what the /create-prd invocation of 2026-12-02 and the access pre-flight run
in the same session added.

## Settled

| What | Where it was settled |
|---|---|
| Scope is roadmap item 14 only. Every other item of the sunstone-metrics plan is built separately: reference it as existing or to-come, never build it. Item 14 builds on item "Sunstone mode switch and conformance kit" (ensemble.sunstoneMetrics, `packages/core/lib/sunstone-mode.js`, fixtures under `test/fixtures/sunstone/`), "Per-task start and end times" (started_at / completed_at per task in implement.json) and "Phase coverage in the checkpoint". | /create-prd arguments, "Builds on" and "Scope" lines |
| The design reference is formats-beads.md, all sections; section 6 is the command sequence. Sunstone scaffold fixture paths are cited there; samples live in `docs/plans/sunstone-metrics/samples/`. | /create-prd arguments, "Design" line |
| Sunstone reference: Sunstone-Partners/ensemble at commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac, read only (shallow clone outside this checkout; never modify, push to or open anything on it). Keep Apache-2.0 attribution for anything ported. | /create-prd arguments, "Design" line |
| Deferred: the live check needs br 0.6.0 installed on the machine running it. | /create-prd arguments, "Deferred" line |
| Standing owner rulings, 2026-12-02: beads tracking is optional, off by default; reporting alignment with Sunstone is critical, so metric output must match Sunstone's form; the Sunstone-identical mode writes Sunstone's own formats for every metric we can produce, and what we cannot produce is left out or empty, never imitated. | /create-prd arguments, "Standing owner rulings" |
| The PRD must settle one open choice the roadmap leaves: whether the hour estimate is an Est column in the task table or an (Nh) suffix on the description. | roadmap item 14 brief: "(an Est column or an (Nh) suffix, settled in the PRD)" |

## Measurements taken in this session (2026-12-02, this machine)

| Probe | Result |
|---|---|
| `which br` | not found — br is not installed |
| `which cargo` | `/opt/homebrew/bin/cargo` (cargo 1.93.0, Homebrew) |
| crates.io versions of `beads_rust` (API `/api/v1/crates/beads_rust/versions`) | 0.6.0 exists, published 2026-09-12, not yanked. Newer: 0.7.0 (2026-09-25), 0.7.5, 0.7.6 (2026-10-15, latest) |
| `cargo info beads_rust@0.6.0` | failed: `rustc -vV` aborts (SIGABRT) — dyld "Symbol not found" in `/opt/homebrew/Cellar/rust/1.93.0/lib/librustc_driver-*.dylib`, expected in `/opt/homebrew/Cellar/llvm/22.1.5/lib/libLLVM.dylib`. The Homebrew Rust toolchain on this machine is broken, so `cargo install beads_rust --version 0.6.0 --locked` would fail here until it is repaired (e.g. a rustup toolchain or a Homebrew reinstall). That is a machine fact, not a product requirement. |

## Superseded

none

## Raised, not adopted

none
