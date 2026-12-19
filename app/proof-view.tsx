import type { ReactNode } from "react";
import type { Proof, ProofCheck, ProofRecord, SetAside } from "@/lib/proof";

const VERDICT = { eligible: "Eligible", ineligible: "Not eligible", insufficient_info: "Not enough information" };
const STATUS = { pass: "Met", fail: "Not met", unknown: "Open" };
const GROUPS: [SetAside, string][] = [
  ["unofficial", "Not official"],
  ["replaced", "Corrected, expired or not yet in effect"],
  ["drive", "About another drive"],
  ["student", "About someone else"],
  ["unneeded", "Official, but not needed"],
  ["unrelated", "Nothing about a requirement"],
];
const READERS: Record<string, string> = {
  "gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "openai/gpt-oss-120b": "GPT-OSS 120B",
  rules: "simple pattern matching, because no model answered,",
};
const anchor = (id: string) => `record-${id}`;

/** Marks the wording the reader relied on, wherever it appears word for word. */
function marked(text: string, quotes: string[]): ReactNode[] {
  const spans = quotes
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
    out.push(text.slice(at, from), <mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  }
  return [...out, text.slice(at)];
}

function explainOpen(check: ProofCheck) {
  if (check.gap === "conflict") return "Official records disagree";
  return check.records.length === 0 ? "No record in the packet settles this" : "Nothing final yet";
}

function Row({ record }: { record: ProofRecord }) {
  return (
    <li id={anchor(record.id)} className="row">
      <span className="id">{record.id}</span>
      <p>{record.text}</p>
      <p className="why">{record.reason}</p>
    </li>
  );
}

export function ProofView({ proof, saved }: { proof: Proof; saved: boolean }) {
  const { records, evidence, checks, decision } = proof;
  const cited = evidence.map((id) => records.find((r) => r.id === id)!).filter(Boolean);
  const aside = records.filter((r) => r.group !== "cited");

  return (
    <>
      <div className="answer">
        <p className="question">{proof.question}</p>
        <h2 className={`verdict ${decision}`}>{VERDICT[decision]}</h2>
      </div>

      <div className="packet">
        <ol className="slips" aria-label="The packet, in order">
          {records.map((r) => (
            <li key={r.id} className={r.group === "cited" ? "slip used" : "slip"}>
              <a href={`#${anchor(r.id)}`} title={r.reason} aria-label={`${r.id}: ${r.reason}`} />
            </li>
          ))}
        </ol>
        <p>
          {records.length} records in the packet, {cited.length} in the proof. Read by {READERS[proof.reader] ?? "a fallback rule"} in{" "}
          {(proof.ms / 1000).toFixed(1)} seconds{saved ? " (a saved run)" : ""}; plain code made the decision.
        </p>
      </div>

      <div className="columns">
        <div className="checks">
          <h3>What the drive requires</h3>
          {checks.length === 0 && <p>No final criteria for this drive could be read from the packet.</p>}
          <ul>
            {checks.map((c, i) => (
              <li key={i} className={c.status}>
                <strong>{STATUS[c.status]}</strong>
                <p>{c.clause.charAt(0).toUpperCase() + c.clause.slice(1)}</p>
                <p className="why">
                  {c.status === "unknown" && explainOpen(c)}
                  {c.status === "unknown" && c.records.length > 0 && ": "}
                  {c.records.map((id, j) => (
                    <span key={id}>{j > 0 && ", "}<a href={`#${anchor(id)}`}>{id}</a></span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="proof">
          <h3>The proof</h3>
          <ol>
            {cited.map((r) => (
              <li key={r.id} id={anchor(r.id)} className="sheet">
                <span className="id">{r.id}</span>
                <p>{marked(r.text, r.quotes)}</p>
                <p className="why">{r.reason}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="aside">
        <h3>Set aside, and why</h3>
        {GROUPS.map(([group, title]) => {
          const list = aside.filter((r) => r.group === group);
          if (list.length === 0) return null;
          return (
            <section key={group}>
              <h4>{title} <span>{list.length}</span></h4>
              <ul>{list.map((r) => <Row key={r.id} record={r} />)}</ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
