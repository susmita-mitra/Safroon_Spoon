-- =====================================================================
-- KhaiKhai AI · 0004 businesses (tenants), membership, onboarding, roles
-- =====================================================================
-- ADR-009: one `businesses` table is the tenant root (every tenant-owned row
-- in later phases carries business_id → businesses.id, a real FK usable by
-- RLS). `chef_businesses` / `caterer_businesses` are 1:1 detail tables.

do $$ begin
  create type public.business_kind as enum ('home_chef', 'caterer');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.business_status as enum ('draft', 'pending_review', 'active', 'suspended', 'closed');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.member_role as enum ('owner', 'staff');
exception when duplicate_object then null; end $$;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  kind public.business_kind not null,
  owner_id uuid not null references public.profiles (id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(name) between 2 and 100),
  tagline text check (char_length(tagline) <= 160),
  description text check (char_length(description) <= 4000),
  story text check (char_length(story) <= 8000),
  city text check (char_length(city) <= 80),
  country_code char(2) not null default 'BD' check (country_code ~ '^[A-Z]{2}$'),
  currency char(3) not null default 'BDT' check (currency ~ '^[A-Z]{3}$'),
  time_zone text not null default 'Asia/Dhaka',
  status public.business_status not null default 'draft',
  accepting_orders boolean not null default false,
  temporarily_closed boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index businesses_slug_key on public.businesses (lower(slug));
create index businesses_owner_idx on public.businesses (owner_id);
create index businesses_public_idx on public.businesses (kind, status) where deleted_at is null;
create trigger businesses_updated_at before update on public.businesses
  for each row execute function private.set_updated_at();

create table public.chef_businesses (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  cuisine_tags text[] not null default '{}',
  offers_pickup boolean not null default true,
  offers_delivery boolean not null default false,
  daily_order_limit integer check (daily_order_limit is null or daily_order_limit > 0),
  default_lead_time_minutes integer not null default 120 check (default_lead_time_minutes >= 0),
  updated_at timestamptz not null default now()
);
create trigger chef_businesses_updated_at before update on public.chef_businesses
  for each row execute function private.set_updated_at();

create table public.caterer_businesses (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  cuisine_tags text[] not null default '{}',
  event_types text[] not null default '{}',
  min_guests integer check (min_guests is null or min_guests > 0),
  max_guests integer check (max_guests is null or max_guests > 0),
  service_radius_km integer check (service_radius_km is null or service_radius_km > 0),
  updated_at timestamptz not null default now(),
  check (min_guests is null or max_guests is null or min_guests <= max_guests)
);
create trigger caterer_businesses_updated_at before update on public.caterer_businesses
  for each row execute function private.set_updated_at();

create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role public.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_idx on public.business_members (user_id);

-- ---------------------------------------------------------------------
-- Tenant helper: is the caller a member (optionally owner) of a business?
-- ---------------------------------------------------------------------
create or replace function private.is_business_member(p_business_id uuid, p_owner_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = (select auth.uid())
      and (not p_owner_only or bm.member_role = 'owner')
  );
$$;
grant execute on function private.is_business_member(uuid, boolean) to authenticated, anon;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.chef_businesses enable row level security;
alter table public.caterer_businesses enable row level security;
alter table public.business_members enable row level security;

-- Anyone (incl. signed-out visitors) may see ACTIVE businesses: storefronts are public.
create policy businesses_public_read on public.businesses
  for select to anon, authenticated using (status = 'active' and deleted_at is null);
create policy businesses_member_read on public.businesses
  for select to authenticated using ((select private.is_business_member(id)));
create policy businesses_admin_read on public.businesses
  for select to authenticated using ((select private.has_permission('admin.listings.moderate')));
create policy businesses_owner_update on public.businesses
  for update to authenticated
  using ((select private.is_business_member(id, true)))
  with check ((select private.is_business_member(id, true)));

-- Owners edit presentation & operating flags only; status/kind/owner/is_demo
-- change through moderation functions (Phase 5).
revoke insert, delete, update on public.businesses from authenticated, anon;
grant update (name, tagline, description, story, city, country_code, currency, time_zone,
  accepting_orders, temporarily_closed) on public.businesses to authenticated;

create policy chef_details_read on public.chef_businesses
  for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));  -- inherits businesses RLS
create policy chef_details_owner_update on public.chef_businesses
  for update to authenticated
  using ((select private.is_business_member(business_id, true)))
  with check ((select private.is_business_member(business_id, true)));
revoke insert, delete on public.chef_businesses from authenticated, anon;

create policy caterer_details_read on public.caterer_businesses
  for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));
create policy caterer_details_owner_update on public.caterer_businesses
  for update to authenticated
  using ((select private.is_business_member(business_id, true)))
  with check ((select private.is_business_member(business_id, true)));
revoke insert, delete on public.caterer_businesses from authenticated, anon;

create policy members_read_own on public.business_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy members_read_same_business on public.business_members
  for select to authenticated using ((select private.is_business_member(business_id, true)));
create policy members_admin_read on public.business_members
  for select to authenticated using ((select private.has_permission('admin.users.manage')));
revoke insert, update, delete on public.business_members from authenticated, anon;

-- ---------------------------------------------------------------------
-- Onboarding (self-service). Only customer / home_chef / caterer can be
-- self-assigned — admin roles are impossible to obtain here.
-- ---------------------------------------------------------------------
create or replace function public.complete_onboarding(
  p_role public.app_role,
  p_display_name text,
  p_business_name text default null,
  p_city text default null,
  p_country_code text default 'BD'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_business_id uuid;
  v_slug text;
  v_currency char(3);
  v_tz text;
  v_country char(2) := upper(coalesce(nullif(trim(p_country_code), ''), 'BD'));
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_role not in ('customer', 'home_chef', 'caterer') then
    perform private.write_audit('onboarding.role_rejected', 'denied', 'user', v_uid::text,
      jsonb_build_object('requested_role', p_role));
    return jsonb_build_object('ok', false, 'error', 'role_not_allowed');
  end if;
  if char_length(trim(coalesce(p_display_name, ''))) not between 2 and 80 then
    raise exception 'display name must be 2-80 characters' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid country code' using errcode = '22023';
  end if;

  -- Region defaults come from configuration data (platform_settings.regions.catalog), not code.
  select (s.value -> v_country ->> 'currency'), (s.value -> v_country ->> 'time_zone')
    into v_currency, v_tz
    from public.platform_settings s
   where s.key = 'regions.catalog';
  if v_currency is null or v_tz is null then
    raise exception 'country % is not enabled', v_country using errcode = '22023';
  end if;

  update public.profiles
     set display_name = trim(p_display_name),
         city = nullif(trim(coalesce(p_city, '')), ''),
         country_code = v_country,
         default_currency = v_currency,
         time_zone = v_tz,
         onboarding_completed_at = coalesce(onboarding_completed_at, now())
   where id = v_uid;

  insert into public.user_roles (user_id, role, granted_by) values (v_uid, 'customer', v_uid)
  on conflict do nothing;

  if p_role in ('home_chef', 'caterer') then
    if char_length(trim(coalesce(p_business_name, ''))) not between 2 and 100 then
      raise exception 'business name must be 2-100 characters' using errcode = '22023';
    end if;

    insert into public.user_roles (user_id, role, granted_by) values (v_uid, p_role, v_uid)
    on conflict do nothing;

    -- One business of each kind per owner (idempotent re-submission).
    select b.id into v_business_id from public.businesses b
     where b.owner_id = v_uid and b.kind = p_role::text::public.business_kind and b.deleted_at is null
     limit 1;

    if v_business_id is null then
      v_slug := nullif(private.slugify(p_business_name), '');
      v_slug := coalesce(v_slug, 'kitchen') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
      insert into public.businesses (kind, owner_id, slug, name, city, country_code, currency, time_zone)
      values (p_role::text::public.business_kind, v_uid, v_slug, trim(p_business_name),
              nullif(trim(coalesce(p_city, '')), ''), v_country, v_currency, v_tz)
      returning id into v_business_id;

      insert into public.business_members (business_id, user_id, member_role)
      values (v_business_id, v_uid, 'owner');

      if p_role = 'home_chef' then
        insert into public.chef_businesses (business_id) values (v_business_id);
      else
        insert into public.caterer_businesses (business_id) values (v_business_id);
      end if;

      perform private.write_audit('business.created', 'success', 'business', v_business_id::text,
        jsonb_build_object('kind', p_role));
    end if;
  end if;

  perform private.write_audit('onboarding.completed', 'success', 'user', v_uid::text,
    jsonb_build_object('role', p_role));

  return jsonb_build_object('ok', true, 'role', p_role, 'business_id', v_business_id);
end;
$$;
revoke execute on function public.complete_onboarding(public.app_role, text, text, text, text) from public, anon;
grant execute on function public.complete_onboarding(public.app_role, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Role administration (super admin only, audited, no self-demotion).
-- Authorization DENIALS return {ok:false} rather than raising: an exception would
-- roll back the transaction and silently discard the denial's audit record.
-- ---------------------------------------------------------------------
create or replace function public.assign_role(p_user_id uuid, p_role public.app_role)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('admin.roles.manage') then
    perform private.write_audit('role.assign', 'denied', 'user', p_user_id::text, jsonb_build_object('role', p_role));
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  insert into public.user_roles (user_id, role, granted_by) values (p_user_id, p_role, (select auth.uid()))
  on conflict do nothing;
  perform private.write_audit('role.assign', 'success', 'user', p_user_id::text, jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.revoke_role(p_user_id uuid, p_role public.app_role)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('admin.roles.manage') then
    perform private.write_audit('role.revoke', 'denied', 'user', p_user_id::text, jsonb_build_object('role', p_role));
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_user_id = (select auth.uid()) and p_role = 'super_admin' then
    raise exception 'super admins cannot revoke their own super_admin role' using errcode = '42501';
  end if;
  if p_role = 'customer' then
    raise exception 'the baseline customer role cannot be revoked' using errcode = '22023';
  end if;
  delete from public.user_roles where user_id = p_user_id and role = p_role;
  perform private.write_audit('role.revoke', 'success', 'user', p_user_id::text, jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.assign_role(uuid, public.app_role), public.revoke_role(uuid, public.app_role) from public, anon;
grant execute on function public.assign_role(uuid, public.app_role), public.revoke_role(uuid, public.app_role) to authenticated;
