import { MAX_EVIDENCE } from "./cite";
import { DECISIONS, type CaseAnswer, type CaseRequest, type Doc } from "./schema";

/** The record most likely to be the final policy, judged by wording alone. */
export function likelyPolicyId(documents: Doc[]): string {
  const score = ({ text }: Doc) => {
    let s = 0;
    if (/\bpolicy\b/i.test(text)) s += 2;
    if (/\bfinal\b/i.test(text)) s += 2;
    if (/\b(cgpa|backlogs?|eligib\w*|criteria|requires?|at least)\b/i.test(text)) s += 1;
    if (/\b(draft|message|rumou?r|unofficial|proposed)\b/i.test(text)) s -= 3;
    return s;
  };
  return documents.reduce((best, doc) => (score(doc) > score(best) ? doc : best)).id;
}

/** Last fallback: always a valid answer that cites a real ID. */
export function fallbackAnswer(request: CaseRequest): CaseAnswer {
  return {
    case_id: request.case_id,
    decision: "insufficient_info",
    evidence: [likelyPolicyId(request.documents)],
  };
}

/** Never let an invalid answer out: one to five distinct IDs, all from the request. */
export function guardAnswer(
  request: CaseRequest,
  verdict: { decision: string; evidence: string[] } | null,
): CaseAnswer {
  const real = new Set(request.documents.map((d) => d.id));
  const evidence = [...new Set(verdict?.evidence ?? [])].filter((id) => real.has(id)).slice(0, MAX_EVIDENCE);
  const decision = DECISIONS.find((d) => d === verdict?.decision);
  if (!decision || evidence.length === 0) return fallbackAnswer(request);
  return { case_id: request.case_id, decision, evidence };
}
