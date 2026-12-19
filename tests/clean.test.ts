import { describe, expect, it } from "vitest";
import { branchLists, findBranches } from "@/lib/branches";
import { cleanFacts } from "@/lib/clean";
import { findEffectiveDate } from "@/lib/dates";
import { decide } from "@/lib/decide";
import { isOtherDrive, isPerson, person } from "@/lib/names";
import type { Condition, Facts, StudentRecord } from "@/lib/schema";
import { cgpa, facts, notice, policy, record, rule } from "./helpers";

describe("branches", () => {
  it.each([
    ["CSE", ["Computer Science"]], ["B.E. in Computer Science & Engg", ["Computer Science"]], ["computer engineering", ["Computer Science"]],
    ["Electronics and Communication Engineering", ["Electronics and Communication"]], ["Electrical and Electronics Engineering", ["Electrical and Electronics"]],
    ["AI & ML", ["Artificial Intelligence and Machine Learning"]], ["Mech", ["Mechanical"]], ["IT", ["Information Technology"]],
    ["send it to me", []], ["because", []], ["Fashion Design", []],
  ])("reads %j", (text, want) => expect(findBranches(text)).toEqual(want));
  it("keeps separate lists apart", () => {
    expect(branchLists("CSE/IT need 7.0, while ECE, EEE and Civil Engineering need 8.0")).toEqual([
      ["Computer Science", "Information Technology"], ["Electronics and Communication", "Electrical and Electronics", "Civil"],
    ]);
  });
});

describe("names", () => {
  const is = (student: string, text: string, question = `Is ${student} eligible?`, others: string[] = []) =>
    isPerson(person(student, question, [text, ...others]), text);
  it.each([
    ["Priya Menon", "Marksheet of PRIYA MENON, CGPA 8"], ["Priya Menon", "Menon, Priya: no arrears"], ["Priya Menon", "Priya Menon's transcript"],
    ["Priya", "Priya CGPA 8.1"], ["Priya", "Transcript, Priya (20CS001): 8.1"], ["Ms. Priya Menon", "Priya Menon: ECE"],
    ["Priya Menon (20CS001)", "Roll 20CS001: CGPA 8"],
  ])("%j is in %j", (s, t) => expect(is(s, t)).toBe(true));
  it.each([
    ["Priya Menon", "Priya Menen: CGPA 8"], ["Priya Menon", "Priyam Menon: CGPA 8"], ["Priya", "Priya Menon: CGPA 8"], ["Priya Menon", "Rahul: CGPA 8"],
    ["Priya Menon (20CS001)", "Priya Menon (20EC417): CGPA 5"],
  ])("%j is not in %j", (s, t) => expect(is(s, t)).toBe(false));
  it("learns the roll number from a record with the exact name", () => {
    expect(is("Priya Menon", "Backlog register, 20CS001: nil", undefined, ["Priya Menon (20CS001): CGPA 8"])).toBe(true);
    expect(is("Priya Menon", "Backlog register, 20CS009: nil", undefined, ["Priya Menon (20CS001): CGPA 8"])).toBe(false);
  });
  it.each([
    ["Zentra Labs", "Zentro Labs policy: CGPA 8", true], ["Zentra Labs", "Zentra Systems policy: CGPA 8", true],
    ["Zentra Labs", "Zentra Labs policy: CGPA 8", false], ["Zentra Labs", "The Zentra drive needs CGPA 8", false],
    ["Zentra Labs", "General placement policy for all drives: CGPA 6", false], ["", "Anything", false],
  ])("drive %j, text %j: lookalike %s", (d, t, want) => expect(isOtherDrive(d, t)).toBe(want));
});

describe("notice dates", () => {
  it.each([
    ["Applies to drives on or after 3 March 2027.", "2027-03-03"], ["With effect from March 3rd, 2027, the cutoff is 8.", "2027-03-03"],
    ["w.e.f. 2027-03-03: cutoff 8", "2027-03-03"], ["Issued 3 March 2027. Cutoff is 8.", null],
  ])("%j", (t, want) => expect(findEffectiveDate(t)).toBe(want));
});

describe("cleaning a model's reading", () => {
  const branch = (id: string, text: string, quote = text): Condition => ({ id, field: "branch", op: "text", number: null, text, quote });
  const inBranch = (doc: string, text: string, extra: Partial<StudentRecord> = {}) => record(doc, "branch", null, { kind: "value", text, quote: text, ...extra });
  const run = (f: Facts, texts: Record<string, string>, question = "Is Priya Menon eligible for the Zentra drive?") => {
    f.target = { ...f.target, student: "Priya Menon", drive: "Zentra" };
    const documents = Object.entries(texts).map(([id, text]) => ({ id, text }));
    const v = decide(cleanFacts(f, { case_id: "", question, documents }).facts)!;
    return [v.decision, ...[...v.evidence].sort()];
  };
  const P = "Zentra policy: open to Civil, Mechanical or Computer Science";

  it("matches a branch whatever IDs the model gave", () => {
    const policies = [policy("P", [rule("r1", [branch("r1a", "Civil, Mechanical or Computer Science")])])];
    expect(run(facts({ policies, records: [inBranch("A", "CSE", { passes: ["r9"] })] }), { P, A: "Priya Menon: CSE" })).toEqual(["eligible", "A", "P"]);
    expect(run(facts({ policies, records: [inBranch("A", "ECE", { passes: ["r1a"] })] }), { P, A: "Priya Menon: ECE" })).toEqual(["ineligible", "A", "P"]);
  });
  it("treats a branch list split into several requirements as alternatives", () => {
    const parts = ["Civil", "Mechanical", "Computer Science"];
    const together = policy("P", [rule("r1", parts.map((b, i) => branch(`r1${i}`, b)))]);
    const apart = policy("P", parts.map((b, i) => rule(`r${i}`, [branch(`r${i}a`, b)])));
    for (const p of [together, apart]) {
      expect(run(facts({ policies: [p], records: [inBranch("A", "Civil Engineering")] }), { P, A: "Priya Menon: Civil" })).toEqual(["eligible", "A", "P"]);
    }
  });
  it("keeps different cutoffs for different branches apart", () => {
    const b = (id: string, name: string, min: number) => [branch(id, name, "CSE needs 7, ECE needs 8"), { ...cgpa(min).any_of[0]![0]!, id: `${id}-c` }];
    const policies = [policy("P", [rule("r", b("x", "CSE", 7), b("y", "ECE", 8))])];
    const records = [inBranch("A", "ECE"), record("B", "cgpa", 7.5)];
    expect(run(facts({ policies, records }), { P: "", A: "Priya Menon: ECE", B: "Priya Menon: 7.5" })[0]).toBe("ineligible");
  });
  it("leaves open-ended wording to the model", () => {
    const policies = [policy("P", [rule("r", [branch("r1", "any branch except Civil")])])];
    expect(run(facts({ policies, records: [inBranch("A", "CSE", { passes: ["r1"] })] }), { P, A: "Priya Menon: CSE" })).toEqual(["eligible", "A", "P"]);
  });
  it("does not call a similar name, a semester SGPA or the same branch in other words a conflict", () => {
    const policies = [policy("P", [cgpa(), rule("r", [branch("r1", "CSE")])])];
    const records = [record("A", "cgpa", 7.4), record("X", "cgpa", 6.1), record("S", "cgpa", 5.5), inBranch("B", "CSE"), inBranch("C", "Computer Science and Engineering")];
    expect(run(facts({ policies, records }), {
      P, A: "Priya Menon: CGPA 7.4", X: "Priya Menen: CGPA 6.1", S: "Priya Menon, semester 2: SGPA 5.5", B: "Priya Menon: CSE", C: "Priya Menon: Computer Science and Engineering",
    })[0]).toBe("eligible");
  });
  it("still reports two official records with different values", () => {
    const records = [record("A", "cgpa", 7.4), record("B", "cgpa", 6.1)];
    expect(run(facts({ policies: [policy("P", [cgpa()])], records }), { P, A: "Priya Menon: 7.4", B: "Priya Menon: 6.1" })).toEqual(["insufficient_info", "A", "B", "P"]);
  });
  it("ignores a lookalike company's notice, and one that starts later", () => {
    const change = [{ replaces: "cgpa", rule: cgpa(9) }];
    const f = () => facts({ policies: [policy("P", [cgpa()])], notices: [notice("N", change)], records: [record("A", "cgpa", 7.4)] }, "2027-02-01");
    const A = "Priya Menon: 7.4";
    expect(run(f(), { P, A, N: "Zentro notice: cutoff is now 9" })).toEqual(["eligible", "A", "P"]);
    expect(run(f(), { P, A, N: "Zentra notice: cutoff is 9 with effect from 5 May 2027" })).toEqual(["eligible", "A", "P"]);
    expect(run(f(), { P, A, N: "Zentra notice: cutoff is now 9" })).toEqual(["ineligible", "A", "N", "P"]);
  });
});
