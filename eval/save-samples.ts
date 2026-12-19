/**
 * Runs a few development cases through the judged setup and saves the proofs the product page shows.
 * Usage: npx tsx --env-file=.env.local eval/save-samples.ts
 *        npx tsx eval/save-samples.ts rebuild  (explains the last saved run again; no model calls)
 *        npx tsx eval/save-samples.ts cached   (no model calls; prints the reasons for every development case)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { decide, type Verdict } from "../lib/decide";
import { createAnswerer, judgedAnswerer, type PipelineResult } from "../lib/pipeline";
import { buildProof, type Proof } from "../lib/proof";
import type { Facts } from "../lib/schema";
import type { Case } from "./generate";
import { cached } from "./readers/cached";
import { haikuReader } from "./readers/claude-cli";
import { scoreCase } from "./score";

const SHOWN = ["DEV-13", "DEV-08", "DEV-19", "DEV-16", "DEV-05", "DEV-20"];
const offline = process.argv[2] === "cached";
const all = JSON.parse(readFileSync("eval/cases/dev.json", "utf8")) as Case[];
const cases = offline ? all : SHOWN.map((id) => all.find((c) => c.case_id === id)!);
const answer = offline ? createAnswerer([cached(haikuReader)], 120_000, 120_000) : judgedAnswerer();

/** Raw results of the last live run, so a change in wording needs no new model calls. */
const RUN = "eval/.cache/samples-run.json";
interface Saved { got: PipelineResult; facts: Facts | null; ms: number }
const rebuild = process.argv[2] === "rebuild";
const runs: Saved[] = rebuild ? JSON.parse(readFileSync(RUN, "utf8")) : [];

const proofs: Proof[] = [];
for (const c of cases) {
  let facts: Facts | null = null;
  let verdict: Verdict | null = null;
  const start = performance.now();
  const request = { case_id: c.case_id, question: c.question, documents: c.documents };
  let run = rebuild ? runs[proofs.length]! : null;
  if (!run) {
    const got = await answer(request, (f, v) => { facts = f; verdict = v; });
    run = { got, facts, ms: Math.round(performance.now() - start) };
    runs.push(run);
  } else if (run.facts) verdict = decide(run.facts);
  const { got } = run;
  const proof = buildProof(request, got, run.ms, run.facts, verdict);
  const { total } = scoreCase(got, c.expected, c.documents.map((d) => d.id));
  console.log(`\n${c.case_id} ${total.toFixed(0)} ${proof.decision} ${proof.reader} ${proof.ms} ms: ${c.question}`);
  for (const k of proof.checks) console.log(`  ${k.status} ${k.gap ?? ""} | ${k.clause} | ${k.records.join(", ")}`);
  for (const r of proof.records) console.log(`  ${r.group.padEnd(10)} ${r.reason}  <<  ${r.text}`);
  proofs.push(proof);
}
if (!offline) {
  mkdirSync("eval/.cache", { recursive: true });
  writeFileSync(RUN, JSON.stringify(runs));
  writeFileSync("app/samples.json", `${JSON.stringify(proofs, null, 1)}\n`);
}
