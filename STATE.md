# Project state

Updated 20 Dec 2026, 12:50 AM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. When the user asks to continue, start at the first unchecked step in `PLAN.md`.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved on 19 Dec, changed by the user on 20 Dec. Read "Changes approved on 20 Dec" at the top of `PLAN.md` first; it holds the new limits, checklist and results.
- **Live site:** https://context-war-theta.vercel.app still runs the 19 Dec version, with Gemini as main. Opening a case there calls Gemini, which counts toward the 4-call cap, so don't test on it until GPT-OSS is deployed as main.
- **Code:** GPT-OSS is now the default main model, Groq first, with a 7-second timeout per provider. Committed locally on `build-agent`, not deployed. There is no GitHub remote.
- **Biggest problem: accuracy.** GPT-OSS scored 53 to 64 on 10 development cases and 44 on 10 others. Most mistakes are in branch rules and false conflicts. Haiku scored 100 on all 40 and Gemini 100 on both long cases, so the decision code is fine when the facts are right.
- **Test set:** `eval/generate.ts` writes 40 development, 40 held-out and 20 variation cases. Never look at held-out failures; half of the variation cases use held-out wording, so don't tune on them either. No model has been run on the held-out cases.
- **Budgets:** $0.082 of the $1 testing limit used. 2 of 4 Gemini calls used; the other 2 come after 8 AM.
- **Next step:** the user wanted to see the Groq and load results before the full tuning run. Wait for their reply, then tune.
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** Gemini's limits and the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **13**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
