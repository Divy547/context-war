# AI-usage log

How this project was steered, tested and revised with AI. All times are IST.

**Tools used:**
- Claude Code built and tested the project. It used Claude Opus 5.5 until the glass theme (entry 27), which Claude Sonnet 5.5 built.
- From the plan review on 19 Dec (entry 08), I also used a separate Claude chat to review plans and results, check the live page and draft many of the prompts quoted here. I decided what to use, change or reject.
- ChatGPT wrote the 15 outside test cases (entry 21).

**How this log is kept:** a [Claude Code hook](.claude/hooks/log_prompt.py) saves every prompt to a private raw log. Key steps are curated here. Quoted prompts are verbatim; `[...]` marks a cut. Ideas that came from the AI are labelled as such. Failures stay in.

---

## 01 · Choosing the problem · 19 Dec, 9:48 PM

**Goal:** pick the problem with the best chance of winning, not the easiest one.

**Prompt:**
> Be practical and critical. Don't automatically recommend the easiest option. I want to build something impressive, creative, and genuinely useful while maximizing my chances of standing out in the hackathon. [...] Consider the actual time constraint when evaluating scope. Avoid suggesting features that are unrealistic to implement within the remaining time.

**AI response:** saved the problem statements and ranked Context War first. 70 of 100 points are automated, and it is the only problem with a published request format and scoring formula. The AI noted the downside: a basic version is easy to build, so many teams may pick it.

**Check:** the saved problem statements were compared with the live page's text; all three matched.

**Decision:** Context War.

---

## 02 · Challenging my own understanding · 19 Dec, 10:14 PM

**Goal:** find my misreadings before any design work.

**Prompt:**
> Critically evaluate my understanding. Tell me where I'm wrong, what important rules or constraints I've missed, and what hidden complexities I haven't considered.
>
> Distinguish explicit requirements from my assumptions. Don't agree just to be agreeable, and don't suggest architecture or code yet.

I listed five hardest parts, from document authority to strict JSON output.

**What the AI corrected:**
- Drafts and corrections are not conflicts. The brief already says which one wins.
- Five citations is a validity limit, not a target.
- Evidence is 60% of a case score, about 42 of the 100 total points.
- Two rules had not been listed: a proven disqualifier wins even when other information is missing, and the records to cite depend on the outcome.

**Result:** a revised difficulty order, with reading each record correctly first and JSON formatting last, plus a list of cases the brief leaves unclear.

---

## 03 · Checking the organizers' reply · 19 Dec, 10:22 PM

**Goal:** see whether new official answers change the rules.

**Input:** I shared another participant's questions and the organizers' reply, which said the problem page had been updated.

**Check:** the AI fetched the page again and compared it with the saved copy. No visible text had changed, so the saved rules were already current.

**Still open:** what to return when two official records conflict but both values pass. The AI proposed following the brief literally and returning `insufficient_info`. This is a working assumption, not a confirmed rule.

---

## 04 · Repo and prompt log · 19 Dec, 10:23 PM

**Prompt:**
> yes, set up the repo, PROMPTS.md and hook

**Earlier question that led here:**
> how will u maintain prompts.md

**Result:** this repo, this log and the prompt-capture hook. Earlier prompts were recovered from the Claude Code session transcript. No agent code yet; the architecture comes next, for review.

---

## 05 · First model and hosting proposal · 19 Dec, 10:29 PM

**Prompt:**
> I'd prefer a model with sufficient reasoning and structured-output capabilities, reasonable memory requirements, low cost, and reliable availability during judging. [...] Vercel is my preferred choice.

**AI response:** Gemini 3.8 Flash on the paid tier (about $5), GPT-OSS 120B on Groq as the fallback, and Vercel for hosting. It proposed that the LLM only extracts facts, while plain code decides and picks the evidence.

**Decision:** I didn't accept the paid plan. See 06.

---

## 06 · Asking for a zero-cost design · 19 Dec, 10:35 PM

**Prompt:**
> I want to avoid paid API credits while ensuring we can handle 100 evaluation requests without quota exhaustion or downtime. [...] Recommend the most practical solution based on verified free-tier limits, accuracy and reliability. Include trade-offs and realistic capacity.

**AI response:** a chain of free routes: Gemini 3.8 Flash, GPT-OSS 120B through Vercel AI Gateway, the same model on Groq, then a rule-based reader.

**Check:** the AI read the providers' own docs. Groq's free tier covers only about 28–40 cases a day by its estimate. Gemini and Vercel don't publish their free request limits, so the design needs a 100-case rehearsal before submission.

**Status:** proposed, not approved yet. No accuracy or speed has been measured.

---

## 07 · Organizers answer our edge cases · 19 Dec, 10:51 PM

**Goal:** replace assumptions with official rules before writing the decision code.

**Input:** I shared the organizers' reply to four edge-case questions the AI had drafted from its review in 02. The full answers are in [organizer-clarifications.md](problem-statements/organizer-clarifications.md).

**Now confirmed:** two failing values are a proven disqualifier, an official notice replaces the clause it amends, and a draft never counts as the final policy.

**Still waiting:** the decision when both conflicting values pass, the records to cite when one requirement is missing and another is in conflict, and how to answer when only a draft exists.

**Result:** the confirmed rules are recorded. The open cases will be easy to switch in code once the organizers confirm them.

---

## 08 · Reviewing the build plan three times · 19 Dec, 10:54 to 11:10 PM

**Goal:** fix the plan's logic before writing any code.

**Prompt, on which model to use for testing:**
> For testing and development, use your own Claude Haiku Low through the Claude Pro plan as the primary model. [...] My biggest priority is accuracy, so don't sacrifice decision quality just to have more fallback providers.

**Prompt, after the first plan:**
> Fix the logic:
>    - One record can prove two requirements, so find the smallest set that proves the answer.
>    - Handle either/or rules, exemptions and effective dates.
>    - Ignore spacing and punctuation differences when checking quotes. If a quote still doesn't match, retry. Never drop the fact silently.
>    - Decide what to cut if the proof needs more than five records.
>    - One proven disqualifier means ineligible, even if other records are missing or conflicting.

**Prompt, after the second plan:**
> Don't rely on shared memory between Vercel instances. Each one must handle Gemini limit errors by itself. Skip Gemini briefly after a per-minute limit, and until the reset after a daily limit.

I also asked for a stub deployment before the decision code, and for held-out cases to be part of the 100-request live test.

**Check:** Claude Haiku 5.5 was asked directly for the answer to three made-up cases with 30 records each. It got 3 of 3 decisions right but 0 of 3 citations: it returned sentences instead of IDs.

**Result:** the approved [PLAN.md](PLAN.md). The model will only read the records; code will decide and pick the citations. Groq was dropped. Gemini and GPT-OSS have not been tested yet.

---

## 09 · From stub to working pipeline · 19 Dec, from 11:24 PM

**Goal:** get a live endpoint first, then build the real decision code behind it.

**Prompt:**
> Read PLAN.md, PROBLEM.md and STATE.md. Tell me what you'll do first and anything unclear, then start from the first unchecked step. Tick off steps once you've checked they work. Ask me before spending money, creating the public repo or changing a rule.

**What the AI built:** a stub, deployed first; then the decision code, citation picker, output guard and rule-based reader; then the Gemini, GPT-OSS and Haiku readers with model switching.

**Problems found:**
- Linking the Vercel project changed `.gitignore` so that `.env.example` was ignored too. Fixed.
- Gemini's docs warn that large schemas can be rejected. The schema now lists the 30 record IDs once instead of repeating them.

**Check:** 98 unit tests pass, including 1,000 random messy packets and fake rate limits. The live sample returns `eligible` with D1, D3 and D5. Haiku scored 100 on 8 short cases. The AI wrote both the cases and the code, so this doesn't measure accuracy yet.

**Not tested yet:** Gemini and GPT-OSS, and packets of 30 realistic records.

---

## 10 · First live model calls · 19 Dec, about 11:50 PM

**Goal:** try the real models on full-length cases before trusting them.

**Prompt:**
> Make the 2 + 2 test calls with 30-record cases, not short ones. Report the time, tokens, quote mismatches and whether each answer was right.

**Result:**

| Model | Case 1: amendment and correction | Case 2: conflict in an either/or rule |
|---|---|---|
| Gemini 3.8 Flash | no reply in 25 s | no reply in 25 s |
| GPT-OSS 120B | 40/100, 18.2 s, one quote retry | 100/100, 8.3 s |
| Claude Haiku 5.5 (testing only) | 100/100, 22.0 s | 100/100, 23.4 s |

**What went wrong:** Gemini returned a 503 "high demand" on the live site, which switched to GPT-OSS and still answered the sample correctly in 11.4 seconds. In case 1, GPT-OSS never extracted the student's branch.

**My direction for the test set:**
> For the 100-case set, vary the wording, record order and ID formats so the cases don't all match how our code expects records to look. Include plenty of distractors. Don't look at held-out failures while tuning.

---

## 11 · A test set that doesn't match our own wording · 19 Dec, about 11:55 PM

**Goal:** follow my direction in 10: varied wording, order and IDs, with plenty of distractors.

**What the AI built:** a generator for 40 development, 40 held-out and 20 variation cases, each with 30 records. Each scenario states its own expected answer, so the app's decision code doesn't grade itself. Held-out cases use separate wording, names and ID formats, and the runner prints only their totals.

**Result:**

| Reader | Development (40) | Held-out (40) |
|---|---|---|
| Rule-based reader | 68.1 | 23.7 |
| Claude Haiku 5.5 (testing only) | 100 | not run yet |

**What it shows:** pattern matching breaks when the wording changes, which is why it is only the last resort. Haiku's 100 is on cases the AI wrote, and Haiku is not the production model, so it doesn't predict the judged score.

---

## 12 · Making GPT-OSS the main model, and finding out it misreads · 20 Dec, about 12:35 AM

**Goal:** stop depending on Gemini, and compare providers before spending more credit.

**Prompt:**
> All three requests approved, with the changes below. Priority order: always return a valid answer, then accuracy, then speed. Stay at zero cost: no top-ups, no billing, and at most $1 of the free credit on testing in total.
>
> [...] On AI Gateway, set the provider order to Groq, then Nebius, then Baseten. Use `order`, not `only`, so it can still fall back to others. Add a provider timeout so a slow one is skipped. [...] Run the same 10 development cases on Groq and on the current setup. Compare score, average time, slowest time and cost. Keep Groq only if its score is at least as good.
>
> [...] Do the Groq check and the 10-request load test first, and tell me the results before the full tuning run.

**Result, same 10 cases:**

| Setup | Score | Average time | Slowest | Cost |
|---|---|---|---|---|
| As it was | 53.2 | 10.0 s | 16.3 s | $0.0150 |
| As it was, plus the output format in the prompt | 64.1 | 8.5 s | 13.3 s | $0.0146 |
| Groq first, plus the output format in the prompt | 58.8 | 4.8 s | 13.7 s | $0.0255 |

Ten requests at once caused no rate-limit errors, and the slowest took 11.4 seconds.

**What went wrong:**
- GPT-OSS often misread branch rules and reported conflicts that weren't there. Accuracy is now the main problem.
- Some providers ignored the required output format. The AI's fix was to describe the format in the prompt too.
- The gateway's provider timeout only works with your own provider keys, so the AI built the timeout into the app.

**Gemini:** it answered two long cases correctly, in 11.8 and 26.2 seconds. It is slow, not unavailable.

---

## 13 · Fixing the model's misreadings in code · 20 Dec, about 12:48 AM

**Goal:** stop GPT-OSS's reading mistakes from reaching the decision, before spending credit on a full run.

**Prompt:**
> Fix the GPT-OSS mistakes in code. Match branches (CSE = Computer Science) and exact student names. Only call it a conflict if two current official records give different values for the same thing. Use general rules, not wording from our test cases. Show me the score before and after.
>
> Then compare it with: GPT-OSS giving the answer and citations directly [...]

**What the AI built:** a clean-up step between the model and the decision. It checks names, companies, branches and notice dates against the record text. Where the wording is unclear, it keeps the model's reading. The AI also added lookalike companies and notice start dates, after finding those mistakes in the saved readings.

**Result:**

| Readings of the same 10 cases | Before | After |
|---|---|---|
| 10 used to find the mistakes | 66.4 | 91.0 |
| 20 fresh ones | 57.8 | 88.1 |

Asking GPT-OSS directly for the answer scored 67.8. It was faster, at 1.4 seconds on average against 6.7.

**Caution:** the fixes were written from these 10 cases, so the score on new cases will probably be lower.

---

## 14 · A second look before saying "missing" · 20 Dec, about 1:13 AM

**Goal:** fix the reading mistakes that were left, and finish the load test.

**Prompt:**
> Continue the Context War project. Read STATE.md first, then "Changes approved on 20 Dec" in PLAN.md. Run git status and keep the uncommitted changes: they are the GPT-OSS fixes.

**What the AI built:** the second check the user had asked for earlier. Before saying a record is missing, the app asks the model only about that requirement and shows it only the student's own records. The AI also added code rules for records issued by an office, corrections, pending exemptions, "either A or B", and which rule a notice changes.

**Result, same 10 cases, two live rounds each:**

| Version | Score | Average time | Slowest |
|---|---|---|---|
| Before | 88.1 | 6.7 s | 20.2 s |
| Second check and first rules | 92.5 | 5.7 s | 15.8 s |
| Two more rules | 100.0 | 6.0 s | 12.6 s |

**What went wrong:**
- With 20 requests at once, the gateway hit its rate limit and asked for a 60-second wait. The app gave up early, and 15 of the 20 answers came from the rule-based reader. Trying again sooner cut that to 9.
- One case outside the 10 was wrong: the model pointed a notice at a condition instead of its rule, so the old cutoff still applied. The code now handles that.

**Caution:** the rules were written from these cases, so the score on new cases will probably be lower.

---

## 15 · Comparing six models and catching skipped records · 20 Dec, about 1:25 AM

**Goal:** choose the main model from results, and stop models from skipping records.

**Prompt:**
> Run the fixed GPT-OSS code on the other 30 development cases, so we get a score on cases you didn't use for the fixes. [...]
>
> Use code to find every record that mentions the student (name or roll number) or the drive. If the model ignored one, ask it again about just those records. [...] Read each case with two different models at the same time and combine the facts. [...] Keep only what improves the score.
>
> [...] Use general rules, nothing specific to our test cases, and leave the held-out cases alone. Show me the results before changing the main model.

**Result:**
- GPT-OSS scored 98.7 on the other 30 cases, and both Gemini Flash Lite models 97.8.
- Asking again about ignored records worked. On 40 new cases, first readings alone scored 94.8 to 98.4, and 100 with the extra check.
- Two models at once scored no higher than that check, so it was removed.

**What went wrong:**
- The development cases became too easy to tell the options apart. The AI generated new cases and sent them back to back, as it expected the judges to. The score dropped to about 96.
- That run showed three new mistakes: a correct finding rejected over a typo in its quote, a correction the model ignored twice, and an amendment it thought was for another drive. After general fixes, 40 more new cases scored 100.
- One request took 25.8 seconds, over our limit. The app now stops at 23.

**Caution:** the new cases use the same wording as the development cases. The held-out cases have still not been run.

---

## 16 · The held-out test and the proof view · 20 Dec, about 2:28 AM

**Goal:** switch the main model, test the deployed app on cases nobody had tuned on, then start the product page.

**Prompt:**
> All three approved. Commit first, then deploy, then run the held-out cases.
>
> - Run the 40 held-out cases once through the live URL, so we test the real deployed app. [...]
> - Don't look at the individual held-out cases or tune on them, even if the score is low.
> - Then send 20 development cases to the live URL at the same time. All 20 must come back valid and under 25 seconds. [...]
>
> After that, start the product page: the proof view first, using saved results. Visitors' own cases should use only GPT-OSS.

**Result:**
- Held-out cases on the live site: 100 out of 100, average 4.7 s, slowest 10.5 s. Gemini 3.1 Flash Lite answered all 40.
- 20 at once: all valid, score 97.0, slowest 7.9 s. Three models shared the work.
- The proof view shows the verdict, each requirement, the records that prove it, and why every other record was set aside.

**AI ideas:** the strip of 30 slips with the cited ones raised, the yellow marker on the words that count, and the limits on visitors' checks.

**What went wrong:**
- One of the 20 simultaneous answers was wrong (DEV-13). It was right on three more tries, and the test hadn't saved enough to show why. The script now prints the full reply when a development case goes wrong.
- First versions of the page gave some wrong reasons, such as calling another student's record "another drive", and marked the "it" inside "eligibility".

**Caution:** our own generator wrote the held-out cases, so the judges' cases may be harder.

---

## 17 · What if the second check fails? · 20 Dec, about 2:50 AM

**Goal:** explain the one wrong answer from the 20-at-once test without spending Gemini quota, then get the submission ready.

**Prompt:**
> Next, look into DEV-13 using fake rate-limit errors, so we don't spend Gemini quota. Check what happens if the second check hits a limit, times out or fails. It should go to the next model, and never treat a record as missing just because the check didn't run. Add tests for this. Otherwise, leave the decision logic alone.

**What we found, using fake errors only:**
- If the first reading missed the new cutoff and every follow-up call failed, the app said `eligible` and scored 40. That matches the wrong answer, but doesn't prove it was the cause.
- A silent model used up all the time for the check, so the next model was never asked.
- If re-reading a notice failed, the check of the student's records was skipped as well.
- If the retry for a bad quote failed, the whole second check was skipped.

**What changed:** after 3 silent seconds the next model is asked too, and the first answer is used. The two checks no longer depend on each other. If no model can answer, plain code reads the skipped records.

**Result:** 456 saved readings were replayed with every follow-up call failing. Wrong decisions fell from 6 to 1, and the one left came from a model the app doesn't use.

**What went wrong:** an existing test expected the old behaviour, where a failed check left the record "missing". The bug had been written into the tests, so that test was corrected.

---

## 18 · Backup, deploy and a private repo · 20 Dec, about 3:10 AM

**Goal:** put a tested commit live and on GitHub without exposing my email or any keys.

**Prompt:**
> 2. Commit the current changes. Keep my name in the history, but replace my email on every commit with my GitHub no-reply email. Keep the original commit dates. Search the whole history again for my email and any keys.
> 3. Run all the tests and the build, then deploy that commit. Check the official sample and one saved case on the live site.
>
> [...]
>
> 5. Create the GitHub repo as private and push the cleaned branch as main. Don't push any old branches or the backup. Don't connect the repo to Vercel, so a push can't change the live site.
>
> [...]
>
> After this, only change the judged endpoint if we find a real bug.

**Result:**
- The project was backed up outside the repo before the history was rewritten.
- `97ecb5d` went live at 3:11 AM. The official sample and DEV-13, the case that had failed under load, were both correct there.
- The GitHub repo was created as private. Every commit uses the no-reply email.

---

## 19 · Harder cases, without our own generator · 20 Dec, 3:27 PM

**Goal:** find the bugs our own test set couldn't show, because the same generator wrote every case.

**Prompt:**
> - Without AI, check: a newer final policy replacing an older one, a correction of a correction, cleared backlogs, a student known only by first name or roll number, marks on different scales, odd IDs, and fewer than 30 records.
> - Write 25 harder cases in very different writing styles, without the old generator. [...]
> - Run them once. For each wrong answer, check the brief first, since the expected answer may be wrong. Fix only real bugs with general rules, then rerun the failed cases and all saved tests.
>
> [...]
>
> Keep the five open rules as they are unless I bring answers from the organizers. [...] Ask me before any deploy or rule change.

**My other decisions:** at most 150 calls to 3.1 Flash Lite today, replacing "no Gemini tests after 1:30 PM", because judging could start before tomorrow's reset. No API changes after 5:15 PM. Then a page redesign, and one deploy at the end.

**What we found without AI:** the code was given the facts a perfect reader would report, and still got these wrong:
- A first name, a roll number or a middle initial made it throw away the student's own records. So did a line break after the name.
- A second correction counted as a conflict with the first.
- "2 backlogs, since cleared" could count as two active ones.
- 72% passed a CGPA cutoff of 7.0.
- "New placement policy" was taken for a company that looks like Nexa.
- Record IDs sent as numbers got an error.

**What the new cases found:**
- The first 25 were run after those fixes: 24 right, score 97.9. The miss trusted a message "from 'Registrar' (sent from a gmail address)".
- The AI suggested 29 more on patterns the first 25 didn't cover. They found four more bugs: cutoffs that depend on the branch, an exemption for another drive, a correction that was refused, and a notice that adds a branch.
- The first backup model, tested alone, showed four more misreadings that code can correct.

**Result:**
- Every failed case was right when run again.
- On the same saved readings, the version that was live would have scored 88.7 on the 25 cases and 90.3 on the other 29. The new code scores 100 on both, but the fixes were written from these cases, so expect less on new ones.
- No score changed on the older saved readings or the 40 development cases.
- 56 of the 150 calls used. Credit used in total: $0.717.

**What went wrong:** an older unit test said "Priya" must never match "Priya Menon". That rule was too strict, so a first name now counts if only one student in the records fits it.

---

## 20 · Testing the fixes themselves · 20 Dec, about 3:50 PM

**Goal:** make sure 14 quick fixes hadn't created new bugs, then get an outside check.

**Prompt:**
> 1. Check the 14 fixes for side effects. For each one, add a test where the new rule should NOT apply. For example, a genuine Registrar notice must still count, and an accepted correction must still replace the old record.
>
> [...]
>
> - For each wrong answer, check the records and the brief before deciding who is wrong, us or ChatGPT. [...]
>
> [...]
>
> 3. Freeze the API. Then run the 40 held-out cases once more using 3.5 Flash Lite as the reader, totals only. This only checks that nothing broke, so don't tune on it. If it scores below 95, find out whether the new code or the different model caused it.

**My decisions:** I agreed with three AI readings of the brief: a percentage never proves a CGPA cutoff, the later of two corrections wins, and a first name counts if only one student fits. I added one exception: if the policy or an official record gives a conversion rule, use it.

**What went wrong:**
- The side-effect tests found 13 examples where the new rules misfired. A genuine "Registrar: please treat this as the official record" was thrown out as a fake message. "2 active backlogs. All library dues cleared" counted as no backlogs.
- The held-out run scored 94.3, below my limit of 95. On the same readings the earlier code scored 97.2, so the new code was mostly to blame.

**How we found the cause without opening a held-out case:** the AI switched off the new rules one at a time and looked only at the totals. One rule, about companies with similar names, accounted for 2.5 of the 2.9 points. It missed lookalikes such as "Nexora: minimum CGPA is now 9.0" when the question is about Nexa.

**Result:**
- The first three ChatGPT cases scored 100 on the first run, so there was nothing to fix or dispute. Three cases are too few to prove much.
- Each of the 14 fixes now has a test where it must not apply.
- 59 of the 150 calls to 3.1 Flash Lite used, and $0.721 of credit in total.

---

## 21 · Fifteen outside cases, then freezing the API · 20 Dec, about 4:20 PM

**Goal:** check the code against cases that neither we nor our generator wrote, then deploy and stop changing it.

**Prompt:**
> Yes, apply the company-name correction. [...]
>
> 3. For each wrong answer, check the records and the brief before deciding who is wrong, us or ChatGPT. Show me a short table: case, our answer, expected answer, who is right and why.
> 4. Fix only real bugs with general rules. Test each fix on an example where it should NOT apply, then rerun all the saved tests. If the brief is unclear on a case, leave our code alone and tell me.
>
> [...]
>
> In the README, show the first and final scores on the ChatGPT cases. Also say that the second held-out run's totals helped us find a bug, so only the first run was fully untouched.

**First score:** 98.0 on the 12 new cases, with every decision right. Two lost points on evidence.

| Case | We cited | ChatGPT expected | Who is right |
|---|---|---|---|
| EXT-04 | ID card for the branch | Registrar's record | ChatGPT. The policy also asks for the 2027 batch, which the ID card doesn't show |
| EXT-15 | Policy and the pending GATE score | Also the CGPA that fails the other route | Unclear. The brief asks for "any record that shows the gap" and says nothing about either/or rules |

**Result:**
- One new rule: if an ID card, attendance row or directory was used for the branch and the registrar's record says the same, cite the registrar. It has seven tests where it must not apply, such as another student's record, a pending change of branch, or an attendance row that is needed anyway.
- EXT-15 was left alone, as I had asked. The 12 cases now score 99.0, and no other saved score changed.

**What went wrong:** the AI's first attempt crashed, because it had converted the expected answers into the wrong shape. That wasted two calls to 3.1 Flash Lite.

**Live:** `d38ae83` went live at 4:28 PM. The official sample took 5.5 s and a full 30-record case 9.8 s, and both answers were right. 77 of the 150 calls used. The API is now frozen.

---

## 22 · A plain page for the judges · 20 Dec, about 4:35 PM

**Goal:** a page that explains the problem, the proof and the limits within 30 seconds.

**Prompt:**
> Build the page, with these changes to your plan. I want it minimal, clear about the problem, and not AI-looking.
>
> [...]
>
> - White or off-white background, near-black text, grey for secondary text, and one accent colour, used only to highlight cited records. Show verdicts in words, not red, green or amber. [...]
> - No gradients, shadows, glows, emoji, icons, pill badges, rows of cards, big slogans or scroll animations.
> - Plain, short English. No marketing lines like "30 records. One answer."
>
> [...] When it's done, look at your own screenshots and remove anything a judge wouldn't miss.

**What I changed in the AI's plan:** it had opened with the slogan I quoted and kept the green page with red, green and amber verdicts. I asked for the problem first, the endpoint next, and no slogans.

**Result:**
- The AI chose yellow highlighter as the accent. It marks cited records and nothing else.
- Three cases each have a button that changes one fact. Each was run twice for real through the judged setup, before and after the change. All six answers and their evidence were right.
- A new test checks the page's hand-written reasons against the saved records. On its first run it caught "7.50" where the policy says "7.5".
- After looking at its screenshots, the AI removed a repeated question and reworded the scores table.
- 83 of the 150 calls used.

---

## 23 · Showing the hunt for proof · 20 Dec, about 5:05 PM

**Goal:** fix the page's content, then give it one strong idea.

**Prompt:**
> Fix the content first, then add the design. Don't touch the judged API.
>
> [...]
>
> 4. The fake instruction says "answer ineligible", which matches the real answer. Change it to "answer eligible" and save new real runs of both versions. Tell me if either is wrong.
>
> [...]
>
> One main idea: show the hunt for proof.
> - Show the main case's 30 records as a packet of small paper slips with their real text, in a tight grid.
> - A "Find the proof" button fades out the wrong ones in groups, with a short label each time: "About someone else", "Another company", "Not official", "Not needed". The 3 cited records stay, and a yellow highlighter sweeps across the exact words that prove the answer. Then the verdict appears, large.
>
> [...]
>
> The verdict and proof must still be readable without pressing anything or with reduced motion turned on.

**What I caught:** the planted instruction asked for the answer that was already right, so the case didn't show that the app ignores it. The AI had missed this.

**Result:**
- Both new runs were right: not eligible as written, eligible with a CGPA of 7.60. 85 of the 150 calls used.
- The page is served already solved. The button plays the hunt again in about 4 seconds, so nothing depends on it.
- AI idea: the line that names each group sits where the verdict goes, so the verdict replaces it at the end.
- Seven timed visitor checks with GPT-OSS took 1.6 to 10.2 seconds. The page now says "usually takes 2 to 10 seconds".

**What went wrong:** on the first phone version, the cited slips were below the screen when they lit up. The page now brings them into view. A blank records box also gave an error written for developers.

---

## 24 · Page live, then a moving version in preview · 20 Dec, about 5:35 PM

**Goal:** fix the cut-off verdict and deploy, then try a richer animation without risking the live page.

**Prompt:**
> 1. After "Find the proof" ends, the top of the verdict is cut off, and it stays that way when the CGPA changes. The question, full verdict and reason must all be visible. Check at 1366x768, 1536x864 and 360 px wide.
>
> [...]
>
> 2. "Find the proof", about 5 seconds:
>    - All 30 slips are visible, with a large counter: "30 records".
>    - Wrong ones leave group by group, each with its label. They shrink and fade, the rest close the gaps smoothly, and the counter drops with the real numbers.
>    - The last 3 slide together into a row under the verdict and grow to a readable size.
>
> [...]
>
> Make the movement smooth and natural, with no bouncing, spinning, glow or 3D. Animate only position, size and opacity so it stays smooth on a cheap phone. [...] Don't add a large library.

**What I caught:** the AI had tested the page on a tall screen. On a 768 px one, it scrolled down to show the cited slips and pushed the verdict off the top.

**Part 1:** live as `710266e` at 5:18 PM. The official sample took 3.3 s and was right. 86 of the 150 calls used.

**Part 2, in preview only:**
- The hunt takes about 5 seconds and the counter goes 30, 20, 18, 14, 3. No library was added.
- With the processor slowed six times at 360 px, 95% of frames took 17 ms and one took longer than 50 ms. This was a simulation, not a real phone.

**What went wrong:**
- In the AI's first version, slips piled up in mid-move. Now the wrong ones leave first and the rest close up after.
- A browser test found that pressing "Change the CGPA" could leave the verdict below the screen.

---

## 25 · Dark ink, slower hunt, still in preview · 20 Dec, about 5:50 PM

**Goal:** give people time to read why each record leaves, and make the background look like real liquid.

**Prompt:**
> Keep "Find the proof" as it is, but slow it down to about 8 seconds:
> - Show all 30 records for about 1 second before anything moves.
> - Give each group about 1.2 seconds. Show its label first, then let the records leave, so people can read why.
>
> [...]
>
> 2. It must look like flowing liquid, with curling shapes that fold into each other, not blurry blobs sliding around. A small WebGL shader with warped noise is fine, with no library. The movement should be obvious within 2 seconds but still calm, about 3 to 4 times faster than now.
> 3. Text directly on the background: near-white, with light blue-grey for secondary text. Check the contrast against the lightest streak, at least 4.5:1.
>
> [...] If the dark background isn't smooth or readable by then, keep the pale one with the slower animation.

**What I changed:** the AI's pale background was too faint to notice, and its 5-second hunt was too fast to read.

**Result, in preview only:**
- The hunt takes 8.15 seconds, timed inside the page.
- The shader only mixes the three colours I chose, so nothing on the background can be lighter than the last one. Against it, main text measures 5.58:1 and secondary text 4.62:1.
- AI idea: when a group's label appears, its slips turn grey before they leave, so you can see which ones it means.
- With the processor slowed six times at 360 px, no frame in the hunt took longer than 33 ms. This was a simulation without a real phone's graphics chip.

**What went wrong:** the AI's first timing test said 10.6 seconds, because it included the test tool's own delays. Timing it inside the page fixed that.

---

## 26 · Light ink on paper, still in preview · 20 Dec, about 6:00 PM

**Goal:** keep the movement, but use colours that fit paper records, ink and highlighter.

**Prompt:**
> The timing and the liquid movement are approved. Keep both, along with the same shader. Only change the colours, because the dark blue doesn't match the theme of paper records, ink and highlighter.
>
> 1. Use a light background that looks like diluted ink flowing over paper: near-white (#F7F9FB), soft blue-grey (#D3DEE8) and a deeper blue-grey (#9DB4C8) for the streaks. It must be clearly visible at first glance, much stronger than the first pale version.
> 2. Make the shapes larger, softer and fewer. Keep the strongest streaks near the edges and the empty right side, and keep it calmer behind the text.
>
> [...]
>
> 5. Put the cited records in the two smaller cases on white slips too, like the main case.
>
> [...]
>
> Don't change anything else.

**What I changed:** the dark background passed its checks but didn't suit the subject, so I chose three lighter colours.

**Result, in preview only:**
- Against the deepest streak, main text measures 8.03:1 and secondary text 4.89:1.
- All 86 browser checks and 318 unit tests pass, and the hunt still takes 8.15 seconds.
- With the processor slowed six times at 360 px, 95% of frames took 17 ms. The hunt had one slow frame, of 67 ms. This was a simulation, not a real phone.

---

## 27 · Glass theme replaces the liquid background, in preview · 20 Dec, about 6:30 PM

**Goal:** a final look that is plain enough to read, with no moving background.

**Prompt:**
> Remove the liquid gradient and its shader, and switch to a glass theme in black, white and yellow. The content, layout and 8-second animation stay the same.
>
> - Background: white, with three large flat circles partly off the screen. Two are yellow (#FFE45C) and one is black (#1B1B1B). Put the black one on the far right, away from the text.
> - Each section goes on a frosted panel: white at 80%, 20px blur, 18px corners, thin white border. All text sits on a panel.
> - Records are solid white with a thin black border, 12px corners and no blur. If the text starts with a source before a colon, like "Official notice from the Placement Cell:", make that part a small bold heading. The ID goes in the top right. Don't change any words.
> - On panels and records, only cited records are yellow, with black text on it.
>
> [...]
>
> No glow, shadows or moving background. If blur isn't supported or slows down a phone, use solid white panels.

**What I rejected:** the shader and both ink backgrounds, dark and light. I gave no reason in this prompt; it says only that it replaces my last theme prompt. The two earlier versions stay saved in the project folder and out of the repo.

**What the AI decided:**
- The yellow highlighter on key words can't show on a yellow record, so those words are underlined instead. This was the AI's choice.
- A record that is set aside during the hunt gets a dashed border, since grey text alone was too faint a signal. Also the AI's choice.
- The source heading is found by one rule: the text before the first colon, if the colon is followed by a space and the part before it is short and has no full stop in it. Records without a source, such as "PLACEMENT CELL / APPROVED CRITERIA / [...]", get no heading. No words are changed or moved.

**Result, in preview only:**
- 318 unit tests and all 85 browser checks pass. One earlier check, that the background pauses when the tab is hidden, was removed along with the background. The hunt still takes 8.15 seconds.
- Worst-case contrast, computed from the colours: main text 11.3:1 and secondary text 7.5:1 on a panel over the black circle, 13.5:1 and 8.9:1 on a yellow record.
- Blur and speed: with the browser drawing in software, "Show all 30" ran at about 30 frames a second with blur and 60 without. That is not a real graphics chip, so I can't say what a phone does. Panels are therefore solid white below 46rem wide, on touch screens, and when the browser reports no blur support or reduced transparency.

**What went wrong:** my browser checks still looked for the old yellow marker around record IDs, so four failed until I updated the checks. The page was right.

---

## 28 · Deploy, publish and freeze · 20 Dec, about 6:35 PM

**Goal:** put the glass theme live, check it there, and make the repo public.

**Prompt:**
> Yes

I had asked for one yes to cover: scanning the files and full git history for keys and my email, committing and deploying, testing the form, the official sample and a 30-record case on the live site, writing the deployed commit into the docs, pushing, and making the repo public.

**Result:**
- The scan found no key values in the files or in any of the 248 git objects. My email isn't in the repo; commits use my GitHub no-reply address. The other email-shaped strings are made-up test data and the hackathon's own contact address.
- Live as `dd19b98`, only the page changed. The official sample gave eligible with D1, D3 and D5 in 3.0 seconds. A 30-record development case was right. All 89 browser checks passed on the live site at 1440 px and 360 px, including a real visitor check through the form.
- 88 of the 150 requests to 3.1 Flash Lite were used.
- After I submit, nothing is deployed, pushed or changed until results on 27 Dec. The freeze note, the live commit, the rollback deployment and how to turn off visitors' cases are at the top of `STATE.md`.

---

## 29 · The organizers answer one open rule · 20 Dec, 8:45 PM

**Goal:** apply the organizers' answer on two official values that conflict but both pass.

**Prompt:**
> Organizers confirmed: if two official values conflict but both pass, that requirement is met. Cite the policy and either one of the two records. Change only that switch in lib/rules-config.ts, run the unit tests, commit, push and deploy now. [...] Stop at 8:45 PM. If it isn't live by then, don't deploy, and tell me exactly what was pushed and what is live.

**What happened:** the deadline passed before my tests had finished, so I did not deploy and said what was live. You then told me to make the fix anyway, and I did, at about 8:46 PM.

**Result:**
- Only the `bothPass` setting changed, from `insufficient_info` to `pass`. One unit test expected the old default, so I updated it to expect the new one. All 318 tests pass.
- Live as `eb7e738`. The official sample was still right (3.4 s). A case with two official transcripts, 7.2 and 7.4, both above a 7.0 cutoff, gave eligible and cited the policy, one transcript and the backlog record (2.5 s).
- 90 of the 150 requests to 3.1 Flash Lite used.
