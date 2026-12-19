# Project state

Updated 19 Dec 2026, 11:51 PM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. When the user asks to continue, start at the first unchecked step in `PLAN.md`.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved by the user on 19 Dec.
- **Code:** the decision code, all readers and the model switching are live at https://context-war-theta.vercel.app (Vercel project `context-war`, Hobby plan), with both keys set as production secrets. Work is committed locally on the branch `build-agent`. There is no GitHub remote.
- **Tested, on AI-written cases (too few to measure accuracy):**
  - Haiku: 100 on 8 short cases (`eval/cases/smoke.json`) and on 2 cases with 30 records (`long.json`), at 22 to 23 seconds each.
  - GPT-OSS: 40 and 100 on the two long cases, in 18.2 and 8.3 seconds. On the first it never extracted the student's branch, and it misquoted the amendment.
  - Gemini: no answer yet. Two calls were silent for 25 seconds and one got a 503 "high demand". The live site switched to GPT-OSS and answered the sample in 11.4 seconds.
- **Next step:** write the 100-case test set, then tune with Haiku on the development cases only.
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** Gemini's limits and the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **11**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
