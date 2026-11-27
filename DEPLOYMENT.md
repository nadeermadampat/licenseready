# Web Deployment Guide

**Target:** `https://licenseready.ncloudlab.com` on Vercel, with Neon Postgres. Later, the final domain.
**Time:** about 45 minutes the first time.

---

## 0. Prerequisites
- A GitHub account. **This folder is its own repo** (the website + API). Content, plans and docs live in the separate LicenseReady hub repo; the iOS app is a third repo.
- Vercel (Hobby, free) and Neon (free) accounts.
- Access to the DNS settings for **ncloudlab.com** (wherever its nameservers point: registrar, Cloudflare, etc.).
- Locally: Node 18+ for the static site. **Node 22 LTS is recommended** and is required for the iOS module and web phase 2.

## 1. Put the code on GitHub (once)
Run git **inside this folder**; it is the repo root:
```powershell
cd C:\NADEER\Factweavers\TMP\iOS-Try-1\licenseready\web
git init
git add .
git commit -m "LicenseReady web: validation site + API"
```
Then create an empty **private** GitHub repo and push to it, following GitHub's "push an existing repository" commands.
`.gitignore` already excludes `.data/`, `.env*`, `node_modules/` and `.vercel/`. The hub repo's `.gitignore` excludes `web/` and `ios/`, so the repos don't overlap.

## 2. Create the database (Neon)
1. Neon console → **New project** `licenseready`, region **US East (Ohio/Virginia)**, which is close to Vercel's default region.
2. Copy the **pooled** connection string (`postgresql://…-pooler…/neondb?sslmode=require`).
3. Optional: in the SQL editor, run [`db/migrations/001_validation.sql`](db/migrations/001_validation.sql). The API also creates the tables on the first request.
4. Create a `dev` branch in Neon for preview deployments (see `backend/DEPLOYMENT.md` in the hub repo).

## 3. Create the Vercel project
1. Vercel → **Add New → Project** → import this web repo from GitHub.
2. Settings:

| Setting | Value |
|---|---|
| **Root Directory** | *(leave empty: the repo root)* |
| Framework Preset | **Other** |
| Build Command | *(empty)* |
| Output Directory | *(leave default; `vercel.json` sets `public`)* |
| Install Command | default (installs the Neon driver for `/api`) |
| Node.js version | 22.x (`package.json` → `engines`) |

3. **Environment variables:**
   - `DATABASE_URL` = the Neon pooled string, for **Production**.
   - `DATABASE_URL` = the Neon `dev` branch string, for **Preview**.
   - *Alternative:* add the **Neon integration** from the Vercel Marketplace, which injects `DATABASE_URL` automatically.
4. Click **Deploy**. Test the generated `*.vercel.app` URL first (checklist in §6).

## 4. Attach the subdomain `licenseready.ncloudlab.com`
1. Vercel project → **Settings → Domains → Add** → `licenseready.ncloudlab.com`.
2. Vercel shows the DNS record to create. Usually:

| Type | Name / Host | Value |
|---|---|---|
| CNAME | `licenseready` | *the target Vercel displays* (e.g. `cname.vercel-dns.com` or a project-specific `…vercel-dns…` host) |

3. Add that record at the DNS host for ncloudlab.com. Turn off any proxy (for example, Cloudflare's orange cloud) until Vercel shows **Valid Configuration**.
4. Vercel issues the HTTPS certificate automatically, usually within minutes.
5. Check it: `https://licenseready.ncloudlab.com` loads, and `/privacy` loads.

## 5. Day-to-day deploys
- **Production:** push to `main`. Vercel deploys the repo automatically.
- **Preview:** push any other branch or open a PR. You get a preview URL that uses the Neon `dev` branch.
- **Content changes:** in the hub repo, edit `content/packs/...` and run `node content/scripts/build.mjs` (it writes into this checkout; set `LR_WEB_DIR` if it isn't at `<hub>/web`). Then commit the regenerated `public/assets/questions.js` **here** and push.
- **Rollback:** Vercel → Deployments → pick the previous one → **Promote to Production** (instant).

**Local preview:**
```powershell
cd C:\NADEER\Factweavers\TMP\iOS-Try-1\licenseready\web
node dev-server.mjs
```
Then open http://localhost:3000. Data goes to `.data/`. To test against Neon locally, set `DATABASE_URL` in that PowerShell session (needs Node 19+).

## 6. Post-deploy smoke test
- [ ] Home page loads over HTTPS on a phone and on desktop.
- [ ] Complete the diagnostic → results page shows a score and topic bars.
- [ ] Sign up with your own email → Neon: `SELECT * FROM waitlist ORDER BY id DESC LIMIT 5;`
- [ ] Neon: `SELECT name, COUNT(*) FROM events GROUP BY 1;` shows page_view, quiz_start, quiz_complete, signup.
- [ ] Visit with `?utm_source=internal` and confirm the tag is stored. (Use this tag for all your own testing so you can exclude it from metrics.)
- [ ] Vercel → **Logs**: no 500 errors from `/api/*`.

## 7. Moving to the final domain (by week 11)
1. Buy the domain (decision O1) and add it in Vercel → Domains. Set the **apex** (bare domain) as primary and `www` → redirect to the apex.
2. DNS at the registrar:
   - **Apex:** an `A` record to the IP Vercel shows, or switch the nameservers to Vercel.
   - **www:** a `CNAME` to Vercel's target.
3. In Vercel → Domains, set `licenseready.ncloudlab.com` to **Redirect to** the new domain with a **301 (permanent)**. Keep this subdomain record forever, so old links and ads keep working.
4. Update:
   - `config.js` → `contactEmail` (an address on the new domain)
   - the privacy, support and terms links in App Store Connect
   - ad landing URLs
5. Google Search Console: add the new domain property and use **Change of Address** from the old one.

## 8. Upgrade Hobby → Pro (before any payment)
Vercel → **Settings → Billing → Upgrade to Pro** ($20/month per member). Nothing else changes: same project, domains and environment variables. Do this **before** turning on the Stripe pre-order link or launching the paid app.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/waitlist` returns 500 | `DATABASE_URL` is missing or wrong for that environment. Check Vercel → Logs. Redeploy after changing environment variables |
| Domain stuck on "Invalid Configuration" | The CNAME value doesn't match what Vercel shows, a DNS proxy is on, or an old A/AAAA record is still present for `licenseready` |
| Site shows the file list or a 404 | Root Directory isn't the repo root, or `vercel.json` is missing |
| Questions are outdated on the site | `build.mjs` wasn't run in the hub repo, or `questions.js` wasn't committed here |
