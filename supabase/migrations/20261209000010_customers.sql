-- =====================================================================
-- KhaiKhai AI · 0010 customers: BD divisions/districts, favourites, address book
-- =====================================================================
-- Phase 2 · Milestone 3. Owner decisions (2026-12-09):
--   * Favourites cover dishes AND kitchens (one table, exactly one target per row).
--   * Address book now; Bangladesh addresses pick a seeded district (bn + en).
--   * Optional phone per address, visible ONLY to the customer who saved it.
-- Privacy: every row here is private to its owner. Kitchens cannot see who saved
-- them, and no vendor can read an address (orders will snapshot the delivery
-- address onto the order in Milestone 4 instead of reading this table).
-- No audit rows: these are a user's own low-risk preferences, not consequential actions.

-- ---------------------------------------------------------------- 1. reference data
create table public.bd_divisions (
  key text primary key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (char_length(name_en) between 2 and 40),
  name_bn text not null check (char_length(name_bn) between 1 and 40),
  sort_order smallint not null default 100
);

create table public.bd_districts (
  key text primary key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  division_key text not null references public.bd_divisions (key),
  name_en text not null check (char_length(name_en) between 2 and 40),
  name_bn text not null check (char_length(name_bn) between 1 and 40),
  sort_order smallint not null default 100,
  unique (division_key, key)
);
comment on table public.bd_districts is 'The 64 districts (zila) of Bangladesh. Reference data, public read.';

insert into public.bd_divisions (key, name_en, name_bn, sort_order) values
  ('barishal', 'Barishal', 'বরিশাল', 10),
  ('chattogram', 'Chattogram', 'চট্টগ্রাম', 20),
  ('dhaka', 'Dhaka', 'ঢাকা', 30),
  ('khulna', 'Khulna', 'খুলনা', 40),
  ('mymensingh', 'Mymensingh', 'ময়মনসিংহ', 50),
  ('rajshahi', 'Rajshahi', 'রাজশাহী', 60),
  ('rangpur', 'Rangpur', 'রংপুর', 70),
  ('sylhet', 'Sylhet', 'সিলেট', 80);

insert into public.bd_districts (key, division_key, name_en, name_bn, sort_order) values
  ('barguna', 'barishal', 'Barguna', 'বরগুনা', 10),
  ('barishal', 'barishal', 'Barishal', 'বরিশাল', 20),
  ('bhola', 'barishal', 'Bhola', 'ভোলা', 30),
  ('jhalokati', 'barishal', 'Jhalokati', 'ঝালকাঠি', 40),
  ('patuakhali', 'barishal', 'Patuakhali', 'পটুয়াখালী', 50),
  ('pirojpur', 'barishal', 'Pirojpur', 'পিরোজপুর', 60),
  ('bandarban', 'chattogram', 'Bandarban', 'বান্দরবান', 10),
  ('brahmanbaria', 'chattogram', 'Brahmanbaria', 'ব্রাহ্মণবাড়িয়া', 20),
  ('chandpur', 'chattogram', 'Chandpur', 'চাঁদপুর', 30),
  ('chattogram', 'chattogram', 'Chattogram', 'চট্টগ্রাম', 40),
  ('coxs-bazar', 'chattogram', 'Cox''s Bazar', 'কক্সবাজার', 50),
  ('cumilla', 'chattogram', 'Cumilla', 'কুমিল্লা', 60),
  ('feni', 'chattogram', 'Feni', 'ফেনী', 70),
  ('khagrachhari', 'chattogram', 'Khagrachhari', 'খাগড়াছড়ি', 80),
  ('lakshmipur', 'chattogram', 'Lakshmipur', 'লক্ষ্মীপুর', 90),
  ('noakhali', 'chattogram', 'Noakhali', 'নোয়াখালী', 100),
  ('rangamati', 'chattogram', 'Rangamati', 'রাঙ্গামাটি', 110),
  ('dhaka', 'dhaka', 'Dhaka', 'ঢাকা', 10),
  ('faridpur', 'dhaka', 'Faridpur', 'ফরিদপুর', 20),
  ('gazipur', 'dhaka', 'Gazipur', 'গাজীপুর', 30),
  ('gopalganj', 'dhaka', 'Gopalganj', 'গোপালগঞ্জ', 40),
  ('kishoreganj', 'dhaka', 'Kishoreganj', 'কিশোরগঞ্জ', 50),
  ('madaripur', 'dhaka', 'Madaripur', 'মাদারীপুর', 60),
  ('manikganj', 'dhaka', 'Manikganj', 'মানিকগঞ্জ', 70),
  ('munshiganj', 'dhaka', 'Munshiganj', 'মুন্সীগঞ্জ', 80),
  ('narayanganj', 'dhaka', 'Narayanganj', 'নারায়ণগঞ্জ', 90),
  ('narsingdi', 'dhaka', 'Narsingdi', 'নরসিংদী', 100),
  ('rajbari', 'dhaka', 'Rajbari', 'রাজবাড়ী', 110),
  ('shariatpur', 'dhaka', 'Shariatpur', 'শরীয়তপুর', 120),
  ('tangail', 'dhaka', 'Tangail', 'টাঙ্গাইল', 130),
  ('bagerhat', 'khulna', 'Bagerhat', 'বাগেরহাট', 10),
  ('chuadanga', 'khulna', 'Chuadanga', 'চুয়াডাঙ্গা', 20),
  ('jashore', 'khulna', 'Jashore', 'যশোর', 30),
  ('jhenaidah', 'khulna', 'Jhenaidah', 'ঝিনাইদহ', 40),
  ('khulna', 'khulna', 'Khulna', 'খুলনা', 50),
  ('kushtia', 'khulna', 'Kushtia', 'কুষ্টিয়া', 60),
  ('magura', 'khulna', 'Magura', 'মাগুরা', 70),
  ('meherpur', 'khulna', 'Meherpur', 'মেহেরপুর', 80),
  ('narail', 'khulna', 'Narail', 'নড়াইল', 90),
  ('satkhira', 'khulna', 'Satkhira', 'সাতক্ষীরা', 100),
  ('jamalpur', 'mymensingh', 'Jamalpur', 'জামালপুর', 10),
  ('mymensingh', 'mymensingh', 'Mymensingh', 'ময়মনসিংহ', 20),
  ('netrokona', 'mymensingh', 'Netrokona', 'নেত্রকোনা', 30),
  ('sherpur', 'mymensingh', 'Sherpur', 'শেরপুর', 40),
  ('bogura', 'rajshahi', 'Bogura', 'বগুড়া', 10),
  ('chapainawabganj', 'rajshahi', 'Chapainawabganj', 'চাঁপাইনবাবগঞ্জ', 20),
  ('joypurhat', 'rajshahi', 'Joypurhat', 'জয়পুরহাট', 30),
  ('naogaon', 'rajshahi', 'Naogaon', 'নওগাঁ', 40),
  ('natore', 'rajshahi', 'Natore', 'নাটোর', 50),
  ('pabna', 'rajshahi', 'Pabna', 'পাবনা', 60),
  ('rajshahi', 'rajshahi', 'Rajshahi', 'রাজশাহী', 70),
  ('sirajganj', 'rajshahi', 'Sirajganj', 'সিরাজগঞ্জ', 80),
  ('dinajpur', 'rangpur', 'Dinajpur', 'দিনাজপুর', 10),
  ('gaibandha', 'rangpur', 'Gaibandha', 'গাইবান্ধা', 20),
  ('kurigram', 'rangpur', 'Kurigram', 'কুড়িগ্রাম', 30),
  ('lalmonirhat', 'rangpur', 'Lalmonirhat', 'লালমনিরহাট', 40),
  ('nilphamari', 'rangpur', 'Nilphamari', 'নীলফামারী', 50),
  ('panchagarh', 'rangpur', 'Panchagarh', 'পঞ্চগড়', 60),
  ('rangpur', 'rangpur', 'Rangpur', 'রংপুর', 70),
  ('thakurgaon', 'rangpur', 'Thakurgaon', 'ঠাকুরগাঁও', 80),
  ('habiganj', 'sylhet', 'Habiganj', 'হবিগঞ্জ', 10),
  ('moulvibazar', 'sylhet', 'Moulvibazar', 'মৌলভীবাজার', 20),
  ('sunamganj', 'sylhet', 'Sunamganj', 'সুনামগঞ্জ', 30),
  ('sylhet', 'sylhet', 'Sylhet', 'সিলেট', 40);

alter table public.bd_divisions enable row level security;
alter table public.bd_districts enable row level security;
create policy bd_divisions_read on public.bd_divisions for select to anon, authenticated using (true);
create policy bd_districts_read on public.bd_districts for select to anon, authenticated using (true);
grant select on public.bd_divisions, public.bd_districts to anon, authenticated;
grant all on public.bd_divisions, public.bd_districts to service_role;

-- ---------------------------------------------------------------- 2. favourites
/** Public = listed on the marketplace (same rule as public kitchen pages). */
create or replace function private.is_business_public(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.businesses b
     where b.id = p_business_id and b.status = 'active' and b.deleted_at is null
  );
$$;
grant execute on function private.is_business_public(uuid) to anon, authenticated, service_role;

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_one_target check (num_nonnulls(menu_item_id, business_id) = 1)
);
comment on table public.favorites is 'A customer''s saved dishes and kitchens. Private to the customer; vendors never see who saved them.';
create unique index favorites_user_item_key on public.favorites (user_id, menu_item_id) where menu_item_id is not null;
create unique index favorites_user_business_key on public.favorites (user_id, business_id) where business_id is not null;
create index favorites_user_created_idx on public.favorites (user_id, created_at desc);
create index favorites_item_idx on public.favorites (menu_item_id) where menu_item_id is not null;
create index favorites_business_idx on public.favorites (business_id) where business_id is not null;

/** Caps saved items per user (abuse guard). Serialised per user so concurrent inserts cannot overshoot. */
create or replace function private.favorites_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('favorites:' || new.user_id::text, 0));
  if (select count(*) from public.favorites f where f.user_id = new.user_id) >= 500 then
    raise exception 'favorites_limit' using errcode = 'P0001', hint = 'At most 500 saved items per account.';
  end if;
  return new;
end;
$$;
create trigger favorites_limit before insert on public.favorites
  for each row execute function private.favorites_limit();

alter table public.favorites enable row level security;
create policy favorites_select_own on public.favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy favorites_insert_own on public.favorites for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.has_permission('favorites.manage')
    and (menu_item_id is null or private.is_item_public(menu_item_id))
    and (business_id is null or private.is_business_public(business_id))
  );
create policy favorites_delete_own on public.favorites for delete to authenticated
  using (user_id = (select auth.uid()));
-- No UPDATE: a favourite is saved or removed, never edited. user_id comes from the default.
grant select, delete on public.favorites to authenticated;
grant insert (menu_item_id, business_id) on public.favorites to authenticated;
grant all on public.favorites to service_role;

/**
 * Save / unsave by public slug. Returns 'saved' | 'removed' | 'not_found' | 'limit' |
 * 'forbidden'. SECURITY INVOKER: the caller's RLS policies and column grants apply.
 * Idempotent: saving twice or removing an unsaved item is not an error.
 */
create or replace function public.set_favorite(p_kind text, p_slug text, p_saved boolean)
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item uuid;
  v_business uuid;
begin
  if v_uid is null or not private.has_permission('favorites.manage') then
    return 'forbidden';
  end if;
  if p_kind = 'dish' then
    select mi.id into v_item from public.menu_items mi where mi.slug = p_slug;
    if v_item is null then return 'not_found'; end if;
  elsif p_kind = 'kitchen' then
    select b.id into v_business from public.businesses b where lower(b.slug) = lower(p_slug);
    if v_business is null then return 'not_found'; end if;
  else
    return 'not_found';
  end if;

  if not coalesce(p_saved, false) then
    delete from public.favorites f
     where f.user_id = v_uid
       and (f.menu_item_id = v_item or f.business_id = v_business);
    return 'removed';
  end if;

  if exists (select 1 from public.favorites f
              where f.user_id = v_uid and (f.menu_item_id = v_item or f.business_id = v_business)) then
    return 'saved';
  end if;
  if (v_item is not null and not private.is_item_public(v_item))
     or (v_business is not null and not private.is_business_public(v_business)) then
    return 'not_found';
  end if;
  begin
    insert into public.favorites (menu_item_id, business_id) values (v_item, v_business);
  exception
    when unique_violation then return 'saved';
    when raise_exception then
      if sqlerrm = 'favorites_limit' then return 'limit'; end if;
      raise;
  end;
  return 'saved';
end;
$$;
revoke execute on function public.set_favorite(text, text, boolean) from public;
grant execute on function public.set_favorite(text, text, boolean) to authenticated, service_role;

/** The caller's saved targets that are still public, newest first (used for "is saved" state). */
create or replace function public.my_favorites()
returns table (kind text, slug text, saved_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'dish'::text, mi.slug, f.created_at
    from public.favorites f
    join public.menu_items mi on mi.id = f.menu_item_id
   where f.user_id = (select auth.uid()) and private.is_item_public(mi.id)
  union all
  select 'kitchen'::text, b.slug, f.created_at
    from public.favorites f
    join public.businesses b on b.id = f.business_id
   where f.user_id = (select auth.uid()) and b.status = 'active' and b.deleted_at is null
  order by 3 desc, 2;
$$;
revoke execute on function public.my_favorites() from public;
grant execute on function public.my_favorites() to authenticated, service_role;

/** Saved kitchens in the same shape as list_kitchens (minus total_count), newest save first. */
create or replace function public.my_saved_kitchens()
returns table (
  slug text,
  name text,
  tagline text,
  city text,
  country_code char(2),
  currency char(3),
  cuisine_tags text[],
  offers_pickup boolean,
  offers_delivery boolean,
  is_sample boolean,
  temporarily_closed boolean,
  dish_count integer,
  saved_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.slug, b.name, b.tagline, b.city, b.country_code, b.currency,
         cb.cuisine_tags, cb.offers_pickup, cb.offers_delivery, b.is_demo, b.temporarily_closed,
         (select count(*)::integer from public.menu_items mi
           where mi.business_id = b.id and mi.is_published and mi.deleted_at is null),
         f.created_at
    from public.favorites f
    join public.businesses b on b.id = f.business_id
    join public.chef_businesses cb on cb.business_id = b.id
   where f.user_id = (select auth.uid())
     and b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'
   order by f.created_at desc, b.slug
   limit 100;
$$;
revoke execute on function public.my_saved_kitchens() from public;
grant execute on function public.my_saved_kitchens() to authenticated, service_role;

-- ---------------------------------------------------------------- 3. address book
create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 1 and 80),
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  country_code char(2) not null default 'BD' check (country_code ~ '^[A-Z]{2}$'),
  division_key text,
  district_key text,
  area text check (char_length(area) <= 80),
  address_line text not null check (char_length(btrim(address_line)) between 1 and 200),
  landmark text check (char_length(landmark) <= 120),
  city text check (char_length(city) <= 80),
  postal_code text check (char_length(postal_code) <= 20),
  delivery_notes text check (char_length(delivery_notes) <= 300),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_addresses_district_fk foreign key (division_key, district_key)
    references public.bd_districts (division_key, key),
  constraint customer_addresses_region check (
    (country_code = 'BD' and division_key is not null and district_key is not null)
    or (country_code <> 'BD' and division_key is null and district_key is null
        and city is not null and char_length(btrim(city)) between 1 and 80)
  )
);
comment on table public.customer_addresses is 'A customer''s saved delivery addresses. Owner-only (phone included); vendors never read this table.';
comment on column public.customer_addresses.phone is 'Optional E.164 contact number for this address. Visible only to the customer.';
create unique index customer_addresses_one_default on public.customer_addresses (user_id) where is_default;
create index customer_addresses_user_idx on public.customer_addresses (user_id, created_at desc);

create trigger customer_addresses_updated_at before update on public.customer_addresses
  for each row execute function private.set_updated_at();

/** Limit (10), first address becomes the default, a new default replaces the old one. */
create or replace function private.customer_addresses_before_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('addresses:' || new.user_id::text, 0));
  if tg_op = 'INSERT' then
    if (select count(*) from public.customer_addresses a where a.user_id = new.user_id) >= 10 then
      raise exception 'addresses_limit' using errcode = 'P0001', hint = 'At most 10 saved addresses per account.';
    end if;
    if not exists (select 1 from public.customer_addresses a where a.user_id = new.user_id) then
      new.is_default := true;
    end if;
  end if;
  if new.is_default and (tg_op = 'INSERT' or not old.is_default) then
    update public.customer_addresses a set is_default = false
     where a.user_id = new.user_id and a.is_default and a.id <> new.id;
  end if;
  return new;
end;
$$;
create trigger customer_addresses_before_write before insert or update of is_default on public.customer_addresses
  for each row execute function private.customer_addresses_before_write();

/** Deleting the default promotes the most recently added remaining address. */
create or replace function private.customer_addresses_after_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.is_default then
    update public.customer_addresses a set is_default = true
     where a.id = (select a2.id from public.customer_addresses a2
                    where a2.user_id = old.user_id
                    order by a2.created_at desc, a2.id limit 1);
  end if;
  return null;
end;
$$;
create trigger customer_addresses_after_delete after delete on public.customer_addresses
  for each row execute function private.customer_addresses_after_delete();

alter table public.customer_addresses enable row level security;
create policy customer_addresses_select_own on public.customer_addresses for select to authenticated
  using (user_id = (select auth.uid()));
create policy customer_addresses_insert_own on public.customer_addresses for insert to authenticated
  with check (user_id = (select auth.uid()) and private.has_permission('addresses.manage'));
create policy customer_addresses_update_own on public.customer_addresses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.has_permission('addresses.manage'));
create policy customer_addresses_delete_own on public.customer_addresses for delete to authenticated
  using (user_id = (select auth.uid()));
-- Column grants: id / user_id / timestamps are never client-writable (ADR-014 style).
grant select, delete on public.customer_addresses to authenticated;
grant insert (label, recipient_name, phone, country_code, division_key, district_key, area, address_line,
              landmark, city, postal_code, delivery_notes, is_default)
  on public.customer_addresses to authenticated;
grant update (label, recipient_name, phone, country_code, division_key, district_key, area, address_line,
              landmark, city, postal_code, delivery_notes, is_default)
  on public.customer_addresses to authenticated;
grant all on public.customer_addresses to service_role;
