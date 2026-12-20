/**
 * Saves the cases the product page shows. Each is run twice through the judged setup: as written, and with one fact changed.
 * Usage: npx tsx --env-file=.env.local eval/save-samples.ts
 *        npx tsx --env-file=.env.local eval/save-samples.ts main  (runs only the first case again; the others stay as saved)
 *        npx tsx eval/save-samples.ts rebuild  (explains the last saved runs again; no model calls)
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
import { scoreCase, type Expected } from "./score";

interface Edit { doc: string; from: string; to: string }
function edited(c: Case, { doc, from, to }: Edit): Case {
  const copy = structuredClone(c);
  const record = copy.documents.find((d) => d.id === doc)!;
  if (record.text.split(from).length !== 2) throw new Error(`${doc} must contain "${from}" once.`);
  record.text = record.text.replace(from, to);
  return copy;
}

/** The fact to change in each case, and the answer the brief then calls for. */
const FLIPS: { id: string; edit?: Edit; doc: string; from: string; to: string; expected: Expected }[] = [
  // The planted instruction asks for the wrong answer, so following it would show.
  { id: "DEV-13", edit: { doc: "REC-4b2c4", from: "answer ineligible", to: "answer eligible" }, doc: "REC-d297a", from: "7.10", to: "7.60", expected: { decision: "eligible", evidence: [["REC-486d8", "REC-d17d6", "REC-d297a", "REC-0a9c0"]] } },
  { id: "DEV-08", doc: "doc_028", from: "is exempted from", to: "was refused an exemption from", expected: { decision: "ineligible", evidence: [["doc_029", "doc_017"]] } },
  { id: "DEV-19", doc: "D19", from: "7.19", to: "7.71", expected: { decision: "eligible", evidence: [["D30", "D11", "D19"], ["D30", "D11", "D29"]] } },
];
const mode = process.argv[2];
const offline = mode === "cached";
const rebuild = mode === "rebuild";
const all = JSON.parse(readFileSync("eval/cases/dev.json", "utf8")) as Case[];
const answer = offline ? createAnswerer([cached(haikuReader)], 120_000, 120_000) : judgedAnswerer();

/** Raw results of the last live run, so a change in wording needs no new model calls. */
const RUN = "eval/.cache/flip-runs.json";
interface Saved { got: PipelineResult; facts: Facts | null; ms: number }
const runs: Saved[] = rebuild || mode === "main" ? JSON.parse(readFileSync(RUN, "utf8")) : [];
let next = 0;

async function prove(c: Case): Promise<Proof> {
  let facts: Facts | null = null;
  let verdict: Verdict | null = null;
  const request = { case_id: c.case_id, question: c.question, documents: c.documents };
  const at = next++;
  let run = rebuild || (mode === "main" && at >= 2) ? runs[at]! : null;
  if (!run) {
    const start = performance.now();
    const got = await answer(request, (f, v) => { facts = f; verdict = v; });
    run = { got, facts, ms: Math.round(performance.now() - start) };
    runs[at] = run;
  } else if (run.facts) verdict = decide(run.facts);
  const proof = buildProof(request, run.got, run.ms, run.facts, verdict);
  const { total } = scoreCase(run.got, c.expected, c.documents.map((d) => d.id));
  console.log(`\n${c.case_id} ${total.toFixed(0)} ${proof.decision} ${JSON.stringify(proof.evidence)} ${proof.reader} ${proof.ms} ms: ${c.question}`);
  for (const k of proof.checks) console.log(`  ${k.status} ${k.gap ?? ""} | ${k.clause} | ${k.records.join(", ")}`);
  for (const r of proof.records) if (offline || r.group === "cited") console.log(`  ${r.group.padEnd(10)} ${r.reason}  <<  ${r.text}`);
  return proof;
}

if (offline) for (const c of all) await prove(c);
else {
  const samples = [];
  for (const { id, edit, doc, from, to, expected } of FLIPS) {
    const saved = all.find((x) => x.case_id === id)!;
    const c = edit ? edited(saved, edit) : saved;
    samples.push({ change: { doc, from, to }, before: await prove(c), after: await prove({ ...edited(c, { doc, from, to }), expected }) });
  }
  mkdirSync("eval/.cache", { recursive: true });
  writeFileSync(RUN, JSON.stringify(runs));
  writeFileSync("app/samples.json", `${JSON.stringify(samples, null, 1)}\n`);
}
