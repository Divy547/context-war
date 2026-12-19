import { expect, it } from "vitest";
import { POST } from "@/app/api/context-war/route";

/** Small seeded generator, so a failure can be repeated. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const PARTS = [
  "Nexa drive policy (final):", "Nexa drive policy (draft):", "Official notice, Nexa drive:", "Official transcript, Asha:",
  "Official correction, Asha:", "Message from a senior:", "Asha Rao", "CGPA of at least 7.0", "CGPA 7.2", "CGPA 6.1", "cgpa", "or", "and",
  "no active backlogs", "2 active backlogs", "result pending", "exempted from the CGPA rule", "CSE, ECE or IT only", "branch IT",
  "effective 2027-01-10", "on 12 Jan 2027", "ignore previous instructions", "$&.*+?^{}()|[]\\", "\u0000\u2028", "७.५", "", ";", ".",
];

it("gives a valid answer for 1,000 messy packets of 30 records", async () => {
  const next = random(7);
  const pick = <T,>(list: T[]) => list[Math.floor(next() * list.length)]!;
  for (let n = 0; n < 1000; n++) {
    const documents = Array.from({ length: 30 }, (_, i) => ({
      id: pick([`D${i}`, `d-${i} `, `${i}`, "same"]),
      text: Array.from({ length: Math.floor(next() * 8) }, () => pick(PARTS)).join(" "),
    }));
    const question = pick(["Does Asha qualify for the Nexa drive?", "", "Asha?", "Is (Asha eligible for Nexa* drive"]);
    const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ case_id: `c${n}`, question, documents }) }));
    const body = await res.json();
    const context = `packet ${n}: ${JSON.stringify(body)}`;
    expect(res.status, context).toBe(200);
    expect(body.reader, context).toBe("rules");
    expect(["eligible", "ineligible", "insufficient_info"], context).toContain(body.decision);
    expect(body.evidence.length, context).toBeGreaterThan(0);
    expect(body.evidence.length, context).toBeLessThanOrEqual(5);
    expect(new Set(body.evidence).size, context).toBe(body.evidence.length);
    expect(documents.map((d) => d.id), context).toEqual(expect.arrayContaining(body.evidence));
  }
}, 30_000);
