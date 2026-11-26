#!/usr/bin/env python3
"""Generates anonymized ISO-style engineering drawing PDFs & companion RFQ XLSX for testing."""
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
import openpyxl
import os

OUT = "/home/antigravity/ars-engine/public/samples"
os.makedirs(OUT, exist_ok=True)


def draw_frame_and_titleblock(c, w, h, part_no, title, client_code, material, mass_str, tol, ra, scale="1:2"):
    c.setLineWidth(1.2)
    c.rect(20, 20, w - 40, h - 40)
    # ISO Title block bottom-right
    tb_w, tb_h = 320, 95
    x0, y0 = w - 20 - tb_w, 20
    c.rect(x0, y0, tb_w, tb_h)
    c.line(x0, y0 + 32, x0 + tb_w, y0 + 32)
    c.line(x0, y0 + 64, x0 + tb_w, y0 + 64)
    c.line(x0 + 160, y0, x0 + 160, y0 + tb_h)

    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 8, y0 + 76, f"DWG NO: {part_no}")
    c.drawString(x0 + 168, y0 + 76, f"ACCOUNT: {client_code}")

    c.setFont("Helvetica", 9)
    c.drawString(x0 + 8, y0 + 44, f"TITLE: {title}")
    c.drawString(x0 + 168, y0 + 44, f"Material: {material}   Mass: {mass_str}")

    c.drawString(x0 + 8, y0 + 12, f"General Tol: {tol}   Surface: {ra}")
    c.drawString(x0 + 168, y0 + 12, f"Scale: {scale}   Projection: ISO-E")


def make_tube_pdf():
    w, h = landscape(A4)
    c = canvas.Canvas(os.path.join(OUT, "DWG-4410-TUBE.pdf"), pagesize=(w, h))
    draw_frame_and_titleblock(
        c, w, h,
        part_no="DWG-4410-TUBE",
        title="Formed Pneumatic Conduit",
        client_code="ACCT-104 (Rail Systems)",
        material="1.4571",
        mass_str="0.423 kg",
        tol="ISO 2768-mk",
        ra="Ra 12.5",
    )
    # Draw bent tube orthographic representation
    c.setLineWidth(2.0)
    c.line(90, 340, 560, 340)
    c.arc(540, 280, 600, 340, 0, 90)
    c.line(600, 210, 600, 310)
    c.setLineWidth(0.7)
    c.setFont("Helvetica", 10)
    c.drawString(90, 420, "Cross-section: Ro 12x1.5   DIN 2391   Material: 1.4571")
    c.drawString(90, 400, "Stretched length L=1059.4 mm   Bend radii: 4x R26   Angles: 2x 90°, 1x 35°")
    c.drawString(90, 380, "Ends deburred ISO 13715 -0.5/+0.3   2x M12x1.5 flare nut fit")
    c.drawString(280, 352, "921.2 ±0.5")
    c.drawString(610, 260, "107.0")
    c.save()


def make_tube_xlsx():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "RFQ_Sheet"
    ws["B2"] = "BUYER ACCOUNT: ACCT-104"
    ws["E2"] = "RFQ Ref: RFQ-2026-4410"
    headers = [
        "Article Number", "Description", "Technical Note",
        "Qty 1", "Qty 2", "Qty 3", "Qty 4", "Qty 5", "Qty 6", "Qty 7", "Unit"
    ]
    for idx, h in enumerate(headers, start=2):
        ws.cell(row=5, column=idx, value=h)
    row_vals = [
        "DWG-4410-TUBE",
        "TUBE RO 12x1.5x1070.5 mm  MAT: 1.4541",
        "CNC bending & end machining on free-issue material (materiał powierzony)",
        1, 5, 10, 15, 20, 50, 100, "pcs"
    ]
    for idx, v in enumerate(row_vals, start=2):
        ws.cell(row=6, column=idx, value=v)
    wb.save(os.path.join(OUT, "RFQ-4410-SPEC.xlsx"))


def make_frame_pdf():
    w, h = landscape(A4)
    c = canvas.Canvas(os.path.join(OUT, "DWG-7820-FRAME.pdf"), pagesize=(w, h))
    draw_frame_and_titleblock(
        c, w, h,
        part_no="DWG-7820-FRAME",
        title="Welded Slitter Support Stand",
        client_code="ACCT-208 (Industrial Drives)",
        material="S355",
        mass_str="87.3 kg",
        tol="ISO 2768-m",
        ra="Ra 6.3",
        scale="1:10",
    )
    # Draw frame schematic
    c.setLineWidth(1.8)
    c.rect(70, 210, 240, 280)
    c.line(70, 350, 310, 350)
    c.line(190, 210, 190, 490)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(350, 515, "ASSEMBLY BOM (Per 1 Stand — Powder Coat RAL 5018):")
    bom = [
        "1  50x50x3x1415   Qty: 5",
        "2  50x50x3x750    Qty: 4",
        "3  50x50x3x1150   Qty: 4",
        "4  150x100x3x360  Qty: 4",
        "5  50x50x3x327    Qty: 4",
        "6  50x50x3x396    Qty: 2",
        "7  50x50x3x474    Qty: 4  (45° miter)",
        "8  50x50x3x410    Qty: 4  (25° miter)",
        "9  Plate 8mm S355 180x140   Qty: 8  (4x M10, 8x Ø11)",
        "10 Gusset Trapezoid 5mm     Qty: 8  [SUB-DWG REQUIRED]",
    ]
    c.setFont("Helvetica", 9)
    y = 495
    for line in bom:
        c.drawString(350, y, line)
        y -= 16
    c.drawString(70, 175, "Overall envelope: 1515x1250x525 mm   Welding ISO 3834   Coating: RAL 5018")
    c.save()


def make_block_pdf():
    w, h = landscape(A4)
    c = canvas.Canvas(os.path.join(OUT, "DWG-3090-BLOCK.pdf"), pagesize=(w, h))
    draw_frame_and_titleblock(
        c, w, h,
        part_no="DWG-3090-BLOCK",
        title="5-Axis Mitered Manifold Block",
        client_code="ACCT-312 (Fluid Control)",
        material="6082",
        mass_str="0.295 kg",
        tol="ISO 2768-f",
        ra="Ra 1.6",
        scale="1:1",
    )
    c.setLineWidth(1.8)
    c.rect(110, 250, 180, 160)
    c.circle(155, 330, 18)
    c.circle(245, 330, 18)
    c.setFont("Helvetica", 10)
    c.drawString(90, 460, "Envelope: 50x50x44 mm   Material: AW-6082-T6   Precision: ±0.02 mm   H7 bore")
    c.drawString(90, 440, "Features: 2x Ø18 H7 bores, 4x M8x1.25 tapped holes, 2x 65° compound miter faces, 6x R3 fillets")
    c.drawString(90, 420, "Finish: Clear anodizing 15 um")
    c.save()


def make_shaft_pdf():
    w, h = landscape(A4)
    c = canvas.Canvas(os.path.join(OUT, "DWG-9150-SHAFT.pdf"), pagesize=(w, h))
    draw_frame_and_titleblock(
        c, w, h,
        part_no="DWG-9150-SHAFT",
        title="Stepped Drive Spindle",
        client_code="ACCT-419 (Motion Tech)",
        material="42CrMo4",
        mass_str="1.840 kg",
        tol="ISO 2768-f",
        ra="Ra 0.8",
        scale="1:1",
    )
    c.setLineWidth(1.8)
    c.rect(90, 300, 140, 46)
    c.rect(230, 290, 210, 66)
    c.rect(440, 306, 95, 34)
    c.setFont("Helvetica", 10)
    c.drawString(90, 430, "Turned envelope: Ø38x265 mm   Material: 42CrMo4 QT   Hardening 54 HRC + cylindrical grinding")
    c.drawString(90, 410, "Features: Ø38 k6, Ø28 h6, M20x1.5 thread, DIN 6885 keyway 8x7x50, ±0.015 mm, 4x 1.5x45° chamfers")
    c.save()


if __name__ == "__main__":
    make_tube_pdf()
    make_tube_xlsx()
    make_frame_pdf()
    make_block_pdf()
    make_shaft_pdf()
    print("Generated clean anonymized engineering samples in", OUT)
