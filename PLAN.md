# Context War: build plan

Saved 19 Dec 2026, 11:10 PM IST. All times are IST. "The user" is the person running this project; "you" is the Claude Code session reading this.

**Status:** the user approved this plan on 19 Dec and changed it on 20 Dec. [Schedule for the afternoon of 20 Dec](#schedule-for-the-afternoon-of-20-dec) comes first, then [Changes approved on 20 Dec](#changes-approved-on-20-dec), then the rest. When the user asks you to continue, start at the first unchecked step in the schedule. You don't need to ask for approval again, except where a step or the limits below say so.

**Deadline:** submissions close **20 Dec 2026, 8:45 PM**. The live URL must then stay up, on the submitted commit, until 27 Dec.

## Schedule for the afternoon of 20 Dec
Set by the user at 3:27 PM. This wins over everything below it, including the older [Steps](#steps).

**How judging works,** checked by the user on the hackathon page: cases come one at a time, up to 100, with a 30-second limit, between 21 and 26 Dec. The 30 judge points are product judgment, prompting skill (`PROMPTS.md`) and polish.

- [x] **1. Until 5:15 PM: find and fix bugs.** Live as `d38ae83` since 4:28 PM.
  - [x] Without AI, check: a newer final policy replacing an older one, a correction of a correction, cleared backlogs, a student known only by first name or roll number, marks on different scales, odd IDs, and fewer than 30 records.
  - [x] Write 25 harder cases in very different writing styles, without the old generator. The user will also send some from ChatGPT.
  - [x] Run them once. For each wrong answer, check the brief first, since the expected answer may be wrong. Fix only real bugs with general rules, then rerun the failed cases and all saved tests. Done at 3:48 PM: `eval/cases/hard.json` (25) and `eval/cases/extra.json` (29 more). Findings are in entry 19 of `PROMPTS.md`.
  - [x] Run the cases the user sends from ChatGPT. 15 in all: 98.4 on the first run, 99.2 after one fix (cite the registrar's record for the branch, not an ID card). EXT-15 stays marked wrong: the brief doesn't say whether to cite the failed half of an either/or rule.
  - [x] Add a test for each of the 14 fixes where it must not apply. 13 examples misfired and were corrected.
  - [x] Second held-out run, read by 3.5 Flash Lite, totals only: 94.3. The earlier code scores 97.2 on the same readings. The rule for companies with similar names caused 2.5 of the 2.9 points. With it corrected, the same readings score 96.8.
  - [x] The user approved that correction and the API deploy. After the deploy the API is frozen: change it only for a serious bug, and ask first.
- [x] **2. 5:15 to 7:15 PM: redesign the page.** Built, with "flip the verdict" (the two smaller cases). Live as `dd19b98` (glass theme). Don't touch the API after 5:15. Show the user a short design plan before building it. Include "flip the verdict", using saved results.
- [ ] **3. 7:15 to 7:45 PM:** deploy, do one live check, update the commit ID in the docs, then ask the user to make the repo public.

**Limits for today**
- At most **150 calls to 3.1 Flash Lite** (83 used by 4:45 PM; `eval/bench.ts` logs each call in `eval/.cache/gemini-calls.log`), because judging could start before tomorrow's reset at 1:30 PM. This replaces "no Gemini tests after 1:30 PM".
- Total credit spending stays under **$1** ($0.731 used by 4:45 PM). Show the user the count.
- The five open rules stay as they are unless the user brings answers from the organizers.
- Ask the user before any deploy or rule change. Add their decisions to `PROMPTS.md` along the way.

## Changes approved on 20 Dec
Set by the user at about 12:35 AM. Priority order: always return a valid answer, then accuracy, then speed.

**Spending:** at most **$1 of the free credit on testing in total**. No top-ups, no billing. Used so far: about $0.705.

- [x] **Groq check and 10-request load test first,** then report to the user before the full tuning run. Results are below.
- [x] *(Replaced.)* **Main model: GPT-OSS 120B.** Provider order Groq, Nebius, Baseten, using `order` and not `only`. Keep Groq only if its score is at least as good as the current setup. **Progress:** deployed at 12:50 AM as `69cd6ad`, with Groq first. **Replaced:** the user made 3.1 Flash Lite the main model at about 2:28 AM.
- [x] **Accuracy:** run the 40 development cases and tune on the mistakes. Done; see "Live results" and "Before and after the code fixes".
  - [x] Before returning `insufficient_info` for a missing record, do a second check: list the student's records and ask only about that requirement. Built in `lib/recheck.ts`; results are under "Second check and more fixes".
  - [x] Try low reasoning effort (already in use) and a shorter output format. Keep them only if the score holds.
  - [x] Compare with asking GPT-OSS directly for the answer and citations. On 10 cases, two rounds: 88.1 for our design, 67.8 for direct answers. Keep our design.
  - [x] When tuning is finished, run the 40 held-out cases **once** and show totals only. Done on the live site; see "Live results".
- [x] **Speed:** (live held-out run: 4.7 s on average, 10.5 s at most) under 8 seconds for most requests, never over 25, including the main call, retry, second check and backup. Show the user the time budget.
- [x] **Load:** 10 at once and 20 at once are done. At 20 the free credit's rate limit is hit; see "Second check and more fixes".
- [x] *(Superseded: the user made 3.1 Flash Lite the main model.)* **Gemini is backup only.** At most 4 calls, 60-second limit, lowest thinking setting. 2 are used; the other 2 come after 8 AM (`eval/gemini-check.ts` makes exactly 2). Make it the main model again only if it answers reliably in under 10 seconds, scores higher than GPT-OSS, and its daily limit covers judging.

### Results, 20 Dec, 12:40 to 12:45 AM
Run locally with Gemini switched off, so no Gemini calls were used.

**Same 10 development cases on each setup**

| Setup | Score | Average | Slowest | Cost |
|---|---|---|---|---|
| As committed in `c2f6b57` (gateway picks the provider) | 53.2 | 10.0 s | 16.3 s | $0.0150 |
| Gateway picks, plus the output format in the prompt | 64.1 | 8.5 s | 13.3 s | $0.0146 |
| Groq first, plus the output format in the prompt | 58.8 | 4.8 s | 13.7 s | $0.0255 |

Ten cases are few: one changed decision moves the average by 4 points or more.

**10 requests at once, Groq first, on 10 other development cases:** no rate-limit errors, average 5.6 s, slowest 11.4 s, $0.0190. Every answer came from GPT-OSS. Score 43.7. Groq gave the first answer for only 2 of the 10; the gateway sent the rest to other providers.

**What we learned**
- Groq works with the free credit. It sometimes rejects its own output for not matching the schema, and the gateway then moves to the next provider.
- Some providers don't enforce the output schema or show it to the model, so the prompt now describes the format (`shapeText`).
- The gateway's own provider timeouts only work with our own provider keys. `lib/readers/gateway.ts` therefore gives up after 7 seconds and asks again, starting from the next provider.
- Most mistakes are in reading branch rules, and in reporting conflicts that aren't there.
- **Gemini is slow, not down:** 11.8 s and 26.2 s on the two 30-record cases, 100/100 on both, no quote mismatches. `low` is its lowest thinking setting; `minimal` isn't supported. Starting it as backup after 12 seconds leaves it 13, which would have been too short for the second case.

### Choosing the model
Set by the user at about 12:48 AM. Use the most accurate option that stays under 25 seconds and has enough free quota for judging. The second best is the backup. Compare score, average time, slowest time and errors on the same 10 cases.

- [x] Fix the GPT-OSS mistakes in code with general rules (`lib/clean.ts`, `lib/branches.ts`, `lib/names.ts`, `lib/dates.ts`): branches, exact student names, lookalike companies, notice start dates, and conflicts only between two records with different values.
- [x] Compare with GPT-OSS answering directly (`eval/direct.ts`).
- [x] Compare with `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` on `minimal` thinking. Billing is off. Free limits: 15 a minute and 500 a day each. Gemini 3.8 Flash allows only 5 a minute and 20 a day, so it is no longer tested and stays the last AI backup.
- [x] Other Gateway models: GPT-5 mini, Gemini 2.5 Flash and Qwen4 35B. Results are under "Model comparison".
- [x] **The user chose the main model** at about 2:28 AM: 3.1 Flash Lite, then 3.5 Flash Lite, GPT-OSS, Gemini 3.8 Flash and the rule-based reader.

**Before and after the code fixes, scored on identical readings**

| Readings | Before | After |
|---|---|---|
| 10 readings used to find the mistakes | 66.4 | 91.0 |
| 20 fresh readings of the same 10 cases | 57.8 | 88.1 |

**Live, same 10 cases, two rounds each**

| Setup | Score | Average | Slowest | Errors | Cost |
|---|---|---|---|---|---|
| GPT-OSS reads, code decides (fixed) | 88.1 | 6.7 s | 20.2 s | 4 provider timeouts, all recovered | $0.0345 |
| GPT-OSS answers directly | 67.8 | 1.4 s | 3.8 s | none | $0.0099 |

All of these are the same 10 cases the fixes were written from, so expect less on new ones. Haiku's saved readings still score 100 on the 40 development cases with the new code.

**Mistakes left, all in reading:** a relevant record not reported (the planned second check is for this), an official record marked unofficial, a correction not marked as one, and a pending branch given a different field name.

### Second check and more fixes, 20 Dec, 1:15 to 1:25 AM
Local only, not committed or deployed. No Gemini calls.

**Added**
- `lib/recheck.ts`: the second check. It runs only when a requirement has no record, asks only about that requirement, and shows only the student's own records. It took 0.5 to 1.1 s in the benchmark. It gets 6 s at most, and if it fails, the first reading stands.
- `lib/sources.ts` and `lib/clean.ts`: recognise records issued by an office, correction wording, exemption records the model left out, pending values under a longer field name, "either A or B" read as "A and B", and which rule a notice changes.
- `lib/readers/gateway.ts`: after a rate limit, try again within 4 s even if the gateway asks for 60.

**Live, same 10 cases, two rounds each**

| Version | Score | Average | Slowest | Cost |
|---|---|---|---|---|
| Before (from the table above) | 88.1 | 6.7 s | 20.2 s | $0.0345 |
| Second check, source, correction and pending rules | 92.5 | 5.7 s | 15.8 s | $0.0391 |
| Plus the "or" and missing-exemption rules | 100.0 | 6.0 s | 12.6 s | $0.0395 |

The fixes were written from these same 10 cases, so expect less on new ones. The notice fix came later and was checked only on saved readings, all of which score the same or better with it.

**20 at once, on 20 other development cases**

| Version | Answered by GPT-OSS | Rule-based reader | Average | Slowest |
|---|---|---|---|---|
| Trusting the gateway's 60 s wait | 5 | 15 | 5.7 s | 15.5 s |
| Trying again within 4 s | 11 | 9 | 12.0 s | 25.0 s |

Every answer was valid. Gemini was switched off; on the live site it would be tried before the rule-based reader. Judging sends one request at a time, so this limit shouldn't matter there. On the 20 cases not used for tuning, GPT-OSS got 10 of 11 right in the second run; the miss is now fixed.

**Time budget, 25 s in total**

| Step | Limit |
|---|---|
| First provider | 7 s |
| Second provider | 7 s |
| Last provider | whatever is left |
| Second check, only for a missing record | 6 s |
| Gemini starts as backup | after 12 s without a clean reading |
| Last resort: rule-based reader | at 25 s, or sooner if every model has failed |

### Model comparison, 20 Dec, 1:30 to 2:25 AM
Run locally, before this code was committed.

**Live, one round, before the newest fixes**

| Model | Same 10 cases | Average | Slowest | Errors | Other 30 cases |
|---|---|---|---|---|---|
| GPT-OSS | 100 | 5.3 s | 11.2 s | 0 | 98.7 |
| 3.5 Flash Lite | 100 | 2.9 s | 4.8 s | 1 | 97.8 |
| 3.1 Flash Lite | 94.0 | 3.4 s | 5.7 s | 0 | 97.8 |
| Gemini 2.5 Flash (Gateway) | 100 | 8.3 s | 16.1 s | 0 | not run |
| GPT-5 mini | 100 | 18.0 s | 21.6 s | 0 | not run |
| Qwen4 35B | 82.4 | 13.2 s | 25.8 s | 2 | not run |

GPT-OSS's "other 30" include DEV-24, which had already been used for a fix. Without it: 98.6.

**Skipped records, one change at a time**
1. Code finds every official record about the student or drive that the reading ignored, and a model is asked about just those. **Kept:** first readings alone score 94.8 to 98.4 on 40 fresh cases, and 100 with this check.
2. Two models reading at once. **Removed:** no gain over change 1 (both 100 on the fresh cases).
3. Smaller batches. **Not tried:** nothing was still being skipped after the fixes.
4. The other Flash Lite model does the second check (`crossCheck`). Same score, but faster and spreads the calls over two limits.

**Fresh cases at judging speed.** `eval/generate.ts fresh <seed>` makes new cases from the development wording only. 40 cases, back to back, no pacing:

| Chain | Cases | Score | Average | Slowest |
|---|---|---|---|---|
| 3.5 Lite, 3.1 Lite, GPT-OSS | seed 4000 | 96.1 | 4.9 s | 16.0 s |
| 3.1 Lite, 3.5 Lite, GPT-OSS | seed 4000 | 96.4 | 3.9 s | 10.0 s |
| Second chain after fixing those misses | seed 5000 | 100 | 3.8 s | 11.9 s |
| The same, with `crossCheck` | seed 5000 | 100 | 3.5 s | 6.8 s |

At this speed the per-minute limits are hit a few times per 40 cases, and another model takes over. The fresh cases use the same wording and case types as the development ones, so the held-out score may be lower.

**Chosen by the user:** 3.1 Flash Lite as main, then 3.5 Flash Lite, GPT-OSS, Gemini 3.8 Flash and the rule-based reader. Use `crossCheck` and start the backup after 7 s. The demo page should use saved results, and GPT-OSS only for visitors' own cases.

**Also changed:** the app's own time limit is now 23 s, because one request took 25.8 s. Once a backup has started, the first complete answer wins.

### Live results, 20 Dec, 2:30 to 2:35 AM
Sent to the live URL, running `264e62a`, with `eval/live.ts`.

| Test | Score | Decisions | Evidence | Average | Slowest | Answered by |
|---|---|---|---|---|---|---|
| 40 held-out cases, one at a time, run once | 100 | 100% | 60/60 | 4.7 s | 10.5 s | 3.1 Flash Lite 40 |
| 20 development cases at once | 97.0 | 95% | 59/60 | 4.1 s | 7.9 s | 3.1 Flash Lite 15, 3.5 Flash Lite 4, GPT-OSS 1 |

All 60 answers were valid. The one miss at 20 at once was DEV-13. Sent again three times, it was right each time. The likely cause is under "When the second check fails"; `eval/live.ts` now prints the full reply when a development case goes wrong. The held-out cases were written by our own generator, so the judges' cases may still be harder. `eval/live.ts` refuses to run them a second time.

### When the second check fails, 20 Dec, about 2:55 AM
Tested with fake errors only (`eval/outage.ts`, `tests/recheck.test.ts`). With the notice missed and every follow-up call failing, DEV-13 gives the same wrong answer and score as in the live test.

- [x] A limited or failing model is replaced at once. A silent one gets company from the next after 3 s, and the first answer is used. 12 s at most for each check, within the 23 s total.
- [x] Re-reading a notice, checking the student's records and retrying a bad quote no longer depend on each other.
- [x] If no model can answer, plain code reads the skipped records (`readRulesByCode`, `findByCode`). The trace says so.
- [x] Every follow-up call failing, on 456 saved readings: 6 wrong decisions before, 1 after. The one left is from Qwen, which the app doesn't use.

The decision rules in `lib/decide.ts` are unchanged. Live as `97ecb5d` since 3:11 AM; the official sample and DEV-13 were both correct there.

**From here on, change the judged endpoint only to fix a real bug** (set by the user).

### Product page, 20 Dec, 2:35 AM onwards
- [x] Proof view (`app/desk.tsx`, `app/proof-view.tsx`, `lib/proof.ts`): the verdict, each requirement, the cited records with the key words marked, and a reason for every record set aside.
- [x] Six saved development cases in `app/samples.json`, written by `eval/save-samples.ts`. Opening them calls no model.
- [x] Visitors' own cases go to `app/api/demo/route.ts`, which uses GPT-OSS only. Limits: 30 records, 600 characters each, 4 checks a minute per visitor and 60 per server instance. Instances don't share memory, so these limits are approximate.
- [x] Commit and deploy the page. First live as `a584b3e`.
- [x] `VISITOR_CASES=off` switches off visitors' own cases after a redeploy.

## What we're building
A live endpoint, `POST /api/context-war`. It gets a question and 30 short records, decides whether a student is `eligible`, `ineligible` or `insufficient_info` for a placement drive, and cites the one to five records that prove it. A product page explains the answers.

Read these first. They hold the official wording:
- [problem-1-context-war.md](problem-statements/problem-1-context-war.md): the full problem statement, checked against the live page on 19 Dec
- [organizer-clarifications.md](problem-statements/organizer-clarifications.md): the organizers' answers
- [submission-and-judging.md](problem-statements/submission-and-judging.md): what to submit and how it's judged

## Limits set by the user
- **Zero cost.** Free tiers only: no paid APIs, no top-ups, and no billing on the Gemini project. One agreed exception: a card goes on file in Vercel, because the free AI Gateway credit needs one. Buy nothing, and keep auto top-up off.
- **Accuracy comes first.** Don't add providers just to have more fallbacks.
- **Protect Gemini's quota.** At most 150 calls to 3.1 Flash Lite on the afternoon of 20 Dec; see the schedule at the top.
- **Ask first** before starting the Gemini tests (show the call total), before creating the public GitHub repo, and before committing. The GitHub repo is private; only the user decides when it becomes public.
- **If time runs short,** drop attack mode first, then "flip the verdict".
- Never put keys in chat or in the repo. For local runs they go in `.env.local`, which is gitignored. The live site needs the same two keys as environment variables in the Vercel project.

## Rules

### Official
From the problem statement and the organizers' reply.
- A final policy replaces its draft. A draft never counts as the final policy.
- An official notice replaces the clause it amends. Cite the policy and the notice when the answer relies on both.
- An official correction replaces the earlier record.
- One proven disqualifier means `ineligible`, even if other records are missing or conflicting. Cite the final policy and the one disqualifying record.
- If two equally official values conflict and **both fail**, that is a proven disqualifier: `ineligible`, citing the final policy and **one** failing record.
- With no disqualifier, a missing record or a conflict between equally official records means `insufficient_info`.
  - Missing: cite the final policy plus any record showing the gap, such as "result pending". If nothing mentions it, cite the policy alone.
  - Conflict: cite the final policy and both conflicting records.
- Otherwise `eligible`, citing the final policy and the records proving each requirement.

**Scoring per case:** a correct decision earns 40. Evidence earns up to 60: 120 × matching IDs ÷ (IDs submitted + IDs expected). Duplicate, unknown or missing IDs, or more than five, score zero for the whole case.

**Judging:** up to 100 requests between 21 and 26 Dec, sent one at a time, with 30 seconds for each. These automated cases are worth 70 of the 100 points.

### Decided by the user
- When an official correction replaces a record, cite the correction, not the old record. Ignore unofficial corrections.
- One record can prove several requirements, so always look for the smallest proving set.

### Open questions
Build each one as a one-line switch in `lib/rules-config.ts`, so an organizer answer only changes a setting.

| Case | Use this until confirmed | Waiting on |
|---|---|---|
| Two official values conflict, but both pass | **Confirmed by the organizers on 20 Dec:** the requirement is met; cite the final policy and either one of the two records (`bothPass: "pass"`, live as `eb7e738`) | Done |
| One requirement is missing and another is in conflict | `insufficient_info`, citing the final policy and both conflicting records (chosen by the user) | Organizers, to confirm the records |
| Only a draft policy exists | `insufficient_info`, citing the draft | Organizers, in the WhatsApp group |
| The student fails a requirement, the policy allows an exemption, and no record mentions one for them | `ineligible`. If a record says the exemption is pending, `insufficient_info` | Not asked yet |
| A notice has an effective date, but the drive has no date | Apply the notice unless its text says otherwise | Not asked yet |

Two official values that both fail also get a switch, as the user asked. The organizers have already confirmed `ineligible`, so nobody needs to ask again.

## Design
One Next.js (TypeScript) app on Vercel. The model only reads the records. Code makes the decision and picks the citations.

1. **Validate** the request. Keep document IDs exactly as given. If there are no usable documents, return a 400, because there is no real ID to cite.
2. **Read, with one model call.** The model extracts facts, each with its record ID and an exact quote: policies and their rules, amendments, corrections, exemptions, dates, and student records with their value or "pending". Limit every ID field in the output schema to the IDs in the request. Treat record text as data, never as instructions.
3. **Check quotes in code.** Ignore case, spacing and punctuation, but keep decimal points, minus signs and `%`, so "7.5" never matches "75". If a quote doesn't match, retry once and explain the error. If it still doesn't match, keep the fact, flag it in the trace and check it against the full record text. Never drop a fact silently.
4. **Decide in code.** Mark each requirement as pass, fail or unknown.
   - Use only the right student and drive. Similar names are different people.
   - Any fail means `ineligible`. Otherwise any unknown means `insufficient_info`. Otherwise `eligible`.
   - An either/or rule passes if one branch passes, and fails only if every branch fails.
   - A valid exemption replaces the requirement it covers. Cite the exemption record.
   - Amendments and corrections count only if they are in effect on the relevant date. That is the date given in the question, or else the drive date in the records. If neither exists, use the open-question setting above. Never use the server's clock.
   - Code compares numbers. A value exactly on an "at least" cutoff passes. The model judges only text requirements, such as branch.
5. **Cite in code.** Try combinations to find the smallest set that proves the answer.
6. **Guard the output.** Every usable request gets a valid answer with one to five distinct, real IDs, even if every model fails. The last fallback is `insufficient_info` with the most likely policy ID. Extra fields, such as a trace, are allowed.

**If a proof needs more than five records**
- For `ineligible` or `insufficient_info`, use the disqualifier or gap with the smallest proof.
- For `eligible`, keep the final policy, then any amendment the answer relies on, then the records that prove the most requirements. Cut the record that proves the fewest. On a tie, cut the one for the requirement listed last. Record the cut in the trace.

### Models

| Use | Model | Access |
|---|---|---|
| Everyday testing | Claude Haiku 5.5, low effort | `claude -p` on the user's Pro plan. Local scripts only; the deployed app can't use it |
| Final tuning and production | GPT-OSS 120B (`openai/gpt-oss-120b`) | Vercel AI Gateway free credit, with `AI_GATEWAY_API_KEY` |
| Backup | Gemini 3.8 Flash, free tier | Direct, with `GEMINI_API_KEY` |
| Last resort | Rule-based reader | Plain code, used only if both models fail |

Groq is now used as a provider through the Gateway, not with its own key.

**Which model is main:** Gemini 3.1 Flash Lite, chosen by the user on 20 Dec. Backups in order: 3.5 Flash Lite (which also does the second check), GPT-OSS, Gemini 3.8 Flash, the rule-based reader. The table above and the switching notes below are older; the code is in `lib/pipeline.ts`.

**Switching, within one request** (written with Gemini as main; GPT-OSS is main now, so swap the two)
- On any Gemini limit error, switch to GPT-OSS immediately.
- If Gemini fails in another way or is silent for about 12 seconds, start GPT-OSS. Still prefer Gemini's answer if it arrives in time.
- If both are rate limited, wait briefly and retry before using the rule-based reader.
- Cap the whole request at 25 seconds.

**Remembering limits:** Vercel instances don't share memory, so each one must handle limit errors by itself. After a per-minute limit, that instance skips Gemini for the delay Google gives, or 60 seconds if none is given. After a daily limit, it skips Gemini until midnight Pacific, which is 1:30 PM IST in December. A new instance may make one failed call before it learns this.

## Tested so far
No project code or tests exist yet. These checks were done on 19 Dec.

**Haiku on the Pro plan works.** Three made-up cases with 30 records each were sent one at a time, asking directly for the answer:

| Result | Value |
|---|---|
| Correct decisions | 3 of 3 |
| Correct citations | 0 of 3 |
| Time per case | 4.8 to 5.6 seconds |
| Output tokens per case | 519 to 817 |

It returned sentences instead of IDs, and in the "missing" case it also cited requirements that had passed. That is why the schema must limit IDs and why code picks the citations. Three cases are too few to measure accuracy.

The command used, with the case JSON sent on stdin:
```
claude -p --model claude-haiku-5-5 --effort low --tools "" --safe-mode --strict-mcp-config \
  --no-session-persistence --system-prompt "<prompt>" --output-format json --json-schema '<schema>'
```
The answer is in the `structured_output` field of the result.

**Read in provider docs, not tested live**
- Gemini 3.8 Flash tokens are free on the free tier. Its request limits show only in the user's AI Studio account.
- The free Gateway credit covers GPT-OSS 120B, but not Haiku 5.5 or Gemini 3.8 Flash.
- GPT-OSS should cost about $0.15 to $0.55 per 100 cases. That is an estimated 900 to 3,300 cases on the $5 monthly credit. The user still has to confirm the balance.
- The Gateway's free rate limit isn't published, so only a live test can show whether it's enough.

**Not tested yet:** Gemini, GPT-OSS, Vercel deployment, and this plan's extraction design.

**Tools on this machine:** Node 24, npm, pnpm, Python 3.12, and a logged-in `gh`. The Vercel CLI isn't installed, so use `npx vercel`.

## Steps
*Most boxes below were never ticked, because the plan changed on 20 Dec. `STATE.md` and the schedule at the top win. Steps that were replaced are marked; the rest are done unless `STATE.md` lists them as open.*

Times are targets. Three are fixed: Gemini testing ends at 1:30 PM, features stop at 6:00 PM and submissions close at 8:45 PM on 20 Dec. Tick each step when it's done, and keep `STATE.md` current.

### Tonight, 19–20 Dec
- [x] **By 12:30 AM: stub live.** Live at https://context-war-theta.vercel.app. Create the Next.js app with `POST /api/context-war`. It validates the request and returns a valid placeholder answer with a real ID. Ask the user to log in by typing `! npx vercel login`, then deploy, then test the live URL with the sample request. *Needs: Vercel login.*
- [x] By 12:30 AM: add entry 08 to `PROMPTS.md` about this planning round. The user's exact messages are in `.prompt-log/raw.md`.
- [x] By 2:00 AM: build the rule-based reader, decision, citations and output guard, with the unit tests listed under [Checks](#checks). Deploy when the sample returns `eligible` with D1, D3 and D5.
- [ ] By 3:00 AM: add the Gemini, GPT-OSS and Haiku readers, the quote retry and model switching. Tests can use fake model responses until the keys arrive. Then ask the user to add both keys to the Vercel project, and deploy. *Live calls need: both API keys.* **Progress:** both models have now answered real cases. Still to do: deploy the 20 Dec changes.

### Morning, 20 Dec
- [x] By 8:00 AM: write the test set. Every case has 30 records: 40 development, 40 held-out and 20 extra variations. Include pairs where one changed fact flips the answer. Put any teammate-written cases in the held-out set.
- [ ] By 9:45 AM: tune on the development cases with Haiku. Compare this design with simply asking the model for the answer, and keep whichever scores higher. Cache results to save the Pro limit. **Progress:** this design scored 100 on all 40 development cases with Haiku. The direct-answer comparison has not been run; it could only tie on these cases.
- [ ] *(Replaced by the 20 Dec changes.)* By 10:00 AM: fill in the Gemini call table below with the real limits, show the user the total, and **wait for their go-ahead.** If the daily limit can't cover judging plus 30 spare, make GPT-OSS the main model now and run the live tests below on it. *Needs: Gemini's limits.*
- [ ] *(Replaced: tune on GPT-OSS.)* 10:00 to 11:15 AM: do the final tuning on Gemini, using development cases only. Deploy the tuned version before the next step.
- [ ] *(Needs rechecking with the user: the held-out cases may run only once, and Gemini has a 4-call cap.)* 11:15 AM to 12:15 PM: run the 100-request test on the live URL, one request at a time: 40 held-out, 40 development and 20 variations.
- [ ] 12:15 to 12:45 PM: send 10 requests at once, then 20 at once, to the live URL.
- [ ] By 1:00 PM: score GPT-OSS on the same 40 held-out cases through the Gateway, then confirm the main model with the rule under [Models](#models). If GPT-OSS also scores clearly higher, tell the user.
- [ ] **1:30 PM: Gemini testing is over.** The daily quota resets here.

### Afternoon and evening, 20 Dec
*(Replaced by the schedule at the top.)*
- [ ] From 1:30 PM, don't change the prompt or decision code unless it's to fix a bug or apply an organizer's answer. If you do, rerun the unit tests, then check the development cases with Haiku.
- [x] *(Built early, at about 2:45 AM; not deployed.)* 1:30 to 4:00 PM: build the product page with the proof view, which shows why each record was used or ignored. Use saved results for sample cases and GPT-OSS for visitors' own cases, so they can't use up Gemini's quota.
- [ ] 4:00 to 5:00 PM: add "flip the verdict", the smallest change that reverses the answer.
- [ ] 5:00 to 5:45 PM: add attack mode, where a visitor adds a fake message or edits a record.
- [ ] **6:00 PM: stop adding features.** Rerun the unit tests and make one or two final Gemini checks on the live URL.
- [ ] By 7:15 PM: scan for secrets. Finish the README (inputs, outputs, deployed commit, "nothing pre-built") and `PROMPTS.md`.
- [ ] By 7:30 PM: ask the user, then create the public GitHub repo and push. Check that the live URL runs the commit named in the README.
- [ ] By 8:00 PM: the user submits the repo link, live URL and `PROMPTS.md` under "Your entry".
- [ ] **8:45 PM: submissions close.** Make no deployments after submitting, until 27 Dec.

### Gemini calls to approve
The limits are still unknown, so this is a draft.

| Gemini calls | Expected | Worst case |
|---|---|---|
| 100-request live test, including the 40 held-out cases | 100 | 100 |
| Simultaneous tests (10 + 20) | 30 | 30 |
| Up to one retry per request | about 13 (a 10% guess) | 130 |
| **Reserved before any tuning** | **about 143** | **260** |
| Final tuning, including its retries | whatever is left | whatever is left |

All of this falls in one quota day. If the daily limit can't cover it, tell the user what you would cut before starting.

Use held-out results only to report accuracy and choose the main model, never to tune prompts or rules.

## Checks

**Unit tests**
- One record proves two requirements.
- Either/or rules: one branch passes, every branch fails, one branch is missing.
- Exemptions: granted, pending, not mentioned.
- Amendments before and after their effective date.
- Quotes that differ only in spacing or punctuation match; "7.5" and "75" don't; a failed quote triggers one retry and is never dropped.
- A proof that needs more than five records.
- A disqualifier alongside missing or conflicting records.
- A requirement missing while another is in conflict: cites the policy and both conflicting records.
- An official correction is cited instead of the old record; an unofficial one is ignored.
- Two conflicting official values: both fail, both pass.
- A CGPA exactly on the cutoff, similar names, and instructions hidden in records.
- Only a draft policy exists.
- Gemini per-minute and daily limit errors, each starting with a fresh instance.
- Every rule switch in each of its settings.
- The scorer gives 100, 88 and 85 for the problem statement's three examples.

**Accuracy:** report the official score, decision accuracy and evidence score for each model and case type, with held-out results shown separately. Read every wrong case.

**Always valid:** turn each model off, then both, and feed in broken model output. Every response must have one to five distinct, real IDs.

**Live URL:** every response arrives within 30 seconds. Report response times and which model answered.

**Page:** check it at desktop and phone widths.

## Files to create
- `app/api/context-war/route.ts` (judged endpoint), `app/api/demo/route.ts` (visitors' cases), `app/page.tsx`
- `lib/`: `schema.ts`, `prompt.ts`, `pipeline.ts`, `quotes.ts`, `decide.ts`, `cite.ts`, `guard.ts`, `rules-config.ts`, `readers/gemini.ts`, `readers/gateway.ts`, `readers/rules.ts`
- `eval/`: `cases/`, `score.ts`, `run.ts`, `readers/claude-cli.ts`
- `tests/`, `.env.example`

## Needed from the user

| What | Needed for | Latest |
|---|---|---|
| Vercel login, when asked | Stub deployment | Tonight |
| Card added in Vercel, nothing bought, auto top-up off | Free GPT-OSS credit | 3:00 AM, or first thing in the morning |
| `GEMINI_API_KEY`, from a project with billing off, in `.env.local` | Gemini | 3:00 AM, or first thing in the morning |
| `AI_GATEWAY_API_KEY`, in `.env.local` | GPT-OSS | Same |
| Both keys added as environment variables in the Vercel project | Live model calls | Before the first live model test |
| Free credit balance shown in Vercel | Confirming GPT-OSS can cover judging | 10:00 AM |
| Gemini 3.8 Flash requests-per-minute and requests-per-day limits from AI Studio | Call total and choice of main model | 10:00 AM |
| Organizers' answers to the open questions | Rule switches | As soon as they arrive |
| The two unasked questions sent to the group | Rule switches | As soon as possible |
| 15 to 20 test cases written by a teammate from the problem statement alone (optional) | Held-out set | 8:00 AM |
| Approval of the Gemini call total | Gemini tests | 10:00 AM |
| Approval to create the public repo | Submission | 7:30 PM |
