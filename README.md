# CNC Flow

Full-stack CNC Quoting, Finite-Capacity Production Scheduling, and Shop-Floor Operator App built on **React + Vite + TanStack Start + Python 3.12 + Cloudflare Workers + D1**.

## Quick Commands (Wrangler Control)

```bash
# 1. Install dependencies
npm install

# 2. Local development (Cloudflare Worker + local D1 + optional Python 3.12 parser daemon)
npx wrangler d1 migrations apply cnc-engine-d1 --local -y
python3 scripts/cnc_python_engine.py serve 8799 &
npm run dev

# 3. First-time Cloudflare D1 setup on your Cloudflare account
npx wrangler login
npx wrangler d1 create cnc-engine-d1
# Copy the returned database_id into wrangler.jsonc under d1_databases[0].database_id, then:
npx wrangler d1 migrations apply cnc-engine-d1 --remote -y

# 4. Deploy to Cloudflare Workers
npm run deploy
```
