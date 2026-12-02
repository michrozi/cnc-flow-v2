# Deployment: two Workers, one codebase

| Target | Worker name | Deployed by | URL |
|---|---|---|---|
| **Demo / staging** | `cnc-flow-ars-v2` | GitHub Actions on every push to `feat/ars-rebuild` (`npx wrangler deploy`) | `https://cnc-flow-ars-v2.<account>.workers.dev` |
| **Production** | `cnc-flow-v2` | `npm run deploy:prod` (manual, `--env production`) | `https://cnc-flow-v2.<account>.workers.dev` |

The top-level `name` in `wrangler.jsonc` is the demo Worker, so a bad push to the feature branch can never
touch production. Production only moves when someone runs `deploy:prod` on purpose.

## Required GitHub secrets (otherwise CI fails loudly)

Settings → Secrets and variables → Actions:

| Secret | Where to get it |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID (right sidebar) |

Without them the deploy step now **fails** (`::error::` + `exit 1`) instead of silently printing
"skipping CI deploy" and going green — that is why `cnc-flow-v2.<account>.workers.dev` returned
`error code: 1042` (worker never deployed).

## First deploy checklist

```bash
npx wrangler login                                   # or export CLOUDFLARE_API_TOKEN
npx wrangler d1 create cnc-flow-v2-d1                 # if the DB does not exist yet
# copy database_id into wrangler.jsonc → d1_databases[0].database_id
npx wrangler d1 migrations apply cnc-flow-v2-d1 --remote -y
npm run verify                                        # build + typecheck + tests
npm run deploy                                        # → cnc-flow-ars-v2 (demo)
```

Check it:

```bash
curl -sI https://cnc-flow-ars-v2.<account>.workers.dev | head -3
curl -s -o /dev/null -w '%{http_code}\n' https://cnc-flow-ars-v2.<account>.workers.dev/planowanie?rule=EDD
curl -s -o /dev/null -w '%{http_code}\n' https://cnc-flow-ars-v2.<account>.workers.dev/cloudnc
```

Expected: `200`, `200`, `200`. A `404` with `error code: 1042` means the Worker name does not exist yet.

## Database

Both Workers currently share `cnc-flow-v2-d1` so the demo shows real seeded data.
For a fully isolated demo database:

```bash
npx wrangler d1 create cnc-flow-ars-v2-d1
# wrangler.jsonc → d1_databases[0].database_name = "cnc-flow-ars-v2-d1" (+ database_id)
npx wrangler d1 migrations apply cnc-flow-ars-v2-d1 --remote -y
```

`ensureArsDb()` also creates the schema and seeds reference data on first request, so a fresh database
boots without a manual migration — but migrations remain the source of truth.

## Containers (extractor)

`env.production` declares `containers` for `ExtractorContainer`. Containers require the paid plan and
`wrangler` ≥ 4; the demo deployment therefore relies on `EXTRACTOR_URL` (Render blueprint in
`render.yaml`) or a local extractor on `127.0.0.1:8799`.
