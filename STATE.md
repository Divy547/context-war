# Project state

Updated 20 Dec 2026, 2:30 AM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. When the user asks to continue, start at the first unchecked step in `PLAN.md`.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved on 19 Dec, changed by the user on 20 Dec. Read "Changes approved on 20 Dec" at the top of `PLAN.md` first; it holds the new limits, checklist and results.
- **Live site:** https://context-war-theta.vercel.app runs `f9dc4be`, deployed about 1:40 AM, with GPT-OSS as main. The sample was correct in 3.3 seconds. To roll back, use `context-nd5875iaj-divy-akash-guptas-projects.vercel.app` (`69cd6ad`).
- **Not committed or deployed yet:** everything after `f9dc4be`: the check for skipped records, switching models on limits, Flash Lite support, the 23 s limit, their tests, and the new eval scripts and fresh cases. Ask first.
- **Accuracy:** 100 on 40 fresh cases at judging speed with 3.1 Flash Lite, 3.5 Flash Lite and GPT-OSS in a chain. These share their wording with the development cases, so the held-out score may be lower. Details: "Model comparison" in `PLAN.md`.
- **Test set:** `eval/generate.ts` writes 40 development, 40 held-out and 20 variation cases. Never look at held-out failures; half of the variation cases use held-out wording, so don't tune on them either. No model has been run on the held-out cases.
- **Budgets:** $0.676 of the $1 testing limit used. Both Flash Lite models have used roughly 350 of their 500 calls for the quota day that ends at 1:30 PM IST. Don't test Gemini 3.8 Flash any more.
- **Next step:** see "Approved by the user" below. `readersFromEnv` in `lib/pipeline.ts` holds the model order.
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Approved by the user (20 Dec, about 2:28 AM)
In this order: make 3.1 Flash Lite the main model; commit to `build-agent` (no push) and deploy; run the 40 held-out cases once through the live URL (`eval/live.ts`), totals only; send 20 development cases to the live URL at once; then build the product page, proof view first, on saved results, with GPT-OSS only for visitors' own cases. Stay within the $1 and ask before going over.

## Notes for the next session
**Commands**
- Unit tests, types, build: `npx vitest run`, `npx tsc --noEmit`, `npx next build`. All 194 tests and the build passed with the uncommitted code.
- Live comparison: `npx tsx --env-file=.env.local eval/bench.ts compare <models> <rounds> <ten|rest|fresh-5000>`. `a,b` compares models; `"a>b>c"` runs them as main and backups at full speed, and `CROSS_CHECK=1` lets another model do the second check. Run it alone so the times are reliable.
- IPv6 lookups hang on this network and broke a deploy. Force IPv4 with a small preload script in `NODE_OPTIONS` that sets `family: 4` in `dns.lookup`.
- Follow-up calls only, on saved readings: `eval/replay.ts`. Score saved readings with no model calls: `eval/rescore.ts <file> [case file]`.
- Regression check on saved Haiku readings: `npx tsx eval/run.ts haiku eval/cases/dev.json` (should stay 100). If the prompt or schema changes, the cache misses and it calls Haiku again.
- Deploy: `npx --yes vercel@69.5.1 deploy --prod --yes --scope divy-akash-guptas-projects`.

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **16**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
