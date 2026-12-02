#!/usr/bin/env bash
# Verify the Render extractor WITHOUT any secret. Run after the first build.
#   ./scripts/render-verify.sh [https://ars-polska-extractor.onrender.com]
set -uo pipefail
BASE="${1:-${EXTRACTOR_URL:-https://ars-polska-extractor.onrender.com}}"
BASE="${BASE%/}"

code() { curl -s -m 90 -o /dev/null -w '%{http_code}' "$@"; }

printf '%-42s %s\n' "GET  ${BASE}/health" "$(code "${BASE}/health")"
printf '%-42s %s\n' "POST ${BASE}/extract (no token)" "$(code -X POST "${BASE}/extract" -d '{}')"
printf '%-42s %s\n' "POST ${BASE}/extract (bad token)" \
  "$(code -X POST "${BASE}/extract" -H 'X-Extractor-Token: wrong' -d '{}')"

cat <<'EOF'

Expected:
  /health                     → 200  (and the panel can wake the service before a call)
  /extract without token      → 401  (proves EXTRACTOR_TOKEN is set on Render)
  /extract with a bad token   → 401

Then, in the app: /wycena → "Wgraj pliki" → upload a drawing.
  · 401 in the UI  → the Worker secret differs from the Render env var
  · "nieosiągalna" → the service is asleep (free plan) or EXTRACTOR_URL is wrong
EOF
