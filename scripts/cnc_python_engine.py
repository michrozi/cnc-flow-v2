#!/usr/bin/env python3
"""
CNC Flow — Universal Python Engineering Parser, Physics Estimator & Finite Capacity Solver
Zero hardcoded part IDs. Parses arbitrary CAD PDFs + optional RFQ XLSX/CSV, computes
metallurgical mass & feature-based cycle estimates, encodes 8D vectors, and solves finite
multi-machine shop schedules with operator multitasking constraints.
"""
import base64
import csv
import io
import json
import math
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

from pypdf import PdfReader
import openpyxl

# ---------------------------------------------------------------------------
# 1. Metallurgical & Material Database (Density g/cm3, Machinability k_m, PLN/kg)
# ---------------------------------------------------------------------------
ALLOY_DB = {
    "1.4571": {"family": "stainless", "rho": 7.98, "km": 0.52, "pln_kg": 27.5, "lead_d": 5},
    "316TI":  {"family": "stainless", "rho": 7.98, "km": 0.52, "pln_kg": 27.5, "lead_d": 5},
    "1.4541": {"family": "stainless", "rho": 7.92, "km": 0.54, "pln_kg": 25.0, "lead_d": 5},
    "321":    {"family": "stainless", "rho": 7.92, "km": 0.54, "pln_kg": 25.0, "lead_d": 5},
    "1.4404": {"family": "stainless", "rho": 7.98, "km": 0.55, "pln_kg": 26.5, "lead_d": 5},
    "316L":   {"family": "stainless", "rho": 7.98, "km": 0.55, "pln_kg": 26.5, "lead_d": 5},
    "1.4301": {"family": "stainless", "rho": 7.90, "km": 0.58, "pln_kg": 21.5, "lead_d": 4},
    "304":    {"family": "stainless", "rho": 7.90, "km": 0.58, "pln_kg": 21.5, "lead_d": 4},
    "1.4305": {"family": "stainless", "rho": 7.90, "km": 0.74, "pln_kg": 22.5, "lead_d": 4},
    "42CRMO4": {"family": "alloy_steel", "rho": 7.85, "km": 0.68, "pln_kg": 13.8, "lead_d": 6},
    "1.7225":  {"family": "alloy_steel", "rho": 7.85, "km": 0.68, "pln_kg": 13.8, "lead_d": 6},
    "16MNCR5": {"family": "alloy_steel", "rho": 7.85, "km": 0.75, "pln_kg": 12.4, "lead_d": 6},
    "1.2379":  {"family": "tool_steel",  "rho": 7.70, "km": 0.44, "pln_kg": 34.0, "lead_d": 7},
    "C45":     {"family": "carbon_steel", "rho": 7.85, "km": 0.95, "pln_kg": 8.4, "lead_d": 3},
    "1.0503":  {"family": "carbon_steel", "rho": 7.85, "km": 0.95, "pln_kg": 8.4, "lead_d": 3},
    "S355J2":  {"family": "structural", "rho": 7.85, "km": 1.00, "pln_kg": 6.8, "lead_d": 4},
    "S355":    {"family": "structural", "rho": 7.85, "km": 1.00, "pln_kg": 6.8, "lead_d": 4},
    "S235JR":  {"family": "structural", "rho": 7.85, "km": 1.08, "pln_kg": 6.2, "lead_d": 3},
    "S235":    {"family": "structural", "rho": 7.85, "km": 1.08, "pln_kg": 6.2, "lead_d": 3},
    "AW-6082": {"family": "aluminum", "rho": 2.70, "km": 1.75, "pln_kg": 26.5, "lead_d": 3},
    "6082":    {"family": "aluminum", "rho": 2.70, "km": 1.75, "pln_kg": 26.5, "lead_d": 3},
    "6061":    {"family": "aluminum", "rho": 2.70, "km": 1.75, "pln_kg": 26.0, "lead_d": 3},
    "7075":    {"family": "aluminum", "rho": 2.81, "km": 1.60, "pln_kg": 38.0, "lead_d": 4},
    "5754":    {"family": "aluminum", "rho": 2.66, "km": 1.70, "pln_kg": 25.0, "lead_d": 3},
    "CUZN39PB3": {"family": "brass", "rho": 8.47, "km": 2.10, "pln_kg": 42.0, "lead_d": 4},
    "CW614N":    {"family": "brass", "rho": 8.47, "km": 2.10, "pln_kg": 42.0, "lead_d": 4},
    "POM-C":     {"family": "polymer", "rho": 1.41, "km": 2.40, "pln_kg": 32.0, "lead_d": 2},
}


def detect_material(text: str):
    upper = text.upper()
    # Prefer explicit "Material: X" or "MAT: X" first
    explicit = re.findall(r"(?:MATERIAL|MAT\.?|MATERIAŁ)\s*[:=]\s*([A-Z0-9\.\-]+)", upper)
    for cand in explicit:
        for key, meta in ALLOY_DB.items():
            if key in cand:
                return key, meta
    for key, meta in ALLOY_DB.items():
        if re.search(rf"(?<![A-Z0-9]){re.escape(key)}(?![A-Z0-9])", upper):
            return key, meta
    return "S355", ALLOY_DB["S355"]


def parse_companion_sheet(sheet_bytes: bytes, sheet_name: str):
    """Parses optional companion .xlsx or .csv RFQ specification."""
    rows = []
    lower_name = (sheet_name or "").lower()
    if lower_name.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(sheet_bytes), data_only=True)
        ws = wb.active
        for r in ws.iter_rows(values_only=True):
            cleaned = [str(c).strip() for c in r if c is not None and str(c).strip() != ""]
            if cleaned:
                rows.append(cleaned)
    else:
        decoded = sheet_bytes.decode("utf-8", errors="ignore")
        for r in csv.reader(io.StringIO(decoded)):
            cleaned = [c.strip() for c in r if c.strip()]
            if cleaned:
                rows.append(cleaned)

    flat_text = " | ".join(" ".join(r) for r in rows)
    mat_code, _ = detect_material(flat_text) if any(
        k in flat_text.upper() for k in ALLOY_DB
    ) else (None, None)

    # Extract length from DxTxL or L=...
    rfq_len = None
    m_tube_len = re.search(
        r"(?:RO|RURA|TUBE)\s*\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?\s*[x×]\s*(\d+(?:\.\d+)?)",
        flat_text,
        re.IGNORECASE,
    )
    if m_tube_len:
        rfq_len = float(m_tube_len.group(1))
    else:
        m_l = re.search(r"L\s*=\s*(\d+(?:\.\d+)?)", flat_text, re.IGNORECASE)
        if m_l:
            rfq_len = float(m_l.group(1))

    # Extract integer quantity tiers from row cells
    tiers = []
    for r in rows:
        nums = []
        for cell in r:
            if re.fullmatch(r"\d{1,5}", cell):
                v = int(cell)
                if 1 <= v <= 10000:
                    nums.append(v)
        if len(nums) >= 3:
            tiers = sorted(list(dict.fromkeys(nums)))
            break

    free_issue = bool(
        re.search(r"free[\-\s]?issue|powierzony|customer[\-\s]?supplied", flat_text, re.IGNORECASE)
    )
    acct_match = re.search(r"(ACCT-\d{3,5})", flat_text.upper())

    return {
        "sheet_name": sheet_name,
        "flat_text": flat_text[:500],
        "material": mat_code,
        "length_mm": rfq_len,
        "tiers": tiers,
        "free_issue": free_issue,
        "account": acct_match.group(1) if acct_match else None,
    }


def parse_pdf_and_rfq(pdf_bytes: bytes, filename: str, sheet_bytes: bytes = None, sheet_name: str = None):
    t0 = time.perf_counter()
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages = len(reader.pages)
    text_chunks = [p.extract_text() or "" for p in reader.pages]
    raw_text = "\n".join(text_chunks).strip()
    char_count = len(raw_text)

    # Titleblock metadata extraction
    m_part = re.search(r"(?:DWG\s*NO|PART\s*NO|NR\s*RYS\.?|RYSUNEK)\s*[:=]\s*([A-Z0-9\-_\/]+)", raw_text, re.I)
    part_number = m_part.group(1).strip() if m_part else re.sub(r"\.pdf$", "", filename, flags=re.I)

    m_acct = re.search(r"(?:ACCOUNT|CLIENT|KLIENT|BUYER)\s*[:=]\s*([A-Z0-9\-_]+)", raw_text, re.I)
    account_code = m_acct.group(1).strip() if m_acct else "ACCT-GEN"

    mat_code, mat_meta = detect_material(raw_text)
    rho = mat_meta["rho"]
    km = mat_meta["km"]

    m_stated_mass = re.search(r"(?:Mass|Masa|Weight)\s*[:=]?\s*(\d+(?:[\.,]\d+)?)\s*kg", raw_text, re.I)
    stated_mass_kg = float(m_stated_mass.group(1).replace(",", ".")) if m_stated_mass else None

    m_tol = re.search(r"(ISO\s*2768\s*-\s*[A-Za-z]+|±\s*0\.\d+\s*mm)", raw_text, re.I)
    tolerance = m_tol.group(1) if m_tol else "ISO 2768-m"
    tight_tol = bool(re.search(r"±\s*0\.0[1-5]|ISO\s*2768\s*-\s*f|[Hhkjs][67]\b", raw_text))

    m_ra = re.search(r"Ra\s*(\d+(?:[\.,]\d+)?)", raw_text, re.I)
    ra_val = float(m_ra.group(1).replace(",", ".")) if m_ra else 6.3
    surface_ra = f"Ra {ra_val:g}"
    fine_ra = ra_val <= 1.6

    # Feature token counting
    tapped_matches = re.findall(r"(?:(\d+)\s*[x×]\s*)?M(\d+(?:\.\d+)?)", raw_text)
    thread_count = sum(int(q) if q else 1 for q, _ in tapped_matches)

    bore_matches = re.findall(r"(?:(\d+)\s*[x×]\s*)?[Ø⌀](\d+(?:\.\d+)?)", raw_text)
    hole_count = sum(int(q) if q else 1 for q, _ in bore_matches)

    angle_matches = re.findall(r"(?:(\d+)\s*[x×]\s*)?(\d+)\s*°", raw_text)
    angle_count = sum(int(q) if q else 1 for q, deg in angle_matches if int(deg) not in (90, 180))

    bend_radii = re.findall(r"(?:(\d+)\s*[x×]\s*)?R(\d+(?:\.\d+)?)", raw_text)
    bend_count = sum(int(q) if q else 1 for q, _ in bend_radii)

    has_coating = bool(re.search(r"RAL\s*\d{4}|anodiz|oxyda|cynk|powder\s*coat|malowan", raw_text, re.I))
    has_hardening = bool(re.search(r"\d{2}\s*HRC|hartowan|grind|szlif", raw_text, re.I))
    has_keyway = bool(re.search(r"DIN\s*6885|keyway|rowek\s*wpust", raw_text, re.I))
    missing_sub_dwg = bool(re.search(r"SUB-DWG\s*REQUIRED|missing\s*drawing|brak\s*rysunku", raw_text, re.I))

    # Archetype & Physics Geometry Solver
    bom_profiles = re.findall(
        r"(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?).*?(?:Qty|szt\.?|pcs)\s*[:=]?\s*(\d+)",
        raw_text,
        re.I,
    )
    bom_plates = re.findall(
        r"Plate\s*(\d+(?:\.\d+)?)\s*mm.*?(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?).*?(?:Qty|szt\.?|pcs)\s*[:=]?\s*(\d+)",
        raw_text,
        re.I,
    )
    tube_match = re.search(
        r"(?:Ro|Rura|Tube|PIPE)\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)", raw_text, re.I
    )
    turned_match = re.search(
        r"(?:Turned\s*envelope\s*[:=]?\s*)?[Ø⌀]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm",
        raw_text,
        re.I,
    )
    block_match = re.search(
        r"(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm",
        raw_text,
        re.I,
    )

    warnings = []
    if char_count < 25:
        warnings.append("Low vector text density (<25 chars) — verify raster/OCR dimensions.")
    if missing_sub_dwg:
        warnings.append("BOM references child item marked [SUB-DWG REQUIRED] — verify sub-component geometry.")

    if len(bom_profiles) >= 2:
        category = "welded_frame"
        total_len_mm = 0.0
        vol_cm3 = 0.0
        max_cross = 50.0
        for b_s, h_s, t_s, l_s, q_s in bom_profiles:
            b, h, t, length, qty = float(b_s), float(h_s), float(t_s), float(l_s), int(q_s)
            max_cross = max(max_cross, b, h)
            area_mm2 = b * h - max(0.0, (b - 2 * t)) * max(0.0, (h - 2 * t))
            total_len_mm += length * qty
            vol_cm3 += (area_mm2 * length * qty) / 1000.0
        for th_s, w_s, l_s, q_s in bom_plates:
            th, pw, pl, pq = float(th_s), float(w_s), float(l_s), int(q_s)
            vol_cm3 += (th * pw * pl * pq) / 1000.0
        calc_mass_kg = round((vol_cm3 * rho) / 1000.0, 3)
        mass_kg = stated_mass_kg if stated_mass_kg else calc_mass_kg
        dimensions = f"BOM {len(bom_profiles)} profiles ({total_len_mm/1000.0:.2f} m) + {len(bom_plates)} plates"
        setup_min = round(65 + 4.0 * len(bom_profiles) + (10 if has_coating else 0), 1)
        prog_min = round(75 + 5.0 * (len(bom_profiles) + len(bom_plates)), 1)
        lathe_min = 0.0
        mill_min = round((total_len_mm / 320.0 + 1.8 * thread_count + 0.9 * hole_count + 2.5 * angle_count) / km, 1)
        v_type = [0.0, 1.0, 0.25, 0.0]

    elif tube_match:
        category = "tube_cnc"
        od = float(tube_match.group(1))
        wall = float(tube_match.group(2))
        m_len = re.search(r"L\s*=\s*(\d+(?:\.\d+)?)", raw_text, re.I)
        total_len_mm = float(m_len.group(1)) if m_len else 1000.0
        max_cross = od
        id_mm = max(0.0, od - 2.0 * wall)
        area_mm2 = (math.pi / 4.0) * (od ** 2 - id_mm ** 2)
        vol_cm3 = (area_mm2 * total_len_mm) / 1000.0
        calc_mass_kg = round((vol_cm3 * rho) / 1000.0, 3)
        mass_kg = stated_mass_kg if stated_mass_kg else calc_mass_kg
        dimensions = f"Ro {od:g}x{wall:g} L={total_len_mm:g} mm"
        setup_min = round(35 + 2.5 * min(6, bend_count), 1)
        prog_min = round(45 + 3.0 * min(6, bend_count + angle_count), 1)
        lathe_min = round((1.2 + 0.35 * max(1, thread_count)) / km, 1)
        mill_min = round((1.4 + 0.35 * bend_count + 0.25 * angle_count + total_len_mm / 1800.0) / km, 1)
        v_type = [1.0, 0.0, 0.15, 0.2]

    elif turned_match:
        category = "turned_shaft"
        dia = float(turned_match.group(1))
        total_len_mm = float(turned_match.group(2))
        max_cross = dia
        bar_vol_cm3 = ((math.pi / 4.0) * (dia ** 2) * total_len_mm) / 1000.0
        # Stepped shafts typically retain ~68% of bar stock volume
        vol_cm3 = bar_vol_cm3 * 0.68
        calc_mass_kg = round((vol_cm3 * rho) / 1000.0, 3)
        mass_kg = stated_mass_kg if stated_mass_kg else calc_mass_kg
        dimensions = f"Ø{dia:g}x{total_len_mm:g} mm"
        setup_min = round(30 + (10 if tight_tol else 0) + (5 if has_keyway else 0), 1)
        prog_min = round(35 + (12 if has_keyway else 0) + (8 if has_hardening else 0), 1)
        removed_cm3 = bar_vol_cm3 * 0.32
        lathe_min = round((1.5 + removed_cm3 / 18.0 + 0.8 * thread_count + (2.2 if tight_tol else 0) + (2.5 if has_hardening else 0)) / km, 1)
        mill_min = round(((2.4 if has_keyway else 0.0) + 0.4 * angle_count) / km, 1)
        v_type = [0.0, 0.0, 0.15 if mill_min > 0 else 0.0, 1.0]

    elif block_match:
        category = "milled_block"
        ax, bx, cx = float(block_match.group(1)), float(block_match.group(2)), float(block_match.group(3))
        dims_sorted = sorted([ax, bx, cx], reverse=True)
        total_len_mm = dims_sorted[0]
        max_cross = dims_sorted[1]
        billet_cm3 = (ax * bx * cx) / 1000.0
        vol_cm3 = billet_cm3 * 0.78
        calc_mass_kg = round((vol_cm3 * rho) / 1000.0, 3)
        mass_kg = stated_mass_kg if stated_mass_kg else calc_mass_kg
        dimensions = f"{ax:g}x{bx:g}x{cx:g} mm"
        setup_min = round(35 + (15 if angle_count > 0 else 0) + (5 if tight_tol else 0), 1)
        prog_min = round(40 + 6.0 * angle_count + 3.0 * thread_count + (10 if tight_tol else 0), 1)
        removed_cm3 = billet_cm3 * 0.35
        lathe_min = 0.0
        mill_min = round((2.5 + removed_cm3 / 14.0 + 1.4 * hole_count + 1.1 * thread_count + 2.2 * angle_count + (2.0 if tight_tol else 0)) / km, 1)
        v_type = [0.0, 0.0, 1.0, 0.0]

    else:
        category = "milled_general"
        total_len_mm = 120.0
        max_cross = 45.0
        vol_cm3 = 85.0
        calc_mass_kg = round((vol_cm3 * rho) / 1000.0, 3)
        mass_kg = stated_mass_kg if stated_mass_kg else calc_mass_kg
        dimensions = "Custom CAD Geometry"
        setup_min = 40.0
        prog_min = 50.0
        lathe_min = round(1.5 / km, 1)
        mill_min = round((4.5 + 0.8 * (hole_count + thread_count)) / km, 1)
        v_type = [0.0, 0.0, 0.8, 0.3]

    # Raw stock mass (including ~18% kerf/chuck allowance) * PLN/kg
    raw_material_pln = round(max(1.5, mass_kg * 1.18 * mat_meta["pln_kg"]), 2)
    coop_days = 5 if (has_coating or has_hardening) else 0
    steel_lead_days = mat_meta["lead_d"] + (3 if category == "welded_frame" else 0)

    # Companion RFQ sheet reconciliation
    discrepancies = []
    tiers = [1, 5, 10, 25, 50, 100]
    free_issue = False
    rfq_summary = None
    if sheet_bytes:
        rfq_summary = parse_companion_sheet(sheet_bytes, sheet_name or "rfq.xlsx")
        if rfq_summary["tiers"]:
            tiers = rfq_summary["tiers"]
        if rfq_summary["free_issue"]:
            free_issue = True
        if rfq_summary["account"] and account_code == "ACCT-GEN":
            account_code = rfq_summary["account"]
        if rfq_summary["material"] and rfq_summary["material"] != mat_code:
            discrepancies.append({
                "field": "Material Grade",
                "pdf_value": mat_code,
                "rfq_value": rfq_summary["material"],
                "delta": f"PDF specifies {mat_code} vs RFQ {rfq_summary['material']}",
            })
        if rfq_summary["length_mm"] is not None and abs(rfq_summary["length_mm"] - total_len_mm) >= 0.5:
            diff = rfq_summary["length_mm"] - total_len_mm
            discrepancies.append({
                "field": "Cut Length (mm)",
                "pdf_value": f"{total_len_mm:g} mm",
                "rfq_value": f"{rfq_summary['length_mm']:g} mm",
                "delta": f"{diff:+.1f} mm ({(diff / max(1.0, total_len_mm)) * 100:+.2f}%)",
            })

    for d in discrepancies:
        warnings.append(f"Spec conflict [{d['field']}]: PDF={d['pdf_value']} vs XLSX={d['rfq_value']} ({d['delta']})")

    # 8D Normalized Feature Embedding
    norm_cross = round(min(1.5, max_cross / 100.0), 3)
    norm_len = round(min(1.5, math.log10(max(10.0, total_len_mm)) / 4.0), 3)
    mach_diff = round(min(1.5, 0.70 / km), 3)
    feat_comp = round(
        min(
            1.5,
            0.15
            + 0.06 * min(10, hole_count + thread_count)
            + 0.10 * min(6, angle_count + bend_count)
            + (0.25 if tight_tol else 0.0)
            + (0.20 if fine_ra else 0.0)
            + (0.25 if (has_coating or has_hardening) else 0.0),
        ),
        3,
    )
    vec = [v_type[0], v_type[1], v_type[2], v_type[3], norm_cross, norm_len, mach_diff, feat_comp]

    elapsed_ms = max(1, round((time.perf_counter() - t0) * 1000))

    return {
        "engine": "python-3.12-pypdf-physics",
        "filename": filename,
        "pages": pages,
        "extracted_chars": char_count,
        "raw_excerpt": raw_text[:650],
        "part_number": part_number,
        "customer": account_code,
        "material": mat_code,
        "material_family": mat_meta["family"],
        "density_g_cm3": rho,
        "machinability_k": km,
        "category": category,
        "dimensions": dimensions,
        "mass_kg": mass_kg,
        "calc_mass_kg": calc_mass_kg,
        "volume_cm3": round(vol_cm3, 2),
        "tolerance": tolerance,
        "surface_ra": surface_ra,
        "features": {
            "holes": hole_count,
            "threads": thread_count,
            "angles_miters": angle_count,
            "bends_radii": bend_count,
            "tight_tolerance": tight_tol,
            "fine_ra": fine_ra,
            "coating_or_heat": has_coating or has_hardening,
            "missing_sub_dwg": missing_sub_dwg,
        },
        "defaults": {
            "setup_min": setup_min,
            "prog_min": prog_min,
            "lathe_min": lathe_min,
            "mill_min": mill_min,
            "material_pln": raw_material_pln,
            "free_issue": free_issue,
            "tiers": tiers,
            "steel_lead_days": steel_lead_days,
            "coop_days": coop_days,
        },
        "discrepancies": discrepancies,
        "warnings": warnings,
        "vec": vec,
        "latency_ms": elapsed_ms,
    }


# ---------------------------------------------------------------------------
# 2. Finite Capacity & Operator Multitasking Discrete Solver
# ---------------------------------------------------------------------------
def solve_finite_schedule(payload: dict):
    t0 = time.perf_counter()
    params = payload.get("params", {})
    db_machines = payload.get("machines", [])
    orders = payload.get("work_orders", [])

    lathes_target = max(1, int(params.get("lathes", 2)))
    mills_target = max(1, int(params.get("mills", 7)))
    shifts = max(1, int(params.get("shifts", 2)))
    shift_min = max(60, int(params.get("shift_min", 450)))
    oee_pct = max(20, min(100, float(params.get("oee_pct", 85))))
    ops_per_shift = max(1, int(params.get("operators_per_shift", 4)))
    absent_ops = max(0, int(params.get("absent_ops", 0)))
    t_1to1 = float(params.get("t_1to1", 2.0))
    t_1to2 = float(params.get("t_1to2", 8.0))
    lead_buffer = int(params.get("lead_buffer_days", 0))
    coop_buffer = int(params.get("coop_buffer_days", 0))

    eff_day_min = round(shifts * shift_min * (oee_pct / 100.0), 1)
    avail_ops = max(1, ops_per_shift - absent_ops)
    daily_op_pool_min = round(avail_ops * shifts * shift_min, 1)

    # Build active machine pool honoring D1 online status + dynamic slider scaling
    lathe_pool = []
    db_lathes = [m for m in db_machines if m["machine_type"] == "lathe"][:lathes_target]
    for m in db_lathes:
        lathe_pool.append({"id": m["id"], "type": "lathe", "label": m["label"], "online": bool(m["online"]), "cursor_min": 0.0})
    for idx in range(len(db_lathes) + 1, lathes_target + 1):
        lathe_pool.append({"id": f"L{idx}", "type": "lathe", "label": f"CNC Lathe L{idx}", "online": True, "cursor_min": 0.0})

    mill_pool = []
    db_mills = [m for m in db_machines if m["machine_type"] == "mill"][:mills_target]
    for m in db_mills:
        mill_pool.append({"id": m["id"], "type": "mill", "label": m["label"], "online": bool(m["online"]), "cursor_min": 0.0})
    for idx in range(len(db_mills) + 1, mills_target + 1):
        mill_pool.append({"id": f"M{idx}", "type": "mill", "label": f"VMC Mill M{idx}", "online": True, "cursor_min": 0.0})

    all_machines = lathe_pool + mill_pool

    sorted_orders = sorted(orders, key=lambda w: (0 if w.get("status") == "running" else 1, int(w.get("priority", 50))))

    # First pass: compute total operator attention demand vs operator pool to model crew contention
    raw_op_min = 0.0
    raw_spindle_min = 0.0
    for wo in sorted_orders:
        if wo.get("status") == "completed":
            continue
        rem_qty = max(0, int(wo["qty"]) - int(wo.get("qty_ok", 0)))
        setup_rem = 0.0 if int(wo.get("qty_ok", 0)) > 0 else float(wo["setup_min"])
        run_m = setup_rem + rem_qty * float(wo["cycle_min"])
        cyc = float(wo["cycle_min"])
        ratio = 1.0 if cyc <= t_1to1 else (0.5 if cyc < t_1to2 else 0.33)
        raw_spindle_min += run_m
        raw_op_min += run_m * ratio

    online_count = max(1, sum(1 for m in all_machines if m["online"]))
    min_spindle_days = max(1.0, raw_spindle_min / max(1.0, online_count * eff_day_min))
    min_op_days = raw_op_min / max(1.0, daily_op_pool_min)
    op_stretch = round(max(1.0, min_op_days / min_spindle_days), 3)

    gantt_blocks = []
    scheduled_orders = []

    for wo in sorted_orders:
        mtype = wo["machine_type"]
        pool = [m for m in (lathe_pool if mtype == "lathe" else mill_pool) if m["online"]]
        if not pool:
            # Fallback if user took every machine of a type offline
            pool = lathe_pool if mtype == "lathe" else mill_pool

        cyc = float(wo["cycle_min"])
        if cyc <= t_1to1:
            op_ratio, ratio_label = 1.0, "1:1"
        elif cyc < t_1to2:
            op_ratio, ratio_label = 0.5, "1:2"
        else:
            op_ratio, ratio_label = 0.33, "1:3"

        if wo.get("status") == "completed":
            scheduled_orders.append({
                **wo,
                "assigned_machine": wo["machine_code"],
                "rem_qty": 0,
                "spindle_min": 0.0,
                "effective_min": 0.0,
                "op_min": 0.0,
                "op_ratio": op_ratio,
                "ratio_label": ratio_label,
                "start_day": 0.0,
                "end_day": 0.0,
                "ship_day": 0,
                "po_deadline_day": 0,
                "po_urgent": False,
            })
            continue

        rem_qty = max(0, int(wo["qty"]) - int(wo.get("qty_ok", 0)))
        setup_rem = 0.0 if int(wo.get("qty_ok", 0)) > 0 else float(wo["setup_min"])
        spindle_min = round(setup_rem + rem_qty * cyc, 1)
        effective_min = round(spindle_min * (1.0 + (op_stretch - 1.0) * op_ratio), 1)
        op_min = round(spindle_min * op_ratio, 1)

        # Prefer preferred machine if running & tied at 0, otherwise earliest cursor_min
        preferred = next((m for m in pool if m["id"] == wo.get("machine_code")), None)
        best_m = min(pool, key=lambda m: (m["cursor_min"], 0 if (preferred and m["id"] == preferred["id"]) else 1))

        start_min = round(best_m["cursor_min"], 1)
        end_min = round(start_min + effective_min, 1)
        best_m["cursor_min"] = end_min

        start_day = round(start_min / eff_day_min, 2)
        end_day = round(end_min / eff_day_min, 2)
        coop_total = (int(wo.get("coop_days", 0)) + coop_buffer) if int(wo.get("coop_days", 0)) > 0 else 0
        ship_day = max(1, math.ceil(end_day) + coop_total)
        req_lead = int(wo.get("steel_lead_days", 4)) + lead_buffer
        po_deadline_day = math.floor(start_day) - req_lead
        po_urgent = (not bool(wo.get("steel_ordered"))) and po_deadline_day <= 1

        gantt_blocks.append({
            "wo_id": wo["id"],
            "part_number": wo["part_number"],
            "machine_code": best_m["id"],
            "machine_type": mtype,
            "start_min": start_min,
            "end_min": end_min,
            "duration_min": effective_min,
            "start_day": start_day,
            "end_day": end_day,
            "ratio_label": ratio_label,
            "status": wo.get("status", "queued"),
        })

        scheduled_orders.append({
            **wo,
            "assigned_machine": best_m["id"],
            "rem_qty": rem_qty,
            "spindle_min": spindle_min,
            "effective_min": effective_min,
            "op_min": op_min,
            "op_ratio": op_ratio,
            "ratio_label": ratio_label,
            "start_day": start_day,
            "end_day": end_day,
            "ship_day": ship_day,
            "po_deadline_day": po_deadline_day,
            "po_urgent": po_urgent,
        })

    max_cursor_min = max([m["cursor_min"] for m in all_machines] + [eff_day_min])
    horizon_days = max(1, math.ceil(max_cursor_min / eff_day_min))
    horizon_cap_min = round(horizon_days * eff_day_min, 1)

    machine_utilization = []
    for m in all_machines:
        util_pct = round((m["cursor_min"] / horizon_cap_min) * 100.0, 1) if m["online"] and horizon_cap_min > 0 else 0.0
        machine_blocks = [b for b in gantt_blocks if b["machine_code"] == m["id"]]
        machine_utilization.append({
            "id": m["id"],
            "type": m["type"],
            "label": m["label"],
            "online": m["online"],
            "booked_min": round(m["cursor_min"], 1),
            "capacity_min": horizon_cap_min if m["online"] else 0.0,
            "util_pct": min(100.0, util_pct),
            "blocks": machine_blocks,
        })

    op_load_pct = round((raw_op_min / max(1.0, horizon_days * daily_op_pool_min)) * 100.0, 1)
    elapsed_ms = max(1, round((time.perf_counter() - t0) * 1000))

    return {
        "engine": "python-3.12-discrete-solver",
        "eff_day_min": eff_day_min,
        "avail_ops": avail_ops,
        "daily_op_pool_min": daily_op_pool_min,
        "op_stretch": op_stretch,
        "op_load_pct": op_load_pct,
        "horizon_days": horizon_days,
        "horizon_cap_min": horizon_cap_min,
        "total_spindle_min": round(raw_spindle_min, 1),
        "total_op_min": round(raw_op_min, 1),
        "machines": machine_utilization,
        "work_orders": scheduled_orders,
        "gantt_blocks": gantt_blocks,
        "latency_ms": elapsed_ms,
    }


class EngineHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send_json(self, code: int, obj: dict):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"ok": True, "engine": "cnc-python-3.12"})
        else:
            self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        payload = json.loads(raw.decode("utf-8"))

        if self.path == "/parse":
            pdf_bytes = base64.b64decode(payload["pdfBase64"])
            sheet_bytes = base64.b64decode(payload["sheetBase64"]) if payload.get("sheetBase64") else None
            res = parse_pdf_and_rfq(
                pdf_bytes=pdf_bytes,
                filename=payload.get("fileName", "drawing.pdf"),
                sheet_bytes=sheet_bytes,
                sheet_name=payload.get("sheetName"),
            )
            self._send_json(200, res)
        elif self.path == "/schedule":
            res = solve_finite_schedule(payload)
            self._send_json(200, res)
        else:
            self._send_json(404, {"error": "unknown_route"})


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "serve":
        port = int(sys.argv[2]) if len(sys.argv) >= 3 else 8799
        server = HTTPServer(("127.0.0.1", port), EngineHandler)
        print(f"CNC Python 3.12 Engine listening on http://127.0.0.1:{port}", flush=True)
        server.serve_forever()
    elif len(sys.argv) >= 2:
        with open(sys.argv[1], "rb") as f:
            pdf_b = f.read()
        sh_b = None
        sh_n = None
        if len(sys.argv) >= 3:
            sh_n = sys.argv[2]
            with open(sh_n, "rb") as sf:
                sh_b = sf.read()
        print(json.dumps(parse_pdf_and_rfq(pdf_b, sys.argv[1], sh_b, sh_n), indent=2))
