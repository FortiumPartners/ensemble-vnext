## Caller-only modes: `--chained --defer-close` and `--chained --close-deferred`

For callers only (see "Parse the caller-only modes" above). Under `--chained` the run ends with
exactly one `[STATUS: /audit-build] RETURN → …` line, the same shape `/implement-trd --chained`
uses, and it is the only terminator of either mode. **Print it, every time, as its own line of your reply text.**
A caller reaches these modes through a `Skill` call, which runs this command inline, in the caller's own session and turn:
no tool result carries the line back, so it exists only if you write it out. Print it once this
command's last step is done and before you go back to any of the caller's steps (its
`implement.json` write, its next stage). A caller recording the outcome in its own state file
does not replace the line, and neither does a readout, a STATE line or a summary of the run. Every exit that ends `COMMAND STUCK` standalone
ends `RETURN → STUCK: <why>` instead (the No TRD, `trd-guard`, gate-refusal and rerun-scope
exits). `--report-only` with either mode wins: nothing is recorded, deferred or closed.

```
[STATUS: /audit-build] RETURN → passed, close deferred
[STATUS: /audit-build] RETURN → re-audit needed
[STATUS: /audit-build] RETURN → cap reached
[STATUS: /audit-build] RETURN → open: <why>
[STATUS: /audit-build] RETURN → STUCK: <why>
[STATUS: /audit-build] RETURN → closed; PR <opened|updated|skipped|failed>: <url or reason>
[STATUS: /audit-build] RETURN → nothing to close
[STATUS: /audit-build] RETURN → stale: the TRD changed since the audit
[STATUS: /audit-build] RETURN → STUCK: close refused: <rows>
```

