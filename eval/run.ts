/**
 * Scores a reader on a case file.
 * Usage: npx tsx eval/run.ts <haiku|rules> <cases.json> [--parallel N]
 * Held-out files print totals only, so their failures can't steer the tuning.
 */
import { readFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { cached } from "./readers/cached";
import { haikuReader } from "./readers/claude-cli";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const [readerName = "haiku", file = "eval/cases/smoke.json"] = process.argv.slice(2);
const flag = process.argv.indexOf("--parallel");
const parallel = flag === -1 ? 3 : Number(process.argv[flag + 1]);
if (!["haiku", "rules"].includes(readerName)) throw new Error(`Unknown reader: ${readerName}`);
const secret = file.includes("heldout");

const cases = JSON.parse(readFileSync(file, "utf8")) as Case[];
// Local models are slower than the live ones, so they get more time than production allows.
const answer = createAnswerer(readerName === "haiku" ? [cached(haikuReader)] : [], 120_000, 120_000);
const results: { total: number; decision: number; evidence: number; reader: string; type: string }[] = [];
const queue = [...cases];

await Promise.all(
  Array.from({ length: parallel }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const got = await answer({ case_id: c.case_id, question: c.question, documents: c.documents });
      const score = scoreCase(got, c.expected, c.documents.map((d) => d.id));
      results.push({ ...score, reader: got.reader, type: c.type });
      if (secret || score.total > 99.99) continue;
      console.log(`${score.total.toFixed(0).padStart(3)}  ${c.case_id} (${c.type}) ${got.reader}`);
      console.log(`     got ${got.decision} ${JSON.stringify(got.evidence)}`);
      console.log(`     expected ${c.expected.decision} ${JSON.stringify(c.expected.evidence)}`);
      for (const line of got.trace) console.log(`     | ${line}`);
    }
  }),
);

type Result = (typeof results)[number];
const mean = (list: Result[], pick: (r: Result) => number) => (list.reduce((sum, r) => sum + pick(r), 0) / list.length).toFixed(1);
const count = (pick: (r: Result) => string) =>
  Object.entries(Object.groupBy(results, pick)).map(([k, v]) => `${k} ${v?.length}`).join(", ");
console.log(`\n${file}, ${results.length} cases: score ${mean(results, (r) => r.total)}/100, decisions ${mean(results, (r) => r.decision / 0.4)}%, evidence ${mean(results, (r) => r.evidence)}/60, perfect ${results.filter((r) => r.total > 99.99).length}`);
console.log(`Answered by: ${count((r) => r.reader)}`);
if (!secret) {
  for (const decision of ["eligible", "ineligible", "insufficient"]) {
    const group = results.filter((r) => r.type.startsWith(`${decision}:`));
    if (group.length > 0) console.log(`  ${decision}: ${mean(group, (r) => r.total)} over ${group.length}`);
  }
}
