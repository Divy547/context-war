# Project state

Saved 19 Dec 2026, 10:50 PM IST. **Submissions close 20 Dec 2026, 8:45 PM IST.**

## Start here in a new session
1. Read this file, `problem-statements/problem-1-context-war.md` and `PROMPTS.md`.
2. Check that the newest entry in `.prompt-log/raw.md` is the first message of the new session.
3. Get answers to "Needed from the user" below before writing agent code.

## Done
- Chose Problem 1, Context War. The user is in a team and wants Vercel.
- Saved the problem statements. Rechecked the live page at 10:22 PM IST on 19 Dec: no visible text changes.
- Set up the local git repo, `PROMPTS.md` and the prompt hook. No GitHub remote yet.
- No agent code, tests, deployment or API keys yet.

## Needed from the user
1. **Approval of the zero-cost design below.** It was proposed but not approved.
2. **Literal or logical reading** when two equally official records conflict but both pass. The AI suggested literal; the user hasn't confirmed.
3. Free keys in `.env.local` (never in chat): `GEMINI_API_KEY`, `AI_GATEWAY_API_KEY`, `GROQ_API_KEY`.
4. The requests-per-minute and requests-per-day limits AI Studio shows for Gemini 3.8 Flash.
5. Team size, and whether a teammate can write 15–20 test cases from the problem statement alone, without seeing our rules.
6. Whether the organizer questions below were sent, and any reply.

## Proposed design (not approved)
One Next.js app on Vercel for the API and the product page.

1. Validate the request; keep document IDs exactly as given.
2. One LLM call lists the policy's requirements and labels records: student, drive, requirement, value, authority, exact quote. It does not decide.
3. Code checks that IDs exist and quotes appear in their records.
4. Code keeps the right student and drive, drops drafts and unofficial claims, and applies corrections.
5. Code decides: proven disqualifier → `ineligible`; otherwise any conflict or missing proof → `insufficient_info`; otherwise `eligible`.
6. Code cites the smallest evidence set and returns valid JSON plus a trace for the product page.

**LLM routes, in order (whole chain capped at 25 seconds):**

| Route | Free capacity | Unknown or weak point |
|---|---|---|
| Gemini 3.8 Flash, direct | Free tokens | Request limits show only in the account |
| GPT-OSS 120B, Vercel AI Gateway | $5 credit a month, est. 1,200–1,900 cases | Rate limit not published; buying credits ends the free credit |
| GPT-OSS 120B, Groq | 10 requests/min, 100/day, 8K tokens/min, 200K/day; est. 28–40 cases/day | Too small for the main route |
| Rule-based reader | Unlimited | Weaker on unusual wording |

Limits were read from provider docs on 19 Dec 2026. Case counts assume 5,000–7,000 tokens per case. The test set should decide the final order.

**Product page ideas:** proof view, "flip the verdict" (smallest change that reverses it), attack mode (add a fake message or edit a record).

## Scoring facts to remember
- 70 of 100 points are automated (50 qualifying, 20 live); judges give 30.
- Case score: decision 40, evidence up to 60 = 120 × matches ÷ (submitted + expected).
- Invalid, duplicate, unknown or empty evidence, or more than five IDs, scores zero.
- When something is missing: cite the final policy plus any record showing the gap, not the passed requirements.
- Tests run 21–26 Dec: up to 100 requests, one at a time, 30 seconds each. Keep the URL live on the submitted commit until 27 Dec.

## Questions for the organizers (team@klymb.ai)
Drafted; not known to be sent. Working assumptions are in brackets.
1. Two equally official records conflict but both pass? [`insufficient_info`, literal reading] Both fail? [`ineligible`; which record to cite is unclear]
2. One requirement is missing and another is in conflict: which evidence? [`insufficient_info`; evidence unclear]
3. An official notice amends one clause of the final policy: cite both? [yes, if both are needed]
4. Only a draft policy exists: what decision and evidence? [`insufficient_info`, citing the draft]

## Next steps after approval
1. Decision code, scorer and 30-record test cases, including pairs where one fact changes. These need no keys.
2. Deploy a working endpoint early.
3. Add the LLM routes. Compare against simply asking the model for the answer; use whichever scores better.
4. Build the product page: proof view, then flip, then attack mode.
5. Around 6 PM IST on 20 Dec: stop adding features. Send 100 different 30-record cases in a row to the live URL, then a smaller run with each provider switched off.
6. Before submitting: public GitHub repo, deployed commit named in the README, inputs and outputs documented, secret scan, final `PROMPTS.md` summary. Freeze deployments afterwards.

## Keeping PROMPTS.md going
- The hook saves raw prompts to `.prompt-log/raw.md` (gitignored). Add a curated entry after each milestone; next is **07**.
- Quote prompts verbatim, mark cuts with `[...]`, label AI ideas as AI ideas, and never invent prompts, failures or scores.
