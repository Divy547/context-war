/**
 * Replays saved first readings and makes only the follow-up calls live, so a change to the
 * second check is measured on identical readings. Development cases only.
 * Usage: npx tsx --env-file=.env.local eval/replay.ts <setup,setup> <bench-*.json,...> [case file]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { gatewayReader } from "../lib/readers/gateway";
import { geminiReader } from "../lib/readers/gemini";
import type { ModelCall } from "../lib/readers/types";
import type { Finding } from "../lib/recheck";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const [setups = "", files = "", caseFile = "eval/cases/dev.json"] = process.argv.slice(2);
const dev = new Map((JSON.parse(readFileSync(caseFile, "utf8")) as Case[]).map((c) => [c.case_id, c]));
interface Saved { setup: string; id: string; score: number; facts: Facts[]; readings?: { setup: string; facts: Facts }[] }
const rows = files.split(",").flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as Saved[])
  // A pair's readings are replayed as if each model had worked alone.
  .flatMap((r) => !r.setup.includes("+") ? [r] : r.setup.split("+").map((setup) => ({ ...r, setup, facts: (r.readings ?? []).filter((x) => x.setup === setup).map((x) => x.facts) })))
  .map((r) => ({ ...r, setup: r.setup.startsWith("Groq") ? "gpt-oss" : r.setup })).filter((r) => r.facts.length > 0);
const key = (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY)!;
const out: unknown[] = [];

/** Each model runs one request at a time; Flash Lite allows 15 a minute. */
async function lane(setup: string) {
  const list = rows.filter((r) => r.setup === setup);
  const calls: ModelCall[] = [];
  const onCall = (c: ModelCall) => { calls.push(c); };
  const live = setup === "gpt-oss" ? gatewayReader(key, { onCall })
    : geminiReader(process.env.GEMINI_API_KEY!, { model: `gemini-${setup}`, thinking: "minimal", onCall });
  let before = 0;
  let after = 0;
  for (const r of list) {
    const c = dev.get(r.id)!;
    const saved = [...r.facts];
    const first = calls.length;
    const findings: Finding[][] = [];
    const got = await createAnswerer([{
      name: setup,
      read: async (request, signal, retry) => {
        if (request.documents.length < c.documents.length) return live.read(request, signal, retry);
        const next = saved.shift();
        if (!next) throw new Error("No saved reading left.");
        return structuredClone(next);
      },
      recheck: async (...args) => { const f = await live.recheck!(...args); findings.push(f); return f; },
    }])({ case_id: c.case_id, question: c.question, documents: c.documents });
    const { total } = scoreCase(got, c.expected, c.documents.map((d) => d.id));
    before += r.score;
    after += total;
    out.push({ setup, id: r.id, score: total, facts: r.facts, findings, trace: got.trace });
    if (total < 99.99 || r.score < 99.99) console.log(`${setup} ${r.id} ${r.score.toFixed(0)} -> ${total.toFixed(0)} ${c.type}${total < 99.99 ? `\n   ${got.decision} ${got.evidence} | ${JSON.stringify(c.expected)}\n   ${got.trace.join("\n   ")}` : ""}`);
    const made = calls.length - first;
    if (setup !== "gpt-oss") await new Promise((done) => setTimeout(done, made * 4_500));
  }
  const ms = calls.map((c) => c.ms).sort((a, b) => a - b);
  console.log(`\n${setup}: ${(before / list.length).toFixed(1)} -> ${(after / list.length).toFixed(1)} over ${list.length}; ${calls.length} extra calls, ${calls.filter((c) => c.error).length} failed, median ${((ms[ms.length >> 1] ?? 0) / 1000).toFixed(1)}s, slowest ${((ms.at(-1) ?? 0) / 1000).toFixed(1)}s, $${calls.reduce((s, c) => s + c.cost, 0).toFixed(4)}`);
  for (const c of calls.filter((x) => x.error).slice(0, 5)) console.log(`   ${c.error!.slice(0, 160).replace(/\s+/g, " ")}`);
}
await Promise.all(setups.split(",").map(lane));
const file = `eval/.cache/replay-${Date.now()}.json`;
writeFileSync(file, JSON.stringify(out));
console.log(`Saved to ${file}`);
