-- =====================================================================
-- KhaiKhai AI · 0001 foundation: schemas, enums, shared helpers
-- =====================================================================
-- Conventions (ARCHITECTURE.md §5.1):
--   * uuid PKs, timestamptz created_at/updated_at, set_updated_at trigger
--   * money = bigint *_minor + char(3) currency
--   * `private` schema holds SECURITY DEFINER helpers; it is NOT exposed by
--     PostgREST, so these functions can only be reached through policies or
--     the vetted public RPCs that wrap them.
--   * Every SECURITY DEFINER function pins `search_path = ''` and fully
--     qualifies names (prevents search-path hijacking).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

do $$ begin
  create type public.app_role as enum ('customer', 'home_chef', 'caterer', 'platform_admin', 'super_admin');
exception when duplicate_object then null; end $$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- URL-safe slug from free text (latin letters/digits; other scripts fall back to the suffix).
create or replace function private.slugify(input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', '-', 'g'));
$$;
