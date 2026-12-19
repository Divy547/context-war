import type { CaseRequest, Condition, Facts, Rule } from "../schema";

/**
 * Last-resort reader: plain pattern matching, used only if both models fail.
 * It knows the usual fields and wordings. A requirement it can't parse becomes
 * an unknown field, so it leads to insufficient_info rather than a false pass.
 */

interface Field {
  name: string;
  pattern: RegExp;
  op: "gte" | "lte";
}

const FIELDS: Field[] = [
  { name: "cgpa", pattern: /\bc?gpa\b/i, op: "gte" },
  { name: "backlog_history", pattern: /\b(?:history of|past|previous|total|cleared) (?:\w+ )?(?:backlogs?|arrears?)\b|\bbacklog history\b/i, op: "lte" },
  { name: "active_backlogs", pattern: /\b(?:backlogs?|arrears?)\b/i, op: "lte" },
  { name: "tenth", pattern: /\b(?:10th|tenth|class (?:10|x)|ssc)\b/i, op: "gte" },
  { name: "twelfth", pattern: /\b(?:12th|twelfth|class (?:12|xii)|hsc)\b/i, op: "gte" },
  { name: "attendance", pattern: /\battendance\b/i, op: "gte" },
  { name: "graduation_year", pattern: /\b(?:graduat\w+|batch|passing year)\b/i, op: "gte" },
];

const BRANCHES: [string, RegExp][] = [
  ["cse", /\b(?:CSE|computer science(?: (?:and|&) engineering)?)\b/i],
  ["it", /\bIT\b|\binformation technology\b/],
  ["ece", /\b(?:ECE|electronics(?: (?:and|&) communications?(?: engineering)?)?)\b/i],
  ["eee", /\b(?:EEE|electrical(?: (?:and|&) electronics)?(?: engineering)?)\b/i],
  ["mechanical", /\bmech(?:anical)?(?: engineering)?\b/i],
  ["civil", /\bcivil(?: engineering)?\b/i],
];

const UNOFFICIAL =
  /\b(?:message|senior|rumou?rs?|whatsapp|telegram|unofficial|unverified|forum|friend|classmate|claims?|claimed|self-reported|heard|blog|screenshot|says|said|social media)\b/i;
const PENDING =
  /\b(?:pending|awaited|withheld|under review|not (?:yet )?(?:been )?(?:available|declared|published|released|updated))\b/i;
const WORDS: Record<string, number> = { no: 0, zero: 0, nil: 0, one: 1, two: 2, three: 3, four: 4, five: 5 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function findDate(text: string): string | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return iso[0];
  const named = /\b(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3})[a-z]*,? (\d{4})\b/.exec(text);
  const month = named ? MONTHS.indexOf(named[2]!.toLowerCase()) + 1 : 0;
  if (!named || month === 0) return null;
  return `${named[3]}-${String(month).padStart(2, "0")}-${named[1]!.padStart(2, "0")}`;
}

function findNumber(text: string): number | null {
  const digits = /(?<![\w.])\d+(?:\.\d+)?(?!\w)/.exec(text.replace(/\b(?:10|12)th\b|\bclass (?:10|12)\b/gi, ""));
  if (digits) return Number(digits[0]);
  const word = /\b(no|zero|nil|one|two|three|four|five)\b/i.exec(text.replace(/\bno (?:more|less|fewer)\b/gi, ""));
  return word ? WORDS[word[1]!.toLowerCase()]! : null;
}

function findOp(text: string, fallback: "gte" | "lte"): Condition["op"] {
  if (/\b(?:at most|no more than|not more than|up to|maximum|or (?:less|fewer|below))\b/i.test(text)) return "lte";
  if (/\b(?:at least|no less than|not less than|minimum|or (?:more|above|higher|better))\b/i.test(text)) return "gte";
  if (/\b(?:more than|greater than|above|over)\b/i.test(text)) return "gt";
  if (/\b(?:less than|fewer than|below|under)\b/i.test(text)) return "lt";
  return fallback;
}

const findField = (text: string) => FIELDS.find((f) => f.pattern.test(text));
const findBranches = (text: string) => BRANCHES.filter(([, p]) => p.test(text)).map(([name]) => name);

/** The drive and student named in the question. */
export function parseTarget(question: string): { student: string; drive: string } {
  const name = "[A-Z][\\w&.-]*(?: [A-Z][\\w&.-]*)*";
  const drive =
    new RegExp(`(${name})(?:'s)? (?:(?:campus|placement|recruitment|hiring) )*drive`).exec(question)?.[1] ??
    new RegExp(`\\b(?:for|at|with|by|to) (?:the )?(${name})`).exec(question)?.[1] ??
    "";
  const student =
    new RegExp(`\\b(?:[Dd]oes|[Ii]s|[Cc]an|[Ww]ill|[Hh]as|[Ss]hould|[Dd]id|[Ww]hether|[Ii]f) (${name})`).exec(question)?.[1] ?? "";
  return { student, drive };
}

export function readWithRules({ question, documents }: CaseRequest): Facts {
  const { student, drive } = parseTarget(question);
  // "Asha" must not match "Asha Rao", who may be someone else.
  const isStudent = student
    ? new RegExp(`(?<![\\w-])${escape(student)}(?![\\w-])(?! [A-Z][a-z])`)
    : /$^/;
  const isDrive = drive ? new RegExp(`(?<![\\w-])${escape(drive)}(?![\\w-])`, "i") : /$^/;

  const facts: Facts = {
    target: { student, drive, date: findDate(question) },
    policies: [], notices: [], records: [], exemptions: [],
  };
  const branchesAllowed = new Map<string, string[]>(); // Condition ID to allowed branches.

  const parseRules = (doc: string, text: string): Rule[] => {
    const rules: Rule[] = [];
    const exemption_allowed = /\b(?:exempt\w*|waive\w*|relax\w*)\b/i.test(text);
    const body = text.includes(":") ? text.slice(text.indexOf(":") + 1) : text;
    const add = (any_of: Condition[][]) => rules.push({ id: `${doc}#${rules.length + 1}`, any_of, exemption_allowed });
    const parse = (clause: string, id: string): Condition | null => {
      const branches = findBranches(clause);
      if (branches.length > 0) {
        branchesAllowed.set(id, branches);
        return { id, field: "branch", op: "text", number: null, text: branches.join(" "), quote: clause };
      }
      const field = findField(clause);
      const number = findNumber(clause);
      if (field && number !== null) {
        return { id, field: field.name, op: findOp(clause, field.op), number, text: null, quote: clause };
      }
      if (field || /\b(?:must|requires?|required|mandatory|minimum|at least|only)\b/i.test(clause)) {
        return { id, field: field?.name ?? clause, op: "text", number: null, text: clause, quote: clause };
      }
      return null;
    };
    // Keep a list of branches together: "CSE, ECE or IT" is one clause.
    const list = BRANCHES.map(([, p]) => p.source).join("|");
    const joined = body.replace(
      new RegExp(`(?<=(?:${list}))(?:,? (?:or|and) |, ?)(?=(?:${list}))`, "gi"), " / ",
    );
    for (const clause of joined.split(/;|,|\band\b|\.(?:\s|$)/i)) {
      const alternatives = clause
        .split(/\bor\b(?! (?:more|above|higher|better|less|fewer|below)\b)/i)
        .map((part, i) => parse(part.trim(), `${doc}#${rules.length + 1}.${i + 1}`))
        .filter((c) => c !== null);
      if (alternatives.length > 0) add(alternatives.map((c) => [c]));
    }
    return rules;
  };

  // Policies first, because notices and records refer to their conditions.
  const studentDocs: typeof documents = [];
  const noticeDocs: typeof documents = [];
  for (const { id, text } of documents) {
    if (isStudent.test(text)) {
      studentDocs.push({ id, text });
    } else if (isDrive.test(text) && !UNOFFICIAL.test(text)) {
      if (/\b(?:amend\w*|notice|corrigendum|addendum|revis\w*)\b/i.test(text)) {
        noticeDocs.push({ id, text });
      } else if (/\b(?:policy|criteria|eligibility|requires?)\b/i.test(text)) {
        facts.policies.push({
          doc: id, is_target: true, status: /\b(?:draft|proposed|proposal)\b/i.test(text) ? "draft" : "final",
          date: findDate(text), supersedes: [], quote: text, rules: parseRules(id, text),
        });
      } else if (/\bdate|scheduled|held on\b/i.test(text)) {
        facts.target.date ??= findDate(text);
      }
    }
  }

  for (const { id, text } of noticeDocs) {
    const date = /\b(?:effective|from|with effect)\b/i.test(text) ? findDate(text) : null;
    facts.notices.push({
      doc: id, is_target: true, official: true, date: null, effective_from: date, effective_until: null, quote: text,
      changes: parseRules(id, text.replace(/\b(?:effective|with effect)[^:.;]*/i, "")).map((rule) => {
        const fields = rule.any_of.flat().map((c) => c.field);
        const old = facts.policies
          .filter((p) => p.status === "final")
          .flatMap((p) => p.rules)
          .find((r) => r.any_of.flat().some((c) => fields.includes(c.field)));
        return { replaces: old?.id ?? null, rule };
      }),
    });
  }

  for (const { id, text } of studentDocs) {
    const official = !UNOFFICIAL.test(text);
    if (/\b(?:exempt\w*|waive\w*)\b/i.test(text)) {
      const field = findField(text)?.name ?? (findBranches(text).length > 0 ? "branch" : null);
      if (field) {
        facts.exemptions.push({
          doc: id, is_target: true, official, field, replacement: null, quote: text,
          status: PENDING.test(text) ? "pending" : /\b(?:denied|rejected|refused|not granted)\b/i.test(text) ? "denied" : "granted",
          effective_from: null, effective_until: null,
        });
        continue;
      }
    }
    const record = {
      doc: id, is_target: true, official, quote: text, supersedes: [], effective_from: null,
      is_correction: /\b(?:correct(?:ed|ion)|corrigendum|revised|supersedes|replaces)\b/i.test(text),
    };
    const body = text.replace(isStudent, "");
    const seen = new Set<string>();
    for (const clause of body.split(/;|,|\band\b|\.(?:\s|$)/i)) {
      const field = findField(clause);
      if (!field || seen.has(field.name)) continue;
      const number = findNumber(clause.slice(Math.max(0, clause.search(field.pattern) - 25)));
      const pending = PENDING.test(clause);
      if (number === null && !pending) continue;
      seen.add(field.name);
      facts.records.push({
        ...record, field: field.name, kind: pending ? "pending" : "value",
        number: pending ? null : number, text: null, passes: [], fails: [],
      });
    }
    const branch = findBranches(body)[0];
    if (branch) {
      const ids = [...branchesAllowed.entries()];
      facts.records.push({
        ...record, field: "branch", kind: "value", number: null, text: branch,
        passes: ids.filter(([, allowed]) => allowed.includes(branch)).map(([c]) => c),
        fails: ids.filter(([, allowed]) => !allowed.includes(branch)).map(([c]) => c),
      });
    }
  }
  return facts;
}
