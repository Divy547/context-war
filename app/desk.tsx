"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Proof } from "@/lib/proof";
import { ProofView } from "./proof-view";

interface Item { title: string; proof: Proof }

/** One record per line. An ID in front is optional: "D1: text". */
function parseLines(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line, i) => {
    const match = /^([A-Za-z]+[-_]?[A-Za-z0-9]*\d[A-Za-z0-9]*):\s+(.+)$/.exec(line);
    return match ? { id: match[1]!, text: match[2]! } : { id: `R${i + 1}`, text: line };
  });
}

export function Desk({ samples, visitorCases }: { samples: Item[]; visitorCases: boolean }) {
  const [index, setIndex] = useState(0);
  const [own, setOwn] = useState<Proof | null>(null);
  const [question, setQuestion] = useState("");
  const [lines, setLines] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const view = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const items = own ? [...samples, { title: "Your case", proof: own }] : samples;
  const current = items[index] ?? items[0]!;
  const records = parseLines(lines);

  // Runs once the new answer is on the page, so it scrolls to the right place.
  useEffect(() => {
    if (!own) return;
    view.current?.scrollIntoView();
    view.current?.focus({ preventScroll: true });
  }, [own]);

  function copyCase() {
    setQuestion(current.proof.question);
    setLines(current.proof.records.map((r) => `${r.id}: ${r.text}`).join("\n"));
    form.current?.scrollIntoView();
    form.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }

  async function check(event: FormEvent) {
    event.preventDefault();
    const ids = records.map((r) => r.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice) return setError(`Two records use the ID ${twice}. Give each record its own ID.`);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case_id: "own", question, documents: records }),
      });
      const body = (await response.json()) as Proof & { error?: string };
      if (!response.ok) return setError(body.error ?? "The check failed. Try again.");
      setOwn(body);
      setIndex(samples.length);
    } catch {
      setError("The check didn't finish. Check your connection, then try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <header className="intro">
        <h1>Context War</h1>
        <p>
          Can this student sit for this campus drive? The answer is buried in a packet of 30 records, next to drafts, rumours and
          people with nearly the same name. Context War reads the packet, decides, and shows the few records that prove it.
        </p>
      </header>

      <nav className="cases" aria-label="Cases">
        {items.map((item, i) => (
          <button key={item.title} type="button" aria-current={item === current ? "true" : undefined} onClick={() => setIndex(i)}>
            {item.title}
          </button>
        ))}
      </nav>

      <section ref={view} tabIndex={-1} className="view" aria-label="Answer and proof">
        <ProofView key={index} proof={current.proof} saved={current.proof !== own} />
      </section>

      {visitorCases && <form ref={form} className="own" onSubmit={check}>
        <div className="own-intro">
          <h2>Check your own records</h2>
          <p>Use made-up people only. Put one record on each line, up to 30. An ID in front, like “D1:”, is optional.</p>
          <button type="button" className="plain" onClick={copyCase}>Copy the case above to edit it</button>
        </div>
        <div className="fields">
          <label htmlFor="question">Question</label>
          <input id="question" value={question} maxLength={600} required onChange={(e) => setQuestion(e.target.value)} placeholder="Is Asha Rao eligible for the Orbit Labs drive?" />
          <label htmlFor="records">Records</label>
          <textarea
            id="records" value={lines} rows={10} required onChange={(e) => setLines(e.target.value)}
            placeholder={"D1: Final policy, Orbit Labs drive: CGPA of at least 7.0.\nD2: Official transcript, Asha Rao: CGPA 7.4."}
          />
          <div className="submit">
            <button type="submit" disabled={busy || records.length > 30}>{busy ? "Checking…" : "Check eligibility"}</button>
            <p aria-live="polite" className={error || records.length > 30 ? "error" : undefined}>
              {records.length > 30 ? `That's ${records.length} records. The limit is 30.` : error || (busy ? "This can take up to 25 seconds." : "")}
            </p>
          </div>
        </div>
      </form>}
    </main>
  );
}
