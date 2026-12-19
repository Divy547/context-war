# Project state

Updated 20 Dec 2026, 2:45 AM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. When the user asks to continue, start at the first unchecked step in `PLAN.md`.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved on 19 Dec, changed by the user on 20 Dec. Read "Changes approved on 20 Dec" at the top of `PLAN.md` first; it holds the new limits, checklist and results.
- **Live site:** https://context-war-theta.vercel.app runs `264e62a`, deployed at 2:30 AM, with 3.1 Flash Lite as main. To roll back, use `context-ho57lp3mv-divy-akash-guptas-projects.vercel.app` (`f9dc4be`).
- **Not committed or deployed yet:** the product page with the proof view, the visitors' route `/api/demo`, `lib/proof.ts`, small additions to `lib/decide.ts` and `lib/pipeline.ts` that don't change answers, their tests, and these docs. Ask first.
- **Accuracy:** 100 on the 40 held-out cases, run once on the live site (average 4.7 s, slowest 10.5 s). 20 development cases at once: all valid, 97.0, slowest 7.9 s. Details: "Live results" in `PLAN.md`.
- **Test set:** `eval/generate.ts` writes 40 development, 40 held-out and 20 variation cases. Never look at held-out failures; half of the variation cases use held-out wording, so don't tune on them either. The held-out run is used up; don't run them again.
- **Budgets:** about $0.705 of the $1 testing limit used. 3.1 Flash Lite has used roughly 430 of its 500 calls for the quota day that ends at 1:30 PM IST (an estimate), so avoid more Gemini tests before then. Don't test Gemini 3.8 Flash any more.
- **Next step:** commit and deploy the product page once the user agrees, then "flip the verdict".
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Approved by the user (20 Dec, about 2:45 AM)
In this order: commit and deploy the product page; look into DEV-13 with fake rate-limit errors; get the submission ready (README, PROMPTS.md, key scan of files and history, checklist); add a switch for visitors' own cases. Ask before making the GitHub repo public. "Flip the verdict" comes only after all of that.

## Notes for the next session
**Commands**
- Unit tests, types, build: `npx vitest run`, `npx tsc --noEmit`, `npx next build`. All 200 tests and the build passed with the uncommitted page.
- Live comparison: `npx tsx --env-file=.env.local eval/bench.ts compare <models> <rounds> <ten|rest|fresh-5000>`. `a,b` compares models; `"a>b>c"` runs them as main and backups at full speed, and `CROSS_CHECK=1` lets another model do the second check. Run it alone so the times are reliable.
- IPv6 lookups hang on this network and broke a deploy. Force IPv4 with a small preload script in `NODE_OPTIONS` that sets `family: 4` in `dns.lookup`.
- Live URL: `npx tsx eval/live.ts <url> <case file> [at once] [how many]`.
- Page samples: `eval/save-samples.ts rebuild` rewrites them with no model calls.
- Stop `next start` by port, because killing `npx` leaves the server running: `ss -ltnp`.
- Follow-up calls only, on saved readings: `eval/replay.ts`. Score saved readings with no model calls: `eval/rescore.ts <file> [case file]`.
- Regression check on saved Haiku readings: `npx tsx eval/run.ts haiku eval/cases/dev.json` (should stay 100). If the prompt or schema changes, the cache misses and it calls Haiku again.
- Deploy: `npx --yes vercel@69.5.1 deploy --prod --yes --scope divy-akash-guptas-projects`.

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **17**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
