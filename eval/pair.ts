/**
 * Scores every pair of models on saved readings, without follow-up calls. No model calls.
 * Usage: npx tsx eval/pair.ts <bench-*.json,...> [case file]
 */
import { readFileSync } from "node:fs";
import { cleanFacts } from "../lib/clean";
import { decide } from "../lib/decide";
import { guardAnswer } from "../lib/guard";
import { combineFacts } from "../lib/merge";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const dev = JSON.parse(readFileSync(process.argv[3] ?? "eval/cases/dev.json", "utf8")) as Case[];
const readings = new Map<string, Facts>();
for (const f of process.argv[2]!.split(",")) {
  for (const r of JSON.parse(readFileSync(f, "utf8")) as { setup: string; id: string; facts: Facts[]; readings?: { setup: string; facts: Facts }[] }[]) {
    for (const one of r.readings ?? []) readings.set(`${one.setup} ${r.id}`, one.facts);
    if (r.facts.length > 0) readings.set(`${r.setup} ${r.id}`, r.facts.at(-1)!);
  }
}
const setups = ["gpt-oss", "3.5-flash-lite", "3.1-flash-lite"];
function score(c: Case, facts: Facts) {
  const got = guardAnswer(c, decide(cleanFacts(facts, c).facts));
  return { ...scoreCase(got, c.expected, c.documents.map((d) => d.id)), got };
}
for (const a of setups) {
  for (const b of [null, ...setups.filter((s) => s !== a)]) {
    const wrong: string[] = [];
    let sum = 0;
    let n = 0;
    for (const c of dev) {
      const first = readings.get(`${a} ${c.case_id}`);
      const second = b ? readings.get(`${b} ${c.case_id}`) : undefined;
      if (!first && !second) continue; // With one model down, the other's reading is used alone.
      const { total, got } = score(c, first && second ? combineFacts(first, second, c) : (first ?? second)!);
      sum += total;
      n++;
      if (total < 99.99) wrong.push(`${c.case_id} ${total.toFixed(0)} ${got.decision} ${got.evidence}`);
    }
    console.log(`${a}${b ? ` + ${b}` : " alone"}: ${(sum / n).toFixed(1)} over ${n}${wrong.length > 0 ? ` | ${wrong.join("; ")}` : ""}`);
  }
}
