import type { Doc, Facts } from "./schema";

/**
 * Drop case, spacing and punctuation, but keep decimal points, minus signs and
 * %. Two separate numbers stay separate, so "7.5", "75" and "7 5" all differ.
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\u2212/g, "-")
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(?<=\d)\s+(?=%)/g, "")
    .replace(/(?<![\p{L}\d.])-\s*(?=\.?\d)/gu, "\u0001")
    .replace(/(\d)\.(?=\d)/g, "$1\u0002")
    .replace(/[^\p{L}\p{N}%\u0001\u0002]+/gu, " ")
    .replace(/(?<!\d) | (?![\d\u0001])/g, "")
    .replace(/\u0001/g, "-")
    .replace(/\u0002/g, ".");
}

/** True if the quote appears in the text without cutting a number short. */
export function quoteMatches(quote: string, text: string): boolean {
  const q = normalize(quote);
  const t = normalize(text);
  if (!q) return false;
  for (let at = t.indexOf(q); at !== -1; at = t.indexOf(q, at + 1)) {
    const before = t.slice(0, at);
    const after = t.slice(at + q.length);
    const cutsStart = /^[\d.]/.test(q) && /[\d.-]$/.test(before);
    const cutsEnd = /\d$/.test(q) && /^[\d.%]/.test(after);
    if (!cutsStart && !cutsEnd) return true;
  }
  return false;
}

export interface QuoteProblem {
  doc: string;
  quote: string;
  /** Whether the fact's number, if it has one, is in the full record. Null if it has none. */
  numberInRecord: boolean | null;
}

const numbersIn = (text: string) =>
  (normalize(text).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

/** True if the record states this number in digits. */
export const digitsInText = (number: number, text: string) =>
  numbersIn(text).includes(number) || (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).includes(number);

/** True if the record states this number. Small counts may be in words, such as "nil" or "two". */
export function numberInText(number: number, text: string): boolean {
  if (digitsInText(number, text)) return true;
  const words = [/\b(?:no|nil|zero|none|not? any|without|clear(?:ed)?)\b/i, /\b(?:one|single)\b/i, /\b(?:two|both)\b/i, /\bthree\b/i, /\bfour\b/i, /\bfive\b/i];
  return words[number]?.test(text) ?? false;
}

/** Every fact whose quote isn't in its record. Facts are reported, never dropped. */
export function findQuoteProblems(facts: Facts, documents: Doc[]): QuoteProblem[] {
  const texts = new Map(documents.map((d) => [d.id, d.text]));
  const problems: QuoteProblem[] = [];
  const check = (doc: string, quote: string, number: number | null) => {
    const text = texts.get(doc) ?? "";
    if (quoteMatches(quote, text)) return;
    problems.push({
      doc,
      quote,
      numberInRecord: number === null ? null : numbersIn(text).includes(number),
    });
  };
  for (const p of facts.policies) {
    check(p.doc, p.quote, null);
    for (const c of p.rules.flatMap((r) => r.any_of.flat())) check(p.doc, c.quote, c.number);
  }
  for (const n of facts.notices) {
    check(n.doc, n.quote, null);
    for (const c of n.changes.flatMap((x) => x.rule?.any_of.flat() ?? [])) check(n.doc, c.quote, c.number);
  }
  for (const r of facts.records) check(r.doc, r.quote, r.number);
  for (const e of facts.exemptions) check(e.doc, e.quote, e.replacement?.number ?? null);
  return problems;
}
