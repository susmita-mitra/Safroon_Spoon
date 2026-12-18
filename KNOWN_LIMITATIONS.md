# Known Limitations

Honest list of what is missing, simulated, or constrained. Updated at every phase end.
Last updated: 2026-12-09 (Phase 2 · Milestone 5 + landing redesign, local only).

## Product scope (current state)
- Built (2026-12-10): brand + premium marketing site, auth, roles & tenancy, audit log, catalogue, `/discover`,
  `/chefs`, kitchen and dish pages, saved items, addresses (map pin), cart, checkout (cash + **simulated** online),
  orders, verified reviews, refunds, reorder; kitchen dashboard (overview, orders, profile, hours & closures, menu
  editor with photo uploads); **event catering** (`/catering`, `/catering/request`, `/app/catering*`,
  `/app/catering-requests*` — migration `0016`, live since 2026-12-10).
- **Pricing + compliance (Phase 3 · M4, migrations `0017`, `0018`) are built locally but NOT live until the owner applies
  them.** Until then `/app/pricing` and `/app/compliance` show "unavailable". Limits:
  - Pricing: one currency per kitchen; no platform fee/VAT in the formula (stated on the page); ingredient prices are
    typed per calculation (no shared ingredient library yet); quantities ≤ 10,000 units, amounts ≤ 1e9 minor units.
  - Compliance list covers Bangladesh only, researched 2026-12-15. The BFSA 2026 regulation's own text could not be
    read (legacy-font PDF), so its dates, fee and 3-year validity rest on news reports (marked medium confidence).
    Home-kitchen coverage/exemptions are unconfirmed. Everything is shown as guidance to verify with the authority.
  - "Approved" means a KhaiKhai reviewer saw a matching document — not that the authority approved anything.
  - No document templates, expiry reminders or notifications (alerts show only on the page); expiry is derived at
    read time, no background job. Documents are limited to PDF/JPG/PNG/WebP up to 5 MB.
  - The reviewer page lives at `/app/admin/compliance` inside the dashboard (the wider `/admin/*` area is not built).
  - Signed-in pricing/compliance flows are covered by DB tests and type checks; E2E covers only gates (no test accounts).
- **Delivery, messages/CRM, ledger (Phase 3 · M5, `0019`–`0021`) are live since 2026-12-15.** Limits:
  - Delivery: no real courier integration — the "simulated courier" is advanced by the kitchen and labelled; no live
    GPS (the map shows the kitchen pin and the customer's saved pin only); flat delivery fee, no zones yet.
  - The kitchen pin is shown to customers of that kitchen's delivery orders (a home address for home chefs) — kitchens
    can leave it empty.
  - Messages: no e-mail/SMS/push notifications (nav badges only); no attachments; no moderation/reporting tools yet;
    the 20/hour limit is per sender per thread.
  - CRM shows display names and order totals only; no customer notes, tags or preferences yet.
  - Ledger: orders completed before 2026-12-15 are not back-filled; commission is charged on cash orders as an amount
    the kitchen owes (no settlement flow); payouts are simulated and pay the whole balance of one currency; no tax/VAT.
  - Authenticated M5 flows are covered by DB tests and type checks; E2E covers sign-in gates only.
- **AI assistant (Phase 4 · M1, `0022`) is live since 2026-12-15.** Limits:
  - Three of seven agents (Support, Menu Intelligence, Pricing); Catering, Compliance Guidance, Marketing, Operations,
    the approval queue, memory/consent, Marketing Studio and MCP follow in M2–M4.
  - Read + draft only — no tool changes data, so no approval flow is exercised yet.
  - Help retrieval is keyword search over 10 built-in articles; no tenant knowledge base or FTS yet.
  - PII redaction is pattern-based (e-mail, phone-like numbers); names typed by the user are not removed.
  - A user can write arbitrary "assistant" text into their OWN chat via `ai_record_exchange` (affects only them).
  - Quota counts requests, not tokens; limits come from env (`AI_DAILY_REQUEST_LIMIT`, `AI_GLOBAL_DAILY_LIMIT`).
  - On the unpaid Gemini tier, Google's API terms let it use submitted content to improve its products (re-check the
    current terms) — the notice says Gemini is used;
    Gemini is opt-in per user since M2-A. The owner-supplied key was shared in chat: rotate it before launch.
  - Signed-in assistant flows are covered by unit + DB tests and one live Gemini call; E2E covers sign-in gates only.
- **AI consent / memory / kitchen knowledge (M2-A, `0023`) is built locally but NOT live until applied.** Limits:
  - Retention deletes a user's idle chats only when that user next uses the assistant (no scheduled job until Phase 5).
  - Kitchen notes are not moderated; the form warns against personal data but cannot detect it reliably.
  - Knowledge search is word-based FTS ('simple'): no stemming, no synonyms, no embeddings.
- **AI agents M2-B/C (`0024`) are built locally but NOT live until applied.** Limits:
  - The new kitchen tools (catering, compliance, marketing, operations, price proposals) query Supabase through the
    RLS client; they are unit-tested with fake tools only — not yet exercised against the live database.
  - Agents plan tools with rules (no model-chosen tool calls); one agent answers per question (no multi-agent handoff).
  - Only price changes can be proposed; menu text, quotes and availability changes stay manual (owner decision).
  - A price proposal needs a costing already linked to a dish size; the costing is matched by its exact name.
  - Gemini latency on the free tier varied from 1.5 s to 9 s in live checks.
- **Not built yet:**
  admin (`/admin/*`), automation, demos, governance routes.
  - Public nav/footer targets still not built (`/how-it-works`, `/become-a-chef`, `/pricing`, `/about`, `/contact`)
    show an honest "being built" placeholder.
  - `/admin/*`, `/demo-user`, `/demo-admin` and the governance routes (`/prompt`, `/docs`, `/presentation`,
    `/pitchdeck`, `/architecture`, `/data`, `/security`, `/audit`) do not exist yet and return 404. Nothing links to them.
- **Catering (Phase 3 · M3) limits:**
  - No kitchen has opted in on the live project yet, so `/catering` shows its empty state until a kitchen turns
    catering on (`/app/catering`). The sample fixture has no catering data.
  - No e-mail/SMS notifications: both sides see new requests, quotes and messages only in their dashboard.
  - Cancelling after a quote is accepted is not supported in the app (message the kitchen); a declined or cancelled
    request never has a deposit, because deposits are only taken on acceptance.
  - Quote expiry is checked when the customer accepts; there is no background job that marks quotes expired.
  - Catering dashboard forms need JavaScript (they submit without React's automatic form reset, so a validation
    error never wipes what was typed).
  - Authenticated catering flows are covered by the PGlite DB tests (`tests/db/catering.test.ts`) and type/lint
    checks; the live E2E covers only the public page and sign-in gates (no test accounts in CI yet).
  - `listMyKitchens` lists only `home_chef` businesses, so a separate `caterer`-kind business would not appear in the
    dashboard (none exist; onboarding creates home-chef kitchens).
- Homepage chef cards are **labelled sample profiles**; the reviews area is an empty state (no fake testimonials).
- **Dish photos are stock stand-ins** for the 25 sample dishes only (Unsplash / Pexels, credited). 21 of 25 show a
  similar dish rather than the exact one (most Bangladeshi dishes have no free photo) and say so on the dish page.
  Real kitchens show the illustration until chefs upload their own photos (Phase 3 menu editor). Licence terms
  were read on each photo page on 2026-12-09; re-check before any commercial launch.

## Infrastructure blockers
- **Migration `0031` (location-wise discover) is NOT applied yet**: until it is, choosing a district on /discover (or being
  signed in with a saved address) makes the search fail. Location is district + typed area, not distance; there is no
  per-kitchen delivery-area list yet (delivery is offered within the kitchen's own district by convention).
- **Migration `0030` (Taka only) is NOT applied yet**: until the owner runs `supabase/combined/apply.sql`, the DB still enables
  other countries (the app already offers and accepts Bangladesh only). Sample kitchens switch to BDT after `npm run db:seed`.
- **Migration `0029` (site photos CMS + analytics) is live** (owner applied 2026-12-18; read-only probe: `image_overrides` readable,
  `admin_daily_stats` exists and refuses anon). First super admin created by the owner 2026-12-18.
- **Owner checklist (2026-12-16):** ~~apply 0025–0027~~ (done 2026-12-16); optionally
  `npm run db:seed` + set `DEMO_PASSWORD` + `npm run db:demo`; enable pg_cron for daily housekeeping; rotate the
  Gemini key that was shared in chat (and the Supabase secret key if it was ever shared); choose an email provider (SMTP)
  for auth emails / notifications; Cloudflare credentials + approval for deployment. Details: docs/OPERATIONS.md.
- **Phase 4–6 work (0023–0027) is verified only locally** (PGlite DB tests, unit, build, sign-in-gate e2e). No signed-in
  browser test of the marketing studio, MCP with a real client, admin pages, notifications or /demo has been run.
- **Simple-by-request scope (owner, 2026-12-16):** no notification preferences / email / SMS; no automation execution
  table or retries (jobs are idempotent); no self-service account deletion or session management; no admin orders /
  catering browser, analytics charts or CSV export; no demo admin / caterer; no public /docs, /architecture,
  /security, /presentation, /pitchdeck routes. The Pricing page states the current 10% commission in copy (update it
  if the rate changes). MCP is read-only with 4 tools and no SSE stream.
- Migrations are applied to the hosted project via the SQL Editor (no CLI link), using
  `npm run db:combine -- --from <version>`. `0001`–`0008` are recorded as applied and live-verified
  (`db:verify-live` 23/23, 2026-12-02, after `0008`).
- **`0009` live status is inferred, not confirmed.** A read-only check on 2026-12-08 (publishable key) found
  `businesses.owner_id`, `preorder_rules.max_per_day` and `business_closures.reason` all blocked (`42501`),
  consistent with the security-reviewed `0009` (the 2026-12-06 check had found `reason` still exposed). Its row in
  `supabase_migrations.schema_migrations` has **not** been checked. `db:verify-live` has not been re-run since `0009`.
- **`0010` (customers) is live** (applied by the owner 2026-12-09). Automated signed-in E2E for saving / addresses has
  not been run (needs live test users). One early save attempt failed with the generic error and its cause was not
  captured; customer actions now log database errors server-side (`[customers] …`).
- **`0011` (orders) is live** (applied by the owner 2026-12-09; add to cart verified by the owner).
- **`0012` (address map pin) and `0013` (reviews, refunds, reorder) are live** (applied by the owner; confirmed by a
  read-only check on 2026-12-09: `latitude` column, `reviews` table and review functions exist).
- **`0014` (kitchen dashboard) is live** (owner-applied; read-only check 2026-12-10: `kitchen_settings` exists, anon refused).
- **Featured dishes row is empty live**: `discover.featured_dishes` is `[]` until `db:seed` is re-run (owner approval
  pending). /discover simply omits the row.
- **Real email delivery is unverified.** Automated tests use admin-generated one-time tokens (no email sent).
  Supabase's default SMTP only delivers to project team members and is heavily rate-limited; real users need
  custom SMTP before launch.
- **Email templates use Supabase defaults (PKCE link).** PKCE confirmation only works in the same browser that
  signed up; opening the email on another device fails. Recommended: set the Confirm-signup and Reset-password
  templates to our token_hash link (`{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=…&next=…`),
  which the callback already supports and the live journey verified.
- Production redirect URL must be added to Supabase Auth when deployed (localhost is configured).
- Supabase's built-in email sender is heavily rate-limited on the free tier; real sign-up volume needs custom SMTP.
- **The Supabase secret key was shared in chat** — rotate it after Phase 1 (Settings → API Keys). **Still not
  rotated** as of 2026-12-08 (rotation needs separate owner approval).
- Docker absent → no local Supabase; SQL/RLS verified on PGlite (ADR-011), which shims Supabase roles/auth only.
- **No Gemini API key.** All AI features will be built with deterministic fallbacks; Gemini paths
  can only be verified once a key is provided.
- **Cloudflare deployment not attempted.** No Cloudflare account/credentials configured. OpenNext
  officially targets Linux/macOS; on Windows the `cf:*` scripts may need WSL or CI.
- **No git remote / GitHub repository** yet; no CI workflow; no `wrangler` / OpenNext config file in the repo.
- **Local commits only.** Milestone 2 work (homepage DB cuisines, E2E 404 fixes, a11y loading announcements,
  doc updates of 2026-12-06 and 2026-12-08) is committed locally as `cc6539f` (2026-12-09). Nothing is pushed or
  backed up off this machine until a remote is approved and configured.

## Architectural trade-offs (see ARCHITECTURE.md ADRs)
- ADR-001: Next.js Cache Components disabled → no Partial Prerendering; pages using cookies
  (locale) render dynamically on each request.
- ADR-002: no `proxy.ts` → Supabase session refresh only happens where cookies are writable
  (Server Actions / Route Handlers); Server Components read but cannot refresh sessions.
- ADR-003: locale is cookie-based, not in the URL → no per-locale URLs / hreflang for SEO.

## Simulated by design (will remain labelled)
- Payments (bKash / Nagad / generic provider are adapter interfaces only), catering deposits paid "online", payouts, courier
  tracking, external social publishing, outbound email/SMS — until real credentials and tests exist.

## Known issues
- **Private columns are hidden from every end-user role, members included** (migration 0009; column grants apply
  to a role, not a row): `businesses.owner_id`, `chef_businesses.daily_order_limit`, `preorder_rules.max_per_day`,
  `business_closures.reason`. Consequences (accepted, security review 2026-12-04, finding B):
  - Kitchen owners cannot READ their own capacity settings or closure reasons through the API yet. They can still
    UPDATE `daily_order_limit` (owner-only RLS policy). `preorder_rules` has never been writable by end users in
    Phase 2 (menus are read-only until the Phase 3 menu editor).
  - **Phase 3 requirement:** the Chef Dashboard must read these values through a SECURITY DEFINER function that
    checks `private.is_business_member` — never by re-granting the columns.
  - **Phase 5 requirement:** admin access to owner information must go through a permission-checked function
    (`admin.users.manage`), likewise.
- Non-sample dishes still use the illustration ("Illustrated preview — photos coming soon") until Phase 3 uploads.
- **"Popular" dishes need real orders** (Milestone 4); /discover shows an honest note instead of a ranking.
- **No rating or distance filters yet**: ratings need verified reviews (migration 0012); distance needs geocoded
  addresses (Phase 3 maps).
- Availability filtering computes each candidate dish's availability in SQL (`item_availability` per row). Fine for the
  current catalogue; needs a materialised/cached approach before thousands of listings.
- Bengali search uses the `simple` text configuration (no stemming) plus trigram similarity.
- Desktop: after web fonts load, SplitText re-split + ScrollTrigger refresh shift content below the pinned story
  (off-screen). Harmless for users; may affect CLS measurements — measure in Phase 7.
- Headless/CPU-only environments render the 3D hero in software WebGL (slow first frame; the poster covers it).
- `npm audit`: 7 advisories in `ws` via wrangler/miniflare (dev-only tooling). The suggested fix downgrades
  wrangler to v3 (breaks OpenNext); tracking upstream.
- `THREE.Clock` deprecation warning originates inside @react-three/fiber (upstream).
- Auth session refresh happens only in Server Actions / Route Handlers (no proxy.ts, ADR-002). Server-rendered
  pages may treat a user as signed out once the access token expires, until an action/route refreshes it —
  must be addressed before the Phase 3 dashboards.

### Found in the 2026-12-08 audit (unresolved, none blocking Milestone 2)
- Homepage collections now list every active cuisine from the DB (9), but only 4 currently have dishes; the other
  5 cards lead to an empty /discover result (honest empty state). Owner decision pending: hide empty cuisines or keep.
- `resetPasswordAction` accepts any signed-in session (not only a recovery session) and does not ask for the
  current password.
- `getKitchen` (`src/server/catalog/queries.ts`) ignores errors from its secondary queries (hours, closures,
  chef details) and computes "upcoming closures" from the UTC date rather than the kitchen's time zone.
- No generated Supabase TypeScript types (`db:types` needs a CLI link); query results are cast by hand.
- Scaffolding not used yet: `APP_NAV`, `requirePermission` / `PermissionError`, `createSupabaseBrowserClient`,
  `isAiConfigured`, `isDemoModeEnabled`, `src/lib/motion/tokens.ts`, and shadcn `alert`, `card`, `dropdown-menu`,
  `radio-group`, `separator`, `sonner`, `textarea`. `GridSkeleton`'s `detail` variant lost its only user when
  `food/[slug]/loading.tsx` was removed.
- Dark-mode tokens exist (`.dark` in `globals.css`) but there is no theme provider or toggle.
- `tsconfig.json` includes `.next/dev/types/**`: after moving or renaming a route, a stale dev validator from an
  earlier `next dev` run breaks `npm run typecheck` until `next dev` regenerates it (or that folder is deleted).
- **Streamed sections keep HTTP 200 on failure.** `/chefs/[slug]` (menu) and `/food/[slug]` ("more from this
  kitchen") stream those sections in an in-page `<Suspense>` after the page shell is sent. Unknown slugs still
  return a real 404 (`notFound()` runs before streaming), but if a streamed section's query fails, the error UI
  renders inside an already-started 200 response (previously a page-level failure returned 500). Users see the
  same error page; server logs and monitoring see 200 — use server-side error logging, not status codes, to alert
  on these failures.
- Milestone 3: `/app/saved` shows the newest 48 saved dishes (older ones stay saved; a note gives the count). Save
  toggles appear on cards only for signed-in customers (signed-out visitors get a "Sign in to save" link on dish
  and kitchen pages only). Addresses are not geocoded (no distance/zones yet). The axe suite reaches the new
  `/app/*` pages only as the login redirect; a signed-in axe scan needs live test users.
- E2E: when another server already listens on port 3000, Playwright reuses it (`reuseExistingServer`). Run with
  `PORT=3100` after a fresh build.
- `next/image` optimisation of the self-hosted dish photos works with `next start`; on Cloudflare (OpenNext) it needs
  an image-optimisation setup — check in Phase 7. The photos add 3.5 MB to the repository.
- The three.js spice layer and GSAP reveals have not been measured for Core Web Vitals yet (Phase 7).
- Milestone 4 limits: payments for bKash / Nagad / card are **simulated** (no provider connected; labelled
  everywhere). One flat delivery fee per kitchen (no zones or distance); no coupons; customisation is free-text
  instructions only. No notifications (in-app or email) when an order changes — the customer must open the order
  page. Customers can cancel only before acceptance; refund requests arrive in Milestone 5. The kitchen orders page
  is deliberately simple (Phase 3 dashboard replaces it); kitchens cannot edit delivery fees or capacity in the UI.
- Sample kitchens accept orders for demonstration, but their seed owner accounts cannot sign in, so those orders
  stay "Waiting for kitchen" unless changed in the database.
- Checkout slot list: 30-minute grid inside opening hours over 14 days, first 48 valid slots only.
- Map: OpenStreetMap's public tile server is fine for development and light use only (its usage policy forbids
  heavy use); production needs a tile provider. No address search (geocoding) — the pin is placed by hand or by
  device location. The map is not keyboard-operable; the pin is optional and the typed address stays authoritative.
- bKash / Nagad appear as colour badges, not their official logos (licensing; payments are simulated). Add the
  official artwork with a real merchant integration.
- Reviews: one per completed order, kitchen reply once, no editing or deletion by the author yet; moderation
  (`is_hidden`) has no admin UI until Phase 5. No rating filter on /discover yet.
- Refunds: 48-hour window is fixed (not configurable); cash refunds are settled outside the platform; no admin
  dispute escalation until Phase 5.
- Landing/kitchen photos are stock (credited) and sample-only; several show a similar dish or setting, not the
  exact one. The 3D hero scene (`HeroVisual`) is no longer used on the homepage; its poster remains on auth pages.
- Kitchen dashboard (Phase 3 M1): new kitchens can be submitted for review, but approval needs the Phase 5 admin
  tools — until then a new kitchen stays "pending review" unless approved in the database. No profile/cover image
  uploads yet (M2). The dashboard has not been tested in a signed-in browser (needs `0014` live and a kitchen
  account); it is covered by DB tests, type checks and signed-out E2E.
- E2E: the homepage hero test has a 60 s budget (loads the photo-heavy homepage twice).
- E2E: the `/discover` tests in `marketplace.spec.ts` query the live database and can time out when many workers run at
  once (2026-12-15: 5–6 failed in a full parallel run, 24/24 passed with `--workers=1`). Run them with `--workers=1`
  until search latency is measured (Phase 7).
- Menu editor (Phase 3 M2): `0015` not applied live yet. Photos are stored as uploaded (no server-side resizing or
  EXIF stripping — sharp is unavailable on Cloudflare Workers; revisit with Cloudflare Images in Phase 7); type is
  checked from the file bytes, size ≤ 5 MB. The Storage bucket and its policies are not exercised by the PGlite tests.
  No scheduled publication, seasonal menus or ingredient costs yet (pricing is M4). Kitchen photos are shown without
  moderation (Phase 5).
- Homepage: the intro curtain plays on every homepage load (~1.3 s, no "once per visit" memory, so it needs no
  JavaScript); the hero pins for ~70% of a screen height on desktop while the circle reveal plays. Performance of the
  photo + 3D + GSAP hero is not yet measured (Phase 7).
- No Content-Security-Policy header yet (planned for Phase 7).
- Docs drift: `docs/DATABASE.md` documents Phase 1 tables and `0010`–`0013`, but not the catalogue migrations `0006`–`0009`.

## Verification gaps
- axe covers 11 URLs (7 core pages + 4 marketplace pages); manual screen-reader (NVDA/VoiceOver) review not yet done.
- Latest local verification (2026-12-08): verify ✔ (174 tests) · build ✔ · E2E 167 passed / 10 skipped by design /
  0 failed. Live-write checks (`db:verify-live`, `e2e:live-auth`) were last run on 2026-12-02 (23/23 after `0008`,
  22/22) and have not been re-run since `0009`.
- No Lighthouse / Core Web Vitals measurements yet.
- Free-tier limits (Supabase, Gemini, Cloudflare Workers) have not been re-verified; must be checked
  against provider docs immediately before deployment.
- `GEMINI_MODEL` default `gemini-3.5-flash-lite` confirmed with ListModels on 2026-12-15; re-check before deployment.
