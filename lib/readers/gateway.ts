import { modelSchema, retryPrompt, shapeText, SYSTEM_PROMPT, userPrompt } from "../prompt";
import { z } from "zod";
import { findingsSchema, RECHECK_PROMPT, recheckPrompt } from "../recheck";
import { parseFacts, RateLimitError, type Reader, type Usage } from "./types";

const MODEL = "openai/gpt-oss-120b";
const URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const DEFAULT_WAIT_MS = 3_000;
/** The gateway can ask for a minute, longer than a request may take. Try again sooner than that. */
const MAX_WAIT_MS = 4_000;

/** Fastest first. The gateway can still fall back to providers that aren't listed. */
export const PROVIDER_ORDER = ["groq", "nebius", "baseten"];
export const PROVIDER_TIMEOUT_MS = 7_000;
/** The second check reads a few records, so a provider that takes longer is stuck. */
export const RECHECK_TIMEOUT_MS = 3_000;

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

interface Prompt<T> {
  system: string;
  content: string;
  schema: Record<string, unknown>;
  parse: (content: string | null | undefined) => T;
}

/**
 * The gateway's own provider timeouts only work with our own provider keys, so
 * a slow provider is skipped here: abort, then ask again starting from the next.
 */
export function gatewayClient(apiKey: string, options: GatewayOptions = {}) {
  const { order = PROVIDER_ORDER, timeoutMs = PROVIDER_TIMEOUT_MS, onCall } = options;
  return async function ask<T>({ system, content, schema, parse }: Prompt<T>, signal: AbortSignal): Promise<T> {
    const send = async (providers: string[], limited: boolean) => {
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
              json_schema: { name: "result", strict: true, schema },
            },
            ...(providers.length > 0 && { providerOptions: { gateway: { order: providers } } }),
          }),
        });
        if (response.status === 429) {
          const seconds = Number.parseFloat(response.headers.get("retry-after") ?? "");
          const wait = Number.isFinite(seconds) ? Math.min(seconds * 1000, MAX_WAIT_MS) : DEFAULT_WAIT_MS;
          throw new RateLimitError(`Gateway limit (asked for ${Number.isFinite(seconds) ? `${seconds}s` : "no wait"})`, Date.now() + wait);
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
        return parse(message?.content);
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
        return await send(order.slice(i), true);
      } catch (error) {
        if (signal.aborted || error instanceof RateLimitError) throw error;
      }
    }
    return send(order.slice(-1), false);
  };
}

export function gatewayReader(apiKey: string, options: GatewayOptions = {}): Reader {
  const ask = gatewayClient(apiKey, options);
  const askAgain = gatewayClient(apiKey, { ...options, timeoutMs: RECHECK_TIMEOUT_MS });
  return {
    name: MODEL,
    read: (request, signal, retry) =>
      ask({
        system: options.shape === false ? SYSTEM_PROMPT : `${SYSTEM_PROMPT}\n\n${shapeText(request)}`,
        content: retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request),
        schema: modelSchema(request),
        parse: (content) => parseFacts(request, content),
      }, signal),
    recheck: (request, gaps, signal) => {
      const shape = findingsSchema(gaps);
      const { $schema: _, ...schema } = z.toJSONSchema(shape) as Record<string, unknown>;
      return askAgain({
        system: RECHECK_PROMPT, content: recheckPrompt(request, gaps), schema,
        parse: (content) => shape.parse(JSON.parse(content ?? "")).findings,
      }, signal);
    },
  };
}
