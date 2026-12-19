import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { modelSchema, retryPrompt, SYSTEM_PROMPT, userPrompt } from "../../lib/prompt";
import { parseFacts, type Reader } from "../../lib/readers/types";

const DIR = "eval/.cache";

/** Reuse a reading when the model, prompt, schema and case are all unchanged. */
export function cached(reader: Reader): Reader {
  return {
    name: reader.name,
    async read(request, signal, retry) {
      const prompt = retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request);
      const parts = [reader.name, SYSTEM_PROMPT, JSON.stringify(modelSchema(request)), prompt];
      const file = `${DIR}/${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32)}.json`;
      let saved: string | undefined;
      try {
        saved = readFileSync(file, "utf8");
      } catch {
        // Not cached yet.
      }
      if (saved) return parseFacts(request, saved);
      const facts = await reader.read(request, signal, retry);
      mkdirSync(DIR, { recursive: true });
      writeFileSync(file, JSON.stringify(facts));
      return facts;
    },
  };
}
