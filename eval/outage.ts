/**
 * What happens when the second check can't run? Replays saved first readings with fake failures, so no
 * model is called. Development and fresh cases only.
 * Usage: npx tsx eval/outage.ts [DEV-13]   (with a case ID: hides that case's notice from the first reading)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createAnswerer } from "../lib/pipeline";
import { RateLimitError, type Reader } from "../lib/readers/types";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const cases = new Map<string, Case>();
for (const f of ["dev", "fresh", "fresh-4000", "fresh-5000"]) {
  if (existsSync(`eval/cases/${f}.json`)) for (const c of JSON.parse(readFileSync(`eval/cases/${f}.json`, "utf8")) as Case[]) cases.set(`${f.startsWith("fresh") ? f : ""}${c.case_id}`, c);
}
const byId = (id: string) => [...cases.entries()].filter(([k]) => k.endsWith(id)).map(([, c]) => c);

interface Saved { id: string; facts?: Facts[] }
const CACHE = process.env.CACHE ?? "eval/.cache";
const readings = readdirSync(CACHE).filter((f) => /^bench-compare/.test(f))
  .flatMap((f) => JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8")) as Saved[]).filter((r) => r.facts?.length);

const limit = () => new RateLimitError("fake limit", Date.now() + 60_000);
const failures: Record<string, () => Promise<never>> = {
  "rate limit": () => Promise.reject(limit()),
  "HTTP 500": () => Promise.reject(new Error("fake HTTP 500")),
};
const only = process.argv[2];

async function replay(c: Case, facts: Facts, fail: () => Promise<never>) {
  const full = c.documents.length;
  let first = true;
  // The first reading works, and every later call on every model fails.
  const main: Reader = { name: "main", read: async () => { if (!first) return fail(); first = false; return structuredClone(facts); }, recheck: fail };
  const others = ["second", "third"].map((name): Reader => ({ name, read: fail, recheck: fail }));
  const got = await createAnswerer([main, ...others], undefined, undefined, true)({ case_id: c.case_id, question: c.question, documents: c.documents });
  return { got, score: scoreCase(got, c.expected, c.documents.map((d) => d.id)).total, full };
}

for (const [name, fail] of Object.entries(failures)) {
  let total = 0, n = 0, wrong = 0, missing = 0;
  for (const r of readings) {
    if (only && !r.id.endsWith(only)) continue;
    // A case ID is unique within its file, and fresh files use their own prefix.
    const c = byId(r.id).find((x) => r.facts![0]!.policies.every((p) => x.documents.some((d) => d.id === p.doc)));
    if (!c) continue;
    const facts = structuredClone(r.facts![0]!);
    if (only) facts.notices = [];
    const { got, score } = await replay(c, facts, fail);
    total += score; n++;
    if (got.decision !== c.expected.decision) { wrong++; if (got.decision === "insufficient_info") missing++; }
    if (only || (process.env.SHOW && score < 99.9)) console.log(name, r.id, score.toFixed(0), got.decision, JSON.stringify(got.evidence), got.trace.join(" | ").slice(0, 400));
  }
  console.log(`${name}: ${n} readings, score ${(total / n).toFixed(1)}, wrong decisions ${wrong}, of which wrongly "insufficient_info" ${missing}`);
}
