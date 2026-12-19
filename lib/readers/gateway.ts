import { modelSchema, retryPrompt, shapeText, SYSTEM_PROMPT, userPrompt } from "../prompt";
import { parseFacts, RateLimitError, type Reader, type Usage } from "./types";

const MODEL = "openai/gpt-oss-120b";
const URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const DEFAULT_WAIT_MS = 3_000;

/** Fastest first. The gateway can still fall back to providers that aren't listed. */
export const PROVIDER_ORDER = ["groq", "nebius", "baseten"];
export const PROVIDER_TIMEOUT_MS = 7_000;

/** One HTTP request to the gateway, reported for the eval scripts. */
export interface GatewayCall extends Usage {
  ms: number;
  cost: number;
  /** Providers tried in order, with the reason if one failed. */
  providers: string[];
  error?: string;
}

export interface GatewayOptions {
  /** An empty list leaves the choice to the gateway. */
  order?: string[];
  timeoutMs?: number;
  /** Describe the output format in the prompt as well as in the schema. */
  shape?: boolean;
  onCall?: (call: GatewayCall) => void;
}

interface Body {
  choices?: {
    message?: {
      content?: string | null;
      provider_metadata?: {
        gateway?: {
          routing?: { modelAttempts?: { providerAttempts?: { provider: string; success: boolean; error?: string }[] }[] };
        };
      };
    };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

/**
 * The gateway's own provider timeouts only work with our own provider keys, so
 * a slow provider is skipped here: abort, then ask again starting from the next.
 */
export function gatewayReader(apiKey: string, options: GatewayOptions = {}): Reader {
  const { order = PROVIDER_ORDER, timeoutMs = PROVIDER_TIMEOUT_MS, shape = true, onCall } = options;
  return {
    name: MODEL,
    async read(request, signal, retry) {
      const content = retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request);
      const system = shape ? `${SYSTEM_PROMPT}\n\n${shapeText(request)}` : SYSTEM_PROMPT;

      const ask = async (providers: string[], limited: boolean) => {
        const start = Date.now();
        const call: GatewayCall = { ms: 0, input: 0, output: 0, cost: 0, providers: [] };
        try {
          const response = await fetch(URL, {
            method: "POST",
            signal: limited ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : signal,
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              model: MODEL,
              messages: [{ role: "system", content: system }, { role: "user", content }],
              reasoning: { effort: "low" },
              response_format: {
                type: "json_schema",
                json_schema: { name: "facts", strict: true, schema: modelSchema(request) },
              },
              ...(providers.length > 0 && { providerOptions: { gateway: { order: providers } } }),
            }),
          });
          if (response.status === 429) {
            const seconds = Number.parseFloat(response.headers.get("retry-after") ?? "");
            throw new RateLimitError("Gateway limit", Date.now() + (Number.isFinite(seconds) ? seconds * 1000 : DEFAULT_WAIT_MS));
          }
          if (!response.ok) throw new Error(`Gateway HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
          const body = (await response.json()) as Body;
          const message = body.choices?.[0]?.message;
          call.input = body.usage?.prompt_tokens ?? 0;
          call.output = body.usage?.completion_tokens ?? 0;
          call.cost = body.usage?.cost ?? 0;
          call.providers = (message?.provider_metadata?.gateway?.routing?.modelAttempts ?? [])
            .flatMap((m) => m.providerAttempts ?? [])
            .map((p) => (p.success ? p.provider : `${p.provider} failed: ${(p.error ?? "").slice(0, 160)}`));
          return parseFacts(request, message?.content);
        } catch (error) {
          call.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
          throw error;
        } finally {
          call.ms = Date.now() - start;
          onCall?.(call);
        }
      };

      // The last provider in the list gets all the time that is left.
      for (let i = 0; i < order.length - 1; i++) {
        try {
          return await ask(order.slice(i), true);
        } catch (error) {
          if (signal.aborted || error instanceof RateLimitError) throw error;
        }
      }
      return ask(order.slice(-1), false);
    },
  };
}
