import { branchLists, findBranches, isOpenEnded } from "./branches";
import { findEffectiveDate } from "./dates";
import { isDrive, isOtherDrive, isPerson, person } from "./names";
import { findField, parseTarget } from "./readers/rules";
import type { CaseRequest, Condition, Facts, Rule } from "./schema";
import { exemptionStatus, isCorrection, isFromOffice, isOfficialRecord, mayCorrect, saysPending } from "./sources";

const isBranchField = (field: string) =>
  /branch|department|discipline|stream|program|speciali[sz]ation/i.test(field);

/** Branches a condition allows, or null if code can't be sure. */
function allowedBranches({ op, field, text, quote }: Condition): string[] | null {
  if (op !== "text") return null;
  const own = findBranches(text ?? "");
  if (!isBranchField(field) && own.length === 0) return null;
  if (isOpenEnded(text ?? "") || isOpenEnded(quote)) return null;
  // The model may name one branch while quoting the whole list: "CSE, ECE or IT".
  const lists = branchLists(quote);
  const list = own.length === 0 ? lists[0] : lists.find((l) => own.some((b) => l.includes(b)));
  const all = [...new Set([...own, ...(list ?? [])])];
  return all.length > 0 ? all : null;
}

/** True if the text joins these conditions with "or" alone: "a CGPA of 7 or 70% in Class 12". */
function joinedByOr(conditions: Condition[], source: string): boolean {
  const text = source.toLowerCase();
  const spans = conditions
    .map((c) => ({ start: text.indexOf(c.quote.toLowerCase()), length: c.quote.length }))
    .sort((a, b) => a.start - b.start);
  return spans.length > 1 && spans.every((s, i) => {
    if (s.start < 0 || s.length === 0) return false;
    const before = spans[i - 1];
    return !before || /^[\s,]*\bor\s+(?:(?:an?|the|else)\s+)?$/.test(text.slice(before.start + before.length, s.start));
  });
}

/**
 * Corrects what models often get wrong and code can check: who and which drive
 * a record is about, which branches match, and when a notice starts. Where the
 * wording is unclear, the model's reading is kept.
 */
export function cleanFacts(original: Facts, { question, documents }: CaseRequest): { facts: Facts; notes: string[] } {
  const facts = structuredClone(original);
  const notes: string[] = [];
  const texts = new Map(documents.map((d) => [d.id, d.text]));
  const text = (doc: string) => texts.get(doc) ?? "";

  // --- The right student and drive
  const asked = parseTarget(question);
  const inQuestion = (s: string) => s.trim() !== "" && question.toLowerCase().includes(s.trim().toLowerCase());
  const student = person(inQuestion(facts.target.student) ? facts.target.student : asked.student, question, documents.map((d) => d.text));
  const drive = inQuestion(facts.target.drive) ? facts.target.drive : asked.drive;
  const reject = (item: { doc: string; is_target: boolean }, who: string) => {
    if (item.is_target) notes.push(`${item.doc} is about a different ${who}, so it is ignored.`);
    item.is_target = false;
  };
  for (const item of [...facts.policies, ...facts.notices, ...facts.exemptions]) {
    if (isOtherDrive(drive, text(item.doc))) reject(item, "drive");
  }
  for (const item of [...facts.policies, ...facts.notices]) {
    if (item.is_target || !isDrive(drive, text(item.doc))) continue;
    item.is_target = true;
    notes.push(`${item.doc} names this drive, so it counts.`);
  }
  for (const item of [...facts.records, ...facts.exemptions]) {
    if (!isPerson(student, text(item.doc))) reject(item, "student");
  }
  for (const r of facts.records) {
    if (!r.is_target && student.name.length > 0 && isPerson(student, text(r.doc))) r.is_target = true;
  }

  // --- Who issued a record, and whether it corrects another
  for (const item of [...facts.records, ...facts.exemptions]) {
    if (item.official || !item.is_target || !isFromOffice(text(item.doc))) continue;
    item.official = true;
    notes.push(`${item.doc} comes from an office that issues records, so it is official.`);
  }
  for (const r of facts.records) {
    if (r.official && r.kind === "value" && isCorrection(text(r.doc))) r.is_correction = true;
    else if ((r.is_correction || r.supersedes.length > 0) && !mayCorrect(text(r.doc)) && !r.supersedes.some((id) => text(r.doc).includes(id))) {
      r.is_correction = false;
      r.supersedes = [];
    }
  }

  // --- A semester's SGPA is not the CGPA
  for (const r of facts.records) {
    if (/cgpa/i.test(r.field) && /\bSGPA\b/i.test(text(r.doc)) && !/\bCGPA\b/i.test(text(r.doc))) r.field = "sgpa";
  }

  // --- When a notice starts
  for (const n of facts.notices) {
    if (!n.effective_from && !n.effective_until) n.effective_from = findEffectiveDate(text(n.doc));
  }

  // --- A stated number read as pending: "2 papers not yet cleared"
  const numeric = new Set(
    [...facts.policies.flatMap((p) => p.rules), ...facts.notices.flatMap((n) => n.changes.flatMap((c) => c.rule ?? []))]
      .flatMap((r) => r.any_of.flat()).filter((c) => c.op !== "text").map((c) => c.field),
  );
  for (const r of facts.records) {
    if (r.kind !== "pending" || !numeric.has(r.field) || saysPending(text(r.doc))) continue;
    const stated = r.quote.replace(/\([^)]*\)/g, " ").replace(/\b(?:class|semester|sem)\s*\d+\b|\b\d+(?:st|nd|rd|th)\b/gi, " ").match(/(?<![\w.-])\d+(?:\.\d+)?(?![\w-])/g) ?? [];
    if (stated.length !== 1) continue;
    r.kind = "value";
    r.number = Number(stated[0]);
  }

  // --- Which rule a notice changes. Models sometimes give a condition's ID, a draft's rule or nothing.
  const finalRules = facts.policies.filter((p) => p.is_target && p.status === "final").flatMap((p) => p.rules);
  const changeable = [...finalRules, ...facts.notices.flatMap((n) => n.changes.flatMap((c) => c.rule ?? []))];
  const only = (rule: Rule) => (rule.any_of.flat().length === 1 ? rule.any_of[0]?.[0] : undefined);
  const sameField = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  for (const n of facts.notices) {
    for (const change of n.changes) {
      if (changeable.some((r) => r.id === change.replaces && r !== change.rule)) continue;
      const byCondition = changeable.find((r) => r !== change.rule && r.any_of.flat().some((c) => c.id === change.replaces));
      const now = change.rule ? only(change.rule) : undefined;
      // A new cutoff for something the policy already limits the same way replaces the old cutoff.
      const alike = now && now.op !== "text"
        ? finalRules.filter((r) => { const was = only(r); return was && was.op === now.op && sameField(was.field, now.field); })
        : [];
      const old = byCondition ?? (alike.length === 1 ? alike[0] : undefined);
      if (old) change.replaces = old.id;
    }
  }

  // --- "Either A or B" read as "A and B"
  const sourced = [
    ...facts.policies.flatMap((p) => p.rules.map((rule) => ({ doc: p.doc, rule }))),
    ...facts.notices.flatMap((n) => n.changes.flatMap((c) => (c.rule ? [{ doc: n.doc, rule: c.rule }] : []))),
  ];
  for (const { doc, rule } of sourced) {
    if (rule.any_of.length !== 1 || !joinedByOr(rule.any_of[0]!, text(doc))) continue;
    rule.any_of = rule.any_of[0]!.map((c) => [c]);
    notes.push(`${doc} joins the parts of requirement ${rule.id} with "or", so one is enough.`);
  }

  // --- Branches
  const groups: Rule[][] = [
    ...facts.policies.map((p) => p.rules),
    ...facts.notices.map((n) => n.changes.flatMap((c) => c.rule ?? [])),
  ];
  const allowed = new Map<Condition, string[]>();
  for (const rules of groups) {
    for (const rule of rules) {
      for (const all of rule.any_of) {
        // A student has one branch, so several required branches are alternatives.
        const found = all.map((c) => [c, allowedBranches(c)] as const).filter(([, list]) => list !== null);
        const union = [...new Set(found.flatMap(([, list]) => list!))];
        for (const [c] of found) allowed.set(c, union);
      }
    }
    const single = rules.filter((r) => r.any_of.length === 1 && r.any_of[0]!.length > 0 && r.any_of[0]!.every((c) => allowed.has(c)));
    if (single.length > 1) {
      const union = [...new Set(single.flatMap((r) => r.any_of[0]!.flatMap((c) => allowed.get(c)!)))];
      for (const c of single.flatMap((r) => r.any_of[0]!)) allowed.set(c, union);
    }
  }

  // Models sometimes cite a rule's ID where its only condition's ID was wanted.
  const conditions = groups.flat().flatMap((r) => r.any_of.flat());
  const ids = new Set(conditions.map((c) => c.id));
  const onlyCondition = new Map(
    groups.flat().filter((r) => r.any_of.flat().length === 1 && !ids.has(r.id)).map((r) => [r.id, r.any_of[0]![0]!.id]),
  );
  const branchIds = new Set([...allowed.keys()].map((c) => c.id));
  for (const r of facts.records) {
    r.passes = r.passes.map((id) => onlyCondition.get(id) ?? id);
    r.fails = r.fails.map((id) => onlyCondition.get(id) ?? id);
    if (r.kind !== "value" || r.number !== null) continue;
    const own = findBranches(r.text ?? "");
    const branches = own.length > 0 ? own : isBranchField(r.field) ? findBranches(r.quote) : [];
    if (branches.length !== 1 || (!isBranchField(r.field) && own.length === 0)) continue;
    const branch = branches[0]!;
    r.field = "branch";
    r.text = branch;
    r.passes = r.passes.filter((id) => !branchIds.has(id));
    r.fails = r.fails.filter((id) => !branchIds.has(id));
    for (const [c, list] of allowed) (list.includes(branch) ? r.passes : r.fails).push(c.id);
  }
  for (const c of allowed.keys()) c.field = "branch";

  // --- An office's exemption record the model didn't report
  for (const { id, text: t } of documents) {
    const status = exemptionStatus(t);
    if (!status || !isFromOffice(t) || !isPerson(student, t) || isOtherDrive(drive, t)) continue;
    if (facts.exemptions.some((e) => e.doc === id)) continue;
    const about = [...new Set(conditions.map((c) => c.field))].filter((f) => {
      const words = f.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !/^(?:active|current|aggregate|minimum|percent(?:age)?|class|marks|history|total)$/.test(w));
      return words.some((w) => t.toLowerCase().includes(w.replace(/s$/, "")));
    });
    if (about.length !== 1) continue;
    facts.exemptions.push({
      doc: id, is_target: true, official: true, status, field: about[0]!, replacement: null,
      effective_from: null, effective_until: null, quote: t,
    });
    notes.push(`${id} is a ${status} exemption the reading left out.`);
  }

  // --- An office's "result pending" record the model didn't report
  const aboutField = (c: Condition, t: string) => {
    if (c.field === "branch" || isBranchField(c.field)) return isBranchField(t);
    const name = findField(`${c.field.replace(/_/g, " ")} ${c.quote}`)?.name;
    return name !== undefined && findField(t)?.name === name;
  };
  for (const { id, text: t } of documents) {
    if (!saysPending(t) || exemptionStatus(t) || !isFromOffice(t) || !isPerson(student, t)) continue;
    if (facts.records.some((r) => r.doc === id) || facts.exemptions.some((e) => e.doc === id)) continue;
    const about = [...new Set(conditions.filter((c) => aboutField(c, t.slice(t.indexOf(":") + 1))).map((c) => c.field))];
    if (about.length !== 1) continue;
    facts.records.push({
      doc: id, is_target: true, field: about[0]!, kind: "pending", number: null, text: null, passes: [], fails: [],
      official: true, is_correction: false, supersedes: [], effective_from: null, quote: t,
    });
    notes.push(`${id} says a result is pending, which the reading left out.`);
  }

  // --- A plain official record the model didn't report: one known field, one number
  const reported = new Set([...facts.policies, ...facts.notices, ...facts.records, ...facts.exemptions].map((x) => x.doc));
  for (const { id, text: t } of documents) {
    if (reported.has(id) || !isOfficialRecord(t) || student.name.length === 0 || !isPerson(student, t)) continue;
    if (saysPending(t) || exemptionStatus(t) || /\b(?:SGPA|semester|provisional|expected|predicted|projected|estimated|target|mock|sample|internal)\b/i.test(t)) continue;
    const about = [...new Set(conditions.filter((c) => c.op !== "text" && aboutField(c, t)).map((c) => c.field))];
    const numbers = t.replace(/\([^)]*\)/g, " ").replace(/\b(?:class|grade)\s*\d+\b|\b\d+(?:st|nd|rd|th)\b|\b(?=\w*\d)(?=\w*[a-z])\w+\b/gi, " ").match(/(?<![\w.-])\d+(?:\.\d+)?(?![\w-])/g) ?? [];
    if (about.length !== 1 || numbers.length !== 1) continue;
    facts.records.push({
      doc: id, is_target: true, field: about[0]!, kind: "value", number: Number(numbers[0]), text: null, passes: [], fails: [],
      official: true, is_correction: isCorrection(t), supersedes: [], effective_from: null, quote: t,
    });
    notes.push(`${id} states a ${about[0]} of ${numbers[0]}, which the reading left out.`);
  }

  // --- A pending value under a longer name: "branch_status" is about "branch"
  const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const fields = new Map(conditions.map((c) => [simple(c.field), c.field]));
  for (const r of facts.records) {
    if (r.kind !== "pending" || fields.has(simple(r.field)) || /exempt|waive|relax/i.test(r.field)) continue;
    const short = simple(r.field).replace(/(?:_(?:status|result|value|verification|confirmation|update|change|request|review|pending))+$/, "");
    const field = fields.get(short) ?? (isBranchField(r.field) ? fields.get("branch") : undefined);
    if (field) r.field = field;
  }
  return { facts, notes };
}
