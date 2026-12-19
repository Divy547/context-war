import type { Condition, Exemption, Facts, Notice, Policy, Rule, StudentRecord } from "@/lib/schema";

export const cond = (id: string, field: string, op: Condition["op"], number: number | null): Condition => ({
  id, field, op, number, text: null, quote: id,
});
export const rule = (id: string, ...any_of: Condition[][]): Rule => ({ id, any_of, exemption_allowed: false });
export const cgpa = (min = 7) => rule("cgpa", [cond("cgpa", "cgpa", "gte", min)]);
export const backlogs = () => rule("backlogs", [cond("backlogs", "backlogs", "lte", 0)]);
export const policy = (doc: string, rules: Rule[], extra: Partial<Policy> = {}): Policy => ({
  doc, is_target: true, status: "final", date: null, supersedes: [], quote: "", rules, ...extra,
});
export const record = (doc: string, field: string, number: number | null, extra: Partial<StudentRecord> = {}): StudentRecord => ({
  doc, is_target: true, field, kind: number === null ? "pending" : "value", number, text: null, passes: [], fails: [],
  official: true, is_correction: false, supersedes: [], effective_from: null, quote: "", ...extra,
});
export const notice = (doc: string, changes: Notice["changes"], extra: Partial<Notice> = {}): Notice => ({
  doc, is_target: true, official: true, date: null, effective_from: null, effective_until: null, quote: "", changes, ...extra,
});
export const exemption = (doc: string, field: string, status: Exemption["status"], extra: Partial<Exemption> = {}): Exemption => ({
  doc, is_target: true, official: true, status, field, replacement: null, effective_from: null, effective_until: null, quote: "", ...extra,
});
export const facts = (parts: Partial<Facts>, date: string | null = null): Facts => ({
  target: { student: "Asha", drive: "Nexa", date }, policies: [], notices: [], records: [], exemptions: [], ...parts,
});
