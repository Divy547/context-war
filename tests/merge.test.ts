import { describe, expect, it } from "vitest";
import { combineFacts } from "@/lib/merge";
import type { Facts } from "@/lib/schema";
import { cgpa, cond, exemption, facts, notice, policy, record, rule } from "./helpers";

const request = (texts: Record<string, string>) => ({ case_id: "", question: "", documents: Object.entries(texts).map(([id, text]) => ({ id, text })) });
const named = (id: string, field: string, min: number, quote: string) => rule(id, [{ ...cond(`${id}c`, field, "gte", min), quote }]);

describe("combining two readings", () => {
  const first = () => facts({ policies: [policy("P", [named("r1", "cgpa", 7, "CGPA of 7")])], records: [record("A", "cgpa", 7.5, { quote: "7.5" })] });
  const other = (parts: Partial<Facts>) => facts({ policies: [policy("P", [named("x", "aggregate", 7, "CGPA of 7")])], ...parts });
  const texts = { P: "CGPA of 7", A: "Transcript: 7.5", B: "Transcript: 6.1", N: "cutoff 8", E: "exempt" };

  it("adds a record only the second one has, under the first one's field name", () => {
    const f = combineFacts(first(), other({ records: [record("A", "aggregate", 7.5, { quote: "7.5" }), record("B", "aggregate", 6.1, { quote: "6.1" })] }), request(texts));
    expect(f.records.map((r) => [r.doc, r.field, r.number])).toEqual([["A", "cgpa", 7.5], ["B", "cgpa", 6.1]]);
  });
  it("leaves out a value or quote the record doesn't contain", () => {
    const records = [record("B", "aggregate", 5, { quote: "6.1" }), record("B", "aggregate", 6.1, { quote: "six" })];
    expect(combineFacts(first(), other({ records }), request(texts)).records).toHaveLength(1);
  });
  it("lets the record text settle a disagreement, and never reports it as two records", () => {
    const go = (mine: number, theirs: number) => {
      const a = first(); a.records[0]!.number = mine;
      return combineFacts(a, other({ records: [record("A", "aggregate", theirs, { quote: "7.5" })] }), request(texts)).records.map((r) => r.number);
    };
    expect(go(75, 7.5)).toEqual([7.5]);
    expect(go(7.5, 75)).toEqual([7.5]);
  });
  it("adds a notice and points it at the first one's rule, even if the IDs clash", () => {
    const a = facts({ policies: [policy("P", [named("x", "attendance", 75, "75% attendance"), named("r2", "cgpa", 7, "CGPA of 7")])] });
    const f = combineFacts(a, other({ notices: [notice("N", [{ replaces: "x", rule: named("n", "aggregate", 8, "cutoff 8") }])] }), request(texts));
    expect(f.notices[0]!.changes[0]).toMatchObject({ replaces: "r2", rule: { any_of: [[{ field: "cgpa", number: 8 }]] } });
  });
  it("adds an exemption, and a policy the first one missed", () => {
    const f = combineFacts(first(), other({ exemptions: [exemption("E", "aggregate", "pending")] }), request(texts));
    expect(f.exemptions.map((e) => e.field)).toEqual(["cgpa"]);
    expect(combineFacts(facts({}), facts({ policies: [policy("P", [cgpa()])] }), request(texts)).policies).toHaveLength(1);
  });
});
