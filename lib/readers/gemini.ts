import { modelSchema, retryPrompt, SYSTEM_PROMPT, userPrompt } from "../prompt";
import { z } from "zod";
import { findingsSchema, RECHECK_PROMPT, recheckPrompt } from "../recheck";
import { parseFacts, RateLimitError, type ModelCall, type Reader } from "./types";

const MODEL = "gemini-3.8-flash";

export interface GeminiOptions {
  model?: string;
  /** 3.8 Flash doesn't support "minimal"; the Flash Lite models do. */
  thinking?: "minimal" | "low";
  onCall?: (call: ModelCall) => void;
}

/** Daily quotas reset at midnight Pacific. */
export function nextPacificMidnight(now: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return now + (86_400 - get("hour") * 3600 - get("minute") * 60 - get("second")) * 1000;
}

interface ErrorBody {
  error?: { details?: { retryDelay?: string; violations?: { quotaId?: string }[] }[] };
}

export function geminiRateLimit(body: string, now: number): RateLimitError {
  let details: NonNullable<ErrorBody["error"]>["details"] = [];
  try {
    details = (JSON.parse(body) as ErrorBody).error?.details ?? [];
  } catch {
    // Not JSON; treat it as a per-minute limit.
  }
  if (details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")))) {
    return new RateLimitError("Gemini daily limit", nextPacificMidnight(now));
  }
  const delay = Number.parseFloat(details.find((d) => d.retryDelay)?.retryDelay ?? "");
  return new RateLimitError("Gemini per-minute limit", now + (Number.isFinite(delay) ? delay : 60) * 1000);
}

export function geminiReader(apiKey: string, options: GeminiOptions = {}): Reader {
  const { model = MODEL, thinking = "low", onCall } = options;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const ask = async <T>(system: string, text: string, schema: Record<string, unknown>, parse: (text: string) => T, signal: AbortSignal): Promise<T> => {
    const start = Date.now();
    const call: ModelCall = { ms: 0, input: 0, output: 0, cost: 0, providers: ["google"] };
    try {
      const response = await fetch(url, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: schema,
            thinkingConfig: { thinkingLevel: thinking },
          },
        }),
      });
      if (response.status === 429) throw geminiRateLimit(await response.text(), Date.now());
      if (!response.ok) throw new Error(`Gemini HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
      const body = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      };
      const used = body.usageMetadata;
      call.input = used?.promptTokenCount ?? 0;
      call.output = (used?.candidatesTokenCount ?? 0) + (used?.thoughtsTokenCount ?? 0);
      const parts = body.candidates?.[0]?.content?.parts ?? [];
      return parse(parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""));
    } catch (error) {
      call.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
      throw error;
    } finally {
      call.ms = Date.now() - start;
      onCall?.(call);
    }
  };

  return {
    name: model,
    read: (request, signal, retry) =>
      ask(
        SYSTEM_PROMPT,
        retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request),
        modelSchema(request), (text) => parseFacts(request, text), signal,
      ),
    recheck: (request, gaps, signal) => {
      const shape = findingsSchema(gaps);
      const { $schema: _, ...schema } = z.toJSONSchema(shape) as Record<string, unknown>;
      return ask(RECHECK_PROMPT, recheckPrompt(request, gaps), schema, (text) => shape.parse(JSON.parse(text)).findings, signal);
    },
  };
}
