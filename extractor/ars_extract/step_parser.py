"""OpenCascade B-rep STEP geometry reader (exact volume, bbox, cylinders, bends)."""
from __future__ import annotations

import os
import tempfile
from collections import Counter

from .common import PartReading, density, find_materials


def parse_step(data: bytes, file_name: str) -> PartReading:
    reading = PartReading(file_name=file_name, file_kind="step")
    text_head = data[:16384].decode("utf-8", errors="ignore")
    reading.raw_text = text_head[:4000]

    # Only check STEP HEADER;...ENDSEC; for explicit material string (never DATA floats!)
    hdr_end = text_head.upper().find("ENDSEC;")
    header_only = text_head[:hdr_end] if hdr_end > 0 else text_head[:1024]
    mats = find_materials(header_only)
    if mats:
        reading.put("material", mats[0], "odczyt", 0.75, f"Nagłówek STEP: {mats[0]}")

    from OCP.Bnd import Bnd_Box
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepGProp import BRepGProp
    from OCP.GeomAbs import GeomAbs_Cylinder, GeomAbs_Plane, GeomAbs_Torus
    from OCP.GProp import GProp_GProps
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.STEPControl import STEPControl_Reader
    from OCP.TopAbs import TopAbs_FACE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopoDS import TopoDS

    with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tf:
        tf.write(data)
        tmp_path = tf.name

    try:
        reader = STEPControl_Reader()
        status = reader.ReadFile(tmp_path)
        if status != IFSelect_RetDone:
            reading.notes.append("Nie udało się wczytać pliku STEP w jądrze OpenCascade.")
            return reading

        reader.TransferRoots()
        shape = reader.OneShape()

        props = GProp_GProps()
        BRepGProp.VolumeProperties_s(shape, props)
        vol_mm3 = abs(props.Mass())
        vol_cm3 = vol_mm3 / 1000.0

        box = Bnd_Box()
        BRepBndLib.Add_s(shape, box)
        c0 = box.CornerMin()
        c1 = box.CornerMax()
        bx = round(abs(c1.X() - c0.X()), 2)
        by = round(abs(c1.Y() - c0.Y()), 2)
        bz = round(abs(c1.Z() - c0.Z()), 2)
        dims_sorted = sorted([bx, by, bz], reverse=True)

        cyl_radii: Counter[float] = Counter()
        tor_pairs: list[tuple[float, float]] = []
        plane_count = 0

        exp = TopExp_Explorer(shape, TopAbs_FACE)
        while exp.More():
            surf = BRepAdaptor_Surface(TopoDS.Face(exp.Current()))
            stype = surf.GetType()
            if stype == GeomAbs_Cylinder:
                r = round(surf.Cylinder().Radius(), 2)
                if r > 0.1:
                    cyl_radii[r] += 1
            elif stype == GeomAbs_Torus:
                tor = surf.Torus()
                tor_pairs.append((round(tor.MajorRadius(), 1), round(tor.MinorRadius(), 2)))
            elif stype == GeomAbs_Plane:
                plane_count += 1
            exp.Next()

        reading.put("volume_cm3", round(vol_cm3, 3), "odczyt", 0.99, f"Objętość B-rep: {round(vol_mm3, 1)} mm³", "cm³")
        reading.put("bbox_mm", [dims_sorted[0], dims_sorted[1], dims_sorted[2]], "odczyt", 0.98, f"Gabaryt 3D: {dims_sorted[0]}×{dims_sorted[1]}×{dims_sorted[2]} mm", "mm")
        reading.dims.extend([
            {"label": "bbox_max", "value": dims_sorted[0], "unit": "mm"},
            {"label": "bbox_mid", "value": dims_sorted[1], "unit": "mm"},
            {"label": "bbox_min", "value": dims_sorted[2], "unit": "mm"},
        ])

        # Detect bent tube / pipe: concentric cylindrical pairs (outer R & inner r) + bend tori
        distinct_r = sorted(cyl_radii.keys(), reverse=True)
        is_tube = False
        if len(distinct_r) >= 2 and tor_pairs:
            # Find pair matching torus minor radii
            tor_minors = {mr for _, mr in tor_pairs}
            matched_r = sorted([r for r in distinct_r if r in tor_minors], reverse=True)
            if len(matched_r) >= 2:
                r_out, r_in = matched_r[0], matched_r[1]
                od = round(r_out * 2.0, 2)
                wall = round(r_out - r_in, 2)
                if 0.3 <= wall < od / 2.0:
                    is_tube = True
                    # Count bends = distinct torus bend sections (outer + inner torus per bend -> //2)
                    bend_count = max(1, len(tor_pairs) // 2)
                    bend_r = sorted({maj for maj, _ in tor_pairs})[0]
                    area_mm2 = 3.141592653589793 * (r_out**2 - r_in**2)
                    dev_len = round(vol_mm3 / area_mm2, 1) if area_mm2 > 0 else dims_sorted[0]

                    reading.put("part_class", "rura_profil", "obliczenie", 0.98, f"Współosiowe walce R{r_out}/R{r_in} + {bend_count} gięć torusowych")
                    reading.put("outer_dia_mm", od, "odczyt", 0.99, f"Walec zewnętrzny R={r_out} mm", "mm")
                    reading.put("wall_mm", wall, "odczyt", 0.99, f"Różnica promieni R{r_out} - R{r_in}", "mm")
                    reading.put("developed_length_mm", dev_len, "obliczenie", 0.96, f"V / A = {round(vol_mm3, 1)} / {round(area_mm2, 2)}", "mm")
                    reading.put("bends_count", bend_count, "odczyt", 0.95, f"{len(tor_pairs)} powierzchni torusowych (R={bend_r})", "szt.")
                    reading.put("bend_radius_mm", bend_r, "odczyt", 0.95, f"Promień główny torusa R={bend_r}", "mm")

        if not is_tube:
            # Turned shaft vs prismatic / sheet
            total_cyl = sum(cyl_radii.values())
            if total_cyl >= 3 and plane_count <= 6 and abs(dims_sorted[1] - dims_sorted[2]) < 1.0:
                reading.put("part_class", "walek_tuleja", "obliczenie", 0.9, f"Dominujące powierzchnie walcowe ({total_cyl})")
                reading.put("outer_dia_mm", dims_sorted[1], "odczyt", 0.95, "Średnica gabarytowa 3D", "mm")
                reading.put("length_mm", dims_sorted[0], "odczyt", 0.95, "Długość osiowa 3D", "mm")
            elif dims_sorted[2] <= 15.0 and dims_sorted[0] / max(dims_sorted[2], 0.1) >= 6.0:
                reading.put("part_class", "blacha", "obliczenie", 0.85, f"Cienkościenny gabaryt 3D ({dims_sorted[2]} mm)")
                reading.put("length_mm", dims_sorted[0], "odczyt", 0.92, "Gabaryt 3D X", "mm")
                reading.put("width_mm", dims_sorted[1], "odczyt", 0.92, "Gabaryt 3D Y", "mm")
                reading.put("thickness_mm", dims_sorted[2], "odczyt", 0.9, "Gabaryt 3D Z", "mm")
            else:
                reading.put("part_class", "kostka_plyta", "obliczenie", 0.85, f"Bryła pryzmatyczna ({plane_count} płaszczyzn)")
                reading.put("length_mm", dims_sorted[0], "odczyt", 0.95, "Gabaryt 3D X", "mm")
                reading.put("width_mm", dims_sorted[1], "odczyt", 0.95, "Gabaryt 3D Y", "mm")
                reading.put("height_mm", dims_sorted[2], "odczyt", 0.95, "Gabaryt 3D Z", "mm")

            # Small internal cylinders as holes (excluding main outer diameter)
            max_r = distinct_r[0] if distinct_r else 0
            hole_faces = sum(cnt for r, cnt in cyl_radii.items() if r < max_r * 0.45 and r <= 25.0)
            if hole_faces > 0:
                reading.put("holes_count", hole_faces, "obliczenie", 0.8, f"Wewnętrzne walce otworów ({hole_faces})", "szt.")

        # Compute mass only if material was read from STEP; merge.py computes mass once material is known from PDF/RFQ!
        mat = reading.get("material")
        if mat:
            rho = density(mat)
            if rho:
                reading.put("net_mass_kg", round(vol_cm3 * rho / 1000.0, 4), "obliczenie", 0.98, f"V={round(vol_cm3, 2)} cm³ × ρ={rho}", "kg")

        return reading
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
