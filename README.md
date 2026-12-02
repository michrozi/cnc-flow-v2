# CNC Flow / ARS Polska v2

Full-stack CNC Quoting, Finite-Capacity Production Scheduling, and Shop-Floor Operator App built on **React + Vite + TanStack Start + Python 3.12 + Cloudflare Workers + D1**.

## Quick Commands (Wrangler Control)

```bash
# 1. Install dependencies
npm ci

# 2. Local development (Cloudflare Worker + local D1 + optional Python 3.12 parser daemon)
npx wrangler d1 migrations apply cnc-flow-v2-d1 --local -y
python3 scripts/cnc_python_engine.py serve 8799 &   # or the real extractor in ./extractor
npm run dev

# 3. First-time Cloudflare D1 setup on your Cloudflare account
npx wrangler login
npx wrangler d1 create cnc-flow-v2-d1
# Copy the returned database_id into wrangler.jsonc under d1_databases[0].database_id, then:
npx wrangler d1 migrations apply cnc-flow-v2-d1 --remote -y

# 4. Deploy to Cloudflare Workers
npm run deploy

# 5. Optional: CloudNC panel proxy (see docs/CLOUDNC_EMBED.md)
npm run deploy:proxy
```

## Quality gates (run before every demo)

```bash
npm run verify        # build → typecheck → pricing + planner tests
npm run typecheck     # tsc --noEmit (0 errors required)
npm test              # scripts/test_pricing.ts + scripts/test_planner.ts
```

CI (`.github/workflows/deploy.yml`) runs the same three gates before deploying; a red gate blocks the deploy.

## Embedded vendor panels

`/cloudnc` embeds the CloudNC UI through a separate proxy Worker (`cloudnc-proxy/`).
Read `docs/CLOUDNC_EMBED.md` first — proxying a third-party SaaS UI may violate its terms of service,
and set `CLOUDNC_EMBED_URL` in `wrangler.jsonc` to switch the tab on.

