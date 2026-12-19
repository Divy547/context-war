import { cleanFacts } from "./clean";
import { decide, type Verdict } from "./decide";
import { combineFacts } from "./merge";
import { addFindings, findByCode, findGaps, missedRules, readRulesByCode } from "./recheck";
import { guardAnswer } from "./guard";
import { findQuoteProblems } from "./quotes";
import { gatewayReader } from "./readers/gateway";
import { geminiReader } from "./readers/gemini";
import { readWithRules } from "./readers/rules";
import { RateLimitError, type Reader } from "./readers/types";
import type { CaseAnswer, CaseRequest, Facts } from "./schema";

/** The limit is 25 s. This leaves room for the network and for timers that fire late. */
export const TOTAL_MS = 23_000;
export const BACKUP_AFTER_MS = 12_000;
/** Don't start another model call with less time than this left. */
const MIN_CALL_MS = 5_000;
/** The models get at most this long for one second check, then plain code does it. */
export const RECHECK_MS = 12_000;
/** A model silent for this long in a second check gets company from the next one. */
export const RECHECK_NEXT_MS = 3_000;
/** Kept free before the time limit, so the check by plain code always fits. */
const CODE_CHECK_MS = 500;

export interface PipelineResult extends CaseAnswer {
  reader: string;
  trace: string[];
}

interface Reading {
  facts: Facts;
  cleaned: Facts;
  verdict: Verdict;
  notes: string[];
  flagged: string[];
}

interface Attempt {
  reader: Reader;
  /** Best reading so far; usable at the deadline even if the quote retry is still running. */
  reading?: Reading;
  done: boolean;
  finished: Promise<void>;
}

function toReading(facts: Facts, request: CaseRequest): Reading {
  const { facts: cleaned, notes } = cleanFacts(facts, request);
  const verdict = decide(cleaned);
  if (!verdict) throw new Error("No policy for this drive was found.");
  const flagged = findQuoteProblems(facts, request.documents).map(
    (p) =>
      `${p.doc}: the quote ${JSON.stringify(p.quote)} doesn't match the record` +
      (p.numberInRecord === null ? "." : `; its number ${p.numberInRecord ? "is" : "is not"} in the record.`),
  );
  return { facts, cleaned, verdict, notes, flagged };
}

/**
 * Answers cases with the first reader, using the others as backups. Limits are
 * remembered per answerer, so each server instance learns them by itself.
 * With `crossCheck`, a different model does the second check where possible.
 */
export function createAnswerer(readers: Reader[], totalMs = TOTAL_MS, backupAfterMs = BACKUP_AFTER_MS, crossCheck = false) {
  const blockedUntil = new Map<string, number>();

  /** `onProof` gets the facts and verdict behind the answer, for the proof view. */
  return async function answerCase(request: CaseRequest, onProof?: (facts: Facts, verdict: Verdict) => void): Promise<PipelineResult> {
    const start = Date.now();
    const deadline = start + totalMs;
    const abort = new AbortController();
    const log: string[] = [];
    const attempts: Attempt[] = [];
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        timers.add(setTimeout(resolve, Math.max(0, ms)));
      });
    const timeUp = sleep(totalMs);

    const blocked = (reader: Reader) => (blockedUntil.get(reader.name) ?? 0) > Date.now();

    const result = ({ reader, reading }: Attempt): PipelineResult => {
      const { verdict, notes, flagged } = reading!;
      return { ...guardAnswer(request, verdict), reader: reader.name, trace: [...log, ...flagged, ...notes, ...verdict.trace] };
    };

    /**
     * Asks about records the first reading ignored. When one model is limited, failing or silent, the
     * next is asked. If none can answer, plain code reads those records, so a check that
     * couldn't run never passes for one that found nothing.
     */
    const lookAgain = async (attempt: Attempt) => {
      const { reader } = attempt;
      if (!reader.recheck) return;
      const others = readers.filter((r) => r !== reader);
      const order = (crossCheck ? [...others, reader] : [reader, ...others]).filter((r) => r.recheck);

      const ask = async <T>(call: (r: Reader, signal: AbortSignal) => Promise<T>): Promise<T | null> => {
        const stop = new AbortController();
        const signal = AbortSignal.any([abort.signal, stop.signal]);
        const until = Math.min(Date.now() + RECHECK_MS, deadline - CODE_CHECK_MS);
        const late = sleep(until - Date.now()).then(() => null);
        let found: { value: T } | null = null;
        let answered = () => {};
        const answer = new Promise<void>((resolve) => { answered = resolve; });
        const start = (r: Reader) => call(r, signal).then(
          (value) => { found ??= { value }; answered(); },
          (error: unknown) => {
            if (!signal.aborted && error instanceof RateLimitError) blockedUntil.set(r.name, error.until);
          },
        );
        const started: Promise<void>[] = [];
        try {
          for (const r of order) {
            if (blocked(r)) continue;
            started.push(start(r));
            // A silent model keeps running while the next one is asked. The first answer is used.
            await Promise.race([started.at(-1), answer, sleep(RECHECK_NEXT_MS), late]);
            if (found || Date.now() >= until) break;
          }
          await Promise.race([answer, Promise.all(started), late]);
          // Every model failed: if a limit ends soon enough, wait for it.
          const next = order.filter(blocked).sort((x, y) => blockedUntil.get(x.name)! - blockedUntil.get(y.name)!)[0];
          if (!found && next && blockedUntil.get(next.name)! + RECHECK_NEXT_MS <= until) {
            await sleep(blockedUntil.get(next.name)! - Date.now());
            await Promise.race([start(next), late]);
          }
          return (found as { value: T } | null)?.value ?? null;
        } finally {
          stop.abort();
        }
      };
      const note = (text: string) => attempt.reading!.notes.push(text);

      const rules = missedRules(attempt.reading!.facts, request);
      if (rules.length > 0) {
        const { facts } = attempt.reading!;
        const final = new Set(facts.policies.filter((p) => p.is_target && p.status === "final").map((p) => p.doc));
        const part = { ...request, documents: request.documents.filter((d) => final.has(d.id) || rules.includes(d)) };
        const more = await ask((r, signal) => r.read(part, signal));
        attempt.reading = toReading(combineFacts(facts, more ?? readRulesByCode(part, rules), request), request);
        if (!more) note(`No model could read ${rules.map((d) => d.id).join(", ")} again, so plain code read it.`);
      }
      const { facts, cleaned, verdict } = attempt.reading!;
      const gaps = findGaps(verdict.conditions, verdict.open, cleaned, request);
      if (!gaps) return;
      const findings = await ask((r, signal) => r.recheck!(request, gaps, signal));
      const more = addFindings(facts, cleaned, verdict.open, gaps, findings ?? findByCode(gaps, request));
      if (more.added.length > 0) attempt.reading = toReading(more.facts, request);
      if (!findings) note("No model could run the second check, so plain code did.");
      note(more.added.length > 0 ? `The second check found ${more.added.join(", ")}.` : "The second check found nothing new.");
    };

    const begin = (reader: Reader): Attempt => {
      const attempt: Attempt = { reader, done: false, finished: Promise.resolve() };
      const failed = (error: unknown) => {
        if (abort.signal.aborted) return;
        if (error instanceof RateLimitError) blockedUntil.set(reader.name, error.until);
        const message = error instanceof Error ? error.message : String(error);
        log.push(`${reader.name}: ${message.slice(0, 200)}`);
      };
      const work = async () => {
        const facts = await reader.read(request, abort.signal);
        const problems = findQuoteProblems(facts, request.documents);
        attempt.reading = toReading(facts, request);
        if (problems.length > 0) {
          // A failed retry keeps the first reading, which still needs the second check.
          const second = await reader.read(request, abort.signal, { previous: facts, problems })
            .then((again) => toReading(again, request)).catch(failed);
          if (second && second.flagged.length <= attempt.reading.flagged.length) attempt.reading = second;
        }
        await lookAgain(attempt);
      };
      attempt.finished = work()
        .catch(failed)
        .finally(() => {
          attempt.done = true;
        });
      attempts.push(attempt);
      return attempt;
    };
    /** Resolves when any model has a complete reading, and never if none does. */
    const complete = () => new Promise<void>((resolve) => {
      for (const a of attempts) void a.finished.then(() => { if (a.reading) resolve(); });
    });

    try {
      // Try each reader in turn. Move on when one fails, or is silent for 12 seconds.
      for (const reader of readers) {
        if (attempts.some((a) => a.reader === reader)) continue;
        if (blocked(reader)) {
          log.push(`${reader.name}: skipped until its limit resets.`);
          continue;
        }
        const attempt = begin(reader);
        await Promise.race([attempt.finished, complete(), sleep(backupAfterMs), timeUp]);
        // With a clean reading in hand, only the short second check is left to wait for.
        if (attempts.some((a) => a.reading && (a.done || a.reading.flagged.length === 0))) break;
      }
      // Whichever model finishes first answers the case.
      await Promise.race([complete(), Promise.all(attempts.map((a) => a.finished)), timeUp]);
      // Every reader failed: if one is only rate limited for a moment, wait and retry.
      while (!attempts.some((a) => a.reading)) {
        const next = readers
          .filter((r) => blockedUntil.has(r.name))
          .sort((a, b) => blockedUntil.get(a.name)! - blockedUntil.get(b.name)!)[0];
        if (!next) break;
        const wait = Math.max(500, blockedUntil.get(next.name)! - Date.now());
        if (Date.now() + wait + MIN_CALL_MS > deadline) break;
        await sleep(wait);
        blockedUntil.delete(next.name);
        await Promise.race([begin(next).finished, timeUp]);
      }

      for (const a of attempts.filter((x) => !x.done)) log.push(`${a.reader.name}: no complete answer in time.`);

      // Finished readings first, then clean ones, then the preferred reader.
      const order = (a: Attempt) =>
        (a.done ? 0 : a.reading!.flagged.length > 0 ? 2 : 0) * readers.length + readers.indexOf(a.reader);
      const best = attempts.filter((a) => a.reading).sort((a, b) => order(a) - order(b))[0];
      if (best) {
        onProof?.(best.reading!.cleaned, best.reading!.verdict);
        return result(best);
      }
      const facts = readWithRules(request);
      const verdict = decide(facts);
      if (verdict) onProof?.(facts, verdict);
      return {
        ...guardAnswer(request, verdict),
        reader: "rules",
        trace: [...log, ...(verdict?.trace ?? ["No policy for this drive was found."])],
      };
    } catch (error) {
      console.error("Pipeline failed", error);
      return { ...guardAnswer(request, null), reader: "none", trace: [...log, "Reading the records failed."] };
    } finally {
      abort.abort();
      for (const timer of timers) clearTimeout(timer);
    }
  };
}

/** Flash Lite normally answers within 6 seconds, so its backup starts soon after that. */
const LITE_BACKUP_AFTER_MS = 7_000;

/** Main model first. Gemini 3.8 Flash is last because its free limit is only 20 calls a day. */
export function readersFromEnv(env: Record<string, string | undefined> = process.env): Reader[] {
  const gatewayKey = env.AI_GATEWAY_API_KEY || env.VERCEL_AI_GATEWAY_API_KEY;
  const key = env.GEMINI_API_KEY;
  return [
    ...(key ? ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"].map((model) => geminiReader(key, { model, thinking: "minimal" })) : []),
    ...(gatewayKey ? [gatewayReader(gatewayKey)] : []),
    ...(key ? [geminiReader(key)] : []),
  ];
}

/** Visitors' own cases use GPT-OSS only, so they can't use up Gemini's quota for judging. */
export const demoAnswerer = () => createAnswerer(readersFromEnv({ ...process.env, GEMINI_API_KEY: undefined }));

/** The judged setup: the next model does the second check, which spreads calls over two limits. */
export const judgedAnswerer = () => createAnswerer(readersFromEnv(), TOTAL_MS, LITE_BACKUP_AFTER_MS, true);
