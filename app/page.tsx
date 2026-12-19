import type { Proof } from "@/lib/proof";
import samples from "./samples.json";
import { Desk } from "./desk";

/** What makes each saved case hard, in the order eval/save-samples.ts writes them. */
const TITLES = [
  "Cutoff raised by a notice",
  "Exemption granted",
  "Two records disagree",
  "Either/or, neither met",
  "Change not in effect yet",
  "Exemption pending",
];

export default function Home() {
  return <Desk samples={(samples as Proof[]).map((proof, i) => ({ title: TITLES[i]!, proof }))} visitorCases={process.env.VISITOR_CASES !== "off"} />;
}
