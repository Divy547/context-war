import type { QuoteProblem } from "../quotes";
import { factsSchema, type CaseRequest, type Facts } from "../schema";

export interface Retry {
  previous: Facts;
  problems: QuoteProblem[];
}

export interface Reader {
  name: string;
  read(request: CaseRequest, signal: AbortSignal, retry?: Retry): Promise<Facts>;
}

/** Token counts for one model call, as the provider reports them. */
export interface Usage {
  input: number;
  /** Includes reasoning tokens. */
  output: number;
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
