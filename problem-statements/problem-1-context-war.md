# Problem 1: Context War

> Source: https://www.klymb.ai/hackathons/klymb-vibe-code (captured 19 Dec 2026, 21:48 IST). Original wording; only Markdown formatting added.

**Which five records, or fewer, prove whether a student qualifies?**

Build an agent for a fictional campus placement office. Given a question and 30 short records, decide whether a student qualifies for a drive. Cite at most five records.

## What to build

1. Read the policy, official student records and any corrections. A final policy replaces its draft. An official correction replaces the earlier record.
2. Choose the smallest set of records that proves your answer. You can read the full packet. The five-record limit applies to the citations you return.
3. A proven disqualifier is enough to rule the student out. Otherwise, flag missing evidence or conflicting records of equal authority as insufficient information.
4. Test your agent on outdated policies, misleading messages and cases where a single changed fact reverses the answer.

## Demo case

**Nexa requires a CGPA of at least 7.0 and zero active backlogs (D1). Asha has a 7.2 CGPA (D3) and no active backlogs (D5). A draft requires 7.5 (D2).**

Return `eligible` with D1, D3 and D5 for 100 points. Returning only D1 and D3 earns 88. Adding two unrelated records to the correct three earns 85.

## Required output

Your live URL must accept `POST /api/context-war` with no sign-in. Each request is one case: a case ID, the question and its documents, each with an `id` and its `text`. A real case has 30 documents; this sample is shortened to five:

```
POST /api/context-war
Content-Type: application/json

{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D4", "text": "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}
```

Reply with JSON. `decision` is `eligible`, `ineligible` or `insufficient_info`, and `evidence` is one to five distinct document IDs from the request, written exactly as given:

```
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

Other fields are ignored. Duplicate, unknown or missing IDs, or more than five, invalidate the response.

## Which records to cite

- **Eligible:** the final policy and the records that prove each requirement is met.
- **Ineligible:** the final policy and the record that proves one disqualifier. One is enough.
- **Insufficient information, a record is missing:** the final policy, plus any record that shows the gap, such as a "result pending" notice. If nothing in the packet mentions it, the policy alone.
- **Insufficient information, two records conflict:** the final policy and both conflicting records.

## Case score · 100 points

A correct decision earns 40 points. Evidence earns up to 60 points independently.

Evidence points = 120 × matching IDs ÷ (submitted ID count + expected ID count). The best match among accepted minimal evidence sets is used. Invalid responses earn zero.
