/** Usage: npx tsx eval/run.ts <haiku|rules> <cases.json> [--parallel N] */
import { readFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import type { CaseRequest } from "../lib/schema";
import { haikuReader } from "./readers/claude-cli";
import { scoreCase, type Expected } from "./score";

type Case = CaseRequest & { type: string; expected: Expected };

const [readerName = "haiku", file = "eval/cases/smoke.json"] = process.argv.slice(2);
const flag = process.argv.indexOf("--parallel");
const parallel = flag === -1 ? 2 : Number(process.argv[flag + 1]);
if (!["haiku", "rules"].includes(readerName)) throw new Error(`Unknown reader: ${readerName}`);

const cases = JSON.parse(readFileSync(file, "utf8")) as Case[];
const answer = createAnswerer(readerName === "haiku" ? [haikuReader] : []);
const results: { total: number; decision: number; evidence: number; reader: string }[] = [];
const queue = [...cases];

await Promise.all(
  Array.from({ length: parallel }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const started = Date.now();
      const got = await answer({ case_id: c.case_id, question: c.question, documents: c.documents });
      const score = scoreCase(got, c.expected, c.documents.map((d) => d.id));
      results.push({ ...score, reader: got.reader });
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${score.total.toFixed(0).padStart(3)}  ${c.case_id} (${c.type}) ${got.reader} ${seconds}s`);
      if (score.total < 99.99) {
        console.log(`     got ${got.decision} ${JSON.stringify(got.evidence)}`);
        console.log(`     expected ${c.expected.decision} ${JSON.stringify(c.expected.evidence)}`);
        for (const line of got.trace) console.log(`     | ${line}`);
      }
    }
  }),
);

const mean = (pick: (r: (typeof results)[number]) => number) =>
  (results.reduce((sum, r) => sum + pick(r), 0) / results.length).toFixed(1);
const byReader = Object.entries(Object.groupBy(results, (r) => r.reader)).map(([k, v]) => `${k} ${v?.length}`);
console.log(`\n${results.length} cases: score ${mean((r) => r.total)}/100, decisions ${mean((r) => r.decision / 0.4)}%, evidence ${mean((r) => r.evidence)}/60. Answered by: ${byReader.join(", ")}`);
