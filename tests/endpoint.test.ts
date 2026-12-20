import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/context-war/route";
import sample from "./sample.json";

const post = (body: string) =>
  POST(new Request("http://localhost/api/context-war", { method: "POST", body }));

describe("POST /api/context-war", () => {
  it("answers the sample with the case ID and one to five distinct, real IDs", async () => {
    const res = await post(JSON.stringify(sample));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.case_id).toBe("CW-001");
    expect(["eligible", "ineligible", "insufficient_info"]).toContain(body.decision);
    expect(body.evidence.length).toBeGreaterThanOrEqual(1);
    expect(body.evidence.length).toBeLessThanOrEqual(5);
    expect(new Set(body.evidence).size).toBe(body.evidence.length);
    const ids = sample.documents.map((d) => d.id);
    for (const id of body.evidence) expect(ids).toContain(id);
  });

  it("answers the sample correctly", async () => {
    const body = await (await post(JSON.stringify(sample))).json();
    expect(body.decision).toBe("eligible");
    expect([...body.evidence].sort()).toEqual(["D1", "D3", "D5"]);
  });

  it("keeps IDs exactly as given and skips malformed documents", async () => {
    const documents = [null, { id: 7 }, { id: " d-01 ", text: "Final policy: CGPA of at least 7." }];
    const res = await post(JSON.stringify({ case_id: "x", question: "q", documents }));
    expect((await res.json()).evidence).toEqual([" d-01 "]);
  });

  it("gives number IDs back as numbers", async () => {
    const documents = [{ id: 101, text: "Nexa drive policy (final): CGPA of at least 7." }, { id: 102, text: "Official transcript, Asha: CGPA 6.1." }];
    const body = await (await post(JSON.stringify({ case_id: 5, question: "Does Asha qualify for the Nexa drive?", documents }))).json();
    expect([body.case_id, body.decision, ...body.evidence.sort()]).toEqual([5, "ineligible", 101, 102]);
  });

  it.each(["not json", "null", "{}", '{"documents":[]}', '{"documents":[{"id":""}]}'])(
    "returns 400 for %s",
    async (body) => {
      expect((await post(body)).status).toBe(400);
    },
  );
});
