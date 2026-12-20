"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Proof, ProofRecord } from "@/lib/proof";
import type { Words } from "./flip";
import { marksFor, VERDICT } from "./proof-view";
import { RecordText, type Change } from "./text";
import { REPLACED_CLAUSE } from "./words";

/** The order in which wrong records leave, and what is said about each group. */
const GROUPS: { label: string; has: ProofRecord["group"][] }[] = [
  { label: "About someone else", has: ["student"] },
  { label: "Another company", has: ["drive"] },
  { label: "Not official", has: ["unofficial"] },
  { label: "Not needed", has: ["unneeded", "unrelated", "replaced"] },
];
/** Steps of the hunt: 0 is the whole packet, then two per group (its label, then its records leave), then the proof grows, then one per highlight. */
const GROW = GROUPS.length * 2 + 1;
const DONE = 99;
const GROUPS_AT = 1000;
const GROUP_MS = 1200;
/** Time to read a label before its records leave. */
const READ_MS = 500;
const GROW_AT = GROUPS_AT + GROUPS.length * GROUP_MS;
const MARK_AT = GROW_AT + 800;
const MARK_MS = 400;
/** A breath between the last highlight and the verdict. */
const PAUSE_MS = 350;
/** Steps of a changed fact: the record, then the citations, then the verdict. */
const CHANGED = 3;

const MOVE: KeyframeAnimationOptions = { duration: 460, easing: "cubic-bezier(0.3, 0, 0.15, 1)", fill: "backwards" };
/** The last slips come to rest more slowly. */
const SETTLE: KeyframeAnimationOptions = { ...MOVE, duration: 720 };
const LEAVE: KeyframeAnimationOptions = { duration: 240, easing: "ease-in-out", fill: "both" };

interface Spot { x: number; y: number; w: number; h: number }
interface Snapshot { spots: Map<string, Spot>; font: number; height: number }

/** Counts down to the number of records left. */
function Counter({ left }: { left: number }) {
  const node = useRef<HTMLParagraphElement>(null);
  const shown = useRef(left);
  useEffect(() => {
    const from = shown.current, start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const part = Math.min(1, Math.max(0, (now - start) / 400));
      shown.current = Math.round(from + (left - from) * part);
      if (node.current) node.current.textContent = `${shown.current} records`;
      if (part < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [left]);
  return <p ref={node} className="count" aria-hidden="true">{shown.current} records</p>;
}

/**
 * The main case as a packet of slips. It is served already solved, so nothing has to be
 * pressed to read the answer. "Find the proof" plays the hunt from the start and ends
 * with only the cited slips, large, under the verdict.
 */
export function Packet({ change, before, after, words }: { change: Change; before: Proof; after: Proof; words: Words }) {
  const [view, setView] = useState<"all" | "proof">("all");
  const [step, setStep] = useState(DONE);
  const [changed, setChanged] = useState(false);
  const [changeStep, setChangeStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [calm, setCalm] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const packet = useRef<HTMLUListElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const moving = useRef<{ animation: Animation; reset: () => void }[]>([]);
  const last = useRef<Snapshot | null>(null);

  const running = step !== DONE;
  const large = view === "proof" && (!running || step >= GROW);
  const proof = changeStep >= 2 ? after : before;
  const answered = changeStep >= CHANGED ? after : before;
  const sourceOf = (id: string) => (id === change.doc && changeStep >= 1 ? after : proof);
  const groupOf = (r: ProofRecord) => GROUPS.findIndex((g) => g.has.includes(r.group));
  const gone = (r: ProofRecord) =>
    running ? r.group !== "cited" && step >= groupOf(r) * 2 + 2 : view === "proof" && r.group !== "cited";
  const left = proof.records.filter((r) => !gone(r)).length;
  const cited = proof.records.filter((r) => r.group === "cited").map((r) => r.id);

  const slips = () => [...(packet.current?.querySelectorAll<HTMLElement>("li[data-id]") ?? [])];
  const fontSize = () => parseFloat(getComputedStyle(packet.current!.querySelector(".slip")!).fontSize);

  /** Remembers where every slip is, so the next change can be animated from there. */
  function snapshot() {
    const spots = new Map(slips().filter((li) => li.offsetWidth > 0).map((li) => [li.dataset.id!, { x: li.offsetLeft, y: li.offsetTop, w: li.offsetWidth, h: li.offsetHeight }]));
    last.current = { spots, font: fontSize(), height: stage.current!.offsetHeight };
  }

  /** After a change, starts each slip from its old place and lets it travel to the new one. */
  useLayoutEffect(() => {
    const was = last.current;
    last.current = null;
    if (!was) return;
    const animate = (node: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, reset = () => {}) => {
      const animation = node.animate(frames, options);
      const entry = { animation, reset };
      moving.current.push(entry);
      animation.onfinish = () => { moving.current = moving.current.filter((m) => m !== entry); animation.cancel(); reset(); };
    };
    const scale = was.font / fontSize();
    const now = slips().map((li) => ({ li, from: was.spots.get(li.dataset.id!), x: li.offsetLeft, y: li.offsetTop, shown: li.offsetWidth > 0 }));
    const height = stage.current!.offsetHeight;
    // Wrong slips go first, and the rest close up once there is room.
    const wait = now.some((s) => s.from && !s.shown) ? 150 : 0;
    const move = { ...(scale === 1 ? MOVE : SETTLE), delay: wait };
    let leaving = 0;
    for (const { li, from, x, y, shown } of now) {
      if (from && shown) {
        if (from.x === x && from.y === y && scale === 1) continue;
        animate(li, [{ transform: `translate(${from.x - x}px, ${from.y - y}px) scale(${scale})` }, { transform: "none" }], move);
      } else if (from) {
        li.style.cssText = `display:flex;position:absolute;left:${from.x}px;top:${from.y}px;width:${from.w}px;height:${from.h}px;`;
        animate(li, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.82)" }], { ...LEAVE, delay: Math.min(leaving++ * 8, 80) }, () => { li.style.cssText = ""; });
      } else if (shown) {
        const start = view === "proof" ? "translateX(3.5rem)" : "scale(0.9)";
        animate(li, [{ opacity: 0, transform: start }, { opacity: 1, transform: "none" }], { ...MOVE, delay: view === "proof" ? 0 : 120 });
      }
    }
    // The page below follows, instead of jumping.
    const shift = was.height - height;
    const below = [...stage.current!.querySelectorAll<HTMLElement>(".show-all, .caption")];
    for (let next = stage.current!.closest("section")!.nextElementSibling; next; next = next.nextElementSibling) below.push(next as HTMLElement);
    if (shift !== 0) for (const node of below) if (node.getBoundingClientRect().top < innerHeight * 1.2) animate(node, [{ transform: `translateY(${shift}px)` }, { transform: "none" }], move);
  });

  const stop = () => {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
    for (const { animation, reset } of moving.current) { animation.onfinish = null; animation.cancel(); reset(); }
    moving.current = [];
  };
  useEffect(() => stop, []);

  const later = (ms: number, act: () => void) => timers.current.push(setTimeout(() => { snapshot(); act(); }, ms));
  /** Jumps to the end of whatever is playing. */
  function settle() {
    stop();
    setStep(DONE);
    setChangeStep(changed ? CHANGED : 0);
  }
  /** Brings the question, the verdict and the reason into view. */
  function toTop(quiet: boolean) {
    stage.current!.scrollIntoView({ block: "start", behavior: quiet ? "auto" : "smooth" });
  }
  function begin() {
    settle();
    setOpen(null);
    setTouched(true);
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCalm(quiet);
    return quiet;
  }

  function play() {
    const quiet = begin();
    setView("proof");
    toTop(quiet);
    if (quiet) return;
    fitPacket();
    setStep(0);
    GROUPS.forEach((_, i) => {
      later(GROUPS_AT + i * GROUP_MS, () => setStep(i * 2 + 1));
      later(GROUPS_AT + i * GROUP_MS + READ_MS, () => setStep(i * 2 + 2));
    });
    later(GROW_AT, () => setStep(GROW));
    cited.forEach((_, i) => later(MARK_AT + i * MARK_MS, () => setStep(GROW + 1 + i)));
    later(MARK_AT + cited.length * MARK_MS + PAUSE_MS, () => setStep(DONE));
  }

  /** Sizes the slips so that all 30 fit on the screen while the hunt plays. */
  function fitPacket() {
    const list = packet.current!;
    const columns = getComputedStyle(stage.current!).getPropertyValue("--columns");
    const rows = Math.ceil(before.records.length / Number(columns));
    const top = list.getBoundingClientRect().top - stage.current!.getBoundingClientRect().top;
    const line = parseFloat(getComputedStyle(stage.current!).getPropertyValue("--line-px"));
    const extra = parseFloat(getComputedStyle(stage.current!).getPropertyValue("--extra-px"));
    const row = Math.max(extra + 2 * line, Math.min(extra + 6 * line, (innerHeight - top - 24) / rows - 5));
    const lines = Math.floor((row - extra) / line);
    list.style.setProperty("--row", `${extra + lines * line}px`);
    list.style.setProperty("--lines", String(lines));
  }

  function showAll() {
    const quiet = begin();
    if (!quiet) snapshot();
    setView("all");
    // This button goes away, so hand the keyboard back to the first one.
    stage.current!.querySelector<HTMLElement>(".controls button")?.focus({ preventScroll: true });
    toTop(quiet);
  }

  function toggle() {
    const quiet = begin();
    const wait = view === "proof" ? 60 : 640;
    if (!quiet) snapshot();
    setView("proof");
    setChanged(!changed);
    const reason = stage.current!.querySelector(".because")!;
    if (stage.current!.getBoundingClientRect().top < 0 || reason.getBoundingClientRect().bottom > innerHeight) toTop(quiet);
    if (changed || quiet) return setChangeStep(changed ? 0 : CHANGED);
    later(wait, () => setChangeStep(1));
    later(wait + 1000, () => setChangeStep(2));
    later(wait + 2000, () => setChangeStep(CHANGED));
  }

  const marks = (id: string) => [...marksFor(sourceOf(id), id), ...(id === REPLACED_CLAUSE.doc ? [REPLACED_CLAUSE.text] : [])];
  const look = (r: ProofRecord) => {
    if (r.group !== "cited") return running && step !== groupOf(r) * 2 + 1 ? "" : "out";
    return !running || cited.indexOf(r.id) < step - GROW ? "cited lit" : "cited";
  };
  /** Cited only since the change. It joins at the free end of the row. */
  const isAdded = (id: string) => large && cited.includes(id) && !before.evidence.includes(id);
  const label = step >= GROW ? "The proof" : GROUPS[Math.ceil(step / 2) - 1]?.label;
  const isChanged = changeStep >= CHANGED;

  return (
    <div ref={stage} className={`stage${touched ? " touched" : ""}${running ? " running" : ""}`}>
      <h2 id="solved">{proof.question}</h2>
      <div className="controls">
        {running
          ? <button type="button" onClick={settle}>Skip</button>
          : (view === "all" || !calm) && <button type="button" onClick={play}>{view === "all" ? "Find the proof" : "Replay"}</button>}
        <button type="button" onClick={toggle}>{changed ? "Change it back" : words.button}</button>
      </div>
      <div aria-live="polite">
        <div className="answer">
          {running ? <Counter left={left} /> : <p key={answered.decision} className="verdict">{VERDICT[answered.decision]}</p>}
        </div>
        <p className="because">
          {running
            ? <span key={label} className="label">{label}</span>
            : isChanged ? <RecordText text={words.after} marks={[]} change={change} /> : words.before}
        </p>
      </div>
      <ul ref={packet} className={large ? "packet large" : "packet"}>
        {proof.records.map((r) => {
          const text = <RecordText record text={sourceOf(r.id).records.find((x) => x.id === r.id)!.text} marks={marks(r.id)} change={changeStep >= 1 && r.id === change.doc ? change : undefined} />;
          return (
            <Fragment key={r.id}>
              <li data-id={r.id} className={gone(r) ? "gone" : isAdded(r.id) ? "added" : undefined}>
                <button type="button" className={`slip ${look(r)}`} aria-expanded={open === r.id} onClick={() => { settle(); setOpen(open === r.id ? null : r.id); }}>
                  <code>{r.id}</code>
                  <span className="text">{text}</span>
                </button>
              </li>
              {open === r.id && !gone(r) && (
                <li className={isAdded(r.id) ? "opened added" : "opened"}>
                  <p>{text}</p>
                  <p className="why">{r.group === "cited" ? "Cited." : "Not cited."} {r.reason}</p>
                </li>
              )}
            </Fragment>
          );
        })}
      </ul>
      {large && <button type="button" className="show-all" onClick={showAll}>Show all {before.records.length}</button>}
      <p className="why caption">Press any slip to read it in full and see why it was cited or left out. Both answers are saved from real runs on 20 Dec 2026.</p>
    </div>
  );
}
