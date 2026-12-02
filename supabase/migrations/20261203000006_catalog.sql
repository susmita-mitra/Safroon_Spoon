-- =====================================================================
-- KhaiKhai AI · 0006 catalogue: cuisines, dietary tags, allergens, menus
-- =====================================================================
-- Reference data (cuisines/dietary/allergens) is admin-configurable DATA.
-- Menu rows belong to a business (tenant root, ADR-009).
-- Phase 2 exposes menus READ-ONLY to the API; vendor menu editing (writes)
-- arrives with the Phase 3 dashboard. Seeding uses service_role.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
-- Explicit (ADR-013): only the trigram functions public search actually calls.
grant execute on function extensions.similarity(text, text), extensions.word_similarity(text, text)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------- reference data
create table public.cuisines (
  key text primary key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (char_length(name_en) between 2 and 60),
  name_bn text not null check (char_length(name_bn) between 1 and 60),
  description_en text check (char_length(description_en) <= 200),
  description_bn text check (char_length(description_bn) <= 200),
  palette text[] not null default '{}' check (array_length(palette, 1) is null or array_length(palette, 1) = 3),
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  is_seasonal boolean not null default false
);

create table public.dietary_tags (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_bn text not null,
  sort_order smallint not null default 100
);
comment on table public.dietary_tags is 'Cook-DECLARED dietary attributes. Never presented as certification.';

create table public.allergens (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_bn text not null,
  sort_order smallint not null default 100
);

insert into public.cuisines (key, name_en, name_bn, description_en, description_bn, palette, sort_order) values
  ('bengali', 'Bengali', 'বাঙালি', 'Bhuna, bhorta, shorshe ilish', 'ভুনা, ভর্তা, সর্ষে ইলিশ', '{#c9472f,#ebb353,#3f7a4a}', 10),
  ('south-asian', 'South Asian', 'দক্ষিণ এশীয়', 'Biryani, dal, tandoor breads', 'বিরিয়ানি, ডাল, তন্দুরি রুটি', '{#dd9c39,#a94c2e,#f2eadb}', 20),
  ('middle-eastern', 'Middle Eastern', 'মধ্যপ্রাচ্য', 'Mezze, mandi, slow-cooked lamb', 'মেজে, মান্দি, ধীরে রাঁধা খাসি', '{#d77753,#799673,#f2eadb}', 30),
  ('mediterranean', 'Mediterranean', 'ভূমধ্যসাগরীয়', 'Olive oil, herbs, grilled vegetables', 'জলপাই তেল, ভেষজ, গ্রিল করা সবজি', '{#799673,#c45e39,#ebb353}', 40),
  ('east-asian', 'East Asian', 'পূর্ব এশীয়', 'Dumplings, noodles, home-style rice bowls', 'ডাম্পলিং, নুডলস, ঘরোয়া রাইস বোল', '{#a94c2e,#b4cdae,#fefcf7}', 50),
  ('african', 'African', 'আফ্রিকান', 'Jollof, injera, stews and grills', 'জলোফ, ইনজেরা, স্টু ও গ্রিল', '{#a94c2e,#dd9c39,#26523c}', 60),
  ('european', 'European', 'ইউরোপীয়', 'Bakes, braises and Sunday roasts', 'বেক, ব্রেইজ ও রবিবারের রোস্ট', '{#26523c,#d77753,#ebb353}', 70),
  ('latin-american', 'Latin American', 'লাতিন আমেরিকান', 'Arepas, tamales, sofrito', 'আরেপা, তামালে, সফ্রিতো', '{#ebb353,#c9472f,#3f7a4a}', 80),
  ('fusion', 'Fusion', 'ফিউশন', 'Third-culture kitchens, new classics', 'দুই সংস্কৃতির রান্নাঘর, নতুন ক্লাসিক', '{#26523c,#ebb353,#d77753}', 90);

insert into public.dietary_tags (key, name_en, name_bn, sort_order) values
  ('vegetarian', 'Vegetarian', 'নিরামিষ', 10),
  ('vegan', 'Vegan', 'ভেগান', 20),
  ('halal', 'Halal (declared)', 'হালাল (ঘোষিত)', 30),
  ('gluten_free', 'Gluten-free (declared)', 'গ্লুটেন-মুক্ত (ঘোষিত)', 40),
  ('dairy_free', 'Dairy-free', 'দুগ্ধজাত-মুক্ত', 50),
  ('spicy', 'Spicy', 'ঝাল', 60),
  ('kid_friendly', 'Kid-friendly', 'শিশুদের উপযোগী', 70);

-- A common 14-allergen reference list; jurisdictions may require more (admin-editable).
insert into public.allergens (key, name_en, name_bn, sort_order) values
  ('gluten', 'Cereals containing gluten', 'গ্লুটেনযুক্ত শস্য', 10),
  ('crustaceans', 'Crustaceans', 'চিংড়ি জাতীয় খোলসযুক্ত প্রাণী', 20),
  ('eggs', 'Eggs', 'ডিম', 30),
  ('fish', 'Fish', 'মাছ', 40),
  ('peanuts', 'Peanuts', 'চিনাবাদাম', 50),
  ('soy', 'Soy', 'সয়া', 60),
  ('milk', 'Milk', 'দুধ', 70),
  ('tree_nuts', 'Tree nuts', 'বাদাম (গাছের)', 80),
  ('celery', 'Celery', 'সেলারি', 90),
  ('mustard', 'Mustard', 'সরিষা', 100),
  ('sesame', 'Sesame', 'তিল', 110),
  ('sulphites', 'Sulphites', 'সালফাইট', 120),
  ('lupin', 'Lupin', 'লুপিন', 130),
  ('molluscs', 'Molluscs', 'শামুক-ঝিনুক জাতীয়', 140);

-- ---------------------------------------------------------------- menus
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  name_bn text check (char_length(name_bn) <= 60),
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);
create trigger menu_categories_updated_at before update on public.menu_categories
  for each row execute function private.set_updated_at();

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category_id uuid references public.menu_categories (id) on delete set null,
  cuisine_key text references public.cuisines (key) on update cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  name text not null check (char_length(name) between 2 and 120),
  name_bn text check (char_length(name_bn) <= 120),
  description text check (char_length(description) <= 2000),
  description_bn text check (char_length(description_bn) <= 2000),
  portion_size text check (char_length(portion_size) <= 60),
  serves smallint not null default 1 check (serves between 1 and 500),
  prep_time_minutes integer not null default 30 check (prep_time_minutes between 0 and 10080),
  min_quantity integer not null default 1 check (min_quantity between 1 and 1000),
  offers_pickup boolean not null default true,
  offers_delivery boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz,
  deleted_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(name_bn, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '') || ' ' || coalesce(description_bn, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (offers_pickup or offers_delivery)
);
create unique index menu_items_slug_key on public.menu_items (slug);
create index menu_items_business_idx on public.menu_items (business_id) where deleted_at is null;
create index menu_items_public_idx on public.menu_items (cuisine_key, is_published) where deleted_at is null;
create index menu_items_search_idx on public.menu_items using gin (search);
create index menu_items_name_trgm_idx on public.menu_items using gin (name extensions.gin_trgm_ops);
create index menu_items_name_bn_trgm_idx on public.menu_items using gin (name_bn extensions.gin_trgm_ops);
create trigger menu_items_updated_at before update on public.menu_items
  for each row execute function private.set_updated_at();

create table public.menu_variants (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  name_bn text check (char_length(name_bn) <= 60),
  price_minor bigint not null check (price_minor >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  is_default boolean not null default false,
  is_available boolean not null default true,
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_item_id, name)
);
create unique index menu_variants_one_default on public.menu_variants (menu_item_id) where is_default;
create index menu_variants_price_idx on public.menu_variants (currency, price_minor);
create trigger menu_variants_updated_at before update on public.menu_variants
  for each row execute function private.set_updated_at();

-- A variant's currency must equal its business currency (no mixed-currency menus).
create or replace function private.enforce_variant_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_currency char(3);
begin
  select b.currency into v_currency
    from public.menu_items mi join public.businesses b on b.id = mi.business_id
   where mi.id = new.menu_item_id;
  if v_currency is distinct from new.currency then
    raise exception 'variant currency % must match business currency %', new.currency, v_currency
      using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger menu_variants_currency before insert or update of currency, menu_item_id on public.menu_variants
  for each row execute function private.enforce_variant_currency();

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  name_bn text check (char_length(name_bn) <= 80),
  created_at timestamptz not null default now()
);
create unique index ingredients_business_name_key on public.ingredients (business_id, lower(name));

create table public.menu_item_ingredients (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  sort_order smallint not null default 100,
  primary key (menu_item_id, ingredient_id)
);

create table public.menu_item_allergens (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  allergen_key text not null references public.allergens (key) on update cascade,
  primary key (menu_item_id, allergen_key)
);
create index menu_item_allergens_key_idx on public.menu_item_allergens (allergen_key);

create table public.menu_item_dietary_tags (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  tag_key text not null references public.dietary_tags (key) on update cascade,
  primary key (menu_item_id, tag_key)
);
create index menu_item_dietary_tags_key_idx on public.menu_item_dietary_tags (tag_key);

-- An ingredient on an item must belong to the same business (no cross-tenant links).
create or replace function private.enforce_same_business_ingredient()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.menu_items mi join public.ingredients i on i.business_id = mi.business_id
     where mi.id = new.menu_item_id and i.id = new.ingredient_id
  ) then
    raise exception 'ingredient belongs to a different business' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger menu_item_ingredients_same_business before insert or update on public.menu_item_ingredients
  for each row execute function private.enforce_same_business_ingredient();

-- ---------------------------------------------------------------- visibility helper
-- Item is publicly listable: published, not deleted, business active & not deleted.
create or replace function private.is_item_public(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.menu_items mi join public.businesses b on b.id = mi.business_id
     where mi.id = p_item_id and mi.is_published and mi.deleted_at is null
       and b.status = 'active' and b.deleted_at is null
  );
$$;
grant execute on function private.is_item_public(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- RLS
alter table public.cuisines enable row level security;
alter table public.dietary_tags enable row level security;
alter table public.allergens enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_variants enable row level security;
alter table public.ingredients enable row level security;
alter table public.menu_item_ingredients enable row level security;
alter table public.menu_item_allergens enable row level security;
alter table public.menu_item_dietary_tags enable row level security;

create policy cuisines_read on public.cuisines for select to anon, authenticated using (is_active or (select private.is_admin()));
create policy dietary_tags_read on public.dietary_tags for select to anon, authenticated using (true);
create policy allergens_read on public.allergens for select to anon, authenticated using (true);

-- Public: categories of visible businesses. Members: their own business (incl. drafts).
create policy menu_categories_read on public.menu_categories for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));

create policy menu_items_public_read on public.menu_items for select to anon, authenticated
  using ((select private.is_item_public(id)));
create policy menu_items_member_read on public.menu_items for select to authenticated
  using ((select private.is_business_member(business_id)));
create policy menu_items_admin_read on public.menu_items for select to authenticated
  using ((select private.has_permission('admin.listings.moderate')));

create policy menu_variants_read on public.menu_variants for select to anon, authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id)); -- inherits menu_items RLS

create policy ingredients_read on public.ingredients for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));
create policy menu_item_ingredients_read on public.menu_item_ingredients for select to anon, authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id));
create policy menu_item_allergens_read on public.menu_item_allergens for select to anon, authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id));
create policy menu_item_dietary_tags_read on public.menu_item_dietary_tags for select to anon, authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id));

-- ---------------------------------------------------------------- grants (ADR-013)
grant select on public.cuisines, public.dietary_tags, public.allergens,
  public.menu_categories, public.menu_items, public.menu_variants, public.ingredients,
  public.menu_item_ingredients, public.menu_item_allergens, public.menu_item_dietary_tags
to anon, authenticated;

grant select, insert, update, delete on public.cuisines, public.dietary_tags, public.allergens,
  public.menu_categories, public.menu_items, public.menu_variants, public.ingredients,
  public.menu_item_ingredients, public.menu_item_allergens, public.menu_item_dietary_tags
to service_role;
