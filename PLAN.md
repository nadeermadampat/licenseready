# Web Module Plan

**URL:** https://licenseready.ncloudlab.com, moving to the final domain (open decision O1) by week 11.
**Hosting:** Vercel. Hobby (free) during validation; **Pro before any payment** (see O4 in the master plan).
**Deployment guide:** [DEPLOYMENT.md](DEPLOYMENT.md)

## 1. Purpose by phase

| Phase | Weeks | Goal | Tech |
|---|---|---|---|
| **1a Validation** | 1–3 | Measure demand: free diagnostic, waitlist, optional pre-order | Static HTML/CSS/JS + 2 Vercel functions + Neon **(built ✅)** |
| **1b Marketing + SEO** | 4–11 | Organic acquisition and the trust pages App Review needs | Same static stack + more pages |
| **1c App launch** | 14–16 | Turn visitors into App Store installs | Same stack |
| **2 Web practice app** | Month 6+ (gate G5) | Serve Android and desktop users; sell bulk seats to agencies (B2B) | Next.js + Better Auth + Neon + RevenueCat Web Billing (Stripe) |

**Why static now:** zero build step, free hosting, and fastest pages for SEO. Also, local Node 18.12 is too old for current Next.js. Phase 2 needs Node 22 LTS.

## 2. Current state (phase 1a, built and tested locally)

| Path | What it does |
|---|---|
| `public/index.html` | Landing page, 25-question diagnostic, results page with topic breakdown, signup forms, pre-order card |
| `public/assets/app.js` | Quiz logic, session ID, ad-campaign (UTM) capture, event tracking, signup |
| `public/assets/config.js` | Brand, contact email, prices, launch window, pre-order link. **Edit before deploying** |
| `public/assets/questions.js` | **Generated** by `content/scripts/build.mjs` in the LicenseReady hub repo; do not edit by hand |
| `public/privacy.html` | Privacy notice |
| `api/event.js`, `api/waitlist.js`, `api/_lib/store.js` | Funnel events and waitlist storage → Neon (or `.data/` files locally) |
| `vercel.json` | Serves `public/` as the site, enables clean URLs (no `.html`), sets security headers |
| `dev-server.mjs` | Local preview that mimics Vercel |

## 3. Work breakdown

### Phase 1a: Validation (weeks 1–3)
| # | Task | Owner | Done when |
|---|---|---|---|
| W1 | Set `contactEmail` and `expectedLaunch` in `config.js` | You | Committed |
| W2 | Delete local test data in `.data/` | You | Folder gone |
| W3 | Deploy to Vercel; attach `licenseready.ncloudlab.com`; set `DATABASE_URL` | You (guide §2–4) | Live over HTTPS; a signup appears in Neon |
| W4 | Smoke test on a real phone and on desktop | You | Checklist §6 passes |
| W5 | Week 3: add the Stripe Payment Link to `config.js` **after upgrading to Pro** | You | Pre-order button visible |

### Phase 1b: Marketing + SEO (weeks 4–11)
| # | Task | Owner | Done when |
|---|---|---|---|
| W6 | `/support` page: FAQ, contact, "restore purchases" help, refund info (Apple handles refunds for in-app purchases) | Claude | Live. Its URL is used in App Store Connect |
| W7 | `/terms` page (see `legal/PLAN.md` in the hub repo) | Claude, attorney review | Live |
| W8 | Update `/privacy` to cover the iOS app (no tracking; crash reports; question reports; feature ideas via `/api/feedback`) | Claude | Matches the App Privacy labels |
| W9 | SEO guides, 7 pages: "How to get a Texas insurance license", plus one study guide per topic (6) | Claude drafts, reviewer checks facts | Each has a unique title/description and links to the diagnostic |
| W10 | `robots.txt`, `sitemap.xml`, Open Graph image (link-preview picture), favicon set, `404.html` | Claude | Valid sitemap submitted to Google Search Console |
| W11 | Google Search Console + Bing Webmaster verification (DNS TXT record) | You | Verified |
| W12 | **Domain switch** to the final domain, with a 301 redirect from the subdomain (guide §7) | You + Claude | Old URLs redirect; Search Console change-of-address done |

### Phase 1c: App launch (weeks 14–16)
| # | Task | Owner | Done when |
|---|---|---|---|
| W13 | App section: App Store badge, 3–5 screenshots, price, feature list | Claude | Live on launch day |
| W14 | Smart App Banner: `<meta name="apple-itunes-app" content="app-id=…">` | Claude | Shows in iOS Safari |
| W15 | Results page call to action switches from "join waitlist" to "get the app" (via `config.js` flag) | Claude | Behind a flag; flipped at launch |
| W16 | Optional: `/.well-known/apple-app-site-association` for universal links (website links that open the app) | Claude | Only if deep links are needed |

### Phase 2: Web practice app (only after gate G5)
- Migrate this repo to **Next.js (App Router, TypeScript)**:
  - Marketing pages are pre-rendered (static generation).
  - The practice app lives at `/app`.
- Better Auth (email magic link) and Neon for users and progress.
- **RevenueCat Web Billing (Stripe):** one entitlement shared by iOS and web, so no custom receipt handling.
- Agency seat codes (B2B) and a simple admin view.
- Requirements: Node 22 LTS locally, Vercel Pro, Neon paid tier if usage grows.

## 4. Page inventory (target for v1.0)

| URL | Phase | Purpose |
|---|---|---|
| `/` | 1a ✅ | Landing + diagnostic + results |
| `/privacy` | 1a ✅ → update 1b | Privacy policy; App Store Connect requires a privacy URL |
| `/support` | 1b | App Store Connect requires a support URL |
| `/terms` | 1b | Terms of use |
| `/texas-insurance-license` | 1b | SEO pillar guide (main page the topic guides link to) |
| `/guides/<topic>` ×6 | 1b | SEO topic guides |
| `/404` | 1b | Not-found page |
| `/app` | 2 | Web practice app |

## 5. Non-functional requirements
- **Performance:** Lighthouse ≥ 90 on mobile. No external fonts or scripts (already true).
- **Accessibility:**
  - Keyboard-operable quiz (already true) and visible focus.
  - Contrast meets WCAG AA (the standard web-accessibility guideline).
  - Form labels throughout.
- **Privacy:**
  - No third-party trackers.
  - First-party events only, tied to a random ID.
  - No personal data in URLs.
- **Content:** every visible question comes from `content/` in the hub repo. The phrase "original practice questions" and the non-affiliation disclaimer stay on every page.

## 6. Acceptance checklist (run before each production deploy)
- [ ] Diagnostic completes on iPhone Safari, Android Chrome and desktop. No horizontal scroll at 375px width.
- [ ] Signup → a row appears in Neon `waitlist`. An invalid email is rejected. A duplicate email does not error.
- [ ] `page_view`, `quiz_start`, `quiz_complete`, `signup` all appear in Neon `events`, with UTM tags when present.
- [ ] `/privacy` (and later `/support`, `/terms`) load. The footer disclaimer is present.
- [ ] `node content/scripts/build.mjs` was run in the hub repo, and the regenerated `questions.js` is committed here.
