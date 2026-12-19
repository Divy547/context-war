import type { QuoteProblem } from "../quotes";
import type { Finding, Gaps } from "../recheck";
import { factsSchema, type CaseRequest, type Facts } from "../schema";

export interface Retry {
  previous: Facts;
  problems: QuoteProblem[];
}

export interface Reader {
  name: string;
  read(request: CaseRequest, signal: AbortSignal, retry?: Retry): Promise<Facts>;
  /** A second, narrower look for records the first reading missed. */
  recheck?(request: CaseRequest, gaps: Gaps, signal: AbortSignal): Promise<Finding[]>;
}

/** Token counts for one model call, as the provider reports them. */
export interface Usage {
  input: number;
  /** Includes reasoning tokens. */
  output: number;
}

/** One HTTP request to a model, reported for the eval scripts. */
export interface ModelCall extends Usage {
  ms: number;
  cost: number;
  /** Providers tried in order, with the reason if one failed. */
  providers: string[];
  error?: string;
}

/** A rate limit, with the time after which this reader may be tried again. */
export class RateLimitError extends Error {
  constructor(message: string, readonly until: number) {
    super(message);
  }
}

export function parseFacts(request: CaseRequest, content: string | null | undefined): Facts {
  if (!content) throw new Error("The model returned no content.");
  const json = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const ids = request.documents.map((d) => d.id) as [string, ...string[]];
  return factsSchema(ids).parse(JSON.parse(json));
}
