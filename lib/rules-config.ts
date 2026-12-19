/** One switch per open question in PLAN.md, so an organizer's answer only changes a setting. */
export interface RulesConfig {
  /** Two official values conflict, but both pass. */
  bothPass: "insufficient_info" | "pass";
  /** Two official values conflict, and both fail. Confirmed by the organizers: ineligible. */
  bothFail: "ineligible" | "insufficient_info";
  /** One requirement is missing and another is in conflict. */
  missingPlusConflict: "cite_conflict" | "cite_missing" | "cite_both";
  /** Only a draft policy exists. "use_draft" evaluates it as if it were final. */
  draftOnly: "insufficient_info" | "use_draft";
  /** The student fails, the policy allows an exemption, and no record mentions one. */
  exemptionNotMentioned: "ineligible" | "insufficient_info";
  /** A notice has an effective date, but neither the question nor the drive has a date. */
  undatedDrive: "apply_notice" | "ignore_notice";
  /** The amended requirement has no student record, and the original clause needed the same one. */
  amendedButMissing: "cite_policy" | "cite_policy_and_notice";
}

export const RULES: RulesConfig = {
  bothPass: "insufficient_info",
  bothFail: "ineligible",
  missingPlusConflict: "cite_conflict",
  draftOnly: "insufficient_info",
  exemptionNotMentioned: "ineligible",
  undatedDrive: "apply_notice",
  amendedButMissing: "cite_policy",
};
