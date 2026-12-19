import { cleanFacts } from "./clean";
import { decide, type Verdict } from "./decide";
import { addFindings, findGaps } from "./recheck";
import { guardAnswer } from "./guard";
import { findQuoteProblems } from "./quotes";
import { gatewayReader } from "./readers/gateway";
import { geminiReader } from "./readers/gemini";
import { readWithRules } from "./readers/rules";
import { RateLimitError, type Reader } from "./readers/types";
import type { CaseAnswer, CaseRequest, Facts } from "./schema";

export const TOTAL_MS = 25_000;
export const BACKUP_AFTER_MS = 12_000;
/** Don't start another model call with less time than this left. */
const MIN_CALL_MS = 5_000;
/** The second check for missing records gets at most this long, then the first reading stands. */
export const RECHECK_MS = 6_000;

export interface PipelineResult extends CaseAnswer {
  reader: string;
  trace: string[];
}

interface Reading {
  facts: Facts;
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
  return { facts, verdict, notes, flagged };
}

/**
 * Answers cases with the first reader, using the others as backups. Limits are
 * remembered per answerer, so each server instance learns them by itself.
 */
export function createAnswerer(readers: Reader[], totalMs = TOTAL_MS, backupAfterMs = BACKUP_AFTER_MS) {
  const blockedUntil = new Map<string, number>();

  return async function answerCase(request: CaseRequest): Promise<PipelineResult> {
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

    /** Before calling a record missing, ask only about that requirement. Any failure keeps the first reading. */
    const lookAgain = async (attempt: Attempt) => {
      const first = attempt.reading!;
      const gaps = attempt.reader.recheck ? findGaps(first.verdict.open, first.facts, request) : null;
      if (!gaps) return;
      const stop = new AbortController();
      try {
        const asked = attempt.reader.recheck!(request, gaps, AbortSignal.any([abort.signal, stop.signal]));
        const findings = await Promise.race([asked, sleep(RECHECK_MS)]);
        const facts = findings && addFindings(first.facts, gaps, findings);
        if (facts) {
          attempt.reading = toReading(facts, request);
          attempt.reading.notes.push(`A second check found ${facts.records.slice(first.facts.records.length).map((r) => `${r.doc} (${r.field})`).join(", ")}.`);
        } else {
          first.notes.push(findings ? "A second check found no record for the open requirements." : "The second check took too long.");
        }
      } catch {
        first.notes.push("The second check failed, so the first reading stands.");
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
    const blocked = (reader: Reader) => (blockedUntil.get(reader.name) ?? 0) > Date.now();

    try {
      // Try each reader in turn. Move on when one fails, or is silent for 12 seconds.
      for (const reader of readers) {
        if (blocked(reader)) {
          log.push(`${reader.name}: skipped until its limit resets.`);
          continue;
        }
        const attempt = begin(reader);
        await Promise.race([attempt.finished, sleep(backupAfterMs), timeUp]);
        // With a clean reading in hand, only the short second check is left to wait for.
        if (attempt.reading && (attempt.done || attempt.reading.flagged.length === 0)) break;
      }
      // An earlier reader is preferred, so give it until the deadline.
      for (const attempt of [...attempts]) {
        await Promise.race([attempt.finished, timeUp]);
        if (attempt.reading) break;
      }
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
        const { verdict, notes, flagged } = best.reading!;
        return {
          ...guardAnswer(request, verdict),
          reader: best.reader.name,
          trace: [...log, ...flagged, ...notes, ...verdict.trace],
        };
      }
      const verdict = decide(readWithRules(request));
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

/** GPT-OSS is the main model and Gemini the backup. MAIN_MODEL=gemini swaps them. */
export function readersFromEnv(env: Record<string, string | undefined> = process.env): Reader[] {
  const gatewayKey = env.AI_GATEWAY_API_KEY || env.VERCEL_AI_GATEWAY_API_KEY;
  const gemini = env.GEMINI_API_KEY ? [geminiReader(env.GEMINI_API_KEY)] : [];
  const gateway = gatewayKey ? [gatewayReader(gatewayKey)] : [];
  return env.MAIN_MODEL === "gemini" ? [...gemini, ...gateway] : [...gateway, ...gemini];
}
