# Retired passages of /verify-build

Passages removed from `/verify-build` when it was split into a core and step files
(`docs/TRD/split-verify-build-and-audit-build.md`, 2026-12-21). Each explains why the command
exists or how a past defect was found, and carries no rule a run must follow: the operative rules
are step 1a.1's automatic resume and the Readout's NEXT, which stay in the step files. The text is
as it stood at commit 35444848. Nothing here is read by the command.

---

## Why the command exists beside `/implement-trd`'s verification pass (lines 38-56)

The loop is the same loop — one `Workflow(verify-functional, …)` call, identical arguments,
identical outcomes. This command is `/implement-trd`'s Step 8 with nothing else attached.
Functional verification now runs **by default** inside `/implement-trd` (VCON O6), so this
command's reason for existing is no longer "the flag was never passed" — it is that **the
three commonest reasons to want the loop have nothing to do with running an implementation**:

- The implementation ran with **`--no-verify`** (opted out of the now-default pass) and you
  want the check now.
- The loop **crashed or was interrupted** (`outcome: null` in `verification-state.json`), and
  re-running `/implement-trd` to reach it would re-enter the phase loop over already-complete
  tasks. A run that ended **`stalled`** already finished — that is not this case; run
  `/refine-verification`, then this command, whose fix loop (below) runs that plan.
- You **fixed something by hand** — a credential, a config, the environment — and want to
  re-verify without touching implementation at all.

Running `/implement-trd --verify --resume` (the EXPLICIT flag, not the now-default behaviour)
covers the second case, but only because §3.6 step 0's composition gate skips the phase loop;
that is a subtle path to rely on for the ordinary act of "verify what is already built."

---

## Reported from the field, 2026-08-23 (lines 336-340)

**Reported from the field, 2026-08-23.** A run of `/implement-trd` with `--no-verify` was
followed by `/verify-build`, which stopped at `no definition produced` and declined to derive,
citing Step 8's reasoning. The reasoning was inherited without checking whether its premises
held here. They did not.
