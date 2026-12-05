## Reproduction

### Steps
1. Over 14 days Forge sessions raised 129 permission dialogs; 91 (71%) were Claude Code's built-in dangerous-removal check, which asks a person even in bypass-permissions mode and refuses on its own after about two minutes, failing the step. All 91 came from scratch-folder cleanup: 51 from `rm` in the same command as a heredoc or unparseable quoting, 24 from `rm` inside `bash -c` (traced: an implementer task's own Bash call `bash -c "rm -rf <scratch>; mkdir -p ...; git init ..."`, refused 114 s later), 15 from a glob or built-up variable target (`rm -f $F/*`, `rm -rf $D`). [reported, not reproduced here]
2. `grep -nE 'rm -rf "\$WORK" &&' packages/core/commands/audit-docs.md` prints line 49: `rm -rf "$WORK" && mkdir -p "$WORK"`, in one block that builds WORK from RUN_DATE and RUN_ID. Line 205 (finish step) tells the run to `rm -rf "$WORK"` unguarded. [ran] Nothing ties any of the 91 dialogs to this block; it is the one removal Ensemble runs itself, so it is fixed as a cleanup of the same shape, not as a demonstrated cause.
3. `grep -c ':?}' packages/core/commands/implement-trd.md packages/core/workflows/sweep.js packages/core/workflows/verify-functional.js` prints 0 for each: none of the prompts that dispatch implementers, fixers, exercisers or the debugger says how to remove a folder. The verification lane note (verify-functional.js:683-687) says the agent "MUST tear it down" and nothing about how. [ran]

### Actual
Ensemble's own audit-docs setup block, and agents following prompts with no removal guidance, issue removal commands in shapes the check stops on; unattended steps fail after ~2 minutes.

### Expected
Every removal Ensemble runs or tells an agent to run is `rm -rf "${d:?}"` or `rm -rf <literal path>`, as a command by itself (not in `bash -c`, not chained, never with a heredoc), never on a glob; where a folder is only scratch, it is made with `mktemp -d` and left. A test holds the line.

Root cause: [inferred] — the shapes in the dialog log match Claude Code's dangerous-removal heuristics; the dialog itself cannot be raised from this machine (it happens in Forge's sessions). The missing guidance and the audit-docs shapes are [ran].

