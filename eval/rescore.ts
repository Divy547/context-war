/**
 * Scores the current code on model readings saved by eval/bench.ts. No model calls.
 * Usage: npx tsx eval/rescore.ts <eval/.cache/bench-*.json> [case file]
 */
import { readFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import type { Finding } from "../lib/recheck";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const dev = new Map((JSON.parse(readFileSync(process.argv[3] ?? "eval/cases/dev.json", "utf8")) as Case[]).map((c) => [c.case_id, c]));
const rows = (JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { setup: string; id: string; score: number; facts?: Facts[]; findings?: Finding[][] }[]).filter((r) => r.facts?.length);
let before = 0;
let after = 0;
for (const r of rows) {
  const c = dev.get(r.id)!;
  const saved = [...r.facts!];
  const found = [...(r.findings ?? [])];
  const got = await createAnswerer([{ name: "saved", read: async () => {
    const next = saved.shift();
    if (!next) throw new Error("No saved reading left.");
    return next;
  }, recheck: async () => {
    const next = found.shift();
    if (!next) throw new Error("No saved second check.");
    return next;
  } }])({ case_id: c.case_id, question: c.question, documents: c.documents });
  // Second-check findings depend on the question asked, so older ones may no longer fit.
  const { total } = scoreCase(got, c.expected, c.documents.map((d) => d.id));
  before += r.score;
  after += total;
  console.log(`${r.id} ${r.score.toFixed(0).padStart(3)} -> ${total.toFixed(0).padStart(3)}  ${c.type}`);
  if (total < 99.99) console.log(`   got ${got.decision} ${got.evidence} | expected ${c.expected.decision} ${JSON.stringify(c.expected.evidence)}\n   | ${got.trace.join("\n   | ")}`);
}
console.log(`\nBefore ${(before / rows.length).toFixed(1)}, after ${(after / rows.length).toFixed(1)}, ${rows.length} cases`);
