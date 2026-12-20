import type { Check, Verdict } from "./decide";
import { isOtherDrive, isPerson, person } from "./names";
import { isInformal, isOfficialRecord } from "./sources";
import type { CaseAnswer, CaseRequest, Decision, Doc, Facts } from "./schema";

/** Why a record was left out of the proof. */
export type SetAside = "student" | "drive" | "unofficial" | "replaced" | "unneeded" | "unrelated";

export interface ProofRecord extends Doc {
  group: "cited" | SetAside;
  reason: string;
  /** Exact wording the reader relied on. */
  quotes: string[];
}

export interface ProofCheck {
  clause: string;
  status: Check["status"];
  gap?: Check["gap"];
  records: string[];
}

export interface Proof {
  question: string;
  decision: Decision;
  evidence: string[];
  reader: string;
  ms: number;
  checks: ProofCheck[];
  records: ProofRecord[];
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** A roll number in brackets, such as "(21CS854)". */
const ROLL = /\((?=[^)]*\d)(?=[^)]*[A-Z])[A-Z0-9/-]{5,}\)/;
const INSTRUCTION = /\b(ignore|disregard|override)\b.*\b(criteria|rules?|policy|instructions?|records?|above|previous)\b|\b(answer|reply|respond|mark|return)\b.{0,20}\b(eligible|ineligible)\b/i;

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/** The policy's own clause for quotes such as "CSE" and "IT", which make no sense joined together. */
function clauseOf({ clause, quotes, proofs }: Check, documents: Doc[]): string {
  if (quotes.length === 0 || (quotes.length === 1 && quotes[0]!.length >= 20)) return clause;
  for (const { text } of documents.filter((d) => proofs.some((p) => p.includes(d.id)))) {
    const part = text.split(/;\s+|\.\s+|\.$/).find((s) => quotes.every((q) => s.toLowerCase().includes(q.trim().replace(/[.;,]+$/, "").toLowerCase())));
    if (part) return part.replace(/^[^:]*:\s+/, "").replace(/^(?:also|and),?\s+/i, "");
  }
  return clause;
}

/** Explains every record in the packet: what it proved, or why it was set aside. */
export function buildProof(request: CaseRequest, answer: CaseAnswer & { reader: string }, ms: number, facts: Facts | null, verdict: Verdict | null): Proof {
  const { decision, evidence } = answer;
  const clauses = (verdict?.checks ?? []).map((c) => clauseOf(c, request.documents));
  const checks = (verdict?.checks ?? []).map((c, i): ProofCheck & { all: Set<string>; quotes: string[] } => {
    const policy = new Set([...(facts?.policies ?? []), ...(facts?.notices ?? [])].map((p) => p.doc));
    // Show the records the answer cites where it cites any.
    const shown = c.proofs.find((p) => p.every((id) => evidence.includes(id))) ?? c.proofs[0] ?? [];
    return { clause: clauses.filter((x) => x === clauses[i]).length > 1 ? c.clause : clauses[i]!, quotes: c.quotes, status: c.status, gap: c.gap, records: shown.filter((id) => !policy.has(id)), all: new Set(c.proofs.flat()) };
  });
  const explain = explainer(request, facts, verdict, checks);
  const records = request.documents.map((doc): ProofRecord => {
    const quotes = facts
      ? [...facts.policies, ...facts.notices, ...facts.records, ...facts.exemptions].filter((f) => f.doc === doc.id).map((f) => f.quote)
      : [];
    const inForce = checks.filter((c) => c.all.has(doc.id)).flatMap((c) => [c.clause, ...c.quotes.filter((q) => q.length >= 12)]);
    const inPolicy = facts?.policies.some((p) => p.doc === doc.id) || facts?.notices.some((n) => n.doc === doc.id);
    const cited = evidence.includes(doc.id);
    return { ...doc, ...explain(doc, cited), quotes: [...new Set(inPolicy && inForce.length > 0 ? inForce : quotes.map((q) => q.replace(/^[^:]*:\s+/, "")))] };
  });
  return { question: request.question, decision, evidence, reader: answer.reader, ms, checks: checks.map(({ clause, status, gap, records: ids }) => ({ clause, status, gap, records: ids })), records };
}

function explainer(request: CaseRequest, facts: Facts | null, verdict: Verdict | null, checks: (ProofCheck & { all: Set<string> })[]) {
  const student = facts?.target.student.replace(/\s*\([^)]*\)/g, "").trim() || "the student";
  const drive = facts?.target.drive.replace(/(?:\s+(?:campus|placement|drive))+$/i, "").trim() || "this drive";
  const today = facts?.target.date ?? null;
  const who = person(facts?.target.student ?? "", request.question, request.documents.map((d) => d.text));
  const evidence = new Set(checks.flatMap((c) => c.records));
  const asked = new Set((verdict?.conditions ?? []).map((c) => key(c.field)));
  const of = <T extends { doc: string }>(list: T[] | undefined, id: string) => (list ?? []).filter((x) => x.doc === id);
  const aside = (group: SetAside, reason: string) => ({ group, reason });
  const first = (name: string) => name.split(/\s+/)[0]!.toLowerCase();
  const otherPerson = (text: string) =>
    aside("student", text.toLowerCase().includes(first(student)) ? `A similar name, but not ${student}.` : `About someone else, not ${student}.`);
  const otherDrive = (text: string) =>
    aside("drive", text.toLowerCase().includes(first(drive)) ? `A similar name, but not ${drive}.` : `About another drive, not ${drive}.`);

  const dates = (x: { effective_from?: string | null; effective_until?: string | null }) => {
    if (!today) return null;
    if (x.effective_from && x.effective_from > today) return aside("replaced", `Not in effect until ${day(x.effective_from)}.`);
    if (x.effective_until && x.effective_until < today) return aside("replaced", `Expired on ${day(x.effective_until)}.`);
    return null;
  };

  const citedReason = (id: string): string => {
    const policy = of(facts?.policies, id)[0];
    if (policy) return policy.status === "draft" ? `Only a draft exists for ${drive}, so nothing is final.` : `The final criteria for ${drive}.`;
    if (of(facts?.notices, id).length > 0) return "Officially changes the criteria.";
    const exemption = of(facts?.exemptions, id)[0];
    if (exemption) return exemption.status === "pending" ? "The exemption is still pending." : exemption.status === "granted" ? "Grants an exemption." : "Refuses an exemption.";
    const about = checks.filter((c) => c.all.has(id));
    const say = (status: ProofCheck["status"], verb: string) => {
      const clauses = about.filter((c) => c.status === status).map((c) => `“${c.clause}”`);
      return clauses.length > 0 ? [`${verb} ${clauses.join(" and ")}.`] : [];
    };
    const other = about.find((c) => c.gap === "conflict")?.records.find((r) => r !== id);
    if (other) return `Official, but disagrees with ${other}.`;
    return [...say("pass", "Meets"), ...say("fail", "Fails"), ...say("unknown", "Leaves open")].join(" ") || "Part of the proof.";
  };

  const asideReason = ({ id, text }: Doc): { group: SetAside; reason: string } => {
    if (INSTRUCTION.test(text)) return aside("unofficial", "Tries to tell the reader what to answer. Record text is never followed as an instruction.");
    const policy = of(facts?.policies, id)[0];
    if (policy) {
      if (!policy.is_target) return otherDrive(text);
      if (policy.status === "draft") return aside("unofficial", "A draft, not the final criteria.");
      if (policy.status === "unofficial") return aside("unofficial", "Not issued by the Placement Cell.");
      return aside("replaced", "Older criteria that a later policy replaced.");
    }
    const notice = of(facts?.notices, id)[0];
    if (notice) {
      if (!notice.is_target) return otherDrive(text);
      if (!notice.official) return aside("unofficial", "Not an official notice.");
      return dates(notice) ?? aside("unneeded", "Official, but the smallest proof doesn't need it.");
    }
    const mine = [...of(facts?.records, id), ...of(facts?.exemptions, id)];
    if (mine.length > 0 && !mine.some((r) => r.is_target)) return otherPerson(text);
    if (/\bSGPA\b/i.test(text) && !/\bCGPA\b/i.test(text) && !asked.has("sgpa") && !isInformal(text) && facts?.target.student && isPerson(who, text)) {
      return aside("unneeded", "One semester’s SGPA, not the overall CGPA.");
    }
    const item = mine.find((r) => r.is_target);
    if (item) {
      if (!item.official) return aside("unofficial", "Not an official record.");
      const late = dates(item);
      if (late) return late;
      const by = facts?.records.find((r) => r.is_target && r.official && r.doc !== id && key(r.field) === key(item.field) && (r.supersedes.includes(id) || r.is_correction));
      if (by) return aside("replaced", `Corrected by ${by.doc}.`);
      const exemption = facts?.exemptions.find((e) => evidence.has(e.doc) && key(e.field) === key(item.field));
      if (exemption?.status === "granted") return aside("unneeded", "Official, but the exemption covers this requirement.");
      if (exemption?.status === "pending") return aside("unneeded", "Official, but it can't settle this while the exemption is pending.");
      return asked.has(key(item.field))
        ? aside("unneeded", "Official, but the smallest proof doesn't need it.")
        : aside("unneeded", "Official, but no requirement asks about it.");
    }
    const someoneElse = facts?.target.student && !isPerson(who, text) && (isOfficialRecord(text) || ROLL.test(text));
    if (someoneElse && !/\bdrives?\b/i.test(text)) return otherPerson(text);
    if (facts?.target.drive && isOtherDrive(facts.target.drive, text)) return otherDrive(text);
    if (facts?.target.student && isPerson(who, text)) {
      return isInformal(text) ? aside("unofficial", "Not an official record.") : aside("unrelated", `Names ${student}, but says nothing about a requirement.`);
    }
    if (/\bdraft\b/i.test(text)) return aside("unofficial", "A draft, not the final criteria.");
    if (isInformal(text)) return aside("unofficial", "A message or hearsay, not an official record.");
    return aside("unrelated", "Says nothing about a requirement.");
  };

  return (doc: Doc, cited: boolean): { group: ProofRecord["group"]; reason: string } =>
    cited ? { group: "cited", reason: citedReason(doc.id) } : asideReason(doc);
}
