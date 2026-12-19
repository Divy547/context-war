const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = "\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)? [A-Za-z]{3,9},? \\d{4}|[A-Za-z]{3,9} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}";

/** The first date in the text, as YYYY-MM-DD. */
export function findDate(text: string): string | null {
  for (const [found] of text.matchAll(new RegExp(`\\b(?:${DATE})\\b`, "g"))) {
    if (/^\d{4}-/.test(found)) return found;
    const month = MONTHS.indexOf(/[A-Za-z]{3,}/.exec(found)![0].slice(0, 3).toLowerCase()) + 1;
    const day = /\d{1,2}/.exec(found)![0];
    if (month > 0) return `${found.slice(-4)}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return null;
}

/** The date a notice says it starts applying, or null if it gives none. */
export function findEffectiveDate(text: string): string | null {
  const start = new RegExp(
    `\\b(?:on or after|with effect from|w\\.?e\\.?f\\.?|effective(?: from| on)?|applies from|applicable from|starting(?: from)?|from)\\s+(${DATE})\\b`, "i",
  ).exec(text);
  return start ? findDate(start[1]!) : null;
}
