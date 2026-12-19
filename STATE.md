# Project state

Updated 20 Dec 2026, 1:25 AM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. When the user asks to continue, start at the first unchecked step in `PLAN.md`.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved on 19 Dec, changed by the user on 20 Dec. Read "Changes approved on 20 Dec" at the top of `PLAN.md` first; it holds the new limits, checklist and results.
- **Live site:** https://context-war-theta.vercel.app runs `69cd6ad`, deployed 12:50 AM, with GPT-OSS as main and Groq first. The sample was correct in 3.1 seconds. To roll back, use `context-gxy8usnco-divy-akash-guptas-projects.vercel.app` (19 Dec version, Gemini as main).
- **Not committed or deployed yet:** all code fixes since `69cd6ad`: `lib/clean.ts`, `lib/branches.ts`, `lib/names.ts`, `lib/dates.ts`, `lib/sources.ts`, the second check in `lib/recheck.ts`, the rate-limit fix, their tests, `eval/direct.ts` and `eval/rescore.ts`. Ask first.
- **Accuracy:** GPT-OSS scores 100 on two live rounds of 10 development cases (57.8 before any fixes), average 6.0 s, slowest 12.6 s. The fixes were written from those same 10 cases, so expect less on new ones. Details: "Second check and more fixes" in `PLAN.md`.
- **Load:** with 20 at once, the free credit's rate limit leaves 9 to the rule-based reader when Gemini is off. Judging sends one at a time.
- **Test set:** `eval/generate.ts` writes 40 development, 40 held-out and 20 variation cases. Never look at held-out failures; half of the variation cases use held-out wording, so don't tune on them either. No model has been run on the held-out cases.
- **Budgets:** $0.284 of the $1 testing limit used. 2 of 4 Gemini calls used; the other 2 come after 8 AM.
- **Next step:** see "Choosing the model" in `PLAN.md`. Wait for the Gemini Flash-Lite limits and confirmation that billing is off. Ask before testing other Gateway models and before the full 40-case run.
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** Gemini's limits and the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Waiting for the user's answer (asked 20 Dec, about 1:00 AM)
1. The per-minute and daily limits for `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`, and confirmation that billing is off. Each needs 10 to 20 calls, so also ask whether they count toward the 4-call Gemini cap. Check each model's lowest thinking setting in Google's docs first: both seemed to support `minimal`, but 3.8 Flash doesn't.
2. Permission to test three free-credit Gateway models on the same 10 cases, about $0.12 in total (estimates): `openai/gpt-5-mini` ($0.05), `google/gemini-2.5-flash` ($0.06), `alibaba/qwen4-35b-a3b` ($0.01).
3. Permission to commit the fixes to `build-agent` (same key checks, no push) and deploy them.

None of these is approved yet.

## Notes for the next session
**Commands**
- Unit tests, types, build: `npx vitest run`, `npx tsc --noEmit`, `npx next build`. All 178 tests and the build passed with the uncommitted code.
- Live comparison, never calls Gemini: `npx tsx --env-file=.env.local eval/bench.ts compare "Groq first + format,direct answer" 2`. Run it alone so the times are reliable. `bench.ts load 20` is the 20-at-once test.
- Score saved readings again, no model calls: `npx tsx eval/rescore.ts eval/.cache/bench-compare-1797709864622.json` (the newest 20 readings, 100 now). `bench-*.json` from 12:51 AM on can be used; older ones have no readings.
- Regression check on saved Haiku readings: `npx tsx eval/run.ts haiku eval/cases/dev.json` (should stay 100). If the prompt or schema changes, the cache misses and it calls Haiku again.
- Deploy: `npx --yes vercel@69.5.1 deploy --prod --yes --scope divy-akash-guptas-projects`.

**To test another Gateway model:** `lib/readers/gateway.ts` has the model name and provider order fixed for GPT-OSS, so both need to become options first. Single runs vary a lot (the same code scored 58.8 and 66.4), so use at least two rounds.

**Mistakes left:** none in the saved readings that code can fix. In the older 20, DEV-07 (24) and DEV-18 (80) still lose points because the model missed a record and those runs had no second check. The next real evidence is the full 40-case run, which needs the user's approval.

**Time budget:** the table is in `PLAN.md`. Timed-out calls seem to be billed too.

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **15**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
