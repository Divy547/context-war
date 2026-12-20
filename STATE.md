# Project state

Updated 20 Dec 2026, 6:35 PM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read [PLAN.md](PLAN.md). It has the approved plan, rules, open questions, test results and step checklist.
2. Read the official wording in `problem-statements/`: `problem-1-context-war.md` and `organizer-clarifications.md`.
3. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
4. Then follow "Waiting for the user" and "What to do next" below. Some unchecked steps in `PLAN.md` are out of date; this file wins.

## Where things stand
- **Problem:** Problem 1, Context War. The user is in a team and wants Vercel.
- **Plan:** approved on 19 Dec, changed by the user on 20 Dec. Read "Changes approved on 20 Dec" at the top of `PLAN.md` first; it holds the new limits, checklist and results.
- **Live site:** https://context-war-theta.vercel.app runs `710266e`, deployed at 5:18 PM: the new page with the packet of slips, and the same judged API as `d38ae83`. The official sample was right (3.3 s), and the full browser check passed there. **This is the version to roll back to:** promote `context-o21x9njcj` in the Vercel dashboard. The one before it is `context-mut900iec` (`d38ae83`).
- **GitHub:** private repo `context-war`; `build-agent` is pushed there as `main`. It is not connected to Vercel, so a push can't change the live site. The user decides when it becomes public.
- **Judged endpoint:** change it only to fix a real bug (set by the user).
- **Accuracy:** 100 on the 40 held-out cases, run once on the live site (average 4.7 s, slowest 10.5 s). 20 development cases at once: all valid, 97.0, slowest 7.9 s. Details: "Live results" in `PLAN.md`.
- **Test set:** `eval/generate.ts` writes 40 development, 40 held-out and 20 variation cases. Never look at held-out failures; half of the variation cases use held-out wording, so don't tune on them either. The held-out run is used up; don't run them again.
- **Budgets:** about $0.745 of the $1 testing limit used. 3.1 Flash Lite: 86 of the 150 calls allowed on the afternoon of 20 Dec. Don't test Gemini 3.8 Flash any more.
- **Next step:** the 20 Dec afternoon schedule at the top of `PLAN.md`.
- **API frozen at `d38ae83`.** Change the judged route or the `lib/` files it uses only for a serious bug, and ask the user first. Part 2 of the page (final glass theme: white page, three flat circles, frosted panels, 8-second hunt; the dark, pale and light ink versions with their shader are in `eval/.cache/saved/`, gitignored) is a preview: not committed or deployed until the user says yes.
- **Keys:** valid in `.env.local` and in Vercel, where the Gateway key is named `AI_GATEWAY_API_KEY`.
- **Confirmed by the user:** if a notice changes a cutoff and the student has no record for it, cite the policy alone (`amendedButMissing`).
- **Waiting on:** the organizers' answers. The full list is in `PLAN.md` under "Needed from the user".

## Waiting for the user
1. Say when to make the GitHub repo public. Never do it without their word. Private repos aren't judged.
2. Add the repo and live links under "Your entry" before 8:45 PM IST.
3. Confirm one entry per person and a team of three at most.
4. Any organizer answers to the open questions in `PLAN.md`. Each one is a setting in `lib/rules-config.ts`, but a change means a new deployment, so ask first.

## What to do next
1. Show the user the open items above and in `SUBMISSION.md`.
2. Follow the 20 Dec afternoon schedule at the top of `PLAN.md`. Ask before any deploy or rule change.
3. "Flip the verdict" (the smallest change that reverses the answer) is the next feature, only if the user still wants it. It belongs on the product page; leave the judged endpoint alone. A new deployment means updating the commit in `README.md`, `SUBMISSION.md` and this file.
4. Before 8:45 PM IST, check that the live site answers the sample and that the README names the live commit. After submitting, make no deployments until 27 Dec.

## Notes for the next session
**Commands**
- Helper scripts are in `eval/.cache/tools/` (gitignored, this machine only): `deploy.sh` deploys HEAD from a clean copy, `scan.py` searches files and full history for keys and emails, `shots.cjs` tests the page in a browser (makes one GPT-OSS call; set `BASE` for the live site), `case.cjs` tests one saved case with no model call, `balance.mjs` shows the credit used, `ipv4.cjs` is the IPv4 preload.
- A backup of the repo from before the last commits is in `~/Hackathons/kylibAiHackathon-backup-20dec`. It holds no keys. Never push it.
- Unit tests, types, build: `npx vitest run`, `npx tsc --noEmit`, `npx next build`. All tests and the build pass.
- Live comparison: `npx tsx --env-file=.env.local eval/bench.ts compare <models> <rounds> <ten|rest|fresh-5000>`. `a,b` compares models; `"a>b>c"` runs them as main and backups at full speed, and `CROSS_CHECK=1` lets another model do the second check. Run it alone so the times are reliable.
- IPv6 lookups hang on this network and broke a deploy. Force IPv4 with a small preload script in `NODE_OPTIONS` that sets `family: 4` in `dns.lookup`.
- Hand-written cases: the same command with `hard`, `extra` or `extra:8,9` as the last word.
- Live URL: `npx tsx eval/live.ts <url> <case file> [at once] [how many]`.
- Page samples: `eval/save-samples.ts rebuild` rewrites the three pairs with no model calls; `main` runs only the first pair again (2 calls). Browser check of the page: `SAMPLE=<official sample JSON> OUT=<dir> BASE=<url> node eval/.cache/tools/page.cjs` (`REAL=1` adds two GPT-OSS checks); `shots.cjs` fits only the old page.
- Stop `next start` by port, because killing `npx` leaves the server running: `ss -ltnp`.
- Smoothness of the page: `BASE=<url> node eval/.cache/tools/smooth.cjs`, run alone. Frames of the hunt: `hunt.cjs`. Preview bundle: `eval/.cache/preview/build.sh`.
- Switch off visitors' cases: add `VISITOR_CASES=off` in the Vercel project settings, then redeploy the same commit.
- Replay failures without model calls: `npx tsx eval/outage.ts [DEV-13]`.
- Follow-up calls only, on saved readings: `eval/replay.ts`. Score saved readings with no model calls: `eval/rescore.ts <file> [case file]`.
- Regression check on saved Haiku readings: `npx tsx eval/run.ts haiku eval/cases/dev.json` (should stay 100). If the prompt or schema changes, the cache misses and it calls Haiku again.
- Deploy: `npx --yes vercel@69.5.1 deploy --prod --yes --scope <your Vercel team>`.

## Keeping the files current
- **`PLAN.md`:** tick steps as they finish. Change rules or design there, not here.
- **`STATE.md`:** update "Where things stand" after each milestone.
- **`PROMPTS.md`:** add a curated entry after each milestone; next is **27**. Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
- **`.prompt-log/raw.md`** (gitignored): a hook saves each prompt here. It misses messages the user types when rejecting a plan or tool call, so add those by hand, word for word.
