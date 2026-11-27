#!/usr/bin/env python3
"""Golden test suite against all 12 real ARS Polska technical drawings, STEP, DXF, and RFQ files.

Pass criteria from docs/KONTEKST_WDROZENIA.md:
  - >= 90% of expected engineering fields extracted accurately
  - 0 silent defaults (no invented material/mass shown as odczyt)
  - STEP mass within +/-3% of 0.423 kg
  - DXF does NOT report A2 frame (594x420)
  - Bundle merge detects material conflict (1.4541 vs 1.4571) AND blank vs developed length (+11,1 mm)
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ars_extract import extract_bundle

SAMPLES_DIR = os.environ.get(
    "ARS_SAMPLES_DIR",
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/581392a8-05b1-444d-89f9-bdb26633cb0e/scratch/ars_samples",
)


def load_file(name: str) -> dict:
    with open(os.path.join(SAMPLES_DIR, name), "rb") as f:
        return {"name": name, "bytes": f.read()}


def close(actual, expected, tol=0.5):
    if actual is None:
        return False
    return abs(float(actual) - float(expected)) <= tol


def main():
    checks: list[tuple[str, bool, str]] = []

    def check(label: str, ok: bool, detail: str = ""):
        checks.append((label, ok, detail))
        mark = "PASS" if ok else "FAIL"
        print(f"  [{mark}] {label}" + (f" -> {detail}" if detail else ""))

    # 1. Bundle 1218947: PDF + STEP + DXF + RFQ XLSX together
    print("\n=== 1. Pakiet 1218947 (PDF + STEP + DXF + RFQ) ===")
    b1 = extract_bundle(
        [load_file("1218947d.pdf"), load_file("1218947.STEP"), load_file("1218947.DXF"), load_file("FSP_2026_6_SL.xlsx")],
        redact=False,
    )
    f1 = b1["fields"]
    check("1218947 article_number", f1.get("article_number", {}).get("value") == "1218947", str(f1.get("article_number", {}).get("value")))
    check("1218947 part_class == rura_profil", b1["part_class"] == "rura_profil", str(b1["part_class"]))
    check("1218947 outer_dia == 12", close(f1.get("outer_dia_mm", {}).get("value"), 12.0, 0.2), str(f1.get("outer_dia_mm", {}).get("value")))
    check("1218947 wall == 1.5", close(f1.get("wall_mm", {}).get("value"), 1.5, 0.1), str(f1.get("wall_mm", {}).get("value")))
    check("1218947 developed_length == 1059.4", close(f1.get("developed_length_mm", {}).get("value"), 1059.4, 2.0), str(f1.get("developed_length_mm", {}).get("value")))
    check("1218947 STEP mass within 3% of 0.423", close(f1.get("step_mass_kg", {}).get("value"), 0.423, 0.013), str(f1.get("step_mass_kg", {}).get("value")))
    check("1218947 blank_length == 1070.5", close(b1["blank"].get("blank_length_mm"), 1070.5, 0.5), str(b1["blank"].get("blank_length_mm")))
    check("1218947 free_issue == True", b1["blank"].get("free_issue") is True, str(b1["blank"].get("free_issue")))
    check("1218947 qty_tiers == [1,5,10,15,20,50,100]", f1.get("qty_tiers", {}).get("value") == [1, 5, 10, 15, 20, 50, 100], str(f1.get("qty_tiers", {}).get("value")))
    check("1218947 conflict material 1.4571 vs 1.4541", any("materiału" in c["field"].lower() for c in b1["conflicts"]), str(b1["conflicts"]))
    check("1218947 conflict blank vs developed +11.1", any("przygotówki" in c["field"].lower() for c in b1["conflicts"]), str(b1["conflicts"]))
    check("1218947 tolerance ISO 2768-mk", "2768" in str(f1.get("tolerance", {}).get("value", "")), str(f1.get("tolerance", {}).get("value")))
    check("1218947 Ra 12,5", "12,5" in str(f1.get("roughness", {}).get("value", "")), str(f1.get("roughness", {}).get("value")))

    # 2. Standalone STEP must NOT silently invent S355
    print("\n=== 2. Standalone STEP (zero silent defaults) ===")
    s_only = extract_bundle([load_file("1218947.STEP")], redact=False)
    check("STEP alone has NO silent material", "material" not in s_only["fields"], str(s_only["fields"].get("material")))
    check("STEP alone reports OD=12, wall=1.5", close(s_only["fields"].get("outer_dia_mm", {}).get("value"), 12.0, 0.1) and close(s_only["fields"].get("wall_mm", {}).get("value"), 1.5, 0.1), str((s_only["fields"].get("outer_dia_mm"), s_only["fields"].get("wall_mm"))))
    check("STEP alone volume ~52.97 cm3", close(s_only["fields"].get("volume_cm3", {}).get("value"), 52.97, 0.5), str(s_only["fields"].get("volume_cm3", {}).get("value")))

    # 3. Standalone DXF must NOT report A2 frame 594x420
    print("\n=== 3. Standalone DXF (excludes A2 frame) ===")
    d_only = extract_bundle([load_file("1218947.DXF")], redact=False)
    check("DXF not 594x420 sheet", d_only["finished"].get("length_mm") != 594 and d_only["part_class"] == "rura_profil", str((d_only["part_class"], d_only["finished"].get("summary"))))
    check("DXF reads developed_length 1059.4", close(d_only["fields"].get("developed_length_mm", {}).get("value"), 1059.4, 0.5), str(d_only["fields"].get("developed_length_mm", {}).get("value")))

    # 4. All 8 real PNG drawings from Friction Stand
    print("\n=== 4. Rysunki PNG (Blaszki, Profile, Bloczek, Złożenie) ===")
    png_specs = [
        ("image4.png", "blacha", "S355", {"length_mm": 134, "width_mm": 118, "thickness_mm": 5, "bends_count": 2, "holes_count": 2}),
        ("image5.png", "blacha", "S355", {"length_mm": 130, "width_mm": 130, "thickness_mm": 5}),
        ("image6.png", "blacha", "S355", {"length_mm": 150, "width_mm": 50, "thickness_mm": 5}),
        ("image7.png", "rura_profil", "S355", {"length_mm": 360, "section_b_mm": 150, "section_h_mm": 100, "wall_mm": 3}),
        ("image8.png", "blacha", "S355", {"length_mm": 115, "width_mm": 50, "thickness_mm": 5}),
        ("image9.png", "kostka_plyta", "S355", {"width_mm": 50, "height_mm": 50, "length_mm": 44}),
        ("image10.png", "blacha", "S355", {"length_mm": 195, "width_mm": 100, "height_mm": 95, "thickness_mm": 8, "bends_count": 2}),
        ("image2.png", "konstrukcja_spawana", None, {"bom_min": 8}),
    ]

    for fname, exp_class, exp_mat, exp_nums in png_specs:
        res = extract_bundle([load_file(fname)], redact=False)
        ff = res["fields"]
        print(f"  -- {fname}: title={ff.get('title',{}).get('value')!r} class={res['part_class']} mat={ff.get('material',{}).get('value')} sum={res['finished'].get('summary')!r}")
        check(f"{fname} class == {exp_class}", res["part_class"] == exp_class, str(res["part_class"]))
        if exp_mat:
            check(f"{fname} material == {exp_mat}", ff.get("material", {}).get("value") == exp_mat, str(ff.get("material", {}).get("value")))
        for k, ev in exp_nums.items():
            if k == "bom_min":
                check(f"{fname} bom >= {ev}", len(res["bom"]) >= ev, f"got {len(res['bom'])}")
            else:
                av = ff.get(k, {}).get("value")
                check(f"{fname} {k} == {ev}", close(av, ev, 1.5), f"got {av}")

    passed = sum(1 for _, ok, _ in checks if ok)
    total = len(checks)
    pct = (passed / total) * 100.0 if total else 0.0
    print(f"\n=== WYNIK TESTU ZŁOTEGO: {passed}/{total} ({pct:.1f}%) ===")
    sys.exit(0 if pct >= 90.0 else 1)


if __name__ == "__main__":
    main()
