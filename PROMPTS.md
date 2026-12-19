# AI-usage log

How this project was steered, tested and revised with AI. All times are IST.

**Tool so far:** Claude Code (Claude Opus 5.5)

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
- I had not listed two rules: a proven disqualifier wins even when other information is missing, and the records to cite depend on the outcome.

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
