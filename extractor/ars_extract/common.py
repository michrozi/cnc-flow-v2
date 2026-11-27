"""Shared helpers: field provenance, Polish number parsing, material table."""
from __future__ import annotations

import re
from dataclasses import dataclass, field, asdict
from typing import Any

# source: odczyt | obliczenie | zapytanie | zalozenie | recznie
SOURCES = ("odczyt", "obliczenie", "zapytanie", "zalozenie", "recznie")


@dataclass
class Field:
    value: Any
    source: str
    confidence: float = 0.9
    evidence: str = ""
    unit: str = ""
    origin: str = ""  # file name the value came from

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class PartReading:
    """Everything one file tells us about one part."""

    file_name: str
    file_kind: str
    fields: dict[str, Field] = field(default_factory=dict)
    dims: list[dict] = field(default_factory=list)  # every dimension value found
    bom: list[dict] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    raw_text: str = ""
    preview_png: bytes | None = None

    def put(self, key: str, value: Any, source: str, confidence: float = 0.9, evidence: str = "", unit: str = ""):
        if value is None or value == "":
            return
        self.fields[key] = Field(value, source, confidence, evidence, unit, self.file_name)

    def get(self, key: str, default=None):
        f = self.fields.get(key)
        return f.value if f else default

    def to_dict(self) -> dict:
        return {
            "file_name": self.file_name,
            "file_kind": self.file_kind,
            "fields": {k: v.to_dict() for k, v in self.fields.items()},
            "dims": self.dims,
            "bom": self.bom,
            "notes": self.notes,
            "raw_text": self.raw_text[:4000],
        }


NUM_RE = re.compile(r"^\d{1,4}(?:[.,]\d{1,2})?$")


def pl_num(s: str) -> float | None:
    s = s.strip().replace(" ", "")
    if not s:
        return None
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return None


def fmt_pl(v: float, nd: int = 1) -> str:
    if v is None:
        return ""
    if abs(v - round(v)) < 1e-6:
        return str(int(round(v)))
    return f"{v:.{nd}f}".rstrip("0").rstrip(".").replace(".", ",")


# Material table: density g/cm3, family. Prices live in the app settings (editable), not here.
MATERIALS: dict[str, dict] = {
    "1.4571": {"family": "nierdzewna", "rho": 7.98, "aisi": "316Ti"},
    "1.4541": {"family": "nierdzewna", "rho": 7.90, "aisi": "321"},
    "1.4404": {"family": "nierdzewna", "rho": 7.98, "aisi": "316L"},
    "1.4401": {"family": "nierdzewna", "rho": 7.98, "aisi": "316"},
    "1.4301": {"family": "nierdzewna", "rho": 7.90, "aisi": "304"},
    "1.4305": {"family": "nierdzewna", "rho": 7.90, "aisi": "303"},
    "S355": {"family": "konstrukcyjna", "rho": 7.85},
    "S235": {"family": "konstrukcyjna", "rho": 7.85},
    "C45": {"family": "węglowa", "rho": 7.85},
    "42CRMO4": {"family": "stopowa", "rho": 7.85},
    "16MNCR5": {"family": "stopowa", "rho": 7.85},
    "6082": {"family": "aluminium", "rho": 2.70},
    "6061": {"family": "aluminium", "rho": 2.70},
    "7075": {"family": "aluminium", "rho": 2.81},
    "5754": {"family": "aluminium", "rho": 2.66},
    "CW614N": {"family": "mosiądz", "rho": 8.47},
    "POM": {"family": "tworzywo", "rho": 1.41},
}

_MAT_PATTERNS = [
    (re.compile(r"\b(1[.,]4571|1[.,]4541|1[.,]4404|1[.,]4401|1[.,]4301|1[.,]4305)\b"), lambda m: m.group(1).replace(",", ".")),
    (re.compile(r"\bS\s?355(?:J[R02]|J2\+N|MC)?\b", re.I), lambda m: "S355"),
    (re.compile(r"\bS\s?235(?:J[R02])?\b", re.I), lambda m: "S235"),
    (re.compile(r"\bC45E?\b", re.I), lambda m: "C45"),
    (re.compile(r"\b42\s?Cr\s?Mo\s?4\b", re.I), lambda m: "42CRMO4"),
    (re.compile(r"\b16\s?Mn\s?Cr\s?5\b", re.I), lambda m: "16MNCR5"),
    (re.compile(r"\b(?:AW-?|EN\s?AW-?)?(6082|6061|7075|5754)\b"), lambda m: m.group(1)),
    (re.compile(r"\b(?:CW614N|CuZn39Pb3)\b", re.I), lambda m: "CW614N"),
    (re.compile(r"\bPOM(?:-C)?\b"), lambda m: "POM"),
]


def find_materials(text: str) -> list[str]:
    found: list[str] = []
    for rx, norm in _MAT_PATTERNS:
        for m in rx.finditer(text or ""):
            code = norm(m)
            if code not in found:
                found.append(code)
    return found


def density(code: str | None) -> float | None:
    if not code:
        return None
    meta = MATERIALS.get(code.upper()) or MATERIALS.get(code)
    return meta["rho"] if meta else None


ANGLE_RE = re.compile(r"(\d{2,3})\s*[°º˚]")
HOLES_RE = re.compile(r"(\d{1,2})\s*[xX×]\s*[ØⲐ⌀øOo0@]\s*(\d{1,3}(?:[.,]\d)?)")
THICK_RE = re.compile(r"Grubo[śs][ćc]\s*(?:blachy)?\s*[-–:=]?\s*(\d{1,2}(?:[.,]\d)?)\s*mm", re.I)
BEND_UP_RE = re.compile(r"W\s*g[óo]r[ęe]\s*(\d{2,3})", re.I)
BEND_DOWN_RE = re.compile(r"W\s*d[óo][łl]\s*(\d{2,3})", re.I)
SCALE_RE = re.compile(r"\b(1\s*:\s*\d{1,2}|\d{1,2}\s*:\s*1)\b")
TUBE_RE = re.compile(r"\bRo\.?\s*(\d{1,3}(?:[.,]\d)?)\s*[xX×]\s*(\d{1,2}(?:[.,]\d{1,2})?)", re.I)
