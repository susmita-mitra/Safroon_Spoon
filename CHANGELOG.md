# Changelog

All notable changes to KhaiKhai AI. Format: [Keep a Changelog](https://keepachangelog.com/). Dates are ISO (UTC+6 local).

## [Unreleased]

### Phase 2 · Milestone 2 — discover, search, filters, kitchen & dish pages (2026-12-04)

#### Security
- **Security review of 0009 (before applying):** also hide `owner_id` from signed-in users (finding A) and make
  `business_closures.reason` private — kitchen pages show closure dates and the reopening date only (finding C).
  Capacity columns stay hidden from members too (finding B, accepted; Phase 3 needs a membership-checked function).
- **Column privacy (0009):** signed-out visitors could read kitchen owner ids and capacity limits (`owner_id`, `daily_order_limit`, `max_per_day`) because grants were table-wide; RLS filters rows, not columns. Public access is now column-scoped; capacity is hidden from all API roles except service.

#### Added
- `search_dishes`, `discover_facets`, `list_kitchens` (SECURITY INVOKER — RLS still applies) and the `discover.featured_dishes` setting.
- Pages: /discover (search, combinable filters, chips, sort, pagination, empty state, landing rows), /chefs, /chefs/[slug], /food/[slug]; loading skeletons.
- `src/features/marketplace/*` (URL-state parsing with Zod, formatting in the kitchen's time zone, components) and `src/server/catalog/queries.ts` (explicit public column lists).
- Seed sets the featured row (`FEATURED_DISHES`).
- Tests: DB fixture loader (real seed data in PGlite), 22 discover DB tests, 23 unit tests, marketplace Playwright spec, 4 new axe pages.

#### Fixed
- Content-policy guard false positive: Bengali patterns now use Bengali-letter boundaries ("নলা" matched inside "অনলাইন"; "বিফ" would have matched "বিফল"). Still flags all original beef lines.

### Phase 1 — live verification (2026-12-02)

#### Added
- Migration `0005_api_grants`: explicit least-privilege table grants per role (ADR-013).
- `npm run e2e:live-auth`: real-browser auth journey against the hosted project (no emails sent; uses admin-generated one-time tokens through our own callback).

#### Fixed
- **All Data API calls returned 42501**: the hosted project has no default grants on `public`; migrations relied on them. The PGlite shim had mirrored the old permissive default, hiding it — shim is now strict (no default grants, no implicit EXECUTE).
- **Onboarding role selection never updated the UI** (Business name field never appeared): RHF `form.watch()` returns stale values under the React Compiler → `useWatch`.

#### Verification (actually executed against the live project)
- `db:verify-live` 18/18 · `e2e:live-auth` 22/22 · unit+DB 66/66 · lint/typecheck ✔ · test data cleaned up (0 leftover users/businesses).

### Phase 1 — Foundation & visual identity (2026-12-02)

#### Added
- Brand: `LogoMark` (steaming handi, pure SVG), `Wordmark`, favicon / `apple-icon` / manifest / OG image, logo & social SVGs in `public/brand/`.
- Layout: `SiteHeader` (active nav pill, scroll surface, Radix mobile drawer), `SiteFooter`, skip link, `(marketing)` / `(auth)` route groups, branded 404 & error boundary, honest `RoutePlaceholder` pages for Phase 2–3 routes.
- Motion: GSAP registration module, `Reveal`, `SplitHeadline` (word-split, autoSplit), Lenis `SmoothScroll` on the GSAP ticker, `MotionProvider`, Lottie wrapper + success animation, capability → quality tiers.
- 3D: procedural floating-ingredients R3F scene (lazy chunk, poster-first, pauses off-screen) + illustrated static twin.
- Homepage: all 15 §3.3 elements incl. pinned scroll story, cultural collections, labelled sample chefs, craving discovery, catering, how-it-works tabs, trust + honest reviews empty state, chef invite, final CTA.
- Database: 4 migrations (identity, roles, permissions mirror, businesses tenant root, membership, onboarding, role admin, append-only hash-chained audit log, platform settings). PGlite harness + 23 RLS/security tests.
- Auth: login, register, forgot/reset password, onboarding, email callback (PKCE + token_hash), session helpers (`getClaims`), sign-out, auditing, open-redirect guard, no account enumeration.
- `/app` public entry showing real roles & businesses.
- Tooling: `db:combine` (transactional SQL for the SQL Editor), `db:verify-live`, axe-core a11y suite, i18n parity test, cn-merge test.
- Docs: `docs/DATABASE.md`; ADR-009…012.

#### Fixed (found during verification)
- **Audit denials were silently lost**: raising after writing an audit row rolled the row back. Denials now return `{ok:false}` (ADR-010).
- **`cn()` dropped custom font sizes** (`text-display-*` treated as a colour and merged away) → configured `createCn`; all components import `@/lib/utils`.
- Tailwind v4 generated nothing for `duration-fast/base/slow/cinematic` → registered via `@utility`.
- Hydration mismatches: header entrance (server/client reduced-motion branch) and float drift in `PlateArt`.
- SplitText line masks clipped descenders; negative tracking collapsed word gaps.
- WCAG: story chapter dimming (opacity → AA colour), avatar initials contrast, logo link label-in-name, inactive tab contrast.
- Locale switch lost when clicked before hydration → progressive-enhancement form.
- Settings-key constraint rejected digits (`i18n.locales`).

#### Verification (actually executed, 2026-12-02)
- typecheck ✔ · lint ✔ (0 problems) · unit+DB 66/66 ✔ · contrast 40/40 ✔ · production build ✔ (24 routes)
- Playwright 110 passed / 7 skipped-by-design (desktop, mobile, reduced-motion), incl. axe WCAG 2.2 AA: 0 serious/critical
- Combined migration SQL applies cleanly in one transaction (PGlite)
- **Not yet executed:** migrations on the hosted project, live RLS checks, live sign-up/confirm/onboarding, Lighthouse.

### Phase 0 — Repository foundation (2026-12-02)

#### Added
- Next.js 16.4.6 app (App Router, `src/`, Turbopack, React 19.3, React Compiler), TypeScript strict, Tailwind v4, ESLint.
- shadcn/ui (`radix-nova`, Radix primitives, lucide icons) with `Button` primitive.
- Design tokens in `src/app/globals.css`: forest / terracotta / saffron / ivory / sage scales, semantic light + dark tokens (incl. brand, highlight, success, warning, info, inverse), fluid editorial type scale, motion & elevation tokens, reduced-motion floor, Lenis CSS.
- `scripts/check-contrast.mjs` — WCAG contrast validator over semantic token pairs.
- Fonts via `next/font`: Fraunces, Manrope, Noto Sans Bengali, Noto Serif Bengali.
- `src/lib/env.ts` + `env.server.ts` — Zod-validated, all-optional env with feature flags; `.env.example`.
- Supabase clients: browser, server (RLS, cookie-aware), admin (server-only, RLS-bypass, guarded).
- `src/lib/auth/roles.ts` — 5 roles × 30 permissions, `can()`, helpers.
- `src/lib/money.ts` — integer minor-unit money with ISO-4217 validation, cross-currency guard, locale formatting (narrow symbol: ৳).
- `src/config/regions.ts` (BD default + international starters, BD divisions), `src/config/site.ts` (public + role-filtered app nav).
- i18n with next-intl 4: cookie-based locale + Accept-Language fallback; `messages/en.json`, `messages/bn.json`.
- `src/lib/motion/tokens.ts` — durations, easings, staggers, presets, animation-ownership rules.
- Temporary foundation page `/` and `/design-system` token reference page.
- Vitest 5 config + unit tests (money, roles, env); Playwright config with desktop / mobile / reduced-motion projects + foundation e2e spec.
- Supabase CLI `supabase init` (`supabase/config.jsonc`).
- npm scripts: `typecheck`, `test`, `test:e2e`, `verify`, `check:contrast`, `db:types`, `cf:build`, `cf:preview`, `cf:deploy`.
- Security headers in `next.config.ts` (nosniff, referrer policy, frame options, permissions policy).
- Project docs: CLAUDE.md, IMPLEMENTATION_PLAN.md, TASKS.md, ARCHITECTURE.md (ADR-001…008), KNOWN_LIMITATIONS.md, docs/MASTER_PROMPT.md (verbatim spec).

#### Changed
- `@types/node` ^20 → ^22 to satisfy Vitest 5 peer range (runtime is Node 22).
- Removed scaffold defaults `cacheComponents` / `partialPrefetching` (ADR-001).
- Removed redundant `clsx` / `tailwind-merge` (shadcn now ships the `cn` package).

#### Verification (actually executed, 2026-12-02)
- `npm run typecheck` — pass
- `npm run lint` — pass (0 problems); generated folders (playwright-report etc.) added to ESLint ignores after they caused a lint hang
- `npm run test` — 3 files, 17 tests pass
- `npm run check:contrast` — 40/40 pairs pass (light + dark)
- `npm run build` — pass (routes `/`, `/design-system` dynamic as expected with cookie locale)
- `npx playwright test` — 9/9 pass (3 specs × desktop, mobile, reduced-motion)
- Manual visual check: screenshots at 1440×900 and 390×844 reviewed; fonts and Bengali shaping render correctly, no overflow.
- **Not yet run:** OpenNext Cloudflare build, Supabase migrations (no project/Docker), accessibility scanner.
