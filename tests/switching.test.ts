import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnswerer, readersFromEnv } from "@/lib/pipeline";
import { modelSchema, shapeText } from "@/lib/prompt";
import { gatewayReader } from "@/lib/readers/gateway";
import { geminiRateLimit, geminiReader, nextPacificMidnight } from "@/lib/readers/gemini";
import { readWithRules } from "@/lib/readers/rules";
import { RateLimitError, type Reader } from "@/lib/readers/types";
import type { CaseRequest, Facts } from "@/lib/schema";
import sample from "./sample.json";

const request: CaseRequest = sample;
const good = () => readWithRules(request);
const badQuote = () => {
  const f = good();
  f.records[0]!.quote = "not in the record";
  return f;
};
type Step = { after?: number; facts?: () => Facts; error?: () => Error };

/** A reader that plays back steps, then repeats the last one. */
function fake(name: string, ...steps: Step[]) {
  let calls = 0;
  const read = vi.fn<Reader["read"]>(async () => {
    const step = steps[Math.min(calls++, steps.length - 1)]!;
    await new Promise((resolve) => setTimeout(resolve, step.after ?? 100));
    if (step.error) throw step.error();
    return step.facts!();
  });
  return { name, read };
}
const ok: Step = { facts: good };
const broken: Step = { error: () => new Error("HTTP 500") };
const limited = (ms: number): Step => ({ error: () => new RateLimitError("limit", Date.now() + ms) });

async function run(answer: ReturnType<typeof createAnswerer>) {
  const start = Date.now();
  let ms = 0;
  const pending = answer(request).then((r) => { ms = Date.now() - start; return r; });
  await vi.advanceTimersByTimeAsync(30_000);
  const result = await pending;
  expect(ms).toBeLessThanOrEqual(25_000);
  expect(result.evidence.length).toBeGreaterThan(0);
  return { ...result, ms };
}

beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-12-20T04:00:00Z") }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("model switching", () => {
  it("uses only the main model when it works", async () => {
    const [main, backup] = [fake("main", ok), fake("backup", ok)];
    expect((await run(createAnswerer([main, backup]))).reader).toBe("main");
    expect(backup.read).not.toHaveBeenCalled();
  });
  it("switches at once on a limit error, on a fresh instance", async () => {
    const r = await run(createAnswerer([fake("main", limited(60_000)), fake("backup", ok)]));
    expect(r.reader).toBe("backup");
    expect(r.ms).toBeLessThan(1_000);
  });
  it("skips the main model until the limit ends, then tries it again", async () => {
    const [main, backup] = [fake("main", limited(60_000), ok), fake("backup", ok)];
    const answer = createAnswerer([main, backup]);
    await run(answer);
    expect((await run(answer)).reader).toBe("backup");
    expect(main.read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await run(answer)).reader).toBe("main");
  });
  it("starts the backup after 12 seconds, then uses whichever finishes first", async () => {
    const [main, backup] = [fake("main", { ...ok, after: 18_000 }), fake("backup", ok)];
    const r = await run(createAnswerer([main, backup]));
    expect(backup.read).toHaveBeenCalledTimes(1);
    expect(r.reader).toBe("backup");
    const late = await run(createAnswerer([fake("main", { ...ok, after: 13_000 }), fake("backup", { ...ok, after: 5_000 })]));
    expect(late.reader).toBe("main");
    expect(late.ms).toBeLessThan(13_500);
  });
  it("uses the backup if the main model never answers", async () => {
    const r = await run(createAnswerer([fake("main", { ...ok, after: 90_000 }), fake("backup", ok)]));
    expect(r.reader).toBe("backup");
    expect(r.trace).toContain("main: no complete answer in time.");
  });
  it("waits briefly and retries when both are rate limited", async () => {
    const r = await run(createAnswerer([fake("main", limited(60_000)), fake("backup", limited(3_000), ok)]));
    expect(r.reader).toBe("backup");
    expect(r.ms).toBeGreaterThanOrEqual(3_000);
  });
  it.each([
    ["both broken", broken, broken], ["both limited for long", limited(60_000), limited(60_000)],
    ["both silent", { ...ok, after: 90_000 }, { ...ok, after: 90_000 }], ["both limited again and again", limited(1_000), limited(1_000)],
  ])("falls back to the rule-based reader: %s", async (_, a, b) => {
    const r = await run(createAnswerer([fake("main", a), fake("backup", b)]));
    expect(r).toMatchObject({ reader: "rules", decision: "eligible", evidence: ["D1", "D3", "D5"] });
  });
});

describe("quote retry", () => {
  it("retries once, explaining the bad quote", async () => {
    const main = fake("main", { facts: badQuote }, ok);
    const r = await run(createAnswerer([main]));
    expect(main.read).toHaveBeenCalledTimes(2);
    expect(main.read.mock.calls[1]![2]!.problems).toEqual([{ doc: "D3", quote: "not in the record", numberInRecord: true }]);
    expect(r.trace.join()).not.toContain("doesn't match");
  });
  it("keeps and flags the fact if the retry is no better, fails or hangs", async () => {
    for (const second of [{ facts: badQuote }, broken, { ...ok, after: 90_000 }]) {
      const main = fake("main", { facts: badQuote }, second);
      const r = await run(createAnswerer([main]));
      expect(main.read).toHaveBeenCalledTimes(2);
      expect(r).toMatchObject({ reader: "main", decision: "eligible", evidence: ["D1", "D3", "D5"] });
      expect(r.trace.join()).toContain("doesn't match");
    }
  });
});

describe("providers", () => {
  const limitBody = (quotaId: string, retryDelay?: string) =>
    JSON.stringify({ error: { details: [{ violations: [{ quotaId }] }, ...(retryDelay ? [{ retryDelay }] : [])] } });

  it("reads Gemini's per-minute and daily limits", () => {
    const now = Date.now();
    expect(geminiRateLimit(limitBody("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "34.5s"), now).until).toBe(now + 34_500);
    expect(geminiRateLimit(limitBody("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"), now).until).toBe(now + 60_000);
    expect(geminiRateLimit("oops", now).until).toBe(now + 60_000);
    // Midnight Pacific is 08:00 UTC, or 1:30 PM IST, in December.
    expect(new Date(geminiRateLimit(limitBody("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "20s"), now).until).toISOString()).toBe("2026-12-20T08:00:00.000Z");
    expect(new Date(nextPacificMidnight(Date.parse("2026-12-20T08:00:00Z"))).toISOString()).toBe("2026-12-21T08:00:00.000Z");
  });

  const broken_ = ["", "nope", "{}", "null", '{"target":{}}', "```json\n[]\n```"];
  it.each(broken_)("stays valid when both models return %j", async (text) => {
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(url.includes("google") ? { candidates: [{ content: { parts: [{ text }] } }] } : { choices: [{ message: { content: text } }] }));
    expect((await run(createAnswerer([geminiReader("k"), gatewayReader("k")]))).reader).toBe("rules");
  });
  it("parses a good reply from each provider", async () => {
    const text = JSON.stringify(good());
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(url.includes("google")
        ? { candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text }] } }] }
        : { choices: [{ message: { content: text } }] }));
    expect((await run(createAnswerer([geminiReader("k")]))).reader).toBe("gemini-3.8-flash");
    expect((await run(createAnswerer([gatewayReader("k")]))).reader).toBe("openai/gpt-oss-120b");
  });
  it("skips a slow, failing or malformed provider and asks the next one first", async () => {
    const orders: string[][] = [];
    const reply = (text: string) => Response.json({ choices: [{ message: { content: text } }] });
    vi.stubGlobal("fetch", (_: string, init: RequestInit) => {
      orders.push(JSON.parse(init.body as string).providerOptions.gateway.order);
      if (orders.length === 3) return Promise.resolve(reply(JSON.stringify(good())));
      if (orders.length === 2) return Promise.resolve(reply('{"policies":[]}'));
      return new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
      });
    });
    const pending = gatewayReader("k", { timeoutMs: 50 }).read(request, new AbortController().signal);
    vi.useRealTimers();
    expect((await pending).policies.length).toBeGreaterThan(0);
    expect(orders).toEqual([["groq", "nebius", "baseten"], ["nebius", "baseten"], ["baseten"]]);
  });
  it("keeps trying when the gateway asks for a wait longer than the request", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => ++calls < 4
      ? new Response("", { status: 429, headers: { "retry-after": "60" } })
      : Response.json({ choices: [{ message: { content: JSON.stringify(good()) } }] }));
    const r = await run(createAnswerer([gatewayReader("k")]));
    expect(r.reader).toBe("openai/gpt-oss-120b");
    expect(calls).toBe(4);
  });
  it("describes the whole output shape, without repeating the IDs", () => {
    const text = shapeText(request);
    for (const key of ["target", "any_of", "replaces", "is_correction", "replacement", '"gte"|"gt"']) expect(text).toContain(key);
    expect(text).toContain("supersedes: Array<RecordID>");
    expect(text).not.toContain("undefined");
  });
  it("accepts either Gateway key name, and puts the models in the agreed order", () => {
    const names = (env: Record<string, string>) => readersFromEnv(env).map((r) => r.name);
    const order = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "openai/gpt-oss-120b", "gemini-3.8-flash"];
    expect(names({})).toEqual([]);
    expect(names({ AI_GATEWAY_API_KEY: "b" })).toEqual(["openai/gpt-oss-120b"]);
    expect(names({ GEMINI_API_KEY: "a", VERCEL_AI_GATEWAY_API_KEY: "b" })).toEqual(order);
    expect(names({ GEMINI_API_KEY: "a", AI_GATEWAY_API_KEY: "b" })).toEqual(order);
  });
  it("lists the record IDs only once in the schema", () => {
    const ids = Array.from({ length: 30 }, (_, i) => ({ id: `REC-${i}`, text: "" }));
    const schema = JSON.stringify(modelSchema({ ...request, documents: ids }));
    expect(schema.split('"REC-17"').length - 1).toBe(1);
    expect(schema).not.toContain("$schema");
  });
});
