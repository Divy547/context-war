/**
 * Sends cases to the deployed endpoint.
 * Usage: npx tsx eval/live.ts <url> <cases.json> [how many at once] [how many cases]
 * Held-out files print totals only and save nothing per case, so their failures can't steer the tuning.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Case } from "./generate";
import { scoreCase } from "./score";

const [url, file, atOnce = "1", limit] = process.argv.slice(2);
if (!url || !file) throw new Error("Give the site URL and a case file.");
const secret = file.includes("heldout");
const done = "eval/.cache/heldout-done";
if (secret && existsSync(done)) throw new Error("The held-out cases have already been run once.");
const cases = (JSON.parse(readFileSync(file, "utf8")) as Case[]).slice(0, limit ? Number(limit) : undefined);
if (secret) writeFileSync(done, new Date().toISOString());

const rows: { total: number; decision: number; evidence: number; ms: number; reader: string }[] = [];
const queue = [...cases];
await Promise.all(Array.from({ length: Number(atOnce) }, async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const start = performance.now();
    let reply = "";
    let row = { total: 0, decision: 0, evidence: 0, reader: "error" };
    try {
      const response = await fetch(`${url}/api/context-war`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case_id: c.case_id, question: c.question, documents: c.documents }),
        signal: AbortSignal.timeout(30_000),
      });
      reply = await response.text();
      const got = JSON.parse(reply) as { case_id: string; decision: string; evidence: string[]; reader: string };
      const ids = c.documents.map((d) => d.id);
      if (!response.ok) row.reader = `HTTP ${response.status}`;
      // Scored against its own answer, a valid reply gets 100 and an invalid one 0.
      else if (got.case_id !== c.case_id || scoreCase(got, { decision: got.decision, evidence: [got.evidence] }, ids).total === 0) row.reader = "error: invalid answer";
      else row = { ...scoreCase(got, c.expected, ids), reader: got.reader };
    } catch (error) {
      row.reader = `error: ${(error as Error).name}`;
    }
    rows.push({ ...row, ms: performance.now() - start });
    if (!secret && row.total < 99.99) console.log(reply);
    if (!secret) console.log(`${c.case_id} ${row.total.toFixed(0)} ${((performance.now() - start) / 1000).toFixed(1)}s ${row.reader}`);
  }
}));

const mean = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + pick(r), 0) / rows.length;
console.log(`${rows.length} cases, ${atOnce} at once: score ${mean((r) => r.total).toFixed(1)}/100, decisions ${(mean((r) => r.decision) / 0.4).toFixed(1)}%, evidence ${mean((r) => r.evidence).toFixed(1)}/60`);
console.log(`Average ${(mean((r) => r.ms) / 1000).toFixed(1)} s, slowest ${(Math.max(...rows.map((r) => r.ms)) / 1000).toFixed(1)} s, failed or invalid ${rows.filter((r) => /error|HTTP/.test(r.reader)).length}`);
console.log(`Answered by: ${Object.entries(Object.groupBy(rows, (r) => r.reader)).map(([k, v]) => `${k} ${v!.length}`).join(", ")}`);
