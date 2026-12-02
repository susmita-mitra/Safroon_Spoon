# KhaiKhai AI — Implementation Plan

Spec: [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md). Task-level status: [TASKS.md](TASKS.md).
Architecture & ADRs: [ARCHITECTURE.md](ARCHITECTURE.md).

## Strategy

1. **Vertical slices on a real database.** Each phase ships working flows backed by Postgres + RLS,
   not screens over mock arrays. Seed data is synthetic and labelled, but flows are real.
2. **Security first, UI second.** Schema, RLS and permission checks for a domain land *before* the UI
   that uses them. Every phase ends with authorization tests for what it added.
3. **Deterministic core, AI as an accelerator.** All business rules (pricing, capacity, transitions)
   are deterministic code/SQL. AI drafts and recommends on top; no feature depends on an API key.
4. **Cinematic where it matters.** Rich motion and 3D on the homepage and storytelling pages; restrained
   motion on marketplace/storefront; minimal on dashboards/admin.
5. **Honesty by construction.** Simulated/synthetic/estimated values carry a type-level flag and a visible
   label; docs pages are generated from or checked against actual implementation.
6. **Phase gates.** A phase is done when its exit criteria pass `npm run verify`, the build, and its
   e2e specs. The next phase starts only on the user's explicit go-ahead.

## Phase overview

| Phase | Theme | Key outputs | Exit criteria (summary) |
|---|---|---|---|
| 0 | Foundation (this step) | Scaffold, deps, structure, tokens, env, i18n, roles, money, test harness, project docs | ✅ typecheck, lint, unit tests, contrast, build pass |
| 1 | Foundation & visual identity | Brand assets, layout & nav, motion foundation, cinematic homepage (R3F + GSAP + Motion + Lenis), Supabase project + initial migrations (identity, roles, businesses, audit, settings), auth (register/login/reset/onboarding), role architecture | Homepage verified visually (desktop/mobile/reduced-motion) + Lighthouse sanity; auth works against real Supabase; RLS tests for identity tables |
| 2 | Marketplace | Discover/search/filters, chefs, storefronts, food details, categories, favourites/wishlist, cart, checkout (simulated payment), orders, preorders | Order placed end-to-end persisted with idempotency + validations; RLS: customer sees only own orders |
| 3 | Business operations | Chef & caterer dashboards, menu CRUD, availability, inventory, capacity, catering inquiry→quote→booking, pricing calculator, compliance workflows, delivery simulation (Leaflet/OSM) | Role isolation tests (chef A ≠ chef B); full order & catering lifecycles tested |
| 4 | AI ecosystem | Orchestrator, 7 agents, Gemini + deterministic fallback, MCP, permission-aware memory/retrieval, approvals, AI run history, Marketing Studio | AI tests with and without key: routing, schema validation, timeouts, rate limits, memory isolation, approval gating |
| 5 | Governance & automation | Admin dashboard, users, moderation, document review, disputes, reports/analytics, audit views, notifications, automation runner, permission management, data export/deletion | Security-sensitive actions audited + tested; automation duplicate-prevention & retries tested |
| 6 | Demo & documentation | Synthetic seed, one-click demos (customer/chef/caterer/admin sandbox), demo reset, /prompt /docs /presentation /pitchdeck /architecture /data /security /audit | All competition routes public without login; no private data exposed (automated check) |
| 7 | QA & deployment | Full test pass, a11y & mobile checks, performance (bundle, CWV, 3D), security verification, CSP, OpenNext build, Cloudflare deploy where credentials allow | Truthful handoff report (spec §30) |

## Phase 1 — detailed approach

Order of work (each step verified before the next):

1. **Brand assets** — SVG wordmark (EN + বাংলা), monogram/app icon, favicon set, OG image template,
   logo variants (full colour, mono ivory, mono forest). Generated as SVG in-repo (no paid tools).
2. **Layout system** — `SiteHeader` (desktop + accessible mobile drawer), `SiteFooter`, skip link,
   `LocaleSwitcher` (Server Action sets cookie), container/section primitives, focus styles.
3. **Motion foundation** — `MotionProvider` (MotionConfig `reducedMotion="user"`), `SmoothScroll` (Lenis ↔
   GSAP ticker ↔ ScrollTrigger, marketing routes only), `useReducedMotionSafe`, `Reveal` primitives, GSAP
   plugin registration in one client module.
4. **3D hero** — lazy R3F scene of stylised floating ingredients (procedural low-poly geometry, instanced
   meshes, no heavy textures), DPR clamped, `frameloop="demand"` when off-screen, WebGL/low-power detection,
   static image fallback.
5. **Homepage** — the 15 sections from spec §3.3 with GSAP scroll storytelling; content that depends on
   the marketplace (featured chefs, collections, reviews) reads from the DB once Phase 2 tables exist —
   until then it's clearly labelled sample content, never fake "verified" reviews.
6. **Supabase integration** — free hosted project (needs user's credentials; no Docker locally);
   migrations `0001_extensions_and_helpers`, `0002_identity_roles`, `0003_businesses`, `0004_audit_settings`,
   with RLS + helper functions; generated TS types.
7. **Auth** — /login, /register, /forgot-password, /onboarding (choose role: customer / home chef /
   caterer → creates profile + role + business shell); `requireUser`/`requirePermission`; audit events
   for sign-in/sign-up/role assignment.
8. **Verification** — unit tests (auth helpers, permissions), RLS tests (SQL via service + user clients),
   Playwright (nav, mobile drawer, locale switch, reduced motion, homepage CTAs, auth forms), manual
   visual review at 360/768/1440.

## Cross-cutting tracks (run through every phase)

- **i18n**: every new string in en + bn.
- **Accessibility**: keyboard paths + axe check for each new page (Playwright + @axe-core/playwright in P1).
- **Audit**: each new sensitive action emits an audit event.
- **Docs**: TASKS.md, CHANGELOG.md, KNOWN_LIMITATIONS.md updated at every phase end.

## Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| No Docker → no local Supabase | Can't run migrations/RLS tests locally | Use hosted free Supabase project (user to provide URL + keys); keep SQL tests runnable against any instance |
| OpenNext on Windows unsupported / Cache Components & Node proxy not fully supported | Deploy failures | ADR-001/002; build via WSL or GitHub Actions (Linux) in P7; smoke-test early |
| Supabase free tier pauses inactive projects; Gemini/Workers quotas change | Demo downtime / AI unavailable | Health checks, deterministic fallbacks, quota notices; re-verify limits before deploy |
| Workers bundle size limit (free tier) with three.js etc. | Deploy rejected | 3D is client-only (not in worker bundle); monitor server bundle size in P7 |
| Scope breadth (47+ tables, 7 agents) | Shallow implementation | Vertical slices, strict phase gates, KNOWN_LIMITATIONS kept honest |
