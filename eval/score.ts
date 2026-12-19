export interface Expected {
  decision: string;
  /** Every accepted minimal evidence set. */
  evidence: string[][];
}

/** The official case score: 40 for the decision, up to 60 for evidence, 0 if invalid. */
export function scoreCase(
  answer: { decision: string; evidence: string[] },
  expected: Expected,
  ids: string[],
): { total: number; decision: number; evidence: number } {
  const { evidence } = answer;
  const valid =
    ["eligible", "ineligible", "insufficient_info"].includes(answer.decision) &&
    evidence.length >= 1 && evidence.length <= 5 &&
    new Set(evidence).size === evidence.length &&
    evidence.every((id) => ids.includes(id));
  if (!valid) return { total: 0, decision: 0, evidence: 0 };
  const decision = answer.decision === expected.decision ? 40 : 0;
  const best = Math.max(
    ...expected.evidence.map((set) => (120 * set.filter((id) => evidence.includes(id)).length) / (evidence.length + set.length)),
  );
  return { total: decision + best, decision, evidence: best };
}
