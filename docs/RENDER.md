# Render: Python extractor service

The Worker cannot run Tesseract/OpenCascade, so the CAD/PDF/RFQ extractor runs as a Docker web
service on Render. `render.yaml` is a **Blueprint**: Render reads it from the repo.

## What I can and cannot do from here

| | |
|---|---|
| Prepared in the repo | ✅ `render.yaml`, `extractor/Dockerfile`, `/health`, `$PORT`, request limits, optional shared secret, `EXTRACTOR_URL` in `wrangler.jsonc` |
| Triggered from here | ❌ Creating the service needs your Render account — this sandbox has no `RENDER_API_KEY` and no Render CLI |

## Deploy (2 minutes, dashboard)

1. Render dashboard → **New → Blueprint** → pick `michrozi/cnc-flow-v2` → branch **`feat/ars-rebuild`** → **Apply**.
   Render creates `ars-polska-extractor` from `render.yaml` (Docker, Frankfurt, free, health check `/health`).
2. Open the service → **Environment** → add `EXTRACTOR_TOKEN` = a long random string
   (`openssl rand -hex 24`). It is `sync: false`, so Render will not invent one.
3. Wait for the first build (5–8 min: it installs Tesseract + `cadquery-ocp`).

Resulting URL: `https://ars-polska-extractor.onrender.com` — this is already what `wrangler.jsonc`
uses for `EXTRACTOR_URL`. If Render appends a suffix to the name, update that var.

<details>
<summary>Manual alternative (no Blueprint)</summary>

New → **Web Service** → repo → branch `feat/ars-rebuild` → **Root Directory** `extractor` →
Runtime **Docker** → Dockerfile path `./Dockerfile` → Region **Frankfurt** → Plan **Free** →
Health check path `/health` → env vars `OMP_THREAD_LIMIT=1`, `MALLOC_ARENA_MAX=2`,
`MAX_BODY_MB=25`, `MAX_FILES=12`, `EXTRACTOR_TOKEN=<secret>`.
</details>

## Pair the Worker with it

```bash
# demo worker (cnc-flow-ars-v2)
npx wrangler secret put EXTRACTOR_TOKEN        # same value as on Render
# production worker
npx wrangler secret put EXTRACTOR_TOKEN --env production
```

Secrets override the `EXTRACTOR_TOKEN: ""` default in `wrangler.jsonc`, so the extractor stays open
locally (`EXTRACTOR_TOKEN=` in `.dev.vars`) and requires the header once deployed.

## Verify

```bash
BASE=https://ars-polska-extractor.onrender.com
TOKEN=$(openssl rand -hex 24)   # the value you set in step 2

curl -s $BASE/health
# {"ok": true, "service": "ars-polska-extractor"}

curl -s -o /dev/null -w 'no token   → %{http_code}\n' -X POST $BASE/extract -d '{}'
# 401 (once EXTRACTOR_TOKEN is set)

curl -s -o /dev/null -w 'with token → %{http_code}\n' -X POST $BASE/extract \
  -H "X-Extractor-Token: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"files":[{"name":"t.pdf","b64":"JVBERi0xLjQK"}],"redact":true,"client_code":"KTR-A"}'
# 200 with fields/finished/blank/previews (or 500 with a parser error for the fake PDF)
```

Then in the app: `/wycena` → **Wgraj pliki** → upload a drawing. A 401 in the UI means the Worker
secret and the Render env var differ; "nieosiągalna" means the service is asleep or the URL is wrong.

## Free-plan reality (important for the demo)

- **Spin-down after ~15 min idle.** The first upload then takes **40–60 s** (cold start +
  Tesseract/OCP import). Wake it 2 minutes before the call:
  ```bash
  curl -s $BASE/health && echo " awake"
  ```
  Or point a free uptime monitor (UptimeRobot, 10-min interval) at `/health`; or upgrade to Starter
  ($7/mo) to keep it always-on.
- **512 MB RAM.** Guard rails: `MAX_BODY_MB=25`, `MAX_FILES=12`, `OMP_THREAD_LIMIT=1`,
  rejections happen *before* the body is read. If Render logs show OOM, lower `MAX_BODY_MB` or
  upgrade the instance — OCR on multi-page PDFs is the heavy path.
- **Public endpoint.** With `EXTRACTOR_TOKEN` set it rejects unknown callers; keep it set.
- **Uploads are client drawings** — Render's free tier keeps no disk, and `redact: true` strips
  contractor blocks before previews are generated, but check your DPA/handling policy before
  sending real customer drawings to a third-party host.
