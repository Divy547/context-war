# Submission checklist

Deadline: **20 Dec 2026, 8:45 PM IST**. Source: [submission and judging rules](problem-statements/submission-and-judging.md).

## What we submit
- [ ] **Public GitHub repo,** cloneable. It exists and is private. *The user says when to make it public.*
  - [x] Names the deployed commit, `d38ae83` (README). Update it if we deploy again.
  - [x] Documents inputs and outputs (README)
  - [x] Discloses anything pre-built: none (README)
- [x] **Live URL:** https://context-war-theta.vercel.app
- [x] **AI-usage log:** PROMPTS.md
- [ ] **Links added under "Your entry" on the hackathon site.** *The user does this.*

## What the problem asks for
- [x] `POST /api/context-war` with no sign-in, JSON in and out
- [x] Valid `decision`, and one to five distinct IDs exactly as given
- [x] The official sample returns `eligible` with D1, D3 and D5
- [x] Answers within 30 seconds (the app stops at 23)
- [x] Tested on outdated policies, misleading messages and single changed facts

## Rules
- [ ] One entry per person, and a team of at most 3. *The user confirms.*
- [x] Fictional data only
- [x] No keys in the files or in the full git history (scanned 20 Dec)
- [x] No personal details in the current files

## After submitting
- [ ] Keep the live URL on the submitted commit until results on 27 Dec. No deployments.
- [ ] At most 150 calls to Gemini 3.1 Flash Lite after 1:30 PM IST on 20 Dec, to keep the quota for judging.
