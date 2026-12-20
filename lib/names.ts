import { isInformal } from "./sources";

/** Exact matching of the student and drive in the question against a record's text. */

const ROLL = /\b(?!(?:sem|semester|class|batch|year|term|phase|round|version)[-/]?\d)(?=[A-Z0-9/-]*\d)(?=[A-Z0-9/-]*[A-Z])[A-Z0-9][A-Z0-9/-]{4,}\b/gi;
/** A roll number with no letters counts only after a word that says what it is. */
const ROLL_WORD = "(?:roll|reg(?:n|d|istration)?|enrol?l?ment|admission|student|hall ticket|usn|prn)";
const NUMBER_ROLL = new RegExp(`\\b${ROLL_WORD}\\.?\\s*(?:no|number|id|num)?\\.?\\s*[:#-]?\\s*(\\d{3,})\\b`, "gi");
/** Capitalised words that can follow a name without being part of it. */
const NOT_A_NAME =
  /^(?:Official|Final|Transcript|Record|Result|Report|Roll|Reg|Registration|Enrolment|Enrollment|Semester|Sem|Class|Grade|Marks|Marksheet|Score|Attendance|Branch|Department|Dept|Student|Status|Certificate|Is|Has|Had|Was|The|For|In|On|At|As|By|To|From|With|And|Drive|Campus|Placement|Recruitment|Policy|Hiring|Eligibility|Criteria|Cumulative|Aggregate|Active|Current|Currently|Total|Overall|Percentage|Backlogs?|Arrears?|No|Nil|Zero|Year|Batch|Programme|Program|Degree|Course|Computer|Information|Electronics|Electrical|Mechanical|Civil|Chemical|Exam|Examination|Cell|Registrar|Office|Date|Name|Subject|Re|Correction|Corrected|Revised|Notice|Register|Letter|Memo|Dear|Mr|Ms|Mrs|Miss|Dr|CGPA|SGPA|GPA|CSE|ECE|EEE|IT|ME|B\.?Tech|M\.?Tech|BTech|ID)$/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tokens = (s: string) => s.match(/[\p{L}\p{N}&.'-]+/gu)?.map((t) => t.replace(/(?:'s)?[.'-]*$/i, "")).filter(Boolean) ?? [];
const rolls = (s: string) => [...(s.match(ROLL) ?? []), ...[...s.matchAll(NUMBER_ROLL)].map((m) => m[1]!)].map((r) => r.toUpperCase());

/** What may stand between a name and the roll number written next to it. */
const LABEL = "(?:roll|reg(?:n|d|istration)?|enrol?l?ment|admission|student|hall ticket|usn|prn|no|number|num|id|with|bearing|is)";
const NAME_THEN_ROLL = new RegExp(`^(?:'s)?[\\s,;:|(\\[.#\u2013\u2014-]*(?:${LABEL}\\b[\\s.:#-]*)*$`, "i");
const ROLL_THEN_NAME = /^[\s,;:|)\].#\u2013\u2014-]*(?:(?:is|belongs to|assigned to|issued to|name|student|mr|ms|mrs|miss)\b[\s.:-]*)*[([]?$/i;
const CAPITALISED = "\\p{Lu}[\\p{L}'-]*\\.?";

/** Every roll number in the text, with its place. */
function rollPlaces(text: string): { roll: string; start: number; end: number }[] {
  const found = [...text.matchAll(ROLL)].map((m) => ({ roll: m[0].toUpperCase(), start: m.index, end: m.index + m[0].length }));
  for (const m of text.matchAll(NUMBER_ROLL)) {
    const end = m.index + m[0].length;
    found.push({ roll: m[1]!, start: end - m[1]!.length, end });
  }
  return found;
}

/** The roll number written next to the name at this place, if there is one. */
function rollBeside(text: string, start: number, end: number): string | undefined {
  const places = rollPlaces(text);
  const before = places.find((p) => p.end <= start && start - p.end < 30 && ROLL_THEN_NAME.test(text.slice(p.end, start)));
  return (before ?? places.find((p) => p.start >= end && p.start - end < 40 && NAME_THEN_ROLL.test(text.slice(end, p.start))))?.roll;
}

/** Drop words such as "Transcript" from the ends of a run of capitalised words. */
function trimName(words: string): string[] {
  const list = tokens(words);
  while (list.length > 0 && NOT_A_NAME.test(list[0]!)) list.shift();
  const end = list.findIndex((w) => NOT_A_NAME.test(w));
  return end === -1 ? list : list.slice(0, end);
}

/** The names written next to these roll numbers, such as "21CS045 is Asha Rao". */
function namesOfRolls(known: Set<string>, texts: string[]): string[][] {
  const found = new Map<string, string[]>();
  for (const text of texts) {
    for (const { roll, start, end } of rollPlaces(text)) {
      if (!known.has(roll)) continue;
      for (const m of text.matchAll(new RegExp(`${CAPITALISED}(?: ${CAPITALISED}){0,3}`, "gu"))) {
        const after = m.index >= end && ROLL_THEN_NAME.test(text.slice(end, m.index));
        const before = m.index + m[0].length <= start && NAME_THEN_ROLL.test(text.slice(m.index + m[0].length, start));
        const name = after || before ? trimName(m[0]) : [];
        if (name.length > 0) found.set(name.join(" ").toLowerCase(), name);
      }
    }
  }
  return [...found.values()];
}

/** Fuller forms of a name: "Asha Rao" for "Asha" or "Rao", "Asha K. Rao" for "Asha Rao". */
function fullerNames(name: string[], texts: string[]): string[][] {
  const own = name.map(escape);
  const more = `(?: ${CAPITALISED})`;
  const patterns = [`${own.join(" ")}${more}{1,3}`, `(?:${CAPITALISED} ){1,3}${own.join(" ")}`];
  if (name.length > 1) patterns.push(`${own.slice(0, -1).join(" ")}${more}{1,2} ${own.at(-1)}`);
  const wanted = name.map((w) => w.toLowerCase());
  const found = new Map<string, string[]>();
  for (const text of texts) {
    for (const pattern of patterns) {
      for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])${pattern}(?![\\p{L}\\p{N}-])`, "gu"))) {
        const full = trimName(m[0]);
        const words = full.map((w) => w.toLowerCase());
        if (full.length > name.length && wanted.every((w) => words.includes(w))) found.set(words.join(" "), full);
      }
    }
  }
  return [...found.values()];
}

export interface Person { name: string[]; rolls: Set<string>; /** Other full names that can only mean this person. */ also?: string[][] }

/**
 * The student asked about. Roll numbers and names written next to each other are
 * learned from the records. If no official record uses the name exactly as asked,
 * and only one fuller name fits it, that is the student.
 */
export function person(student: string, question: string, texts: string[]): Person {
  let name = tokens(student.replace(/\([^)]*\)/g, " ").replace(ROLL, " ").replace(/^\s*(?:mr|ms|mrs|miss|dr)\.?\s+/i, ""))
    .filter((t) => !/^(?:student|roll|no|number|candidate|reg|id|\d+)$/i.test(t));
  const known = new Set([...rolls(question), ...rolls(student)]);
  if (known.size > 0 && name.length === 0) {
    const named = namesOfRolls(known, texts);
    if (named.length === 1) name = named[0]!;
  }
  let also: string[][] = [];
  const records = texts.filter((t) => !isInformal(t));
  if (name.length > 0 && !records.some((t) => isPerson({ name, rolls: known }, t))) {
    const fuller = fullerNames(name, records);
    if (fuller.length === 1) also = fuller;
  }
  if (known.size === 0 && name.length > 0) {
    for (const text of texts) {
      for (const own of [name, ...also]) {
        for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])${own.map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])(?:'s)?(?:\\s*\\(([^)]*)\\))?`, "giu"))) {
          for (const r of rolls(m[1] ?? "")) known.add(r);
          const beside = m[1] ? undefined : rollBeside(text, m.index, m.index + m[0].length);
          if (beside) known.add(beside);
        }
      }
    }
  }
  return { name, rolls: known, also };
}

/** True only for the exact name or roll number. "Asha Rao" is not "Asha", and "Nayar" is not "Nair". */
export function isPerson(who: Person, text: string): boolean {
  const { name, rolls: known, also = [] } = who;
  if (name.length === 0 && known.size === 0) return true; // Nothing to check against.
  const found = rolls(text);
  if (found.some((r) => known.has(r))) return true;
  if (name.length === 0) return false;
  return [name, ...also].some((own) => isNamed(own, known, text));
}

function isNamed(name: string[], known: Set<string>, text: string): boolean {
  const exact = new RegExp(`(?<![\\p{L}\\p{N}-])${name.map(escape).join("\\.?\\s+")}(?![\\p{L}\\p{N}-])(?:'s)?(\\s*\\([^)]*\\))?(?:[ \\t]+(\\p{Lu}\\p{Ll}+)(?![ \\t]*:))?`, "giu");
  for (const m of text.matchAll(exact)) {
    const roll = rolls(m[1] ?? "");
    const length = m[0].length - (m[2] ? m[0].length - m[0].lastIndexOf(m[2]) : 0);
    const beside = m[1] ? undefined : rollBeside(text, m.index, m.index + text.slice(m.index, m.index + length).trimEnd().length);
    if (beside) roll.push(beside);
    if (known.size > 0 && roll.length > 0) continue; // Same name, different roll number.
    if (!m[1] && m[2] && /^\p{Lu}\p{Ll}/u.test(m[2]) && !NOT_A_NAME.test(m[2])) continue; // A longer name.
    return true;
  }
  // "Nair, Meera": surname first.
  return name.length > 1 && new RegExp(`(?<![\\p{L}\\p{N}-])${escape(name.at(-1)!)},\\s*${name.slice(0, -1).map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])`, "iu").test(text);
}

/** Another kind or season of drive by the same company, unless the question asks about that one too. */
const EDITIONS = [/\bintern(?:s|ship)?\b/i, /\bfull[- ]time\b/i, /\boff[- ]campus\b/i, /\bsummer\b/i, /\bwinter\b/i, /\blast (?:year|season)\b/i, /\bprevious (?:year|season)\b/i, /\barchived?\b/i, /\bexpired\b/i];
export const isOtherEdition = (question: string, text: string) =>
  EDITIONS.some((e) => e.test(text) && !e.test(question));

/** True if the text names this drive exactly, and doesn't exclude it. */
export function isDrive(drive: string, text: string): boolean {
  const name = tokens(drive).filter((t) => !/^(?:the|drive|campus|placement)$/i.test(t));
  if (name.length === 0 || /\b(?:except|excluding|other than|(?:does|do) not apply)\b/i.test(text)) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}-])${name.map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])`, "iu").test(text) && !isOtherDrive(drive, text);
}

/** True if the text is about some other named drive and never names this one: "for the Bellwether drive only". */
export function isForAnotherDrive(drive: string, text: string): boolean {
  const first = tokens(drive).find((t) => !/^(?:the|drive|campus|placement)$/i.test(t));
  if (!first || tokens(text).some((t) => t.toLowerCase() === first.toLowerCase())) return false;
  // "TCG" is Tri Coast Grid.
  const initials = tokens(drive).filter((t) => /^\p{Lu}/u.test(t) && !/^(?:drive|campus|placement)$/i.test(t)).map((t) => t[0]).join("");
  if (initials.length > 1 && tokens(text).includes(initials)) return false;
  return [...text.matchAll(/\b(\p{Lu}[\p{L}\p{N}&'-]+)(?:'s)? (?:(?:campus|placement|recruitment|hiring) )?drive\b/gu)].some((m) => !ORDINARY.test(m[1]!) && !TIME_OF_YEAR.test(m[1]!));
}

const TIME_OF_YEAR = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*$|day$|^(?:summer|winter|spring|autumn|monsoon)$/i;
const ORDINARY = /^(?:new|next|need|near|note|notice|notes|now|no|not|nil|none|non|zero|final|first|all|any|open|order|official|office|old|online|one|only|our|other|current|common|campus|college|central|cell|general|institute|placement|policy|student|students|semester|senior|the|this|that|these|then|there|to|two|three|for|from|and|an|as|at|is|in|it|if|on|or|of|by|be|with|will|we|minimum|maximum|marks|must|may|department|dean|draft|drive|dear|date|exam|examination|every|each|eligibility|effective|engineering|transcript|training|registrar|record|records|revised|roll|result|results|requirement|criteria|criterion|cutoff|correction|circular|certificate|candidate|candidates|computer|civil|academic|active|applicants|attendance|amendment|announcement|approved|backlog|backlogs|batch|branch|board|bring|both|version|venue|valid|update|updated|undergraduate|university)$/i;
const COMPANY_CONTEXT = /^(?:'s)?(?:\s+\p{Lu}[\p{L}]+)?\s+(?:(?:campus|placement|recruitment|hiring|drive|policy|notice|circular|update|internship|interview|pre-placement|offers?|requires?|wants?|criteria|eligibility)\b)/u;

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

/**
 * True if the text names a lookalike of the drive instead of the drive itself.
 * A text that names neither, such as a general placement policy, is not one.
 */
export function isOtherDrive(drive: string, text: string): boolean {
  const name = tokens(drive).map((t) => t.toLowerCase()).filter((t) => !/^(?:the|drive|campus|placement)$/.test(t));
  const first = name[0];
  if (!first) return false;
  const words = tokens(text);
  const at = words.flatMap((w, i) => (w.toLowerCase() === first ? [i] : []));
  if (at.length > 0) {
    // "Orbit Systems" is not "Orbit Labs", but "the Orbit drive" is.
    return name.length > 1 && at.every((i) => {
      const next = words[i + 1] ?? "";
      return next.toLowerCase() !== name[1] && /^\p{Lu}\p{Ll}/u.test(next) && !NOT_A_NAME.test(next);
    });
  }
  return [...text.matchAll(/[\p{L}\p{N}&'-]+/gu)].some((m) => {
    const w = m[0].replace(/'s$/i, "");
    const word = w.toLowerCase();
    // "New policy" and "Zero backlogs" aren't companies that look like Nexa and Zeta.
    const opensSentence = /(?:^|[.:;!?\n]\s*|^\W+)$/.test(text.slice(0, m.index));
    if (ORDINARY.test(w) || (opensSentence && !COMPANY_CONTEXT.test(text.slice(m.index + m[0].length)))) return false;
    if (!/^\p{Lu}/u.test(w) || word[0] !== first[0]) return false;
    return first.length >= 4 && distance(word, first) <= Math.ceil(first.length * 0.4);
  });
}
