# Changelog

All notable changes to KhaiKhai AI. Format: [Keep a Changelog](https://keepachangelog.com/). Dates are ISO (UTC+6 local).

## [Unreleased]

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
