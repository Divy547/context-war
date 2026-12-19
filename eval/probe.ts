/**
 * Runs cases through one live model and reports time, tokens and quotes.
 * Usage: npx tsx --env-file=.env.local eval/probe.ts <gemini|gateway> <cases.json>
 */
import { readFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { findQuoteProblems } from "../lib/quotes";
import { gatewayReader } from "../lib/readers/gateway";
import { geminiReader } from "../lib/readers/gemini";
import type { Reader, Usage } from "../lib/readers/types";
import type { CaseRequest } from "../lib/schema";
import { scoreCase, type Expected } from "./score";

const [name, file = "eval/cases/long.json"] = process.argv.slice(2);
let calls: string[] = [];
const usages: Usage[] = [];
const onUsage = (u: Usage) => { usages.push(u); };
const inner =
  name === "gemini"
    ? geminiReader(process.env.GEMINI_API_KEY!, { onCall: onUsage })
    : gatewayReader((process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY)!, { onCall: onUsage });

const reader: Reader = {
  name: inner.name,
  async read(request, signal, retry) {
    const start = Date.now();
    let note = "failed";
    try {
      const facts = await inner.read(request, signal, retry);
      const bad = findQuoteProblems(facts, request.documents);
      note = `${bad.length} quote mismatches${bad.map((p) => ` [${p.doc}: ${p.quote}]`).join("")}`;
      return facts;
    } finally {
      const usage = usages.pop();
      const tokens = usage ? `${usage.input} in, ${usage.output} out` : "no usage";
      calls.push(`${retry ? "retry" : "call"} ${((Date.now() - start) / 1000).toFixed(1)}s, ${tokens}, ${note}`);
    }
  },
};

const answer = createAnswerer([reader]);
for (const c of JSON.parse(readFileSync(file, "utf8")) as (CaseRequest & { type: string; expected: Expected })[]) {
  calls = [];
  const start = Date.now();
  const got = await answer({ case_id: c.case_id, question: c.question, documents: c.documents });
  const score = scoreCase(got, c.expected, c.documents.map((d) => d.id));
  console.log(`\n${c.case_id} ${c.documents.length} records, answered by ${got.reader}: ${score.total.toFixed(0)}/100 in ${((Date.now() - start) / 1000).toFixed(1)}s`);
  console.log(`  got      ${got.decision} ${JSON.stringify(got.evidence)}`);
  console.log(`  expected ${c.expected.decision} ${JSON.stringify(c.expected.evidence)}`);
  for (const line of [...calls, ...got.trace]) console.log(`  | ${line}`);
}
