# LicenseReady — website

Validation landing page, free 25-question diagnostic and waitlist for the Texas Life, Accident & Health exam app.
Static site (`public/`) + Vercel serverless functions (`api/`) + Neon Postgres.

Plan: [PLAN.md](PLAN.md) · Deploy: [DEPLOYMENT.md](DEPLOYMENT.md)

## Layout
```
public/              Static site (index, privacy, 404, assets/)
  assets/config.js   Site settings (brand, contact email, prices). Public, no secrets
  assets/questions.js GENERATED from the hub repo's content/. Do not edit here
api/                 Vercel functions: /api/event, /api/waitlist
db/migrations/       Idempotent SQL for Neon (the API also auto-creates the 001 tables)
dev-server.mjs       Local preview server (mirrors vercel.json headers + cleanUrls)
```

## Run locally (Node 22)
```powershell
npm install
npm run dev
```
Open http://localhost:3000. Without `DATABASE_URL`, data is written to `.data/` (git-ignored).

## Related repos
- **Hub repo** (LicenseReady): question bank (`content/`), plans, backend contract, legal and marketing docs.
  Its `node content/scripts/build.mjs` regenerates `public/assets/questions.js` in this checkout; commit the result here.
- **iOS repo**: the Expo app.
