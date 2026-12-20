"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Proof } from "@/lib/proof";
import { ProofView } from "./proof-view";

const MAX_RECORDS = 30;
const QUESTION = "Does Asha Rao qualify for the Orbit Labs drive?";
const RECORDS = `D1: Orbit Labs drive policy (final): CGPA of at least 7.0 and zero active backlogs.
D2: Orbit Labs drive policy (draft): CGPA of at least 7.5.
D3: Official transcript, Asha Rao: CGPA 7.2.
D4: Message from a senior: Orbit Labs now needs a CGPA of 8.0.
D5: Exam cell record, Asha Rao: 1 active backlog.`;

/** One record per line. An ID in front is optional: "D1: text". */
function parseLines(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line, i) => {
    const match = /^([A-Za-z]+[-_]?[A-Za-z0-9]*\d[A-Za-z0-9]*):\s+(.+)$/.exec(line);
    return match ? { id: match[1]!, text: match[2]! } : { id: `R${i + 1}`, text: line };
  });
}

export function OwnRecords() {
  const [question, setQuestion] = useState(QUESTION);
  const [lines, setLines] = useState(RECORDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proof, setProof] = useState<Proof | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const records = parseLines(lines);
  const tooMany = records.length > MAX_RECORDS;

  useEffect(() => {
    if (proof) result.current?.focus();
  }, [proof]);

  async function check(event: FormEvent) {
    event.preventDefault();
    if (busy || tooMany) return;
    if (records.length === 0) return setError("Add at least one record, one per line.");
    const ids = records.map((r) => r.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice) return setError(`Two records use the ID ${twice}. Give each record its own ID.`);
    setBusy(true);
    setError("");
    setProof(null);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case_id: "own", question, documents: records }),
      });
      const body = (await response.json()) as Proof & { error?: string };
      if (!response.ok) return setError(body.error ?? "The check failed. Try again.");
      setProof(body);
    } catch {
      setError("The check didn’t finish. Check your connection, then try again.");
    } finally {
      setBusy(false);
    }
  }

  const message = tooMany ? `That’s ${records.length} records. The limit is ${MAX_RECORDS}.` : busy ? "This usually takes 2 to 10 seconds, and 25 at most." : error;
  return (
    <>
      <p>Edit this example, or paste your own with one record per line. Use made-up people only. A check usually takes 2 to 10 seconds, longer for more records.</p>
      <form onSubmit={check}>
        <label htmlFor="question">Question</label>
        <input id="question" value={question} maxLength={600} required onChange={(e) => setQuestion(e.target.value)} />
        <label htmlFor="records">Records</label>
        <textarea id="records" value={lines} rows={8} required aria-describedby="message" onChange={(e) => setLines(e.target.value)} />
        <div className="submit">
          <button type="submit" aria-disabled={busy || tooMany}>{busy ? "Checking…" : "Check these records"}</button>
          <p id="message" role="status">{message}</p>
        </div>
      </form>
      {proof && (
        <div ref={result} tabIndex={-1} className="result" role="group" aria-label="Your answer">
          <ProofView proof={proof} />
          {proof.reader === "rules" && <p className="why">No AI model was available, so plain code read these records. Check the answer yourself.</p>}
        </div>
      )}
    </>
  );
}
