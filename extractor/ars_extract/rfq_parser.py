"""RFQ spreadsheet parser (.xlsx / .csv): article, material, blank cut length, free-issue flag, quantity tiers."""
from __future__ import annotations

import csv
import io
import re

import openpyxl

from .common import PartReading, TUBE_RE, find_materials, pl_num

STD_TIERS = {1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 500, 1000}


def parse_rfq(data: bytes, file_name: str) -> PartReading:
    reading = PartReading(file_name=file_name, file_kind="rfq")
    rows: list[list[str]] = []

    if file_name.lower().endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True)
        ws = wb.active
        for r in ws.iter_rows(values_only=True):
            vals = [str(c).strip() if c is not None else "" for c in r]
            if any(vals):
                rows.append(vals)
    else:
        txt = data.decode("utf-8", errors="ignore")
        for r in csv.reader(io.StringIO(txt)):
            vals = [c.strip() for c in r]
            if any(vals):
                rows.append(vals)

    flat = "\n".join(" | ".join(c for c in r if c) for r in rows)
    reading.raw_text = flat[:4000]

    # RFQ number
    m_rfq = re.search(r"RFQ\s*(?:Number|Nr)?\s*[:|]?\s*([A-Z0-9_\-/]{4,})", flat, re.I)
    if m_rfq:
        reading.put("rfq_number", m_rfq.group(1), "zapytanie", 0.95, m_rfq.group(0))

    # Locate header row containing Article / Quantity
    header_idx = -1
    qty_cols: list[int] = []
    art_col = -1
    desc_col = -1
    spec_col = -1

    for idx, r in enumerate(rows):
        joined = " ".join(r).lower()
        if "article" in joined or "indeks" in joined or "numer" in joined:
            header_idx = idx
            for ci, cell in enumerate(r):
                cl = cell.lower()
                if "article number" in cl or cl in ("art.", "art. nr", "indeks", "pn"):
                    art_col = ci
                elif "description" in cl or "opis" in cl or "nazwa" in cl:
                    desc_col = ci
                elif "specification" in cl or "specyfikacja" in cl:
                    spec_col = ci
                elif "quantity" in cl or cl in ("ilość", "ilosc", "qty"):
                    qty_cols.append(ci)
            break

    data_row = rows[header_idx + 1] if (0 <= header_idx < len(rows) - 1) else []

    if data_row:
        if 0 <= art_col < len(data_row) and data_row[art_col]:
            reading.put("article_number", data_row[art_col], "zapytanie", 0.98, f"Kolumna Article Number: {data_row[art_col]}")
        if 0 <= desc_col < len(data_row) and data_row[desc_col]:
            desc = data_row[desc_col]
            reading.put("rfq_description", desc, "zapytanie", 0.95, desc)
            # Extract Ro ODxWallxBlankLen (e.g. "RO 12x1.5x1070,5LG")
            m_ro_len = re.search(
                r"\bRo\.?\s*(\d{1,3}(?:[.,]\d)?)\s*[xX×]\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*[xX×]\s*(\d{2,4}(?:[.,]\d{1,2})?)",
                desc,
                re.I,
            )
            if m_ro_len:
                reading.put("outer_dia_mm", pl_num(m_ro_len.group(1)), "zapytanie", 0.92, desc, "mm")
                reading.put("wall_mm", pl_num(m_ro_len.group(2)), "zapytanie", 0.92, desc, "mm")
                reading.put("blank_length_mm", pl_num(m_ro_len.group(3)), "zapytanie", 0.96, f"Długość cięcia w RFQ: {m_ro_len.group(0)}", "mm")
            elif TUBE_RE.search(desc):
                mt = TUBE_RE.search(desc)
                reading.put("outer_dia_mm", pl_num(mt.group(1)), "zapytanie", 0.9, desc, "mm")
                reading.put("wall_mm", pl_num(mt.group(2)), "zapytanie", 0.9, desc, "mm")

        if 0 <= spec_col < len(data_row) and data_row[spec_col]:
            spec = data_row[spec_col]
            reading.put("rfq_spec", spec, "zapytanie", 0.95, spec)

        # Quantity tiers from Quantity columns
        tiers: list[int] = []
        for ci in qty_cols:
            if ci < len(data_row) and re.fullmatch(r"\d{1,5}", data_row[ci]):
                tiers.append(int(data_row[ci]))
        if tiers:
            reading.put("qty_tiers", sorted(dict.fromkeys(tiers)), "zapytanie", 0.99, f"Progi ilościowe z RFQ: {tiers}", "szt.")

    # Fallback tier scan if columns weren't labeled Quantity
    if "qty_tiers" not in reading.fields:
        for r in rows:
            nums = [int(c) for c in r if re.fullmatch(r"\d{1,4}", c) and int(c) in STD_TIERS]
            if len(nums) >= 3:
                reading.put("qty_tiers", sorted(dict.fromkeys(nums)), "zapytanie", 0.9, f"Progi ilościowe: {nums}", "szt.")
                break

    # Material in RFQ
    mats = find_materials(flat)
    if mats:
        reading.put("material", mats[0], "zapytanie", 0.95, f"Gatunek w arkuszu RFQ: {mats[0]}")

    # Free-issue / customer-supplied material check
    if re.search(r"materiale?\s+powierzon|powierzony|free[\s-]?issue|customer[\s-]?supplied", flat, re.I):
        reading.put("free_issue", True, "zapytanie", 0.98, "Zapis w specyfikacji: materiał powierzony")
    else:
        reading.put("free_issue", False, "zapytanie", 0.8, "Brak zapisu o materiale powierzonym")

    return reading
