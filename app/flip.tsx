"use client";

import { useState } from "react";
import type { Proof } from "@/lib/proof";
import { marksFor, VERDICT } from "./proof-view";
import { RecordText, type Change } from "./text";

export interface Words { title: string; button: string; before: string; after: string }

/** One saved case and the same case with one fact changed. */
export function Flip({ change, before, after, words }: { change: Change; before: Proof; after: Proof; words: Words }) {
  const [changed, setChanged] = useState(false);
  const proof = changed ? after : before;
  // If the changed record is no longer cited, it is listed last, so the change can still be seen.
  const shown = [...proof.evidence, ...(proof.evidence.includes(change.doc) ? [] : [change.doc])];
  return (
    <article className="flip">
      <h3>{words.title}</h3>
      <p>{before.question}</p>
      <button type="button" onClick={() => setChanged(!changed)}>{changed ? "Change it back" : words.button}</button>
      <div aria-live="polite">
        <p className="verdict">{VERDICT[proof.decision]}</p>
        <p>{changed ? words.after : words.before}</p>
        <ul className="records">
          {shown.map((id) => {
            const cited = proof.evidence.includes(id);
            return (
              <li key={id} className={cited ? "cited" : undefined}>
                <code>{id}</code>
                <p>
                  <RecordText record text={proof.records.find((r) => r.id === id)!.text} marks={marksFor(proof, id)} change={changed && id === change.doc ? change : undefined} />
                  {!cited && <span className="why"> Changed, and no longer cited.</span>}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}
