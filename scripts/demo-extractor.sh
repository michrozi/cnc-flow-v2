#!/usr/bin/env bash
# Start the Python extractor locally (so "Wgraj pliki" works in the demo).
#   npm run demo:extractor        → http://127.0.0.1:8799
set -uo pipefail
cd "$(dirname "$0")/.."
PORT="${EXTRACTOR_PORT:-8799}"

python3 - <<'PY' || {
import importlib, sys
missing = [m for m in ("fitz", "PIL", "pytesseract", "openpyxl", "ezdxf") if not importlib.util.find_spec(m)]
if missing:
    print("Brak pakietów Pythona: " + ", ".join(missing))
    print("Zainstaluj:  pip install -r extractor/requirements.txt")
    sys.exit(1)
PY
  echo ""
  echo "Alternatywy:"
  echo "  • Docker:      docker build -t ars-extractor ./extractor && docker run -p ${PORT}:8799 ars-extractor"
  echo "  • Render:      https://render.com → New → Blueprint (patrz docs/RENDER.md)"
  echo "  • Bez OCR:     demo działa bez ekstraktora — otwórz gotową wycenę /wycena/OF-2026-001"
  exit 1
}

command -v tesseract >/dev/null 2>&1 || echo "Uwaga: brak binarki 'tesseract' — OCR (PDF skan/PNG) nie zadziała, DXF/XLSX tak."

echo "→ ekstraktor na http://127.0.0.1:${PORT}  (Ctrl+C kończy)"
cd extractor && exec python3 server.py
