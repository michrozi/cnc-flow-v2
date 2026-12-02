#!/usr/bin/env bash
# Local demo — no Cloudflare/Render account needed.
#   npm run demo          → http://localhost:3000 (LAN reachable)
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-3000}"

[ -d node_modules ] || npm ci

# Local D1 (best effort — the app also creates its schema + seed on the first request)
if npx wrangler d1 migrations apply cnc-flow-v2-d1 --local -y >/tmp/ars-migrate.log 2>&1; then
  echo "→ local D1 ready (cnc-flow-v2-d1)"
else
  echo "→ local D1: using self-migration (see /tmp/ars-migrate.log if something looks empty)"
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo ""
echo "  Pulpit      http://localhost:${PORT}/"
echo "  Wycena      http://localhost:${PORT}/wycena/OF-2026-001   ← seeded part, drawing + kalkulacja"
echo "  Plan        http://localhost:${PORT}/planowanie?rule=EDD"
echo "  Raporty     http://localhost:${PORT}/raporty"
echo "  Hala (APK)  http://localhost:${PORT}/apk"
[ -n "${LAN_IP}" ] && echo "  W sieci LAN http://${LAN_IP}:${PORT}/  (telefon w tej samej sieci)"
echo ""
echo "  Uwaga: wgrywanie rysunków wymaga usługi ekstraktora (npm run demo:extractor)."
echo ""
exec npx vite dev --host 0.0.0.0 --port "${PORT}"
