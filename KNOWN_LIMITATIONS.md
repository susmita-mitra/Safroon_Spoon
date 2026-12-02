# Known Limitations

Honest list of what is missing, simulated, or constrained. Updated at every phase end.
Last updated: 2026-12-02 (Phase 1 — foundation & visual identity).

## Product scope (current state)
- Built: brand, cinematic homepage, auth (register/login/reset/onboarding), roles & tenancy schema, audit log.
- **Not built yet:** marketplace (discover, storefronts, cart, orders), dashboards, catering, pricing, compliance,
  AI, admin, demos, competition docs routes. Their nav targets show an honest "being built" placeholder.
- Homepage chef cards are **labelled sample profiles**; the reviews area is an empty state (no fake testimonials).
- **No food photography yet**: needs licensed images (official Unsplash API key or owner-supplied). Original
  illustration + 3D are used meanwhile.

## Infrastructure blockers
- Migrations 0001–0005 applied to the hosted project via the SQL Editor (no CLI link); future migrations
  are applied the same way (`npm run db:combine -- --from <version>`). Live checks pass.
- **Real email delivery is unverified.** Automated tests use admin-generated one-time tokens (no email sent).
  Supabase's default SMTP only delivers to project team members and is heavily rate-limited; real users need
  custom SMTP before launch.
- **Email templates use Supabase defaults (PKCE link).** PKCE confirmation only works in the same browser that
  signed up; opening the email on another device fails. Recommended: set the Confirm-signup and Reset-password
  templates to our token_hash link (`{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=…&next=…`),
  which the callback already supports and the live journey verified.
- Production redirect URL must be added to Supabase Auth when deployed (localhost is configured).
- Supabase's built-in email sender is heavily rate-limited on the free tier; real sign-up volume needs custom SMTP.
- **The Supabase secret key was shared in chat** — rotate it after Phase 1 (Settings → API Keys).
- Docker absent → no local Supabase; SQL/RLS verified on PGlite (ADR-011), which shims Supabase roles/auth only.
- **No Gemini API key.** All AI features will be built with deterministic fallbacks; Gemini paths
  can only be verified once a key is provided.
- **Cloudflare deployment not attempted.** No Cloudflare account/credentials configured. OpenNext
  officially targets Linux/macOS; on Windows the `cf:*` scripts may need WSL or CI.
- **No git remote / GitHub repository** yet.

## Architectural trade-offs (see ARCHITECTURE.md ADRs)
- ADR-001: Next.js Cache Components disabled → no Partial Prerendering; pages using cookies
  (locale) render dynamically on each request.
- ADR-002: no `proxy.ts` → Supabase session refresh only happens where cookies are writable
  (Server Actions / Route Handlers); Server Components read but cannot refresh sessions.
- ADR-003: locale is cookie-based, not in the URL → no per-locale URLs / hreflang for SEO.

## Simulated by design (will remain labelled)
- Payments (bKash / Nagad / generic provider are adapter interfaces only), payouts, courier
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
- **Dish images are illustrations.** No image storage yet (uploads arrive with the Phase 3 menu editor); dish pages
  say "Illustrated preview — photos coming soon".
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
- Auth session refresh happens only in Server Actions / Route Handlers (no proxy.ts, ADR-002).

## Verification gaps
- axe covers 7 key pages; manual screen-reader (NVDA/VoiceOver) review not yet done.
- No Lighthouse / Core Web Vitals measurements yet.
- Free-tier limits (Supabase, Gemini, Cloudflare Workers) have not been re-verified; must be checked
  against provider docs immediately before deployment.
- `GEMINI_MODEL` default (`gemini-flash-latest`) must be confirmed against current Google AI Studio
  model list in Phase 4.
