# Operations guide (owner)

Short, practical steps for running KhaiKhai AI. Nothing here runs automatically.

## 1. Apply database migrations
Migrations go live only when you run them in the Supabase SQL Editor.

1. `npm run db:combine -- --from 20261215000025` → writes `supabase/combined/apply.sql` (0025 … 0027).
2. Supabase Dashboard → SQL Editor → paste the file → Run.
3. Tell the developer, so the docs can be marked "live" after a read-only check.

## 2. Sample data and demo accounts (optional)
- `npm run db:seed` — fictional sample kitchens (flagged `is_demo`, labelled "Sample"). `--remove` deletes them.
- Put `DEMO_PASSWORD=<at least 12 characters>` in `.env.local` (and in the deployed environment).
- `npm run db:demo` — creates the demo customer and the demo chef (manages the sample kitchen "ruma-kitchen").
- `npm run db:demo -- --reset` — clears the demo accounts' own orders, carts, chats, notifications, tokens.
- `/demo` then offers one-click sign-in. Set `NEXT_PUBLIC_DEMO_MODE=false` to hide it.

All three scripts use `SUPABASE_SECRET_KEY` from `.env.local` and write an audit entry.

## 3. Daily housekeeping (automation)
`/app/admin` → Housekeeping → **Run now** (super admin) runs `public.run_automation()` once.
To run it every day, enable the **pg_cron** extension (Dashboard → Integrations → Cron) and run:

```sql
select cron.schedule('khaikhai-automation', '15 21 * * *', $$select public.run_automation()$$); -- 03:15 Dhaka
```

Remove it with `select cron.unschedule('khaikhai-automation');`. The jobs are safe to run twice.

## 4. Making someone an admin
Roles are changed on `/app/admin/users` by a super admin (audited). The very first super admin has to be set in the
SQL Editor (the account must already exist — sign up on the site first):

```sql
insert into public.user_roles (user_id, role)
select id, 'super_admin' from auth.users where email = 'you@example.com'
on conflict do nothing;
```

Then sign out and sign in again. Check: `select u.email, r.role from public.user_roles r join auth.users u on u.id = r.user_id;`

## 4b. Editing site text (CMS)
`/app/admin/content` (platform admin or super admin): search any text, edit English and Bengali, Save. It is live within
about 30 seconds — no code change or deploy. "Back to default" removes the edit. Keep words in {braces} unchanged.
Who can do what: **super admin** = everything (roles, commission/settings, housekeeping, content, moderation);
**platform admin** = content, kitchen moderation, disputes, compliance review, users (view), reports, audit log.

## 4c. Site photos (CMS) and analytics
`/app/admin/images` (platform admin or super admin): each photo slot shows the current picture; choose a JPEG / PNG /
WebP (≤ 5 MB) and **Upload and replace**, or **Back to default**. Live within about 30 seconds. Use photos you own or
have a licence for; our own photos show chicken, mutton, fish or vegetarian dishes (content policy). Needs migration `0029`.
`/app/admin/analytics` (admin.reports.view): orders and sign-ups per day, monthly sales per currency, CSV downloads.

## 5. MCP (connecting other AI tools)
Users create a personal access token on `/app/ai-assistant/connect` and point their MCP client at
`https://<your-site>/api/mcp` with `Authorization: Bearer kk_mcp_…`. Tools are read-only. Revoke a token on the same page.

## 6. Keys to rotate before launch
- The Gemini API key that was shared in chat (Google AI Studio → create a new key → update `GEMINI_API_KEY`).
- The Supabase secret key, if it has ever been shared (Project Settings → API).

## 7. Things that are not connected yet
Email / SMS sending, real payments and payouts, delivery tracking, social publishing. The UI labels these
"Simulated" or says they are not available.
