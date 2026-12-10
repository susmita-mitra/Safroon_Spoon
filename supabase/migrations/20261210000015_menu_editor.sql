-- =====================================================================
-- KhaiKhai AI · 0015 menu editor (Phase 3 · Milestone 2)
-- =====================================================================
-- Kitchen members with menu.manage_own manage their menu through SECURITY
-- DEFINER functions (the tables stay read-only to the API, as since 0006):
--   save_menu_category / delete_menu_category
--   save_menu_item (fields + variants + allergens + dietary tags + ingredients + preorder rule)
--   set_menu_item_published / delete_menu_item (soft) / set_menu_item_stock / set_menu_item_photo
--   menu_editor_item (members' full read incl. private max_per_day and stock)
-- Every write checks auth.uid(), membership and permission, validates, and is
-- audited; denials return {ok:false} (ADR-010). Money stays integer minor units
-- in the kitchen's currency (the 0006 trigger enforces variant currency).
-- Photos: public bucket `menu-photos`, path <business_id>/<item_id>/<uuid>.<ext>;
-- only members may upload/delete inside their own kitchen's folder.

alter table public.menu_items
  add column photo_path text check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
comment on column public.menu_items.photo_path is 'Object path in the public menu-photos bucket (uploaded by the kitchen).';

-- ---------------------------------------------------------------- guard
/** NULL when the caller may edit this kitchen's menu; otherwise an error code. */
create or replace function private.menu_guard(p_business_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_business_id is null or not private.is_business_member(p_business_id) then 'not_found'
    when not private.has_permission('menu.manage_own') then 'forbidden'
    else null end;
$$;
revoke execute on function private.menu_guard(uuid) from public;

-- ---------------------------------------------------------------- categories
create or replace function public.save_menu_category(p_business_id uuid, p_category_id uuid, p_name text, p_name_bn text default null, p_sort integer default 100)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.menu_guard(p_business_id);
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('menu.category_save', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  if char_length(v_name) not between 1 and 60 or char_length(coalesce(p_name_bn, '')) > 60 or coalesce(p_sort, 100) not between 0 and 32000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if exists (select 1 from public.menu_categories c where c.business_id = p_business_id and lower(c.name) = lower(v_name) and c.id is distinct from p_category_id) then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;
  if p_category_id is null then
    insert into public.menu_categories (business_id, name, name_bn, sort_order)
    values (p_business_id, v_name, nullif(btrim(coalesce(p_name_bn, '')), ''), coalesce(p_sort, 100)) returning id into v_id;
  else
    update public.menu_categories c set name = v_name, name_bn = nullif(btrim(coalesce(p_name_bn, '')), ''), sort_order = coalesce(p_sort, 100)
     where c.id = p_category_id and c.business_id = p_business_id returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  perform private.write_audit('menu.category_save', 'success', 'menu_category', v_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.delete_menu_category(p_category_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select c.business_id from public.menu_categories c where c.id = p_category_id);
  v_err text := private.menu_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  delete from public.menu_categories c where c.id = p_category_id; -- items keep existing (category_id → null)
  perform private.write_audit('menu.category_delete', 'success', 'menu_category', p_category_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- items
create or replace function public.save_menu_item(p_business_id uuid, p_item_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.menu_guard(p_business_id);
  v_currency char(3);
  v_id uuid := p_item_id;
  v_slug text;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_category uuid := nullif(p ->> 'category_id', '')::uuid;
  v_cuisine text := nullif(p ->> 'cuisine_key', '');
  v_pickup boolean := coalesce((p ->> 'offers_pickup')::boolean, true);
  v_delivery boolean := coalesce((p ->> 'offers_delivery')::boolean, false);
  v_variants jsonb := coalesce(p -> 'variants', '[]'::jsonb);
  v_pre jsonb := p -> 'preorder';
  v_keep uuid[] := '{}';
  v_default_set boolean := false;
  v_variant_id uuid;
  r record;
  i integer := 0;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('menu.item_save', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  select b.currency into v_currency from public.businesses b where b.id = p_business_id;

  -- ---- validation (the table CHECKs are the final word; these give clean error codes)
  if char_length(v_name) not between 2 and 120
     or char_length(coalesce(p ->> 'name_bn', '')) > 120
     or char_length(coalesce(p ->> 'description', '')) > 2000
     or char_length(coalesce(p ->> 'description_bn', '')) > 2000
     or char_length(coalesce(p ->> 'portion_size', '')) > 60
     or coalesce((p ->> 'serves')::integer, 1) not between 1 and 500
     or coalesce((p ->> 'prep_time_minutes')::integer, 30) not between 0 and 10080
     or coalesce((p ->> 'min_quantity')::integer, 1) not between 1 and 1000
     or not (v_pickup or v_delivery)
     or jsonb_typeof(v_variants) <> 'array' or jsonb_array_length(v_variants) not between 1 and 10
     or (v_category is not null and not exists (select 1 from public.menu_categories c where c.id = v_category and c.business_id = p_business_id))
     or (v_cuisine is not null and not exists (select 1 from public.cuisines c where c.key = v_cuisine))
     or exists (select 1 from jsonb_array_elements_text(coalesce(p -> 'allergens', '[]'::jsonb)) k where not exists (select 1 from public.allergens a where a.key = k))
     or exists (select 1 from jsonb_array_elements_text(coalesce(p -> 'dietary', '[]'::jsonb)) k where not exists (select 1 from public.dietary_tags d where d.key = k))
     or jsonb_array_length(coalesce(p -> 'ingredients', '[]'::jsonb)) > 40
     or exists (select 1 from jsonb_array_elements(v_variants) v
                 where char_length(btrim(coalesce(v ->> 'name', ''))) not between 1 and 60
                    or char_length(coalesce(v ->> 'name_bn', '')) > 60
                    or (v ->> 'price_minor')::bigint is null or (v ->> 'price_minor')::bigint not between 0 and 100000000000)
     or (select count(distinct lower(btrim(v ->> 'name'))) from jsonb_array_elements(v_variants) v) <> jsonb_array_length(v_variants) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_pre is not null and jsonb_typeof(v_pre) = 'object' and (
       coalesce((v_pre ->> 'lead_time_minutes')::integer, 0) not between 0 and 20160
    or coalesce((v_pre ->> 'cutoff_days_before')::integer, 0) not between 0 and 14
    or ((v_pre ->> 'max_per_day') is not null and (v_pre ->> 'max_per_day')::integer < 1)
    or exists (select 1 from jsonb_array_elements_text(coalesce(v_pre -> 'allowed_weekdays', '[]'::jsonb)) d where d::integer not between 1 and 7)) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  -- ---- item row
  if v_id is null then
    loop
      v_slug := coalesce(nullif(trim(both '-' from left(private.slugify(v_name), 60)), ''), 'dish') || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
      exit when not exists (select 1 from public.menu_items mi where mi.slug = v_slug);
    end loop;
    insert into public.menu_items (business_id, slug, name, is_published)
    values (p_business_id, v_slug, v_name, false) returning id into v_id;
  elsif not exists (select 1 from public.menu_items mi where mi.id = v_id and mi.business_id = p_business_id and mi.deleted_at is null) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.menu_items mi set
    name = v_name,
    name_bn = nullif(btrim(coalesce(p ->> 'name_bn', '')), ''),
    description = nullif(btrim(coalesce(p ->> 'description', '')), ''),
    description_bn = nullif(btrim(coalesce(p ->> 'description_bn', '')), ''),
    category_id = v_category,
    cuisine_key = v_cuisine,
    portion_size = nullif(btrim(coalesce(p ->> 'portion_size', '')), ''),
    serves = coalesce((p ->> 'serves')::integer, 1),
    prep_time_minutes = coalesce((p ->> 'prep_time_minutes')::integer, 30),
    min_quantity = coalesce((p ->> 'min_quantity')::integer, 1),
    offers_pickup = v_pickup,
    offers_delivery = v_delivery
   where mi.id = v_id;

  -- ---- variants: keep listed ids, update them, insert new ones, remove the rest
  for r in select v, row_number() over () as n from jsonb_array_elements(v_variants) v loop
    i := i + 1;
    v_variant_id := nullif(r.v ->> 'id', '')::uuid;
    if v_variant_id is not null and not exists (select 1 from public.menu_variants mv where mv.id = v_variant_id and mv.menu_item_id = v_id) then
      v_variant_id := null; -- an id from another item is ignored, never re-parented
    end if;
    if v_variant_id is not null then v_keep := v_keep || v_variant_id; end if;
  end loop;
  -- free names/default first so the unique constraints can't collide mid-update
  delete from public.menu_variants mv where mv.menu_item_id = v_id and not (mv.id = any (v_keep));
  update public.menu_variants mv set is_default = false, name = mv.id::text where mv.menu_item_id = v_id;
  i := 0;
  for r in select v from jsonb_array_elements(v_variants) v loop
    i := i + 1;
    v_variant_id := nullif(r.v ->> 'id', '')::uuid;
    if v_variant_id is not null and v_variant_id = any (v_keep) then
      update public.menu_variants mv set
        name = btrim(r.v ->> 'name'), name_bn = nullif(btrim(coalesce(r.v ->> 'name_bn', '')), ''),
        price_minor = (r.v ->> 'price_minor')::bigint, currency = v_currency,
        is_available = coalesce((r.v ->> 'is_available')::boolean, true), sort_order = i * 10,
        is_default = (not v_default_set and coalesce((r.v ->> 'is_default')::boolean, false))
       where mv.id = v_variant_id;
    else
      insert into public.menu_variants (menu_item_id, name, name_bn, price_minor, currency, is_available, sort_order, is_default)
      values (v_id, btrim(r.v ->> 'name'), nullif(btrim(coalesce(r.v ->> 'name_bn', '')), ''), (r.v ->> 'price_minor')::bigint,
              v_currency, coalesce((r.v ->> 'is_available')::boolean, true), i * 10,
              (not v_default_set and coalesce((r.v ->> 'is_default')::boolean, false)));
    end if;
    if not v_default_set and coalesce((r.v ->> 'is_default')::boolean, false) then v_default_set := true; end if;
  end loop;
  if not v_default_set then
    update public.menu_variants mv set is_default = true
     where mv.id = (select mv2.id from public.menu_variants mv2 where mv2.menu_item_id = v_id order by mv2.sort_order limit 1);
  end if;

  -- ---- tags
  delete from public.menu_item_allergens a where a.menu_item_id = v_id;
  insert into public.menu_item_allergens (menu_item_id, allergen_key)
  select distinct v_id, k from jsonb_array_elements_text(coalesce(p -> 'allergens', '[]'::jsonb)) k;
  delete from public.menu_item_dietary_tags d where d.menu_item_id = v_id;
  insert into public.menu_item_dietary_tags (menu_item_id, tag_key)
  select distinct v_id, k from jsonb_array_elements_text(coalesce(p -> 'dietary', '[]'::jsonb)) k;

  -- ---- ingredients (per-kitchen list, matched case-insensitively)
  delete from public.menu_item_ingredients mii where mii.menu_item_id = v_id;
  i := 0;
  for r in select btrim(x) as name from jsonb_array_elements_text(coalesce(p -> 'ingredients', '[]'::jsonb)) x where char_length(btrim(x)) between 1 and 80 loop
    i := i + 1;
    insert into public.ingredients (business_id, name) values (p_business_id, r.name)
    on conflict (business_id, lower(name)) do nothing;
    insert into public.menu_item_ingredients (menu_item_id, ingredient_id, sort_order)
    select v_id, ing.id, i * 10 from public.ingredients ing where ing.business_id = p_business_id and lower(ing.name) = lower(r.name)
    on conflict do nothing;
  end loop;

  -- ---- preorder rule
  if v_pre is null or jsonb_typeof(v_pre) <> 'object' then
    delete from public.preorder_rules pr where pr.menu_item_id = v_id;
  else
    insert into public.preorder_rules (menu_item_id, lead_time_minutes, cutoff_time, cutoff_days_before, allowed_weekdays, max_per_day)
    values (v_id, coalesce((v_pre ->> 'lead_time_minutes')::integer, 0), nullif(v_pre ->> 'cutoff_time', '')::time,
            coalesce((v_pre ->> 'cutoff_days_before')::integer, 0),
            case when jsonb_array_length(coalesce(v_pre -> 'allowed_weekdays', '[]'::jsonb)) = 0 then null
                 else (select array_agg(d::smallint order by d::smallint) from jsonb_array_elements_text(v_pre -> 'allowed_weekdays') d) end,
            nullif(v_pre ->> 'max_per_day', '')::integer)
    on conflict (menu_item_id) do update set
      lead_time_minutes = excluded.lead_time_minutes, cutoff_time = excluded.cutoff_time,
      cutoff_days_before = excluded.cutoff_days_before, allowed_weekdays = excluded.allowed_weekdays, max_per_day = excluded.max_per_day;
  end if;

  perform private.write_audit('menu.item_save', 'success', 'menu_item', v_id::text, jsonb_build_object('created', p_item_id is null));
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', (select mi.slug from public.menu_items mi where mi.id = v_id));
exception
  when invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'invalid');
end;
$$;

create or replace function public.set_menu_item_published(p_item_id uuid, p_published boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select mi.business_id from public.menu_items mi where mi.id = p_item_id and mi.deleted_at is null);
  v_err text := private.menu_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if coalesce(p_published, false) and not exists (select 1 from public.menu_variants mv where mv.menu_item_id = p_item_id and mv.is_available) then
    return jsonb_build_object('ok', false, 'error', 'no_available_variant');
  end if;
  update public.menu_items mi set is_published = coalesce(p_published, false),
    published_at = case when coalesce(p_published, false) then coalesce(mi.published_at, now()) else mi.published_at end
   where mi.id = p_item_id;
  perform private.write_audit('menu.item_publish', 'success', 'menu_item', p_item_id::text, jsonb_build_object('published', coalesce(p_published, false)));
  return jsonb_build_object('ok', true);
end;
$$;

/** Soft delete: the dish disappears from the menu; past orders keep their snapshot. */
create or replace function public.delete_menu_item(p_item_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select mi.business_id from public.menu_items mi where mi.id = p_item_id and mi.deleted_at is null);
  v_err text := private.menu_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  update public.menu_items mi set deleted_at = now(), is_published = false where mi.id = p_item_id;
  delete from public.cart_items ci where ci.menu_item_id = p_item_id;
  perform private.write_audit('menu.item_delete', 'success', 'menu_item', p_item_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

/** Remaining portions (general stock row). NULL = not tracked. Day-specific rows stay untouched. */
create or replace function public.set_menu_item_stock(p_item_id uuid, p_quantity integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select mi.business_id from public.menu_items mi where mi.id = p_item_id and mi.deleted_at is null);
  v_err text := private.menu_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if p_quantity is not null and p_quantity not between 0 and 100000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if p_quantity is null then
    delete from public.inventory_records ir where ir.menu_item_id = p_item_id and ir.on_date is null;
  else
    insert into public.inventory_records (menu_item_id, on_date, quantity) values (p_item_id, null, p_quantity)
    on conflict (menu_item_id, on_date) do update set quantity = excluded.quantity;
  end if;
  perform private.write_audit('menu.item_stock', 'success', 'menu_item', p_item_id::text, jsonb_build_object('quantity', p_quantity));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.set_menu_item_photo(p_item_id uuid, p_path text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select mi.business_id from public.menu_items mi where mi.id = p_item_id and mi.deleted_at is null);
  v_err text := private.menu_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if p_path is not null and (p_path not like v_business::text || '/' || p_item_id::text || '/%'
                             or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.menu_items mi set photo_path = p_path where mi.id = p_item_id;
  perform private.write_audit('menu.item_photo', 'success', 'menu_item', p_item_id::text, jsonb_build_object('removed', p_path is null));
  return jsonb_build_object('ok', true);
end;
$$;

/** Full editor view of one dish for members (incl. private max_per_day and stock). NULL for anyone else. */
create or replace function public.menu_editor_item(p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.menu_guard(mi.business_id) is not null then null else jsonb_build_object(
    'id', mi.id, 'business_id', mi.business_id, 'slug', mi.slug, 'name', mi.name, 'name_bn', mi.name_bn,
    'description', mi.description, 'description_bn', mi.description_bn, 'category_id', mi.category_id,
    'cuisine_key', mi.cuisine_key, 'portion_size', mi.portion_size, 'serves', mi.serves,
    'prep_time_minutes', mi.prep_time_minutes, 'min_quantity', mi.min_quantity,
    'offers_pickup', mi.offers_pickup, 'offers_delivery', mi.offers_delivery,
    'is_published', mi.is_published, 'photo_path', mi.photo_path,
    'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'name_bn', v.name_bn, 'price_minor', v.price_minor,
                                 'is_default', v.is_default, 'is_available', v.is_available) order by v.sort_order)
                            from public.menu_variants v where v.menu_item_id = mi.id), '[]'::jsonb),
    'allergens', coalesce((select jsonb_agg(a.allergen_key order by a.allergen_key) from public.menu_item_allergens a where a.menu_item_id = mi.id), '[]'::jsonb),
    'dietary', coalesce((select jsonb_agg(d.tag_key order by d.tag_key) from public.menu_item_dietary_tags d where d.menu_item_id = mi.id), '[]'::jsonb),
    'ingredients', coalesce((select jsonb_agg(i.name order by mii.sort_order) from public.menu_item_ingredients mii
                               join public.ingredients i on i.id = mii.ingredient_id where mii.menu_item_id = mi.id), '[]'::jsonb),
    'preorder', (select jsonb_build_object('lead_time_minutes', pr.lead_time_minutes, 'cutoff_time', to_char(pr.cutoff_time, 'HH24:MI'),
                                           'cutoff_days_before', pr.cutoff_days_before, 'allowed_weekdays', pr.allowed_weekdays, 'max_per_day', pr.max_per_day)
                   from public.preorder_rules pr where pr.menu_item_id = mi.id),
    'stock', (select ir.quantity from public.inventory_records ir where ir.menu_item_id = mi.id and ir.on_date is null)
  ) end
  from public.menu_items mi where mi.id = p_item_id and mi.deleted_at is null;
$$;

-- ---------------------------------------------------------------- grants (ADR-013)
revoke execute on function public.save_menu_category(uuid, uuid, text, text, integer) from public;
revoke execute on function public.delete_menu_category(uuid) from public;
revoke execute on function public.save_menu_item(uuid, uuid, jsonb) from public;
revoke execute on function public.set_menu_item_published(uuid, boolean) from public;
revoke execute on function public.delete_menu_item(uuid) from public;
revoke execute on function public.set_menu_item_stock(uuid, integer) from public;
revoke execute on function public.set_menu_item_photo(uuid, text) from public;
revoke execute on function public.menu_editor_item(uuid) from public;
grant execute on function public.save_menu_category(uuid, uuid, text, text, integer) to authenticated, service_role;
grant execute on function public.delete_menu_category(uuid) to authenticated, service_role;
grant execute on function public.save_menu_item(uuid, uuid, jsonb) to authenticated, service_role;
grant execute on function public.set_menu_item_published(uuid, boolean) to authenticated, service_role;
grant execute on function public.delete_menu_item(uuid) to authenticated, service_role;
grant execute on function public.set_menu_item_stock(uuid, integer) to authenticated, service_role;
grant execute on function public.set_menu_item_photo(uuid, text) to authenticated, service_role;
grant execute on function public.menu_editor_item(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- search_dishes returns the kitchen's photo
-- Same as 0009 plus `photo_path` (return type changes, so drop + create).
drop function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer);
create or replace function public.search_dishes(
  p_query text default null,
  p_cuisines text[] default null,
  p_categories text[] default null,
  p_dietary text[] default null,
  p_exclude_allergens text[] default null,
  p_currency text default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_availability text default null,
  p_fulfilment text default null,
  p_max_prep integer default null,
  p_kitchen text default null,
  p_slugs text[] default null,
  p_sort text default 'relevance',
  p_limit integer default 24,
  p_offset integer default 0
) returns table (
  id uuid,
  slug text,
  name text,
  name_bn text,
  description text,
  description_bn text,
  cuisine_key text,
  category text,
  portion_size text,
  serves smallint,
  prep_time_minutes integer,
  min_quantity integer,
  offers_pickup boolean,
  offers_delivery boolean,
  kitchen_slug text,
  kitchen_name text,
  kitchen_city text,
  kitchen_time_zone text,
  is_sample boolean,
  price_minor bigint,
  currency char(3),
  variant_count integer,
  dietary text[],
  allergens text[],
  availability jsonb,
  photo_path text,
  score real,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_tsq tsquery;
  v_like text;
  v_cur char(3) := nullif(left(upper(btrim(coalesce(p_currency, ''))), 3), '');
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 10000);
begin
  if v_q is not null then
    v_q := left(v_q, 100);
    v_tsq := websearch_to_tsquery('simple', v_q);
    v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  if p_sort is null or p_sort not in ('relevance', 'price_asc', 'price_desc', 'newest', 'name') then
    p_sort := 'relevance';
  end if;

  return query
  with base as (
    select
      mi.id, mi.slug, mi.name, mi.name_bn, mi.description, mi.description_bn, mi.cuisine_key,
      c.name as category, mi.portion_size, mi.serves, mi.prep_time_minutes, mi.min_quantity,
      mi.offers_pickup, mi.offers_delivery, mi.published_at, mi.photo_path,
      b.slug as kitchen_slug, b.name as kitchen_name, b.city as kitchen_city,
      b.time_zone as kitchen_time_zone, b.is_demo as is_sample, b.currency,
      (select min(v.price_minor) from public.menu_variants v where v.menu_item_id = mi.id and v.is_available) as price_minor,
      (select count(*)::integer from public.menu_variants v where v.menu_item_id = mi.id and v.is_available) as variant_count,
      coalesce((select array_agg(t.tag_key order by t.tag_key) from public.menu_item_dietary_tags t where t.menu_item_id = mi.id), '{}') as dietary,
      coalesce((select array_agg(a.allergen_key order by a.allergen_key) from public.menu_item_allergens a where a.menu_item_id = mi.id), '{}') as allergens,
      (case when v_q is null then 0 else
          ts_rank(mi.search, v_tsq) * 2
          + greatest(extensions.word_similarity(v_q, mi.name), extensions.word_similarity(v_q, coalesce(mi.name_bn, '')))
          + case when b.name ilike v_like then 0.6 else 0 end
          + case when cu.name_en ilike v_like or cu.name_bn ilike v_like then 0.4 else 0 end
       end)::real as score
    from public.menu_items mi
    join public.businesses b on b.id = mi.business_id
    left join public.menu_categories c on c.id = mi.category_id
    left join public.cuisines cu on cu.key = mi.cuisine_key
    where mi.is_published and mi.deleted_at is null
      and b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'
      and (v_q is null
           or mi.search @@ v_tsq
           or mi.name ilike v_like or coalesce(mi.name_bn, '') ilike v_like
           or extensions.word_similarity(v_q, mi.name) > 0.35
           or extensions.word_similarity(v_q, coalesce(mi.name_bn, '')) > 0.35
           or b.name ilike v_like or extensions.word_similarity(v_q, b.name) > 0.45
           or cu.name_en ilike v_like or cu.name_bn ilike v_like)
      and (coalesce(cardinality(p_cuisines), 0) = 0 or mi.cuisine_key = any (p_cuisines))
      and (coalesce(cardinality(p_categories), 0) = 0
           or lower(c.name) = any (select lower(x) from unnest(p_categories) x))
      and (coalesce(cardinality(p_dietary), 0) = 0
           or (select count(distinct t.tag_key) from public.menu_item_dietary_tags t
                where t.menu_item_id = mi.id and t.tag_key = any (p_dietary))
              = (select count(distinct x) from unnest(p_dietary) x))
      and (coalesce(cardinality(p_exclude_allergens), 0) = 0
           or not exists (select 1 from public.menu_item_allergens a
                           where a.menu_item_id = mi.id and a.allergen_key = any (p_exclude_allergens)))
      and (v_cur is null or b.currency = v_cur)
      and (p_fulfilment is null
           or (p_fulfilment = 'pickup' and mi.offers_pickup)
           or (p_fulfilment = 'delivery' and mi.offers_delivery))
      and (p_max_prep is null or mi.prep_time_minutes <= p_max_prep)
      and (p_kitchen is null or b.slug = p_kitchen)
      and (coalesce(cardinality(p_slugs), 0) = 0 or mi.slug = any (p_slugs))
  ),
  priced as (
    select * from base
     where base.price_minor is not null
       and (v_cur is null or p_min_price is null or base.price_minor >= p_min_price)
       and (v_cur is null or p_max_price is null or base.price_minor <= p_max_price)
  ),
  avail as (
    select priced.*,
           case when p_availability is not null then public.item_availability(priced.id) end as av
      from priced
  ),
  filtered as (
    select * from avail
     where p_availability is null
        or (p_availability = 'today' and avail.av ->> 'status' = 'available_today')
        or (p_availability = 'orderable' and avail.av ->> 'status' in ('available_today', 'preorder'))
  ),
  page as (
    select f.*, count(*) over () as total_count
      from filtered f
     order by
       case when coalesce(cardinality(p_slugs), 0) > 0 then array_position(p_slugs, f.slug) end asc nulls last,
       case when p_sort = 'relevance' and v_q is not null then f.score end desc nulls last,
       case when p_sort = 'price_asc' then f.price_minor end asc nulls last,
       case when p_sort = 'price_desc' then f.price_minor end desc nulls last,
       case when p_sort = 'newest' then f.published_at end desc nulls last,
       f.name asc, f.slug asc
     limit v_limit offset v_offset
  )
  select page.id, page.slug, page.name, page.name_bn, page.description, page.description_bn,
         page.cuisine_key, page.category, page.portion_size, page.serves, page.prep_time_minutes,
         page.min_quantity, page.offers_pickup, page.offers_delivery,
         page.kitchen_slug, page.kitchen_name, page.kitchen_city, page.kitchen_time_zone, page.is_sample,
         page.price_minor, page.currency, page.variant_count, page.dietary, page.allergens,
         coalesce(page.av, public.item_availability(page.id)) as availability,
         page.photo_path,
         page.score, page.total_count
    from page
   order by
     case when coalesce(cardinality(p_slugs), 0) > 0 then array_position(p_slugs, page.slug) end asc nulls last,
     case when p_sort = 'relevance' and v_q is not null then page.score end desc nulls last,
     case when p_sort = 'price_asc' then page.price_minor end asc nulls last,
     case when p_sort = 'price_desc' then page.price_minor end desc nulls last,
     case when p_sort = 'newest' then page.published_at end desc nulls last,
     page.name asc, page.slug asc;
end;
$$;
revoke execute on function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer) from public;
grant execute on function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- storage (Supabase only)
-- The PGlite test harness has no `storage` schema, so this block is skipped there;
-- on the hosted project it creates the bucket and member-only write policies.
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('menu-photos', 'menu-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$create policy menu_photos_member_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'menu-photos'
                  and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
                  and private.is_business_member(((storage.foldername(name))[1])::uuid)
                  and private.has_permission('menu.manage_own'))$p$;
    execute $p$create policy menu_photos_member_delete on storage.objects for delete to authenticated
      using (bucket_id = 'menu-photos'
             and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             and private.is_business_member(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end;
$storage$;
