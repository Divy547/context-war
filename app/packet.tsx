"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { Proof, ProofRecord } from "@/lib/proof";
import type { Words } from "./flip";
import { marksFor, VERDICT } from "./proof-view";
import { RecordText, type Change } from "./text";
import { REPLACED_CLAUSE } from "./words";

/** The order in which wrong records fade out, and what is said about each group. */
const GROUPS: { label: string; has: ProofRecord["group"][] }[] = [
  { label: "About someone else", has: ["student"] },
  { label: "Another company", has: ["drive"] },
  { label: "Not official", has: ["unofficial"] },
  { label: "Not needed", has: ["unneeded", "unrelated", "replaced"] },
];
const SWEEP = GROUPS.length + 1;
const DONE = SWEEP + 1;
/** When each step begins, in ms. Step 0 is the untouched packet. */
const STARTS = [450, 1100, 1750, 2400, 3100, 3900];

/**
 * The main case as a packet of slips. It is served already solved, so nothing has to be
 * pressed to read the answer. "Find the proof" plays the hunt again from the start.
 */
export function Packet({ change, before, after, words }: { change: Change; before: Proof; after: Proof; words: Words }) {
  const [changed, setChanged] = useState(false);
  const [step, setStep] = useState(DONE);
  const [played, setPlayed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const packet = useRef<HTMLUListElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const proof = changed ? after : before;
  const done = step === DONE;

  // The packet can be taller than the screen, so bring the cited slips up under the answer, which stays in view, as they are highlighted.
  useEffect(() => {
    const cited = step === SWEEP ? packet.current?.querySelectorAll(".cited") : null;
    cited?.[cited.length - 1]?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const stop = () => { for (const t of timers.current) clearTimeout(t); timers.current = []; };
  useEffect(() => stop, []);

  function finish() {
    stop();
    setStep(DONE);
  }
  function play() {
    stop();
    setOpen(null);
    setPlayed(true);
    setStep(0);
    timers.current = STARTS.map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    stage.current?.scrollIntoView({ block: "start" });
  }

  function toggle() {
    finish();
    setChanged(!changed);
    if (head.current!.getBoundingClientRect().top < 0) stage.current?.scrollIntoView({ block: "start" });
  }

  const marks = (id: string) => [...marksFor(proof, id), ...(id === REPLACED_CLAUSE.doc ? [REPLACED_CLAUSE.text] : [])];
  const look = (group: ProofRecord["group"]) => {
    if (group === "cited") return step >= SWEEP ? "cited lit" : "cited";
    return GROUPS.findIndex((g) => g.has.includes(group)) < step ? "out" : "";
  };

  return (
    <div ref={stage} className={`stage${played ? " played" : ""}${done ? "" : " running"}`}>
      <div ref={head} className="head">
        <h2 id="solved">{proof.question}</h2>
        <div className="answer" aria-live="polite">
          {done
            ? <p className="verdict">{VERDICT[proof.decision]}</p>
            : <p className="label">{GROUPS[step - 1]?.label ?? (step === SWEEP ? "The proof" : `${proof.records.length} records`)}</p>}
        </div>
        <p className="because">{changed ? <RecordText text={words.after} marks={[]} change={change} /> : words.before}</p>
      </div>
      <div className="controls">
        <button type="button" onClick={done ? play : finish}>{done ? (played ? "Replay" : "Find the proof") : "Skip"}</button>
        <button type="button" onClick={toggle}>{changed ? "Change it back" : words.button}</button>
      </div>
      <ul ref={packet} className="packet">
        {proof.records.map((r) => {
          const text = <RecordText text={r.text} marks={marks(r.id)} change={changed && r.id === change.doc ? change : undefined} />;
          return (
            <Fragment key={r.id}>
              <li>
                <button type="button" className={`slip ${look(r.group)}`} aria-expanded={open === r.id} onClick={() => { finish(); setOpen(open === r.id ? null : r.id); }}>
                  <code>{r.id}</code>
                  <span className="text">{text}</span>
                </button>
              </li>
              {open === r.id && (
                <li className="opened">
                  <p>{text}</p>
                  <p className="why">{r.group === "cited" ? `Cited. ${r.reason}` : `Not cited. ${r.reason}`}</p>
                </li>
              )}
            </Fragment>
          );
        })}
      </ul>
      <p className="why">Press any slip to read it in full and see why it was cited or left out. Both answers are saved from real runs on 20 Dec 2026.</p>
    </div>
  );
}
