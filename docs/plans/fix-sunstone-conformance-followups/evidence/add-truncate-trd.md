# TRD: add-truncate

**Source PRD**: None — small change decided in session

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | `truncate(text, max)` is exported from `src/text.js` and returns `text` unchanged when `text.length <= max` | your instruction, 2026-12-03 | yes |
| O2 | When `text.length > max`, the result is the text cut at the last word boundary at or before `max - 1` characters, followed by a single `…` (U+2026), and its length is at most `max` | your instruction, 2026-12-03 | yes |
| O3 | `truncate` throws a `RangeError` when `max < 1` | your instruction, 2026-12-03 | |
| O4 | node:test tests in `test/text.test.js` cover O1–O3 and pass under `npm test` | your instruction, 2026-12-03 | |

## Intended Change

Before [ran]: `src/text.js` exports only `slugify`; `npm test` runs 1 test and it passes.
`truncate` does not exist (`require('../src/text').truncate` is `undefined`).

After:

- `truncate('hello world', 20)` → `'hello world'` (fits, unchanged — same string returned).
- `truncate('hello world', 11)` → `'hello world'` (exactly `max` characters still fits).
- `truncate('the quick brown fox', 10)` → `'the quick…'`: the first `max - 1 = 9` characters are
  `'the quick'`, and the character after them is a space, so the cut lands on a word boundary
  and the whole 9 characters are kept. Length 10.
- `truncate('the quick brown fox', 12)` → `'the quick…'`: the first 11 characters are
  `'the quick b'`, which ends mid-word, so the cut moves back to the last whitespace and the
  trailing whitespace is dropped. Length 10 ≤ 12.
- `truncate('supercalifragilistic', 8)` → `'superca…'`: no word boundary inside the first 7
  characters, so the cut is a hard cut at `max - 1` (see OQ-1). Length 8.
- `truncate('anything', 1)` → `'…'` (`max - 1 = 0` characters kept).
- `truncate('x', 0)`, `truncate('x', -5)` → throws `RangeError`. The check runs before the
  fits-test, so `truncate('', 0)` also throws.
- For every input with `text.length > max`, `result.length <= max` and `result.endsWith('…')`
  with exactly one `…` appended.

## Decision

Implement `truncate` in `src/text.js` beside `slugify`, in the same style (`'use strict'`, a
one-line JSDoc, plain function, added to the existing `module.exports` object). Algorithm:
validate `max` (throw `RangeError` if `max < 1`); return `text` if `text.length <= max`;
otherwise take `head = text.slice(0, max - 1)`. If the character at index `max - 1` is
whitespace, the cut is already on a boundary — keep `head`. Otherwise cut `head` back to its
last whitespace character, if it has one. Strip trailing whitespace from the kept part, then
append `'…'`. If the head contains no whitespace at all (one long word), keep the hard cut at
`max - 1` characters rather than returning a bare `'…'`.

Rejected: cutting back only to the last whitespace *inside* `head` without looking at the
character after it — that drops a whole complete word when the cut already lands exactly
before a space (`'the quick brown fox', 10` would give `'the…'` instead of `'the quick…'`).

Length is measured in JavaScript string length (UTF-16 code units), matching how `slugify`
and the rest of the file treat strings; `…` counts as one.

## Non-Goals

- No change to `slugify` or its test.
- No Unicode grapheme or surrogate-pair awareness; no configurable ellipsis; no
  type coercion or validation of `text` beyond what `String` methods give.
- No new dependencies, no new files.

## Verification Artifacts

None apply — a pure string function in a library with no UI, data-rendering screen, design
or flow; the node:test suite is the verification.

## Verification Environment
**Environment**: local
**Refresh**: none declared — tests read the working tree
**Cannot be checked there**: nothing known

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | What should happen when the first `max - 1` characters contain no word boundary (one long word)? | Hard cut at `max - 1` characters plus `…`, so the result still carries text and stays ≤ `max` | owner-only |
| OQ-2 | Should a non-integer or non-number `max` (e.g. `2.5`, `NaN`) be rejected? | Only `max < 1` throws, as instructed; `NaN` is not rejected | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add `truncate(text, max)` to `src/text.js` and export it (1h) | O1, O2, O3 | None | `require('./src/text').truncate` is a function; `truncate('the quick brown fox', 12) === 'the quick…'`; `truncate('the quick brown fox', 10) === 'the quick…'`; `truncate('hello world', 11) === 'hello world'`; `truncate('abc', 0)` throws `RangeError`; `slugify` behaviour unchanged |
| FIX-002 | Add node:test tests for `truncate` to `test/text.test.js` (1h) | O4 | FIX-001 | Tests assert each example in Intended Change (fits unchanged, exact-length fit, cut on boundary, cut mid-word moved back, single long word hard cut, `max = 1` gives `'…'`, `RangeError` for `0` and a negative) plus `result.length <= max` on every truncated case; `npm test` passes; the new tests fail against the current `src/text.js` (where `truncate` is undefined) |

## Task Grounding

### FIX-001
- **Touches:** `src/text.js`
- **Reuse:** the file's existing pattern — `'use strict'`, one-line JSDoc, `module.exports = { slugify }` extended to `{ slugify, truncate }` [read]
- **Replaces:** nothing; `truncate` does not exist today [ran]
- **Follow:** the Decision section — check the character at index `max - 1` before cutting back, strip trailing whitespace, append exactly one `'…'`, hard-cut a single long word
- **Careful:** the `RangeError` check must come before the fits-test; `'…'` is one UTF-16 unit, so `max - 1` kept characters plus it is at most `max` [inferred]

### FIX-002
- **Touches:** `test/text.test.js`
- **Reuse:** the file's existing `node:test` + `node:assert` style, one `test(...)` per behaviour, `assert.strictEqual`; extend the existing `require('../src/text')` destructure to include `truncate` [read]
- **Replaces:** nothing; keep the `slugify` test [read]
- **Follow:** `npm test` runs `node --test test/` [read]
- **Careful:** use `assert.throws(() => truncate('x', 0), RangeError)` so a plain `Error` would fail the test [inferred]

## Could Not Verify

- OQ-1 and OQ-2 are assumptions, not instructions; the tests encode OQ-1's assumption.
