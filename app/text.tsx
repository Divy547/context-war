import type { ReactNode } from "react";

/** One fact in a record, and what it is changed to. */
export interface Change { doc: string; from: string; to: string }

/** The old value crossed out, with the new one beside it. */
function withChange(text: string, change?: Change): ReactNode {
  const at = change ? text.indexOf(change.to) : -1;
  if (!change || at < 0) return text;
  return <>{text.slice(0, at)}<del>{change.from}</del> <ins>{change.to}</ins>{text.slice(at + change.to.length)}</>;
}

/** A record's text with the given wording highlighted wherever it appears word for word. */
export function RecordText({ text, marks, change }: { text: string; marks: string[]; change?: Change }) {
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
  const out: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of merged) {
    out.push(<span key={at}>{withChange(text.slice(at, from), change)}</span>, <mark key={`m${from}`}>{withChange(text.slice(from, to), change)}</mark>);
    at = to;
  }
  return <>{out}<span>{withChange(text.slice(at), change)}</span></>;
}
