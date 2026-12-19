import { cleanFacts } from "./clean";
import { decide, type Verdict } from "./decide";
import { combineFacts } from "./merge";
import { addFindings, findGaps, missedRules } from "./recheck";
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
/** The second check for skipped records gets at most this long, then the first reading stands. */
export const RECHECK_MS = 6_000;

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

    /** Ask again about records the first reading ignored. Any failure keeps the first reading. */
    const lookAgain = async (attempt: Attempt) => {
      const { reader } = attempt;
      if (!reader.recheck) return;
      /** If the model that read the case is limited or failing, any other one can do this. */
      const ask = async <T>(call: (r: Reader) => Promise<T>): Promise<T> => {
        const own = reader;
        let failure: unknown = new Error("no model is free");
        const others = readers.filter((x) => x !== own);
        for (const r of crossCheck ? [...others, own] : [own, ...others]) {
          if (blocked(r) || !r.recheck) continue;
          try {
            return await call(r);
          } catch (error) {
            if (signal.aborted) throw error;
            if (error instanceof RateLimitError) blockedUntil.set(r.name, error.until);
            failure = error;
          }
        }
        throw failure;
      };
      const stop = new AbortController();
      const signal = AbortSignal.any([abort.signal, stop.signal]);
      const late = sleep(RECHECK_MS);
      try {
        const rules = missedRules(attempt.reading!.facts, request);
        if (rules.length > 0) {
          const { facts } = attempt.reading!;
          const final = new Set(facts.policies.filter((p) => p.is_target && p.status === "final").map((p) => p.doc));
          const documents = request.documents.filter((d) => final.has(d.id) || rules.includes(d));
          const more = await Promise.race([ask((r) => r.read({ ...request, documents }, signal)), late]);
          if (!more) throw new Error("too slow");
          attempt.reading = toReading(combineFacts(facts, more, request), request);
        }
        const { facts, cleaned, verdict } = attempt.reading!;
        const gaps = findGaps(verdict.conditions, verdict.open, cleaned, request);
        if (!gaps) return;
        const findings = await Promise.race([ask((r) => r.recheck!(request, gaps, signal)), late]);
        if (!findings) throw new Error("too slow");
        const more = addFindings(facts, cleaned, verdict.open, gaps, findings);
        if (more.added.length > 0) attempt.reading = toReading(more.facts, request);
        attempt.reading!.notes.push(more.added.length > 0 ? `A second check found ${more.added.join(", ")}.` : "A second check found nothing new.");
      } catch {
        attempt.reading!.notes.push("The second check failed, so the first reading stands.");
      } finally {
        stop.abort();
      }
    };

    const begin = (reader: Reader): Attempt => {
      const attempt: Attempt = { reader, done: false, finished: Promise.resolve() };
      const work = async () => {
        const facts = await reader.read(request, abort.signal);
        const problems = findQuoteProblems(facts, request.documents);
        attempt.reading = toReading(facts, request);
        if (problems.length > 0) {
          const again = await reader.read(request, abort.signal, { previous: facts, problems });
          const second = toReading(again, request);
          if (second.flagged.length <= attempt.reading.flagged.length) attempt.reading = second;
        }
        await lookAgain(attempt);
      };
      attempt.finished = work()
        .catch((error: unknown) => {
          if (abort.signal.aborted) return;
          if (error instanceof RateLimitError) blockedUntil.set(reader.name, error.until);
          const message = error instanceof Error ? error.message : String(error);
          log.push(`${reader.name}: ${message.slice(0, 200)}`);
        })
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
