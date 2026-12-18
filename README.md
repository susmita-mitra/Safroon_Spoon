# Saffron Spoon (স্যাফরন স্পুন)

_Formerly KhaiKhai AI (renamed 2026-12-18). Internal identifiers — repo, folder, cookie `KHAIKHAI_LOCALE`, CSS `kk-` classes, demo emails — keep the old name on purpose._

**খেতে ভালোবাসি!** — *A Taste of Home, Everywhere.*

An AI-native marketplace and business operating system for home chefs, small caterers and the
customers who love their food — built for Bangladesh and international markets.

> **Status:** Phase 1 complete; Phase 2 (Milestones 1–2) in progress. See [TASKS.md](TASKS.md) for progress and
> [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for what is not built yet.

## Quick start

```bash
npm install
cp .env.example .env.local     # all values optional for the foundation
npm run dev                    # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run verify` | typecheck + lint + unit tests + WCAG contrast check |
| `npm run build` / `npm start` | production build / serve |
| `npm run test:e2e` | Playwright (desktop, mobile, reduced-motion); run after `npm run build` |
| `npm run db:types` | generate Supabase TypeScript types |
| `npm run cf:preview` / `cf:deploy` | OpenNext → Cloudflare Workers |

Requirements: Node ≥ 22.12, npm 10. Supabase (free tier) for persistence; Gemini key optional.

## Documentation
- [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) — full product specification (verbatim)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — phased strategy and exit criteria
- [ARCHITECTURE.md](ARCHITECTURE.md) — system design, ADRs, data model, security, AI
- [CLAUDE.md](CLAUDE.md) — engineering rules for contributors and coding agents
- [CHANGELOG.md](CHANGELOG.md)
