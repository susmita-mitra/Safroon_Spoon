# KhaiKhai AI — Tasks

Status: `[x]` done & verified · `[~]` in progress / partial · `[ ]` not started · `[!]` blocked (reason given)
Spec section references (§) point to [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md).
**Current gate:** Phase 0 complete. **Phase 1 awaiting go-ahead. Phase 2 must not start until the user explicitly instructs.**

---

## Phase 0 — Repository foundation  ✅

- [x] Inspect empty repository & toolchain (Node 22.17, npm 10.9, git 2.50; no Docker)
- [x] Scaffold Next.js 16.4.6 + React 19.3 + TypeScript strict + Tailwind v4 + ESLint (App Router, `src/`)
- [x] Check latest versions & peer compatibility of all planned deps (ARCHITECTURE §3); resolve `@types/node` conflict
- [x] Verify OpenNext Cloudflare constraints → ADR-001 (no cacheComponents), ADR-002 (no proxy.ts)
- [x] shadcn/ui init (radix-nova, lucide); verify `cn` package provenance (shadcn-ui/cn)
- [x] Install Phase 1 runtime deps (Supabase, Zod, RHF, three/R3F/drei, GSAP, Motion, Lenis, Lottie, next-intl)
- [x] Install dev deps (Vitest, Testing Library, jsdom, Playwright, Supabase CLI, OpenNext, wrangler)
- [x] Design tokens: brand scales, semantic light/dark tokens, fluid type scale, motion & elevation tokens
- [x] Contrast validator (`npm run check:contrast`): 40/40 pairs pass WCAG AA
- [x] Fonts: Fraunces, Manrope, Noto Sans Bengali, Noto Serif Bengali via `next/font`
- [x] Env contract (`src/lib/env.ts`, `env.server.ts`) — all optional, feature flags, `.env.example`
- [x] Supabase browser/server/admin clients (`@supabase/ssr`), admin guarded by `server-only`
- [x] Role & permission model (`src/lib/auth/roles.ts`) + unit tests
- [x] Money primitives (minor units + ISO-4217, cross-currency guard) + unit tests
- [x] Region config (BD default, international starters, BD divisions)
- [x] i18n: next-intl, cookie locale, `messages/en.json` + `bn.json`
- [x] Site/nav config (public nav, role-filtered app nav)
- [x] Motion tokens (`src/lib/motion/tokens.ts`) + animation ownership rules
- [x] Temporary foundation page `/` + `/design-system` reference page
- [x] Vitest + Playwright configs (desktop, mobile, reduced-motion projects); foundation e2e spec
- [x] `supabase init` (config.jsonc, project_id `khaikhai-ai`)
- [x] npm scripts: typecheck, test, test:e2e, verify, check:contrast, db:types, cf:build/preview/deploy
- [x] CLAUDE.md, IMPLEMENTATION_PLAN.md, TASKS.md, ARCHITECTURE.md, CHANGELOG.md, KNOWN_LIMITATIONS.md
- [x] Verbatim master prompt saved to docs/MASTER_PROMPT.md
- [x] Verification: typecheck ✔ lint ✔ unit 17/17 ✔ contrast ✔ production build ✔ (e2e: see CHANGELOG)

---

## Phase 1 — Foundation & visual identity (§2, §3, §4, §16–19, §26)  — detailed checklist

### P1-BRAND Brand assets (§2)
- [ ] SVG wordmark — English "KhaiKhai AI" + Bengali "খাইখাই AI" lockups
- [ ] Monogram / app icon (maskable, 512/192/180) + favicon.ico/svg
- [ ] Logo variants: full colour, mono ivory (on forest), mono forest (on ivory)
- [ ] `manifest.webmanifest`, theme colours, `apple-icon`
- [ ] OG / social image template (`opengraph-image.tsx`) + social avatar/banner SVGs
- [ ] Iconography rules (lucide, 1.5px stroke, sizes) documented on /design-system
- [ ] Image direction: curated, diverse, properly licensed food photography list (Unsplash licence) with alt text; no stereotypical imagery

### P1-LAYOUT Responsive layout & navigation (§21)
- [ ] `SiteHeader`: logo, public nav (Home, Discover, Chefs, Catering, How It Works, Become a Chef, About, Sign In)
- [ ] Accessible mobile drawer (focus trap, Esc, aria-expanded, scroll lock)
- [ ] `LocaleSwitcher` (Server Action → cookie; en/বাংলা) 
- [ ] `SiteFooter` (rich but restrained; links only to routes that exist or are clearly "coming soon"-free)
- [ ] Skip-to-content link, landmark structure, visible focus
- [ ] `(marketing)` route group layout; container/section primitives
- [ ] Global `loading.tsx`, `error.tsx`, `not-found.tsx` (branded, localised)

### P1-MOTION Animation foundation (§3.1–3.2, §3.5)
- [ ] Install verify: GSAP ScrollTrigger registration module (`useGSAP`, scoped contexts, cleanup)
- [ ] `MotionProvider` (`MotionConfig reducedMotion="user"`) + shared presets
- [ ] `SmoothScroll` — Lenis on marketing routes only, driven by `gsap.ticker`, `ScrollTrigger.update` sync; off for reduced motion & touch-first where appropriate
- [ ] `Reveal`/`StaggerText` primitives (GSAP-owned) and `InteractiveCard` (Motion-owned)
- [ ] Lottie player wrapper (lazy) + 1 brand loading/success animation (self-authored JSON)
- [ ] Device capability detection (WebGL, `hardwareConcurrency`, `saveData`, reduced motion) → quality tier

### P1-3D Three.js hero (§3.1, §3.5)
- [ ] `HeroScene` with R3F + drei: stylised floating ingredients (procedural/low-poly, instanced), warm lighting
- [ ] Lazy `next/dynamic({ ssr:false })`, Suspense poster fallback, DPR clamp, pause when off-screen/tab hidden
- [ ] Pointer parallax (Motion-free; inside canvas only), reduced-motion → static frame
- [ ] Single WebGL context; dispose on unmount; verify no context leak on navigation

### P1-HOME Cinematic homepage (§3.3) — 15 sections
- [ ] 1 Full-screen hero  · 2 Brand presentation · 3 Food photography + 3D scene · 4 Animated headline/subtext
- [ ] 5 CTAs: Discover food / Become a chef (both route to real pages)
- [ ] 6 Floating ingredients · 7 Scroll-triggered storytelling (pinned, GSAP)
- [ ] 8 Featured chefs & cultural collections (sample content labelled until P2 data)
- [ ] 9 Interactive food discovery (cuisine chips → /discover?cuisine=…)
- [ ] 10 Catering promotion · 11 How-it-works storytelling
- [ ] 12 Trust & reviews — **no fabricated reviews**; shows trust principles until verified reviews exist
- [ ] 13 Chef onboarding invitation · 14 Final conversion section · 15 Footer
- [ ] Mobile variants (no pinning on small screens), reduced-motion static variants
- [ ] Visual verification: screenshots 360/768/1440 + reduced motion; no horizontal overflow; LCP image priority

### P1-DB Supabase integration & initial migrations (§18, §19)
- [!] Hosted Supabase project — **needs user**: free project URL + publishable key + secret key (no Docker locally)
- [ ] `0001_extensions_helpers.sql`: pgcrypto, pg_trgm, citext, `set_updated_at()` trigger, enums
- [ ] `0002_identity.sql`: `profiles`, `user_roles`, `role_permissions`; `auth_has_role()`, `auth_has_permission()`; signup trigger creates profile + customer role
- [ ] `0003_businesses.sql`: `chef_businesses`, `caterer_businesses`, `business_members`; `auth_is_business_member()`
- [ ] `0004_governance.sql`: `audit_logs` (append-only, hash chain, insert via SECURITY DEFINER), `platform_settings`
- [ ] RLS enabled + policies on all above; role assignment only via super-admin function
- [ ] Generated types → `src/lib/supabase/database.types.ts`
- [ ] RLS test suite (anon / customer / chef A / chef B / admin) runnable against any Supabase instance

### P1-AUTH Authentication foundation & role architecture (§4)
- [ ] `/login`, `/register`, `/forgot-password` (+ reset callback route), `/onboarding`
- [ ] RHF + Zod forms, localised validation, loading/error/success states
- [ ] Onboarding: choose Customer / Home Chef / Caterer → profile, role, business shell
- [ ] `getSession()`, `requireUser()`, `requirePermission()` server helpers; sign-out action
- [ ] Session refresh strategy without proxy (ADR-002) verified
- [ ] Audit events: sign-up, sign-in, sign-out, role assignment, onboarding completion
- [ ] Graceful "Supabase not configured" state (no fake success)

### P1-QA Verification
- [ ] Unit: auth helpers, permission guards, locale action, capability detection
- [ ] E2E: nav (desktop + mobile drawer), locale switch, homepage CTAs, reduced-motion, auth forms
- [ ] Accessibility: `@axe-core/playwright` on /, /login, /register — zero serious/critical issues
- [ ] Performance sanity: JS on `/` excluding lazy 3D chunk; 3D chunk lazy; Lighthouse run recorded
- [ ] Update TASKS / CHANGELOG / KNOWN_LIMITATIONS; git checkpoint

---

## Phase 2 — Marketplace (§5, §7, §9)
- [ ] Migrations: cuisines/categories, menu_items, variants, ingredients, allergens (+ joins), availability, preorder_rules, inventory, daily_capacity, customer_addresses, favorites, carts, cart_items, orders, order_items, order_status_history, payment_records, delivery_zones, coupons, discounts, coupon_redemptions, idempotency_keys
- [ ] Public pages: /discover, /chefs, /chefs/[slug], /food/[slug], /catering (public), /how-it-works, /become-a-chef, /pricing, /about, /contact
- [ ] Search (FTS + trigram) by food, cuisine, chef, location, dietary, category
- [ ] Filters: price, availability, cuisine, dietary, allergens, prep time, fulfilment, rating, distance (when reliable)
- [ ] Configurable cultural categories & seasonal collections
- [ ] Food listing fields per §5 (allergens, dietary tags, cutoff, min qty, fulfilment, chef info)
- [ ] Favourites (foods) + saved chefs + wishlist
- [ ] Cart (variants, customisation, instructions, one vendor per checkout), totals, delivery charge by zone, coupons
- [ ] Checkout: auth, address, pickup/delivery, scheduled preorder & fulfilment window, **simulated payment** label
- [ ] `place_order` transactional function: inventory, capacity, availability, lead time, min qty, cutoff, idempotency
- [ ] Order lifecycle states incl. cancelled/rejected/refund requested; status history & timeline; notifications
- [ ] Order history, reorder, cancellation rules, refund request
- [ ] Tests: search/filter, cart, checkout, duplicate-submit, validations, RLS on orders

## Phase 3 — Business operations (§6, §8, §10, §11, §12)
- [ ] /app shell with role-aware nav (§21) + permission-denied states
- [ ] Chef dashboard: overview, orders (accept/reject/progress), business profile & storefront editor
- [ ] Menu CRUD: categories, items, variants, ingredients, allergens, dietary tags, portions, costs, scheduled publication, seasonal menus
- [ ] Availability, temporary closure, daily order limits, prep capacity, stock, out-of-stock, ingredient inventory, low-stock alerts
- [ ] Caterer dashboard: packages, inquiries, itemised quotes (per-person, extras), revisions, negotiation thread, accept/reject, bookings, deposits/balances (simulated), schedules, fulfilment
- [ ] Catering lifecycle Inquiry→Review→Quote Sent→Negotiation→Accepted→Confirmed→In Preparation→Completed (quote ≠ booking until customer accepts)
- [ ] Customer catering request flow (/catering/request) + quote acceptance
- [ ] Pricing calculator (deterministic, formulas & assumptions shown, saved calculations, never auto-changes published price)
- [ ] Compliance: requirements per jurisdiction (source + date), records, uploads (private bucket, type/size validation), expiry, checklists, temperature/storage templates, statuses (§11), history
- [ ] Delivery simulation: provider-independent adapter, windows, assignment, tracking states, failure/return, Leaflet + OSM map; labelled "Simulated"
- [ ] Customers/CRM view (own customers only), conversations & messages (authorised parties only)
- [ ] Vendor ledger, commissions (configurable), simulated payouts
- [ ] Tests: role isolation (chef A vs chef B, caterer vs chef), lifecycles, pricing maths, upload validation

## Phase 4 — AI ecosystem (§13, §14, §19 AI security)
- [ ] Provider layer: Gemini (`@google/genai`) + deterministic provider; timeouts, quotas (`ai_usage_counters`), usage notice
- [ ] Orchestrator: intent classification, routing, controlled handoffs, Zod I/O, run logging (`ai_agent_runs`), failure handling
- [ ] Agents: Menu Intelligence · Pricing · Catering · Customer Support · Compliance Guidance · Marketing · Operations
- [ ] Tool registry: allowlisted, schema-validated, permission-checked, tenant-scoped
- [ ] Human approval queue (`ai_approval_requests`) for consequential actions
- [ ] Knowledge & memory: business_knowledge, conversation/tenant/operational/preference memory, consent, inspection, deletion, retention, tenant-isolated retrieval (FTS baseline)
- [ ] Prompt-injection defences, PII redaction, no compliance documents to Gemini
- [ ] MCP server (`@modelcontextprotocol/sdk`) exposing allowlisted tools with same auth
- [ ] AI Marketing Studio (bn/en, tone/audience, edit/regenerate/copy/export/save/history; no external publishing)
- [ ] /app/ai-assistant UI with citations, pending approvals, quota display
- [ ] Tests: routing, structured output, permissions, missing key, rate limit, timeout, invalid model output, fallback, memory isolation, approval gating
- [ ] Decide LangChain.js usage (ADR-005) — only if justified

## Phase 5 — Governance & automation (§4 admin, §9, §15, §19)
- [ ] /admin dashboard, /admin/users, /admin/chefs, /admin/orders, /admin/catering, /admin/compliance, /admin/reports, /admin/settings
- [ ] User & business management, listing moderation, document review (human decision; audit), disputes, refunds workflow
- [ ] Super-admin: platform settings (fees, commission, regions, categories), role-permission management, security review
- [ ] Analytics (vendor & platform): sales, volume, AOV, est. gross profit, best sellers, retention, catering revenue, cancellations, menu performance, repeat purchases — date filters, Recharts, CSV export; verified vs synthetic vs estimate labels
- [ ] Audit log views (searchable, role-restricted), hash-chain verification tool
- [ ] Notifications (in-app) + preferences; provider-independent adapters (email/SMS stubs, not sending without config)
- [ ] Automation runner: jobs, schedules, consent, executions, failure tracking, bounded retries, manual override, duplicate prevention (Workers Cron trigger or Supabase pg_cron)
- [ ] User data export & deletion; session management
- [ ] Tests: admin authorization, audit append-only, automation idempotency/retries

## Phase 6 — Demo & documentation (§22–24)
- [ ] Synthetic seed: chefs, caterers, cuisines, listings, variants, ingredients, customers, preorders, packages, inquiries, quotes, bookings, order history, compliance examples, AI conversations, analytics, notifications — all `is_demo`
- [ ] One-click demo entry: Customer / Home Chef / Caterer / Admin (sandbox, no real privileges); separate sessions
- [ ] Safe demo reset (token-protected, demo tenant only) + repeatable seeding
- [ ] /demo-user, /demo-admin, /app public entry
- [ ] /prompt (verbatim), /docs, /presentation, /pitchdeck (assumptions labelled, no invented stats), /architecture, /data, /security, /audit (actual evidence)
- [ ] Automated check: competition routes public, no secrets/PII in responses

## Phase 7 — QA & deployment (§27–30)
- [ ] Full typecheck, lint, unit, integration, Playwright (desktop/mobile/reduced-motion)
- [ ] Accessibility audit (axe) across all routes; keyboard walkthroughs
- [ ] Performance: bundle analysis, image optimisation, 3D load, CWV measurements recorded
- [ ] Security verification: RLS matrix tests, headers + CSP, secret scan, dependency audit
- [ ] OpenNext build (WSL/CI), wrangler config, secrets, `*.workers.dev` deploy (if credentials & quotas allow)
- [ ] GitHub repo + CI workflow
- [ ] Final truthful handoff report (§30)
