/** What a record's own wording shows about who issued it and whether it corrects another. */

const INFORMAL =
  /\b(?:whatsapp|telegram|instagram|forum|rumou?rs?|forward(?:ed)?|senior|friend|classmate|someone|self-reported|self-declared|unofficial|unverified|unsigned|claims?|claimed|says|said|told|heard|screenshot|message|chat|draft)\b/i;
const OFFICE =
  "(?:(?:training (?:and|&) )?placement (?:office|cell|officer|director)|registrar|controller of examinations|exam(?:ination)?s? (?:cell|branch|office|section|department)|academic (?:office|section|cell)|admissions? office|department office|dean(?:'s|\u2019s)? office|office of the (?:registrar|dean|controller of examinations))";
/** The record must open with the office: "Registrar: ..." counts, "Email to the registrar: ..." doesn't. */
const FROM_OFFICE = new RegExp(`^\\W*(?:(?:official|final|signed) )?(?:(?:notice|record|letter|memo|certificate|order|circular) (?:from|by|issued by) )?(?:the )?${OFFICE}\\b`, "i");

export const isInformal = (text: string) => INFORMAL.test(text);
export const isFromOffice = (text: string) => FROM_OFFICE.test(text) && !isInformal(text);

const CORRECTS = "(?:rectif(?:ied|ies|ication)|correct(?:ed|s|ion)|corrigend(?:um|a)|errat(?:um|a)|revised|supersed(?:es|ed|ing)|replaces)";
const NOT_DONE = new RegExp(
  `\\b(?:no|not|without|never|if|may be|to be|awaiting|request(?:ed|s)?(?: for)?)\\b[^.;:]{0,25}\\b${CORRECTS}\\b|\\b${CORRECTS}\\b[^.;:]{0,25}\\b(?:requests?|requested|pending|awaited|window|forms?|denied|rejected|refused)\\b`, "i",
);

/** True if the record says it corrects an earlier one, not that a correction was asked for or refused. */
export const isCorrection = (text: string) => new RegExp(`\\b${CORRECTS}\\b`, "i").test(text) && !NOT_DONE.test(text);

/** What a record says about an exemption, or null if it isn't plainly one. */
export function exemptionStatus(text: string): "granted" | "pending" | "denied" | null {
  if (!/\b(?:exempt(?:ed|ion|ions)?|waive[dr]?|waivers?)\b/i.test(text)) return null;
  if (/\b(?:pending|await\w*|undecided|under (?:review|consideration)|yet to be|not (?:yet )?(?:been )?(?:decided|approved|finali[sz]ed))\b/i.test(text)) return "pending";
  if (/\b(?:denied|rejected|refused|declined|not (?:been )?(?:granted|exempt(?:ed)?|waived)|no (?:exemption|waiver))\b/i.test(text)) return "denied";
  // A number may be a relaxed cutoff, and a date may limit it. Leave both to the model.
  if (/\b(?:granted|approved|is exempt|exempted|waived)\b/i.test(text) && !/\d/.test(text)) return "granted";
  return null;
}
