# KhaiKhai AI — Architecture

> Status legend: **[built]** exists and is verified · **[planned]** designed, not yet implemented.
> This document must describe reality. Update the legend as phases land.

## 1. System overview

```mermaid
flowchart LR
  subgraph Client["Browser"]
    UI["Next.js App Router UI<br/>(RSC + client islands)"]
    R3F["R3F canvas (homepage only)"]
  end
  subgraph Edge["Cloudflare Workers (OpenNext)"]
    RSC["Server Components"]
    SA["Server Actions / Route Handlers<br/>authn → authz → Zod → service"]
    SVC["Domain services (src/server)"]
    ORCH["AI Orchestrator (src/ai)"]
    MCP["MCP server (allowlisted tools)"]
  end
  subgraph Supabase["Supabase (free tier)"]
    AUTH["Auth"]
    PG[("Postgres + RLS")]
    ST["Storage (private buckets)"]
  end
  GEM["Gemini API (optional)"]
  UI --> RSC --> SVC
  UI --> SA --> SVC
  SVC -->|user-scoped client, RLS| PG
  SVC --> ST
  SA --> AUTH
  ORCH -->|tools call services, never raw SQL| SVC
  ORCH -.->|redacted context, optional| GEM
  MCP -->|"token-checked mcp_call (read-only)"| PG
```

**Principles:** server-side authorization everywhere · RLS as the last line of defence · deterministic
core (marketplace works with no AI key) · provider-independent adapters for payments, delivery,
notifications, AI · honest labelling of simulated/synthetic/estimated data.

## 2. Architecture decision records

| ID | Decision | Why | Revisit when |
|---|---|---|---|
| ADR-001 | `cacheComponents` / `partialPrefetching` **disabled** | `@opennextjs/cloudflare` 1.20.19 warns at build: "Cache Components are not fully supported on Cloudflare yet" (opennextjs-cloudflare PR #1318). Cloudflare Workers is the mandated free host. | OpenNext declares support |
| ADR-002 | **No `proxy.ts`** (Next 16's renamed middleware) | In Next 16 proxy always runs on Node; OpenNext logs "Node.js middleware support is experimental in cloudflare, and not officially maintained". Auth is enforced in layouts, Server Actions, Route Handlers and RLS — required anyway. | OpenNext stabilises Node middleware |
| ADR-003 | Cookie-based locale (`KHAIKHAI_LOCALE`), no `/bn` URL prefix | Prefix routing needs proxy (ADR-002) and would change required route paths. Accept-Language fallback. | SEO needs per-locale URLs |
| ADR-004 | Money as integer minor units + ISO-4217 code | Exact arithmetic; multi-currency safety; mirrors DB `bigint` + `char(3)`. | — |
| ADR-005 | Custom TypeScript orchestrator; LangChain.js only if a concrete chain/tool need appears | Routing, permissions, approvals and audit must stay in our code; avoid abstraction cost. | Confirmed by the owner 2026-12-15 (Phase 4) |
| ADR-006 | PostgreSQL full-text + trigram retrieval as RAG baseline; pgvector optional | Free tier friendly, no embedding cost, tenant filters stay in SQL/RLS. | Retrieval quality insufficient |
| ADR-007 | Demo = isolated synthetic tenant(s) flagged `is_demo`, anonymous sign-in per visitor, admin demo is a read-mostly sandbox with no real privileges | Public judge access without exposing real data or privileged mutations. | — |
| ADR-008 | One vendor per checkout | Simplifies fulfilment and transaction boundaries (spec §7). | Multi-vendor carts requested |
| ADR-009 | `businesses` is the single tenant root; `chef_businesses` / `caterer_businesses` are 1:1 detail tables | Every tenant-owned table gets one real FK (`business_id`) usable by RLS and indexes, instead of an unenforceable polymorphic reference. | — |
| ADR-010 | Authorization denials inside SQL functions are audited and **returned** (`{ok:false}`), not raised | A raised exception rolls back the transaction, silently discarding the denial's audit row (found by the RLS test suite). Validation errors still raise. | — |
| ADR-011 | DB tests run on PGlite (Postgres WASM) with a minimal Supabase shim | No Docker on the dev machine; tests our SQL/RLS in `npm test`. Live checks (`db:verify-live`) cover the real Supabase stack. | Docker available → add `supabase start` CI job |
| ADR-012 | Locale switcher is a `<form>` posting to a Server Action | Works before hydration and without JS (progressive enhancement); hydration-time clicks were being lost on heavy pages. | — |
| ADR-013 | Explicit, least-privilege GRANTs per table and role in every migration; test shim mirrors the strict hosted project (no default grants, no implicit EXECUTE) | The hosted project returned 42501 for all tables: newer Supabase projects do not auto-grant on `public`. The old permissive shim had hidden this. | — |
| ADR-014 | Public AND authenticated reads use column-scoped grants (owner_id, capacity limits, closure reasons are never selectable by end-user roles — internal reads go through membership/permission-checked SECURITY DEFINER functions); discovery is SQL functions with SECURITY INVOKER that also restrict to the public view | RLS only filters rows — table-wide grants had exposed owner ids and capacity. Invoker functions keep RLS as the gate while doing FTS, trigram, all filters, availability and pagination in one round trip. | Catalogue grows beyond per-row availability computation |

## 3. Technology stack (verified versions, 2026-12-02)

| Concern | Choice | Version | Status |
|---|---|---|---|
| Framework | Next.js (App Router, Turbopack, React Compiler) | 16.4.6 | [built] |
| UI runtime | React / React DOM | 19.3.0 | [built] |
| Language | TypeScript strict | 5.x | [built] |
| Styling | Tailwind CSS v4 + `@tailwindcss/turbopack` | 4.3.3 | [built] |
| Components | shadcn/ui (`radix-nova`, Radix), `cn`, lucide-react | shadcn 4.23.1 | [built] |
| Forms/validation | react-hook-form 7.92 + @hookform/resolvers 7 + Zod 4.6 | | installed |
| i18n | next-intl | 4.16.2 | [built] |
| 3D | three 0.187, @react-three/fiber 9.8 (peer React <19.4 ✔), drei 10.7 | | installed |
| Scroll/cinematic | gsap 3.15 + ScrollTrigger, @gsap/react 2.1 | | installed |
| Interaction motion | motion (Motion for React) | 14.14.0 | installed |
| Smooth scroll | lenis | 1.3.30 | installed |
| Illustrations | lottie-react | 3.1.2 | installed |
| DB/Auth/Storage | Supabase (@supabase/supabase-js 2.120, @supabase/ssr 0.12.7, CLI 3.5) | | clients [built] |
| AI | @google/genai (Gemini), @modelcontextprotocol/sdk | 3.6.1 / 1.32.2 | [planned P4] |
| Charts/tables | recharts 3.11, @tanstack/react-table 9.3 | | [planned P3/P5] |
| Maps | leaflet 1.9.4 + react-leaflet 5 (OpenStreetMap tiles) | | [planned P3] |
| Unit tests | Vitest 5.1 (+ Testing Library, jsdom) | | [built] |
| E2E | Playwright 1.65 (desktop, mobile, reduced-motion projects) | | [built] |
| Deploy | @opennextjs/cloudflare 1.20.19 (peer next ≥16.4.5 ✔) + wrangler 4.170 | | [planned P7] |

Peer-dependency check performed against npm registry metadata; one conflict found and resolved
(Vitest 5 requires `@types/node` ≥22 → aligned to Node 22 types).

## 4. Repository structure

```
.
├── CLAUDE.md · AGENTS.md            agent instructions (AGENTS.md is generated by next dev)
├── IMPLEMENTATION_PLAN.md · TASKS.md · ARCHITECTURE.md · CHANGELOG.md · KNOWN_LIMITATIONS.md
├── docs/MASTER_PROMPT.md            verbatim product spec (served at /prompt)
├── messages/{en,bn}.json            UI strings
├── public/brand/                    logo, icons, OG images            [P1]
├── scripts/                         check-contrast.mjs, seed/reset tooling
├── supabase/
│   ├── config.jsonc                 local stack config (needs Docker)
│   ├── migrations/                  ordered SQL migrations            [P1+]
│   └── seed/                        synthetic demo seed               [P6]
├── tests/{unit,e2e,stubs}/
└── src/
    ├── app/
    │   ├── (marketing)/             public pages: /, /discover, /chefs, /food, /catering, …   [P1–P2]
    │   ├── (auth)/                  /login /register /forgot-password /reset-password /onboarding [built P1]
    │   ├── app/                     /app/* role-aware workspace (public entry point)          [P3]
    │   ├── admin/                   /admin/* (sanitised demo view; mutations protected)        [P5]
    │   ├── (governance)/            /prompt /docs /presentation /pitchdeck /architecture /data /security /audit [P6]
    │   ├── demo-user/ demo-admin/   one-click demo entry                                       [P6]
    │   ├── api/                     route handlers (health, ai, mcp, automation, demo reset)
    │   └── design-system/           token reference page                                       [built]
    ├── components/
    │   ├── ui/                      shadcn primitives                                          [built]
    │   ├── brand/                   LogoMark, Wordmark                                         [built P1]
    │   ├── layout/                  SiteHeader, SiteFooter, LocaleSwitcher, RoutePlaceholder   [built P1]
    │   ├── motion/                  MotionProvider, Reveal, SplitHeadline, SmoothScroll, Lottie [built P1]
    │   ├── three/                   HeroScene + HeroVisual + HeroPoster                       [built P1]
    │   └── marketing/               homepage sections                                          [built P1]
    ├── features/<domain>/           domain UI + server actions (marketplace, cart, orders, menu, catering,
    │                                pricing, compliance, marketing, analytics, admin, demo)
    ├── server/<domain>/             server-only services: business rules, transactions, adapters
    │   └── adapters/                payments (simulated, bKash/Nagad interfaces), delivery, notifications
    ├── ai/
    │   ├── orchestrator/            intent classify → route → validate → log                    [P4]
    │   ├── agents/                  menu, pricing, catering, support, compliance, marketing, operations
    │   ├── tools/                   allowlisted, Zod-typed, permission-checked tools
    │   ├── memory/                  conversation/tenant/operational/preference memory + retrieval
    │   ├── providers/               gemini.ts, deterministic.ts (fallback)
    │   └── mcp/                     MCP server exposing the same allowlisted tools
    ├── config/                      site.ts (nav), regions.ts                                  [built]
    ├── i18n/                        config.ts, request.ts                                      [built]
    └── lib/                         env, supabase/{client,server,admin}, auth/roles, money, motion/tokens [built]
```

## 5. Data architecture

### 5.1 Conventions
- `uuid` PKs (`gen_random_uuid()`), `created_at`/`updated_at timestamptz` with trigger.
- Money: `*_minor bigint` + `currency char(3)`; CHECK constraints for non-negative amounts.
- Status columns are Postgres `enum`s; transitions enforced by SQL functions, not free updates.
- Soft delete (`deleted_at`) for business records with history; hard delete for user-requested erasure.
- Every tenant-owned row carries `business_id` (chef or caterer business) for RLS and indexes.
- `is_demo boolean` on tenant roots isolates synthetic data (ADR-007).
- Generated types: `npm run db:types` → `src/lib/supabase/database.types.ts`.

### 5.2 Domains → tables (spec §18 minimum set, plus justified additions marked ＋)

| Domain | Tables |
|---|---|
| Identity & roles **[built P1]** | `profiles`, `user_roles`, ＋`role_permissions` (super-admin editable matrix) |
| Businesses **[built P1]** | ＋`businesses` (tenant root, ADR-009), `chef_businesses`, `caterer_businesses`, ＋`business_members` |
| Compliance | `verification_documents`, `compliance_requirements` (jurisdiction, source, source_date), `compliance_records`, ＋`compliance_status_history` |
| Menu | `menu_categories`, `menu_items`, `menu_variants`, `ingredients`, `allergens`, ＋`menu_item_ingredients`, ＋`menu_item_allergens`, ＋`cuisines` (configurable categories) |
| Availability | `chef_availability`, `preorder_rules`, `inventory_records`, ＋`daily_capacity` |
| Customers | `customer_addresses`, `favorites`, `reviews` (FK to completed order → verified only) |
| Commerce | `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `payment_records`, `delivery_records`, `coupons`, `discounts`, ＋`coupon_redemptions`, ＋`delivery_zones`, ＋`idempotency_keys`, ＋`refund_requests`, ＋`disputes` |
| Catering | `catering_inquiries`, `catering_quotes`, `catering_quote_items`, `catering_bookings`, ＋`catering_packages`, ＋`catering_status_history` |
| Revenue | `vendor_commissions`, `vendor_ledger_entries` (append-only), ＋`payout_records` (simulated) |
| Engagement | `conversations`, `messages`, `notifications`, ＋`notification_preferences` |
| AI | `ai_conversations`, ＋`ai_messages`, `ai_agent_runs`, `business_knowledge`, ＋`ai_memory_items`, ＋`ai_consents`, ＋`ai_usage_counters`, ＋`ai_approval_requests`, `marketing_content`, `pricing_calculations` |
| Automation | `automation_jobs`, `automation_executions` (unique (job_id, scheduled_for) → no duplicates) |
| Governance **[built P1]** | `audit_logs` (append-only, hash chain), `platform_settings` (fees, commission, regions, feature flags) |

### 5.3 Critical-path integrity
- **Place order** = one SQL function (`place_order(cart_id, idempotency_key, …)`) in a transaction:
  validates availability, lead time, cutoff, min qty, capacity (`SELECT … FOR UPDATE` on
  `daily_capacity`/`inventory_records`), writes order + items + status history + payment record
  (simulated) + audit entry; idempotency key UNIQUE prevents duplicates.
- **Status transitions** via `transition_order(order_id, to_status)` checking an allowed-transition table
  and the caller's role; same for catering.
- **Audit log**: insert-only via `SECURITY DEFINER` function; `UPDATE/DELETE` revoked from all roles;
  each row stores `prev_hash` + `row_hash` (SHA-256 chain) for tamper evidence.

## 6. Security model

1. **Authentication**: Supabase Auth (email/password, magic link optional; anonymous sign-in for demos).
2. **Authorization (app)**: `requireUser()` / `requirePermission(perm)` helpers in every Server Action
   and Route Handler, backed by `can()` (`src/lib/auth/roles.ts`, unit-tested).
3. **Authorization (DB)**: RLS on every private table. Helper SQL functions
   `auth_has_role(role)`, `auth_is_business_member(business_id)`; policies scope rows by
   `business_id` membership or `customer_id = auth.uid()`. Role assignment only via super-admin function.
4. **Privileged client** (`SUPABASE_SECRET_KEY`) only in audited server paths; never in AI tools.
5. **Input**: Zod on every boundary; uploads restricted by MIME sniffing + size; private storage buckets
   with signed URLs.
6. **Headers**: nosniff, referrer policy, frame options, permissions policy (next.config.ts) [built];
   CSP [planned P7].
7. **Rate limiting**: per-user counters in Postgres (`ai_usage_counters`, generic `rate_limits`) — works
   on Workers free tier without extra services.
8. **Data rights**: export (JSON bundle) and deletion (anonymise orders, hard-delete PII) flows [P5].

## 7. AI architecture [M1–M4 built]

Built in M1: the orchestrator plans tools **deterministically** per agent (no model-chosen tool calls yet), runs them
through the allowlist/permission/Zod gate, then asks Gemini only to *phrase* an answer from quoted tool data (JSON
schema output). Citations come from tools, never from the model. Every agent has a template answer from the same
data, used with no key, on timeout, provider error, invalid output or an answer claiming an action.

```mermaid
sequenceDiagram
  participant U as User
  participant A as Server Action /api/ai
  participant O as Orchestrator
  participant T as Tool (allowlisted)
  participant S as Domain service (RLS client)
  participant G as Gemini (optional)
  U->>A: message
  A->>A: authn, rate limit, quota
  A->>O: {user, roles, tenant, message}
  O->>O: classify intent (rules → LLM if available)
  O->>G: redacted prompt + tool schemas (if key)
  G-->>O: tool call / draft
  O->>T: Zod-validate args, check permission
  T->>S: execute as user (RLS)
  S-->>O: result
  O->>O: validate output (Zod), consequential? → approval request
  O-->>U: answer + citations + pending approvals
  O->>O: log ai_agent_runs (no secrets/PII)
```

- **Agents**: Menu Intelligence, Pricing (deterministic maths), Catering, Customer Support, Compliance
  Guidance (never approves), Marketing, Operations.
- **Fallback**: each agent implements `deterministic()` (rules + templates + retrieval) used when no key,
  quota exhausted, timeout, or invalid model output.
- **Guardrails**: retrieved text wrapped as quoted data; tool allowlist per agent per role; output schemas;
  PII redaction before provider calls; timeouts; daily per-user and global limits.
- **Human approval**: consequential tool calls create `ai_approval_requests`; execution only after an
  authorised user approves in the UI.
- **MCP** (built 2026-12-16, kept simple): `/api/mcp` speaks minimal JSON-RPC (no SDK dependency). A personal access
  token (hash stored) is checked inside the SQL function `mcp_call`, which runs 4 fixed read-only tools with the token
  owner's own memberships and permissions. It does not reuse the assistant's tool registry because those tools run as
  the signed-in user (cookie session), which an MCP client does not have; the admin client stays off-limits (rule 2).

## 8. Frontend & motion architecture

| Layer | Owner | Where |
|---|---|---|
| 3D hero | React Three Fiber (+drei) in its own `<canvas>`; `next/dynamic` `ssr:false`; static poster fallback for reduced motion / low power / no WebGL | `components/three` |
| Cinematic scroll | GSAP + ScrollTrigger via `useGSAP` with scoped cleanup; elements tagged `data-gsap` | `components/marketing` |
| Interactions | Motion for React (cards, nav, modals, forms, layout) | features & layout |
| Smooth scroll | Lenis driven by `gsap.ticker`, synced `ScrollTrigger.update`; marketing routes only; disabled for reduced motion | `components/motion/SmoothScroll` |
| Illustrations | Lottie for empty/loading/success states | `components/motion` |

Tokens: `src/app/globals.css` (colours, type scale, motion, elevation) mirrored by `src/lib/motion/tokens.ts`.
Contrast verified by `scripts/check-contrast.mjs` (40/40 pairs pass AA as of foundation).

## 9. Internationalisation & regions
- Locales `en`, `bn`; cookie `KHAIKHAI_LOCALE` → Accept-Language → `en` (ADR-003).
- Fonts: Fraunces (display), Manrope (UI), Noto Serif/Sans Bengali; `:lang(bn)` raises line-height.
- Region defaults (`src/config/regions.ts`): BD → BDT, Asia/Dhaka, `bn-BD`. Taxes, fees, zones and
  compliance rules are data in `platform_settings` — never hardcoded.

## 10. Deployment [planned P7]
OpenNext → Cloudflare Workers (`*.workers.dev`), `nodejs_compat`, static assets binding, R2/KV incremental
cache optional. Secrets via `wrangler secret`. Supabase free project. GitHub Actions CI: verify → build →
e2e → (manual) deploy. Free-tier limits to be re-verified immediately before deploying.
