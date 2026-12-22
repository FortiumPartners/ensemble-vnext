# Prompt-size reduction: measured result and before/after behaviour (feature F-5)

Measured 2026-12-21 and 2026-12-22 on Claude Code 2.1.354, model claude-sonnet-5-5 in every headless run. "Before" is v4.17.19 (commit 2b58ee6e); "after" is main at 0ccb4e68, which holds all four features of this plan (#287 implement-trd split, #289 create-trd and create-prd split, #290 briefs and contracts by path, #291 verify-build and audit-build split) **and also** fix-always-loaded-context (#288, merged before #289 to #291).

## Verdict

**PASS against the bar** (no dimension worse than run-to-run spread; at least one better than it), with the improvement concentrated in one place and two measures that lean the wrong way.

- **Improved, beyond the spread on both sides: tokens in the main conversation at the start of each command.** /implement-trd: **108,060 tokens before, 36,795 after** (-71,265, -65.9%; six full runs a side; spread 2 tokens before, 9 after). On the implement-only runs (eight a side): 131,842 before, 60,580 after (-71,262, -54.1%; spread 2,440 before, 1,303 after). /create-prd 66,532 to 58,176 (-12.6%); /create-trd 51,023 to 35,940 (-29.6%, but one of six new runs started at 59,859, so that one does not clear the new side's own spread). The command text that enters the conversation at invocation fell from 315,544 to 54,172 bytes per feature (-82.8%, zero spread on the old side).
- **Equal within noise: total tokens and wall-clock time.** Total tokens per full feature: 14.53M before, 13.70M after (-5.7%); per fixed-TRD run 12.38M before, 12.71M after (+2.6%). Neither is outside the spread (ranges overlap). Wall time for the whole feature: 672 s before, 751 s after (+11.7%, ranges 562-782 and 647-850, overlapping); /implement-trd alone 365 s before, 356 s after (-2.5%).
- **Quality: not worse, slightly better.** 26 of 26 commands on the after side ended with the banner as the last line plus the four-section readout, against 22 of 26 before. In the four before-side misses the banner was written but followed by a closing paragraph. No mid-command pauses, no discipline-stop blocks, every run built every task, passed its tests, passed audit and was verified, and wrote its records, on both sides.
- **Two measures lean worse but cannot be separated from noise at these run counts:** /create-prd wall time (119 s before, 182 s after; 3 of 6 after runs took 243-281 s, the slowest before run took 184 s) and main-conversation cached-read tokens on the fixed-TRD runs (+6.8%).

**Size, plainly: the owner-facing expectation of about 120 KB per feature was not reached.** A normal feature now puts a median **334,806 bytes** into the main conversation (was 426,723; -21.5%), best run 233,783. The commands got small at invocation but a normal run then reads nearly every step file. Details in section 3.

How "the bar" was applied: the spread of a measure on one side is max minus min over that side's runs; a difference is "beyond the spread" when the medians differ by more than both sides' spreads. Where ranges simply do not overlap, I say "separated" and treat that as weaker evidence.

## 1. What was run

| Arm | Plugin and fixture | Runs |
|---|---|---|
| before | scaffolded from a checkout of v4.17.19 (worktree of tag, plugin dir packages/full there) | 6 full runs (PRD, TRD, implement to closed) and 8 implement-only runs |
| after | scaffolded from this branch at main 0ccb4e68 | 6 full runs and 8 implement-only runs |

Each full run is three headless sessions in one fresh git repository: /create-prd with one fixed sentence (a small text-utils library: slugify and truncate), /create-trd on the PRD it wrote, /implement-trd on the TRD it wrote (default flags: code review, audit, functional verification, close). Authoring differs run to run (1 to 3 tasks), so I added the **implement-only** set: the same PRD and TRD (taken unmodified from a before-side run's "after create-trd" commit) copied into 8 fresh projects per side, then /implement-trd. Up to four sessions ran at once, before and after sides interleaved. Verification environment file identical on both sides. Two before-side and one after-side processes did not exit after printing their result; I killed those after 90 s idle and timed commands from first event to result record, not to process exit (see issues).

Counting rules: **bytes into the main conversation** = the command text that arrived as the user message after the slash command, plus every skill body that entered later (the audit command via Skill), plus every Read (or cat) of a contracts/ file, counting each re-read, measured as the tool result as the model received it (includes line-number prefixes, about +5%). **Tokens** = per assistant message id, once, from its usage block (input, cache creation, cache read, output); "fresh" leaves out cache reads. **Starting tokens** = input plus cache creation plus cache read of an agent's first assistant message, the same definition as packages/core/scripts/token-usage.js startsOf. Subagent transcripts come from the project transcript folders, agent type from each agent's .meta.json.

## 2. Static sizes, bytes (wc -c)

| File | before (2b58ee6e) | after core | step files after (count, bytes) |
|---|---|---|---|
| create-prd | 39,052 | 15,335 | 3 files, 13,080 |
| create-trd | 61,773 | 19,862 | 2 files, 14,664 |
| implement-trd | 215,682 | 19,962 | 17 files, 201,731 |
| audit-build | 49,160 | 14,543 | 9 files, 38,870 |
| verify-build | 77,496 | 16,150 | 12 files, 68,082 |
| task-delegation | 11,980 | task-implementer 6,345 + task-delegation 6,034 | (implementers read only the first) |

Cores of the five typical-feature commands: 377,647 before, 69,702 after (-81.5%); with verify-build 455,143 before, 85,852 after (-81.1%). Core plus every step file is not smaller: implement-trd is 221,693 after against 215,682 before (+2.8%), the cost of the read-this-file instructions.

## 3. Bytes that actually entered the main conversation, per feature

Full runs, six per side (every run's value is in the per-run table in section 6):

| Measure | before median (range) | after median (range) | change |
|---|---|---|---|
| command text at invocation (3 commands) | 315,544 (315,544-315,544) | 54,172 (54,172-54,178) | -82.8% |
| step-file reads (every read counted) | 14,916 (0-20,111) | 252,425 (151,402-254,400) | +1,592% |
| audit command body (it enters twice per run) | 96,263 (96,263-96,263) | 28,209 (28,209-28,209) | -70.7% |
| **total** | **426,723 (411,807-431,918)** | **334,806 (233,783-336,781)** | **-21.5%, ranges separated** |

Implement-only runs, eight per side: 325,585 (324,326-328,072) before, 295,902 (245,618-298,662) after, -9.1%, separated. Per command in the full runs, /create-prd 38,903 to 21,706 (-44.2%), /create-trd 61,307 to 19,396 (-68.4%), /implement-trd 326,513 to 293,704 (-10.0%).

**Why about 120 KB was not reached.** (1) A normal run uses nearly every step: 23 to 26 reads, 14 step files plus the audit-build step files, because preflight, parse, derive, delegation, phase loop, checkpoint, review and audit, verification and completion all happen on the default path. Only the optional text (beads, chained, resume, reset, deferred) is skipped. (2) Three step files are large: implement-trd-8-verify 49,621 bytes, implement-trd-9-completion 33,630, implement-trd-3-derive 17,133. (3) Re-reads add up: implement-trd-4-phase-loop, task-delegation and audit-build-chained were each read twice in the run I broke down (fx-new-1), and the audit body enters twice. (4) The split moved bytes later; it did not remove them. The 120 KB figure would need the large step files cut, not only separated. This plan's own roadmap warned of this ("passing files by path helps the verification stages and does little for ordinary implementers").

## 4. Starting tokens

Starting tokens by agent type, all 14 runs a side pooled (6 full and 8 implement-only), n = agents:

| agent type | n before | before median (range) | n after | after median (range) | change |
|---|---|---|---|---|---|
| fork | 4 | 78,136 (75,890–79,829) | 1 | 69,111 (69,111–69,111) | -11.6% |
| workflow-subagent | 115 | 36,537 (35,785–46,527) | 123 | 36,627 (35,845–46,659) | 0.2% |
| product-manager | 32 | 38,421 (37,996–40,912) | 32 | 38,481 (38,057–40,938) | 0.2% |
| technical-architect | 23 | 41,165 (39,803–43,977) | 21 | 41,171 (39,863–43,514) | 0% |
| backend-implementer | 52 | 41,025 (39,924–42,740) | 51 | 39,472 (39,443–42,823) | -3.8% |
| general-purpose | 14 | 40,520 (40,501–40,553) | 14 | 40,578 (40,561–40,601) | 0.1% |
| verify-app | 41 | 41,665 (41,408–45,408) | 36 | 41,815 (41,648–44,889) | 0.4% |
| lead (main conversation), create-prd | 6 | 66,532 (65,239–66,537) | 6 | 58,176 (56,883–58,181) | -12.6% |
| lead (main conversation), create-trd | 6 | 51,023 (51,019–51,024) | 6 | 35,940 (35,932–59,859) | -29.6% |
| lead (main conversation), implement-trd | 14 | 129,976 (108,060–131,845) | 14 | 59,928 (36,792–60,583) | -53.9% |

Reading it: every kind of subagent starts at about the same size before and after (within 1% except backend-implementer, -3.8%, and the fork type, 4 agents against 1); the savings are in the lead session, whose first message now follows a far smaller command text. Fixture subagents start at 36,000-42,000 tokens, not the 78,000+ of this repository's 30-day figures (under 3,000 characters: 78,296 over 215 agents, up to 121,316 over 55 agents above 50,000 characters), because a fixture project has no large CLAUDE.md or notes. The two sets are not comparable and the fixture floor is not a claim about this repository. Sample sizes above are agents, not runs.

## 5. fix-always-loaded-context: merged, and not credited here

It **had merged** (#288, merge commit 2cbbf26b, before #289, #290 and #291). So the "after" arm contains its effect and "before" does not. In the fixture its effect is visible in the always-loaded files: .claude/rules plus CLAUDE.md = 46,246 bytes before, 26,455 after (-19,791, -42.8%). I measured no third arm (main without #288), so I cannot split the lead-session start savings exactly. Estimate only: 19,791 bytes is roughly 5,000 to 6,000 tokens, against measured lead-start savings of 8,356 (create-prd), 15,083 (create-trd) and 71,265 (implement-trd); so most of the implement-trd saving is the command text, and for create-prd the two are of similar size. **Subagent starting tokens did not move at all** (table above), so #288 shows no effect on subagent starts in these fixtures.

## 6. Before and after behaviour, three dimensions

### 6.1 Quality (every command, 6 full + 8 implement-only runs per side)

| Measure | before | after |
|---|---|---|
| commands ending with COMMAND COMPLETE as the last line and all four readout sections | 22 of 26 (full 17/18, implement-only 5/8) | 26 of 26 |
| banner written but followed by more prose | 4 of 26 | 0 of 26 |
| mid-command pause or question to the user | 0 | 0 |
| discipline-stop judge blocks (stop-hook summaries seen) | 0 (104) | 0 (99) |
| runs with all tasks built | 14 of 14 | 14 of 14 |
| runs with tests passing (node --test, fail 0) | 14 of 14 | 14 of 14 |
| audit verdict | 14 of 14 passed: 10 "safe to proceed", 4 "proceed with caveats" | 14 of 14 passed: 12 "safe to proceed", 2 "proceed with caveats" |
| verification satisfied | 14 of 14 | 14 of 14 |
| verification needed a second iteration | 2 of 14 | 0 of 14 |
| records written (implement.json, closed.json, artifacts.json, records ref) | 14 of 14 complete | 14 of 14 complete |
| command process failed to exit after its result (killed by me) | 5 of 26 | 2 of 26 |

Difference in the banner measure is 4 versus 0 of 26 each; with that many runs this is suggestive (one-sided exact probability about 0.055), not established. Nothing on the after side did worse than the before side on any quality measure.

### 6.2 Wall-clock time, seconds (first event to result record)

| Measure | before median (range) | after median (range) | change |
|---|---|---|---|
| /create-prd (6 runs) | 119 (109-184) | 182 (109-281) | +53.6%, not beyond spread |
| /create-trd (6) | 189 (161-218) | 206 (180-234) | +9.0% |
| /implement-trd, full runs (6) | 365 (277-431) | 356 (334-373) | -2.5% |
| whole feature, full runs (6) | 672 (562-782) | 751 (647-850) | +11.7%, not beyond spread |
| /implement-trd, fixed TRD (8) | 440 (386-535) | 435 (407-583) | -1.1% |

### 6.3 Tokens

| Measure | before median (range) | after median (range) | change |
|---|---|---|---|
| total, full runs (6) | 14.53M (12.31M-15.73M) | 13.70M (13.28M-14.24M) | -5.7% |
| total, fixed TRD (8) | 12.38M (11.39M-14.10M) | 12.71M (11.73M-15.27M) | 2.6% |
| main conversation, full | 8.95M | 8.32M | -7% |
| main conversation, fixed TRD | 8.13M | 8.65M | 6.4% |
| subagents, full / fixed | 5.36M / 4.19M | 5.22M / 4.08M | -2.7% / -2.6% |
| fresh tokens (non-cache-read), full / fixed | 1,640,041 / 1,175,151 | 1,642,537 / 1,120,238 | 0.2% / -4.7% |
| output tokens, full / fixed | 104,061 / 75,192 | 102,138 / 72,388 | -1.8% / -3.7% |
| starting tokens | see section 4 | | |

Why totals do not follow the starting tokens: cache-read tokens dominate and are charged at a large discount; the lead's step-file reads (about 250 KB) are added to the conversation mid-run and ride in the cache on every later turn, which eats most of the saving from the smaller opening.

### 6.4 Every run

Full runs, before:

| run | wall s: prd / trd / impl | feature wall s | banner-last+readout | questions | judge blocks | tasks built | tests pass | verification | audit verdict | records (impl,closed,artifacts,ref) | bytes into main conversation | total tokens | main | subagents | fresh (non-cache-read) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| old-1 | 120 / 186 / 372 | 678 | 3/3 | 0 | 0 | 2/2 | 38/38 | satisfied 11/11 | safe to proceed — ever | 1111 | 424,901 | 15.12M | 9.84M | 5.27M | 1,603,275 |
| old-2 | 109 / 218 / 431 | 758 | 3/3 | 0 | 0 | 3/3 | 33/33 | satisfied 14/14 | safe to proceed — ever | 1111 | 431,918 | 15.73M | 10.20M | 5.54M | 1,693,353 |
| old-3 | 124 / 161 / 277 | 562 | 2/3 | 0 | 0 | 1/1 | 15/15 | satisfied 10/10 | safe to proceed — ever | 1111 | 411,807 | 12.31M | 7.55M | 4.77M | 1,485,378 |
| old-4 | 112 / 167 / 334 | 613 | 3/3 | 0 | 0 | 2/2 | 22/22 | satisfied 8/8 | safe to proceed — ever | 1111 | 423,877 | 13.19M | 8.17M | 5.02M | 1,628,870 |
| old-5 | 117 / 191 / 358 | 666 | 3/3 | 0 | 0 | 2/2 | 17/17 | satisfied 9/9 | safe to proceed — ever | 1111 | 431,675 | 14.28M | 8.82M | 5.46M | 1,651,211 |
| old-6 | 184 / 199 / 399 | 782 | 3/3 | 0 | 0 | 3/3 | 23/23 | satisfied 11/11 | safe to proceed — ever | 1111 | 428,545 | 14.79M | 9.08M | 5.71M | 1,707,965 |

Full runs, after:

| run | wall s: prd / trd / impl | feature wall s | banner-last+readout | questions | judge blocks | tasks built | tests pass | verification | audit verdict | records (impl,closed,artifacts,ref) | bytes into main conversation | total tokens | main | subagents | fresh (non-cache-read) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| new-1 | 109 / 208 / 366 | 683 | 3/3 | 0 | 0 | 1/1 | 25/25 | satisfied 12/12 | safe to proceed — ever | 1111 | 334,806 | 14.24M | 9.30M | 4.93M | 1,525,956 |
| new-2 | 121 / 180 / 346 | 647 | 3/3 | 0 | 0 | 2/2 | 11/11 | satisfied 9/9 | safe to proceed — ever | 1111 | 233,783 | 13.59M | 8.44M | 5.15M | 1,680,749 |
| new-3 | 243 / 234 / 373 | 850 | 3/3 | 0 | 0 | 1/1 | 26/26 | satisfied 10/10 | safe to proceed — ever | 1111 | 334,703 | 13.83M | 8.16M | 5.67M | 1,661,906 |
| new-4 | 113 / 226 / 338 | 677 | 3/3 | 0 | 0 | 1/1 | 21/21 | satisfied 11/11 | safe to proceed — ever | 1111 | 336,781 | 13.28M | 8.12M | 5.15M | 1,676,225 |
| new-5 | 281 / 203 / 334 | 818 | 3/3 | 0 | 0 | 3/3 | 15/15 | satisfied 10/10 | safe to proceed — ever | 1111 | 336,052 | 13.82M | 8.54M | 5.28M | 1,623,168 |
| new-6 | 278 / 186 / 372 | 836 | 3/3 | 0 | 0 | 2/2 | 18/18 | satisfied 10/10 | safe to proceed — ever | 1111 | 334,806 | 13.49M | 8.20M | 5.29M | 1,537,080 |

Implement-only runs, before (fixed TRD, 3 tasks):

| run | wall s: prd / trd / impl | feature wall s | banner-last+readout | questions | judge blocks | tasks built | tests pass | verification | audit verdict | records (impl,closed,artifacts,ref) | bytes into main conversation | total tokens | main | subagents | fresh (non-cache-read) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| fx-old-1 | – / – / 495 | 495 | 1/1 | 0 | 0 | 3/3 | 30/30 | satisfied 14/14 | proceed with these cav | 1111 | 327,780 | 12.84M | 8.41M | 4.43M | 1,315,978 |
| fx-old-2 | – / – / 391 | 391 | 1/1 | 0 | 0 | 3/3 | 28/28 | satisfied 15/15 | safe to proceed — ever | 1111 | 327,679 | 11.39M | 7.77M | 3.62M | 1,092,317 |
| fx-old-3 | – / – / 410 | 410 | 0/1 | 0 | 0 | 3/3 | 26/26 | satisfied 14/14 | safe to proceed — ever | 1111 | 324,326 | 13.15M | 9.47M | 3.68M | 1,067,289 |
| fx-old-4 | – / – / 535 | 535 | 0/1 | 0 | 0 | 3/3 | 31/31 | satisfied 14/14 | proceed with these cav | 1111 | 328,072 | 11.68M | 7.43M | 4.25M | 1,157,980 |
| fx-old-5 | – / – / 448 | 448 | 1/1 | 0 | 0 | 3/3 | 28/28 | satisfied 14/14 | proceed with these cav | 1111 | 325,596 | 13.11M | 8.98M | 4.13M | 1,219,597 |
| fx-old-6 | – / – / 431 | 431 | 0/1 | 0 | 0 | 3/3 | 32/32 | satisfied 14/14 | proceed with these cav | 1111 | 325,574 | 14.10M | 9.63M | 4.47M | 1,198,619 |
| fx-old-7 | – / – / 386 | 386 | 1/1 | 0 | 0 | 3/3 | 33/33 | satisfied 14/14 | safe to proceed — ever | 1111 | 324,805 | 11.51M | 7.84M | 3.67M | 1,094,064 |
| fx-old-8 | – / – / 469 | 469 | 1/1 | 0 | 0 | 3/3 | 31/31 | satisfied 15/15 | safe to proceed — ever | 1111 | 324,521 | 11.93M | 7.47M | 4.46M | 1,192,322 |

Implement-only runs, after:

| run | wall s: prd / trd / impl | feature wall s | banner-last+readout | questions | judge blocks | tasks built | tests pass | verification | audit verdict | records (impl,closed,artifacts,ref) | bytes into main conversation | total tokens | main | subagents | fresh (non-cache-read) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| fx-new-1 | – / – / 437 | 437 | 1/1 | 0 | 0 | 3/3 | 30/30 | satisfied 14/14 | safe to proceed — ever | 1111 | 298,662 | 15.27M | 11.11M | 4.16M | 1,117,182 |
| fx-new-2 | – / – / 436 | 436 | 1/1 | 0 | 0 | 3/3 | 35/35 | satisfied 14/14 | safe to proceed — ever | 1111 | 295,410 | 13.78M | 9.66M | 4.11M | 1,113,043 |
| fx-new-3 | – / – / 407 | 407 | 1/1 | 0 | 0 | 3/3 | 32/32 | satisfied 15/15 | safe to proceed — ever | 1111 | 293,704 | 12.50M | 8.54M | 3.95M | 1,130,295 |
| fx-new-4 | – / – / 437 | 437 | 1/1 | 0 | 0 | 3/3 | 36/36 | satisfied 14/14 | safe to proceed — ever | 1111 | 245,618 | 13.89M | 9.87M | 4.03M | 1,104,345 |
| fx-new-5 | – / – / 433 | 433 | 1/1 | 0 | 0 | 3/3 | 27/27 | satisfied 15/15 | safe to proceed — ever | 1111 | 297,891 | 11.73M | 7.85M | 3.88M | 1,099,231 |
| fx-new-6 | – / – / 409 | 409 | 1/1 | 0 | 0 | 3/3 | 32/32 | satisfied 14/14 | safe to proceed — ever | 1111 | 296,412 | 12.92M | 8.75M | 4.16M | 1,142,762 |
| fx-new-7 | – / – / 414 | 414 | 1/1 | 0 | 0 | 3/3 | 28/28 | satisfied 15/15 | proceed with these cav | 1111 | 293,561 | 12.40M | 8.21M | 4.19M | 1,148,902 |
| fx-new-8 | – / – / 583 | 583 | 1/1 | 0 | 0 | 3/3 | 34/34 | satisfied 14/14 | proceed with these cav | 1111 | 296,393 | 12.09M | 8.04M | 4.05M | 1,123,293 |

## 7. Paths the happy run does not reach (after side only, one run each)

| Path | Result |
|---|---|
| /implement-trd then killed mid phase 1 (two tasks in progress), then --resume | resume ran 523 s and ended COMMAND COMPLETE with readout: 3 of 3 tasks, 34/34 tests, audit passed, verification satisfied 13/13, feature closed. It re-read 24 step files, including implement-trd-2-resume-flags. It re-dispatched the half-done phase as the contract says. |
| --reconcile on an already closed feature (a file deleted) | stopped at the closed-feature check in 15 s, changed nothing, told the owner to delete closed.json: by design. |
| --reconcile after reopening (closed.json removed, src/truncate.js deleted) | 415 s, COMMAND COMPLETE with readout. Restored the file, 38/38 tests, verification 15/15, audit passed with caveats, feature closed. 26 step reads. |
| verification finds a gap and debugs it (/verify-build after a one-line break in truncate) | 346 s, COMMAND COMPLETE with readout. Found 4 failing criteria, the Debug stage restored the guard, verification satisfied 14/14 on iteration 2, tests 30/30. The fix was left uncommitted, and the run said so. |
| /audit-build standalone on a closed feature | 36 s, COMMAND COMPLETE: re-audit, scope unchanged, earlier verdict stands, nothing re-run, records ref written. |
| /create-prd and /create-trd after their split | covered by the 6 full after runs: 12 of 12 ended with banner and readout; /create-prd read its two step files (brief and session-fidelity) every time; /create-trd read none. |

None of these was run on the before side, so none of them can show a regression against it.

## 8. Forced compaction in the middle of /implement-trd

Interactive fixture session (tmux), Claude Code **2.1.354**, model Sonnet 5.5. /implement-trd on the fixed TRD; when phase 1 had finished and the lead had ended its turn awaiting the derive agent and the phase workflow, I typed /compact. Transcript: `/Users/james/.claude-seats/fortium/projects/-private-tmp-forge-tmp-51d10258-acbf-4a35-ad29-563e2f7e3319-claude-501-s-202635224818-scratchpad-runs-cmp-2/ec519cda-a98b-46ab-bba8-eda4b979eb0c.jsonl`; extract in compaction-evidence.json.

- **Compaction:** trigger manual, 141,733 tokens before, 28,111 after (took 32.4 s).
- **The core came back whole.** The invoked_skills attachment holds the implement-trd command at 19,389 characters. The file's body is 19,378 characters (19,962 bytes with its header); the re-attached text starts and ends with the same 200 characters as the file.
- **The session re-read its step files before going on.** Its first turn after the compaction began with the resume banner, one Bash call to the dispatch ledger, then in 9 seconds it Read implement-trd-4-phase-loop (the step it was in), 5-checkpoint, rerun-scope, 6-state, 10-stuck-errors, 3-delegation, 3-parse and 1-preflight, and only then dispatched phase 2 (05:03:39). Before step 7 it read implement-trd-7-review-audit (05:04:14). The run finished normally: 3 of 3 tasks, audit passed, verification 14/14, feature closed, banner and readout correct.
- **Nothing found lost or skipped after the compaction.**
- **Re-attachment limit on 2.1.354: 60,000 characters per skill, not 20,000.** I invoked two throwaway skills, 90,000 and 30,000 characters (numbered marker lines, in the fixture only), then compacted: the 90,000-character skill came back as exactly 60,000 characters ending "[... skill content truncated for compaction; use Read on the skill path if you need the full text]"; the 30,000-character one came back whole (30,177 with its header). Four skills were restored together (60,000 + 30,177 + 13,991 + 19,389 characters), so no shared budget below about 123,000 characters showed. This matches the 60,000 seen on 2.1.347 to 2.1.353 in the transcripts the roadmap cites. Consequence: the old implement-trd (214,364 characters) would have come back cut to 28%; the new core and every step file are far under the limit.

## 9. Follow-ups (nothing here was acted on)

1. **A normal run reads about 250 KB of step files, so per-feature bytes fell 21.5%, not to about 120 KB.** Evidence: 23 to 26 step reads in every after-side /implement-trd run; implement-trd-8-verify (49,621 bytes), 9-completion (33,630) and 3-derive (17,133) are the large ones. A further cut means trimming those files or reading them in parts. Owner decision.
2. **Step files not read although the step ran (instruction skipped).** After-side /implement-trd runs where a default-path step file has no read in the lead's transcript: implement-trd-8-verify.md in new-2 and fx-new-4 (verification still ran and was satisfied; fx-new-4 also skipped 8-verify-intro), implement-trd-5-checkpoint.md in fx-new-1 (checkpoint commit still made). 3 of 14 runs. Transcripts: runs/new-2, runs/fx-new-4, runs/fx-new-1 under the scratchpad, implement-trd.jsonl.
3. **/create-prd wall time looks slower after the change.** After side 109, 121, 243, 113, 281, 278 s; before 120, 109, 124, 112, 117, 184 s. Same number of turns; the extra time is spent inside the author workflow (a 117 s gap after the workflow started in new-3). Cause not found; could be load, since the slow runs coincided with four concurrent sessions and hung processes. Re-measure alone.
4. **Main-conversation cached-read tokens on the implement-only runs are 6.8% higher after** (8.39M against 7.85M, ranges overlap). Plausible cause: the step text read mid-run is re-read from cache on every later turn. Not separable at 8 runs a side.
5. **Re-reads inside a run:** implement-trd-4-phase-loop, task-delegation and audit-build-chained read twice in one run (fx-new-1); the audit-build body enters the main conversation twice in every run on both sides (48,139 and 48,124 bytes before, 14,112 and 14,097 after). The second audit body alone is about 14 KB; the re-read step files add about 22 KB in fx-new-1.
6. **A command process can stay alive after its final result** under --print with the background wait ceiling off: before side 5 of 26 commands, after side 2 of 26; I killed them after 90 s. Not caused by this plan (seen on both sides), but it makes unattended timing unreliable.
7. **Reconcile refuses a closed feature even with --reconcile** (it tells the owner to delete closed.json). By design; noting it because a reopened run needs a manual step. Only the after side was tried.
8. **/create-trd's lead started at 59,859 tokens in one run (new-5) against 35,932-35,940 in the other five.** Cause not looked into.

## 10. Issues with the measurement itself

- Run counts: 6 full and 8 implement-only runs a side. Three runs could not separate the difference from noise on total tokens or wall time, so I ran more; at these counts they still overlap.
- The first attempt at the compaction session was started without the fortium account's config folder, so for about 7 minutes it ran under the machine's default Claude login (the interactive session, folder .claude/projects/...-cmp-1). I killed it and discarded its result; it used the other account's quota and left a folder-trust entry for the throwaway fixture folder in that account's settings. Everything reported above comes from the fortium account.
- Model: headless runs and the compaction session used claude-sonnet-5-5; the discarded first session had a different default model.
- The before side was run at v4.17.19 exactly; the after side is the merged branch HEAD, which also carries this task's plan documents (no code).
- 126 subagent transcripts with no agent-type file or no usage block (nested workflow agents) are left out of section 4.
