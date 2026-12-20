import type { ReactNode } from "react";

/** One fact in a record, and what it is changed to. */
export interface Change { doc: string; from: string; to: string }

/** The old value crossed out, with the new one beside it. */
function withChange(text: string, change?: Change): ReactNode {
  const at = change ? text.indexOf(change.to) : -1;
  if (!change || at < 0) return text;
  return <>{text.slice(0, at)}<del>{change.from}</del> <ins>{change.to}</ins>{text.slice(at + change.to.length)}</>;
}

/** Where the source ends in "Official notice from the Placement Cell: the CGPA ..." (just after the colon), or 0 if the text doesn't start with one. */
function sourceEnd(text: string): number {
  const found = /^([^:\n]{3,110}):\s/.exec(text);
  return found && !/[.!?]\s/.test(found[1]!) ? found[1]!.length + 1 : 0;
}

/**
 * A record's text with the given wording highlighted wherever it appears word for word.
 * With `record`, a source before the first colon is set as a small bold heading. No words change.
 */
export function RecordText({ text, marks, change, record }: { text: string; marks: string[]; change?: Change; record?: boolean }) {
  const spans = marks
    .map((q) => q.trim().replace(/[.;,]+$/, ""))
    .filter(Boolean)
    .flatMap((q): [number, number][] => {
      const found = new RegExp(`(?<![\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").exec(text);
      return found ? [[found.index, found.index + found[0].length]] : [];
    })
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else merged.push(span);
  }
  /** The part of the text between two positions, with the marks that fall inside it. */
  const part = (from: number, to: number) => {
    const out: ReactNode[] = [];
    let at = from;
    for (const [s, e] of merged) {
      const a = Math.max(s, from), b = Math.min(e, to);
      if (a >= b) continue;
      if (a > at) out.push(<span key={`t${at}`}>{withChange(text.slice(at, a), change)}</span>);
      out.push(<mark key={`m${a}`}>{withChange(text.slice(a, b), change)}</mark>);
      at = b;
    }
    if (at < to) out.push(<span key={`t${at}`}>{withChange(text.slice(at, to), change)}</span>);
    return out;
  };
  const cut = record ? sourceEnd(text) : 0;
  return cut ? <><strong className="src">{part(0, cut)}</strong>{part(cut, text.length)}</> : <>{part(0, text.length)}</>;
}
