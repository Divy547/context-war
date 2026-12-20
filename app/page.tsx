import type { ReactNode } from "react";
import type { Proof } from "@/lib/proof";
import { CopyButton } from "./copy-button";
import { Flip } from "./flip";
import { OwnRecords } from "./own-records";
import { Packet } from "./packet";
import saved from "./samples.json";
import type { Change } from "./text";
import { WORDS } from "./words";

const ENDPOINT = "https://context-war-theta.vercel.app/api/context-war";
const REPO = "https://github.com/Divy547/context-war";

const samples = saved as { change: Change; before: Proof; after: Proof }[];

const REQUEST = `{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D4", "text": "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}`;
const REPLY = `{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }`;

const SCORES: [string, string, string][] = [
  ["12 new cases written by ChatGPT", "98.0", "99.0"],
  ["40 held-out cases from our own generator", "100", "Not needed"],
];

const MODELS: [string, string, string, string][] = [
  ["Gemini 3.1 Flash Lite", "Reads the records", "15 requests a minute, 500 a day", "Gemini 3.5 Flash Lite"],
  ["Gemini 3.5 Flash Lite", "Checks for records the first model skipped", "15 requests a minute, 500 a day", "GPT-OSS 120B"],
  ["GPT-OSS 120B", "Backup, and reads visitors’ own records", "$5 a month of Vercel credit", "Gemini 3.8 Flash, or plain code for visitors"],
  ["Gemini 3.8 Flash", "Last backup model", "5 requests a minute, 20 a day", "Plain code"],
  ["Plain code", "Reads simple wording if every model fails", "No limit", "Nothing comes after it"],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <div className="body">{children}</div>
    </section>
  );
}

export default function Home() {
  return (
    <main>
      <header>
        <h1>Klymb Vibe Code Hackathon, Problem 1: Context War</h1>
        <p>
          A placement office has 30 short records about a campus drive, and some are outdated, misleading or about someone else. This
          app answers eligible, not eligible or not enough information, and cites five records or fewer as proof.
        </p>
        <div className="endpoint">
          <code>POST {ENDPOINT}</code>
          <CopyButton text={ENDPOINT} />
        </div>
        <details className="example">
          <summary>Example request and reply</summary>
          <p>Request</p>
          <pre tabIndex={0} aria-label="Example request"><code>{REQUEST}</code></pre>
          <p>Reply</p>
          <pre tabIndex={0} aria-label="Example reply"><code>{REPLY}</code></pre>
          <p className="why">This is the organizers’ sample, shortened to five records. The live reply also names the model that read the records and lists how each requirement came out.</p>
        </details>
        <p className="links">
          <a href="#own">Try your own records</a>
          <a href={`${REPO}/blob/main/PROMPTS.md`}>PROMPTS.md, our AI-usage log</a>
          <a href={REPO}>Code on GitHub</a>
        </p>
      </header>

      <section className="main-case" aria-labelledby="solved">
        <Packet {...samples[0]!} words={WORDS[0]!} />
      </section>

      <Section id="flip" title="Two more cases, one fact changed">
        {samples.slice(1).map((s, i) => <Flip key={WORDS[i + 1]!.title} {...s} words={WORDS[i + 1]!} />)}
      </Section>

      <Section id="how" title="How it works">
        <ol className="steps">
          <li>An AI model reads the records and copies out facts, each with an exact quote.</li>
          <li>Code checks the quotes, and a second model looks at records the first one skipped.</li>
          <li>Code makes the decision and picks the fewest records that prove it.</li>
        </ol>
      </Section>

      <Section id="scores" title="Test scores">
        <table>
          <thead><tr><th scope="col">Cases</th><th scope="col">First score</th><th scope="col">After one fix</th></tr></thead>
          <tbody>
            {SCORES.map(([name, first, now]) => (
              <tr key={name}><th scope="row">{name}</th><td data-label="First score">{first}</td><td data-label="After one fix">{now}</td></tr>
            ))}
          </tbody>
        </table>
        <p>
          Scores are out of 100. Twelve cases are too few to prove much, and we made the fix using those same cases. Our generator wrote
          the held-out cases, so the judges’ cases may be harder.
        </p>
        <p>
          After other bug fixes we ran the held-out cases a second time, with the backup model reading them: 94.3, then 96.8 once we
          fixed a bug that run had shown us.
        </p>
        <p>On the live site, the held-out cases took 4.7 seconds each on average, and 10.5 at most.</p>
      </Section>

      <Section id="models" title="Models and limits">
        <table className="models">
          <thead><tr><th scope="col">Model</th><th scope="col">Job</th><th scope="col">Free limit</th><th scope="col">If it fails</th></tr></thead>
          <tbody>
            {MODELS.map(([name, job, limit, next]) => (
              <tr key={name}><th scope="row">{name}</th><td data-label="Job">{job}</td><td data-label="Free limit">{limit}</td><td data-label="If it fails">{next}</td></tr>
            ))}
          </tbody>
        </table>
        <p>
          Visitors’ records go to GPT-OSS 120B only, so they can’t use up the Gemini limits. If it fails, plain code reads them, which is
          much less accurate, and the answer says so. Visitors can check 4 cases a minute, with up to 30 records each.
        </p>
        <p>Limits as of 20 Dec 2026.</p>
      </Section>

      <Section id="own" title="Try your own records">
        {process.env.VISITOR_CASES === "off" ? <p>Checking your own records is switched off for now.</p> : <OwnRecords />}
      </Section>
    </main>
  );
}
