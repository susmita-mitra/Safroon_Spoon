# Changelog

All notable changes to KhaiKhai AI. Format: [Keep a Changelog](https://keepachangelog.com/). Dates are ISO (UTC+6 local).

## [Unreleased]

### Location-wise discover (2026-12-18; migration 0031 NOT yet applied)
- Kitchens have a **district + area** (`0031`; filled from the city name automatically, editable in Kitchen settings via
  audited `set_kitchen_location`). **/discover** has a "Where are you?" bar: choose a district (or use your saved address,
  applied automatically when signed in) and only kitchens there show; your area lists first. Location and cuisine are separate:
  Sylheti food cooked in Dhaka shows under Dhaka.
- New sample kitchen **Sylheti Ranna Ghor** (Dhanmondi, Dhaka; synthetic): chicken shatkora, naga chicken, shutki shira,
  seven-layer tea. Sample kitchens now carry areas (Mirpur, Lalbagh, Zindabazar, Agrabad, Gulshan, Uttara).

### Taka only + checkout address fix (2026-12-18; migration 0030 NOT yet applied)
- **Bangladesh / Taka (BDT) only** (owner decision): onboarding and addresses offer Bangladesh only (code + server check);
  `0030` trims `platform_settings.regions.catalog` to BD so every new kitchen prices in BDT. The two sample kitchens that were in
  London (GBP) and Toronto (CAD) are now Dhaka kitchens in BDT (re-run `npm run db:seed` to update the live rows). The currency
  select on /discover hides when only one currency exists.
- **Checkout delivery address**: "Add an address" from checkout now returns to checkout after saving (fixed allowlist, no open
  redirect). "Use my location" now says why it failed: permission blocked, location off, or a non-https link (browsers only share
  location on https or localhost, so a phone on http://192.168.x.x gets nothing); the map opens so the pin can be placed by hand.

### Renamed to Saffron Spoon (2026-12-18, owner decision; no migrations)
- Brand **KhaiKhai AI → Saffron Spoon / স্যাফরন স্পুন** everywhere users see it: wordmark (no AI chip), intro curtain, titles and
  metadata, OG image, manifest, footer, all en/bn copy, AI assistant name and prompt, MCP server name, export file names, brand SVGs.
- Kept on purpose: `KHAIKHAI_LOCALE` cookie (keeps users' language), `khaikhai-audit` hash salt (audit continuity), `kk-` CSS,
  demo account emails, migration comments, the verbatim master prompt.

### Site photos CMS, analytics, AI allergen suggestions (2026-12-18; migration 0029 live since 2026-12-18, probe-confirmed)
- **`/app/admin/images`**: swap the hero-dish and homepage / page-header photos without code (`0029 image_overrides`,
  public `site-images` bucket, admin.content.manage, audited, old file removed); pages fall back to bundled photos.
- **`/app/admin/analytics`**: daily orders / completed / cancelled / sign-ups (7 / 30 / 90 days) and monthly gross sales per
  currency as accessible bar charts (tooltips + table view); CSV export of both (`0029 admin_daily_stats`, admin.reports.view).
- **Allergen suggestions + Gemini**: when a key is set and the user opted in, Gemini adds likely allergens (quoted as data,
  output limited to the 14 keys, daily AI quota); otherwise the built-in word check alone, with a note saying so.
- Docs: how to create the first super admin (OPERATIONS §4).

### Dish-showcase hero, circle cursor, allergen suggestions (2026-12-18, local; no migrations)
- **Hero rebuilt** as a pinned scroll showcase of five home dishes: round dish frame, giant outline word, name and
  line per dish, accent colour that follows the dish, and a 3D ingredient ring that bursts between dishes (R3F).
  Each dish has an optional `video` slot (`src/content/hero-dishes.ts`) for scroll-scrubbed clips later.
  Replaces the burger / pizza / sushi scene. Headline gradient now loops through lavender, pink, peach and periwinkle.
- **Circle cursor** on marketing pages: small spinning gradient ring + dot, grows over links and buttons; text
  fields keep the I-beam; normal cursor on touch and under reduced motion. Food trail kept.
- **Delivery scene**: a real road under the route; the scooter's heading is now computed in the scene's own space
  (`lookAt` took a world point while the stage is rotated and scaled, so it pointed off the road, worst on phones).
- **Allergen suggestions** in the dish editor: "Suggest allergens" reads name, description and ingredients
  (English, Banglish, Bengali), shows the word behind each hint, and adds them only when the kitchen taps Add.
  Deterministic, works without Gemini (`src/features/menu/allergen-hints.ts`, unit-tested).
- **Photo credits removed** from the UI (Unsplash / Pexels licences need no attribution; source records stay in
  `src/content/*-photos.ts`). "Sample photo, not from this kitchen" labels stay.

### Landing redesign (2026-12-18, local; no migrations)
- **Purple / lavender / white** palette site-wide (contrast pairs re-asserted).
- **Cinematic 3D hero**: chicken burger, pizza and sushi (procedural R3F) float around a gradient sans headline,
  follow the pointer, spin and drift apart on scroll (GSAP). No canvas under reduced motion / without WebGL.
- **Header**: transparent over the hero, dot-prefixed links with text-roll hover, Sign in link + Order food pill.
- **Delivery section**: a 3D scooter rides from kitchen to house as you scroll while the order-status timeline
  lights up; labelled as an illustration (tracking stays simulated).
- Decorative food-emoji cursor trail on marketing pages (fine pointer, motion-safe).
- Fixes: hero CTAs could stay invisible (scroll tween recorded the intro state); e2e waits for full hydration.

### CMS + completion pass (2026-12-16, local; migration 0028 live since 2026-12-16)
- **CMS** `/app/admin/content` (`0028 content_overrides`, permission `admin.content.manage` for platform + super admins):
  edit any site text in English and Bengali without code; merged over the bundled messages per request (30 s cache);
  placeholder check; back to default; audited.
- Info pages redesigned as numbered cards with scroll reveal; unread-notification badge in the sidebar.
- `/prompt` now actually exists (verbatim master prompt, drift-tested); `/design-system` iconography rules.
- `.github/workflows/ci.yml` (verify + build); `tests/e2e/public-safety.spec.ts` (public 200 + no secret patterns).

### Phases 4 (M3, M4), 5 and 6 — one pass, kept simple (2026-12-15/16, local; migrations 0023–0027 live since 2026-12-16)
Owner: "finish all remaining parts at once, refine later" and "don't build anything complicated".
- **Marketing Studio** `/app/marketing` (`0025 marketing_drafts`): channel / language / tone → draft by the Marketing
  agent (Gemini if the user opted in, otherwise the template) → edit, copy, .txt download, history, delete. Never published.
- **MCP server** `/api/mcp` (`0026`): personal access tokens (SHA-256 hash stored, shown once, ≤ 5, revocable),
  minimal JSON-RPC (initialize, ping, tools/list, tools/call), 4 read-only tools inside `mcp_call` with the token
  owner's own permissions, 30 calls/min, call log; token page `/app/ai-assistant/connect`. Uses the publishable key only.
- **Admin** (`0027`): `/app/admin` overview + housekeeping, `/kitchens` moderation (approve / send back / suspend /
  restore), `/disputes`, `/users` (roles via audited `assign_role`/`revoke_role`), `/audit` (+ hash-chain check).
  One allowlisted server action runs every admin op (permission + Zod + permission-checked SQL).
- **Disputes**: customers escalate a declined refund from the order page; an admin decides; both sides are notified.
- **Notifications** `/app/notifications` (in-app only) from triggers on orders / refunds / kitchen status / document expiry.
- **Automation** `run_automation()`: approval expiry, chat retention, document-expiry reminders, notification cleanup;
  "Run now" or pg_cron (owner enables; docs/OPERATIONS.md).
- **Data export** `/app/data-export`: the signed-in user's own data as JSON.
- **Public pages** with real content: /how-it-works, /become-a-chef, /pricing, /about, /contact (shared `InfoPage`).
- **Demo**: `/demo` one-click sign-in (demo customer / demo chef) when `DEMO_PASSWORD` is set; `npm run db:demo`
  (+ `--reset`). `DEMO_RESET_TOKEN` replaced by `DEMO_PASSWORD`.
- Docs: docs/OPERATIONS.md, docs/DEMO.md, DATABASE.md sections 0025–0027.
- Tests: DB `marketing` (3), `mcp` (4), `governance-ops` (5); unit `mcp/protocol` (4); e2e sign-in gates for all
  new pages, MCP 401/405, data-export 401; axe on the new public pages.

### Phase 4 · Milestone 2 parts B + C — all seven agents, approval queue (2026-12-15, local; migrations NOT yet applied)
- **Agents** (deterministic fallbacks, tool-made citations): Catering (open requests, lead-time / guest-range flags,
  package estimates = price per person × guests in code), Compliance Guidance (statuses, missing / expired / expiring /
  flagged items, today's hygiene checklist — never document names, numbers or notes; never approves), Marketing
  (bn/en drafts from the kitchen's real published dishes; nothing is posted), Operations (7-day orders vs daily
  capacity and closures, orders awaiting a decision, prep list for today and tomorrow). Rule + model routing for all 7.
- **`0024_ai_approvals`**: `ai_approval_requests` (member read), `create_ai_price_approval` (prepares only; one
  pending per dish size; `no_change` when already priced), `decide_ai_approval` (approve = the audited
  `apply_pricing_suggestion` as the caller, refused as `stale` if the dish price or costing changed; reject; 7-day
  expiry; never raises). The Pricing agent prepares a request when asked to apply/change a price.
- **UI**: `/app/ai-assistant/approvals` (pending with two-step approve, reject with note, decided history); assistant
  shows "AI approvals (n waiting)" to pricing users.
- Prompt rule: never mention data field names (a live answer had echoed "statusLabel").
- Tests: unit 29 in src/ai (all agents routed + deterministic, proposal only on apply intent), DB 5 (approval gating, apply,
  stale, expiry, isolation), live Gemini 2/2 (Bengali marketing caption used only the real dishes). Verify ✔ (411).

### Phase 4 · Milestone 2 part A — consent, memory, kitchen knowledge (2026-12-15, local; migration NOT yet applied)
Owner decisions: Gemini is **opt-in per user** (undecided = built-in rules only); only price changes will use the
approval queue (part C).
- **`0023_ai_memory`**: `ai_consents` + `set_ai_consent` (memory off deletes stored memory), `ai_memory_items` +
  `add_ai_memory` (user-typed, ≤ 20 × 200 chars, consent required), `business_knowledge` (kitchen notes; public notes
  of active kitchens readable, private for members; `save_/delete_business_knowledge` with `business.manage_own`,
  ≤ 100 per kitchen) + `search_business_knowledge` (one kitchen, FTS 'simple' + any-word fallback, Bengali works),
  180-day retention inside `ai_record_exchange`, run log accepts `no_consent`.
- Assistant: Gemini only after opt-in (consent card on first visit), memory passed as quoted preferences, kitchen
  public notes quoted in order answers, `kitchen_knowledge` tool for the Menu agent.
- UI: `/app/ai-assistant/settings` (Gemini + memory choices, memory list with delete), `/app/kitchen/knowledge`
  (add / edit / delete notes, public vs team-only); nav "AI knowledge".
- Tests: DB 8 (consent, memory cap, knowledge isolation + search, retention), unit +2. Test workers capped at 4
  (PGlite per DB file exhausted memory on the 7 GB machine). Verify ✔ (401) · build ✔ · E2E business-tools 45/45 ✔.

### Phase 4 · Milestone 1 — AI core (2026-12-15; migration applied by the owner 2026-12-15, probe-confirmed)
Owner decisions: build order Core → agents → Studio → MCP; MCP auth by personal access tokens (M4); no LangChain;
Gemini key supplied by the owner (stored only in the git-ignored `.env.local`). `GEMINI_MODEL` default is now
`gemini-3.5-flash-lite` — checked with ListModels on 2026-12-15 (`gemini-flash-latest` / 2.5 ids are closed to new keys).
- **`0022_ai_core`**: private `ai_conversations` / `ai_messages` (own rows only — not even admins), `ai_agent_runs`
  (metadata only: agent, route, provider, model, status, fallback reason, tool names, latency, tokens; user + admin
  read), `ai_usage_counters` + `ai_take_quota` (per-user and platform daily caps, Asia/Dhaka day, advisory lock),
  `ai_record_exchange` / `ai_log_run` (ownership-checked; a run names a kitchen only for its members).
- **`src/ai`**: pure orchestrator (quota → allowed agents → rules/model routing → allowlisted, permission- and
  Zod-checked tools → Gemini JSON answer or deterministic fallback), guardrails (PII redaction incl. Bengali digits,
  quoted untrusted data, action-claim filter, internal-only citations built by tools), Gemini provider with hard timeout,
  help articles (en + bn). Agents: Customer Support (own orders, delivery/refund status, help, escalation to the
  kitchen), Menu Intelligence (menu quality review, draft descriptions — never saved), Pricing (saved costings, current
  margins, price at a target margin — all maths in `src/lib/pricing.ts`).
- **UI**: `/app/ai-assistant` and `/app/ai-assistant/[id]` — notice, daily usage, agent picker, kitchen picker,
  sources, "Gemini" vs "built-in rules" label, private chat history with delete. Nav entry for every signed-in user.
- Tests: 22 unit (routing, permissions, no key, quota, timeout, provider error, invalid output, unsafe output,
  allowlist, citation filtering, language), 7 DB (isolation, quota, run log), opt-in live Gemini test (passed: grounded
  answer, injected instruction ignored, 1.5 s). Verify ✔ (391) · build ✔ · E2E business-tools 39/39 ✔.

### Phase 3 · Milestone 5 — delivery, messages & CRM, ledger (2026-12-15; migrations applied by the owner 2026-12-15, probe-confirmed)
Owner decisions: kitchen self-delivery + simulated courier; per-order messages + one general inquiry thread per
kitchen; two-pin map; commission 10% of the food subtotal.
- **`0019_delivery`**: private `kitchen_delivery_settings` (window length, optional kitchen pin), `delivery_records` /
  `delivery_events`; `assign_delivery` (self or simulated courier, retry after failure), `advance_delivery`
  (picked up → on the way → delivered / failed → returned), `delivery_tracking`. The order follows the delivery
  (picked up ⇒ out for delivery, delivered ⇒ completed, returned ⇒ cancelled with void / simulated refund);
  `update_order_status` now refuses those moves for delivery orders. In-flight orders were back-filled.
  UI: delivery section on the order page (timeline, Simulated label, OSM pins), `/app/kitchen/delivery`.
- **`0020_conversations`**: party-only conversations and messages, server-decided side, rate limits (5 new general
  threads/day, 20 messages/hour/thread), names-only list/detail, `kitchen_customers` CRM, unread counts.
  UI: `/app/messages`, `/app/messages/[id]`, `/app/messages/new?kitchen=`, `/app/kitchen/messages`,
  `/app/kitchen/customers`, message buttons on orders, "Ask the kitchen" on real kitchen pages, nav badges.
- **`0021_ledger`**: `commission_rules` (10% from 2026-12-15), `vendor_ledger_entries` written by triggers on order
  completion and refund approval (unique per order × kind), `kitchen_ledger_summary`, `request_simulated_payout`
  (owner, stale guard), `platform_revenue`, `set_commission_rate` (super admin, never retroactive).
  UI: `/app/kitchen/earnings`, `/app/admin/revenue`.
- Tests: DB delivery (7), conversations (6), ledger (7); unit delivery moves + updated order rules; E2E gates.
- Verified: verify ✔ (362 unit) · DB 194 ✔ · build ✔ · E2E business-tools + catering + customers 96/96 ✔;
  `/discover` specs pass with `--workers=1` (parallel runs against the live DB time out — noted).

### Phase 3 · Milestone 4 — pricing calculator + compliance centre (2026-12-15; migrations applied by the owner 2026-12-15, probe-confirmed)
Owner decisions: researched Bangladesh list, maintained by admins; minimal review page now; suggested prices reach a
dish only through a button + confirmation.
- **Migration `0017_pricing.sql`**: `pricing_calculations` (member-read RLS, explicit grants); `private.pricing_compute`
  mirrors `src/lib/pricing.ts` exactly (half-up integer maths on minor units; capped inputs keep everything exact);
  `save_pricing_calculation`, `delete_pricing_calculation`, `apply_pricing_suggestion` (needs `menu.manage_own` too,
  stale guard on the confirmed amount, audit with old/new price). Saving never changes a published price.
- **`/app/pricing`**: ingredients × unit cost, other batch costs, portions, desired margin → live preview, formulas and
  assumptions shown, comparison with the linked dish's current price, saved calculations, two-step apply.
- **Migration `0018_compliance.sql`**: `compliance_requirements` (6 researched BD entries, each with an official https
  source, the date checked and a confidence level; reviewer-editable), `compliance_records` (kitchens submit; only
  `admin.documents.review` can approve), `compliance_status_history`, `temperature_units` / `temperature_logs`,
  `hygiene_checks`; private `compliance-docs` bucket; audited document-path lookup → 60 s signed URL route.
  Deliberately not listed (sources unconfirmed or conflicting): VAT threshold figures, medical certificates, BSTI for
  cooked meals, fire/environmental clearance for home kitchens, any home-business exemption.
- **`/app/compliance`** (kitchens): verify-with-authority banner, alerts (missing, expired, expiring ≤ 30 days, changes
  requested), per-requirement submit with document upload, history, temperature log, today's hygiene checklist.
  **`/app/admin/compliance`** (reviewers): queue, decisions with required notes, requirement list editor.
- Tests: DB `pricing.test.ts` (SQL == TS on 200 random inputs, tenancy, apply/stale/audit) + `compliance.test.ts` (10);
  unit: pricing maths, compliance dates/alerts, document sniffing; E2E `business-tools.spec.ts` (gates, document 404).
- eslint now ignores the locally installed `.claude/` skills.
- Verified: verify ✔ (342 unit) · DB 175 ✔ · build ✔ · E2E business-tools 12/12 + catering 18/18 ✔.

### Phase 3 · Milestone 3 — event catering (2026-12-10, local; migration live)
Owner decisions: any kitchen may opt in; the kitchen sets a deposit % per quote and online deposits are **simulated**;
packages built now.
- **Migration `0016_catering.sql`** (applied by the owner 2026-12-10, confirmed by a read-only probe): catering profiles
  (opt-in), packages, inquiries with one lifecycle status, versioned itemised quotes + lines, negotiation messages,
  payments (simulated online / cash), bookings. All maths in SQL on integer minor units; every write is an audited
  SECURITY DEFINER function; explicit GRANTs; anon cannot read requests or call the functions. Home chefs gain the
  `catering.*` permissions (roles matrix + parity test now read every migration's grants).
- **Kitchen** `/app/catering`: opt-in settings (guest range, notice, event types, note), open requests / bookings /
  history; `/app/catering/packages` (create, edit, publish, delete); `/app/catering/[id]`: event facts, lifecycle rail,
  quote builder with live integer preview (per-person × guests, fixed, extras, discount, deposit %, validity), revisions
  with history, messages, decline, confirm booking, cash payments capped at the balance, preparation → completed.
- **Customer** `/catering` (luxe hero, how it works, kitchens and packages), `/catering/request` (sign-in, limits from
  the kitchen in its own time zone), `/app/catering-requests` + detail: quote, accept with simulated or cash deposit,
  messages, cancel before acceptance, payments summary. Kitchen pages show a "Catering for your event" card when opted in.
- `PageHero` now credits its photo (Unsplash / Pexels) on every page that uses one.
- Tests: 15 DB tests (lifecycle, maths, tenancy, RLS, audit) · unit 315 · E2E `catering.spec.ts` + `/catering` in the axe
  suite (fixed: package/step cards were not `<li>` inside the reveal list).
- Verified: verify ✔ · DB 159 ✔ · build ✔ · E2E catering + a11y 51/51 ✔, public 122 passed / 7 skipped before the list fix.

### Emerald & Gold luxe — premium pass on the remaining pages (2026-12-10, local)
Owner choice: "Emerald & Gold luxe".
- **Tokens**: `ink` (#0b1410), `gold` (#c9a45c), `gold-soft` (#e5cf9f); utilities `grain` (fine film-grain
  overlay) and `text-gold-foil`. New pairs added to the contrast tests.
- **`PageHero`**: dark ink hero with a real photo behind a scrim, a gold eyebrow, a gold rule that draws in (GSAP),
  and a word-by-word headline. Used on /discover, /chefs and every "being built" page (about, pricing, contact…).
- **Kitchen page**: dark, photo-backed header with gold accents. **Dish page**: ink breadcrumb band with a gold
  hairline; gold-framed photo with a deep shadow. **Cards**: gold ring on hover. **Footer**: grain + gold hairline.
- **Header**: light text over every dark hero, with a soft ink scrim behind it (not only on the homepage); cart,
  checkout and design-system keep the light header.
- Fixed during testing: header nav was dark-on-dark on the new dark heroes; /chefs search inputs inherited cream
  text; axe contrast on the dish page (transparent header) — solved by the ink scrim.
- Verified: verify ✔ (300) · build ✔ · E2E full run 213 passed / 10 skipped / 2 failed (that axe finding) → after the
  fix, a11y + public + marketplace specs 152 passed / 10 skipped / 0 failed · screenshots reviewed.

### Premium motion — new hero, intro, hover effects; "Open your own kitchen" (2026-12-10, local)
Owner request: premium, attractive animation and hover effects everywhere; hero animation in the spirit of a
reference site (studied from screenshots only — layout ideas, no copied assets or code).
- **Intro curtain** (homepage): the Bengali wordmark rises out of a mask on deep emerald, then the curtain lifts
  (~1.3 s). Pure CSS, aria-hidden, never catches clicks, hidden under reduced motion.
- **New hero** (`HeroStage`): saffron-gold stage with editorial grid lines and corner labels; the headline is split
  across the stage and rises word by word; a real top-down plate photo spins in and keeps turning slowly; orbit rings
  draw with travelling dots; "খেতে ভালোবাসি!" wipes in; the three.js spices float over the stage; pointer depth
  parallax on desktop; on scroll the hero pins briefly while an emerald circle grows out of the plate and the
  headline lines part. The header is a solid emerald bar above it until you scroll. Reduced motion: static.
- **Hover effects**: buttons get a light sweep, a small lift and a trailing-icon nudge; cards tilt toward the pointer
  in 3D with a soft spotlight (mouse only, off under reduced motion, same markup on server and client); header nav
  links get a centre-out underline.
- **Open your own kitchen**: signed-in customers can open a draft kitchen from /app (reuses the idempotent
  `complete_onboarding`); kitchen-only pages now offer this instead of a dead end.
- Fixed during testing: SplitText put `aria-label` on plain spans in the hero (axe: aria-prohibited-attr) — the hero
  split now uses `aria: "none"` because the `<h1>` itself carries the text.
- Verified: verify ✔ (294) · build ✔ · E2E full run 213 passed / 10 skipped / 2 failed (that axe finding) → after
  the fix, a11y + public specs 107 passed / 0 failed without retries · screenshots (intro, hero, scroll reveal, mobile)
  reviewed.

### Phase 3 · Milestone 2 — menu editor (2026-12-10, local)
- **Migration `20261210000015_menu_editor.sql`** (not applied live): `menu_items.photo_path`; audited, membership-checked
  functions `save_menu_category` / `delete_menu_category`, `save_menu_item` (fields, 1–10 variants with ids kept on
  edit and never re-parented, allergens, dietary tags, per-kitchen ingredients, preorder rule), `set_menu_item_published`
  (needs an available variant), `delete_menu_item` (soft; also clears carts), `set_menu_item_stock`,
  `set_menu_item_photo` (path must be inside the kitchen's own folder), `menu_editor_item` (members' full read incl.
  private `max_per_day` and stock). `search_dishes` now also returns `photo_path` (drop + recreate, otherwise
  identical). Storage bucket `menu-photos` (public read, 5 MB, JPEG/PNG/WebP) with member-only upload/delete policies
  — created only where the `storage` schema exists (hosted project), so not covered by the PGlite tests.
- **UI**: /app/menu (dishes grouped by category, publish/unpublish, quick stock, category manager), /app/menu/new and
  /app/menu/[id] (full dish form with sizes and prices in major units → integer minor units, allergens, dietary tags,
  ingredients, preorder rules; photo upload with byte-level type check and 5 MB limit; remove with confirmation).
  "Menu" added to the dashboard sidebar.
- Kitchen-uploaded photos now show on dish cards and dish pages ("Photo from the kitchen"); sample kitchens keep their
  credited stock photos. The dish-page photo read is fail-soft until 0015 is live.
- Server Action body limit raised to 6 MB (`experimental.serverActions.bodySizeLimit`) for photo uploads.
- Tests: 8 menu DB tests (tenancy, validation, variant ids, publish, stock, photo path, read-only tables),
  `menu-helpers` unit tests (image byte sniffing, minor→major formatting), signed-out E2E for the new pages.
- Verified: verify ✔ (294 tests) · build ✔ · E2E 215 passed / 10 skipped / 0 failed.
- **Not verified:** a signed-in browser run of the editor and a real photo upload to Storage (needs 0015 live).

### Landing — "Rich & warm" colours + reveal accessibility fix (2026-12-09, local)
Owner choice (2026-12-09): "Rich & warm" palette.
- New tokens `night`, `night-2`, `cream`, `cream-muted`, `saffron`, `turmeric`, `chilli` and a `text-gradient-warm`
  utility (`globals.css`). Every text pair is asserted in `tests/unit/warm-palette-contrast.test.ts` (incl. the real
  `primary` / `foreground` / `muted-foreground` tokens on turmeric).
- Hero on deep emerald with saffron + chilli glows, cream headline with the last word in saffron, Bengali tagline
  in the warm gradient, saffron primary button; the site header switches to light text over the homepage hero
  until you scroll. Turmeric marquee band, warm story gradient, turmeric craving panel, dark-emerald trust section,
  saffron glow on catering.
- **Fixed (a11y):** `Reveal` and `RevealGrid` hid not-yet-revealed content with `visibility: hidden`, removing it
  from the accessibility tree until the user scrolled (found by E2E when the kitchen banner pushed the menu below
  the fold). They now animate opacity only and reveal immediately on keyboard focus.
- **Fixed:** after a language switch the word-split headlines could keep old words (SplitText rewrites the DOM).
  `SplitHeadline` now remounts and re-splits when its text changes.
- Verified: verify ✔ · build ✔ · E2E 203 passed / 10 skipped / 0 failed (after the fixes; the first run found the
  three issues above plus one contrast failure on the turmeric panel, fixed).

### Phase 3 · Milestone 1 — kitchen dashboard (2026-12-09, local)
- **Dashboard layout** for /app (route group `(app)`, URLs unchanged): sticky top bar, role-aware sidebar listing only
  built modules the user may use (`src/config/dashboard-nav.ts`), horizontal nav on mobile; no smooth scroll, GSAP or
  3D (rule 7). Existing /app pages moved unchanged into the group.
- **Overview** (/app): per-kitchen cards with real counts (open orders, due today in the kitchen's time zone, refund
  requests, rating) and quick links.
- **Kitchen settings** (/app/kitchen): profile, cuisines (≤ 5), pickup/delivery, delivery fee (entered in major units,
  converted with `fromMajor` to integer minor units), notice period, daily order limit, accepting-orders and
  temporary-closure switches; owner edits, staff read-only; status banner with "Submit for review" for drafts.
- **Hours & closures** (/app/availability): weekly editor (≤ 3 windows a day, copy to all days, overlap/order checks
  mirrored from SQL), closures with private reasons.
- Kitchen picker when a user belongs to several kitchens (`?b=`).
- Migration `20261209000014_kitchen_settings.sql` (not applied live): `kitchen_settings` (membership-checked read of
  private settings — the 0009 Phase 3 prerequisite), `update_kitchen_profile` (owner), `set_weekly_hours`,
  `add_closure` / `remove_closure`, `submit_kitchen_for_review`; validated and audited. 6 DB tests.

### Landing page — more motion (2026-12-09, local)
- **Dish marquee** under the hero: two rows of real listed dishes (photo + localised name, linking to the dish page)
  drifting in opposite directions; speed follows scroll velocity; hover/focus pauses a row; the loop copy is hidden
  from assistive tech and the tab order; plain scrollable row under reduced motion.
- **Final CTA**: scroll-driven photo gallery (columns move in opposite directions) under a 90% scrim (AA text).
- **Cuisine cards**: staggered entrance (`RevealGrid`) and in-frame photo parallax (`ParallaxImage`).
- Word-by-word headline reveal on the collections, how-it-works and trust headings.
- Verified: verify ✔ (266) · build ✔ · E2E 203 passed / 10 skipped / 0 failed · screenshots reviewed.

### Phase 2 · Milestone 5 + landing redesign + address map + payment marks (2026-12-09, local)

Owner requests (2026-12-09): real payment icons · map option when adding an address · continue with the next
steps · a professional, animated landing page with real, specific photos (no sample images) · a kitchen-specific
photo above each kitchen's name.

#### Added
- **Migration `20261209000012_address_pin.sql`** (not applied live): optional `latitude` / `longitude` on
  `customer_addresses` (pair + range checks, owner-only like the address); `place_order` redefined to copy the pin
  into the order's address snapshot (otherwise identical to 0011).
- **Migration `20261209000013_reviews_refunds.sql`** (not applied live): `reviews` (verified — one per completed
  order; public sees rating, text, reviewer display name and kitchen reply, never ids), `refund_requests` (48 h
  after completion; kitchen approves/declines; approved online refunds are simulated), functions `submit_review`,
  `reply_to_review`, `kitchen_rating`, `request_refund`, `decide_refund`, `reorder`. All audited; denials return
  `{ok:false}`.
- **Map pin** on the address form: Leaflet 1.9.4 + react-leaflet 5 + OpenStreetMap tiles (attribution shown),
  tap / drag / "use my location" / remove; lazy-loaded, optional; "Open pin in OpenStreetMap" links on the
  address list and order page (the kitchen sees the pin with the order).
- **Payment marks**: real Visa / Mastercard logos (Simple Icons, CC0); bKash / Nagad shown as brand-colour name
  badges, not their logos (not freely licensed; payments are simulated). Badge contrast tested (AA).
- **Milestone 5 UI**: review form (stars as a native radio group) and refund request on completed orders,
  "Order again" on every order, kitchen refund decision + review reply, refund requests surfaced in the kitchen
  queue, reviews section and rating summary on kitchen pages.
- **Landing page redesign** with 21 new verified photos (Unsplash / Pexels, credited in a "Photo credits" list):
  photographic hero (clip-path reveal, settle zoom, three floating round accents with scroll depth, over the
  three.js spice layer), story chapters with crossfading photos, photo cuisine cards, sample-chef cards with
  kitchen photos that now link to the kitchen pages, craving panel photos, catering backdrop, chef-invite photo.
  Two candidates were rejected because their meat could not be identified (a kacchi banner, a buffet).
- **Kitchen page banners** for the six sample kitchens (`PhotoBanner`: settle zoom + scroll parallax, AA scrim,
  credit line). Real kitchens get no stock banner.
- Tests: reviews / refunds / reorder DB tests (8), map-pin DB tests, payment-mark contrast test.

#### Verified (2026-12-09, local)
- `npm run verify` ✔ — 266 tests / 24 files, lint 0, contrast ✔ · build ✔ · screenshots of the new homepage
  (desktop + mobile) and a kitchen banner reviewed.
- E2E: 203 passed / 10 skipped by design / 0 failed (about 11 passed on retry — known timing flakiness).
- **Not verified:** the map, reviews, refunds and reorder in a signed-in browser (need `0012` + `0013` applied live).

### Phase 2 · Milestone 4 — cart, checkout, orders (2026-12-09, local, uncommitted)

Owner decisions (2026-12-09): cash on pickup/delivery plus **simulated** bKash / Nagad / card · one flat delivery
fee per kitchen · a simple kitchen orders page now (Phase 3 replaces it) · cart stored in the database for
signed-in customers, one kitchen per cart.

#### Added
- Migration `20261209000011_orders.sql` (**not applied to the hosted project**): `chef_businesses.delivery_fee_minor`
  (sample kitchens get fees), `carts` / `cart_items`, `orders`, `order_items`, `order_status_history`,
  `payment_records` (online methods always `is_simulated = true`, enforced by a CHECK). Functions:
  `cart_add` / `cart_set_quantity` / `cart_clear` / `my_cart`, `checkout_slots`, `place_order`,
  `update_order_status`, `cancel_my_order`; `capacity_used` and `item_quantity_ordered` now count real orders.
  - `place_order` re-validates everything in one transaction (availability, hours, lead time, cutoff, minimum
    quantity, per-day dish limits, stock, kitchen capacity, fulfilment method, address ownership), uses current
    prices, snapshots the delivery address (phone only if the customer opts in), takes stock, is idempotent per
    (customer, key) and serialises per customer and per kitchen-day. Totals are integer minor units.
  - Lifecycle: pending → accepted → preparing → ready for pickup / out for delivery → completed; kitchen may reject,
    customer may cancel only before acceptance; both return stock and refund simulated payments. Audit rows for
    placement and status changes (denials return `{ok:false}`, ADR-010).
- UI: "Add to cart" on dish pages (sign-in link when signed out), header cart badge, `/cart`, `/checkout` (valid
  slots only, address picker, "Simulated" labels), `/app/orders`, `/app/orders/[number]` (timeline, cancel),
  `/app/kitchen/orders` (accept / reject / progress); links from `/app`. All forms post to Server Actions.
- Sample-kitchen orders are labelled as demonstration only. `orders` message namespace (en + bn).
- Tests: `tests/db/orders.test.ts` (13: cart, slots, idempotency, privacy, validation, delivery snapshot + fee,
  capacity, stock + restore, lifecycle, cancel/reject + simulated refund), `src/features/orders/status.test.ts`
  (UI transitions match the SQL), signed-out E2E for the new pages. The fixture now gives kitchen owners the
  `home_chef` role and delivery fees, like the live seed.

#### Verified (2026-12-09, local)
- `npm run verify` ✔ — 255 tests / 22 files, lint 0, contrast ✔ (new pairs: success/destructive on card) · build ✔.
- E2E (port 3100): 203 passed / 10 skipped by design / 0 failed (about 11 passed on retry — known timing flakiness).
- **Not verified:** any signed-in ordering flow in a browser or against the live project (needs `0011` applied and
  test accounts). Sample kitchens' owner accounts cannot sign in, so the kitchen orders page is covered only by DB tests.

### Visual upgrade — real dish photos & marketplace motion (2026-12-09, committed locally as `a3d1cd6`)

Owner decisions (2026-12-09): credited free-stock photos; polished three.js + GSAP motion on public pages only
(`/app` account pages stay light).

#### Added
- **25 dish photos** for the sample kitchens (`public/images/dishes/`, metadata stripped, re-encoded with sharp),
  from Unsplash / Pexels (free licences), listed with photographer, profile and photo-page URLs in
  `src/content/dish-photos.ts`. Each photo was opened and checked by eye: the right dish or a close stand-in,
  content policy respected (rule 11), no logos, watermarks or faces. One photo (party jollof) was cropped to
  remove skewers whose meat was not identified.
  - Only 4 are labelled exact matches (lamb mandi, pistachio baklava, party jollof, fried plantain). The other 21
    are honest stand-ins: the dish page says "Representative photo of a similar dish, not from this kitchen".
  - Photos are shown **only for sample (`is_demo`) kitchens**; a real chef's dish never shows a stock photo.
  - Dish pages credit the photographer and source with links; cards stay clean (both licences allow this).
- **GSAP:** word-by-word headline reveal (`SplitHeadline`) on /discover, /chefs, kitchen and dish pages;
  `RevealGrid` (ScrollTrigger.batch) staggers card grids in as they scroll into view; `MediaReveal` gives the dish
  photo a clip-path entrance. All animate only under `prefers-reduced-motion: no-preference`; content is fully
  visible without JS.
- **three.js:** `SpiceField`, an instanced "floating spices" layer (procedural geometry, no textures) in the
  /discover, /chefs and kitchen headers. Lazy-loaded chunk, capability-gated (none for reduced motion, no WebGL or
  Save-Data), paused off-screen, masked away from the text side.
- Photo hover zoom on dish cards (CSS, `motion-safe` only).
- `tests/unit/dish-photos.test.ts`: every photo maps to a real sample dish, exists on disk and is credited to
  Unsplash or Pexels; stock photos are never returned for non-sample kitchens.

#### Verified (2026-12-09, local)
- `npm run verify` ✔ — 239 tests / 20 files, lint 0, contrast ✔ · `npm run build` ✔.
- Screenshots of /discover, a dish page and a kitchen page reviewed (photos, credits, 3D layer placement).
- E2E: full run (port 3100) 184 passed / 10 skipped by design / 1 failed — the dish page's kitchen-link click missed under 4 parallel workers (late web-font load re-wraps the word-split headline and moves the link). The test now waits for fonts + layout first (same rule as the homepage tests); rerun of `marketplace.spec.ts` + `customers.spec.ts` with **no retries**: 63/63 passed. About 11 tests in the full run passed only on retry (timing flakiness, also seen before this change).

### Phase 2 · Milestone 3 — saved items & address book (2026-12-09, committed locally as `a3d1cd6`)

Owner decisions (2026-12-09): save dishes **and** kitchens · build the address book now · seeded BD district
list · optional phone per address, visible only to the customer.

#### Added
- Migration `20261209000010_customers.sql` (**not applied to the hosted project**): BD divisions/districts
  reference data (8/64, en + bn), `favorites`, `customer_addresses`, `set_favorite`, `my_favorites`,
  `my_saved_kitchens`, `private.is_business_public`. Owner-only RLS, explicit and column-level grants, limits
  (500 saved items, 10 addresses) and default-address rules enforced in the database.
- Save toggles (heart) on dish and kitchen cards for signed-in customers, and on dish/kitchen pages ("Sign in to
  save" link for signed-out visitors). Forms post to Server Actions (work without JavaScript).
- `/app/saved`, `/app/addresses` (+ `new`, `[id]` edit) and links from `/app`; shared `AccountShell`.
- `customers` message namespace (en + bn); DB, unit and signed-out E2E tests; `docs/DATABASE.md` section for 0010.

#### Verified (2026-12-09, local)
- `npm run verify` ✔ — 213 tests / 19 files, lint 0 problems, contrast ✔ · `npm run build` ✔ — 27 routes.
- E2E (port 3100, fresh build): 184 passed / 10 skipped by design / 1 failed — the axe scan of `/` timed out
  (30 s) under 4 parallel workers; the homepage is unchanged by this milestone. Rerun of `a11y.spec.ts` +
  `customers.spec.ts`: 51/51 passed. Several marketplace tests passed only on retry (flaky timing).
- An earlier run that day was invalid: Playwright reused an unrelated server already listening on port 3000
  (not started by this session, left running) that served an older build.
- **Not verified (automated):** signed-in saving / address flows against the live project (needs test users).
- Later the same day: the owner applied `0010` live; a read-only check found 64 districts and the three functions
  (anon refused, `42501`); the owner's manual save test works. Added server-side DB error logging to the customer
  actions after one unexplained generic error.

The 2026-12-06 and 2026-12-08 entries below were committed locally on 2026-12-09 as `cc6539f`
(parent `1bdbf33`). Nothing has been pushed; no git remote is configured.

### Docs — sync with the local Milestone 2 checkpoint (2026-12-09)

#### Changed
- Recorded the owner-approved local git checkpoint `cc6539f28bb3e0ffec89a62179bd4a82b617b6c0` (`main`,
  2026-12-09; 13 files; staged diff reviewed, `git diff --cached --check` clean, no secrets; not pushed) in TASKS.md
  and KNOWN_LIMITATIONS.md, and removed the statements that this work was uncommitted / awaiting a checkpoint.
- Unchanged: live `0009` status remains **inferred** from read-only checks, not confirmed in
  `supabase_migrations.schema_migrations`; `db:seed` and `db:verify-live` remain unapproved.

### Phase 2 · Milestone 2 — E2E 404 fixes & project audit (2026-12-08)

The three E2E failures recorded on 2026-12-06 (below) are resolved. That entry is kept as the historical record;
its E2E result and its `business_closures.reason` finding are superseded by this entry.

#### Fixed (verified 2026-12-08)
- **Unknown `/food/[slug]` returned HTTP 200 instead of 404.** `food/[slug]/loading.tsx` wrapped the page in a
  Suspense boundary, so streaming started (status 200) before `notFound()` ran. Removed it; the "more from this
  kitchen" row now streams in its own in-page `<Suspense>` after the dish lookup (code change made 2026-12-06,
  first verified today).
- **Unknown `/chefs/[slug]` returned HTTP 200 instead of 404.** Same cause, plus the **parent**
  `chefs/loading.tsx` (the directory skeleton) also wrapped `[slug]`. Removed `[slug]/loading.tsx` (the menu
  streams in an in-page `<Suspense>`) and moved the directory's `page.tsx` + `loading.tsx` unchanged into the
  route group `src/app/(marketing)/chefs/(directory)/` (Next.js documented pattern for scoping a loading UI to
  one route). URLs unchanged; `/chefs` keeps its skeleton.
- **`dal` search E2E expectation** updated to include `Bhuna Khichuri`. The search was not changed: dish
  descriptions are in the search vector by design (weight C) and that dish's description mentions "moong dal".

#### Changed
- TASKS.md: accurate description of `search_dishes` (names + descriptions; kitchen city only in the /chefs
  directory search), current gate, and Phase 2 scope overview split into done vs remaining.

#### Verification (actually executed, 2026-12-08)
- `npm run verify`: typecheck ✔ · lint ✔ (0 problems) · Vitest 17 files / 174 tests ✔ · contrast 40/40 ✔
- `npm run build`: ✔ (24 routes)
- `npx playwright test` (desktop, mobile, reduced-motion; read-only against the live synthetic catalogue):
  **167 passed, 10 skipped, 0 failed**. All 10 skips are by design (mobile-only / desktop-only / reduced-motion-only tests).
- Live Supabase, **read-only** with the publishable key: `businesses.owner_id`, `preorder_rules.max_per_day` and
  `business_closures.reason` all return `42501`; `discover.featured_dishes` is still `[]`. This **suggests** the
  security-reviewed `0009` is live, but it is **not confirmed** in `supabase_migrations.schema_migrations`
  (not checked: needs the owner or the service key).
- **Not run** (owner approval pending): `db:seed`, `db:verify-live`, `e2e:live-auth`, migrations.

#### Notes
- A stale generated `.next/dev/types/validator.ts` (left by an earlier `next dev` session) referenced the
  moved `chefs/page.tsx` and broke `tsc`; that gitignored folder was deleted and is regenerated by `next dev`.
- Full read-only project audit performed; findings recorded in KNOWN_LIMITATIONS.md.

#### Accessibility (2026-12-08, follow-up from the pre-commit review)
- **Screen-reader loading announcements for the streamed sections.** `MenuSkeleton` (`/chefs/[slug]`, menu) and
  `MoreSkeleton` (`/food/[slug]`, "more from this kitchen") had `aria-busy` but, unlike `GridSkeleton`, no announced
  loading text. Both now render `<p role="status" class="sr-only">` with the existing `common.loading` string
  ("Loading…" / "লোড হচ্ছে…"), passed in as a `label` prop by the page. No visual change: same classes; the
  status line is visually hidden, and in `MenuSkeleton` it sits outside the grid so it never takes a grid cell.
- Documented in KNOWN_LIMITATIONS.md: streamed sections keep HTTP 200 if their query fails (unknown slugs still 404).

#### Verification of the accessibility change (actually executed, 2026-12-08)
- `npm run verify`: typecheck ✔ · lint ✔ (0 problems) · Vitest 17 files / 174 tests ✔ · contrast 40/40 ✔
- `npm run build`: ✔ (24/24 routes)
- `npx playwright test`: **167 passed, 10 skipped (by design), 0 failed** — incl. axe WCAG 2.2 AA on
  `/chefs/ruma-kitchen` and `/food/mutton-kacchi-biryani` (no serious/critical violations) in all 3 projects.
- Streamed HTML from the production server: both pages send the announcement inside the `aria-busy` fallback, in
  English and Bengali; unknown `/chefs/*` and `/food/*` slugs still return 404. (axe scans the settled page, so
  this direct check is what confirms the fallback content.)

### Phase 2 · Milestone 2 — homepage DB cuisines & live/E2E verification (2026-12-06)

#### Added
- `listCuisines()` in `src/server/catalog/queries.ts` and DB-driven `CollectionsSection` (`src/components/marketing/collections-section.tsx`) with deterministic fallback to `COLLECTIONS` when unconfigured (Decision D); `SAMPLE_CHEFS` preserved.
- Incremental migration bundle generated at `supabase/combined/apply.sql` (`--from 20261204000009`).

#### Verification (actually executed)
- `npm run verify`: typecheck ✔ · lint ✔ · Vitest 17 files / 174 tests ✔ · contrast 40/40 ✔
- `npm run build`: ✔ (24/24 routes)
- Live Supabase read-only check: `discover_facets` OK (25 dishes, 6 kitchens, 4 active cuisines), `cuisines` 9 rows, `businesses.owner_id` blocked (`42501`), **but `business_closures.reason` is still exposed** (pre-review `0009` is live) and `discover.featured_dishes` is `[]` (`db:seed` not yet re-run).
- `npm run test:e2e`: 177 tests — **158 passed, 10 skipped, 9 failed** (3 cases in `tests/e2e/marketplace.spec.ts` × 3 projects: `dal` search also matches `Bhuna Khichuri`; `/chefs/[slug]` & `/food/[slug]` `loading.tsx` streaming returns HTTP 200 before `notFound()`).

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
