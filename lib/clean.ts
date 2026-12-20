import { branchLists, findBranches, isOpenEnded } from "./branches";
import { findEffectiveDate, latestDate } from "./dates";
import { isDrive, isForAnotherDrive, isOtherDrive, isOtherEdition, isPerson, person } from "./names";
import { findField, parseTarget } from "./readers/rules";
import type { CaseRequest, Condition, Facts, Rule, StudentRecord } from "./schema";
import { conversionRule, fitScale } from "./scales";
import { allCleared, correctsCorrection, exemptionStatus, isCorrection, isEnrolment, isFromOffice, isOfficialRecord, mayCorrect, mentionsInPassing, refusesCorrection, replacesPolicy, saysPending } from "./sources";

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

/** Branches a condition shuts out: "all except Civil", or "every other branch" after others were named. */
function barredBranches({ op, text, quote }: Condition, named: string[]): string[] | null {
  if (op !== "text") return null;
  for (const t of [quote, text ?? ""]) {
    const at = /\b(?:except(?:ing)?(?: for)?|excluding|other than|but not)\b/i.exec(t);
    const out = at ? findBranches(t.slice(at.index)) : [];
    if (out.length > 0) return out;
  }
  const rest = /\b(?:(?:every|all|any|the) others?|remaining|rest of the|other) (?:\w+ )?(?:branch|department|stream|discipline|student)|\b(?:all|the) others\b|\beveryone else\b/i;
  return rest.test(quote) && named.length > 0 ? named : null;
}

/** True if the text joins these conditions with this word alone: "a CGPA of 7 or 70% in Class 12". */
function joinedBy(word: "or" | "and", conditions: Condition[], source: string): boolean {
  const join = new RegExp(`^[\\s,]*\\b${word}\\s+(?:(?:an?|the|else)\\s+)?$`);
  const text = source.toLowerCase();
  const spans = conditions
    .map((c) => ({ start: text.indexOf(c.quote.toLowerCase()), length: c.quote.length }))
    .sort((a, b) => a.start - b.start);
  return spans.length > 1 && spans.every((s, i) => {
    if (s.start < 0 || s.length === 0) return false;
    const before = spans[i - 1];
    return !before || join.test(text.slice(before.start + before.length, s.start));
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
  for (const e of facts.exemptions) if (isForAnotherDrive(drive, text(e.doc))) reject(e, "drive");
  const hasPolicy = facts.policies.some((p) => p.is_target && p.status === "final");
  for (const item of [...facts.policies, ...facts.notices]) {
    if (item.is_target || !isDrive(drive, text(item.doc)) || isOtherEdition(question, text(item.doc))) continue;
    // With a policy for this drive in hand, the model may be right that this one is for another season.
    if (hasPolicy && "rules" in item) continue;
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
    if (refusesCorrection(text(r.doc))) {
      r.is_correction = false;
      r.supersedes = [];
      // It repeats the old value, or only says what the student asked for. The record itself is the proof.
      if (r.is_target && facts.records.some((o) => o.is_target && o.doc !== r.doc && o.field.toLowerCase() === r.field.toLowerCase())) {
        r.is_target = false;
        notes.push(`${r.doc} refuses a correction, so the earlier record stands.`);
      }
    } else if (r.official && r.kind === "value" && isCorrection(text(r.doc))) r.is_correction = true;
    else if ((r.is_correction || r.supersedes.length > 0) && !mayCorrect(text(r.doc)) && !r.supersedes.some((id) => text(r.doc).includes(id))) {
      r.is_correction = false;
      r.supersedes = [];
    }
  }

  // --- A full policy sent as a notice: "final criteria, replaces our earlier mail"
  for (const n of [...facts.notices]) {
    const t = text(n.doc);
    const restated = replacesPolicy(t) && /\bfinal\b[^.;]{0,25}\b(?:policy|criteria|eligibility)\b/i.test(t) &&
      !/\b(?:unchanged|remain\w*|stands?|stays?|other (?:clauses?|conditions?|criteria|requirements?)|rest of|clause \d|amend\w*)\b/i.test(t);
    const old = facts.policies.filter((p) => p.is_target && p.status === "final" && isDrive(drive, text(p.doc)));
    if (!n.is_target || !n.official || !restated || old.length !== 1 || n.changes.length === 0 || n.changes.some((c) => !c.rule)) continue;
    // Requirements it repeats word for word may have been left out as "not a change".
    const repeated = old[0]!.rules.filter((r) => !n.changes.some((c) => c.replaces === r.id) &&
      r.any_of.flat().every((c) => c.quote !== "" && t.toLowerCase().includes(c.quote.toLowerCase())));
    facts.notices = facts.notices.filter((x) => x !== n);
    facts.policies.push({
      doc: n.doc, is_target: true, status: "final", date: n.date, supersedes: [old[0]!.doc], quote: n.quote,
      rules: [...n.changes.map((c) => c.rule!), ...structuredClone(repeated)],
    });
    notes.push(`${n.doc} restates the whole policy, so it replaces ${old[0]!.doc}.`);
  }

  // --- The same thing under different names
  const conditionList = [...facts.policies.flatMap((p) => p.rules), ...facts.notices.flatMap((n) => n.changes.flatMap((c) => c.rule ?? []))].flatMap((r) => r.any_of.flat());
  // "A history of cleared backlogs is fine" bans nothing.
  const harmless = /\b(?:fine|okay|ok|ignored|allowed|acceptable|don't (?:count|matter)|(?:do|does|will) not (?:count|matter))\b/i;
  const past = /\b(?:no|any|without|zero|nil)\s+(?:\w+\s+)?(?:history|past|previous)\b|\bcleared or (?:otherwise|not|uncleared|active)\b|\b(?:entire|whole) (?:degree|course|programme)\b|\bnever (?:had|failed)\b/i;
  const kindOf = (field: string) => findField(field.replace(/_/g, " "))?.name;
  for (const c of conditionList) {
    if (c.op === "text" || kindOf(c.field) !== "active_backlogs" || !past.test(c.quote) || harmless.test(c.quote)) continue;
    c.field = facts.records.find((r) => kindOf(r.field) === "backlog_history")?.field ?? "backlog_history";
    notes.push(`"${c.quote}" counts past backlogs, not only active ones.`);
  }
  for (const r of facts.records) {
    const kind = kindOf(r.field);
    if (!kind || !["backlog_history", "tenth", "twelfth", "attendance"].includes(kind)) continue;
    const same = [...new Set(conditionList.filter((c) => c.op !== "text" && kindOf(c.field) === kind).map((c) => c.field))];
    if (same.length === 1) r.field = same[0]!;
  }

  // --- Two final policies, or two corrections: which came later
  const later = (a: string, b: string): boolean => {
    const [x, y] = [latestDate(text(a)), latestDate(text(b))];
    return x !== null && y !== null && x.hasYear === y.hasYear && x.value > y.value;
  };
  const version = (doc: string) => Number(/\b(?:v|ver|version|rev|revision|issue)\.?\s*(?:no\.?\s*)?(\d+(?:\.\d+)?)\b/i.exec(text(doc))?.[1] ?? NaN);
  const finals = facts.policies.filter((p) => p.is_target && p.status === "final");
  for (const p of finals) {
    for (const q of finals) {
      const both = isDrive(drive, text(p.doc)) && isDrive(drive, text(q.doc)) && p.doc !== q.doc;
      const alike = p.rules.some((r) => r.any_of.flat().some((c) => q.rules.some((o) => o.any_of.flat().some((d) => d.field.toLowerCase() === c.field.toLowerCase()))));
      if (!both || !alike || p.supersedes.includes(q.doc) || q.supersedes.includes(p.doc)) continue;
      const newer = replacesPolicy(text(p.doc)) !== replacesPolicy(text(q.doc)) ? replacesPolicy(text(p.doc))
        : version(p.doc) !== version(q.doc) && version(p.doc) >= 0 && version(q.doc) >= 0 ? version(p.doc) > version(q.doc)
        : !(p.date && q.date) && later(p.doc, q.doc);
      if (!newer) continue;
      p.supersedes.push(q.doc);
      notes.push(`${p.doc} is a later final policy than ${q.doc}.`);
    }
  }
  const corrections = facts.records.filter((r) => r.is_target && r.official && r.is_correction);
  for (const r of corrections) {
    for (const o of corrections) {
      if (r.doc === o.doc || r.field.toLowerCase() !== o.field.toLowerCase() || r.supersedes.includes(o.doc) || o.supersedes.includes(r.doc)) continue;
      const [a, b] = [correctsCorrection(text(r.doc)), correctsCorrection(text(o.doc))];
      if (a !== b ? !a : !later(r.doc, o.doc)) continue;
      r.supersedes.push(o.doc);
      notes.push(`${r.doc} is a later correction than ${o.doc}.`);
    }
  }

  // --- "2 backlogs, since cleared" leaves none active
  for (const r of facts.records) {
    if (/backlog|arrear/i.test(r.field) && !/histor|past|total|ever|previous|cleared/i.test(r.field) && r.number !== null && r.number > 0 && allCleared(text(r.doc))) {
      r.number = 0;
      notes.push(`${r.doc} says the backlogs are cleared, so none are active.`);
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

  // --- Marks on a different scale from the cutoff
  const converted = new Set<object>();
  const cutoffs = [...facts.policies.flatMap((p) => p.rules), ...facts.notices.flatMap((n) => n.changes.flatMap((c) => c.rule ?? []))]
    .flatMap((r) => r.any_of.flat()).filter((c) => c.op !== "text" && c.number !== null);
  // --- A conversion rule in the policy or an official record. Without one, the two scales are never compared.
  const ruleDoc = [...facts.policies.filter((p) => p.is_target && p.status === "final").map((p) => p.doc), ...documents.filter((d) => isOfficialRecord(d.text)).map((d) => d.id)]
    .find((id) => conversionRule(text(id)) !== null);
  const convert = ruleDoc === undefined ? null : conversionRule(text(ruleDoc));
  const gpaField = (field: string) => /^c?gpa\b/i.test(field.replace(/_/g, " "));
  const percentField = (field: string) => /^(?:(?:aggregate|overall|degree|graduation|ug|btech|academic)[ _])*(?:percentage|percent|aggregate|marks)(?:[ _](?:marks|percentage|percent))?$/i.test(field);
  for (const r of facts.records as StudentRecord[]) {
    if (!convert || !r.is_target || r.kind !== "value" || r.number === null) continue;
    const gpaCut = cutoffs.find((c) => gpaField(c.field));
    const percentCut = cutoffs.find((c) => percentField(c.field));
    const isPercent = r.number > 10 && (gpaField(r.field) || percentField(r.field)) && /%|per ?cent|aggregate/i.test(text(r.doc));
    const isGpa = r.number <= 10 && gpaField(r.field);
    const to = isPercent && gpaCut && !percentCut ? { field: gpaCut.field, number: convert.toGpa(r.number) }
      : isGpa && percentCut && !gpaCut ? { field: percentCut.field, number: convert.toPercent(r.number) } : null;
    // A value stated on the cutoff's own scale needs no conversion.
    if (!to || facts.records.some((o) => o !== r && o.is_target && o.official && o.kind === "value" && (isPercent ? gpaField(o.field) && o.number !== null && o.number <= 10 : percentField(o.field)))) continue;
    notes.push(`${r.doc} converts to ${to.number} by the rule in ${ruleDoc}.`);
    Object.assign(r, to);
    if (ruleDoc !== r.doc && !facts.policies.some((p) => p.doc === ruleDoc)) r.uses = ruleDoc;
    converted.add(r);
  }
  for (const r of facts.records) {
    if (converted.has(r)) continue;
    const same = cutoffs.filter((c) => c.field.toLowerCase() === r.field.toLowerCase());
    if (r.kind !== "value" || r.number === null || same.length === 0) continue;
    const fits = same.map((c) => fitScale(r.number!, text(r.doc), c));
    if (fits.some((n) => n === null)) {
      r.kind = "pending";
      r.number = null;
      notes.push(`${r.doc} gives the ${r.field} on a different scale from the cutoff, so it can't be compared.`);
    } else if (fits[0] !== r.number) {
      r.number = fits[0]!;
      notes.push(`${r.doc} works out to ${fits[0]}%.`);
    }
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

  // --- A notice about branches. A student has one branch, so it widens or replaces the policy's list, never adds to it.
  const onlyBranches = (r: Rule) => r.any_of.flat().length > 0 && r.any_of.flat().every((c) => allowedBranches(c) !== null);
  const branchRules = finalRules.filter(onlyBranches);
  for (const n of facts.notices) {
    for (const change of n.changes) {
      const [old] = branchRules;
      if (!change.rule || !old || branchRules.length > 1 || !onlyBranches(change.rule)) continue;
      if (change.replaces !== null && change.replaces !== old.id) continue;
      change.replaces = old.id;
      const listed = change.rule.any_of.flat().flatMap((c) => allowedBranches(c)!);
      const kept = old.any_of.flat().flatMap((c) => allowedBranches(c)!).some((b) => listed.includes(b));
      const said = text(n.doc);
      const widens = /\b(?:also|additional(?:ly)?|in addition|as well|too)\b/i.test(said)
        || (/\b(?:extended to|widened to|add(?:s|ed)|to include|now includes?)\b/i.test(said) && !/\b(?:only|instead)\b/i.test(said));
      if (kept || !widens || /\bno longer\b/i.test(said)) continue;
      change.rule.any_of = [...structuredClone(old.any_of), ...change.rule.any_of];
      notes.push(`${n.doc} adds to the branches the policy accepts.`);
    }
  }

  // --- "Either A or B" read as "A and B"
  const sourced = [
    ...facts.policies.flatMap((p) => p.rules.map((rule) => ({ doc: p.doc, rule }))),
    ...facts.notices.flatMap((n) => n.changes.flatMap((c) => (c.rule ? [{ doc: n.doc, rule: c.rule }] : []))),
  ];
  for (const { doc, rule } of sourced) {
    if (rule.any_of.length !== 1 || !joinedBy("or", rule.any_of[0]!, text(doc))) continue;
    rule.any_of = rule.any_of[0]!.map((c) => [c]);
    notes.push(`${doc} joins the parts of requirement ${rule.id} with "or", so one is enough.`);
  }

  // --- "A and B" read as "either A or B"
  for (const p of facts.policies) {
    p.rules = p.rules.flatMap((rule) => {
      const parts = rule.any_of.map((all) => all[0]!);
      const apart = rule.any_of.every((all) => all.length === 1) && new Set(parts.map((c) => c.field)).size === parts.length;
      if (parts.length < 2 || !apart || /\beither\b/i.test(text(p.doc)) || !joinedBy("and", parts, text(p.doc))) return [rule];
      notes.push(`${p.doc} joins the parts of requirement ${rule.id} with "and", so all are needed.`);
      return parts.map((c, i) => ({ ...rule, id: i === 0 ? rule.id : `${rule.id}.${i + 1}`, any_of: [[c]] }));
    });
  }

  // --- Branches
  const groups: Rule[][] = [
    ...facts.policies.map((p) => p.rules),
    ...facts.notices.map((n) => n.changes.flatMap((c) => c.rule ?? [])),
  ];
  const allowed = new Map<Condition, string[]>();
  const barred = new Map<Condition, string[]>();
  for (const rules of groups) {
    const named = [...new Set(rules.flatMap((r) => r.any_of.flat()).flatMap((c) => allowedBranches(c) ?? []))];
    for (const c of rules.flatMap((r) => r.any_of.flat())) {
      const list = allowedBranches(c) ? null : barredBranches(c, named);
      if (list) barred.set(c, list);
    }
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
  const branchIds = new Set([...allowed.keys(), ...barred.keys()].map((c) => c.id));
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
    for (const [c, list] of barred) (list.includes(branch) ? r.fails : r.passes).push(c.id);
  }
  for (const c of [...allowed.keys(), ...barred.keys()]) c.field = "branch";

  // --- A branch read from an ID card or attendance row, when the registrar's record states it too
  for (const r of facts.records) {
    if (r.field !== "branch" || !r.is_target || !r.official || r.kind !== "value" || !mentionsInPassing(text(r.doc))) continue;
    // One that also proves another requirement keeps the proof smaller.
    if (facts.records.some((o) => o.doc === r.doc && o !== r && conditions.some((c) => c.field === o.field))) continue;
    const proof = documents.find((d) => {
      const stated = findBranches(d.text);
      return d.id !== r.doc && isEnrolment(d.text) && isPerson(student, d.text) && stated.length === 1 && stated[0] === r.text;
    });
    const known = proof && facts.records.find((o) => o.doc === proof.id && o.field === "branch");
    if (!proof || (known && !(known.is_target && known.official && known.kind === "value"))) continue;
    notes.push(`${proof.id} is the registrar's record of the branch, so it is used instead of ${r.doc}.`);
    if (known) r.is_target = false;
    else Object.assign(r, { doc: proof.id, quote: proof.text, effective_from: null });
  }

  // --- An office's exemption record the model didn't report
  for (const { id, text: t } of documents) {
    const status = exemptionStatus(t);
    if (!status || !isFromOffice(t) || !isPerson(student, t) || isOtherDrive(drive, t) || isForAnotherDrive(drive, t)) continue;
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
    if (saysPending(t) || exemptionStatus(t) || /\b(?:cleared|SGPA|semester|provisional|expected|predicted|projected|estimated|target|mock|sample|internal)\b/i.test(t)) continue;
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
