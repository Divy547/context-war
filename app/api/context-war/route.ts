import { judgedAnswerer } from "@/lib/pipeline";
import { parseCase } from "@/lib/schema";

export const maxDuration = 30;

const answerCase = judgedAnswerer();

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request body is not valid JSON." }, { status: 400 });
  }
  const parsed = parseCase(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const answer = await answerCase(parsed.value);
  return Response.json({ ...answer, case_id: parsed.case_id, evidence: answer.evidence.map(parsed.given) });
}
