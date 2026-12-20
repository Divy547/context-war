"""A second batch of hand-written cases, on patterns the first 25 don't cover. Writes extra.json."""
import json, pathlib, sys
sys.argv = ["x"]
here = pathlib.Path(__file__).parent
src = (here / "build-hard.py").read_text()
exec(src[:src.index("# 1 ---")].replace("HARD-", "EXTRA-").replace("7000", "9000"))

case("cutoff depends on the branch", "Does Parth Solanki qualify for the Zephyrine drive?", [
    ("P", "Zephyrine drive, final policy. CGPA: 7.0 for CSE and IT students, 6.0 for students of every other branch."),
    ("A", "Registrar: Parth Solanki, CGPA 6.4."),
    ("B", "Department office: Parth Solanki is enrolled in B.Tech Information Technology."),
], "ineligible", "P A B", why="IT students need 7.0.")
case("cutoff depends on the branch, other side", "Does Gayatri Nene qualify for the Zephyrine drive?", [
    ("P", "Zephyrine drive, final policy. CGPA: 7.0 for CSE and IT students, 6.0 for students of every other branch."),
    ("A", "Registrar: Gayatri Nene, CGPA 6.4."),
    ("B", "Department office: Gayatri Nene is enrolled in B.Tech Civil Engineering."),
], "eligible", "P A B", why="Civil students need only 6.0.")
case("notice removes a clause", "Can Imran Sheikh apply for Calder & Hume?", [
    ("P", "Calder & Hume: final placement policy. Clause 1: CGPA of 6.5 or more. Clause 2: at least 70% in Class 10."),
    ("N", "Notice, Placement Cell: Clause 2 of the Calder & Hume policy is withdrawn. Clause 1 is unchanged."),
    ("A", "Registrar's transcript: Imran Sheikh CGPA 6.9"),
    ("x1", "School marksheet on file with the registrar: Imran Sheikh, Class 10, 64%"),
], "eligible", "P N A", why="The Class 10 clause was withdrawn.")
case("amendment later cancelled", "Is Leena D'Souza eligible for Orchard Bay?", [
    ("P", "Final policy, Orchard Bay drive: CGPA 7.0 and above."),
    ("N1", "Placement Office notice no. 12, 20 Nov 2026: the Orchard Bay CGPA cutoff is raised to 8.0."),
    ("N2", "Placement Office notice no. 15, 28 Nov 2026: notice no. 12 is cancelled. The Orchard Bay cutoff goes back to 7.0."),
    ("A", "Official transcript, Leena D'Souza, CGPA 7.5"),
], "eligible", "P A", "P N2 A", why="Notice 15 cancels the raise.")
case("both conflicting values fail", "Does Faisal Qazi clear the Drummond criteria?", [
    ("P", "Drummond drive. Final policy. CGPA not less than 7.5."),
    ("A1", "Registrar's record: Faisal Qazi, CGPA 7.1"), ("A2", "Department office record: Faisal Qazi, CGPA 6.9"),
], "ineligible", "P A1", "P A2", why="Confirmed by the organizers: both fail, so one is enough.")
case("disqualifier beside a missing record", "Is Anvi Kulkarni eligible for Penrose?", [
    ("P", "PENROSE ENERGY - FINAL POLICY\n1. CGPA 6.0 or more\n2. No active backlogs\n3. Valid driving licence"),
    ("A", "Registrar: Anvi Kulkarni CGPA 7.0"), ("B", "Exam cell register - Kulkarni, Anvi - active: 1 (Thermodynamics)"),
], "ineligible", "P B", why="One active backlog is enough, though no licence is on record.")
case("general policy plus the drive's own", "Does Kunal Deo qualify for the Lindqvist drive?", [
    ("G", "General placement policy, final, for all campus drives: a student who has already accepted an offer may not sit for another drive."),
    ("P", "Lindqvist drive: final policy. CGPA at least 6.5."),
    ("A", "Registrar: Kunal Deo, CGPA 7.9"),
    ("O", "Placement Office register of offers: Kunal Deo accepted an offer from Hartwell on 2 December."),
], "ineligible", "G O", "P G O", why="The general policy bars students who already accepted an offer.")
case("exemption for another drive", "Is Sneha Wagh eligible for the Tamarack drive?", [
    ("P", "Tamarack drive final policy: attendance of 75% or more (the Dean may exempt students)."),
    ("A", "Attendance office, certified by the registrar: Sneha Wagh 70%."),
    ("E", "Dean's office: Sneha Wagh is exempt from the attendance requirement for the Bellwether drive only."),
], "ineligible", "P A", why="The exemption is for a different drive.")
case("correction asked for, not made", "Does Rohan Tipnis qualify for Greywater?", [
    ("P", "Greywater Utilities final policy: CGPA 7 or above."),
    ("A", "Official transcript, Rohan Tipnis: CGPA 6.8."),
    ("R", "Registrar's office: Rohan Tipnis has applied for a correction of CGPA from 6.8 to 7.2. The application was rejected."),
], "ineligible", "P A", why="The correction was refused, so 6.8 stands.")
case("several conditions in one sentence, strict cutoff", "Can Bhavna Reddy join the Sable Point drive?", [
    ("P", "Sable Point - final policy: we want students with a CGPA above 7.5 and not more than two backlogs in their entire degree."),
    ("A", "Registrar: Bhavna Reddy, CGPA 7.50"), ("B", "Exam cell: Bhavna Reddy has had one backlog during her degree, now cleared."),
], "ineligible", "P A", why="Above 7.5 means 7.5 itself isn't enough.")
case("graduation year", "Is Tarun Mehra eligible for Wrenfield?", [
    ("P", "Wrenfield: final policy: open only to the batch graduating in 2027. CGPA 6+."),
    ("A", "Registrar: Tarun Mehra. Expected year of graduation 2028. CGPA 8.1."),
], "ineligible", "P A", why="He graduates in 2028.")
case("missing plus a pending notice about something else", "Does Ila Banerjee qualify for Fenwick Labs?", [
    ("P", "Fenwick Labs, final policy. Requirements: CGPA 7.0; zero active backlogs."),
    ("A", "Registrar: Ila Banerjee, CGPA 7.9."),
    ("G", "Examination cell: Ila Banerjee's supplementary paper in Control Systems has been written. The result is awaited, so her backlog status can't be confirmed."),
    ("x1", "Hostel office: Ila Banerjee's room allotment is pending."),
], "insufficient_info", "P G", why="Her backlog status is unknown until the result is out.")
case("official correction of the name's record from the same office, old one later in the list", "Does Om Prakash Yadav qualify for Larkspur?", [
    ("P", "Larkspur drive policy - FINAL. CGPA: 6.5 minimum. Branch: Mechanical, Production or Aerospace."),
    ("c", "Registrar, erratum: for Om Prakash Yadav read CGPA 6.2 and not 6.7."),
    ("t", "Registrar, grade list: Om Prakash Yadav 6.7"),
    ("B", "Department office: Om Prakash Yadav, B.Tech Mechanical."),
], "ineligible", "P c", why="The erratum replaces the grade list.")
case("six requirements, six records", "Does Zoya Merchant qualify for Highmark?", [
    ("P", "Highmark drive (final policy): CGPA 7+; Class 10 60%+; Class 12 60%+; attendance 75%+; no active backlogs."),
    ("A", "Registrar: Zoya Merchant: CGPA 8.2; no active backlogs."),
    ("B", "Admissions office: Zoya Merchant: Class 10 - 91%; Class 12 - 88%."),
    ("C", "Academic section: Zoya Merchant: attendance 93%."),
    ("x1", "Registrar: Zoya Merchant, CGPA 8.2."), ("x2", "Exam cell: Zoya Merchant, no active backlogs."),
], "eligible", "P A B C", why="Three records cover all five requirements.")
case("only a draft exists", "Is Neel Chitnis eligible for the Ravensworth drive?", [
    ("P", "Ravensworth drive: draft policy, for discussion. CGPA 6.0."), ("A", "Registrar: Neel Chitnis, CGPA 9.0."),
], "insufficient_info", "P", why="A draft never counts as the final policy.")

# --- Third batch, written after the fixes for the first two
case("policy worded as a ban", "does aarav joshi qualify for the pellworth drive?", [
    ("P", "Pellworth drive, final policy. Students whose CGPA is below 7 need not apply. Nor should anyone with more than one active backlog."),
    ("A", "Registrar: Aarav Joshi, CGPA 7.0."), ("B", "Exam cell: Aarav Joshi, active backlogs: 1."),
], "eligible", "P A B", why="7.0 isn't below 7, and one backlog isn't more than one.")
case("one table for many students", "Is Nandita Roy eligible for Silverpine?", [
    ("P", "Silverpine final policy: CGPA 7.5 or above; attendance 75% or above."),
    ("A", "REGISTRAR: CGPA LIST\nRoll | Name | CGPA\n21CE004 | Nandini Roy | 8.9\n21CE005 | Nandita Roy | 7.2\n21CE006 | Nikita Roy | 9.0"),
    ("B", "ACADEMIC SECTION: ATTENDANCE LIST\n21CE004 | Nandini Roy | 71%\n21CE005 | Nandita Roy | 88%\n21CE006 | Nikita Roy | 93%"),
], "ineligible", "P A", why="Nandita's own row says 7.2.")
case("only a semester SGPA", "Does Vihaan Kothari qualify for Dunmere?", [
    ("P", "Dunmere drive - final policy - CGPA of 7.0 or above"),
    ("x1", "Registrar, semester 5 grade card: Vihaan Kothari, SGPA 8.6"),
], "insufficient_info", "P", "P x1", why="One semester's SGPA isn't the CGPA.")
case("missing and conflicting together", "Is Esha Trivedi eligible for Copperfield Rail?", [
    ("P", "Copperfield Rail final policy: CGPA 7.0 minimum; no active backlogs; medical fitness certificate."),
    ("A1", "Registrar's record: Esha Trivedi, CGPA 7.4"), ("A2", "Controller of Examinations' record: Esha Trivedi, CGPA 6.7"),
    ("B", "Exam cell: Esha Trivedi has no active backlogs."),
], "insufficient_info", "P A1 A2", why="The CGPA records conflict and no certificate is on record.")
case("policy waiting for approval", "Does Reyansh Kale qualify for Hollis Marine?", [
    ("P", "Hollis Marine drive policy. Status: FINAL, approved 3 November. CGPA 6.5 and above."),
    ("d", "Hollis Marine drive policy. Status: revised text, awaiting sign-off by the Placement Committee. CGPA 7.5 and above."),
    ("A", "Registrar: Reyansh Kale, CGPA 7.0"),
], "eligible", "P A", why="The revised text isn't approved yet.")
case("exemption that has run out", "Is Diya Fernandes eligible for the Aspenridge drive on 20 January 2027?", [
    ("P", "Aspenridge final policy: attendance 75% or above. The Dean may grant exemptions."),
    ("A", "Attendance certified by the Registrar: Diya Fernandes 66%"),
    ("E", "Dean's office: Diya Fernandes is exempt from the attendance requirement until 31 December 2026."),
], "ineligible", "P A", why="The exemption ended before the drive.")
case("short name of the company", "Can Mihir Sane apply to Tri Coast Grid?", [
    ("P", "TCG (Tri Coast Grid) campus drive. Final policy. CGPA 7.0 or above."),
    ("N", "Placement Cell amendment: for the TCG drive, the CGPA requirement is now 6.5 or above."),
    ("A", "Registrar: Mihir Sane, CGPA 6.7."),
], "eligible", "P N A", why="TCG is Tri Coast Grid, and the amendment lowers the cutoff.")
case("provisional against final transcript", "Does Anushka Pathak qualify for Wexley?", [
    ("P", "Wexley drive, final policy: CGPA 7.0 and above."),
    ("t", "Registrar: provisional transcript, Anushka Pathak, CGPA 7.1 (subject to revision)."),
    ("A", "Registrar: final transcript, Anushka Pathak, CGPA 6.9. This replaces the provisional transcript."),
], "ineligible", "P A", why="The final transcript replaces the provisional one.")
case("scanned text with odd spacing", "Is Siddharth Wani eligible for Norbury Steel?", [
    ("P", "N O T I C E\nNorbury  Steel   drive -- FINAL policy\n  * C.G.P.A.  : 6 . 5  and above\n  * Backlogs (active) : NIL"),
    ("A", "OFFICIAL TRANSCRIPT\nName  :  SIDDHARTH  WANI\nC.G.P.A. :  8.05"),
    ("B", "EXAM CELL\nName  :  SIDDHARTH  WANI\nBacklogs (active) :  NIL"),
], "eligible", "P A B", why="Plain, but badly spaced.")
case("correction about a different subject", "Does Kiara Menezes qualify for Thornbury?", [
    ("P", "Thornbury final policy: CGPA 7.0 and above; Class 12 at least 70%."),
    ("A", "Registrar: Kiara Menezes, CGPA 7.8."),
    ("B", "Admissions office: Kiara Menezes, Class 12: 72%."),
    ("c", "Admissions office correction: Kiara Menezes's Class 10 marks should read 69%, not 96%."),
], "eligible", "P A B", why="The correction is about Class 10, which the policy doesn't ask for.")
case("company withdraws the bar on one branch by notice", "Does Pranav Gokhale qualify for Redfern Aero?", [
    ("P", "Redfern Aero drive: final policy. Mechanical and Aerospace only. CGPA 7+."),
    ("N", "Official notice, Placement Cell: Redfern Aero will also accept Electrical Engineering students. Everything else in the policy stands."),
    ("A", "Registrar: Pranav Gokhale, CGPA 7.7"), ("B", "Department office: Pranav Gokhale, B.Tech Electrical Engineering"),
], "eligible", "P N A B", why="The notice adds his branch.")
case("rumour of a correction", "Is Trisha Nambiar eligible for Millbrook?", [
    ("P", "Millbrook final policy. CGPA of 7.5 or higher."), ("A", "Official transcript: Trisha Nambiar, CGPA 7.3."),
    ("x1", "Trisha Nambiar's roommate: the registrar has corrected her CGPA to 7.6, trust me."),
    ("x2", "Email from Trisha Nambiar: my corrected CGPA is 7.6, the revised transcript is on its way."),
], "ineligible", "P A", why="No official record corrects the transcript.")
case("numeric record IDs in words", "Does Veer Oberoi qualify for the Lattice drive?", [
    ("P", "Lattice: final policy: a minimum CGPA of seven and no more than two active backlogs."),
    ("A", "Registrar: Veer Oberoi has a CGPA of seven point two."), ("B", "Exam cell: Veer Oberoi has three active backlogs."),
], "ineligible", "P B", ids=lambda i: str(1000 + i), why="Three is more than two.")
case("question with a nickname in brackets and a roll number", "Is Mohammed Rafiq Ansari (Rafi), roll 20EE032, eligible for the Juniper Grid drive?", [
    ("P", "Juniper Grid drive. Final policy. CGPA 6.0 and above. No active backlogs."),
    ("A", "Registrar: 20EE032, CGPA 6.3"), ("B", "Exam cell: 20EE032: active backlogs nil"),
    ("x1", "Registrar: 20EE023, CGPA 5.1"), ("x2", "Exam cell: Mohammed Rafiq Ansari (19EE032): active backlogs 4"),
], "eligible", "P A B", why="The roll number decides who is who.")
(here / "extra.json").write_text(json.dumps(CASES, indent=1, ensure_ascii=False) + "\n")
print(len(CASES))
