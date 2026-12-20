import { combine, smallest, trim } from "./cite";
import { RULES, type RulesConfig } from "./rules-config";
import type { Condition, Decision, Exemption, Facts, Policy, Rule, StudentRecord } from "./schema";

type Gap = "missing" | "conflict";

/** `proofs` holds alternative record sets; any one of them proves the status. */
interface Outcome {
  status: "pass" | "fail" | "unknown";
  proofs: string[][];
  gap?: Gap;
  /** For a missing record: whether something in the packet shows the gap. */
  shown?: boolean;
}

interface Requirement {
  ids: string[];
  rule: Rule | null;
  policyFields: string[];
  policy: string | null;
  notice: string | null;
}

/** One requirement in force and how it came out, for the proof view. */
export interface Check {
  /** The requirement in the record's own words. */
  clause: string;
  /** The separate quotes the clause was put together from. */
  quotes: string[];
  status: Outcome["status"];
  gap?: Gap;
  /** Alternative record sets that show the status, policy included. */
  proofs: string[][];
}

export interface Verdict {
  decision: Decision;
  evidence: string[];
  trace: string[];
  /** Conditions with no usable record that left the answer open. Worth a second look. */
  open: Condition[];
  /** Every condition of the requirements in force. */
  conditions: Condition[];
  checks: Check[];
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const distinct = (list: string[]) => [...new Set(list)];
const fieldsOf = (rule: Rule) => rule.any_of.flat().map((c) => key(c.field));

function compare(op: Condition["op"], value: number, limit: number): boolean {
  switch (op) {
    case "gte": return value >= limit;
    case "gt": return value > limit;
    case "lte": return value <= limit;
    case "lt": return value < limit;
    default: return value === limit;
  }
}

function judge(condition: Condition, record: StudentRecord): "pass" | "fail" | "unclear" {
  if (condition.op !== "text" && condition.number !== null && record.number !== null) {
    return compare(condition.op, record.number, condition.number) ? "pass" : "fail";
  }
  const passes = record.passes.includes(condition.id);
  const fails = record.fails.includes(condition.id);
  return passes === fails ? "unclear" : passes ? "pass" : "fail";
}

/** What to cite for a record: itself, and the conversion rule its value relies on. */
const cited = (r: StudentRecord) => (r.uses ? [r.doc, r.uses] : [r.doc]);

const sameValue = (a: StudentRecord, b: StudentRecord) =>
  a.number !== null && b.number !== null ? a.number === b.number : key(a.text ?? "") === key(b.text ?? "");

export function decide(facts: Facts, config: RulesConfig = RULES): Verdict | null {
  const trace: string[] = [];
  const today = facts.target.date;

  const inEffect = (item: { doc: string; effective_from: string | null; effective_until?: string | null }) => {
    const { effective_from: from, effective_until: until = null } = item;
    if (!from && !until) return true;
    if (!today) {
      trace.push(`${item.doc} has an effective date but the drive has none: ${config.undatedDrive}.`);
      return config.undatedDrive === "apply_notice";
    }
    const active = (!from || from <= today) && (!until || today <= until);
    if (!active) trace.push(`${item.doc} is not in effect on ${today}.`);
    return active;
  };

  // --- Which policy counts
  const candidates = facts.policies.filter((p) => p.is_target && p.status !== "unofficial");
  let policies = currentPolicies(candidates.filter((p) => p.status === "final"), trace);
  if (policies.length === 0) {
    const drafts = candidates.filter((p) => p.status === "draft");
    if (drafts.length === 0) return null;
    if (config.draftOnly === "insufficient_info") {
      trace.push("Only a draft policy exists, and a draft never counts as final.");
      return { decision: "insufficient_info", evidence: [drafts[0]!.doc], trace, open: [], conditions: [], checks: [] };
    }
    policies = currentPolicies(drafts, trace);
  }

  // --- Apply amendments
  let requirements: Requirement[] = policies.flatMap((p) =>
    p.rules.map((rule) => ({
      ids: [rule.id], rule, policyFields: fieldsOf(rule), policy: p.doc, notice: null,
    })),
  );
  const notices = facts.notices
    .filter((n) => n.is_target && n.official && inEffect(n))
    .sort((a, b) => (a.effective_from ?? a.date ?? "").localeCompare(b.effective_from ?? b.date ?? ""));
  for (const notice of notices) {
    for (const change of notice.changes) {
      const target = requirements.find((r) => change.replaces !== null && r.ids.includes(change.replaces));
      if (target) {
        if (change.rule) target.ids.push(change.rule.id);
        target.rule = change.rule;
        target.notice = notice.doc;
        trace.push(`${notice.doc} ${change.rule ? "replaces" : "removes"} requirement ${change.replaces}.`);
      } else if (change.rule) {
        requirements.push({
          ids: [change.rule.id], rule: change.rule, policyFields: [], policy: null, notice: notice.doc,
        });
        trace.push(`${notice.doc} adds requirement ${change.rule.id}.`);
      }
    }
  }
  requirements = requirements.filter((r) => r.rule === null || r.rule.any_of.some((branch) => branch.length > 0));
  const mainPolicy = policies[0]!.doc;
  if (requirements.length === 0) {
    trace.push("The final policy has no readable requirements.");
    return { decision: "insufficient_info", evidence: [mainPolicy], trace, open: [], conditions: [], checks: [] };
  }

  // --- Student records that count: the right person, official, in effect, not replaced
  const official = facts.records.filter((r) => {
    if (!r.is_target) return false;
    if (!r.official) trace.push(`${r.doc} (${r.field}) is unofficial, so it is ignored.`);
    return r.official && inEffect(r);
  });
  const replaced = (r: StudentRecord) =>
    official.find(
      (other) =>
        other.doc !== r.doc &&
        key(other.field) === key(r.field) &&
        !r.supersedes.includes(other.doc) &&
        (other.supersedes.includes(r.doc) || (other.is_correction && !r.is_correction)),
    );
  const records = official.filter((r) => {
    const by = replaced(r);
    if (by) trace.push(`${r.doc} (${r.field}) is replaced by ${by.doc}.`);
    return !by;
  });
  const exemptions = facts.exemptions.filter((e) => e.is_target && e.official && inEffect(e));

  const evaluateRecords = (condition: Condition): Outcome => {
    const matching = records.filter((r) => key(r.field) === key(condition.field));
    const judged = matching
      .filter((r) => r.kind === "value")
      .map((record) => ({ record, result: judge(condition, record) }));
    const passing = judged.filter((j) => j.result === "pass").map((j) => j.record);
    const failing = judged.filter((j) => j.result === "fail").map((j) => j.record);
    const conflict = (pairs: StudentRecord[][]): Outcome => ({
      status: "unknown", gap: "conflict", proofs: pairs.map((pair) => distinct(pair.flatMap(cited))),
    });
    const differing = (list: StudentRecord[]) =>
      list.flatMap((a, i) => list.slice(i + 1).filter((b) => a.doc !== b.doc && !sameValue(a, b)).map((b) => [a, b]));
    const single = (list: StudentRecord[]) => list.map(cited);

    if (passing.length > 0 && failing.length > 0) {
      // A conflict needs two records with different values. Otherwise only the reading is unclear.
      const pairs = passing.flatMap((p) => failing.filter((f) => f.doc !== p.doc && !sameValue(p, f)).map((f) => [p, f]));
      return pairs.length > 0
        ? conflict(pairs)
        : { status: "unknown", gap: "missing", shown: true, proofs: single([...passing, ...failing]) };
    }
    if (passing.length > 0) {
      const pairs = differing(passing);
      if (pairs.length > 0 && config.bothPass === "insufficient_info") return conflict(pairs);
      return { status: "pass", proofs: single(passing) };
    }
    if (failing.length > 0) {
      const pairs = differing(failing);
      if (pairs.length > 0 && config.bothFail === "insufficient_info") return conflict(pairs);
      return { status: "fail", proofs: single(failing) };
    }
    // Nothing usable: cite whatever shows the gap, if anything does.
    return matching.length > 0
      ? { status: "unknown", gap: "missing", shown: true, proofs: single(matching) }
      : { status: "unknown", gap: "missing", shown: false, proofs: [[]] };
  };

  const evaluateCondition = (condition: Condition, exemptionAllowed: boolean): Outcome => {
    const plain = evaluateRecords(condition);
    if (plain.status === "pass") return plain;
    const relevant = exemptions.filter((e) => key(e.field) === key(condition.field));

    let relaxed: Outcome | undefined;
    for (const e of relevant.filter((x) => x.status === "granted")) {
      if (!e.replacement) return { status: "pass", proofs: [[e.doc]] };
      const outcome = evaluateRecords({ ...e.replacement, field: condition.field });
      relaxed = { ...outcome, proofs: outcome.proofs.map((p) => [e.doc, ...p]) };
      if (relaxed.status === "pass") return relaxed;
    }
    if (relaxed) return relaxed;
    if (plain.status !== "fail") return plain;

    const pending = relevant.filter((e: Exemption) => e.status === "pending");
    if (pending.length > 0) {
      return { status: "unknown", gap: "missing", shown: true, proofs: pending.map((e) => [e.doc]) };
    }
    if (exemptionAllowed && relevant.length === 0 && config.exemptionNotMentioned === "insufficient_info") {
      return { ...plain, status: "unknown", gap: "missing", shown: true };
    }
    return plain;
  };

  const evaluated = requirements.map((requirement) => {
    const { rule, policy, notice } = requirement;
    const outcome: Outcome = rule ? evaluateRule(rule, evaluateCondition) : { status: "pass", proofs: [[]] };
    const sources = [policy ?? mainPolicy, ...(notice ? [notice] : [])];
    // A missing record proves the gap without the notice if the original clause needed it too.
    const noticeOptional =
      notice !== null && rule !== null && outcome.gap === "missing" &&
      config.amendedButMissing === "cite_policy" &&
      fieldsOf(rule).every((f) => requirement.policyFields.includes(f));
    const base = noticeOptional ? sources.slice(0, 1) : sources;
    trace.push(
      `${rule ? rule.any_of.map((b) => b.map((c) => c.quote).join(" and ")).join(" or ") : "Removed requirement"}: ` +
        `${outcome.status}${outcome.gap ? ` (${outcome.gap})` : ""}.`,
    );
    return { ...outcome, proofs: outcome.proofs.map((p) => [...base, ...p]) };
  });

  const checks = evaluated.map((o, i): Check => ({
    clause: requirements[i]!.rule?.any_of.map((b) => distinct(b.map((c) => c.quote)).join(" and ")).filter((c, j, all) => all.indexOf(c) === j).join(" or ") ?? "Requirement removed",
    quotes: distinct(requirements[i]!.rule?.any_of.flat().map((c) => c.quote) ?? []),
    status: o.status, gap: o.gap, proofs: o.proofs,
  }));

  // --- Decide, then cite the smallest proof
  const policyDocs = policies.map((p) => p.doc);
  const noticeDocs = notices.map((n) => n.doc);
  const finish = (decision: Decision, proof: string[], used: Outcome[]): Verdict => {
    const { evidence, cut } = trim(proof, policyDocs, noticeDocs, used.map((o) => o.proofs));
    if (cut.length > 0) trace.push(`The proof needs more than five records; left out ${cut.join(", ")}.`);
    const open = decision !== "insufficient_info" ? [] : requirements
      .filter((r, i) => r.rule && evaluated[i]!.status === "unknown")
      .flatMap((r) => r.rule!.any_of.flat())
      .filter((c) => evaluateRecords(c).gap === "missing" && !records.some((r) => r.kind === "pending" && key(r.field) === key(c.field)));
    return { decision, evidence, trace, open, conditions: requirements.flatMap((r) => r.rule?.any_of.flat() ?? []), checks };
  };
  const best = (outcomes: Outcome[]) => smallest(outcomes.flatMap((o) => o.proofs))!;

  const failed = evaluated.filter((o) => o.status === "fail");
  if (failed.length > 0) return finish("ineligible", best(failed), failed);

  const conflicts = evaluated.filter((o) => o.gap === "conflict");
  const missing = evaluated.filter((o) => o.gap === "missing");
  if (conflicts.length > 0 || missing.length > 0) {
    const shown = missing.filter((o) => o.shown);
    const missingProof = () => best(shown.length > 0 ? shown : missing);
    let proof: string[];
    if (conflicts.length === 0) proof = missingProof();
    else if (missing.length === 0 || config.missingPlusConflict === "cite_conflict") proof = best(conflicts);
    else if (config.missingPlusConflict === "cite_missing") proof = missingProof();
    else proof = [...new Set([...best(conflicts), ...missingProof()])];
    return finish("insufficient_info", proof, [...conflicts, ...missing]);
  }

  return finish("eligible", smallest(combine(evaluated.map((o) => o.proofs)))!, evaluated);
}

/** Every branch must fail for a rule to fail; one passing branch is enough to pass. */
function evaluateRule(rule: Rule, evaluate: (c: Condition, exemptionAllowed: boolean) => Outcome): Outcome {
  const branches = rule.any_of
    .filter((branch) => branch.length > 0)
    .map((branch): Outcome => {
      const outcomes = branch.map((c) => evaluate(c, rule.exemption_allowed));
      const failed = outcomes.filter((o) => o.status === "fail");
      if (failed.length > 0) return { status: "fail", proofs: failed.flatMap((o) => o.proofs) };
      if (outcomes.some((o) => o.status === "unknown")) return unknown(outcomes);
      return { status: "pass", proofs: combine(outcomes.map((o) => o.proofs)) };
    });
  const passed = branches.filter((b) => b.status === "pass");
  if (passed.length > 0) return { status: "pass", proofs: passed.flatMap((b) => b.proofs) };
  if (branches.some((b) => b.status === "unknown")) return unknown(branches);
  return { status: "fail", proofs: combine(branches.map((b) => b.proofs)) };
}

/** Prefer a conflict, then a gap some record shows, then a gap nothing mentions. */
function unknown(outcomes: Outcome[]): Outcome {
  const open = outcomes.filter((o) => o.status === "unknown");
  const pick =
    [
      open.filter((o) => o.gap === "conflict"),
      open.filter((o) => o.shown),
      open,
    ].find((group) => group.length > 0) ?? open;
  return { ...pick[0]!, proofs: pick.flatMap((o) => o.proofs) };
}

/** Final policies still in force. A later one wins if two cover the same field; otherwise both count. */
function currentPolicies(finals: Policy[], trace: string[]): Policy[] {
  const live = finals.filter((p) => !finals.some((q) => q.doc !== p.doc && q.supersedes.includes(p.doc)));
  return live.filter((p) => {
    const newer = live.find(
      (q) =>
        q.doc !== p.doc &&
        (q.date ?? "") > (p.date ?? "") &&
        q.rules.flatMap(fieldsOf).some((f) => p.rules.flatMap(fieldsOf).includes(f)),
    );
    if (newer) trace.push(`${p.doc} is an older policy than ${newer.doc}.`);
    return !newer;
  });
}
