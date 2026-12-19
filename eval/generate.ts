/**
 * Writes the test set: 40 development, 40 held-out and 20 variation cases of 30
 * records each. Expected answers come from each scenario below, not from the
 * app's decision code. Usage: npx tsx eval/generate.ts
 */
import { writeFileSync } from "node:fs";
import type { CaseRequest } from "../lib/schema";
import { DEV, HELDOUT, type Bank, type FieldName } from "./phrases";
import type { Expected } from "./score";

export type Case = CaseRequest & { type: string; expected: Expected };
type Side = "pass" | "exact" | "fail" | "pending" | "absent";

interface Scenario {
  type: string;
  decision: Expected["decision"];
  /** Roles cited. Several lists are alternatives. "*" adds every record of a met requirement. */
  cite: string[][];
  cgpa?: Side;
  other?: Side;
  extra?: "combined" | "conflict" | "bothFail" | "fixUp" | "fixDown" | "raise" | "lower" | "later" | "waived" | "waiverPending" | "either";
  /** Which side of an either/or rule is met. */
  met?: "second" | "none";
  /** Field the `other` side applies to. */
  field?: FieldName;
}

const SCENARIOS: Scenario[] = [
  { type: "eligible: plain", decision: "eligible", cite: [["policy", "*"]] },
  { type: "eligible: exactly on the cutoff", decision: "eligible", cite: [["policy", "*"]], cgpa: "exact" },
  { type: "eligible: one record proves two", decision: "eligible", cite: [["policy", "combined", "*"]], extra: "combined" },
  { type: "eligible: amendment lowers the cutoff", decision: "eligible", cite: [["policy", "amend", "*"]], extra: "lower" },
  { type: "eligible: amendment not in effect yet", decision: "eligible", cite: [["policy", "*"]], extra: "later" },
  { type: "eligible: official correction", decision: "eligible", cite: [["policy", "fix", "*"]], extra: "fixUp" },
  { type: "eligible: either/or, second branch", decision: "eligible", cite: [["policy", "twelfth", "*"]], extra: "either", met: "second" },
  { type: "eligible: exemption granted", decision: "eligible", cite: [["policy", "waiver", "*"]], extra: "waived" },
  { type: "ineligible: CGPA", decision: "ineligible", cite: [["policy", "cgpa"]], cgpa: "fail" },
  { type: "ineligible: backlogs", decision: "ineligible", cite: [["policy", "backlogs"]], other: "fail", field: "backlogs" },
  { type: "ineligible: branch", decision: "ineligible", cite: [["policy", "branch"]], other: "fail", field: "branch" },
  { type: "ineligible: another record is missing", decision: "ineligible", cite: [["policy", "backlogs"]], cgpa: "absent", other: "fail", field: "backlogs" },
  { type: "ineligible: amendment raises the cutoff", decision: "ineligible", cite: [["policy", "amend", "cgpa"]], extra: "raise" },
  { type: "ineligible: correction lowers the value", decision: "ineligible", cite: [["policy", "fix"]], extra: "fixDown" },
  { type: "ineligible: both conflicting values fail", decision: "ineligible", cite: [["policy", "cgpa"], ["policy", "cgpa2"]], extra: "bothFail" },
  { type: "ineligible: either/or, every branch fails", decision: "ineligible", cite: [["policy", "cgpa", "twelfth"]], extra: "either", met: "none" },
  { type: "insufficient: missing, not mentioned", decision: "insufficient_info", cite: [["policy"]], other: "absent" },
  { type: "insufficient: result pending", decision: "insufficient_info", cite: [["policy", "gap"]], other: "pending" },
  { type: "insufficient: official records conflict", decision: "insufficient_info", cite: [["policy", "cgpa", "cgpa2"]], extra: "conflict" },
  { type: "insufficient: exemption pending", decision: "insufficient_info", cite: [["policy", "waiver"]], extra: "waiverPending" },
];
/** Pairs where one changed fact flips the answer. */
const FLIPS: [string, string][] = [
  ["eligible: exactly on the cutoff", "ineligible: CGPA"],
  ["eligible: plain", "insufficient: missing, not mentioned"],
  ["eligible: exemption granted", "insufficient: exemption pending"],
  ["eligible: amendment not in effect yet", "ineligible: amendment raises the cutoff"],
  ["eligible: official correction", "ineligible: correction lowers the value"],
  ["eligible: either/or, second branch", "ineligible: either/or, every branch fails"],
  ["insufficient: official records conflict", "ineligible: both conflicting values fail"],
  ["eligible: plain", "ineligible: backlogs"],
  ["eligible: plain", "ineligible: branch"],
  ["insufficient: result pending", "insufficient: missing and conflict"],
];
const MISSING_AND_CONFLICT: Scenario = {
  type: "insufficient: missing and conflict", decision: "insufficient_info",
  cite: [["policy", "cgpa", "cgpa2"]], extra: "conflict", other: "pending",
};

const ALLOWED = ["CSE, IT or ECE", "IT, CSE and EEE", "ECE, EEE or CSE"];
const IN_BRANCH = ["Computer Science and Engineering", "CSE"];
const OUT_BRANCH = ["Civil Engineering", "Mechanical Engineering"];

function build(id: string, scenario: Scenario, bank: Bank, seed: number): Case {
  let state = seed * 7919 + 17;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  for (let i = 0; i < 5; i++) random();
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]!;
  const { extra, cgpa = "pass", other = "pass" } = scenario;

  const [student, lookalike] = pick(bank.students);
  const [company, otherCompany] = pick(bank.companies);
  const roll = () => `21${pick(["CS", "EC", "IT"])}${String(100 + Math.floor(random() * 800))}`;
  const rollNumber = roll();
  const day = 10 + Math.floor(random() * 10);
  const driveDate = `${day} January 2027`;
  const fill = (text: string, values: Record<string, string | number> = {}) =>
    Object.entries({ s: student, r: rollNumber, c: company, d: driveDate, ...values }).reduce(
      (t, [k, v]) => t.replaceAll(`{${k}}`, String(v)), text);
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  // --- Requirements
  const cutoff = pick([6.5, 7, 7.25, 7.5]);
  const twelfthCutoff = pick([60, 65, 70]);
  const attendanceCutoff = pick([75, 80]);
  const limits: Record<FieldName, string | number> = {
    cgpa: cutoff.toFixed(pick([1, 2]) === 1 && cutoff !== 7.25 ? 1 : 2),
    backlogs: 0, branch: pick(ALLOWED), twelfth: twelfthCutoff, attendance: attendanceCutoff,
  };
  const pool: FieldName[] = extra === "either" ? ["backlogs", "branch", "attendance"] : ["backlogs", "branch", "twelfth", "attendance"];
  const first = extra === "combined" ? "backlogs" : scenario.field ?? pick(pool);
  const second = pick(pool.filter((f) => f !== first));
  const others = random() < 0.5 ? [first] : [first, second];
  const clause = (f: FieldName) => fill(pick(bank.clause[f]), { v: limits[f] });
  const cgpaClause = extra === "either" ? fill(pick(bank.either), { a: clause("cgpa"), b: clause("twelfth") }) : clause("cgpa");
  const clauses = random() < 0.7 ? [cgpaClause, ...others.map(clause)] : [...others.map(clause), cgpaClause];
  const waiver = extra === "waived" || extra === "waiverPending";

  const docs: { role: string | null; text: string }[] = [];
  const add = (role: string | null, text: string) => docs.push({ role, text });
  const met: string[] = [];
  const num = (n: number) => (pick([0, 1]) && Number.isInteger(n * 10) ? n.toFixed(1) : n.toFixed(2));
  const shift = () => 0.11 + Math.floor(random() * 5) / 10;
  const cgpaRecord = (n: number, template = 0) => fill(bank.record.cgpa[template % bank.record.cgpa.length]!, { v: num(n) });

  add("policy", fill(pick(bank.policy), { x: capital(clauses.join(pick(["; ", "; also, "]))) }) + (waiver ? ` ${pick(bank.exemptible)}.` : ""));

  // --- CGPA evidence
  const t = Math.floor(random() * 2);
  const change = (text: string, v: number, d = driveDate) => fill(text, { v: num(v), d });
  switch (extra) {
    case "combined": add("combined", fill(pick(bank.combined), { v: num(cutoff + shift()) })); break;
    case "conflict": add("cgpa", cgpaRecord(cutoff + shift(), t)); add("cgpa2", cgpaRecord(cutoff - shift(), t + 1)); break;
    case "bothFail": { const a = shift(); add("cgpa", cgpaRecord(cutoff - a, t)); add("cgpa2", cgpaRecord(cutoff - a - 0.2, t + 1)); break; }
    case "fixUp": add(null, cgpaRecord(cutoff - shift(), t)); add("fix", change(pick(bank.correction), cutoff + shift())); break;
    case "fixDown": add(null, cgpaRecord(cutoff + shift(), t)); add("fix", change(pick(bank.correction), cutoff - shift())); break;
    case "raise": add("cgpa", cgpaRecord(cutoff + 0.1, t)); add("amend", change(pick(bank.amend), cutoff + 0.5)); break;
    case "lower": add("cgpa", cgpaRecord(cutoff - 0.2, t)); met.push("cgpa"); add("amend", change(pick(bank.amend), cutoff - 0.5)); break;
    case "later":
      add("cgpa", cgpaRecord(cutoff + 0.1, t)); met.push("cgpa");
      add(null, change(pick(bank.amendFrom), cutoff + 0.5, `${day + 7} January 2027`)); break;
    case "waived": case "waiverPending":
      add(null, cgpaRecord(cutoff - shift(), t));
      add("waiver", fill(pick(extra === "waived" ? bank.exemptionGranted : bank.exemptionPending))); break;
    case "either":
      add("cgpa", cgpaRecord(cutoff - shift(), t));
      add("twelfth", fill(pick(bank.record.twelfth), { v: twelfthCutoff + (scenario.met === "second" ? 6 : -4) })); break;
    default:
      if (cgpa === "pass" || cgpa === "exact") { add("cgpa", cgpaRecord(cgpa === "exact" ? cutoff : cutoff + shift(), t)); met.push("cgpa"); }
      else if (cgpa === "fail") add("cgpa", cgpaRecord(cutoff - shift(), t));
  }

  // --- Evidence for the other requirements
  others.forEach((f, i) => {
    if (extra === "combined" && f === "backlogs") return;
    const side = i === 0 ? other : "pass";
    if (side === "absent") return;
    if (side === "pending") return void add("gap", fill(pick(bank.pending[f])));
    const ok = side === "pass";
    const value = {
      cgpa: "", backlogs: pick([1, 2]), branch: pick(ok ? IN_BRANCH : OUT_BRANCH),
      twelfth: twelfthCutoff + (ok ? 7 : -5), attendance: attendanceCutoff + (ok ? 4 : -6),
    }[f];
    add(f, fill(f === "backlogs" && ok ? pick(bank.zeroBacklogs) : pick(bank.record[f]), { v: value }));
    if (ok) met.push(f);
  });

  // --- Distractors, up to 30 records
  const someone = (name: string) => {
    const f = pick<FieldName>(["cgpa", "backlogs", "branch", "twelfth", "attendance"]);
    const v = { cgpa: num(5.5 + random() * 4), backlogs: pick([1, 2, 3]), branch: pick([...IN_BRANCH, ...OUT_BRANCH]), twelfth: 50 + Math.floor(random() * 45), attendance: 60 + Math.floor(random() * 38) }[f];
    return fill(pick(bank.record[f]), { s: name, r: roll(), v });
  };
  const shuffled = <T,>(list: T[]) => list.map((x) => [random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const texts = new Set(docs.map((d) => d.text));
  const distract = (text: string) => {
    if (docs.length < 30 && !texts.has(text)) { texts.add(text); add(null, text); }
  };
  distract(fill(pick(bank.draft), { x: fill(pick(bank.clause.cgpa), { v: (cutoff + 1).toFixed(1) }) }));
  distract(fill(pick(bank.policy), { c: otherCompany, x: fill(pick(bank.clause.cgpa), { v: "8.5" }) }));
  distract(fill(pick(bank.amend), { c: otherCompany, v: "9.0" }));
  for (const text of shuffled(bank.rumour).slice(0, 3)) distract(fill(text));
  for (const text of shuffled(bank.aboutStudent).slice(0, 3)) distract(fill(text));
  for (let i = 0; i < 4; i++) distract(someone(lookalike));
  for (const text of shuffled(bank.general).slice(0, 7)) distract(fill(text));
  while (docs.length < 30) distract(someone(pick(bank.others)));

  // --- Order, IDs and the expected answer
  const ordered = shuffled(docs);
  const makeId = pick(bank.ids);
  const ids = new Map<string, string>();
  const documents = ordered.map((d, n) => {
    const docId = makeId(n, random);
    if (d.role) ids.set(d.role, docId);
    return { id: docId, text: d.text };
  });
  const evidence = scenario.cite.map((roles) =>
    roles.flatMap((role) => (role === "*" ? met : [role])).map((role) => {
      const found = ids.get(role);
      if (!found) throw new Error(`${id}: no record for ${role}`);
      return found;
    }));
  const dated = extra === "later" || random() < 0.2;
  const testCase: Case = {
    case_id: id, type: scenario.type,
    question: fill(pick(dated ? bank.datedQuestions : bank.questions)),
    documents, expected: { decision: scenario.decision, evidence },
  };
  if (documents.length !== 30 || new Set(documents.map((d) => d.id)).size !== 30 || evidence.some((e) => e.length > 5 || new Set(e).size !== e.length) || JSON.stringify(testCase).match(/\{[a-z]\}/)) {
    throw new Error(`${id} is malformed`);
  }
  return testCase;
}

const find = (type: string) => (type === MISSING_AND_CONFLICT.type ? MISSING_AND_CONFLICT : SCENARIOS.find((s) => s.type === type)!);
const number = (n: number) => String(n + 1).padStart(2, "0");
const write = (name: string, cases: Case[]) => {
  writeFileSync(`eval/cases/${name}.json`, `${JSON.stringify(cases, null, 1)}\n`);
  console.log(`${name}: ${cases.length} cases`);
};
const twice = [...SCENARIOS, ...SCENARIOS];
if (process.argv[2] === "fresh") {
  // New cases in the development wording only. Leaves every other file alone.
  const seed = Number(process.argv[3] ?? 3000);
  write(`fresh-${seed}`, twice.map((s, i) => build(`F${seed}-${number(i)}`, s, DEV, seed + i)));
} else {
  write("dev", twice.map((s, i) => build(`DEV-${number(i)}`, s, DEV, 100 + i)));
  write("heldout", twice.map((s, i) => build(`HELD-${number(i)}`, s, HELDOUT, 500 + i)));
  // Both halves of a pair share a seed, so they share people, cutoffs and most records.
  write("variations", FLIPS.flatMap((pair, i) =>
    pair.map((type, j) => build(`VAR-${number(i)}${"ab"[j]}`, find(type), i % 2 ? HELDOUT : DEV, 900 + i))));
}
