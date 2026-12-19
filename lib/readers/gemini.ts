import { modelSchema, retryPrompt, SYSTEM_PROMPT, userPrompt } from "../prompt";
import { parseFacts, RateLimitError, type Reader, type Usage } from "./types";

const MODEL = "gemini-3.8-flash";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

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

export function geminiReader(apiKey: string, onUsage?: (usage: Usage) => void): Reader {
  return {
    name: MODEL,
    async read(request, signal, retry) {
      const text = retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request);
      const response = await fetch(URL, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: modelSchema(request),
            thinkingConfig: { thinkingLevel: "low" },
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
      onUsage?.({
        input: used?.promptTokenCount ?? 0,
        output: (used?.candidatesTokenCount ?? 0) + (used?.thoughtsTokenCount ?? 0),
      });
      const parts = body.candidates?.[0]?.content?.parts ?? [];
      return parseFacts(request, parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""));
    },
  };
}
