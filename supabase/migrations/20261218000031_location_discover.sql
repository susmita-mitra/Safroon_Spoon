-- 0031 Location-wise discover (2026-12-18, owner request).
-- Each kitchen gets a Bangladesh district + a free-text area (e.g. Uttara).
-- /discover filters by district and lists the customer's own area first.
-- Location and cuisine stay separate: a Dhaka kitchen cooking Sylheti food is
-- found by choosing Dhaka; choosing Sylhet shows kitchens that are in Sylhet.

alter table public.businesses
  add column district_key text references public.bd_districts (key),
  add column area text check (area is null or char_length(area) between 2 and 60);
create index businesses_district_idx on public.businesses (district_key) where deleted_at is null;
comment on column public.businesses.district_key is 'Bangladesh district (zila) the kitchen cooks in; drives location-wise discover.';
comment on column public.businesses.area is 'Neighbourhood / thana, free text (e.g. Uttara). Shown on cards; same-area kitchens list first.';
-- Public storefront columns (0009 made businesses column-scoped for anon/authenticated).
grant select (district_key, area) on public.businesses to anon, authenticated;

-- New and edited kitchens: when no district is set, take it from the city text
-- if that names a district (English or Bengali), e.g. "Sylhet" / "সিলেট" -> sylhet.
create or replace function private.business_district_from_city()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.district_key is null and new.country_code = 'BD' and new.city is not null then
    select d.key into new.district_key
      from public.bd_districts d
     where lower(d.name_en) = lower(btrim(new.city)) or d.name_bn = btrim(new.city)
     limit 1;
  end if;
  return new;
end;
$$;
create trigger businesses_district_from_city
  before insert or update of city on public.businesses
  for each row execute function private.business_district_from_city();

-- Backfill existing kitchens the same way.
update public.businesses b
   set district_key = d.key
  from public.bd_districts d
 where b.district_key is null and b.country_code = 'BD'
   and (lower(btrim(b.city)) = lower(d.name_en) or btrim(b.city) = d.name_bn);

-- ---------------------------------------------------------------- search_dishes: + p_district, p_area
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
  p_offset integer default 0,
  p_district text default null,
  p_area text default null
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
  kitchen_area text,
  kitchen_district text,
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
  v_area text := nullif(lower(btrim(coalesce(p_area, ''))), '');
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
      b.slug as kitchen_slug, b.name as kitchen_name, b.city as kitchen_city, b.area as kitchen_area, b.district_key as kitchen_district,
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
      and (p_district is null or b.district_key = p_district)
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
       case when p_sort = 'relevance' and v_area is not null then (lower(coalesce(f.kitchen_area, '')) = v_area)::integer end desc nulls last,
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
         page.kitchen_slug, page.kitchen_name, page.kitchen_city, page.kitchen_area, page.kitchen_district, page.kitchen_time_zone, page.is_sample,
         page.price_minor, page.currency, page.variant_count, page.dietary, page.allergens,
         coalesce(page.av, public.item_availability(page.id)) as availability,
         page.photo_path,
         page.score, page.total_count
    from page
   order by
     case when coalesce(cardinality(p_slugs), 0) > 0 then array_position(p_slugs, page.slug) end asc nulls last,
     case when p_sort = 'relevance' and v_area is not null then (lower(coalesce(page.kitchen_area, '')) = v_area)::integer end desc nulls last,
     case when p_sort = 'relevance' and v_q is not null then page.score end desc nulls last,
     case when p_sort = 'price_asc' then page.price_minor end asc nulls last,
     case when p_sort = 'price_desc' then page.price_minor end desc nulls last,
     case when p_sort = 'newest' then page.published_at end desc nulls last,
     page.name asc, page.slug asc;
end;
$$;
revoke execute on function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer, text, text) from public;
grant execute on function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer, text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- list_kitchens: + p_district, area in output
drop function public.list_kitchens(text, text, integer, integer);
create or replace function public.list_kitchens(
  p_query text default null,
  p_cuisine text default null,
  p_limit integer default 24,
  p_offset integer default 0,
  p_district text default null
) returns table (
  slug text,
  name text,
  tagline text,
  city text,
  area text,
  district_key text,
  country_code char(2),
  currency char(3),
  cuisine_tags text[],
  offers_pickup boolean,
  offers_delivery boolean,
  is_sample boolean,
  temporarily_closed boolean,
  dish_count integer,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_like text;
begin
  if v_q is not null then
    v_q := left(v_q, 100);
    v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return query
  select b.slug, b.name, b.tagline, b.city, b.area, b.district_key, b.country_code, b.currency,
         cb.cuisine_tags, cb.offers_pickup, cb.offers_delivery, b.is_demo, b.temporarily_closed,
         (select count(*)::integer from public.menu_items mi
           where mi.business_id = b.id and mi.is_published and mi.deleted_at is null) as dish_count,
         count(*) over () as total_count
    from public.businesses b
    join public.chef_businesses cb on cb.business_id = b.id
   where b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'
     and (v_q is null or b.name ilike v_like or coalesce(b.tagline, '') ilike v_like
          or coalesce(b.city, '') ilike v_like or coalesce(b.area, '') ilike v_like
          or extensions.word_similarity(v_q, b.name) > 0.45)
     and (p_cuisine is null or p_cuisine = any (cb.cuisine_tags))
     and (p_district is null or b.district_key = p_district)
   order by b.name, b.slug
   limit least(greatest(coalesce(p_limit, 24), 1), 48)
   offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;
revoke execute on function public.list_kitchens(text, text, integer, integer, text) from public;
grant execute on function public.list_kitchens(text, text, integer, integer, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- owner sets the kitchen's location
create or replace function public.set_kitchen_location(p_business_id uuid, p_district_key text, p_area text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_area text := nullif(btrim(coalesce(p_area, '')), '');
  v_district text := nullif(btrim(coalesce(p_district_key, '')), '');
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.is_business_member(p_business_id, true) or not private.has_permission('business.manage_own') then
    perform private.write_audit('kitchen.location_update', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if (v_district is not null and not exists (select 1 from public.bd_districts d where d.key = v_district))
     or (v_area is not null and char_length(v_area) not between 2 and 60) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.businesses b set district_key = v_district, area = v_area where b.id = p_business_id;
  perform private.write_audit('kitchen.location_update', 'success', 'business', p_business_id::text,
    jsonb_build_object('district', v_district));
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.set_kitchen_location(uuid, text, text) from public;
grant execute on function public.set_kitchen_location(uuid, text, text) to authenticated, service_role;
