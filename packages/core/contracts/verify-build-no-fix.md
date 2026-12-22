## `--no-fix`

**`--no-fix` makes the run report-only**, even with a plan on disk: it runs Steps 1–5
once and stops there, exactly like the no-plan case in the `--fix [plan-path]` and `--resume`
section. The fix loop does not run, so its step file is not read.
