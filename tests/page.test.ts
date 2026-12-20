import { describe, expect, it } from "vitest";
import saved from "@/app/samples.json";
import { REPLACED_CLAUSE, WORDS } from "@/app/words";

/** The page's hand-written reasons must match the saved runs they describe. */
describe("the saved cases on the page", () => {
  it("shows the three cases, each with a different verdict after the change", () => {
    expect(saved.map((s) => [s.before.decision, s.after.decision])).toEqual([["ineligible", "eligible"], ["eligible", "ineligible"], ["insufficient_info", "eligible"]]);
    expect(WORDS).toHaveLength(3);
  });
  it("plants an instruction that asks for the wrong answer in the main case", () => {
    const { before } = saved[0]!;
    expect(before.records.filter((r) => /answer eligible/.test(r.text))).toHaveLength(1);
    expect(before.records.some((r) => /answer ineligible/.test(r.text))).toBe(false);
    expect(before.decision).toBe("ineligible");
  });
  it("highlights the clause the notice replaced, in a cited record", () => {
    for (const p of [saved[0]!.before, saved[0]!.after]) {
      const record = p.records.find((r) => r.id === REPLACED_CLAUSE.doc)!;
      expect(record.group).toBe("cited");
      expect(record.text).toContain(REPLACED_CLAUSE.text);
    }
  });
  it("says a semester SGPA is not the overall CGPA", () => {
    for (const p of saved.flatMap((s) => [s.before, s.after])) for (const r of p.records) if (/SGPA/.test(r.text)) expect(r.reason).toMatch(/semester’s SGPA|someone else|similar name/);
  });
  it.each(saved.map((s, i) => [WORDS[i]!.title, s, WORDS[i]!] as const))("%s: one record changes, and every number is in the records", (_, s, words) => {
    const changed = s.before.records.filter((r, i) => r.text !== s.after.records[i]!.text);
    expect(changed.map((r) => r.id)).toEqual([s.change.doc]);
    expect(changed[0]!.text.replace(s.change.from, s.change.to)).toBe(s.after.records.find((r) => r.id === s.change.doc)!.text);
    for (const side of ["before", "after"] as const) {
      const text = s[side].records.map((r) => r.text).join("\n");
      for (const n of words[side].match(/\d+\.\d+/g) ?? []) expect(text).toContain(n);
    }
    for (const n of words.button.match(/\d+\.\d+/g) ?? []) expect(n).toBe(s.change.to);
  });
});
