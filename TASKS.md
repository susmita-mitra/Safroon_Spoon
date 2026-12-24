# KhaiKhai AI — Tasks

Status: `[x]` done & verified · `[~]` in progress / partial · `[ ]` not started · `[!]` blocked (reason given)
Spec section references (§) point to the product specification (kept privately, not in this repository).
**Current gate:** Phases 4–6 built in one pass at the owner's request (2026-12-15/16: "finish everything, refine later"; "keep it simple"). Migrations `0015`–`0022` are **live**; `0023`–`0027` are **live** (owner applied; read-only probe 2026-12-16); `0028_cms` is **live** (probe 2026-12-16). Phase 7 (deploy) needs the owner's Cloudflare credentials. See the owner checklist in KNOWN_LIMITATIONS.md.

---

## Phase 0 — Repository foundation  ✅ (commit af4e3fa)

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
- [x] IMPLEMENTATION_PLAN.md, TASKS.md, ARCHITECTURE.md, CHANGELOG.md, KNOWN_LIMITATIONS.md
- [x] Verbatim master prompt saved to docs/MASTER_PROMPT.md
- [x] Verification: typecheck ✔ lint ✔ unit 17/17 ✔ contrast ✔ production build ✔ (e2e: see CHANGELOG)

---

## Phase 1 — Foundation & visual identity (§2, §3, §4, §16–19, §26)  — ✅ complete

### P1-BRAND Brand assets (§2)
- [x] Monogram (steaming handi) as pure SVG paths — `LogoMark` (colour / mono-ivory / mono-forest)
- [x] Wordmark lockup (Fraunces + saffron "AI" chip, optional Bengali line) — `Wordmark`
- [x] Favicon `app/icon.svg`, `apple-icon` (180px PNG via ImageResponse), `manifest.webmanifest`
- [x] Logo files: `public/brand/logo-full.svg`, `logo-full-on-forest.svg`, `logo-mark*.svg`
- [x] Social: `opengraph-image` (1200×630), `social-avatar.svg`, `social-banner.svg`
- [x] Original illustration system: generative `PlateArt`, illustrated `HeroPoster`
- [x] Iconography: lucide used consistently; rules on /design-system (2026-12-16)
- [!] Food photography — **blocked**: needs licensed images (official Unsplash API key or owner-supplied photos). Unofficial scraping was refused. Layouts use original illustration + 3D meanwhile.

### P1-LAYOUT Responsive layout & navigation (§21)
- [x] `SiteHeader` with public nav, active-state pill (Motion), scroll-aware surface
- [x] Accessible mobile drawer (Radix Dialog: focus trap, Esc, aria) — e2e verified
- [x] `LocaleSwitcher` — progressive-enhancement `<form>` + Server Action (works pre-hydration / no-JS)
- [x] `SiteFooter`; skip link; landmarks; visible focus
- [x] Route groups `(marketing)` and `(auth)`; `Container` / `Eyebrow` primitives
- [x] Branded `not-found` and `error` boundaries (localised)
- [x] Honest placeholders for Phase 2–3 routes so no nav link 404s (`RoutePlaceholder`)

### P1-MOTION Animation foundation (§3.1–3.2, §3.5)
- [x] Single GSAP registration module (ScrollTrigger, SplitText, useGSAP) + shared matchMedia conditions
- [x] `MotionProvider` (`reducedMotion="user"`)
- [x] `SmoothScroll` — Lenis on GSAP ticker, synced ScrollTrigger; off for reduced motion & coarse pointers
- [x] `Reveal` (GSAP), `SplitHeadline` (GSAP SplitText, word-split to protect Bengali conjuncts, autoSplit on font load), `InteractiveCard` (Motion)
- [x] Lottie wrapper (lazy light build) + self-authored success-check animation (used in onboarding)
- [x] Capability detection → quality tier (`high` / `low` / `static`), unit-tested
- [x] Named duration utilities registered (`@utility duration-*`) — Tailwind v4 silently ignored them before

### P1-3D Three.js hero (§3.1, §3.5)
- [x] Procedural ingredients (chilli, tomato, star anise, cinnamon, curry leaves, cardamom, instanced lentils); no textures/network assets
- [x] Lazy chunk (`next/dynamic`, ssr:false); poster-first crossfade on first frame; DPR clamp; pauses off-screen & in hidden tabs
- [x] Pointer parallax inside canvas (high tier); reduced motion / no WebGL / Save-Data → static poster, zero canvases (e2e verified)
- [x] Desktop edge fade (mask) so objects dissolve instead of being clipped

### P1-HOME Cinematic homepage (§3.3)
- [x] 1–6 Hero: full-screen, brand, 3D + illustration, SplitText headline, Bengali tagline, CTAs, floating ingredients, scroll parallax
- [x] 7 Pinned scroll story (desktop), stacked list elsewhere; AA-compliant colour dimming
- [x] 8 Cultural collections (scroll-snap) + 4 **labelled sample** chef profiles
- [x] 9 Interactive craving discovery (radiogroup → deep link to /discover)
- [x] 10 Catering promotion · 11 How-it-works tabs · 12 Trust pillars + honest verified-reviews empty state
- [x] 13 Chef invitation · 14 Final conversion · 15 Footer
- [x] Visual verification at 1440×900, 390×844 and reduced motion (screenshots reviewed); no overflow; no console/hydration errors

### P1-DB Supabase integration & migrations (§18, §19)
- [x] Hosted project connected (`.env.local`, gitignored); Auth reachable
- [x] `0001_foundation`: `private` schema, `app_role` enum, `set_updated_at`, `slugify`
- [x] `0002_identity`: `profiles`, `user_roles`, `role_permissions`; `has_role/has_permission/is_admin`; signup trigger; RLS + column grants
- [x] `0003_governance`: append-only hash-chained `audit_logs`, `log_auth_event` (allowlist), `log_system_event` (service only), `verify_audit_chain`, `platform_settings` (+ audited updates, region catalog)
- [x] `0004_businesses`: `businesses` tenant root (ADR-009), chef/caterer details, `business_members`, `complete_onboarding`, `assign_role`/`revoke_role`
- [x] 23 RLS/security tests on PGlite (escalation, tenant isolation, column guards, audit append-only + tamper detection, settings visibility)
- [x] `role_permissions` ↔ `roles.ts` drift test
- [x] Combined transactional SQL for the SQL Editor (`npm run db:combine`) — verified to apply cleanly
- [x] Applied to hosted project via SQL Editor (0001–0004, then 0005)
- [x] `0005_api_grants`: explicit least-privilege grants — hosted project has no default grants on `public` (ADR-013); test shim made equally strict
- [x] Live verification `npm run db:verify-live`: **18/18 passed** (RLS, escalation, tenant isolation, column guards, audit append-only + hash chain, settings visibility)
- [ ] Generated TS types (`db:types` needs CLI access; will hand-maintain or generate once linked)

### P1-AUTH Authentication & roles (§4)
- [x] /login, /register, /forgot-password, /reset-password, /onboarding (+ /auth/callback: PKCE code & token_hash)
- [x] RHF + Zod (shared schemas, i18n message keys), server re-validation, accessible fields & alerts
- [x] No account enumeration (sign-up/reset return the same response); open-redirect guard on `next`
- [x] `getSession` (JWT verified via `getClaims`), `requireUser`, `requirePermission`; sign-out action
- [x] Onboarding: customer / home chef / caterer → profile, role, business shell; admin roles impossible
- [x] Audit: sign-in (success; failures with pseudonymous email fingerprint), sign-up, reset, sign-out, onboarding, business creation, role changes
- [x] Honest "not configured" state; `/app` public entry showing real roles & businesses
- [x] Live browser journey `npm run e2e:live-auth`: **22/22** — confirmation token → /auth/callback → session → onboarding (home chef) → /app real roles/business → sign-out → sign-in (wrong + right password) → recovery → reset → one-time token reuse rejected → audit trail + hash chain intact, no raw email in audit, zero console errors
- [x] Fixed: onboarding role cards never updated (RHF `watch()` + React Compiler) → `useWatch`
- [ ] Real inbox delivery of confirmation/reset emails (needs owner's own address or custom SMTP — not run)

### P1-QA Verification
- [x] Unit + DB: 66 tests (money, roles, env, schemas, redirect guard, capability, color contrast, cn merge, i18n parity, SQL drift, RLS)
- [x] E2E: 110 passed / 7 intentionally skipped (desktop, mobile, reduced-motion)
- [x] axe-core WCAG 2.2 AA: 0 serious/critical on /, /login, /register, /forgot-password, /app, /discover, /design-system (3 projects)
- [x] Contrast tokens 40/40; production build ✔
- [~] Performance: 3D isolated in a lazy chunk and verified; Lighthouse/CWV measurement deferred to Phase 7

---

## Phase 2 — Marketplace (§5, §7, §9)

**Approved decisions:** A sign-in required for cart · B synthetic seed on live project · C verified reviews in P2 · D homepage cuisines from DB · **no beef items anywhere** (owner policy).
**Migration plan:** 0006 catalogue ✅ · 0007 availability ✅ · 0008 min-quantity fix ✅ · 0009 discover (privacy + search) · 0010 customers · 0011 commerce · 0012 reviews.

### Milestone 1 — catalogue, availability, seed
- [x] 0006 catalogue + 0007 availability (applied live) · 22 DB tests · fixture validation
- [x] Synthetic seed applied live (6 kitchens, 25 dishes; idempotent) · `db:verify-live` 23/23
- [x] Bug found live: dishes with min_quantity > 1 showed "sold out" → 0008 fix + 5 regression tests (fail without fix, pass with it)
- [x] No-beef policy: 5 beef dishes, 1 beef variant and 2 copy lines replaced; seed now prunes withdrawn rows; guard test
- [x] 0008 applied · seed re-run (6 beef dishes + 1 variant removed live) · `db:verify-live` 23/23 · protected data unchanged (snapshot diff)
### Milestone 2 — discover, search, filters, kitchen & dish pages
- [x] **Privacy fix:** anon could read `businesses.owner_id`, `chef_businesses.daily_order_limit`, `preorder_rules.max_per_day` (verified live) → column-scoped grants (0009)
- [x] `search_dishes` (SECURITY INVOKER, RLS applies): full-text (`simple` config) over dish names en/bn (weight A) **and dish descriptions en/bn (weight C)**; substring + trigram typo tolerance on dish names en/bn; kitchen names (substring + trigram); cuisine names en/bn (substring). Not text-searched: kitchen city (the /chefs directory searches it), dietary tags and categories (those are filters); filters combine (cuisine ANY · category ANY · dietary ALL · allergens NONE · currency-scoped price · availability · fulfilment · prep time · kitchen · editorial slugs); sorts; pagination with stable total; limits clamped
- [x] `discover_facets` (counts over the public catalogue) · `list_kitchens` (public directory) · `discover.featured_dishes` setting
- [x] /discover: search, filter sidebar + mobile drawer (auto-submit, works without JS), removable chips, clear filters, sort, pagination, empty state, landing rows (cuisines, featured, available today, kitchens)
- [x] /chefs directory (name/tagline/city search, cuisine filter) · /chefs/[slug] (public details, Mon–Sun hours in kitchen time zone, closures, menu by course) · /food/[slug] (variants, portion, min order, prep, fulfilment, ingredients, allergens + warning, declared dietary, cutoff/lead/weekday rules, earliest slot in kitchen time zone)
- [x] Loading skeletons (/discover, /chefs directory; detail pages stream their secondary sections via in-page `<Suspense>`), all announced to screen readers (`role="status"`, verified 2026-12-08); 404 for unknown slugs; Sample labelling; bilingual UI
- [x] Tests: 22 DB (privacy, search, filters, facets, kitchens, slugs) · 23 unit (params, formatting) · Playwright spec (17 tests) + 4 axe pages — E2E run against the live catalogue 2026-12-08: all pass
- [x] Security review of 0009 (2026-12-04): A owner_id now hidden from authenticated too · C closure reasons private (public shows dates + reopening) · B capacity hidden from members = accepted, documented · 16 regression tests (6 fail on the pre-review 0009)
- [x] Homepage cuisines from DB (Decision D): `listCuisines()` in `src/server/catalog/queries.ts` + `CollectionsSection` with static fallback (`SAMPLE_CHEFS` preserved)
- [~] **Live `0009`:** read-only check with the publishable key (2026-12-08): `business_closures.reason`, `businesses.owner_id`, `preorder_rules.max_per_day` all return `42501` → the security-reviewed `0009` appears to be live (the 2026-12-06 check had found `reason` exposed). **Owner:** confirm the version row in `supabase_migrations.schema_migrations` · **then (with approval):** `db:seed` (sets `discover.featured_dishes`, still `[]` live) · `db:verify-live`
- [x] Fixed 3 E2E failures in `tests/e2e/marketplace.spec.ts` (9 across 3 projects) — verified 2026-12-08: verify ✔ (174 tests) · build ✔ (24 routes) · E2E 167 passed / 10 skipped by design / 0 failed
  - `dal` search: the test expectation was outdated, not the search — dish descriptions are in the search vector by design and Bhuna Khichuri's mentions "moong dal". Expectation updated; search unchanged.
  - Unknown `/food/[slug]` → 200: `food/[slug]/loading.tsx` started streaming (status 200) before `notFound()`. Removed it; the "more from this kitchen" row streams in its own `<Suspense>` after the dish lookup.
  - Unknown `/chefs/[slug]` → 200: same, plus the **parent** `chefs/loading.tsx` also wrapped `[slug]`. Removed `[slug]/loading.tsx` (menu streams in an in-page `<Suspense>`) and moved the directory's `page.tsx` + `loading.tsx` into the route group `chefs/(directory)/` (Next.js documented pattern) so the skeleton applies to `/chefs` only. URLs unchanged.
- [x] **Local git checkpoint** for Milestone 2 (owner-approved): commit `cc6539f28bb3e0ffec89a62179bd4a82b617b6c0` on `main`, 2026-12-09 — 13 files (homepage DB cuisines, 404 fixes, `chefs/(directory)/` renames, a11y loading announcements, docs). Staged diff reviewed, `git diff --cached --check` clean, no secrets; working tree clean afterwards. Not pushed (no remote configured).

### Phase 2 · Milestone 5 + polish (2026-12-09, local only)
- [x] Migration `0012`: optional map pin on addresses, carried into the order snapshot
- [x] Migration `0013`: verified reviews (+ kitchen reply, rating summary), refund requests (48 h, kitchen decides, simulated refunds), reorder
- [x] Map picker (Leaflet + OpenStreetMap), payment marks (real card logos; bKash/Nagad colour badges), landing redesign with 21 verified photos + GSAP, sample-kitchen banners
- [x] verify ✔ (266) · build ✔ · E2E 203 passed / 10 skipped / 0 failed
- [x] `0012` + `0013` applied live by the owner (read-only check 2026-12-09)
- [ ] Signed-in browser test of map, reviews, refunds, reorder

### Phase 2 · Milestone 4 — cart, checkout, orders (2026-12-09, committed `106abde`; `0011` live)
- [x] Migration `20261209000011_orders.sql`: flat delivery fee, carts, orders, items, status history, payment records (simulated online), `place_order` (atomic, idempotent, full re-validation), lifecycle + cancel functions, real capacity counting
- [x] UI: add to cart, header cart badge, /cart, /checkout, /app/orders, /app/orders/[number], /app/kitchen/orders (simple; Phase 3 replaces)
- [x] Tests: 13 DB tests, status unit tests, signed-out E2E · verify ✔ (255) · build ✔ · E2E 203 passed / 10 skipped / 0 failed
- [x] `0011` applied by the owner (live)
- [ ] Signed-in browser test of the full ordering flow (needs `0011` live + test accounts)

### Visual upgrade (owner-approved 2026-12-09, committed `a3d1cd6`)
- [x] 25 credited free-stock dish photos for sample kitchens, each checked by eye (4 exact, 21 labelled representative)
- [x] GSAP headline / grid / photo reveals on public marketplace pages; three.js spice layer in headers (capability-gated)
- [x] Verified: verify ✔ (239 tests) · build ✔ · screenshots reviewed · E2E: full run (port 3100) 184 passed / 10 skipped by design / 1 failed — the dish page's kitchen-link click missed under 4 parallel workers (late web-font load re-wraps the word-split headline and moves the link). The test now waits for fonts + layout first (same rule as the homepage tests); rerun of `marketplace.spec.ts` + `customers.spec.ts` with **no retries**: 63/63 passed. About 11 tests in the full run passed only on retry (timing flakiness, also seen before this change).

### Phase 2 · Milestone 3 — customers (2026-12-09, local only)
- [x] Migration `20261209000010_customers.sql`: `bd_divisions` (8) / `bd_districts` (64), `favorites` (dish **or** kitchen, max 500, public targets only, owner-only RLS, no UPDATE), `customer_addresses` (owner-only, E.164 phone, BD district FK / non-BD city, max 10, default rules by trigger), `set_favorite`, `my_favorites`, `my_saved_kitchens`, `private.is_business_public`; explicit grants (ADR-013), column grants for writes
- [x] Server actions (`src/features/customers/actions.ts`): authenticate → `can()` → Zod → RLS client; division derived server-side from the district; BD phone normalisation to E.164
- [x] UI: heart toggle on dish & kitchen cards (signed-in only) and on dish/kitchen pages ("Sign in to save" when signed out); `/app/saved`, `/app/addresses`, `/app/addresses/new`, `/app/addresses/[id]`; links from `/app`; all forms progressive-enhancement (Server Actions); en + bn messages
- [x] Tests: `tests/db/customers.test.ts` (20, PGlite) · `src/features/customers/schemas.test.ts` (19) · `tests/e2e/customers.spec.ts` (6 × 3 projects, signed-out flows)
- [x] Verified 2026-12-09: verify ✔ (213 tests / 19 files, lint 0, contrast ✔) · build ✔ (27 routes) · E2E full run 184 passed / 10 skipped / 1 failed (axe `/` timed out under 4 parallel workers; homepage unchanged) → rerun of a11y + customers specs 51/51 passed
- [x] `0010` applied live by the owner (SQL Editor), 2026-12-09. Read-only check (publishable key): `bd_districts` = 64 rows; `set_favorite` / `my_favorites` / `my_saved_kitchens` exist and refuse anon (`42501`). Owner tested saving a dish while signed in: works (a first attempt showed the generic error; cause not captured — DB error logging was added to the customer actions afterwards).
- [ ] Signed-in E2E for saving and addresses (needs live test users + `0010` live → approval)

- [x] **Phase 3 prerequisite:** membership-checked SECURITY DEFINER read for owners' capacity + closure reasons — `kitchen_settings()` (0014)
- [x] Admin pages read through permission-checked SQL / RLS (Phase 5, `0027`)
- [~] "Popular" dishes: needs real order data (Milestone 4); page shows an honest note instead
- [~] Verified reviews ✔ (0013) · rating filter on /discover — not built · distance filter (maps, Phase 3) · dish photo uploads (Phase 3)

### Phase 2 scope overview (Milestones 1–5)
- [x] Migrations (M1–M2): cuisines/categories, menu_items, variants, ingredients, allergens (+ joins), availability, preorder_rules, inventory, daily_capacity (`0006`–`0009`)
- [x] Migrations: customer_addresses, favorites, carts, cart_items, orders, order_items, order_status_history, payment_records, reviews (live) · delivery_zones, coupons, discounts — not built (flat delivery fee per kitchen)
- [x] Public pages (M2): /discover, /chefs, /chefs/[slug], /food/[slug]
- [x] Public pages: /catering (public), /how-it-works, /become-a-chef, /pricing, /about, /contact (Phase 6)
- [~] Search (FTS + trigram): food ✔ (names + descriptions), cuisine ✔, chef ✔, location (kitchen city in the /chefs directory only), dietary & category as filters ✔
- [~] Filters: price, availability, cuisine, dietary, allergens, prep time, fulfilment ✔ · rating (needs reviews, 0012) · distance (needs geocoding, Phase 3)
- [~] Configurable cultural categories (`cuisines` table, homepage + /discover) ✔ · seasonal collections not built
- [x] Food listing fields per §5 shown on /food/[slug] (allergens, dietary tags, cutoff, min qty, fulfilment, chef info); editing is Phase 3
- [x] Favourites (dishes) + saved kitchens (M3, `0010`) — locally verified; not live until `0010` is applied
- [x] Customer address book with 64 seeded BD districts (bn + en), optional owner-only phone, 10-address limit, one default (M3, `0010`) — locally verified
- [~] Cart (variants, instructions, one vendor per checkout), totals, flat delivery charge per kitchen ✔ (M4) · delivery zones, coupons, structured customisation — not built
- [x] Checkout: auth, address, pickup/delivery, scheduled fulfilment slot, **simulated payment** label (M4)
- [x] `place_order` transactional function: inventory, capacity, availability, lead time, min qty, cutoff, idempotency (M4)
- [x] Order lifecycle incl. cancelled/rejected, status history & timeline, refund requests + disputes, in-app notifications (Phase 5)
- [x] Order history, reorder, cancellation rules, refund request (M4 + M5)
- [ ] Tests: search/filter, cart, checkout, duplicate-submit, validations, RLS on orders

## Phase 3 — Business operations (§6, §8, §10, §11, §12)
Milestones (planned 2026-12-09): **M1** dashboard shell + kitchen profile/operations + hours/closures ✔ (local) ·
**M2** menu editor + photo uploads ✔ (local) · **M3** catering ✔ · **M4** pricing calculator + compliance ✔ · **M5** delivery ✔
simulation, CRM/messages, ledger & simulated payouts.
- [x] /app shell with role-aware nav (§21) + permission-denied states (M1; only built modules listed)
- [~] Chef dashboard: overview ✔, orders (accept/reject/progress) ✔, business profile ✔ · profile/cover images (M2 uploads)
- [~] Menu CRUD: categories, items, variants, ingredients, allergens, dietary tags, portions, preorder rules, stock, photos ✔ (M2) · costs (M4 pricing), scheduled publication, seasonal menus — not built
- [~] Availability (hours ✔, closures ✔), temporary closure ✔, daily order limits ✔ (M1) · prep capacity per day, stock, low-stock alerts (M2)
- [x] Catering dashboard (any kitchen, opt-in): packages, inquiries, itemised quotes (per-person, fixed, extras, discount), revisions, negotiation thread, decline, bookings, deposits (simulated) / cash balances, preparation → completion (M3) · schedules calendar — not built
- [x] Catering lifecycle Inquiry→Review→Quote Sent→Negotiation→Accepted→Confirmed→In Preparation→Completed (quote ≠ booking until customer accepts and the kitchen confirms) (M3, `0016`)
- [x] Customer catering request flow (/catering, /catering/request, /app/catering-requests) + quote acceptance (M3)
- [x] Pricing calculator (deterministic, formulas & assumptions shown, saved calculations, never auto-changes published price — apply is a confirmed kitchen action with a stale guard) (M4, `0017`, `/app/pricing`)
- [~] Compliance: researched BD requirements (source + date + confidence), records, uploads (private bucket, magic-byte type + 5 MB size validation), derived expiry + alerts, daily hygiene checklist, temperature log with kitchen-set ranges, statuses (§11), history, minimal reviewer page `/app/admin/compliance` ✔ (M4, `0018`) · document templates, reminders/notifications, other countries — not built
- [x] Delivery: kitchen self-delivery or **simulated courier** (labelled), windows, assignment, tracking states, failure → retry / return, two-pin Leaflet + OSM map (M5, `0019`) · real courier adapters, delivery zones — not built
- [x] Customers/CRM view (own customers only, names only), conversations per order + one general inquiry per kitchen, rate limits, unread badges (M5, `0020`) · e-mail/push notifications — Phase 5
- [x] Vendor ledger (trigger-written, once per order), 10% commission on the food subtotal (super-admin configurable, never retroactive), refunds reverse it, **simulated** payouts, platform revenue report (M5, `0021`)
- [ ] Tests: role isolation (chef A vs chef B, caterer vs chef), lifecycles, pricing maths, upload validation

## Phase 4 — AI ecosystem (§13, §14, §19 AI security)
Owner decisions (2026-12-15): order Core → agents → Studio → MCP; MCP auth = personal access tokens; no LangChain (ADR-005); Gemini key supplied (model `gemini-3.5-flash-lite`).
- [x] Provider layer: Gemini (`@google/genai` 3.9, JSON mode + schema, hard timeout) + deterministic fallback per agent; per-user + platform daily quotas (`ai_usage_counters`, `0022`), usage notice (M1)
- [x] Orchestrator: rules → model intent routing (clamped to allowed agents), deterministic tool plans, Zod I/O, run logging without content (`ai_agent_runs`), timeout / invalid / unsafe-output fallbacks (M1) · multi-agent handoffs — M2
- [x] Agents: Customer Support · Menu Intelligence · Pricing (M1) · Catering · Compliance Guidance · Marketing · Operations (M2-B) — all with deterministic fallbacks
- [x] Tool registry: allowlisted per agent, Zod-validated, permission-checked at call time, tenant-scoped via the verified kitchen, RLS client only (M1; 6 read tools)
- [x] Human approval queue (`ai_approval_requests`, `0024`): the assistant prepares price changes only (owner decision); a member with pricing + menu rights approves on `/app/ai-assistant/approvals`; approval runs the audited, stale-guarded apply; 7-day expiry (M2-C)
- [x] Knowledge & memory: `business_knowledge` (kitchen notes, public/private, tenant-scoped FTS incl. Bengali), conversation memory (chat history), user preference memory (user-typed, consent-gated), opt-in Gemini consent, inspection + deletion, 180-day chat retention (M2-A, `0023`) · operational memory = live records via tools
- [x] Prompt-injection defences (data quoting, untrusted-content rules, action-claim filter, tool-made citations), PII redaction (e-mail/phone, Bengali digits); the Compliance agent sees statuses/expiries only — never document names, numbers or notes
- [x] MCP server `/api/mcp` (M4, `0026`): minimal JSON-RPC over Streamable HTTP (no SDK dependency), personal access tokens (hashed, ≤ 5, revocable), 4 read-only tools run inside `mcp_call` with the token owner's own permissions, 30 calls/min, call log; `/app/ai-assistant/connect`
- [x] AI Marketing Studio `/app/marketing` (M3, `0025`): channel / language / tone, draft via the Marketing agent (Gemini if opted in, otherwise template), edit, copy, .txt download, saved history, delete; nothing is published
- [x] /app/ai-assistant UI with citations, provider label, quota display, private chats + delete (M1), consent card, settings, pending-approvals link (M2)
- [x] Tests: routing, structured output, permissions, missing key, rate limit, timeout, invalid model output, fallback, chat + memory isolation, approval gating (29 unit, 20 DB, 2 opt-in live Gemini)
- [x] LangChain.js not used (ADR-005 confirmed by the owner 2026-12-15)

## Phase 5 — Governance & automation (§4 admin, §9, §15, §19)
Built 2026-12-16 (`0027`), kept simple at the owner's request.
- [x] `/app/admin` overview (counts), `/app/admin/kitchens` (approve / send back / suspend / restore, notes, audited), `/app/admin/disputes`, `/app/admin/users` (search + role add/remove via the audited `assign_role`/`revoke_role`), `/app/admin/audit` (latest 100 + hash-chain check); existing `/app/admin/compliance`, `/app/admin/revenue`
- [x] Disputes: customer escalates a declined refund → admin decides (approve = simulated / cash refund record), both sides notified
- [x] In-app notifications `/app/notifications` (new order, order status, refund requested / decided, kitchen status, document expiry) via triggers · [ ] preferences, email / SMS (no provider configured)
- [x] Automation `run_automation()`: approval expiry, 180-day chat retention, document-expiry reminders (once a month), notification cleanup; "Run now" for super admins; daily schedule = owner enables pg_cron (docs/OPERATIONS.md) · [ ] retries / execution table (not needed for these idempotent jobs)
- [x] User data export `/app/data-export` (own rows only, JSON) · [ ] self-service account deletion (contact for now), session management
- [x] Analytics `/app/admin/analytics` (2026-12-18, `0029 admin_daily_stats`): orders / completed / cancelled / sign-ups per day (7 / 30 / 90 days), monthly gross sales per currency, CSV export (daily + monthly) via a permission-checked route
- [ ] Per-admin orders / catering browser, platform settings editor beyond commission — refinement candidates
- [x] Tests: `tests/db/governance-ops.test.ts` (moderation, disputes, notification privacy, automation permission + idempotent reminders, overview gating)

## CMS (owner request 2026-12-16)
- [x] `/app/admin/content`: every site text (en + bn) editable without code; search, section filter, "only edited", back to default; placeholders protected; live within ~30 s; audited (`0028 content_overrides`, `admin.content.manage` → platform_admin + super_admin; super_admin additionally roles, settings, commission)
- [x] `/app/admin/images` (2026-12-18, `0029 image_overrides` + public `site-images` bucket): swap the 5 hero-dish photos and every homepage / page-header photo; upload (JPEG/PNG/WebP ≤ 5 MB, sniffed) or back to default; audited · `0029` live (probe 2026-12-18)
- [x] Dish editor "Suggest allergens": built-in word check (en / Banglish / bn) + Gemini when configured and the user opted in (daily AI quota); suggestions only

## Phase 6 — Demo & documentation (§22–24)
- [x] Synthetic marketplace seed (`npm run db:seed`, existing) + demo accounts (`npm run db:demo`: demo customer + demo chef managing the sample kitchen) — owner runs both
- [x] One-click demo `/demo` (customer / chef) when `DEMO_PASSWORD` is set · no demo caterer / admin (an admin account would see real data — docs/DEMO.md)
- [x] Demo reset: `npm run db:demo -- --reset` (demo accounts' own activity only)
- [x] Public pages with real content: /how-it-works, /become-a-chef, /pricing, /about, /contact (+ axe)
- [~] /prompt (verbatim) ✔ · /docs, /presentation, /pitchdeck, /architecture, /data, /security, /audit public routes not built (docs live in the repo) — refinement candidates
- [x] `tests/e2e/public-safety.spec.ts`: public routes answer 200 and contain no secret patterns · `/prompt` serves docs/MASTER_PROMPT.md verbatim (drift test)

## Phase 7 — QA & deployment (§27–30)
- [x] Full typecheck, lint, unit + DB (427 passed, 2 opt-in skipped), Playwright desktop/mobile/reduced-motion (329 passed, 10 live-only skipped) — 2026-12-16
- [~] axe on all public pages incl. Phase 6 pages (pass) · signed-in pages and manual keyboard / screen-reader walkthroughs not done
- [ ] Performance: bundle analysis, image optimisation, 3D load, CWV measurements recorded
- [~] RLS/permission DB tests per migration, secret scan (clean), `npm audit` production 0 vulnerabilities (4 moderate dev-only need breaking upgrades), headers incl. HSTS · CSP not set
- [~] `open-next.config.ts` + `wrangler.jsonc` added; `npm run cf:build` succeeds on Windows (2026-12-16) · secrets + deploy need the owner's Cloudflare account and approval
- [x] GitHub repo (origin) + `.github/workflows/ci.yml` (verify + build on push / PR)
- [ ] Final truthful handoff report (§30)
