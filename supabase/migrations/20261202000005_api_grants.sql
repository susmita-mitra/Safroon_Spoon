-- =====================================================================
-- KhaiKhai AI · 0005 explicit API grants (least privilege)
-- =====================================================================
-- Newer Supabase projects do NOT auto-grant table privileges on `public` to
-- anon / authenticated / service_role. Earlier migrations relied on those
-- defaults, so the Data API returned 42501 for every table. From here on,
-- EVERY migration that creates a table must grant privileges explicitly.
--
-- Grants are the first gate; RLS policies remain the row-level gate.
-- Column-level UPDATE grants from 0002/0004 (profiles, businesses) still apply.

grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------- service_role
-- Trusted server paths only (seed, demo reset, automation, cleanup).
-- audit_logs: read-only here; inserts go through private.write_audit and the
-- immutability trigger blocks UPDATE/DELETE for every role regardless.
grant select, insert, update, delete on
  public.profiles, public.user_roles, public.role_permissions,
  public.businesses, public.chef_businesses, public.caterer_businesses, public.business_members,
  public.platform_settings
to service_role;
grant select on public.audit_logs to service_role;

-- ---------------------------------------------------------------- authenticated
grant select on public.profiles to authenticated;                -- RLS: own row / admins
grant select on public.user_roles to authenticated;              -- RLS: own rows / admins
grant select on public.role_permissions to authenticated;        -- reference data
grant select on public.businesses to authenticated;              -- RLS: active, member, admin
grant select, update on public.chef_businesses to authenticated; -- RLS: owner-only update
grant select, update on public.caterer_businesses to authenticated;
grant select on public.business_members to authenticated;        -- RLS: own / owner / admin
grant select on public.audit_logs to authenticated;              -- RLS: admin.audit.view only
grant select, update on public.platform_settings to authenticated; -- RLS: public / admin read, super-admin update

-- ---------------------------------------------------------------- anon (signed-out visitors)
grant select on public.businesses to anon;                       -- RLS: active storefronts only
grant select on public.chef_businesses to anon;
grant select on public.caterer_businesses to anon;
grant select on public.platform_settings to anon;                -- RLS: is_public only

-- Defence in depth: these API roles must never write directly.
revoke insert, delete, truncate on public.chef_businesses, public.caterer_businesses from authenticated;
revoke insert, delete, truncate on public.platform_settings from authenticated;
