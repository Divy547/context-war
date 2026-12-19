import { findBranches } from "./branches";
import { numberInText, quoteMatches } from "./quotes";
import type { CaseRequest, Condition, Facts, Rule, StudentRecord } from "./schema";
import { isCorrection, isFromOffice, isInformal } from "./sources";

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const rulesOf = (f: Facts) => [
  ...f.policies.flatMap((p) => p.rules.map((rule) => ({ doc: p.doc, rule }))),
  ...f.notices.flatMap((n) => n.changes.flatMap((c) => (c.rule ? [{ doc: n.doc, rule: c.rule }] : []))),
];
const overlaps = (a: string, b: string) => key(a).includes(key(b)) || key(b).includes(key(a));

/** Whether two readings of one policy mean the same condition, whatever names and IDs they use. */
function sameCondition(a: Condition, b: Condition): boolean {
  if ((a.op === "text") !== (b.op === "text")) return false;
  if (a.op !== "text") return a.op === b.op && a.number === b.number && (key(a.field) === key(b.field) || overlaps(a.quote, b.quote));
  const [x, y] = [findBranches(`${a.text} ${a.quote}`), findBranches(`${b.text} ${b.quote}`)];
  if (x.length > 0 || y.length > 0) return x.some((branch) => y.includes(branch));
  return overlaps(a.quote, b.quote);
}

/**
 * Adds to `first` what only `second` reported. Where both report the same thing
 * differently, the record's own text decides, and `first` wins if it can't.
 */
export function combineFacts(first: Facts, second: Facts, { documents }: CaseRequest): Facts {
  const facts = structuredClone(first);
  const texts = new Map(documents.map((d) => [d.id, d.text]));
  const text = (doc: string) => texts.get(doc) ?? "";

  // --- Translate the second reading's names and IDs into the first's
  const conditionIds = new Map<string, string>();
  const fields = new Map<string, string>();
  const ruleIds = new Map<string, string>();
  const known = rulesOf(facts);
  for (const { doc, rule } of rulesOf(second)) {
    for (const c of rule.any_of.flat()) {
      const match = known.filter((k) => k.doc === doc).flatMap((k) => k.rule.any_of.flat().map((own) => ({ own, rule: k.rule })))
        .find(({ own }) => sameCondition(own, c));
      if (!match) continue;
      conditionIds.set(c.id, match.own.id);
      ruleIds.set(rule.id, match.rule.id);
      if (!fields.has(key(c.field))) fields.set(key(c.field), match.own.field);
    }
  }
  const fieldOf = (field: string) => fields.get(key(field)) ?? field;
  const idOf = (id: string) => conditionIds.get(id) ?? `2:${id}`;
  const condition = (c: Condition): Condition => ({ ...c, id: `2:${c.id}`, field: fieldOf(c.field) });
  const newRule = (r: Rule): Rule => ({ ...r, id: `2:${r.id}`, any_of: r.any_of.map((all) => all.map(condition)) });

  // --- Policies, notices and exemptions only the second reading has
  const has = (list: { doc: string }[], doc: string) => list.some((x) => x.doc === doc);
  const adopt = (c: Condition) => conditionIds.set(c.id, `2:${c.id}`);
  for (const p of second.policies) {
    if (has(facts.policies, p.doc)) continue;
    p.rules.flatMap((r) => r.any_of.flat()).forEach(adopt);
    facts.policies.push({ ...p, rules: p.rules.map(newRule) });
  }
  for (const n of second.notices) {
    const own = facts.notices.find((x) => x.doc === n.doc);
    if (own && (own.changes.length > 0 || n.changes.length === 0)) continue;
    n.changes.flatMap((c) => c.rule?.any_of.flat() ?? []).forEach(adopt);
    const changes = n.changes.map((c) => ({
      replaces: c.replaces === null ? null : ruleIds.get(c.replaces) ?? conditionIds.get(c.replaces) ?? `2:${c.replaces}`,
      rule: c.rule && newRule(c.rule),
    }));
    if (own) Object.assign(own, { ...n, changes });
    else facts.notices.push({ ...n, changes });
  }
  for (const e of second.exemptions) {
    if (has(facts.exemptions, e.doc)) continue;
    facts.exemptions.push({ ...e, field: fieldOf(e.field), replacement: e.replacement && condition(e.replacement) });
  }
  facts.target.date ??= second.target.date;

  // --- Records
  const supported = (r: StudentRecord) => r.kind === "value" && r.number !== null && numberInText(r.number, text(r.doc));
  for (const r of second.records) {
    const theirs = { ...r, field: fieldOf(r.field), passes: r.passes.map(idOf), fails: r.fails.map(idOf) };
    const own = facts.records.find((x) => x.doc === r.doc && key(x.field) === key(theirs.field));
    if (!own) {
      if (quoteMatches(r.quote, text(r.doc)) && (r.number === null || supported(r))) facts.records.push(theirs);
      continue;
    }
    if (supported(theirs) && !supported(own)) Object.assign(own, { kind: "value", number: theirs.number });
    if (own.official !== theirs.official) own.official = isFromOffice(text(r.doc)) || (own.official && !isInformal(text(r.doc)));
    if (own.is_correction !== theirs.is_correction) own.is_correction = isCorrection(text(r.doc));
  }
  return facts;
}
