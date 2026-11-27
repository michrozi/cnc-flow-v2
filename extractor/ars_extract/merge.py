"""Multi-file bundle merger: combines PDF + STEP + DXF + Image + RFQ with field-priority rules,
explicit provenance, finished-vs-blank separation, and cross-file conflict detection."""
from __future__ import annotations

import base64
import math
from typing import Any

from .common import Field, PartReading, density, fmt_pl
from .dxf_parser import parse_dxf
from .image_parser import parse_image
from .pdf_parser import parse_pdf
from .redact import redact_drawing_png
from .rfq_parser import parse_rfq
from .step_parser import parse_step

# Priority order per field category (lower index = higher authority)
GEOMETRY_PRIORITY = ("step", "pdf", "dxf", "image", "pdf_scan", "rfq")
TITLEBLOCK_PRIORITY = ("pdf", "image", "pdf_scan", "dxf", "rfq", "step")
COMMERCIAL_PRIORITY = ("rfq", "pdf", "image", "pdf_scan", "dxf", "step")

GEOM_FIELDS = {
    "part_class", "volume_cm3", "bbox_mm", "outer_dia_mm", "wall_mm",
    "length_mm", "width_mm", "height_mm", "thickness_mm",
    "leg_mm", "section_b_mm", "section_h_mm", "bends_count", "bend_radius_mm",
    "bend_angles_deg", "angles_deg", "holes_count", "hole_dia_mm", "bom_count",
    "profile_total_m",
}
TITLE_FIELDS = {"article_number", "drawing_number", "title", "material", "tolerance", "roughness", "scale", "net_mass_kg", "developed_length_mm"}
COMM_FIELDS = {"rfq_number", "rfq_description", "rfq_spec", "qty_tiers", "free_issue", "blank_length_mm"}


def _dispatch_file(name: str, data: bytes) -> PartReading:
    low = name.lower()
    if low.endswith((".step", ".stp")) or (low.endswith(".txt") and b"ISO-10303-21" in data[:256]):
        return parse_step(data, name)
    if low.endswith(".dxf"):
        return parse_dxf(data, name)
    if low.endswith(".pdf"):
        return parse_pdf(data, name)
    if low.endswith((".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")):
        return parse_image(data, name)
    if low.endswith((".xlsx", ".csv")):
        return parse_rfq(data, name)
    r = PartReading(file_name=name, file_kind="unknown")
    r.notes.append(f"Nieobsługiwany format pliku: {name}")
    return r


def _priority_for(key: str) -> tuple[str, ...]:
    if key in GEOM_FIELDS:
        return GEOMETRY_PRIORITY
    if key in COMM_FIELDS:
        return COMMERCIAL_PRIORITY
    return TITLEBLOCK_PRIORITY


def _compute_geometry_and_blank(merged: dict[str, Field], bom: list[dict]) -> tuple[dict, dict]:
    """Build strictly separated Finished Part (detal gotowy) and Blank (przygotówka) models."""
    def val(k: str):
        f = merged.get(k)
        return f.value if f else None

    pclass = val("part_class")
    mat = val("material")
    rho = density(mat)
    free_issue = bool(val("free_issue"))

    finished: dict[str, Any] = {
        "part_class": pclass,
        "summary": "",
        "outer_dia_mm": val("outer_dia_mm"),
        "wall_mm": val("wall_mm"),
        "length_mm": val("length_mm"),
        "developed_length_mm": val("developed_length_mm"),
        "width_mm": val("width_mm"),
        "height_mm": val("height_mm"),
        "thickness_mm": val("thickness_mm"),
        "section_b_mm": val("section_b_mm"),
        "section_h_mm": val("section_h_mm"),
        "bends_count": val("bends_count") or 0,
        "holes_count": val("holes_count") or 0,
        "angles_deg": val("angles_deg") or [],
        "tolerance": val("tolerance"),
        "roughness": val("roughness"),
    }

    blank: dict[str, Any] = {
        "form": None,
        "free_issue": free_issue,
        "summary": "",
        "allow_cross_mm": 0.0,
        "allow_length_mm": 0.0,
        "blank_length_mm": val("blank_length_mm"),
        "gross_mass_kg": None,
        "chip_mass_kg": None,
        "chip_pct": None,
    }

    # If STEP gave exact volume AND PDF/RFQ gave material, compute exact net mass!
    vol_cm3 = val("volume_cm3")
    if vol_cm3 and rho:
        step_mass = round((vol_cm3 * rho) / 1000.0, 4)
        if "net_mass_kg" not in merged:
            merged["net_mass_kg"] = Field(step_mass, "obliczenie", 0.98, f"STEP V={fmt_pl(vol_cm3, 2)} cm³ × ρ={fmt_pl(rho, 2)}", "kg", "merge")
        else:
            merged["step_mass_kg"] = Field(step_mass, "obliczenie", 0.98, f"Weryfikacja 3D STEP ({fmt_pl(vol_cm3, 2)} cm³ × {fmt_pl(rho, 2)})", "kg", "merge")

    # Build human-readable Polish summaries & blank math per part class
    if pclass == "rura_profil" and val("outer_dia_mm") and val("wall_mm"):
        od, wall = float(val("outer_dia_mm")), float(val("wall_mm"))
        dev_l = val("developed_length_mm") or val("length_mm")
        finished["summary"] = f"Rura Ro {fmt_pl(od)}×{fmt_pl(wall)}" + (f" · rozwinięcie {fmt_pl(dev_l)} mm" if dev_l else "")
        blank["form"] = "materiał powierzony" if free_issue else "rura"
        if dev_l:
            b_len = float(val("blank_length_mm")) if val("blank_length_mm") else round(float(dev_l) + 10.0, 1)
            allow_l = round(b_len - float(dev_l), 1)
            blank["blank_length_mm"] = b_len
            blank["allow_length_mm"] = allow_l
            blank["summary"] = f"Rura Ro {fmt_pl(od)}×{fmt_pl(wall)} · L={fmt_pl(b_len)} mm (+{fmt_pl(allow_l)} mm)"
            if rho:
                id_mm = max(0.0, od - 2 * wall)
                area_mm2 = (math.pi / 4.0) * (od**2 - id_mm**2)
                gross_kg = round(((area_mm2 * b_len) / 1000.0) * rho / 1000.0, 4)
                blank["gross_mass_kg"] = gross_kg
                net_kg = val("net_mass_kg") or round(((area_mm2 * float(dev_l)) / 1000.0) * rho / 1000.0, 4)
                if "net_mass_kg" not in merged:
                    merged["net_mass_kg"] = Field(net_kg, "obliczenie", 0.92, "Z przekroju rury i rozwinięcia", "kg", "merge")
                blank["chip_mass_kg"] = round(max(0.0, gross_kg - float(net_kg)), 4)
                blank["chip_pct"] = round((blank["chip_mass_kg"] / gross_kg) * 100.0, 1) if gross_kg > 0 else 0.0

    elif pclass == "rura_profil" and val("section_b_mm") and val("section_h_mm") and val("wall_mm"):
        b, h, t = float(val("section_b_mm")), float(val("section_h_mm")), float(val("wall_mm"))
        l_mm = float(val("length_mm")) if val("length_mm") else None
        finished["summary"] = f"Profil {fmt_pl(b)}×{fmt_pl(h)}×{fmt_pl(t)}" + (f" · L={fmt_pl(l_mm)} mm" if l_mm else "")
        blank["form"] = "materiał powierzony" if free_issue else "profil zamknięty"
        if l_mm:
            allow_l = 5.0
            b_len = round(l_mm + allow_l, 1)
            blank["blank_length_mm"] = b_len
            blank["allow_length_mm"] = allow_l
            blank["summary"] = f"Profil {fmt_pl(b)}×{fmt_pl(h)}×{fmt_pl(t)} · L={fmt_pl(b_len)} mm (+5 mm rzaz)"
            if rho:
                area_mm2 = b * h - max(0.0, b - 2 * t) * max(0.0, h - 2 * t)
                net_kg = round(((area_mm2 * l_mm) / 1000.0) * rho / 1000.0, 3)
                gross_kg = round(((area_mm2 * b_len) / 1000.0) * rho / 1000.0, 3)
                if "net_mass_kg" not in merged:
                    merged["net_mass_kg"] = Field(net_kg, "obliczenie", 0.9, "Z przekroju profilu", "kg", "merge")
                blank["gross_mass_kg"] = gross_kg
                blank["chip_mass_kg"] = round(max(0.0, gross_kg - net_kg), 3)
                blank["chip_pct"] = round((blank["chip_mass_kg"] / gross_kg) * 100.0, 1) if gross_kg > 0 else 0.0

    elif pclass == "blacha":
        l_mm, w_mm, th = val("length_mm"), val("width_mm"), val("thickness_mm")
        parts_txt = []
        if th:
            parts_txt.append(f"Blacha #{fmt_pl(float(th))}")
        if l_mm and w_mm:
            parts_txt.append(f"{fmt_pl(float(l_mm))} × {fmt_pl(float(w_mm))} mm")
        if val("height_mm"):
            parts_txt.append(f"H={fmt_pl(float(val('height_mm')))} mm")
        if finished["holes_count"]:
            parts_txt.append(f"{finished['holes_count']} otw.")
        if finished["bends_count"]:
            parts_txt.append(f"{finished['bends_count']} gięcia")
        finished["summary"] = " · ".join(parts_txt)
        blank["form"] = "materiał powierzony" if free_issue else "arkusz blachy"
        if l_mm and w_mm and th:
            # Nesting / sheet kerf allowance (+10 mm on X & Y for laser/guillotine framing)
            bx = round(float(l_mm) + 10.0, 1)
            by = round(float(w_mm) + 10.0, 1)
            blank["allow_cross_mm"] = 10.0
            blank["allow_length_mm"] = 10.0
            blank["summary"] = f"Formatka #{fmt_pl(float(th))} · {fmt_pl(bx)} × {fmt_pl(by)} mm (+10 mm na rozkrój)"
            if rho:
                net_kg = round(((float(l_mm) * float(w_mm) * float(th) * 0.85) / 1000.0) * rho / 1000.0, 3)
                gross_kg = round(((bx * by * float(th)) / 1000.0) * rho / 1000.0, 3)
                if "net_mass_kg" not in merged:
                    merged["net_mass_kg"] = Field(net_kg, "obliczenie", 0.85, "Z formatki blachy i grubości", "kg", "merge")
                blank["gross_mass_kg"] = gross_kg
                blank["chip_mass_kg"] = round(max(0.0, gross_kg - net_kg), 3)
                blank["chip_pct"] = round((blank["chip_mass_kg"] / gross_kg) * 100.0, 1) if gross_kg > 0 else 0.0

    elif pclass == "kostka_plyta":
        l_mm, w_mm, h_mm = val("length_mm"), val("width_mm"), val("height_mm")
        if l_mm and w_mm and h_mm:
            finished["summary"] = f"Kostka / bloczek {fmt_pl(float(w_mm))} × {fmt_pl(float(h_mm))} × {fmt_pl(float(l_mm))} mm"
            blank["form"] = "materiał powierzony" if free_issue else "płaskownik / pręt kwadratowy"
            allow_c, allow_l = 4.0, 6.0
            bw, bh, bl = round(float(w_mm) + allow_c, 1), round(float(h_mm) + allow_c, 1), round(float(l_mm) + allow_l, 1)
            blank["allow_cross_mm"] = allow_c
            blank["allow_length_mm"] = allow_l
            blank["summary"] = f"Pręt {fmt_pl(bw)} × {fmt_pl(bh)} · L={fmt_pl(bl)} mm (+{fmt_pl(allow_c)}/+{fmt_pl(allow_l)} mm)"
            if rho:
                net_kg = round(((float(l_mm) * float(w_mm) * float(h_mm)) / 1000.0) * rho / 1000.0, 3)
                gross_kg = round(((bl * bw * bh) / 1000.0) * rho / 1000.0, 3)
                if "net_mass_kg" not in merged:
                    merged["net_mass_kg"] = Field(net_kg, "obliczenie", 0.9, "Objętość kostki × gęstość", "kg", "merge")
                blank["gross_mass_kg"] = gross_kg
                blank["chip_mass_kg"] = round(max(0.0, gross_kg - net_kg), 3)
                blank["chip_pct"] = round((blank["chip_mass_kg"] / gross_kg) * 100.0, 1) if gross_kg > 0 else 0.0

    elif pclass == "konstrukcja_spawana":
        finished["summary"] = f"Konstrukcja spawana · wykaz części: {len(bom)} poz."
        blank["form"] = "pakiet profili i blach (wykaz części)"
        if bom and rho:
            prof_kg = 0.0
            for it in bom:
                if it.get("kind") == "profil":
                    b, h, t, l, q = it["b_mm"], it["h_mm"], it["t_mm"], it["length_mm"], it["qty"]
                    area = b * h - max(0.0, b - 2 * t) * max(0.0, h - 2 * t)
                    prof_kg += (((area * l * q) / 1000.0) * rho) / 1000.0
            if prof_kg > 0:
                gross_kg = round(prof_kg * 1.12, 2)
                blank["gross_mass_kg"] = gross_kg
                blank["summary"] = f"Profile cięte ({round(prof_kg, 1)} kg netto + 12% naddatek rozkroju)"

    return finished, blank


def extract_bundle(files: list[dict[str, Any]], redact: bool = True, client_code: str = "KTR-ZAMAWIAJACY") -> dict[str, Any]:
    """Extract and merge a bundle of files belonging to one inquiry/part."""
    readings: list[PartReading] = []
    previews: list[dict[str, str]] = []

    for item in files:
        name = item["name"]
        raw = base64.b64decode(item["b64"]) if isinstance(item.get("b64"), str) else item["bytes"]
        r = _dispatch_file(name, raw)
        readings.append(r)
        if r.preview_png:
            png_out = redact_drawing_png(r.preview_png, client_code=client_code) if redact else r.preview_png
            previews.append({
                "name": name,
                "kind": r.file_kind,
                "png_b64": base64.b64encode(png_out).decode("ascii"),
            })

    # Merge fields according to authority priority + detect cross-file conflicts
    all_keys = sorted({k for r in readings for k in r.fields.keys()})
    merged: dict[str, Field] = {}
    conflicts: list[dict[str, Any]] = []

    for key in all_keys:
        prio = _priority_for(key)
        cands = [(r, r.fields[key]) for r in readings if key in r.fields]
        cands.sort(key=lambda pair: prio.index(pair[0].file_kind) if pair[0].file_kind in prio else 99)
        merged[key] = cands[0][1]

        # Conflict check across files (e.g., RFQ material 1.4541 vs Drawing 1.4571)
        if key == "material" and len(cands) >= 2:
            distinct_vals = []
            for r, f in cands:
                if f.value not in [v for _, v in distinct_vals]:
                    distinct_vals.append((r.file_name, f.value))
            if len(distinct_vals) >= 2:
                conflicts.append({
                    "field": "Gatunek materiału",
                    "severity": "wysoki",
                    "a": f"{distinct_vals[0][0]}: {distinct_vals[0][1]}",
                    "b": f"{distinct_vals[1][0]}: {distinct_vals[1][1]}",
                    "note": f"Rozbieżność gatunku ({distinct_vals[0][1]} na rysunku vs {distinct_vals[1][1]} w zapytaniu) — wyjaśnij z klientem przed ofertą.",
                })

        if key in ("outer_dia_mm", "wall_mm") and len(cands) >= 2:
            v0 = float(cands[0][1].value)
            for r, f in cands[1:]:
                v1 = float(f.value)
                if abs(v0 - v1) >= 0.3:
                    conflicts.append({
                        "field": "Średnica / ścianka",
                        "severity": "wysoki",
                        "a": f"{cands[0][0].file_name}: {fmt_pl(v0)} mm",
                        "b": f"{r.file_name}: {fmt_pl(v1)} mm",
                        "note": "Różny wymiar między plikami CAD/rysunkiem — sprawdź przed wyceną.",
                    })

    # Detect blank cut length vs finished developed length (NOT an error — explicit przygotówka info!)
    if "blank_length_mm" in merged and "developed_length_mm" in merged:
        bl = float(merged["blank_length_mm"].value)
        dl = float(merged["developed_length_mm"].value)
        diff = round(bl - dl, 1)
        if abs(diff) >= 0.5:
            conflicts.append({
                "field": "Długość przygotówki vs rozwinięcie",
                "severity": "info",
                "a": f"Rysunek (rozwinięcie gotowe): {fmt_pl(dl)} mm",
                "b": f"Zapytanie (długość cięcia): {fmt_pl(bl)} mm",
                "note": f"Różnica +{fmt_pl(diff)} mm to naddatek technologiczny przygotówki na gięcie/obcięcie.",
            })

    # Merge BOM from whichever reading had one
    bom: list[dict] = []
    for r in readings:
        if r.bom:
            bom = r.bom
            break

    finished, blank = _compute_geometry_and_blank(merged, bom)

    # Check STEP mass vs stated PDF mass if both exist
    if "step_mass_kg" in merged and "net_mass_kg" in merged:
        sm = float(merged["step_mass_kg"].value)
        pm = float(merged["net_mass_kg"].value)
        pct = abs(sm - pm) / max(pm, 0.001) * 100.0
        if pct > 5.0:
            conflicts.append({
                "field": "Masa netto (STEP vs rysunek)",
                "severity": "średni",
                "a": f"Rysunek: {fmt_pl(pm, 3)} kg",
                "b": f"Model 3D STEP: {fmt_pl(sm, 3)} kg",
                "note": f"Rozbieżność masy {fmt_pl(pct, 1)}% — zweryfikuj gatunek i geometrię.",
            })

    # Collect missing critical fields so UI marks them explicitly instead of inventing defaults
    missing: list[str] = []
    if "material" not in merged:
        missing.append("Gatunek materiału (brak w tabliczce — wybierz z cennika)")
    if "part_class" not in merged:
        missing.append("Klasa detalu (wybierz ręcznie)")
    if "net_mass_kg" not in merged and merged.get("part_class") and merged["part_class"].value != "konstrukcja_spawana":
        missing.append("Masa netto (uzupełnij wymiary lub gatunek)")

    return {
        "fields": {k: v.to_dict() for k, v in merged.items()},
        "part_class": finished["part_class"],
        "finished": finished,
        "blank": blank,
        "bom": bom,
        "conflicts": conflicts,
        "missing_fields": missing,
        "notes": [n for r in readings for n in r.notes],
        "files_processed": [r.to_dict() for r in readings],
        "previews": previews,
    }
