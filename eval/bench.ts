/**
 * Live GPT-OSS checks through the whole pipeline. Never calls Gemini.
 * Usage: npx tsx --env-file=.env.local eval/bench.ts compare
 *        npx tsx --env-file=.env.local eval/bench.ts load <how many at once>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { gatewayReader, type GatewayCall, type GatewayOptions } from "../lib/readers/gateway";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const key = (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY)!;
const [mode, size = "10"] = process.argv.slice(2);
const dev = JSON.parse(readFileSync("eval/cases/dev.json", "utf8")) as Case[];

const SETUPS: Record<string, GatewayOptions> = {
  "as committed": { order: [], shape: false },
  "default + format": { order: [] },
  "Groq first + format": {},
};
// One of each main kind, picked before any results were seen.
const COMPARE = [1, 4, 6, 7, 10, 13, 16, 17, 18, 19].map((n) => dev[n]!);

interface Row { setup: string; id: string; type: string; score: number; ms: number; reader: string; calls: GatewayCall[]; trace: string[] }
const rows: Row[] = [];

async function run(setup: string, c: Case) {
  const calls: GatewayCall[] = [];
  const answer = createAnswerer([gatewayReader(key, { ...SETUPS[setup], onCall: (call) => { calls.push(call); } })]);
  const start = Date.now();
  const got = await answer({ case_id: c.case_id, question: c.question, documents: c.documents });
  const ms = Date.now() - start;
  const score = scoreCase(got, c.expected, c.documents.map((d) => d.id)).total;
  rows.push({ setup, id: c.case_id, type: c.type, score, ms, reader: got.reader, calls, trace: got.trace });
  console.log(`${setup.padEnd(20)} ${c.case_id} ${score.toFixed(0).padStart(3)} ${(ms / 1000).toFixed(1).padStart(5)}s ${got.reader} | ${calls.map((k) => `${(k.ms / 1000).toFixed(1)}s ${k.input}/${k.output} ${k.providers.join(" > ")}${k.error ? ` ERROR ${k.error.slice(0, 150)}` : ""}`).join(" || ")}`);
}

const balance = async () =>
  Number(((await (await fetch("https://ai-gateway.vercel.sh/v1/credits", { headers: { Authorization: `Bearer ${key}` } })).json()) as { total_used: string }).total_used);

const before = await balance();
if (mode === "compare") {
  // Same case on each setup in turn, so a busy minute affects all of them.
  for (const c of COMPARE) for (const setup of Object.keys(SETUPS)) await run(setup, c);
} else {
  const n = Number(size);
  const others = dev.filter((c) => !COMPARE.includes(c));
  await Promise.all(Array.from({ length: n }, (_, i) => run("Groq first + format", others[i % others.length]!)));
}

for (const setup of Object.keys(SETUPS)) {
  const list = rows.filter((r) => r.setup === setup);
  if (list.length === 0) continue;
  const avg = (pick: (r: Row) => number) => list.reduce((sum, r) => sum + pick(r), 0) / list.length;
  const calls = list.flatMap((r) => r.calls);
  console.log(`\n${setup}: score ${avg((r) => r.score).toFixed(1)}, average ${(avg((r) => r.ms) / 1000).toFixed(1)}s, slowest ${(Math.max(...list.map((r) => r.ms)) / 1000).toFixed(1)}s, reported cost $${calls.reduce((s, c) => s + c.cost, 0).toFixed(4)}`);
  console.log(`  ${calls.length} calls, ${calls.filter((c) => c.error).length} failed, rate limits ${calls.filter((c) => c.error === "Gateway limit" || c.providers.some((p) => /rate.?limit|too many|429/i.test(p))).length}, answered by rules ${list.filter((r) => r.reader === "rules").length}`);
}
mkdirSync("eval/.cache", { recursive: true });
writeFileSync(`eval/.cache/bench-${mode}-${Date.now()}.json`, JSON.stringify(rows, null, 1));
console.log(`\nAccount used before this run: $${before}; after: $${await balance()}`);
