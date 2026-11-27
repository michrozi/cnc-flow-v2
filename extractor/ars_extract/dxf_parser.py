"""DXF parser via ezdxf: excludes drawing frames/borders, reads DIMENSION & MTEXT entities."""
from __future__ import annotations

import os
import re
import tempfile

import ezdxf

from .common import ANGLE_RE, PartReading, TUBE_RE, find_materials, pl_num

BORDER_LAYERS = {"AM_BOR", "BORDER", "FRAME", "RAMKA", "TITLE", "TABLICZKA", "DEFPOINTS"}


def parse_dxf(data: bytes, file_name: str) -> PartReading:
    reading = PartReading(file_name=file_name, file_kind="dxf")
    with tempfile.NamedTemporaryFile(suffix=".dxf", delete=False) as tf:
        tf.write(data)
        tmp_path = tf.name
    try:
        doc = ezdxf.readfile(tmp_path)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
    msp = doc.modelspace()

    mtexts: list[str] = []
    for e in list(msp.query("MTEXT")) + list(msp.query("TEXT")):
        layer = (e.dxf.layer or "").upper()
        if layer in BORDER_LAYERS:
            continue
        txt = e.plain_text().strip() if e.dxftype() == "MTEXT" else (e.dxf.text or "").strip()
        if txt and len(txt) > 1:
            mtexts.append(txt)

    # Also read non-border block attributes / text inside titleblock blocks carefully
    block_texts: list[str] = []
    for blk in doc.blocks:
        if blk.name.startswith("*"):
            continue
        for e in blk:
            if e.dxftype() in ("MTEXT", "TEXT"):
                txt = e.plain_text().strip() if e.dxftype() == "MTEXT" else (e.dxf.text or "").strip()
                if txt and len(txt) > 1:
                    block_texts.append(txt)

    all_text = "\n".join(mtexts + block_texts)
    reading.raw_text = all_text[:4000]

    # Parse explicit DIMENSION entities (never bounding box of the A2 sheet frame!)
    linear_vals: list[float] = []
    dia_vals: list[float] = []
    radii_vals: list[float] = []
    angle_vals: list[float] = []

    for dim in msp.query("DIMENSION"):
        layer = (dim.dxf.layer or "").upper()
        if layer in BORDER_LAYERS:
            continue
        try:
            m = dim.get_measurement()
            if hasattr(m, "x"):
                continue
            val = round(float(m), 2)
        except Exception:
            continue
        raw_lbl = dim.dxf.text or ""
        dimtype = dim.dimtype & 0x07  # lower 3 bits: 0=linear,1=aligned,2=angular,3=diameter,4=radius
        if "%%c" in raw_lbl.lower() or "Ø" in raw_lbl or dimtype == 3:
            dia_vals.append(val)
            reading.dims.append({"label": "diameter", "value": val, "unit": "mm"})
        elif dimtype == 4 or raw_lbl.upper().startswith("R"):
            radii_vals.append(val)
            reading.dims.append({"label": "radius", "value": val, "unit": "mm"})
        elif dimtype == 2 or "°" in raw_lbl:
            angle_vals.append(val)
            reading.dims.append({"label": "angle", "value": val, "unit": "°"})
        else:
            linear_vals.append(val)
            reading.dims.append({"label": "linear", "value": val, "unit": "mm"})

    # Check MTEXT for developed length ("gestreckte Länge= 1059,4mm" / "rozwinięcie")
    m_dev = re.search(r"(?:gestreckte\s+L[äa]nge|rozwini[ęe]cie|d[łl]ugo[śs][ćc]\s+rozw)\s*[:=]?\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*mm", all_text, re.I)
    if m_dev:
        dev_len = pl_num(m_dev.group(1))
        if dev_len:
            reading.put("developed_length_mm", dev_len, "odczyt", 0.96, f"DXF MTEXT: {m_dev.group(0)}", "mm")

    m_tube = TUBE_RE.search(all_text)
    if m_tube:
        od = pl_num(m_tube.group(1))
        wall = pl_num(m_tube.group(2))
        if od and wall:
            reading.put("part_class", "rura_profil", "odczyt", 0.95, f"DXF opis rury: {m_tube.group(0)}")
            reading.put("outer_dia_mm", od, "odczyt", 0.95, m_tube.group(0), "mm")
            reading.put("wall_mm", wall, "odczyt", 0.95, m_tube.group(0), "mm")
    elif m_dev and len(dia_vals) >= 2:
        # Concentric diameters on scaled 1:2 drawing or 1:1 drawing -> tube!
        uniq_d = sorted(set(dia_vals), reverse=True)
        # Detect scale 1:2 if developed length is ~2x largest linear dim
        scale = 2.0 if linear_vals and max(linear_vals) < (reading.get("developed_length_mm", 0) * 0.6) else 1.0
        od = round(uniq_d[0] * scale, 2)
        id_d = round(uniq_d[1] * scale, 2)
        wall = round((od - id_d) / 2.0, 2)
        if 0.4 <= wall < od / 2.0:
            reading.put("part_class", "rura_profil", "obliczenie", 0.88, f"DXF wymiary Ø{uniq_d[0]}/Ø{uniq_d[1]} (skala 1:{int(scale)}) + rozwinięcie")
            reading.put("outer_dia_mm", od, "obliczenie", 0.85, f"DXF DIMENSION Ø{uniq_d[0]} × {int(scale)}", "mm")
            reading.put("wall_mm", wall, "obliczenie", 0.85, f"(Ø{od} - Ø{id_d}) / 2", "mm")
            if radii_vals:
                reading.put("bend_radius_mm", round(radii_vals[0] * scale, 1), "obliczenie", 0.85, f"DXF R{radii_vals[0]} × {int(scale)}", "mm")
    else:
        # Pure 2D flat cut contour (laser/plasma DXF without border layers)
        xs: list[float] = []
        ys: list[float] = []
        circles = 0
        for e in msp:
            layer = (e.dxf.layer or "").upper()
            if layer in BORDER_LAYERS:
                continue
            et = e.dxftype()
            if et == "LINE":
                xs.extend([e.dxf.start.x, e.dxf.end.x])
                ys.extend([e.dxf.start.y, e.dxf.end.y])
            elif et == "CIRCLE":
                circles += 1
                cx, cy, r = e.dxf.center.x, e.dxf.center.y, e.dxf.radius
                xs.extend([cx - r, cx + r])
                ys.extend([cy - r, cy + r])
            elif et == "LWPOLYLINE":
                for p in e.get_points("xy"):
                    xs.append(p[0])
                    ys.append(p[1])
        if xs and ys:
            w = round(max(xs) - min(xs), 1)
            h = round(max(ys) - min(ys), 1)
            # Guard against standard ISO drawing sheets (A4 297x210, A3 420x297, A2 594x420, A1 841x594)
            sheet_sizes = {(297, 210), (420, 297), (594, 420), (841, 594)}
            pair = (round(max(w, h)), round(min(w, h)))
            is_sheet = any(abs(pair[0] - s[0]) <= 3 and abs(pair[1] - s[1]) <= 3 for s in sheet_sizes)
            if not is_sheet and max(w, h) > 5:
                reading.put("part_class", "blacha", "obliczenie", 0.82, f"Kontur DXF bez ramki: {max(w,h)}×{min(w,h)} mm")
                reading.put("length_mm", max(w, h), "odczyt", 0.85, "Kontur DXF", "mm")
                reading.put("width_mm", min(w, h), "odczyt", 0.85, "Kontur DXF", "mm")
                if circles:
                    reading.put("holes_count", circles, "odczyt", 0.88, f"Okręgi DXF ({circles})", "szt.")
            else:
                reading.notes.append("DXF zawiera pełny arkusz rysunkowy — wymiary pobrano z encji DIMENSION/MTEXT zamiast z ramki arkusza.")

    mats = find_materials(all_text)
    if mats:
        reading.put("material", mats[0], "odczyt", 0.9, f"DXF tekst: {mats[0]}")

    angles = [int(a) for a in ANGLE_RE.findall(all_text)]
    if angles:
        reading.put("angles_deg", sorted(set(angles)), "odczyt", 0.85, f"Kąty DXF: {angles}", "°")

    return reading
