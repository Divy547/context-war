/**
 * A second run of the held-out cases, with 3.5 Flash Lite reading, to check that nothing broke.
 * Prints totals only. Readings are saved so the old and new code can be compared on them,
 * also by totals only. Never tune on this.
 * Usage: npx tsx --env-file=.env.local eval/heldout-again.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { geminiReader } from "../lib/readers/gemini";
import type { Finding } from "../lib/recheck";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const file = "eval/.cache/heldout-again.json";
if (existsSync(file)) throw new Error("The second held-out run has already been done.");
const cases = JSON.parse(readFileSync("eval/cases/heldout.json", "utf8")) as Case[];
const live = geminiReader(process.env.GEMINI_API_KEY!, { model: "gemini-3.5-flash-lite", thinking: "minimal" });
let calls = 0;
let retries = 0;
let times: number[] = [];
/** At most 11 calls a minute, and a new try after a server error, so only the reading is tested. */
async function call<T>(ask: () => Promise<T>): Promise<T> {
  for (let left = 5; ; left--) {
    times = times.filter((t) => Date.now() - t < 60_000);
    if (times.length >= 11) await new Promise((r) => setTimeout(r, times[0]! + 60_500 - Date.now()));
    times.push(Date.now());
    calls++;
    try {
      return await ask();
    } catch (error) {
      if (left === 0 || !/HTTP 5|limit|fetch failed/i.test(String(error))) throw error;
      retries++;
      await new Promise((r) => setTimeout(r, 4_000));
    }
  }
}
const rows: { setup: string; id: string; score: number; decision: number; evidence: number; reader: string; facts: Facts[]; findings: Finding[][] }[] = [];
for (const c of cases) {
  const facts: Facts[] = [];
  const findings: Finding[][] = [];
  const got = await createAnswerer([{
    name: live.name,
    read: async (...args) => { const f = await call(() => live.read(...args)); facts.push(structuredClone(f)); return f; },
    recheck: async (...args) => { const f = await call(() => live.recheck!(...args)); findings.push(structuredClone(f)); return f; },
  }], 400_000, 400_000)({ case_id: c.case_id, question: c.question, documents: c.documents });
  const s = scoreCase(got, c.expected, c.documents.map((d) => d.id));
  rows.push({ setup: "3.5-flash-lite", id: c.case_id, score: s.total, decision: s.decision, evidence: s.evidence, reader: got.reader, facts, findings });
}
writeFileSync(file, JSON.stringify(rows));
const mean = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + pick(r), 0) / rows.length;
console.log(`${rows.length} held-out cases, second run: score ${mean((r) => r.score).toFixed(1)}/100, decisions ${(mean((r) => r.decision) / 0.4).toFixed(1)}%, evidence ${mean((r) => r.evidence).toFixed(1)}/60`);
console.log(`Read by 3.5 Flash Lite: ${rows.filter((r) => r.reader === live.name).length}. Calls ${calls}, repeated after an error ${retries}.`);
