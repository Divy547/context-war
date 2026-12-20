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

/**
 * The latest date in the text, for putting records in order, with or without a year.
 * 02/12/2026 is 2 December. A date with no year gets one only for comparing: an
 * academic year runs from July to June.
 */
export function latestDate(text: string): { value: string; hasYear: boolean } | null {
  // The day of the drive says nothing about when a record was issued.
  const issued = text.replace(new RegExp(`\\b(?:drive(?: (?:day|date))?|held|scheduled|visit\\w*|deadline|before|by|until|till|effective|with effect)\\b[\\s:,-]*(?:(?:is|on|for|from|will be|to be)\\s+)*(?:${DATE})`, "gi"), " ");
  if (issued !== text && latestDate(issued)) return latestDate(issued);
  const full: string[] = [];
  const short: string[] = [];
  const two = (n: string) => n.padStart(2, "0");
  let rest = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y: string, m: string, d: string) => { full.push(`${y}-${m}-${d}`); return " "; })
    .replace(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g, (all: string, d: string, m: string, y: string) => {
      if (Number(m) < 1 || Number(m) > 12 || Number(d) > 31) return all;
      full.push(`${y}-${two(m)}-${two(d)}`);
      return " ";
    });
  const name = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
  const add = (day: string, month: string, year?: string) => {
    const m = MONTHS.indexOf(month.toLowerCase()) + 1;
    if (Number(day) < 1 || Number(day) > 31) return;
    if (year) full.push(`${year}-${two(String(m))}-${two(day)}`);
    else short.push(`${m >= 7 ? 0 : 1}-${two(String(m))}-${two(day)}`);
  };
  rest = rest.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[ -]${name},?(?:[ -](\\d{4}))?\\b`, "gi"), (_, d: string, m: string, y?: string) => { add(d, m, y); return " "; });
  rest.replace(new RegExp(`\\b${name} (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`, "gi"), (_, m: string, d: string, y?: string) => { add(d, m, y); return " "; });
  const list = full.length > 0 ? full : short;
  return list.length > 0 ? { value: list.sort().at(-1)!, hasYear: full.length > 0 } : null;
}

/** The date a notice says it starts applying, or null if it gives none. */
export function findEffectiveDate(text: string): string | null {
  const start = new RegExp(
    `\\b(?:on or after|with effect from|w\\.?e\\.?f\\.?|effective(?: from| on)?|applies from|applicable from|starting(?: from)?|from)\\s+(${DATE})\\b`, "i",
  ).exec(text);
  return start ? findDate(start[1]!) : null;
}
