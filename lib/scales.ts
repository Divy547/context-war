import type { Condition } from "./schema";

const PERCENT = /%|\bper ?cent(?:age)?\b/i;
const isGpa = (c: Condition) => /c?gpa|grade_?point/i.test(c.field) || /\bc?gpa\b/i.test(c.quote);

/** The maximum a text gives for its marks: "8.2/10", "3.6 out of 4", "on a 4-point scale". */
const scaleIn = (text: string): number | null => {
  const m = /(?:\/|\bout of|\bon a(?: scale of)?|\bscale of)\s*(\d+(?:\.\d+)?)(?![\d/])|\b(\d+)[- ]point\b/i.exec(text);
  return m ? Number(m[1] ?? m[2]) : null;
};

/**
 * The record's number on the cutoff's scale, or null if the two can't be compared.
 * "450 out of 600" is 75% by plain arithmetic. A percentage is never turned into a
 * CGPA or the other way round, because each institute has its own formula.
 */
export function fitScale(number: number, text: string, cutoff: Condition): number | null {
  if (isGpa(cutoff)) {
    if (PERCENT.test(cutoff.quote) || cutoff.number! > 10) return number;
    const wanted = scaleIn(cutoff.quote) ?? 10;
    if (number > wanted) return null;
    const beside = new RegExp(`(?<![\\d.])${String(number).replace(".", "\\.")}0*\\s*([^\\d]{0,12}\\d+(?:\\.\\d+)?[- ]?(?:point)?|)`).exec(text)?.[0] ?? "";
    const given = scaleIn(beside) ?? (/\b4(?:\.0)?[- ]point\b/i.test(text) ? 4 : null);
    return given !== null && given !== wanted && given <= 10 ? null : number;
  }
  if (!PERCENT.test(cutoff.quote)) return number;
  const part = /(?<![\d./])(\d+(?:\.\d+)?)(?:\s+marks)?\s*(?:\/|out of|of(?: the)?)\s*(\d+(?:\.\d+)?)(?![\d/])/i.exec(text);
  const percent = new RegExp(`(?<![\\d.])${String(number).replace(".", "\\.")}0*\\s*(?:%|per ?cent)`, "i").test(text);
  if (part && !percent && Number(part[1]) === number && Number(part[2]) >= number && Number(part[2]) !== 100) {
    return Math.round((number / Number(part[2])) * 1e6) / 1e4;
  }
  // "Class 12: CGPA 8.2" against a percentage cutoff.
  if (!percent && /\bc?gpa\b/i.test(text) && number <= 10 && cutoff.number! > 10) return null;
  return number;
}
