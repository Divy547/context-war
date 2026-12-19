/**
 * Exactly one Gemini call per case in eval/cases/long.json: no retries, 60-second limit.
 * Usage: npx tsx --env-file=.env.local eval/gemini-check.ts
 */
import { readFileSync } from "node:fs";
import { decide } from "../lib/decide";
import { guardAnswer } from "../lib/guard";
import { findQuoteProblems } from "../lib/quotes";
import { geminiReader } from "../lib/readers/gemini";
import type { Usage } from "../lib/readers/types";
import type { CaseRequest } from "../lib/schema";
import { scoreCase, type Expected } from "./score";

let usage: Usage | undefined;
const reader = geminiReader(process.env.GEMINI_API_KEY!, { onCall: (u) => { usage = u; } });
for (const c of JSON.parse(readFileSync("eval/cases/long.json", "utf8")) as (CaseRequest & { expected: Expected })[]) {
  usage = undefined;
  const start = Date.now();
  const seconds = () => ((Date.now() - start) / 1000).toFixed(1);
  try {
    const facts = await reader.read(c, AbortSignal.timeout(60_000));
    const took = seconds();
    const got = guardAnswer(c, decide(facts));
    const { total } = scoreCase(got, c.expected, c.documents.map((d) => d.id));
    console.log(`${c.case_id}: ${took}s, ${JSON.stringify(usage)}, ${findQuoteProblems(facts, c.documents).length} quote mismatches, ${total.toFixed(0)}/100, ${got.decision}`);
  } catch (error) {
    console.log(`${c.case_id}: failed after ${seconds()}s, ${JSON.stringify(usage)}: ${String(error).slice(0, 400)}`);
  }
}
