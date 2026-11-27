#!/usr/bin/env python3
"""Generate confidentiality-redacted PNG previews of all real ARS Polska drawings into public/rysunki/
and verify zero forbidden contractor/person strings remain visible via OCR."""
from __future__ import annotations

import os
import sys

import pymupdf
import pytesseract
from PIL import Image

REPO = "/home/antigravity/michrozi/cnc-flow-v2"
SAMPLES = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/581392a8-05b1-444d-89f9-bdb26633cb0e/scratch/ars_samples"
OUT_DIR = os.path.join(REPO, "public", "rysunki")

sys.path.insert(0, os.path.join(REPO, "extractor"))
from ars_extract.redact import FORBIDDEN_TOKENS, redact_drawing_png


def render_pdf_png(pdf_path: str) -> bytes:
    doc = pymupdf.open(pdf_path)
    page = doc[0]
    zoom = min(2.0, 1400.0 / max(page.rect.width, 1.0))
    return page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False).tobytes("png")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    jobs = [
        ("1218947d.pdf", "1218947_rura.png", "KTR-A", True),
        ("image2.png", "stojak_zlozenie.png", "KTR-B", False),
        ("image4.png", "blaszka_ogranicznik_lewa.png", "KTR-B", False),
        ("image5.png", "blaszka_trojkat.png", "KTR-B", False),
        ("image6.png", "blaszka_gieta_145.png", "KTR-B", False),
        ("image7.png", "mocowanie_widly_rog.png", "KTR-B", False),
        ("image8.png", "blaszka_L.png", "KTR-B", False),
        ("image9.png", "bloczek_50x50.png", "KTR-B", False),
        ("image10.png", "mocowanie_widly.png", "KTR-B", False),
    ]

    for src_name, dst_name, client_code, is_pdf in jobs:
        src = os.path.join(SAMPLES, src_name)
        raw = render_pdf_png(src) if is_pdf else open(src, "rb").read()
        redacted = redact_drawing_png(raw, client_code=client_code)
        dst = os.path.join(OUT_DIR, dst_name)
        with open(dst, "wb") as f:
            f.write(redacted)

        # Verify confidentiality: OCR lower strip of saved redacted image
        im = Image.open(dst)
        w, h = im.size
        strip = im.crop((0, int(h * 0.76), w, h))
        ocr_check = pytesseract.image_to_string(strip, config="--psm 11 -l pol+eng").lower()
        leaks = [t for t in FORBIDDEN_TOKENS if t in ocr_check]
        status = f"LEAK={leaks}" if leaks else "CLEAN"
        print(f"  {dst_name:32s} ({len(redacted)//1024:3d} KB) -> {status}")

    print("DONE_REDACTING_DRAWINGS")


if __name__ == "__main__":
    main()
