import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanFacts } from "@/lib/clean";
import { decide } from "@/lib/decide";
import { createAnswerer, RECHECK_MS, RECHECK_NEXT_MS } from "@/lib/pipeline";
import { addFindings, type Finding } from "@/lib/recheck";
import type { Facts } from "@/lib/schema";
import { exemptionStatus, isCorrection, isFromOffice } from "@/lib/sources";
import { RateLimitError, type Reader } from "@/lib/readers/types";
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
  it("adds an office's pending record the model left out, if it fits one requirement", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])] });
    expect(run(f(), { P: "Zentra policy", A: "Registrar: Priya Menon's CGPA is not yet published" })).toEqual(["insufficient_info", "A", "P"]);
    for (const A of ["Registrar: Priya Menen's CGPA is not yet published", "Registrar: Priya Menon's hostel form is pending", "Forum: Priya Menon's CGPA is pending"]) {
      expect(run(f(), { P: "Zentra policy", A })).toEqual(["insufficient_info", "P"]);
    }
  });
  it("reads a plain official record the model left out", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 8)] });
    const texts = { P: "Zentra policy", A: "Registrar: Priya Menon, CGPA 8" };
    expect(run(f(), { ...texts, B: "Official transcript, Priya Menon (21CS4): CGPA 6.2" })).toEqual(["insufficient_info", "A", "B", "P"]);
    expect(run(f(), { ...texts, B: "Official correction from the Registrar: Priya Menon's CGPA was wrong. The corrected CGPA is 6.2." })).toEqual(["ineligible", "B", "P"]);
    for (const B of [
      "Official transcript, Priya Menen: CGPA 6.2", "Forum: Priya Menon has CGPA 6.2", "Registrar: Priya Menon, semester 2 CGPA 6.2",
      "Registrar: Priya Menon has 2 backlogs", "Registrar: Priya Menon, CGPA went from 5.9 to 6.2",
    ]) expect(run(f(), { ...texts, B })).toEqual(["eligible", "A", "P"]);
  });
  it("uses a notice the model said was for another drive, if it names this one", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 7.5)], notices: [notice("N", [{ replaces: "cgpa", rule: cgpa(8) }], { is_target: false })] });
    const texts = { P: "Zentra policy", A: "Registrar: Priya Menon, CGPA 7.5" };
    expect(run(f(), { ...texts, N: "Notice: the Zentra cutoff is now 8" })).toEqual(["ineligible", "A", "N", "P"]);
    for (const N of ["Notice: the Zentro cutoff is now 8", "Notice: the cutoff is 8 for all drives except Zentra"]) expect(run(f(), { ...texts, N })).toEqual(["eligible", "A", "P"]);
  });
  it("drops a claimed correction the record doesn't support", () => {
    const f = () => facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 6), record("B", "cgpa", 7.5, { is_correction: true })] });
    const A = "Registrar: Priya Menon, 6";
    expect(run(f(), { P: "Zentra policy", A, B: "Official transcript: Priya Menon, 7.5" })).toEqual(["insufficient_info", "A", "B", "P"]);
    expect(run(f(), { P: "Zentra policy", A, B: "Official transcript, updated after re-evaluation: Priya Menon, 7.5" })).toEqual(["eligible", "B", "P"]);
  });
  it("reads a stated count as a value, not as pending", () => {
    const f = (quote: string) => facts({ policies: [policy("P", [backlogs()])], records: [record("A", "backlogs", null, { quote })] });
    const go = (quote: string) => run(f(quote), { P: "Zentra policy", A: `Exam cell: Priya Menon (21CS4), ${quote}` })[0];
    expect(go("3 arrears not yet cleared")).toBe("ineligible");
    expect(go("result of 3 papers awaited")).toBe("insufficient_info");
    expect(go("arrears not recorded")).toBe("insufficient_info");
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
    expect(gaps.conditions.map((c) => c.field)).toEqual(["backlogs", "cgpa"]);
    expect(gaps.documents.map((d) => d.id)).toEqual(["A", "B"]);
  });
  it("accepts a finding with a typo in its quote only if the record states the number in digits", () => {
    const documents = [{ id: "A", text: "Marks register, Priya Menon: CGPA 7.5" }];
    const conditions = [cgpa().any_of[0]![0]!];
    const add = (extra: Partial<Finding>) => addFindings(facts({}), facts({}), conditions, { conditions, documents }, [finding({ doc: "A", quote: "Prija Menon: CGPA 7.5", ...extra })]).facts.records;
    expect(add({ number: 7.5 })).toMatchObject([{ doc: "A", number: 7.5, quote: documents[0]!.text }]);
    expect(add({ number: 5.7 })).toEqual([]);
    expect(add({ number: 0 })).toEqual([]);
  });
  it.each([
    ["nothing", []], ["an invented quote", [finding({ quote: "zero arrears" })]], ["a number the record lacks", [finding({ number: 40 })]],
    ["an unofficial record", [finding({ official: false })]],
  ])("keeps the first answer when it returns %s", async (_, found) => {
    expect(await run(async () => found)).toMatchObject({ decision: "insufficient_info", evidence: ["P"], reader: "main" });
  });
  it("is done by plain code when the only model fails or hangs, without starting the backup", async () => {
    for (const [, recheck] of failures) {
      const r = await run(recheck);
      expect(r).toMatchObject({ decision: "eligible", reader: "main" });
      expect(r.ms).toBeLessThanOrEqual(RECHECK_MS);
      expect(r.backup.read).not.toHaveBeenCalled();
    }
  });
  // The same gap, with every kind of failure a model can have. No real model is called.
  const failures: [string, () => Promise<never>][] = [
    ["hits a limit", async () => { throw new RateLimitError("limit", Date.now() + 60_000); }],
    ["fails", async () => { throw new Error("HTTP 500"); }],
    ["never answers", () => new Promise<never>(() => {})],
  ];
  const chain = async (readers: Reader[], records: Record<string, string>, crossCheck = true) => {
    const start = Date.now();
    let ms = 0;
    const pending = createAnswerer(readers, undefined, undefined, crossCheck)(request(records)).then((r) => { ms = Date.now() - start; return r; });
    await vi.advanceTimersByTimeAsync(30_000);
    return { ...(await pending), ms };
  };
  const working = (name: string) => ({ name, read: vi.fn(async () => first()), recheck: vi.fn(async () => [finding()]) });

  it.each(failures)("goes to the next model when one %s", async (_, fail) => {
    const bad = (name: string) => ({ ...working(name), recheck: vi.fn(fail) });
    const [main, second, third] = [working("main"), bad("second"), working("third")];
    const r = await chain([main, second, third], texts);
    expect(r).toMatchObject({ decision: "eligible", reader: "main" });
    expect([second.recheck.mock.calls.length, third.recheck.mock.calls.length]).toEqual([1, 1]);
    expect(r.ms).toBeLessThanOrEqual(RECHECK_NEXT_MS + 100);
    // Two bad models in a row: back to the one that read the case.
    expect(await chain([working("main"), bad("second"), bad("third")], texts)).toMatchObject({ decision: "eligible" });
  });
  it("uses a slow model's answer if it comes before the next one's", async () => {
    const slow = { ...working("second"), recheck: async () => { await new Promise((r) => setTimeout(r, 4_000)); return [finding()]; } };
    const stuck = { ...working("third"), recheck: () => new Promise<Finding[]>(() => {}) };
    const r = await chain([working("main"), slow, stuck], texts);
    expect(r).toMatchObject({ decision: "eligible" });
    expect(r.ms).toBeLessThan(4_500);
  });
  it("waits for a limit that ends in time", async () => {
    let calls = 0;
    const main = { ...working("main"), recheck: async () => { if (++calls === 1) throw new RateLimitError("limit", Date.now() + 2_000); return [finding()]; } };
    expect(await chain([main], texts)).toMatchObject({ decision: "eligible", reader: "main" });
  });
  it.each(failures)("reads the skipped records with plain code when every model %s", async (_, fail) => {
    const readers = () => ["main", "second", "third"].map((name) => ({ ...working(name), recheck: fail }));
    const answer = async (B: string) => {
      const r = await chain(readers(), { ...texts, B });
      expect(r.ms).toBeLessThanOrEqual(23_000);
      expect(r.trace.join()).toContain("plain code did");
      return [r.decision, ...[...r.evidence].sort()];
    };
    expect(await answer("Exam cell: Priya Menon, uncleared papers nil")).toEqual(["eligible", "A", "B", "P"]);
    expect(await answer("Exam cell: Priya Menon, 2 papers not yet cleared")).toEqual(["ineligible", "B", "P"]);
    // Still missing: hearsay, or a record that says nothing plain.
    expect(await answer("Forum: Priya Menon has uncleared papers nil")).toEqual(["insufficient_info", "P"]);
    expect(await answer("Exam cell: Priya Menon visited on Monday")).toEqual(["insufficient_info", "P"]);
  });
  it.each(failures)("never ignores a skipped cutoff change when every model %s (DEV-13)", async (_, fail) => {
    const f = first(); f.records.push(record("B", "backlogs", 0, { quote: "uncleared papers nil" }));
    const readers = ["main", "second"].map((name): Reader => {
      let calls = 0;
      return { name, read: () => (name === "main" && ++calls === 1 ? Promise.resolve(structuredClone(f)) : fail()), recheck: fail };
    });
    const r = await chain(readers, { ...texts, N: "Official notice from the Placement Cell: the CGPA clause for the Zentra drive is amended to a minimum of 8.0. Other clauses are unchanged." });
    expect([r.decision, ...[...r.evidence].sort()]).toEqual(["ineligible", "A", "N", "P"]);
    expect(r.ms).toBeLessThanOrEqual(23_000);
  });
  it("still checks the student's records when a notice can't be read again", async () => {
    let calls = 0;
    const main = { name: "main", read: async () => { if (++calls > 1) throw new Error("HTTP 500"); return first(); }, recheck: vi.fn(async () => [finding()]) };
    const r = await chain([main], { ...texts, N: "Placement Cell notice: Zentra eligibility queries close on Friday" });
    expect(main.recheck).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ decision: "eligible" });
  });
  it("still runs when the retry for a bad quote fails", async () => {
    const bad = first(); bad.records[0]!.quote = "not in the record";
    let calls = 0;
    const main = { name: "main", read: async () => { if (++calls > 1) throw new Error("HTTP 500"); return bad; }, recheck: vi.fn(async () => [finding()]) };
    expect(await chain([main], texts)).toMatchObject({ decision: "eligible" });
    expect(main.recheck).toHaveBeenCalledTimes(1);
  });
  it("finds a skipped record that conflicts with the one the model reported", async () => {
    const f = first(); f.records.push(record("B", "backlogs", 0, { quote: "uncleared papers nil" }));
    const withC = { ...texts, C: "Marks register, Priya Menon: CGPA 6.1" };
    const main = { name: "main", read: async () => f, recheck: vi.fn(async () => [finding({ doc: "C", number: 6.1, quote: "CGPA 6.1" })]) };
    const pending = createAnswerer([main])(request(withC));
    await vi.advanceTimersByTimeAsync(30_000);
    const r = await pending;
    expect([r.decision, ...[...r.evidence].sort()]).toEqual(["insufficient_info", "A", "C", "P"]);
    expect(main.recheck.mock.calls[0]![1 as never]).toMatchObject({ documents: [{ id: "C" }] });
  });
  it("reads a skipped amendment again, with the policy it changes", async () => {
    const f = first(); f.records.push(record("B", "backlogs", 0, { quote: "uncleared papers nil" }));
    const withN = { ...texts, N: "Placement Cell notice: the Zentra cutoff is now CGPA 8" };
    const read = vi.fn(async (asked: { documents: { id: string }[] }) => asked.documents.length > 2 ? f : facts({
      policies: [policy("P", [cgpa()], { quote: "Zentra policy" })],
      notices: [notice("N", [{ replaces: "cgpa", rule: rule("new", [{ ...cond("new", "grade", "gte", 8), quote: "CGPA 8" }]) }], { quote: "CGPA 8" })],
    }));
    f.target.date = null;
    const pending = createAnswerer([{ name: "main", read, recheck: async () => [] }])(request(withN));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(read.mock.calls[1]![0].documents.map((d) => d.id)).toEqual(["P", "N"]);
    expect((await pending).trace.join()).toContain("N replaces requirement cgpa");
  });
  it("is done by another model if the first is rate limited, which then rests", async () => {
    const limited = { name: "main", read: vi.fn(async () => first()), recheck: vi.fn(async (): Promise<Finding[]> => { throw new RateLimitError("limit", Date.now() + 60_000); }) };
    const other = { name: "other", read: vi.fn(async () => first()), recheck: vi.fn(async () => [finding()]) };
    const answer = createAnswerer([limited, other]);
    for (const reader of ["main", "other"]) {
      const pending = answer(request(texts));
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await pending).toMatchObject({ decision: "eligible", reader });
    }
    expect(limited.read).toHaveBeenCalledTimes(1);
  });
  it("reads an amendment again if the model saw it but reported no change", async () => {
    const f = first(); f.records.push(record("B", "backlogs", 0, { quote: "uncleared papers nil" }));
    f.notices = [notice("N", [], { is_target: false, quote: "the Zentra cutoff is now CGPA 8" })];
    const read = vi.fn(async (asked: { documents: { id: string }[] }) => asked.documents.length > 2 ? f : facts({
      policies: [policy("P", [cgpa()], { quote: "Zentra policy" })],
      notices: [notice("N", [{ replaces: "cgpa", rule: rule("new", [{ ...cond("new", "cgpa", "gte", 8), quote: "CGPA 8" }]) }], { quote: "CGPA 8" })],
    }));
    const pending = createAnswerer([{ name: "main", read, recheck: async () => [] }])(request({ ...texts, N: "Placement Cell notice: the Zentra cutoff is now CGPA 8" }));
    await vi.advanceTimersByTimeAsync(30_000);
    const r = await pending;
    expect([r.decision, ...[...r.evidence].sort()]).toEqual(["ineligible", "A", "N", "P"]);
  });
  it("can be given to a different model than the one that read the case", async () => {
    const main = { name: "main", read: async () => first(), recheck: vi.fn(async () => [finding()]) };
    const other = { name: "other", read: async () => first(), recheck: vi.fn(async () => [finding()]) };
    const pending = createAnswerer([main, other], undefined, undefined, true)(request(texts));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await pending).toMatchObject({ decision: "eligible", reader: "main" });
    expect([main.recheck.mock.calls.length, other.recheck.mock.calls.length]).toEqual([0, 1]);
  });
  it("isn't used when every record about the student was reported", async () => {
    const failing = first(); failing.records[0]!.number = 5; failing.records.push(record("B", "backlogs", 0, { quote: "uncleared papers nil" }));
    const shown = first(); shown.records.push(record("B", "backlogs", null, { quote: "uncleared papers nil" }));
    for (const f of [failing, shown]) expect((await run(async () => [], f)).main.recheck).not.toHaveBeenCalled();
  });
});
