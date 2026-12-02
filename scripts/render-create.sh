#!/usr/bin/env bash
# Create/update the Render extractor service WITHOUT pasting the API key anywhere but your own shell.
#
#   export RENDER_API_KEY=rnd_xxx        # Render → Account Settings → API Keys (never commit it)
#   ./scripts/render-create.sh
#
# The script prints the EXTRACTOR_TOKEN it generated — put the same value into the Worker with:
#   npx wrangler secret put EXTRACTOR_TOKEN
#   npx wrangler secret put EXTRACTOR_TOKEN --env production
set -euo pipefail

: "${RENDER_API_KEY:?export RENDER_API_KEY first (Render -> Account Settings -> API Keys)}"

API="https://api.render.com/v1"
NAME="${NAME:-ars-polska-extractor}"
REPO="${REPO:-https://github.com/michrozi/cnc-flow-v2}"
BRANCH="${BRANCH:-feat/ars-rebuild}"
ROOT_DIR="${ROOT_DIR:-extractor}"
DOCKERFILE="${DOCKERFILE:-./Dockerfile}"
PLAN="${PLAN:-free}"
REGION="${REGION:-frankfurt}"
HEALTH_PATH="${HEALTH_PATH:-/health}"
TOKEN="${EXTRACTOR_TOKEN:-$(openssl rand -hex 24)}"

auth=(-H "Authorization: Bearer ${RENDER_API_KEY}" -H "Accept: application/json")
say() { printf '%s\n' "$*"; }
jget() { python3 -c "import json,sys;d=json.load(sys.stdin);print($1)"; }

say "→ workspace…"
if [ -z "${OWNER_ID:-}" ]; then
  owners_json="$(curl -sS -m 30 "${auth[@]}" "${API}/owners")" || true
  OWNER_ID="$(printf '%s' "${owners_json}" | python3 -c 'import json,sys
try:
    d = json.load(sys.stdin)
    print(d[0]["owner"]["id"] if isinstance(d, list) and d else "")
except Exception:
    print("")')"
  if [ -z "${OWNER_ID}" ]; then
    say "Could not read workspaces — is RENDER_API_KEY valid? (set OWNER_ID to skip this step)"
    say "Response: ${owners_json:0:200}"
    exit 1
  fi
fi
say "  owner=${OWNER_ID}"

say "→ looking for existing service '${NAME}'…"
SERVICE_ID="$(curl -sf "${auth[@]}" "${API}/services?name=${NAME}&limit=1" \
  | python3 -c 'import json,sys
d=json.load(sys.stdin)
print(d[0]["service"]["id"] if d and d[0].get("service") else "")')"

if [ -z "${SERVICE_ID}" ]; then
  say "→ creating service (docker, ${PLAN}, ${REGION})…"
  payload() {
    python3 - "$1" <<'PY'
import json, sys, os
mode = sys.argv[1]  # 'runtime' | 'env'
e = os.environ
details = {
    "plan": e["PLAN"], "region": e["REGION"], "healthCheckPath": e["HEALTH_PATH"],
    "envSpecificDetails": {"dockerfilePath": e["DOCKERFILE"]},
}
details["runtime" if mode == "runtime" else "env"] = "docker"
body = {
    "type": "web_service", "name": e["NAME"], "ownerId": e["OWNER_ID"],
    "repo": e["REPO"], "branch": e["BRANCH"], "rootDir": e["ROOT_DIR"],
    "autoDeployTrigger": "commit",
    "envVars": [{"key": "OMP_THREAD_LIMIT", "value": "1"},
                {"key": "MALLOC_ARENA_MAX", "value": "2"},
                {"key": "MAX_BODY_MB", "value": "25"},
                {"key": "MAX_FILES", "value": "12"},
                {"key": "EXTRACTOR_TOKEN", "value": e["TOKEN"]}],
    "serviceDetails": details,
}
print(json.dumps(body))
PY
  }
  export NAME OWNER_ID REPO BRANCH ROOT_DIR DOCKERFILE PLAN REGION HEALTH_PATH TOKEN
  resp="$(curl -sS -X POST "${auth[@]}" -H 'Content-Type: application/json' -d "$(payload runtime)" "${API}/services")"
  case "${resp}" in
    *'"id"'*) : ;;
    *)
      # Older/newer field naming: fall back to the deprecated `env` key once.
      say "  retrying with legacy 'env' field…"
      resp="$(curl -sS -X POST "${auth[@]}" -H 'Content-Type: application/json' -d "$(payload env)" "${API}/services")"
      ;;
  esac
  SERVICE_ID="$(printf '%s' "${resp}" | jget 'd.get("service",{}).get("id") or d.get("id","")')"
  [ -n "${SERVICE_ID}" ] || { say "create failed: ${resp}"; exit 1; }
  say "  created ${SERVICE_ID}"
else
  say "  reusing ${SERVICE_ID}"
  say "→ setting EXTRACTOR_TOKEN…"
  curl -sf -X PUT "${auth[@]}" -H 'Content-Type: application/json' \
    -d "$(TOKEN="${TOKEN}" python3 -c 'import json,os;print(json.dumps({"value":os.environ["TOKEN"]}))')" \
    "${API}/services/${SERVICE_ID}/env-vars/EXTRACTOR_TOKEN" > /dev/null
  say "→ triggering deploy…"
  curl -sf -X POST "${auth[@]}" -H 'Content-Type: application/json' \
    -d '{"clearCache":"do_not_clear"}' "${API}/services/${SERVICE_ID}/deploys" > /dev/null || true
fi

URL="https://${NAME}.onrender.com"
say ""
say "service : ${SERVICE_ID}"
say "url     : ${URL}"
say "token   : ${TOKEN}"
say ""
say "Next:"
say "  1) npx wrangler secret put EXTRACTOR_TOKEN          (paste the token above)"
say "  2) npx wrangler secret put EXTRACTOR_TOKEN --env production"
say "  3) ./scripts/render-verify.sh                       (after the first build finishes)"
say ""
say "Note: if Render appended a suffix to the name, update EXTRACTOR_URL in wrangler.jsonc."
