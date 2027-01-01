"""Invented reports in the layouts that real ones use, for the tests. Run: uv run --with reportlab python test/fixtures/make.py
1 wording: the auditor writes "Testing of the control activity disclosed that ...", a qualified opinion, results centred.
2 extra column after the results, a bare "Exceptions noted." with the finding in the test column, a cell cut by the page break.
3 no findings, a control about "exceptions noted" in vendor reviews, a note printed across two cells."""
import pathlib
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Table, TableStyle
HERE = pathlib.Path(__file__).parent; P = ParagraphStyle("p", fontName="Helvetica", fontSize=8, leading=10); C = ParagraphStyle("c", parent=P, alignment=1); B = ParagraphStyle("b", parent=P, fontSize=10, leading=14, spaceAfter=8)
def doc(name, title, front, tables):
    flow = [Paragraph(title, B), PageBreak()] + [Paragraph(x, B) for x in front]
    for head, rows, widths, style in tables: flow += [PageBreak(), Table([[Paragraph(h, C) for h in head]] + [[Paragraph(c, C if j == len(r) - 1 and "centre" in style else P) for j, c in enumerate(r)] for r in rows], colWidths=widths, repeatRows=1, style=TableStyle([("GRID", (0, 0), (-1, -1), .4, "grey"), ("VALIGN", (0, 0), (-1, -1), "TOP")] + style.get("spans", [])))]
    SimpleDocTemplate(str(HERE / name), pagesize=letter, leftMargin=40, rightMargin=40, title=title, invariant=1).build(flow)
OPIN = "Independent Service Auditor's Report. Trust services criteria relevant to security, availability, processing integrity, confidentiality, or privacy are set forth in TSP section 100. "
H = ["Control #", "Control Activity Specified by the Service Organization", "Test Applied by the Service Auditor", "Test Results"]; W = [55, 160, 190, 125]; OK = "No exceptions noted."
doc("lakeside.pdf", "LAKESIDE PAYROLL INC. SOC 2 TYPE 2 REPORT ON CONTROLS RELEVANT TO SECURITY MARCH 1, 2025, TO FEBRUARY 28, 2026", [OPIN, "Basis for Qualified Opinion. Lakeside states in its description that access is reviewed every quarter. The reviews were not performed.", "In our opinion, except for the matter described in the preceding paragraph, in all material respects, the description presents the system."],
    [(H, [["CC6.1.1", "Access needs a unique account.", "Inspected the account list to determine that accounts were unique.", OK], ["CC6.2.1", "Access is reviewed every quarter.", "Inspected the reviews for a sample of quarters.", "The test of the control activity disclosed that three of the twelve monthly lists of users were never checked."], ["CC6.3.1", "Access is reviewed by managers.", "Inspected the reviews.", "Refer to the test results of control activity CC6.2.1."], ["CC7.4.1", "Incidents are handled.", "Inspected the incident list.", "Testing of the control activity disclosed that no incidents were reported in the months tested."], ["CC8.1.1", "Changes are approved.", "Inspected a sample of changes.", OK]], W, {"centre": 1})])
doc("quarry.pdf", "QUARRY LOGISTICS LTD. SOC 2 TYPE 2 REPORT RELEVANT TO SECURITY MARCH 1, 2025 TO FEBRUARY 28, 2026", [OPIN, "Basis for Qualified Opinion. Quarry states in its description that access ends with employment. Controls over this were not operating effectively.", "Opinion. In our opinion, in all material respects, the description presents the system. Emphasis of Matter. One control did not operate."],
    [(H, [["CC6.2.1", "Access ends with employment.", "Inspected a sample of leavers.", "Testing of the control activity disclosed that six of nine leavers could still sign in a week later."]], W, {})])
H3 = H + ["Management's Response"]; rows = [[f"CC{6 + i // 20}.{i // 10 % 2 + 1}.{i % 10 + 1}", "A control about ladders. " * 3, "Inspected the ladders and the list of ladders. " * 2, f"Ladder {i} had a broken rung." if i % 7 == 3 else OK, "It was mended." if i % 7 == 3 else ""] for i in range(40)]
doc("orchard.pdf", "ORCHARD TOOLS INC. SOC 2 TYPE 2 REPORT RELEVANT TO SECURITY MARCH 1, 2025 TO FEBRUARY 28, 2026", [OPIN, "In our opinion, in all material respects, the description presents the system."], [(H3, rows, [50, 130, 160, 100, 95], {})])
doc("meadow.pdf", "MEADOW BOOKINGS LTD. SOC 2 TYPE 2 REPORT RELEVANT TO SECURITY MARCH 1, 2025 TO FEBRUARY 28, 2026", [OPIN, "In our opinion, in all material respects, a. the description presents the system. b. the controls were suitably designed. c. Except for the matter described above, the controls operated effectively."],
    [(H, [["CC6.1.1", "Doors are locked.", "Inspected the doors.", OK]], W, {}), (["Control #", "Control Activity"], [["CC7.1.1", "Windows are shut. " * 9]], [55, 475], {}), (H, [["CC8.1.1", "Gates are shut.", "Inspected the gates.", OK]], W, {})])
H2 = ["Control Number", "Description of Controls", "Test of Effectiveness", "Test Result", "Applicable Criteria"]; filler = [[f"CC5.{i % 3 + 1}.{i}", "A policy is kept and reviewed each year. " * 3, "Inspected the policy to determine that it was kept and reviewed each year. " * 2, OK, "CC5.1; CC5.2"] for i in range(1, 13)]
doc("harbour.pdf", "HARBOUR MAPS LTD. SOC 2 TYPE 2 REPORT RELEVANT TO SECURITY AND CONFIDENTIALITY FOR THE PERIOD JUNE 1, 2025 TO MAY 31, 2026", [OPIN, "In our opinion, in all material respects, the description presents the system."],
    [(H2, [["CC1.4.2", "Training is given within a month.", "Inspected the training forms. Two of the 30 people sampled had not finished the course after ten weeks.", "Exceptions noted.", "CC1.4; CC2.2"]] + filler, [55, 150, 170, 80, 75], {})])
doc("birch.pdf", "BIRCH CLINIC SOFTWARE SOC 2 TYPE 2 REPORT RELATED TO SECURITY JANUARY 1, 2025 TO DECEMBER 31, 2025", [OPIN, "In our opinion, in all material respects, the description presents the system. The phrase \"No exceptions noted.\" marks a test without deviations. Any phrase other than this constitutes an exception noted in the matrices."],
    [(H, [["CC9.2.1", "Exceptions noted in vendor risk assessments are evaluated.", "Inspected the assessments to determine that exceptions noted in them were evaluated.", OK], ["CC1.1.1", "New hires sign the code of conduct.", "Inspected the list of employees hired and determined that no employees were hired during the period; therefore, no testing of operating effectiveness was performed.", ""], ["CC6.4.1", "Entry to the office needs a badge.", "Inspected the badge system.", OK]], W, {"spans": [("SPAN", (2, 2), (3, 2))]})])
from reportlab.pdfgen import canvas
c = canvas.Canvas(str(HERE / "sideways.pdf"), pagesize=letter, invariant=1)
for _ in range(3):
    c.rotate(90)
    for y in range(40): c.drawString(40, -40 - y * 14, "SOC 2 report. Trust services criteria. This page was scanned the wrong way round.")
    c.showPage()
c.save()
