import { modelSchema, retryPrompt, SYSTEM_PROMPT, userPrompt } from "../prompt";
import { parseFacts, RateLimitError, type Reader, type Usage } from "./types";

const MODEL = "openai/gpt-oss-120b";
const URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const DEFAULT_WAIT_MS = 3_000;

export function gatewayReader(apiKey: string, onUsage?: (usage: Usage) => void): Reader {
  return {
    name: MODEL,
    async read(request, signal, retry) {
      const content = retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request);
      const response = await fetch(URL, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: MODEL,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content }],
          reasoning: { effort: "low" },
          response_format: {
            type: "json_schema",
            json_schema: { name: "facts", strict: true, schema: modelSchema(request) },
          },
        }),
      });
      if (response.status === 429) {
        const seconds = Number.parseFloat(response.headers.get("retry-after") ?? "");
        throw new RateLimitError("Gateway limit", Date.now() + (Number.isFinite(seconds) ? seconds * 1000 : DEFAULT_WAIT_MS));
      }
      if (!response.ok) throw new Error(`Gateway HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
      const body = (await response.json()) as {
        choices?: { message?: { content?: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      onUsage?.({ input: body.usage?.prompt_tokens ?? 0, output: body.usage?.completion_tokens ?? 0 });
      return parseFacts(request, body.choices?.[0]?.message?.content);
    },
  };
}
