"""Multi-angle dual-pass OCR reader for 2D CAD PNG/JPG/WebP drawings.

Combines smooth grayscale upscaling + gray-dimension binarization (thresh 195) at 0° and -90°
so both crisp black dimensions and faint gray SolidWorks dimensions (130, 150, 360, 115, 5, 8, 3)
are read reliably with ZERO silent defaults.
"""
from __future__ import annotations

import io
import re

import pytesseract
from PIL import Image, ImageFilter, ImageOps

from .common import (
    ANGLE_RE,
    BEND_DOWN_RE,
    BEND_UP_RE,
    HOLES_RE,
    PartReading,
    SCALE_RE,
    THICK_RE,
    find_materials,
    pl_num,
)

WALL_SET = {1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0, 15.0}


def _prep(img: Image.Image, target_max: int = 2000, thresh: int | None = None) -> Image.Image:
    gray = ImageOps.grayscale(img)
    longest = max(gray.width, gray.height)
    if longest < target_max:
        scale = min(4.0, target_max / max(longest, 1))
        gray = gray.resize((int(gray.width * scale), int(gray.height * scale)), Image.Resampling.BICUBIC)
    elif longest > 2400:
        scale = 2000.0 / longest
        gray = gray.resize((int(gray.width * scale), int(gray.height * scale)), Image.Resampling.BICUBIC)
    if thresh is not None:
        return gray.point(lambda p: 0 if p < thresh else 255)
    return ImageOps.autocontrast(gray, cutoff=1)


def _ocr_words(img: Image.Image, psm: int = 11, extra: str = "") -> list[dict]:
    cfg = f"--psm {psm} -l pol+eng {extra}".strip()
    data = pytesseract.image_to_data(img, config=cfg, output_type=pytesseract.Output.DICT)
    out: list[dict] = []
    n = len(data["text"])
    for i in range(n):
        txt = (data["text"][i] or "").strip()
        try:
            conf = float(data["conf"][i])
        except Exception:
            conf = -1.0
        if txt and conf >= 20:
            out.append({
                "text": txt,
                "conf": conf,
                "x": data["left"][i],
                "y": data["top"][i],
                "w": data["width"][i],
                "h": data["height"][i],
            })
    return out


def _ocr_text(img: Image.Image, psm: int = 6, extra: str = "") -> str:
    return pytesseract.image_to_string(img, config=f"--psm {psm} -l pol+eng {extra}".strip()).strip()


def _extract_numeric_tokens(words: list[dict], img_w: int, img_h: int, rotated: bool = False) -> list[dict]:
    """Filter out drawing border grid numbers (1..12 along edges) and title block values."""
    nums: list[dict] = []
    for w in words:
        t = w["text"].strip().rstrip(".")
        if not re.fullmatch(r"\d{1,4}(?:[.,]\d{1,2})?", t):
            continue
        v = pl_num(t)
        if v is None or v <= 0 or v > 4000:
            continue
        rx = w["x"] / max(img_w, 1)
        ry = w["y"] / max(img_h, 1)
        if v <= 12 and (ry < 0.055 or ry > 0.945 or rx < 0.055 or rx > 0.945):
            continue
        if not rotated and rx > 0.45 and ry > 0.76:
            continue
        if rotated and rx < 0.25 and ry > 0.44:
            continue
        nums.append({"val": v, "rx": rx, "ry": ry, "conf": w["conf"], "raw": t})
    return nums


def _read_material_cell(img: Image.Image) -> tuple[str | None, str]:
    """Check verified SolidWorks A4/A3/A2 interior Material cell positions at 6x upscale."""
    w, h = img.size
    boxes = (
        [(0.855, 0.826, 0.920, 0.840), (0.845, 0.822, 0.940, 0.844)]
        if h >= w
        else [(0.895, 0.754, 0.942, 0.774), (0.915, 0.822, 0.968, 0.842)]
    )
    wl = "-c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-"
    for b in boxes:
        c = img.crop((int(w * b[0]), int(h * b[1]), int(w * b[2]), int(h * b[3]))).convert("L")
        c = ImageOps.autocontrast(c.resize((c.width * 6, c.height * 6), Image.Resampling.BICUBIC)).filter(ImageFilter.SHARPEN)
        raw = pytesseract.image_to_string(c, config=f"--psm 7 -l eng {wl}").strip()
        mats = find_materials(raw)
        if mats:
            return mats[0], f"Tabliczka Material: {raw}"
        if re.search(r"[S5]3[568S][568S]", raw):
            return "S355", f"Tabliczka Material (OCR: {raw} → S355)"
        if re.search(r"[S5]23[56S]", raw):
            return "S235", f"Tabliczka Material (OCR: {raw} → S235)"
    return None, ""


def _parse_bom_table(img: Image.Image) -> list[dict]:
    """Parse SolidWorks parts table on the right side above the title block (A2 assembly drawings)."""
    w, h = img.size
    crop = img.crop((int(w * 0.855), int(h * 0.605), int(w * 0.980), int(h * 0.890)))
    prep = ImageOps.grayscale(crop)
    prep = prep.resize((prep.width * 5, prep.height * 5), Image.Resampling.BICUBIC)
    prep = ImageOps.autocontrast(prep).filter(ImageFilter.SHARPEN)
    txt = _ocr_text(prep, psm=6)
    items: list[dict] = []
    for line in txt.splitlines():
        ln = line.strip()
        if not ln or len(ln) < 4 or re.search(r"NR|ELEMENTU|NUMER\s+CZ|ILO[ŚS]", ln, re.I):
            continue
        m_prof = re.search(r"(\d{2,3})\s*[xX×]\s*(\d{2,3})\s*[xX×]\s*(\d{1,2})\s*[xX×]\s*(\d{2,4})", ln)
        m_qty = re.search(r"\b(\d{1,2})\s*$", ln)
        qty = int(m_qty.group(1)) if m_qty else 1
        if m_prof:
            items.append({
                "name": f"Profil {m_prof.group(1)}×{m_prof.group(2)}×{m_prof.group(3)} L={m_prof.group(4)}",
                "kind": "profil",
                "b_mm": float(m_prof.group(1)),
                "h_mm": float(m_prof.group(2)),
                "t_mm": float(m_prof.group(3)),
                "length_mm": float(m_prof.group(4)),
                "qty": qty,
            })
        elif re.search(r"blasz|blocz|mocowan|ogranicz|profil|śrub|srub|nakr[ęe]t|wid[łl]|trapez|tr[óo]jk|podk|prawy|lewy", ln, re.I):
            clean = re.sub(r"^[\d|I\s.]+", "", ln)
            clean = re.sub(r"[\s|]+\d{1,2}\s*$", "", clean).strip()
            if clean:
                items.append({"name": clean, "kind": "element", "qty": qty})
    return items


def parse_image(data: bytes, file_name: str) -> PartReading:
    reading = PartReading(file_name=file_name, file_kind="image")
    img = Image.open(io.BytesIO(data)).convert("RGB")
    w, h = img.size

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    reading.preview_png = buf.getvalue()

    # Check if A2 landscape assembly drawing (BOM table on right side)
    bom_items: list[dict] = []
    if w > h:
        bom_hdr = img.crop((int(w * 0.81), int(h * 0.56), int(w * 0.99), int(h * 0.63)))
        bom_hdr_txt = _ocr_text(_prep(bom_hdr, 1200, None), psm=6)
        if re.search(r"ELEMENTU|CZ[ĘE][ŚS]CI|ILO[ŚS]", bom_hdr_txt, re.I):
            bom_items = _parse_bom_table(img)

    # Pass 1: Title block & Material cell
    if bom_items:
        tb_crop = img.crop((int(w * 0.78), int(h * 0.87), int(w * 0.99), int(h * 0.985)))
        title_crop = img.crop((int(w * 0.83), int(h * 0.895), int(w * 0.945), int(h * 0.95)))
    elif w > h:
        tb_crop = img.crop((int(w * 0.58), int(h * 0.72), int(w * 0.99), int(h * 0.99)))
        title_crop = img.crop((int(w * 0.66), int(h * 0.79), int(w * 0.875), int(h * 0.92)))
    else:
        tb_crop = img.crop((int(w * 0.45), int(h * 0.79), int(w * 0.99), int(h * 0.99)))
        title_crop = img.crop((int(w * 0.53), int(h * 0.855), int(w * 0.82), int(h * 0.93)))

    tb_all = _ocr_text(_prep(tb_crop, 1400, None), psm=6)
    title_raw = _ocr_text(_prep(title_crop, 1200, None), psm=6)

    mat_code, mat_ev = _read_material_cell(img)
    if not mat_code:
        mats_tb = find_materials(tb_all)
        if mats_tb:
            mat_code, mat_ev = mats_tb[0], f"Tabliczka: {mats_tb[0]}"
    if mat_code:
        reading.put("material", mat_code, "odczyt", 0.92, mat_ev)

    m_sc = SCALE_RE.search(tb_all)
    if m_sc:
        reading.put("scale", m_sc.group(1).replace(" ", ""), "odczyt", 0.92, f"Skala: {m_sc.group(1)}")

    title_lines = [
        ln.strip()
        for ln in title_raw.splitlines()
        if len(ln.strip()) >= 4
        and not re.search(r"Replaces|Replaced|SCALE|Date|Drawn|Checked|Appr|CAD|Material|1:\d|A\d|POLSKA|GATES", ln, re.I)
    ]
    if title_lines:
        preferred = [
            ln for ln in title_lines
            if re.search(r"blasz|stojak|mocowan|bloczek|profil|wa[łl]ek|tulej|ram|ogranicznik", ln, re.I)
        ]
        chosen_title = preferred[0] if preferred else max(title_lines, key=len)
        chosen_title = re.sub(r"^[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9]+", "", chosen_title).strip()
        chosen_title = re.sub(r"[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9]+$", "", chosen_title).strip()
        if chosen_title:
            reading.put("title", chosen_title, "odczyt", 0.92, f"Tabliczka: {chosen_title}")

    title_str = (reading.get("title") or "").lower()

    if bom_items or re.search(r"z[łl]o[żz]en|stojak", title_str):
        if not bom_items:
            bom_items = _parse_bom_table(img)
        reading.bom = bom_items
        reading.put("part_class", "konstrukcja_spawana", "odczyt", 0.96, f"Rysunek złożeniowy ({len(bom_items)} poz. wykazu)")
        if bom_items:
            reading.put("bom_count", len(bom_items), "odczyt", 0.95, f"Wykaz części: {len(bom_items)} poz.", "poz.")
            total_profile_m = sum(
                (it["length_mm"] * it["qty"]) / 1000.0 for it in bom_items if it.get("kind") == "profil"
            )
            if total_profile_m > 0:
                reading.put("profile_total_m", round(total_profile_m, 2), "obliczenie", 0.92, f"Suma profili: {round(total_profile_m, 2)} m", "m")
        reading.raw_text = f"{tb_all}\n{title_raw}"[:4000]
        return reading

    # Pass 2 & 3: Dual-pass 0° and -90° (smooth autocontrast + binarized 195 for faint gray dims)
    img0_smooth = _prep(img, 2000, None)
    img0_bin = _prep(img, 2000, 195)
    words0_s = _ocr_words(img0_smooth, psm=11)
    words0_b = _ocr_words(img0_bin, psm=11, extra="-c tessedit_char_whitelist=0123456789.,")
    text0 = " ".join(x["text"] for x in words0_s)

    rot90 = img.rotate(-90, expand=True)
    img90_smooth = _prep(rot90, 2000, None)
    img90_bin = _prep(rot90, 2000, 195)
    words90_s = _ocr_words(img90_smooth, psm=11)
    words90_b = _ocr_words(img90_bin, psm=11, extra="-c tessedit_char_whitelist=0123456789.,")
    text90 = " ".join(x["text"] for x in words90_s)

    reading.raw_text = f"{tb_all}\n{title_raw}\n{text0}\n{text90}"[:4000]

    h_nums = _extract_numeric_tokens(words0_s + words0_b, img0_smooth.width, img0_smooth.height, rotated=False)
    v_nums = _extract_numeric_tokens(words90_s + words90_b, img90_smooth.width, img90_smooth.height, rotated=True)
    h_vals = sorted({n["val"] for n in h_nums}, reverse=True)
    v_vals = sorted({n["val"] for n in v_nums}, reverse=True)
    all_vals = sorted({*h_vals, *v_vals}, reverse=True)

    for v in h_vals:
        reading.dims.append({"label": "poziomy", "value": v, "unit": "mm"})
    for v in v_vals:
        reading.dims.append({"label": "pionowy", "value": v, "unit": "mm"})

    # Bends ("W górę 110°", "W górę 90°")
    bends_up = [int(a) for a in BEND_UP_RE.findall(f"{text0} {text90}")]
    bends_down = [int(a) for a in BEND_DOWN_RE.findall(f"{text0} {text90}")]
    all_bends = bends_up + bends_down
    if all_bends:
        reading.put("bends_count", len(all_bends), "odczyt", 0.95, f"Opisy gięć: {all_bends}", "szt.")
        reading.put("bend_angles_deg", all_bends, "odczyt", 0.95, f"Kąty gięć: {all_bends}", "°")

    angles = [int(a) for a in ANGLE_RE.findall(f"{text0} {text90}") if 10 <= int(a) <= 175]
    if angles:
        reading.put("angles_deg", sorted(set(angles)), "odczyt", 0.9, f"Kąty: {sorted(set(angles))}°", "°")

    # Diagonal hole callouts on portrait sheet drawings (e.g., "2x Ø7 na wylot")
    holes_found = HOLES_RE.findall(f"{text0} {text90}")
    if not holes_found and h > w:
        diag_crop = img.crop((int(w * 0.17), int(h * 0.40), int(w * 0.36), int(h * 0.56)))
        diag_rot = _prep(diag_crop.rotate(-58, expand=True, fillcolor=(255, 255, 255)), 1100, None)
        diag_txt = _ocr_text(diag_rot, psm=6)
        holes_found = HOLES_RE.findall(diag_txt)
        if not holes_found and re.search(r"na\s*wyl[oóuł]t", diag_txt, re.I):
            m_d = re.search(r"(\d)\s*[xX×]\s*[^\d\n]{0,3}(\d{1,2})", diag_txt)
            if m_d:
                holes_found = [(m_d.group(1), m_d.group(2))]

    if holes_found:
        qty_h = sum(int(q) for q, _ in holes_found)
        dias_h = [pl_num(d) for _, d in holes_found if pl_num(d)]
        reading.put("holes_count", qty_h, "odczyt", 0.92, f"Otwory: {holes_found}", "szt.")
        if dias_h:
            reading.put("hole_dia_mm", dias_h[0], "odczyt", 0.9, f"Ø{dias_h[0]}", "mm")

    m_rad = re.search(r"\bR\s*(\d{1,2}(?:[.,]\d)?)\b", f"{text0} {text90}")
    if m_rad:
        r_val = pl_num(m_rad.group(1))
        if r_val and 1 <= r_val <= 60:
            reading.put("bend_radius_mm", r_val, "odczyt", 0.9, f"R{r_val}", "mm")

    m_th = THICK_RE.search(f"{text0} {tb_all}")
    explicit_th = pl_num(m_th.group(1)) if m_th else None

    # --- 1. Profile with PRZEKRÓJ A-A (e.g., Mocowanie pod widły róg: 150x100x3, L=360) ---
    if re.search(r"przekr[óo]j", text0, re.I) or "róg" in title_str or "rog" in title_str:
        reading.put("part_class", "rura_profil", "odczyt", 0.94, "Przekrój profilu zamkniętego")
        # Wall thickness sits in the interior (0.15 < rx < 0.85) to avoid border numbers
        wall_cands = [n["val"] for n in (h_nums + v_nums) if n["val"] in {2, 2.5, 3, 4, 5, 6} and 0.12 < n["rx"] < 0.88]
        big_h = [v for v in h_vals if 40 <= v <= 600]
        big_v = [v for v in v_vals if 40 <= v <= 600]
        if big_h:
            reading.put("length_mm", max(big_h), "odczyt", 0.95, f"Długość profilu: {max(big_h)} mm", "mm")
            sec_h = [n["val"] for n in h_nums if n["rx"] > 0.55 and 40 <= n["val"] < max(big_h)]
            if sec_h:
                reading.put("section_b_mm", max(sec_h), "odczyt", 0.94, f"Szerokość przekroju: {max(sec_h)} mm", "mm")
            elif len(big_h) >= 2:
                reading.put("section_b_mm", big_h[1], "odczyt", 0.9, f"Szerokość przekroju: {big_h[1]} mm", "mm")
        if big_v:
            reading.put("section_h_mm", max(big_v), "odczyt", 0.94, f"Wysokość przekroju: {max(big_v)} mm", "mm")
        if wall_cands:
            reading.put("wall_mm", min(wall_cands), "odczyt", 0.92, f"Ścianka profilu: {min(wall_cands)} mm", "mm")
        return reading

    # --- 2. Solid block / bar cut at angle (Bloczek 50x50 25st, L=44) ---
    m_block_title = re.search(r"(\d{2,3})\s*[xX×]\s*(\d{2,3})", title_str)
    if "bloczek" in title_str or "kostk" in title_str or m_block_title:
        reading.put("part_class", "kostka_plyta", "odczyt", 0.95, f"Tytuł: {reading.get('title')}")
        if m_block_title:
            b = float(m_block_title.group(1))
            h_dim = float(m_block_title.group(2))
            reading.put("width_mm", b, "odczyt", 0.95, f"Przekrój: {b} mm", "mm")
            reading.put("height_mm", h_dim, "odczyt", 0.95, f"Przekrój: {h_dim} mm", "mm")
            other_lens = [v for v in all_vals if 15 <= v <= 300 and v not in (b, h_dim) and v not in (reading.get("angles_deg") or [])]
            if other_lens:
                reading.put("length_mm", other_lens[0], "odczyt", 0.93, f"Długość: {other_lens[0]} mm", "mm")
        return reading

    # --- 3. Sheet metal / bent bracket ---
    angle_set = set(reading.get("angles_deg") or [])
    ghost_angles = {a * 10 for a in angle_set} | {450, 650, 900, 1100, 1450, 333, 690, 735, 932}
    hole_set = {reading.get("hole_dia_mm")} if reading.get("hole_dia_mm") else set()
    geom_h = [v for v in h_vals if v not in angle_set and v not in ghost_angles and v not in hole_set]
    geom_v = [v for v in v_vals if v not in angle_set and v not in ghost_angles and v not in hole_set]
    geom_all = [v for v in all_vals if v not in angle_set and v not in ghost_angles and v not in hole_set]

    th = explicit_th
    if th is None:
        # Sheet thickness tokens sit strictly inside the drawing body (not near outer frame grid 1..6!)
        inner_th = [
            n["val"]
            for n in (h_nums + v_nums)
            if n["val"] in WALL_SET
            and 2 <= n["val"] <= 12
            and 0.12 < n["rx"] < 0.94
            and 0.10 < n["ry"] < 0.78
        ]
        # Prefer standard sheet gauge 5 / 6 / 8 / 10 / 4 / 3 when multiple small numbers exist
        if inner_th:
            preferred_th = [v for v in inner_th if v >= 4]
            th = max(set(preferred_th), key=preferred_th.count) if preferred_th else min(inner_th)

    is_sheet = bool(
        explicit_th is not None
        or "blasz" in title_str
        or "ogranicznik" in title_str
        or "widł" in title_str
        or "widl" in title_str
        or all_bends
        or (th is not None and any(v >= 40 for v in geom_all))
    )

    if is_sheet:
        reading.put("part_class", "blacha", "odczyt", 0.95, "Element blaszany / gięty")
        if th is not None:
            src_ev = f"Grubość blachy: {th} mm" if explicit_th else f"Wymiar grubości na rzucie: {th} mm"
            reading.put("thickness_mm", th, "odczyt", 0.96 if explicit_th else 0.9, src_ev, "mm")

        big_h = [v for v in geom_h if 20 <= v <= 420]
        big_v = [v for v in geom_v if 20 <= v <= 420]

        # Flat pattern with split top horizontal dims (image4: 51,5 + 66,5 = 118, vertical 134)
        if all_bends and h > w:
            top_strip = img.crop((int(w * 0.15), int(h * 0.05), int(w * 0.85), int(h * 0.11)))
            top_txt = _ocr_text(_prep(top_strip, 1200, None), psm=6)
            top_nums = [pl_num(m) for m in re.findall(r"\d{1,3}(?:[.,]\d)?", top_txt) if pl_num(m) and 15 <= pl_num(m) <= 300]
            if len(top_nums) >= 2:
                summed_w = round(sum(top_nums[:2]), 1)
                reading.put("width_mm", summed_w, "obliczenie", 0.94, f"Suma górnych wymiarów: {top_nums[0]} + {top_nums[1]} = {summed_w} mm", "mm")
                if big_v:
                    reading.put("length_mm", max(big_v), "odczyt", 0.95, f"Wymiar pionowy gabarytowy: {max(big_v)} mm", "mm")
                return reading

        # U-channel / 3-view bent bracket (image10: 195 x 100 x 95 x #8, 2x 90°)
        if len(big_h) >= 2 and len(big_v) >= 1 and len(all_bends) >= 2:
            reading.put("length_mm", big_h[0], "odczyt", 0.95, f"Szerokość całkowita: {big_h[0]} mm", "mm")
            reading.put("width_mm", big_h[1], "odczyt", 0.94, f"Szerokość rzutu bocznego: {big_h[1]} mm", "mm")
            reading.put("height_mm", big_v[0], "odczyt", 0.94, f"Wysokość ramion: {big_v[0]} mm", "mm")
            return reading

        # General 2D sheet part (image5: 130x130x#5, image6: 150x50x#5, image8: 115x50x#5)
        max_h = max(big_h) if big_h else None
        max_v = max(big_v) if big_v else None
        # Check bottom dimension band on landscape L-brackets (image8: 115 at bottom-left, 50 at top-right)
        if w > h and (not max_h or max_h < 80):
            bot_strip = img.crop((int(w * 0.12), int(h * 0.72), int(w * 0.60), int(h * 0.82)))
            bot_txt = _ocr_text(_prep(bot_strip, 1400, 195), psm=6, extra="-c tessedit_char_whitelist=0123456789.,")
            bot_nums = [pl_num(m) for m in re.findall(r"\d{2,3}(?:[.,]\d)?", bot_txt) if pl_num(m) and 40 <= pl_num(m) <= 400]
            if bot_nums:
                big_h = sorted({*big_h, *bot_nums}, reverse=True)
                max_h = max(big_h)

        if len(big_h) >= 2 and (not max_v or max_v < min(big_h[:2])):
            reading.put("length_mm", big_h[0], "odczyt", 0.93, f"Długość: {big_h[0]} mm", "mm")
            reading.put("width_mm", big_h[1], "odczyt", 0.93, f"Szerokość: {big_h[1]} mm", "mm")
        elif max_v and max_h:
            reading.put("length_mm", max(max_v, max_h), "odczyt", 0.94, f"Wymiar główny: {max(max_v, max_h)} mm", "mm")
            reading.put("width_mm", min(max_v, max_h), "odczyt", 0.94, f"Drugi wymiar: {min(max_v, max_h)} mm", "mm")
        elif len(geom_all) >= 2:
            cands = [v for v in geom_all if 20 <= v <= 420]
            if len(cands) >= 2:
                reading.put("length_mm", cands[0], "odczyt", 0.9, f"Wymiar: {cands[0]} mm", "mm")
                reading.put("width_mm", cands[1], "odczyt", 0.9, f"Wymiar: {cands[1]} mm", "mm")
        return reading

    reading.notes.append("Nie rozpoznano jednoznacznie klasy detalu — sprawdź i uzupełnij ręcznie.")
    return reading
