import { describe, expect, it } from "vitest";
import { decide } from "@/lib/decide";
import { RULES, type RulesConfig } from "@/lib/rules-config";
import type { Facts } from "@/lib/schema";
import { backlogs, cgpa, cond, exemption, facts, notice, policy, record, rule } from "./helpers";

const run = (f: Facts, config: Partial<RulesConfig> = {}) => {
  const v = decide(f, { ...RULES, ...config })!;
  return [v.decision, ...[...v.evidence].sort()];
};
const P = policy("P", [cgpa(), backlogs()]);

describe("basic decisions", () => {
  it("eligible: cites the policy and each proof", () => {
    expect(run(facts({ policies: [P], records: [record("A", "cgpa", 7.2), record("B", "backlogs", 0)] }))).toEqual(["eligible", "A", "B", "P"]);
  });
  it("passes a CGPA exactly on the cutoff", () => {
    expect(run(facts({ policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 7)] }))).toEqual(["eligible", "A", "P"]);
  });
  it("uses one record that proves two requirements", () => {
    const records = [record("A", "cgpa", 7.2), record("B", "backlogs", 0), record("C", "cgpa", 7.2), record("C", "backlogs", 0)];
    expect(run(facts({ policies: [P], records }))).toEqual(["eligible", "C", "P"]);
  });
  it("a disqualifier wins over missing and conflicting records", () => {
    const three = policy("P", [cgpa(), backlogs(), rule("att", [cond("att", "attendance", "gte", 75)])]);
    const records = [record("A", "cgpa", 6), record("B", "backlogs", 0), record("C", "backlogs", 2)];
    expect(run(facts({ policies: [three], records }))).toEqual(["ineligible", "A", "P"]);
  });
  it("missing: policy alone, or with the record that shows the gap", () => {
    const A = record("A", "cgpa", 7.2);
    expect(run(facts({ policies: [P], records: [A] }))).toEqual(["insufficient_info", "P"]);
    expect(run(facts({ policies: [P], records: [A, record("G", "backlogs", null)] }))).toEqual(["insufficient_info", "G", "P"]);
  });
  it("ignores other people, other drives, drafts and unofficial records", () => {
    const f = facts({
      policies: [policy("X", [cgpa(9)], { is_target: false }), policy("D", [cgpa(9)], { status: "draft" }), P],
      records: [
        record("O", "cgpa", 5, { is_target: false }), record("U", "cgpa", 5, { official: false }),
        record("A", "cgpa", 7.2), record("B", "backlogs", 0),
      ],
    });
    expect(run(f)).toEqual(["eligible", "A", "B", "P"]);
  });
  it("never calls a policy with no readable rules eligible", () => {
    expect(run(facts({ policies: [policy("P", [])] }))).toEqual(["insufficient_info", "P"]);
  });
  it("judges text requirements by the condition IDs a record meets", () => {
    const b = policy("P", [rule("br", [cond("br", "branch", "text", null)])]);
    const rec = (extra: object) => record("A", "branch", null, { kind: "value", text: "cse", ...extra });
    expect(run(facts({ policies: [b], records: [rec({ passes: ["br"] })] }))).toEqual(["eligible", "A", "P"]);
    expect(run(facts({ policies: [b], records: [rec({ fails: ["br"] })] }))).toEqual(["ineligible", "A", "P"]);
    expect(run(facts({ policies: [b], records: [rec({})] }))).toEqual(["insufficient_info", "A", "P"]);
  });
});

describe("either/or", () => {
  const either = policy("P", [rule("r", [cond("c", "cgpa", "gte", 8)], [cond("t", "test", "gte", 80)])]);
  it("passes if one branch passes", () => {
    expect(run(facts({ policies: [either], records: [record("A", "cgpa", 7), record("T", "test", 85)] }))).toEqual(["eligible", "P", "T"]);
  });
  it("fails only if every branch fails, and cites each", () => {
    expect(run(facts({ policies: [either], records: [record("A", "cgpa", 7), record("T", "test", 70)] }))).toEqual(["ineligible", "A", "P", "T"]);
  });
  it("is unknown if one branch fails and the other is missing", () => {
    expect(run(facts({ policies: [either], records: [record("A", "cgpa", 7)] }))).toEqual(["insufficient_info", "P"]);
  });
});

describe("exemptions", () => {
  const exemptible = policy("P", [{ ...cgpa(), exemption_allowed: true }]);
  const low = record("A", "cgpa", 6);
  it("granted replaces the requirement and is cited", () => {
    expect(run(facts({ policies: [exemptible], records: [low], exemptions: [exemption("E", "cgpa", "granted")] }))).toEqual(["eligible", "E", "P"]);
  });
  it("granted with a relaxed cutoff also needs the record", () => {
    const relaxed = (min: number) => [exemption("E", "cgpa", "granted", { replacement: cond("e", "cgpa", "gte", min) })];
    expect(run(facts({ policies: [exemptible], records: [low], exemptions: relaxed(6) }))).toEqual(["eligible", "A", "E", "P"]);
    expect(run(facts({ policies: [exemptible], records: [low], exemptions: relaxed(6.5) }))).toEqual(["ineligible", "A", "E", "P"]);
  });
  it("pending is insufficient, denied and unofficial are not exemptions", () => {
    const with_ = (e: ReturnType<typeof exemption>) => facts({ policies: [exemptible], records: [low], exemptions: [e] });
    expect(run(with_(exemption("E", "cgpa", "pending")))).toEqual(["insufficient_info", "E", "P"]);
    expect(run(with_(exemption("E", "cgpa", "denied")))).toEqual(["ineligible", "A", "P"]);
    expect(run(with_(exemption("E", "cgpa", "granted", { official: false })))).toEqual(["ineligible", "A", "P"]);
  });
  it("not mentioned follows its switch", () => {
    const f = facts({ policies: [exemptible], records: [low] });
    expect(run(f)).toEqual(["ineligible", "A", "P"]);
    expect(run(f, { exemptionNotMentioned: "insufficient_info" })).toEqual(["insufficient_info", "A", "P"]);
  });
});

describe("amendments", () => {
  const raise = (from: string | null) => notice("N", [{ replaces: "cgpa", rule: rule("n", [cond("n", "cgpa", "gte", 7.5)]) }], { effective_from: from });
  const base = { policies: [policy("P", [cgpa()])], records: [record("A", "cgpa", 7.2)] };
  it("applies from its effective date and is cited", () => {
    expect(run(facts({ ...base, notices: [raise("2027-01-10")] }, "2027-01-10"))).toEqual(["ineligible", "A", "N", "P"]);
  });
  it("does not apply before its effective date", () => {
    expect(run(facts({ ...base, notices: [raise("2027-01-10")] }, "2027-01-09"))).toEqual(["eligible", "A", "P"]);
  });
  it("without a drive date follows its switch", () => {
    const f = facts({ ...base, notices: [raise("2027-01-10")] });
    expect(run(f)).toEqual(["ineligible", "A", "N", "P"]);
    expect(run(f, { undatedDrive: "ignore_notice" })).toEqual(["eligible", "A", "P"]);
  });
  it("can remove a requirement, or add one", () => {
    expect(run(facts({ ...base, records: [], notices: [notice("N", [{ replaces: "cgpa", rule: null }])] }))).toEqual(["eligible", "N", "P"]);
    expect(run(facts({ ...base, notices: [notice("N", [{ replaces: null, rule: backlogs() }])] }))).toEqual(["insufficient_info", "N", "P"]);
  });
  it("is not cited when the disqualifier doesn't rely on it", () => {
    const f = facts({ policies: [P], records: [record("A", "cgpa", 7.2), record("B", "backlogs", 1)], notices: [raise(null)] });
    expect(run(f)).toEqual(["ineligible", "B", "P"]);
  });
  it("amended but missing follows its switch", () => {
    const f = facts({ ...base, records: [], notices: [raise(null)] });
    expect(run(f)).toEqual(["insufficient_info", "P"]);
    expect(run(f, { amendedButMissing: "cite_policy_and_notice" })).toEqual(["insufficient_info", "N", "P"]);
  });
  it("ignores an unofficial notice", () => {
    const fake = notice("N", raise(null).changes, { official: false });
    expect(run(facts({ ...base, notices: [fake] }))).toEqual(["eligible", "A", "P"]);
  });
});

describe("corrections and conflicts", () => {
  const p = policy("P", [cgpa()]);
  const pair = (a: number, b: number) => facts({ policies: [p], records: [record("A", "cgpa", a), record("B", "cgpa", b)] });
  it("cites an official correction, not the old record", () => {
    const fix = (extra: object) => facts({ policies: [p], records: [record("A", "cgpa", 6), record("C", "cgpa", 7.4, extra)] });
    expect(run(fix({ is_correction: true }))).toEqual(["eligible", "C", "P"]);
    expect(run(fix({ supersedes: ["A"] }))).toEqual(["eligible", "C", "P"]);
    expect(run(fix({ is_correction: true, official: false }))).toEqual(["ineligible", "A", "P"]);
  });
  it("one passes and one fails: insufficient, citing both", () => {
    expect(run(pair(7.2, 6.8))).toEqual(["insufficient_info", "A", "B", "P"]);
  });
  it("equal values are not a conflict", () => {
    expect(run(pair(7.2, 7.2))).toEqual(["eligible", "A", "P"]);
  });
  it("both pass follows its switch", () => {
    // The organizers confirmed on 20 Dec: both pass means the requirement is met, citing either record.
    expect(run(pair(7.2, 7.4))).toEqual(["eligible", "A", "P"]);
    expect(run(pair(7.2, 7.4), { bothPass: "insufficient_info" })).toEqual(["insufficient_info", "A", "B", "P"]);
  });
  it("both fail follows its switch", () => {
    expect(run(pair(6.2, 6.4))).toEqual(["ineligible", "A", "P"]);
    expect(run(pair(6.2, 6.4), { bothFail: "insufficient_info" })).toEqual(["insufficient_info", "A", "B", "P"]);
  });
  it("missing plus conflict follows its switch", () => {
    const f = facts({ policies: [P], records: [record("A", "cgpa", 7.2), record("B", "cgpa", 6.8), record("G", "backlogs", null)] });
    expect(run(f)).toEqual(["insufficient_info", "A", "B", "P"]);
    expect(run(f, { missingPlusConflict: "cite_missing" })).toEqual(["insufficient_info", "G", "P"]);
    expect(run(f, { missingPlusConflict: "cite_both" })).toEqual(["insufficient_info", "A", "B", "G", "P"]);
  });
});

describe("which policy counts", () => {
  it("draft only follows its switch", () => {
    const f = facts({ policies: [policy("D", [cgpa()], { status: "draft" })], records: [record("A", "cgpa", 7.2)] });
    expect(run(f)).toEqual(["insufficient_info", "D"]);
    expect(run(f, { draftOnly: "use_draft" })).toEqual(["eligible", "A", "D"]);
  });
  it("a later or superseding final policy replaces the earlier one", () => {
    const records = [record("A", "cgpa", 7.2)];
    const old = policy("P1", [cgpa()], { date: "2026-01-01" });
    expect(run(facts({ policies: [old, policy("P2", [cgpa(7.5)], { date: "2026-06-01" })], records }))).toEqual(["ineligible", "A", "P2"]);
    expect(run(facts({ policies: [old, policy("P2", [cgpa(7.5)], { supersedes: ["P1"] })], records }))).toEqual(["ineligible", "A", "P2"]);
  });
  it("combines a final policy split across two records", () => {
    const records = [record("A", "cgpa", 7.2), record("B", "backlogs", 0)];
    expect(run(facts({ policies: [policy("P1", [cgpa()]), policy("P2", [backlogs()])], records }))).toEqual(["eligible", "A", "B", "P1", "P2"]);
  });
  it("returns nothing when there is no policy at all", () => {
    expect(decide(facts({}))).toBeNull();
  });
});

describe("more than five records", () => {
  const fields = ["a", "b", "c", "d", "e"];
  const big = policy("P", fields.map((f) => rule(f, [cond(f, f, "gte", 1)])));
  it("keeps the policy and the amendment, and cuts the last requirement's record first", () => {
    const n = notice("N", [{ replaces: "a", rule: rule("n", [cond("n", "a", "gte", 2)]) }]);
    const v = decide(facts({ policies: [big], notices: [n], records: fields.map((f) => record(f.toUpperCase(), f, 5)) }))!;
    expect(v.decision).toBe("eligible");
    expect(v.evidence).toEqual(["P", "N", "A", "B", "C"]);
    expect(v.trace.at(-1)).toContain("left out D, E");
  });
  it("keeps the record that proves the most", () => {
    const six = policy("P", [...fields, "f"].map((f) => rule(f, [cond(f, f, "gte", 1)])));
    const records = [...["a", "b", "c", "d"].map((f) => record(f.toUpperCase(), f, 5)), record("Z", "e", 5), record("Z", "f", 5)];
    expect(decide(facts({ policies: [six], records }))!.evidence).toEqual(["P", "Z", "A", "B", "C"]);
  });
});
