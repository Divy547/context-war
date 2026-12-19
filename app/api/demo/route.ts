import type { Verdict } from "@/lib/decide";
import { demoAnswerer } from "@/lib/pipeline";
import { buildProof } from "@/lib/proof";
import { parseCase, type Facts } from "@/lib/schema";

export const maxDuration = 30;

/** Visitors share the free credit that backs up judging, so this route is kept small. */
const MAX_RECORDS = 30;
const MAX_TEXT = 600;
/** Both limits are per server instance, because instances don't share memory. */
const PER_MINUTE = 4;
const PER_INSTANCE = 60;

const answerCase = demoAnswerer();
const recent = new Map<string, number[]>();
let served = 0;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request): Promise<Response> {
  if (process.env.VISITOR_CASES === "off") return fail(503, "Checking your own records is switched off for now. The saved cases still work.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "The request body is not valid JSON.");
  }
  const parsed = parseCase(body);
  if (!parsed.ok) return fail(400, parsed.error);
  const { question, documents } = parsed.value;
  if (!question.trim()) return fail(400, "Add a question that names the student and the drive.");
  if (documents.length > MAX_RECORDS) return fail(400, `Use at most ${MAX_RECORDS} records.`);
  if (question.length > MAX_TEXT || documents.some((d) => d.text.length > MAX_TEXT || d.id.length > 40)) {
    return fail(400, `Keep the question and each record under ${MAX_TEXT} characters.`);
  }

  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  for (const [id, list] of recent) if (list.every((t) => now - t > 60_000)) recent.delete(id);
  const times = (recent.get(visitor) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE) return fail(429, "That's the limit for one minute. Wait a moment, then check again.");
  if (served >= PER_INSTANCE) return fail(429, "Visitor checks are used up for now. The saved cases still work.");
  recent.set(visitor, [...times, now]);
  served++;

  let facts: Facts | null = null;
  let verdict: Verdict | null = null;
  const answer = await answerCase(parsed.value, (f, v) => { facts = f; verdict = v; });
  return Response.json(buildProof(parsed.value, answer, Date.now() - now, facts, verdict));
}
