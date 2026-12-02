#!/usr/bin/env bash
# Public demo link in ~1 minute — no Cloudflare account, no API token.
#   npm run demo:public
# Prints a https://<random>.trycloudflare.com URL. It lives as long as this process runs.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-3000}"
CACHE="node_modules/.cache"
BIN="${CACHE}/cloudflared"

[ -d node_modules ] || npm ci
mkdir -p "${CACHE}"

if [ ! -x "${BIN}" ]; then
  case "$(uname -s)" in
    Linux) OS=linux ;;
    Darwin) OS=darwin ;;
    *) echo "Unsupported OS for automatic cloudflared download — install it manually."; exit 1 ;;
  esac
  case "$(uname -m)" in
    x86_64|amd64) ARCH=amd64 ;;
    aarch64|arm64) ARCH=arm64 ;;
    *) echo "Unsupported CPU arch — install cloudflared manually."; exit 1 ;;
  esac
  echo "→ pobieram cloudflared (${OS}-${ARCH})…"
  curl -fsSL -o "${BIN}" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-${OS}-${ARCH}"
  chmod +x "${BIN}"
fi

npx wrangler d1 migrations apply cnc-flow-v2-d1 --local -y >/tmp/ars-migrate.log 2>&1 || true

npx vite dev --host 0.0.0.0 --port "${PORT}" >/tmp/ars-demo.log 2>&1 &
APP_PID=$!
cleanup() { kill "${APP_PID}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

printf '→ czekam na aplikację'
for _ in $(seq 1 90); do
  if curl -sf -o /dev/null "http://localhost:${PORT}/"; then printf ' ok\n'; break; fi
  printf '.'; sleep 1
done
curl -sf -o /dev/null "http://localhost:${PORT}/" || { echo " aplikacja nie wstała — /tmp/ars-demo.log"; tail -12 /tmp/ars-demo.log; exit 1; }

echo ""
echo "→ otwieram tunel publiczny (Ctrl+C zamyka link)…"
echo ""
# http2 = TCP, działa też za firmowym firewallem, który blokuje UDP/QUIC
exec "${BIN}" tunnel --no-autoupdate --protocol http2 --url "http://localhost:${PORT}"
