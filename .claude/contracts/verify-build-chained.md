## `--chained`

**For callers, not for direct use.** `/plan --implement` on a sweep list runs
`/verify-build <sweep file> --chained` as one step of its own run, so this command must not
end that run. Honoured only when Step 1 resolved a sweep file, or a TRD with `--criteria`; with a TRD alone the
flag is ignored and none of this section applies. Under it:

- **Asks nothing, as in every mode.** Each environment needing one thing from the owner takes
  the default (its criteria resolve `not_verifiable`) and the need is recorded as a
  `verification.md` discovery exactly as the fix loop's step 2 records one (in
  `.claude/contracts/verify-build-fix-loop.md`; read only that step and run none of the rest). No
  `AskUserQuestion` reaches the owner (compare `/implement-trd` §3.7).
- **Still does the work.** Steps 1–5 run in full: the loop is dispatched, the report is
  written to `.trd-state/<slug>-sweep/verification-report.md` (a `--criteria` run: the
  `reverify/` report), and the evidence step in 3a
  (`.claude/contracts/verify-build-3-derive.md`,
  "After a satisfied sweep run, carry the evidence to the core") still runs for a sweep file,
  because the core feature's own run reads that evidence. A published report link, if any, is stated on
  its own line above the RETURN line.
- **Prints each owner-rules notice step 2's `resolve` returned**, one `owner-rules notice:
  <notice>` line each, above the RETURN line: there is no readout to carry them, so this is
  where the caller and the owner see them.
- **Prints each untestable note** in the definition, one `untestable objective: <objective text> (<id>): <why>`
  line each, above the RETURN line (a must-pass one adds "(must-pass, blocks satisfied)").
- **Ends with one line, not the readout:**

```
[STATUS: /verify-build] RETURN → <outcome>, <met> of <total> met
```

  `<outcome>` is the loop's outcome string exactly (`satisfied`, `unbuilt`, `stalled`,
  `stuck`, `insufficient-coverage`, `must-pass-unproven`, `setup-failure`, or a `not run` case), so the caller can test for exactly
  `satisfied`. For a setup failure the line is `RETURN → setup-failure, <met> of <total> met`;
  `/plan`'s sweep chain reads that exact string. This line is a sibling of `/implement-trd`'s `RETURN → chained by …` line.
- **Writes the records first.** After the report is on disk and immediately before the RETURN
  line, one `node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /verify-build --step "chained verification run"`
  (records-ref rule in command-completion.md); the run ends on another command's banner, so the
  records must be on the ref by then.
- **No banner, no `notify-complete.sh`, no `PushNotification`.** The caller owns the run's
  only terminator; `notify-complete.sh` would mark the run finished and switch off the
  autonomy judge for the rest of the chain.

