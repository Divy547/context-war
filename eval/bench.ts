/**
 * Live model checks through the whole pipeline, one request at a time. Development cases only.
 * Usage: npx tsx --env-file=.env.local eval/bench.ts compare <setup,setup> [rounds] [ten|rest|fresh-<seed>|hard[:n,n]]
 *        npx tsx --env-file=.env.local eval/bench.ts load <how many at once>
 * A setup "a>b>c" uses b and c as
 * backups, without pacing, so limits are hit as they would be in judging. "fresh-<seed>" needs
 * eval/generate.ts fresh <seed> first. "hard" are the 25 hand-written cases; "hard:3,7" runs two of them.
 * CROSS_CHECK=1 lets another model in the chain do the second check.
 * "ten" are the cases the fixes were written from; "rest" are the other 30.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { gatewayReader } from "../lib/readers/gateway";
import { geminiReader } from "../lib/readers/gemini";
import type { ModelCall, Reader } from "../lib/readers/types";
import { directAnswerer } from "./direct";
import type { Case } from "./generate";
import type { Finding } from "../lib/recheck";
import type { Facts } from "../lib/schema";
import { scoreCase } from "./score";

const key = (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY)!;
const googleKey = process.env.GEMINI_API_KEY!;
const [mode, what = "", rounds = "1", group = "ten"] = process.argv.slice(2);
const dev = JSON.parse(readFileSync("eval/cases/dev.json", "utf8")) as Case[];

/** Account use at which testing stops. The user's limit is $1. */
const STOP_AT = 0.95;
/** Below the free limit of 15 a minute, leaving room for a retry and a second check. */
const GEMINI_PER_MINUTE = 11;

type OnCall = (call: ModelCall) => void;
const other = (model: string) => (onCall: OnCall) => gatewayReader(key, { model, onCall });
const lite = (model: string) => (onCall: OnCall) => geminiReader(googleKey, { model, thinking: "minimal", onCall });
const SETUPS: Record<string, (onCall: OnCall) => Reader> = {
  "gpt-oss": (onCall) => gatewayReader(key, { onCall }),
  "gpt-5-mini": other("openai/gpt-5-mini"),
  "gemini-2.5-flash": other("google/gemini-2.5-flash"),
  "qwen4-35b": other("alibaba/qwen4-35b-a3b"),
  "3.5-flash-lite": lite("gemini-3.5-flash-lite"),
  "3.1-flash-lite": lite("gemini-3.1-flash-lite"),
};
const COMPARE = [1, 4, 6, 7, 10, 13, 16, 17, 18, 19].map((n) => dev[n]!);
const REST = dev.filter((c) => !COMPARE.includes(c));

interface Row { setup: string; id: string; type: string; score: number; decision: string; expected: string; ms: number; reader: string; calls: ModelCall[]; facts: Facts[]; findings: Finding[][]; readings: { setup: string; facts: Facts }[]; trace: string[] }
const rows: Row[] = [];
const file = `eval/.cache/bench-${mode}-${Date.now()}.json`;
mkdirSync("eval/.cache", { recursive: true });

const [groupFile, picked] = group.split(":");
const FRESH = /^(?:fresh|hard|extra|external)/.test(group)
  ? (JSON.parse(readFileSync(`eval/cases/${groupFile}.json`, "utf8")) as Case[]).filter((c, i) => !picked || picked.split(",").includes(String(i + 1)))
  : [];
/** One line per Gemini call, to keep within the day's limit for testing. */
const CALL_LOG = "eval/.cache/gemini-calls.log";
/** When Google was last called, so a chain starts with its per-minute limits clear. */
const LAST_GOOGLE = "eval/.cache/last-google-call";
async function clearMinute() {
  const last = existsSync(LAST_GOOGLE) ? Number(readFileSync(LAST_GOOGLE, "utf8")) : 0;
  const wait = last + 60_500 - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
}
const geminiCalls = new Map<string, number[]>();
async function pace(setup: string) {
  if (setup.includes(">")) return;
  if (setup.includes("flash-lite")) await paceModel(setup);
}
async function paceModel(model: string) {
  const times = geminiCalls.get(model) ?? [];
  const recent = times.filter((t) => Date.now() - t < 60_000);
  if (recent.length < GEMINI_PER_MINUTE) return;
  await new Promise((r) => setTimeout(r, recent[recent.length - GEMINI_PER_MINUTE]! + 60_500 - Date.now()));
}

/** Flash Lite normally answers within 6 seconds, so a chain starts its backup soon after that. */
const CHAIN_BACKUP_MS = 7_000;
const chains = new Map<string, ReturnType<typeof createAnswerer>>();
const sinks = new Map<string, Reader[]>();

async function run(setup: string, c: Case) {
  const calls: ModelCall[] = [];
  const facts: Facts[] = []; // Saved so code changes can be scored again without new model calls.
  const findings: Finding[][] = [];
  const parts = setup.split(">");
  const readings: { setup: string; facts: Facts }[] = [];
  const readers = parts.filter((p) => SETUPS[p]).map((part): Reader => {
    const inner = SETUPS[part]!((call) => {
      calls.push(call);
      if (part.includes("flash-lite")) appendFileSync(CALL_LOG, `${new Date().toISOString()} ${part}${call.error ? " failed" : ""}\n`);
      if (part.includes("flash-lite")) writeFileSync(LAST_GOOGLE, String(Date.now()));
      if (part.includes("flash-lite")) geminiCalls.set(part, [...(geminiCalls.get(part) ?? []), Date.now()]);
    });
    return {
      name: inner.name,
      async read(...args) {
        const reading = await inner.read(...args);
        facts.push(structuredClone(reading));
        readings.push({ setup: part, facts: structuredClone(reading) });
        return reading;
      },
      async recheck(...args) {
        const found = await inner.recheck!(...args);
        findings.push(structuredClone(found));
        return found;
      },
    };
  });
  // A chain keeps one answerer, because a server instance remembers limits between requests.
  if (setup.includes(">")) {
    sinks.set(setup, readers);
    if (!chains.has(setup)) {
      chains.set(setup, createAnswerer(readers.map((r, i) => ({
        name: r.name,
        read: (...args) => sinks.get(setup)![i]!.read(...args),
        recheck: (...args) => sinks.get(setup)![i]!.recheck!(...args),
      })), undefined, CHAIN_BACKUP_MS, process.env.CROSS_CHECK === "1"));
    }
  }
  const answer = readers.length === 0 ? directAnswerer(key, { onCall: (call) => { calls.push(call); } })
    : chains.get(setup) ?? createAnswerer(readers);
  const start = performance.now(); // Unlike Date.now(), not moved by clock corrections.
  const got = await answer({ case_id: c.case_id, question: c.question, documents: c.documents });
  const ms = performance.now() - start;
  const score = scoreCase(got, c.expected, c.documents.map((d) => d.id)).total;
  rows.push({ setup, id: c.case_id, type: c.type, score, decision: got.decision, expected: c.expected.decision, ms, reader: got.reader, calls, facts, findings, readings, trace: got.trace });
  writeFileSync(file, JSON.stringify(rows, null, 1));
  if (score < 99.99) console.log(`   ${c.type}\n   got ${got.decision} ${JSON.stringify(got.evidence)} | expected ${c.expected.decision} ${JSON.stringify(c.expected.evidence)}\n   ${got.trace.join("\n   ")}`);
  console.log(`${setup.padEnd(16)} ${c.case_id} ${score.toFixed(0).padStart(3)} ${(ms / 1000).toFixed(1).padStart(5)}s ${got.reader} | ${calls.map((k) => `${(k.ms / 1000).toFixed(1)}s ${k.input}/${k.output} ${k.providers.join(" > ")}${k.error ? ` ERROR ${k.error.slice(0, 150)}` : ""}`).join(" || ")}`);
}

const balance = async () =>
  Number(((await (await fetch("https://ai-gateway.vercel.sh/v1/credits", { headers: { Authorization: `Bearer ${key}` } })).json()) as { total_used: string }).total_used);

const before = await balance();
let spent = before;
if (mode === "compare") {
  const setups = what.split(",");
  for (const s of setups) if (s !== "direct" && !s.split(">").every((p) => SETUPS[p])) throw new Error(`Unknown setup: ${s}`);
  if (what.includes(">")) await clearMinute();
  // Same case on each setup in turn, so a busy minute affects all of them.
  for (let round = 0; round < Number(rounds) && spent < STOP_AT; round++) {
    for (const c of FRESH.length > 0 ? FRESH : group === "rest" ? REST : COMPARE) {
      if (spent >= STOP_AT) { console.log(`Stopped: $${spent} used.`); break; }
      for (const setup of setups) {
        await pace(setup);
        await run(setup, c);
      }
      spent = before + rows.reduce((sum, r) => sum + r.calls.reduce((s, k) => s + k.cost, 0), 0);
    }
  }
} else {
  await Promise.all(Array.from({ length: Number(what || 10) }, (_, i) => run("gpt-oss", REST[i % REST.length]!)));
}

for (const setup of new Set(rows.map((r) => r.setup))) {
  const list = rows.filter((r) => r.setup === setup);
  const avg = (pick: (r: Row) => number) => list.reduce((sum, r) => sum + pick(r), 0) / list.length;
  const calls = list.flatMap((r) => r.calls);
  console.log(`\n${setup}: score ${avg((r) => r.score).toFixed(1)} over ${list.length}, right decisions ${list.filter((r) => r.decision === r.expected).length}, average ${(avg((r) => r.ms) / 1000).toFixed(1)}s, slowest ${(Math.max(...list.map((r) => r.ms)) / 1000).toFixed(1)}s, reported cost $${calls.reduce((s, c) => s + c.cost, 0).toFixed(4)}`);
  console.log(`  answered by ${Object.entries(Object.groupBy(list, (r) => r.reader)).map(([k, v]) => `${k} ${v!.length}`).join(", ")}`);
  console.log(`  ${calls.length} calls, ${calls.filter((c) => c.error).length} failed, rate limits ${calls.filter((c) => /limit/i.test(c.error ?? "") || c.providers.some((p) => /rate.?limit|too many|429/i.test(p))).length}, no model answer ${list.filter((r) => ["rules", "none", "fallback"].includes(r.reader)).length}`);
}
console.log(`\nSaved to ${file}. Account used before this run: $${before}; after: $${await balance()}`);
