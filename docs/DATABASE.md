# Database guide

## Layout
- `supabase/migrations/<timestamp>_<name>.sql` — ordered, forward-only migrations (source of truth).
- `tests/db/` — PGlite (Postgres-in-WASM) harness + RLS/security tests. Runs in `npm test`, no Docker.
- `scripts/build-combined-migration.mjs` → `supabase/combined/apply.sql` (gitignored) for the SQL Editor.
- `scripts/verify-live-db.mjs` — end-to-end checks against the hosted project.

## Applying migrations to the hosted project

**Option A — SQL Editor (no CLI credentials needed)**
1. `npm run db:combine` (optionally `-- --from 20261202000005` to include only newer migrations)
2. Supabase Dashboard → SQL Editor → paste `supabase/combined/apply.sql` → Run.
   It runs in one transaction and records versions in `supabase_migrations.schema_migrations`,
   so the Supabase CLI later treats them as applied.
3. `npm run db:verify-live` — creates two throwaway confirmed users, verifies RLS, onboarding,
   tenant isolation and the audit chain through the real API, then deletes them.

**Option B — CLI**: `npx supabase db push --db-url "<connection string>"`.

## Security model in SQL (summary)
- RLS is enabled on every table; API roles get **no** direct INSERT/DELETE on identity, roles,
  businesses or audit tables. Writes go through `SECURITY DEFINER` functions that validate the
  caller (`auth.uid()`), pin `search_path = ''`, and write audit entries.
- Column-level `GRANT UPDATE (...)` limits what owners may edit (e.g. not `status`, `is_demo`).
- Authorization **denials** inside functions are audited and returned as `{ok:false}` rather than
  raised: raising would roll back the transaction and discard the denial's audit row (ADR-010).
- `audit_logs` is append-only (trigger blocks UPDATE/DELETE/TRUNCATE for every role) and
  hash-chained; `verify_audit_chain()` returns the first tampered row id or `null`.
- Bootstrapping the first `super_admin` is deliberately impossible from the app. Do it once in the
  SQL Editor: `insert into public.user_roles (user_id, role) values ('<uuid>', 'super_admin');`

## Tables (Phase 1)
| Table | Purpose |
|---|---|
| `profiles` | Private per-user profile (1:1 `auth.users`) |
| `user_roles` | Role assignments (customer baseline on signup) |
| `role_permissions` | DB mirror of `src/lib/auth/roles.ts` (drift test) |
| `businesses` | Tenant root for chefs & caterers (ADR-009) |
| `chef_businesses` / `caterer_businesses` | 1:1 kind-specific details |
| `business_members` | Owner/staff membership → tenant isolation |
| `audit_logs` | Append-only, hash-chained audit trail |
| `platform_settings` | Configurable regions, fees, flags (public/private) |

## Customers (0010 · Phase 2 Milestone 3)
| Object | Purpose / rules |
|---|---|
| `bd_divisions` / `bd_districts` | Reference data: the 8 divisions and 64 districts of Bangladesh (en + bn). Public read; writable by `service_role` only. |
| `favorites` | A customer's saved dishes **and** kitchens (exactly one target per row). Owner-only RLS for select/delete; insert needs `favorites.manage` and a **public** target; no UPDATE. Max 500 per user (trigger). Kitchens cannot see who saved them. |
| `customer_addresses` | Owner-only address book (optional E.164 `phone`, visible only to the owner). BD addresses require a district (composite FK to `bd_districts`); others require a city. Max 10; exactly one default (first address becomes default, a new default replaces the old, deleting the default promotes the newest). Column grants exclude `id`, `user_id`, timestamps. |
| `set_favorite(kind, slug, saved)` | SECURITY INVOKER save/unsave by public slug; returns `saved` / `removed` / `not_found` / `limit` / `forbidden`. |
| `my_favorites()` / `my_saved_kitchens()` | SECURITY INVOKER reads of the caller's own saved, still-public items. |
| `private.is_business_public(uuid)` | SECURITY DEFINER helper (active, not deleted). |

No audit rows are written for these: they are a customer's own low-risk preferences, not consequential actions.
Orders (Milestone 4) must **snapshot** the chosen address onto the order rather than give kitchens access to this table.

## Orders (0011 · Phase 2 Milestone 4)
| Object | Purpose / rules |
|---|---|
| `chef_businesses.delivery_fee_minor` | Flat delivery charge per kitchen (minor units). Public read. |
| `carts` / `cart_items` | One cart per customer, one kitchen per cart, ≤ 30 lines, quantity 1–99. Owner-only read; writes only via `cart_add` / `cart_set_quantity` / `cart_clear` (SECURITY DEFINER, `orders.place`). |
| `orders` | Snapshot of what was ordered: prices, totals (`total = subtotal + delivery fee`, CHECK), delivery address JSON (phone only if shared), payment method/status, idempotency key (unique per customer). Readable by the customer and members of the kitchen. No direct writes. |
| `order_items` / `order_status_history` / `payment_records` | Line snapshots (+ the stock row taken); every status change with actor; payment events — online methods must be `is_simulated` (CHECK). |
| `place_order(...)` | Atomic checkout: re-validates every dish with `fulfilment_problem` at the chosen time, serialises per customer and per kitchen-day (advisory locks), takes stock, writes the order + audit row, clears the cart. Returns `{ok, order_number}` or `{ok:false, error[, item]}`. |
| `checkout_slots(limit)` | Valid times for the whole cart (30-minute grid, 14 days). |
| `update_order_status` / `cancel_my_order` | Kitchen transitions (member + `orders.fulfil_own`; non-members get `not_found`); customer cancels only while pending. Both restore stock and record simulated refunds. |

## Address pin (0012) · Reviews, refunds, reorder (0013) — Phase 2 Milestone 5
| Object | Purpose / rules |
|---|---|
| `customer_addresses.latitude/longitude` | Optional WGS84 pin (both or neither, range-checked); owner-only; copied into `orders.delivery_address` by `place_order`. |
| `reviews` | One per completed order (`order_id` unique). Anon may read only `id, business_id, rating, body, reviewer_name, reply, replied_at, created_at` of visible reviews of public kitchens. Written only by `submit_review` (`reviews.write_verified`) and `reply_to_review` (kitchen member, once). |
| `kitchen_rating(slug)` | Average (1 decimal) and count of visible reviews. |
| `refund_requests` | One per order, within 48 h of completion (`request_refund`); `decide_refund` by a kitchen member records a refund payment row (simulated for online methods). Visible to the customer and the kitchen. |
| `reorder(order_id)` | Replaces the caller's cart with the order's still-available variants at current prices. |

## Event catering (0016 · Phase 3 Milestone 3) — live since 2026-12-10
Owner decisions: any kitchen opts in (home chefs gain `catering.*` permissions); simulated deposit % per quote; packages.
| Object | Purpose / rules |
|---|---|
| `catering_profiles` | Per-kitchen opt-in (`accepts_catering`, off by default), guest range, notice days, event types, note. Public when opted in and the kitchen is active. Written only by `save_catering_profile` (`business.manage_own`). |
| `catering_packages` | Per-person sets (integer minor units, kitchen currency). Public when published; soft delete. `save_catering_package` / `set_catering_package_published` / `delete_catering_package` (`catering.packages.manage_own`). |
| `catering_inquiries` | The request and its single lifecycle status: `inquiry → review → quote_sent ⇄ negotiation → accepted → confirmed → in_preparation → completed` (+ `declined`, `cancelled`). Customer + kitchen members only. `submit_catering_inquiry` checks opt-in, guest range, notice in the kitchen's time zone, ≤ 1 year ahead, package ownership, not your own kitchen, ≤ 10 open requests. |
| `catering_quotes` / `catering_quote_items` | Versioned itemised quotes; one live (`sent`/`accepted`) per inquiry (partial unique index). `send_catering_quote` computes every line, subtotal, discount, total and deposit (half-up %) in SQL; CHECKs pin `line = qty × unit`, `total = subtotal − discount`, `deposit ≤ total`. |
| `catering_messages` | Negotiation thread (customer / kitchen / system codes). A customer reply to a sent quote moves the status to `negotiation`. |
| `catering_payments` | Deposit/balance rows: `simulated_online` (written by `accept_catering_quote`, `is_simulated` CHECK) or `cash` (recorded by the kitchen via `record_catering_payment`, capped at the balance). |
| `catering_bookings` | Written only by `confirm_catering_booking` after the customer accepted — a quote is never a booking by itself. |
| `advance_catering_booking` / `cancel_catering_inquiry` / `decline_catering_inquiry` / `mark_catering_inquiry_reviewing` / `post_catering_message` | Lifecycle moves; all audited (`catering.*` actions), denials return `{ok:false}`. |

## Pricing calculator (0017 · Phase 3 Milestone 4) — live since 2026-12-15
| Object | Purpose / rules |
|---|---|
| `pricing_calculations` | Saved workings per kitchen: normalised `inputs` jsonb + computed result columns (integer minor units, kitchen currency), optional linked dish/variant, `applied_at`/`applied_price_minor`. Members read; no direct writes. |
| `private.pricing_compute(jsonb)` | Validates and computes (half-up): lines, ingredients, total, per portion, suggested = per portion ÷ (1 − margin), profit, margin bp. Mirrors `src/lib/pricing.ts` (cross-checked by tests). |
| `save_pricing_calculation` / `delete_pricing_calculation` | `pricing.use` + membership; linked dish must be the kitchen's own. Audited. |
| `apply_pricing_suggestion(calc, variant, expected)` | Only explicit apply path. Needs `menu.manage_own`; `expected` must equal the saved suggestion (`stale` otherwise); same currency; audit records old/new price. |

## Compliance centre (0018 · Phase 3 Milestone 4) — live since 2026-12-15
| Object | Purpose / rules |
|---|---|
| `compliance_requirements` | Researched guidance (title/description en+bn, applies_to, needs_document, https source, checked date, confidence). Anyone reads active entries; reviewers see all and edit via `save_compliance_requirement`. |
| `compliance_records` | One per kitchen × requirement; statuses `not_started, information_required, submitted, under_review, approved, needs_attention` (`expired` derived from `expires_on`). Members + reviewers read. Kitchens write via `submit_compliance_record` (document path must be in their own folder); reviewers via `review_compliance_record` (fixed transitions, note required for problems). |
| `compliance_status_history` | Every status change with side (kitchen/reviewer), note, actor. |
| `compliance_document_path(record)` | Audited lookup for members/reviewers; the app turns it into a 60 s signed URL. Bucket `compliance-docs` is private (5 MB, PDF/images; member insert/delete, member or reviewer read). |
| `temperature_units` / `temperature_logs` | Kitchen-set safe ranges; each log stores the range and `in_range` at log time. `save_temperature_unit`, `log_temperature`. |
| `hygiene_checks` | One checklist per kitchen-local day (fixed item keys, CHECK-enforced). `save_hygiene_check`. |
