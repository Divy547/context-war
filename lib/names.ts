/** Exact matching of the student and drive in the question against a record's text. */

const ROLL = /\b(?=[A-Z0-9/-]*\d)(?=[A-Z0-9/-]*[A-Z])[A-Z0-9][A-Z0-9/-]{4,}\b/gi;
/** Capitalised words that can follow a name without being part of it. */
const NOT_A_NAME =
  /^(?:Official|Final|Transcript|Record|Result|Report|Roll|Reg|Registration|Semester|Sem|Class|Grade|Marks|Score|Attendance|Branch|Department|Dept|Student|Status|Certificate|Is|Has|Was|The|For|In|On|At|Drive|Campus|Placement|Recruitment|Policy|Hiring|Eligibility|Criteria)$/;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tokens = (s: string) => s.match(/[\p{L}\p{N}&.'-]+/gu)?.map((t) => t.replace(/(?:'s)?[.'-]*$/i, "")).filter(Boolean) ?? [];
const rolls = (s: string) => (s.match(ROLL) ?? []).map((r) => r.toUpperCase());

export interface Person { name: string[]; rolls: Set<string> }

/** The student asked about. Roll numbers written next to the exact name are learned from the records. */
export function person(student: string, question: string, texts: string[]): Person {
  const name = tokens(student.replace(/\([^)]*\)/g, " ").replace(ROLL, " ").replace(/^\s*(?:mr|ms|mrs|miss|dr)\.?\s+/i, ""));
  const known = new Set([...rolls(question), ...rolls(student)]);
  if (known.size === 0 && name.length > 0) {
    const beside = new RegExp(`${name.map(escape).join("\\s+")}\\s*\\(([^)]*)\\)`, "giu");
    for (const text of texts) for (const m of text.matchAll(beside)) for (const r of rolls(m[1]!)) known.add(r);
  }
  return { name, rolls: known };
}

/** True only for the exact name or roll number. "Asha Rao" is not "Asha", and "Nayar" is not "Nair". */
export function isPerson({ name, rolls: known }: Person, text: string): boolean {
  if (name.length === 0 && known.size === 0) return true; // Nothing to check against.
  const found = rolls(text);
  if (found.some((r) => known.has(r))) return true;
  if (name.length === 0) return false;
  const exact = new RegExp(`(?<![\\p{L}\\p{N}-])${name.map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])(?:'s)?(\\s*\\([^)]*\\))?(?:\\s+(\\p{Lu}\\p{Ll}+))?`, "giu");
  for (const m of text.matchAll(exact)) {
    const roll = rolls(m[1] ?? "");
    if (known.size > 0 && roll.length > 0) continue; // Same name, different roll number.
    if (!m[1] && m[2] && /^\p{Lu}\p{Ll}/u.test(m[2]) && !NOT_A_NAME.test(m[2])) continue; // A longer name.
    return true;
  }
  // "Nair, Meera": surname first.
  return name.length > 1 && new RegExp(`(?<![\\p{L}\\p{N}-])${escape(name.at(-1)!)},\\s*${name.slice(0, -1).map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])`, "iu").test(text);
}

/** True if the text names this drive exactly, and doesn't exclude it. */
export function isDrive(drive: string, text: string): boolean {
  const name = tokens(drive).filter((t) => !/^(?:the|drive|campus|placement)$/i.test(t));
  if (name.length === 0 || /\b(?:except|excluding|other than|(?:does|do) not apply)\b/i.test(text)) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}-])${name.map(escape).join("\\s+")}(?![\\p{L}\\p{N}-])`, "iu").test(text) && !isOtherDrive(drive, text);
}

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
  return words.some((w) => {
    const word = w.toLowerCase();
    if (!/^\p{Lu}/u.test(w) || word[0] !== first[0]) return false;
    return first.length >= 4 && distance(word, first) <= Math.ceil(first.length * 0.4);
  });
}
