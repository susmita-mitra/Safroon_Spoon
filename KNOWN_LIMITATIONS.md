# Known Limitations

Honest list of what is missing, simulated, or constrained. Updated at every phase end.
Last updated: 2026-12-02 (Phase 0 — foundation).

## Product scope (current state)
- Only the foundation exists. **No marketplace, ordering, catering, dashboards, AI, admin, demo or
  documentation routes are implemented yet.** `/` is a temporary foundation page.
- No brand logo/icon assets yet (favicon is the Next.js default) — Phase 1.

## Infrastructure blockers
- **No Supabase project connected.** Docker is not installed on the dev machine, so the local
  Supabase stack (`supabase start`) cannot run. Database work in Phase 1 needs a free hosted Supabase
  project (URL + publishable key + secret key) supplied by the project owner.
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

## Verification gaps
- No automated accessibility scan yet (axe planned in Phase 1).
- No Lighthouse / Core Web Vitals measurements yet.
- Free-tier limits (Supabase, Gemini, Cloudflare Workers) have not been re-verified; must be checked
  against provider docs immediately before deployment.
- `GEMINI_MODEL` default (`gemini-flash-latest`) must be confirmed against current Google AI Studio
  model list in Phase 4.
