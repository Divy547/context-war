import { z } from "zod";

export const DECISIONS = ["eligible", "ineligible", "insufficient_info"] as const;
export type Decision = (typeof DECISIONS)[number];

export interface Doc {
  id: string;
  text: string;
}

export interface CaseRequest {
  case_id: string;
  question: string;
  documents: Doc[];
}

export interface CaseAnswer {
  case_id: string;
  decision: Decision;
  evidence: string[];
}

const docSchema = z.object({ id: z.union([z.string().min(1), z.number()]), text: z.string() });

const bodySchema = z.object({
  case_id: z.union([z.string(), z.number()]).optional(),
  question: z.string().optional(),
  documents: z.array(z.unknown()),
});

/** `given` turns an ID back into what was sent, because a number must not come back as a string. */
export type ParseResult = { ok: true; value: CaseRequest; given: (id: string) => string | number; case_id: string | number } | { ok: false; error: string };

/**
 * Accept anything we can still answer. Malformed documents are skipped rather
 * than failing the case, and IDs are kept exactly as given.
 */
export function parseCase(body: unknown): ParseResult {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: "Expected JSON with case_id, question and a documents array." };
  }
  const sent = new Map<string, string | number>();
  const documents: Doc[] = [];
  for (const raw of parsed.data.documents) {
    const doc = docSchema.safeParse(raw);
    if (!doc.success || sent.has(String(doc.data.id))) continue;
    sent.set(String(doc.data.id), doc.data.id);
    documents.push({ id: String(doc.data.id), text: doc.data.text });
  }
  if (documents.length === 0) {
    return { ok: false, error: "No usable documents: each needs a non-empty string id and a text." };
  }
  return {
    ok: true,
    value: {
      case_id: String(parsed.data.case_id ?? ""),
      question: parsed.data.question ?? "",
      documents,
    },
    given: (id) => sent.get(id) ?? id,
    case_id: parsed.data.case_id ?? "",
  };
}

/** A date written as YYYY-MM-DD, so plain string comparison orders it. */
const date = z.string().nullable();

/**
 * What a reader (model or rules) extracts. Readers only report what records
 * say; lib/decide.ts makes the decision. Every ID field is limited to `ids`.
 */
export function factsSchema(ids: [string, ...string[]]) {
  const doc = z.enum(ids);
  const condition = z.object({
    id: z.string(),
    field: z.string(),
    op: z.enum(["gte", "gt", "lte", "lt", "eq", "text"]),
    number: z.number().nullable(),
    text: z.string().nullable(),
    quote: z.string(),
  });
  // Alternatives; every condition inside one alternative must hold.
  const rule = z.object({
    id: z.string(),
    any_of: z.array(z.array(condition)),
    exemption_allowed: z.boolean(),
  });
  return z.object({
    target: z.object({ student: z.string(), drive: z.string(), date }),
    policies: z.array(
      z.object({
        doc,
        is_target: z.boolean(),
        status: z.enum(["final", "draft", "unofficial"]),
        date,
        supersedes: z.array(doc),
        quote: z.string(),
        rules: z.array(rule),
      }),
    ),
    notices: z.array(
      z.object({
        doc,
        is_target: z.boolean(),
        official: z.boolean(),
        date,
        effective_from: date,
        effective_until: date,
        quote: z.string(),
        // replaces: null adds a rule. rule: null removes one.
        changes: z.array(z.object({ replaces: z.string().nullable(), rule: rule.nullable() })),
      }),
    ),
    records: z.array(
      z.object({
        doc,
        is_target: z.boolean(),
        field: z.string(),
        kind: z.enum(["value", "pending"]),
        number: z.number().nullable(),
        text: z.string().nullable(),
        // Condition IDs a non-numeric value meets or fails.
        passes: z.array(z.string()),
        fails: z.array(z.string()),
        official: z.boolean(),
        is_correction: z.boolean(),
        supersedes: z.array(doc),
        effective_from: date,
        quote: z.string(),
      }),
    ),
    exemptions: z.array(
      z.object({
        doc,
        is_target: z.boolean(),
        official: z.boolean(),
        status: z.enum(["granted", "pending", "denied"]),
        field: z.string(),
        // A relaxed requirement; null waives it entirely.
        replacement: condition.nullable(),
        effective_from: date,
        effective_until: date,
        quote: z.string(),
      }),
    ),
  });
}

export type Facts = z.infer<ReturnType<typeof factsSchema>>;
export type Policy = Facts["policies"][number];
export type Rule = Policy["rules"][number];
export type Condition = Rule["any_of"][number][number];
export type Notice = Facts["notices"][number];
/** `uses` is another record its value relies on, such as one that gives a conversion rule. Set by code, never by a reader. */
export type StudentRecord = Facts["records"][number] & { uses?: string };
export type Exemption = Facts["exemptions"][number];
