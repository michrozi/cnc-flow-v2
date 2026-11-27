"""Confidentiality redaction for client drawings before display in the ARS Polska UI.

Masks third-party company logos, contractor names, legal ownership disclaimers, and personal
draftsman names while preserving all geometry, dimensions, material, scale, and part titles.
"""
from __future__ import annotations

import io
import re

import pytesseract
from PIL import Image, ImageDraw, ImageFont

# Forbidden third-party terms that must NEVER remain visible on any displayed drawing preview
FORBIDDEN_TOKENS = (
    "gates",
    "rubber",
    "jaworzy",
    "legnica",
    "stemmann",
    "wabtec",
    "bode",
    "gaj",
    "jędrzej",
    "jedrzej",
    "jaskó",
    "jasko",
    "czukiew",
    "laska",
    "schwarzhuber",
    "matysiewicz",
    "zadworna",
    "property",
    "exclusive",
    "confidential",
    "weitergabe",
    "vervielf",
    "schadensersatz",
    "urheber",
    "gmbh",
)


def redact_drawing_png(png_bytes: bytes, client_code: str = "KTR-ZAMAWIAJACY") -> bytes:
    """Detect and cleanly mask third-party identity zones on a technical drawing PNG."""
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    w, h = img.size
    draw = ImageDraw.Draw(img)

    # 1. Scan lower 24% upscaled 2x so even small 6pt legal/company text is detected reliably
    strip_y0 = int(h * 0.76)
    strip = img.crop((0, strip_y0, w, h))
    strip_2x = strip.resize((strip.width * 2, strip.height * 2), Image.Resampling.BICUBIC)
    data = pytesseract.image_to_data(strip_2x, config="--psm 11 -l pol+eng", output_type=pytesseract.Output.DICT)

    boxes_to_mask: list[tuple[int, int, int, int]] = []
    has_sw_template = False
    has_iso_de_template = False

    n = len(data["text"])
    for i in range(n):
        txt = (data["text"][i] or "").strip().lower()
        if not txt:
            continue
        if "gates" in txt or "jaworzy" in txt or "replaces" in txt:
            has_sw_template = True
        if any(k in txt for k in ("stemmann", "weitergabe", "pneumatikrohr", "2dsa250", "bahnstromabnehmer", "gestreckte")):
            has_iso_de_template = True
        if any(tok in txt for tok in FORBIDDEN_TOKENS):
            x0 = max(0, data["left"][i] // 2 - 12)
            y0 = max(0, strip_y0 + data["top"][i] // 2 - 6)
            x1 = min(w, (data["left"][i] + data["width"][i]) // 2 + 18)
            y1 = min(h, strip_y0 + (data["top"][i] + data["height"][i]) // 2 + 8)
            boxes_to_mask.append((x0, y0, x1, y1))

    # 2. Apply clean template-aware masks so graphical logos (which OCR misses) are also 100% covered
    if has_sw_template:
        # SolidWorks template: legal notice box + contractor logo/name box + Drawn-by name cell
        if w > h:
            # Landscape A4/A3/A2 (image2, image7, image8, image9, image10)
            boxes_to_mask.extend([
                (int(w * 0.45), int(h * 0.86), int(w * 0.80), int(h * 0.965)),  # legal notice + logo + company name
                (int(w * 0.89), int(h * 0.82), int(w * 0.965), int(h * 0.855)),  # Drawn-by name
            ])
        else:
            # Portrait A4 (image4, image5, image6)
            boxes_to_mask.extend([
                (int(w * 0.22), int(h * 0.90), int(w * 0.72), int(h * 0.97)),  # legal notice + logo + company name
                (int(w * 0.84), int(h * 0.87), int(w * 0.955), int(h * 0.89)),  # Drawn-by name
            ])

    if has_iso_de_template:
        # German/English A2 drawing (1218947d.pdf): legal notice + logo + company name
        boxes_to_mask.extend([
            (int(w * 0.36), int(h * 0.895), int(w * 0.755), int(h * 0.975)),  # disclaimer + logo + company
            (int(w * 0.74), int(h * 0.89), int(w * 0.79), int(h * 0.935)),   # initials
        ])

    for x0, y0, x1, y1 in boxes_to_mask:
        draw.rectangle([x0, y0, x1, y1], fill=(244, 246, 249), outline=(203, 213, 225), width=1)

    # Stamp clean neutral redaction label on the main masked block so it looks deliberate and serious
    if has_sw_template or has_iso_de_template:
        if has_iso_de_template:
            lx, ly = int(w * 0.37), int(h * 0.925)
        elif w > h:
            lx, ly = int(w * 0.465), int(h * 0.905)
        else:
            lx, ly = int(w * 0.24), int(h * 0.93)
        try:
            font = ImageFont.load_default()
        except Exception:
            font = None
        draw.text((lx, ly), f"ZANONIMIZOWANO · KLIENT: {client_code} · ARS POLSKA", fill=(71, 85, 105), font=font)

    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()
