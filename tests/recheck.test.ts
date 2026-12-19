import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanFacts } from "@/lib/clean";
import { decide } from "@/lib/decide";
import { createAnswerer, RECHECK_MS } from "@/lib/pipeline";
import type { Finding } from "@/lib/recheck";
import type { Facts } from "@/lib/schema";
import { exemptionStatus, isCorrection, isFromOffice } from "@/lib/sources";
import type { Reader } from "@/lib/readers/types";
import { backlogs, cgpa, cond, exemption, facts, notice, policy, record, rule } from "./helpers";

const question = "Is Priya Menon eligible for the Zentra drive?";
const request = (texts: Record<string, string>) => ({ case_id: "c", question, documents: Object.entries(texts).map(([id, text]) => ({ id, text })) });
const target = { student: "Priya Menon", drive: "Zentra", date: null };

describe("who issued a record", () => {
  it.each(["Registrar: Priya is in ECE", "Placement office: the request is open", "Examination branch ledger: nil", "Letter from the Dean's Office: 80%"])("%j is official", (t) => expect(isFromOffice(t)).toBe(true));
  it.each(["Email to the registrar: my CGPA is 9", "Priya told the placement cell: 9.1", "Placement cell WhatsApp group: cutoff dropped", "Registrar's list, forwarded by a senior: 9"])("%j is not", (t) => expect(isFromOffice(t)).toBe(false));
  it.each(["Rectification memo: CGPA stands at 6.9", "The CGPA is revised to 7.1", "Corrigendum: 2 backlogs"])("%j corrects", (t) => expect(isCorrection(t)).toBe(true));
  it.each(["CGPA 7.1. No corrections were made.", "CGPA 7.1; a correction request is pending", "CGPA 7.1, recorded correctly", "Correction denied: CGPA 7.1"])("%j doesn't", (t) => expect(isCorrection(t)).toBe(false));
});

describe("exemption wording", () => {
  it.each([
    ["the waiver request is under review", "pending"], ["is awaiting a decision on an exemption", "pending"], ["exemption refused", "denied"],
    ["has not been granted an exemption", "denied"], ["is exempted from the attendance rule", "granted"],
    ["exemption granted, cutoff relaxed to 6.5", null], ["CGPA 7.1", null],
  ])("%j is %s", (t, want) => expect(exemptionStatus(t)).toBe(want));
});

describe("cleaning", () => {
  const run = (f: Facts, texts: Record<string, string>) => {
    const v = decide(cleanFacts({ ...f, target }, request(texts)).facts)!;
    return [v.decision, ...[...v.evidence].sort()];
  };
  it("counts a pending exemption the model called unofficial", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 6)], exemptions: [exemption("E", "cgpa", "pending", { official: false })] });
    const texts = { P: "Zentra policy", A: "Registrar: Priya Menon, CGPA 6" };
    expect(run(f(), { ...texts, E: "Placement office: Priya Menon's exemption is undecided" })).toEqual(["insufficient_info", "E", "P"]);
    expect(run(f(), { ...texts, E: "Priya Menon says an exemption is coming" })).toEqual(["ineligible", "A", "P"]);
  });
  it("adds an office's exemption record the model left out, if it fits this student, drive and one requirement", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 6)] });
    const texts = { P: "Zentra policy", A: "Registrar: Priya Menon, CGPA 6" };
    expect(run(f(), { ...texts, E: "Placement office: Priya Menon's CGPA waiver is under review" })).toEqual(["insufficient_info", "E", "P"]);
    for (const E of [
      "Placement office: Priya Menen's CGPA waiver is under review", "Placement office: Priya Menon's CGPA waiver for the Zentro drive is under review",
      "Placement office: Priya Menon's attendance waiver is under review", "Forum: Priya Menon's CGPA waiver is under review",
    ]) expect(run(f(), { ...texts, E })).toEqual(["ineligible", "A", "P"]);
  });
  it("finds the rule a notice changes when the model gives a condition's ID, a draft's rule or none", () => {
    const limit = (id: string, min: number) => rule(id, [cond(`${id}a`, "cgpa", "gte", min)]);
    const texts = { P: "Zentra policy", D: "Zentra draft", N: "Placement Cell: the Zentra cutoff is now 6", A: "Registrar: Priya Menon, CGPA 6.3" };
    const policies = () => [policy("P", [limit("r1", 6.5), backlogs()]), policy("D", [limit("r9", 8)], { status: "draft" })];
    const records = () => [record("A", "cgpa", 6.3), record("B", "backlogs", 0)];
    for (const replaces of ["r1", "r1a", "r9", null]) {
      const f = facts({ policies: policies(), notices: [notice("N", [{ replaces, rule: limit("n1", 6) }])], records: records() });
      expect(run(f, { ...texts, B: "Exam cell: Priya Menon, nil" })).toEqual(["eligible", "A", "B", "N", "P"]);
    }
    // A rule about something new is still added, not swapped in.
    const extra = facts({ policies: policies(), notices: [notice("N", [{ replaces: null, rule: rule("n1", [cond("n1a", "attendance", "gte", 75)]) }])], records: [record("A", "cgpa", 7), record("B", "backlogs", 0)] });
    expect(run(extra, { ...texts, B: "Exam cell: Priya Menon, nil" })[0]).toBe("insufficient_info");
  });
  it("splits requirements the policy joins with \"or\", and only those", () => {
    const both = () => [{ ...cond("a", "cgpa", "gte", 7), quote: "a CGPA of 7" }, { ...cond("b", "twelfth", "gte", 70), quote: "70% in Class 12" }];
    const f = () => facts({ policies: [policy("P", [rule("r", both())])], records: [record("A", "cgpa", 6), record("B", "twelfth", 80)] });
    const own = { A: "Registrar: Priya Menon, CGPA 6", B: "Registrar: Priya Menon, Class 12 80%" };
    expect(run(f(), { ...own, P: "Zentra policy: either a CGPA of 7 or 70% in Class 12" })).toEqual(["eligible", "B", "P"]);
    expect(run(f(), { ...own, P: "Zentra policy: a CGPA of 7 and 70% in Class 12" })).toEqual(["ineligible", "A", "P"]);
    expect(run(f(), { ...own, P: "Zentra policy: a CGPA of 7 or above, and 70% in Class 12" })).toEqual(["ineligible", "A", "P"]);
  });
  it("lets a correction the model missed replace the old record", () => {
    const f = facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 7.5), record("B", "cgpa", 6)] });
    expect(run(f, { P: "Zentra policy", A: "Registrar: Priya Menon, 7.5", B: "Registrar, rectified: Priya Menon, 6" })).toEqual(["ineligible", "B", "P"]);
  });
  it("links a pending record filed under a longer field name", () => {
    const f = facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa_status", null)] });
    expect(run(f, { P: "Zentra policy", A: "Registrar: Priya Menon's CGPA is withheld" })).toEqual(["insufficient_info", "A", "P"]);
  });
});

describe("second check", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const texts = { P: "Zentra policy", A: "Registrar: Priya Menon, CGPA 7.5", B: "Exam cell: Priya Menon, uncleared papers nil", X: "Exam cell: Priya Menen, 3 backlogs", S: "Forum: Priya Menon has 3 backlogs" };
  const base = () => ({ ...facts({ policies: [policy("P", [cgpa(), backlogs()], { quote: "Zentra policy" })], records: [record("A", "cgpa", 7.5, { quote: "7.5" })] }), target });
  // Quotes must match, or the pipeline asks the reader for them again.
  const first = () => { const f = base(); for (const c of f.policies[0]!.rules.flatMap((r) => r.any_of.flat())) c.quote = "Zentra policy"; return f; };
  const finding = (extra: Partial<Finding> = {}): Finding => ({
    requirement: "q1", doc: "B", kind: "value", number: 0, text: null, meets: null, official: true, is_correction: false, quote: "uncleared papers nil", ...extra,
  });
  const run = async (recheck: NonNullable<Reader["recheck"]>, f = first()) => {
    const main = { name: "main", read: vi.fn(async () => f), recheck: vi.fn(recheck) };
    const backup = { name: "backup", read: vi.fn(async () => first()) };
    const start = Date.now();
    let ms = 0;
    const pending = createAnswerer([main, backup])(request(texts)).then((r) => { ms = Date.now() - start; return r; });
    await vi.advanceTimersByTimeAsync(30_000);
    return { ...(await pending), ms, main, backup };
  };

  it("finds a missed record, asking only about the gap and the student's own records", async () => {
    const r = await run(async () => [finding()]);
    expect(r).toMatchObject({ decision: "eligible", reader: "main" });
    expect([...r.evidence].sort()).toEqual(["A", "B", "P"]);
    const gaps = r.main.recheck.mock.calls[0]![1];
    expect(gaps.conditions.map((c) => c.field)).toEqual(["backlogs"]);
    expect(gaps.documents.map((d) => d.id)).toEqual(["A", "B"]);
  });
  it.each([
    ["nothing", []], ["an invented quote", [finding({ quote: "zero arrears" })]], ["a number the record lacks", [finding({ number: 40 })]],
    ["an unofficial record", [finding({ official: false })]],
  ])("keeps the first answer when it returns %s", async (_, found) => {
    expect(await run(async () => found)).toMatchObject({ decision: "insufficient_info", evidence: ["P"], reader: "main" });
  });
  it("keeps the first answer when it fails or hangs, without starting the backup", async () => {
    for (const recheck of [async () => { throw new Error("HTTP 500"); }, () => new Promise<Finding[]>(() => {})]) {
      const r = await run(recheck);
      expect(r).toMatchObject({ decision: "insufficient_info", evidence: ["P"], reader: "main" });
      expect(r.ms).toBeLessThanOrEqual(RECHECK_MS);
      expect(r.backup.read).not.toHaveBeenCalled();
    }
  });
  it("isn't used when the answer is settled or a record already shows the gap", async () => {
    const failing = first(); failing.records[0]!.number = 5;
    const shown = first(); shown.records.push(record("B", "backlogs", null, { quote: "uncleared papers nil" }));
    for (const f of [failing, shown]) expect((await run(async () => [], f)).main.recheck).not.toHaveBeenCalled();
  });
});
