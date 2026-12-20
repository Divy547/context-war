import type { Proof } from "@/lib/proof";
import { RecordText } from "./text";

export const VERDICT = { eligible: "Eligible", ineligible: "Not eligible", insufficient_info: "Not enough information" };

/** The wording to highlight in a cited record. Requirements that didn't decide the answer are left plain. */
export function marksFor(proof: Proof, id: string): string[] {
  const record = proof.records.find((r) => r.id === id);
  if (record?.group !== "cited") return [];
  const beside = proof.decision === "eligible" ? [] : proof.checks.filter((c) => c.status === "pass").map((c) => c.clause);
  return record.quotes.filter((q) => !beside.includes(q));
}

/** The reason for the verdict, for visitors' own cases. */
function reasonFor({ decision, checks }: Proof): string {
  const list = (status: string) => checks.filter((c) => c.status === status).map((c) => `“${c.clause}”`).join(" and ");
  if (checks.length === 0) return "No final policy for this drive could be read from the records.";
  if (decision === "eligible") return `The records show every requirement is met: ${list("pass")}.`;
  if (decision === "ineligible") return `The records show this requirement is not met: ${list("fail")}.`;
  const conflict = checks.find((c) => c.gap === "conflict");
  return conflict ? `Official records disagree on “${conflict.clause}”.` : `No record settles ${list("unknown")}.`;
}

export function ProofView({ proof }: { proof: Proof }) {
  const { records, evidence, decision } = proof;
  const cited = evidence.flatMap((id) => records.find((r) => r.id === id) ?? []);
  return (
    <>
      <p>{proof.question}</p>
      <p className="verdict">{VERDICT[decision]}</p>
      <p>{reasonFor(proof)}</p>
      <h3>Cited records</h3>
      <ul className="records">
        {cited.map((r) => (
          <li key={r.id} className="cited">
            <code>{r.id}</code>
            <p><RecordText record text={r.text} marks={marksFor(proof, r.id)} /></p>
          </li>
        ))}
      </ul>
      <details>
        <summary>Show all {records.length} {records.length === 1 ? "record" : "records"}</summary>
        <ul className="records">
          {records.map((r) => (
            <li key={r.id} className={r.group === "cited" ? "cited" : undefined}>
              <code>{r.id}</code>
              <p><RecordText record text={r.text} marks={[]} /> <span className="why">{r.group === "cited" ? "Cited." : r.reason}</span></p>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
