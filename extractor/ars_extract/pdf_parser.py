"""Vector PDF technical drawing parser using PyMuPDF coordinates (title block vs drawing area) + raster OCR fallback."""
from __future__ import annotations

import re

import pymupdf

from .common import (
    ANGLE_RE,
    BEND_DOWN_RE,
    BEND_UP_RE,
    HOLES_RE,
    PartReading,
    SCALE_RE,
    THICK_RE,
    TUBE_RE,
    find_materials,
    pl_num,
)
from .image_parser import parse_image


def parse_pdf(data: bytes, file_name: str) -> PartReading:
    reading = PartReading(file_name=file_name, file_kind="pdf")
    doc = pymupdf.open(stream=data, filetype="pdf")
    if len(doc) == 0:
        reading.notes.append("Pusty dokument PDF.")
        return reading

    page = doc[0]
    pw, ph = page.rect.width, page.rect.height

    # Render clean preview PNG at ~1400px wide for UI display
    zoom = min(2.2, 1400.0 / max(pw, 1.0))
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    reading.preview_png = pix.tobytes("png")

    # Collect text spans with coordinates
    tdict = page.get_text("dict")
    title_spans: list[str] = []
    body_spans: list[str] = []
    all_lines: list[str] = []

    for blk in tdict.get("blocks", []):
        if blk.get("type") != 0:
            continue
        for line in blk.get("lines", []):
            txt = "".join(sp.get("text", "") for sp in line.get("spans", [])).strip()
            if not txt:
                continue
            x0, y0, x1, y1 = line["bbox"]
            all_lines.append(txt)
            # Title block lives in the bottom-right quadrant (x > 55% width, y > 68% height)
            if x0 >= pw * 0.55 and y0 >= ph * 0.68:
                title_spans.append(txt)
            else:
                body_spans.append(txt)

    full_text = "\n".join(all_lines)
    title_text = "\n".join(title_spans)
    body_text = "\n".join(body_spans)
    reading.raw_text = full_text[:4000]

    # If vector PDF has almost no text (scanned PDF), fall back to high-res multi-angle OCR!
    if len(full_text.strip()) < 40:
        hi_zoom = min(3.0, 2200.0 / max(pw, 1.0))
        hi_png = page.get_pixmap(matrix=pymupdf.Matrix(hi_zoom, hi_zoom), alpha=False).tobytes("png")
        ocr_reading = parse_image(hi_png, file_name)
        ocr_reading.file_kind = "pdf_scan"
        ocr_reading.preview_png = reading.preview_png
        return ocr_reading

    # 1. Article / Drawing number from Title Block (strict patterns — never match "Blatt"!)
    m_art = re.search(r"Art\.?\s*Nr\.?\s*[:=]?\s*([0-9A-Z][0-9A-Z.\-_/]{3,})", title_text + "\n" + full_text, re.I)
    if m_art:
        reading.put("article_number", m_art.group(1).strip(), "odczyt", 0.98, f"Tabliczka: {m_art.group(0)}")
    m_dwg = re.search(r"\b(\d[A-Z]{2,}[0-9A-Z.\-]{5,})\b", title_text)
    if m_dwg:
        reading.put("drawing_number", m_dwg.group(1).strip(), "odczyt", 0.95, f"Tabliczka: {m_dwg.group(1)}")

    # 2. Title / part name (search clean engineering terms in title block)
    for ln in title_spans:
        if re.search(r"rohr|blaszka|stojak|mocowanie|bloczek|wa[łl]ek|tuleja|korpus|p[łl]yta|wspornik|ram", ln, re.I) and len(ln) <= 60:
            reading.put("title", ln.strip(), "odczyt", 0.92, f"Tabliczka: {ln.strip()}")
            break

    # 3. Material (prefer title block!)
    mats = find_materials(title_text) or find_materials(full_text)
    if mats:
        reading.put("material", mats[0], "odczyt", 0.97, f"Tabliczka rysunkowa: {mats[0]}")

    # 4. Mass stated in title block
    m_mass = re.search(r"\b(\d+(?:[.,]\d{2,4}))\s*kg\b", title_text or full_text, re.I)
    if m_mass:
        mass = pl_num(m_mass.group(1))
        if mass and 0.001 <= mass <= 5000:
            reading.put("net_mass_kg", mass, "odczyt", 0.97, f"Tabliczka: {m_mass.group(0)}", "kg")

    # 5. Tolerance, Roughness, Scale
    m_tol = re.search(r"ISO\s*2768\s*-\s*[A-Za-z]{1,2}", title_text + "\n" + full_text, re.I)
    if m_tol:
        reading.put("tolerance", re.sub(r"\s+", " ", m_tol.group(0)), "odczyt", 0.96, m_tol.group(0))

    m_ra = re.search(r"Ra\s*(\d+(?:[.,]\d+)?)", full_text, re.I)
    if m_ra:
        reading.put("roughness", f"Ra {m_ra.group(1).replace('.', ',')}", "odczyt", 0.95, m_ra.group(0))

    m_sc = SCALE_RE.search(title_text)
    if m_sc:
        reading.put("scale", m_sc.group(1).replace(" ", ""), "odczyt", 0.95, f"Skala: {m_sc.group(1)}")

    # 6. Geometry: Tube / Sheet / Block
    m_tube = TUBE_RE.search(title_text + "\n" + full_text)
    m_dev = re.search(r"(?:gestreckte\s+L[äa]nge|rozwini[ęe]cie)\s*[:=]?\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*mm", full_text, re.I)
    if m_tube:
        od = pl_num(m_tube.group(1))
        wall = pl_num(m_tube.group(2))
        reading.put("part_class", "rura_profil", "odczyt", 0.98, m_tube.group(0))
        reading.put("outer_dia_mm", od, "odczyt", 0.98, m_tube.group(0), "mm")
        reading.put("wall_mm", wall, "odczyt", 0.98, m_tube.group(0), "mm")
        if m_dev:
            reading.put("developed_length_mm", pl_num(m_dev.group(1)), "odczyt", 0.98, m_dev.group(0), "mm")
        # Bend radius Rxx in body text
        m_r = re.search(r"\bR(\d{1,3}(?:[.,]\d)?)\b", body_text)
        if m_r:
            reading.put("bend_radius_mm", pl_num(m_r.group(1)), "odczyt", 0.9, m_r.group(0), "mm")
        # Never count pipe OD/ID callouts in cross-sections as drilled holes!
        angles = [int(a) for a in ANGLE_RE.findall(body_text)]
        if angles:
            reading.put("angles_deg", sorted(set(angles)), "odczyt", 0.9, f"Kąty gięcia: {angles}", "°")
    else:
        m_th = THICK_RE.search(full_text)
        if m_th:
            reading.put("part_class", "blacha", "odczyt", 0.95, m_th.group(0))
            reading.put("thickness_mm", pl_num(m_th.group(1)), "odczyt", 0.96, m_th.group(0), "mm")

        holes = HOLES_RE.findall(body_text)
        if holes:
            total_h = sum(int(q) for q, _ in holes)
            reading.put("holes_count", total_h, "odczyt", 0.92, f"Otwory: {holes}", "szt.")

        bends = BEND_UP_RE.findall(body_text) + BEND_DOWN_RE.findall(body_text)
        if bends:
            reading.put("bends_count", len(bends), "odczyt", 0.94, f"Gięcia: {bends}", "szt.")

    # Extract standalone numeric callouts from drawing body (excluding grid letters/numbers)
    for ln in body_spans:
        if re.fullmatch(r"\d{1,4}(?:[.,]\d{1,2})?", ln):
            v = pl_num(ln)
            if v and v > 12:
                reading.dims.append({"label": "callout", "value": v, "unit": "mm"})

    return reading
