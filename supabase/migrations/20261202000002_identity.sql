-- =====================================================================
-- KhaiKhai AI · 0002 identity: profiles, roles, permissions
-- =====================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  full_name text check (char_length(full_name) <= 120),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  locale text not null default 'en' check (locale in ('en', 'bn')),
  country_code char(2) not null default 'BD' check (country_code ~ '^[A-Z]{2}$'),
  default_currency char(3) not null default 'BDT' check (default_currency ~ '^[A-Z]{3}$'),
  time_zone text not null default 'Asia/Dhaka',
  city text check (char_length(city) <= 80),
  onboarding_completed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Private per-user profile. Public-facing identity lives on businesses.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);

-- Mirrors src/lib/auth/roles.ts (drift is caught by tests/unit/role-permissions-sql.test.ts).
create table public.role_permissions (
  role public.app_role not null,
  permission text not null check (permission ~ '^[a-z_]+(\.[a-z_]+)+$'),
  primary key (role, permission)
);

insert into public.role_permissions (role, permission) values
  ('customer', 'marketplace.browse'), ('customer', 'favorites.manage'), ('customer', 'orders.place'),
  ('customer', 'orders.view_own'), ('customer', 'catering.request'), ('customer', 'reviews.write_verified'),
  ('customer', 'addresses.manage'), ('customer', 'privacy.manage_own'),

  ('home_chef', 'marketplace.browse'), ('home_chef', 'privacy.manage_own'), ('home_chef', 'business.manage_own'),
  ('home_chef', 'menu.manage_own'), ('home_chef', 'inventory.manage_own'), ('home_chef', 'availability.manage_own'),
  ('home_chef', 'orders.fulfil_own'), ('home_chef', 'customers.view_own'), ('home_chef', 'pricing.use'),
  ('home_chef', 'marketing.use'), ('home_chef', 'analytics.view_own'), ('home_chef', 'compliance.manage_own'),

  ('caterer', 'marketplace.browse'), ('caterer', 'privacy.manage_own'), ('caterer', 'business.manage_own'),
  ('caterer', 'menu.manage_own'), ('caterer', 'inventory.manage_own'), ('caterer', 'availability.manage_own'),
  ('caterer', 'orders.fulfil_own'), ('caterer', 'customers.view_own'), ('caterer', 'pricing.use'),
  ('caterer', 'marketing.use'), ('caterer', 'analytics.view_own'), ('caterer', 'compliance.manage_own'),
  ('caterer', 'catering.packages.manage_own'), ('caterer', 'catering.quotes.manage_own'),
  ('caterer', 'catering.bookings.manage_own'),

  ('platform_admin', 'marketplace.browse'), ('platform_admin', 'privacy.manage_own'),
  ('platform_admin', 'admin.users.manage'), ('platform_admin', 'admin.listings.moderate'),
  ('platform_admin', 'admin.documents.review'), ('platform_admin', 'admin.disputes.manage'),
  ('platform_admin', 'admin.reports.view'), ('platform_admin', 'admin.audit.view'),

  ('super_admin', 'marketplace.browse'), ('super_admin', 'privacy.manage_own'),
  ('super_admin', 'admin.users.manage'), ('super_admin', 'admin.listings.moderate'),
  ('super_admin', 'admin.documents.review'), ('super_admin', 'admin.disputes.manage'),
  ('super_admin', 'admin.reports.view'), ('super_admin', 'admin.audit.view'),
  ('super_admin', 'admin.settings.manage'), ('super_admin', 'admin.roles.manage'),
  ('super_admin', 'admin.security.review');

-- ---------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so policies can read roles
-- without recursive RLS evaluation). They only ever answer about auth.uid().
-- ---------------------------------------------------------------------
create or replace function private.has_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = p_role
  );
$$;

create or replace function private.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role = ur.role
    where ur.user_id = (select auth.uid()) and rp.permission = p_permission
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role in ('platform_admin', 'super_admin')
  );
$$;

grant execute on function private.has_role(public.app_role), private.has_permission(text), private.is_admin()
  to authenticated, anon;

-- Public RPC: the caller's own roles (used by the app's session loader).
create or replace function public.current_user_roles()
returns public.app_role[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(ur.role order by ur.role), '{}')
  from public.user_roles ur
  where ur.user_id = (select auth.uid());
$$;
revoke execute on function public.current_user_roles() from public, anon;
grant execute on function public.current_user_roles() to authenticated;

-- ---------------------------------------------------------------------
-- New auth user → profile + baseline customer role
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := left(nullif(trim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(coalesce(new.email, ''), '@', 1)
  )), ''), 80);

  insert into public.profiles (id, display_name, full_name, locale)
  values (
    new.id,
    coalesce(v_name, 'Guest'),
    left(new.raw_user_meta_data ->> 'full_name', 120),
    case when new.raw_user_meta_data ->> 'locale' = 'bn' then 'bn' else 'en' end
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role) values (new.id, 'customer')
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_permissions enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_select_admin on public.profiles
  for select to authenticated using ((select private.has_permission('admin.users.manage')));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level guard: users may edit only presentational fields of their own profile.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, full_name, avatar_url, locale, country_code, default_currency, time_zone, city)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

create policy user_roles_select_own on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_roles_select_admin on public.user_roles
  for select to authenticated using ((select private.has_permission('admin.users.manage')));
-- No insert/update/delete policies: roles change only through audited functions.
revoke insert, update, delete on public.user_roles from authenticated, anon;

create policy role_permissions_read on public.role_permissions
  for select to authenticated using (true);
revoke insert, update, delete on public.role_permissions from authenticated, anon;
