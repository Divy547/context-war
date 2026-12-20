/** Wording for the saved runs, in the order eval/save-samples.ts writes them. tests/page.test.ts checks it against them. */
export const WORDS = [
  {
    title: "Cutoff raised",
    button: "Change the CGPA to 7.60",
    before: "CGPA is 7.10. An official notice raised the cutoff from 7.00 to 7.50.",
    after: "CGPA is 7.60, above the raised cutoff of 7.50, and CSE is an allowed branch.",
  },
  {
    title: "Exemption granted",
    button: "Refuse the exemption",
    before: "CGPA is 5.99 and the drive needs 6.50, but the student is exempt from that rule. CSE is an allowed branch.",
    after: "CGPA is 5.99, the drive needs 6.50, and the exemption was refused.",
  },
  {
    title: "Two records disagree",
    button: "Change the transcript to 7.71",
    before: "One official record says CGPA 7.19, another says 7.71. The drive needs 7.5.",
    after: "Both official records say CGPA 7.71, and the drive needs 7.5. Computer Science (CSE) is an allowed branch.",
  },
];

/** The notice replaces this clause of the main case's policy, so the saved run quotes only the notice. The page marks both. */
export const REPLACED_CLAUSE = { doc: "REC-486d8", text: "CGPA of at least 7.00" };
