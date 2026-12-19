/** Engineering branches and their usual short and long names. */
const AND = "(?:\\s*(?:and|&)\\s*)";
const ENG = "(?:\\s+(?:engineering|engg\\.?))?";
const BRANCHES: [string, string][] = [
  // Longer names come first, so "AI and Data Science" isn't read as two branches.
  ["Artificial Intelligence and Machine Learning", `(?:AI\\s*(?:&|and|/)?\\s*ML|artificial intelligence${AND}machine learning)`],
  ["Artificial Intelligence and Data Science", `(?:AI\\s*(?:&|and)?\\s*DS|artificial intelligence${AND}data science)`],
  ["Data Science", "data science"],
  ["Computer Science", `(?:CSE|CS|computer science(?:${AND}(?:engineering|engg\\.?))?${ENG}|computer engineering)`],
  ["Information Technology", "(?:IT|information technology)"],
  ["Electronics and Communication", `(?:ECE|E&CE?|electronics${AND}(?:tele)?communications?${ENG})`],
  ["Electrical and Electronics", `(?:EEE|electrical${AND}electronics${ENG})`],
  ["Electronics and Instrumentation", `(?:EIE|electronics${AND}instrumentation${ENG})`],
  ["Instrumentation", `instrumentation(?:${AND}control)?${ENG}`],
  ["Electrical", `(?:EE|electrical${ENG})`],
  ["Mechanical", `(?:ME|mech(?:anical)?${ENG})`],
  ["Civil", `(?:CE|civil${ENG})`],
  ["Chemical", `chemical${ENG}`],
  ["Aerospace", `(?:aerospace|aeronautical)${ENG}`],
  ["Biotechnology", "bio-?technology"],
  ["Metallurgical", `metallurg(?:y|ical)${ENG}`],
  ["Production", `production engineering`],
];
/** "it", "me" and similar are ordinary words, so short names count only in capitals. */
const CAPITALS_ONLY = /^[A-Z&/]{2,4}$/;
const ANY = new RegExp(`(?<![\\w&])(?:${BRANCHES.map(([, p]) => `(${p})`).join("|")})(?![\\w&])`, "gi");

interface Mention { branch: string; start: number; end: number }

function mentions(text: string): Mention[] {
  return [...text.matchAll(ANY)]
    .filter((m) => m[0].length > 4 || CAPITALS_ONLY.test(m[0]) || /[&/ ]/.test(m[0]) || /^mech$/i.test(m[0]))
    .map((m) => ({ branch: BRANCHES[m.slice(1).findIndex((g) => g !== undefined)]![0], start: m.index, end: m.index + m[0].length }));
}

export const findBranches = (text: string): string[] => [...new Set(mentions(text).map((m) => m.branch))];

/** Lists such as "CSE, ECE or IT" in a sentence, each as one group. */
export function branchLists(text: string): string[][] {
  const groups: string[][] = [];
  let end = -1;
  for (const m of mentions(text)) {
    const joined = end >= 0 && /^[\s,/]*(?:(?:or|and|&)\s+)?$/i.test(text.slice(end, m.start));
    if (joined) groups.at(-1)!.push(m.branch);
    else groups.push([m.branch]);
    end = m.end;
  }
  return groups;
}

/** Wording that a plain list can't express, such as "all branches except Civil". */
export const isOpenEnded = (text: string) =>
  /\b(?:except|excluding|other than|not|non|any|all|every|allied|related|equivalent|circuit)\b/i.test(text);
