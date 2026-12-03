# Sample subagent transcripts

Scrubbed samples of Claude Code subagent transcripts (`<session>/subagents/agent-<id>.jsonl`), used by
`packages/core/lib/agent-stats.test.js` and `packages/core/lib/run-trace-writer.test.js`.

- `sess-sample-1/subagents/agent-a1111111111111111.jsonl`: a normal agent (38 lines: 23 assistant lines, 15 distinct message ids, 14 tool calls), derived from a real file.
- `.../workflows/wf-sample/agent-a2222222222222222.jsonl`: a workflow agent that met one API error with status 429 and made no turn, derived from a real file.
- `agent-a3333333333333333.jsonl`: the first 16 lines of a1111, then a 429, a 403 and a 429 error line.
- `agent-a4444444444444444.jsonl`: two turns with no `effort` recorded. `agent-a5555555555555555.jsonl`: two turns on model `claude-opus-5-5[1m]`.

Scrubbing keeps the line types, ids, model, effort, usage, timestamps, `isApiErrorMessage` and `apiErrorStatus`; every
text, thinking block and tool input is replaced by a placeholder, and the session and agent ids are rewritten. No
user-directory path, address or credential remains. The directory layout (a `subagents` folder, `agent-<id>.jsonl`) is
what `readTranscript` requires of a path.
