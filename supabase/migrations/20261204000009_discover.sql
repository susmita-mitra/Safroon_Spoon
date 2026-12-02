-- =====================================================================
-- KhaiKhai AI · 0009 discover: column privacy, search, facets, kitchens
-- =====================================================================
-- 1. PRIVACY FIX (found in M2 review, verified live 2026-12-02): anon had
--    table-wide SELECT on businesses / chef_businesses / preorder_rules, so
--    owner ids and capacity limits were publicly readable. RLS filters ROWS,
--    not COLUMNS — public access is now column-scoped.
-- 2. Public discovery functions run as SECURITY INVOKER: RLS still decides
--    what a caller can see; the functions additionally restrict to the
--    PUBLIC view (published items of active home-chef kitchens) so members
--    never see their own drafts mixed into public search.
-- 3. Editorial "featured" list is configuration data (platform_settings).

-- ---------------------------------------------------------------- 1. column privacy
-- Column grants apply to a ROLE, not a row, so a private column is hidden
-- from every anon/authenticated caller (members and admins included).
-- Legitimate internal reads go through SECURITY DEFINER functions that check
-- membership/permission (Phase 3 chef dashboard, Phase 5 admin tools).
-- RLS policies and membership checks never read these columns.

-- Security review finding A: authenticated users could read owner ids too.
revoke select on public.businesses from anon, authenticated;
grant select (id, kind, slug, name, tagline, description, story, city, country_code, currency,
  time_zone, status, accepting_orders, temporarily_closed, is_demo, created_at, updated_at, deleted_at)
  on public.businesses to anon, authenticated;       -- not: owner_id (admin access: Phase 5 function)

revoke select on public.chef_businesses from anon, authenticated;
grant select (business_id, cuisine_tags, offers_pickup, offers_delivery, default_lead_time_minutes, updated_at)
  on public.chef_businesses to anon, authenticated;  -- not: daily_order_limit (capacity)
-- Owners keep UPDATE on chef_businesses (0005 grant + owner-only RLS policy),
-- so they can still change daily_order_limit; reading it back is Phase 3.

revoke select on public.preorder_rules from anon, authenticated;
grant select (menu_item_id, lead_time_minutes, cutoff_time, cutoff_days_before, allowed_weekdays, updated_at)
  on public.preorder_rules to anon, authenticated;   -- not: max_per_day (capacity)

-- Security review finding C: closure reasons are free text a chef writes and
-- may be personal (e.g. health, family). Public sees dates only.
revoke select on public.business_closures from anon, authenticated;
grant select (id, business_id, starts_on, ends_on, created_at)
  on public.business_closures to anon, authenticated; -- not: reason

-- service_role keeps full access to every column (0005/0007).
-- Phase 3: the chef dashboard MUST read daily_order_limit, max_per_day and
-- closure reasons through a membership-checked SECURITY DEFINER function.

-- ---------------------------------------------------------------- 2. featured config
insert into public.platform_settings (key, value, description, is_public) values
  ('discover.featured_dishes', '[]', 'Editorially featured dish slugs on /discover (ordered). Empty = no featured row.', true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------- 3. search
/**
 * Public dish search. All filters combine (AND). Within multi-value filters:
 *   cuisines / categories → ANY of; dietary → ALL of; exclude_allergens → NONE of.
 * Price bounds apply only together with a currency (no cross-currency compare).
 * availability: 'today' = orderable for today · 'orderable' = not sold out/closed.
 * Availability is computed only when filtering by it, and for the returned page.
 * p_slugs: restrict to these dishes, returned in the given order (editorial rows).
 */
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
      mi.offers_pickup, mi.offers_delivery, mi.published_at,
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
grant execute on function public.search_dishes(text, text[], text[], text[], text[], text, bigint, bigint, text, text, integer, text, text[], text, integer, integer)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------- 4. facets
/** Counts for filter UI, over the public catalogue only. */
create or replace function public.discover_facets()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with pub as (
    select mi.id, mi.cuisine_key, lower(c.name) as cat_key, c.name as cat_name, b.currency,
           (select min(v.price_minor) from public.menu_variants v where v.menu_item_id = mi.id and v.is_available) as price
      from public.menu_items mi
      join public.businesses b on b.id = mi.business_id
      left join public.menu_categories c on c.id = mi.category_id
     where mi.is_published and mi.deleted_at is null and b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'
  )
  select jsonb_build_object(
    'dish_count', (select count(*) from pub),
    'kitchen_count', (select count(*) from public.businesses b
                       where b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'),
    'cuisines', coalesce((
      select jsonb_agg(jsonb_build_object('key', cu.key, 'name_en', cu.name_en, 'name_bn', cu.name_bn,
                                          'palette', to_jsonb(cu.palette), 'count', x.n) order by cu.sort_order)
        from public.cuisines cu
        join (select cuisine_key, count(*) n from pub group by cuisine_key) x on x.cuisine_key = cu.key
       where cu.is_active), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('key', g.cat_key, 'name', g.cat_name, 'count', g.n) order by g.cat_name)
        from (select cat_key, min(cat_name) cat_name, count(*) n from pub where cat_key is not null group by cat_key) g), '[]'::jsonb),
    'dietary', coalesce((
      select jsonb_agg(jsonb_build_object('key', d.key, 'name_en', d.name_en, 'name_bn', d.name_bn, 'count', x.n) order by d.sort_order)
        from public.dietary_tags d
        join (select t.tag_key, count(*) n from public.menu_item_dietary_tags t join pub on pub.id = t.menu_item_id group by t.tag_key) x
          on x.tag_key = d.key), '[]'::jsonb),
    'allergens', coalesce((
      select jsonb_agg(jsonb_build_object('key', a.key, 'name_en', a.name_en, 'name_bn', a.name_bn) order by a.sort_order)
        from public.allergens a), '[]'::jsonb),
    'currencies', coalesce((
      select jsonb_agg(jsonb_build_object('code', g.currency, 'count', g.n, 'min', g.lo, 'max', g.hi) order by g.n desc)
        from (select currency, count(*) n, min(price) lo, max(price) hi from pub where price is not null group by currency) g), '[]'::jsonb)
  );
$$;
revoke execute on function public.discover_facets() from public;
grant execute on function public.discover_facets() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- 5. kitchens
/** Public kitchen directory (active home-chef kitchens) with public dish counts. */
create or replace function public.list_kitchens(
  p_query text default null,
  p_cuisine text default null,
  p_limit integer default 24,
  p_offset integer default 0
) returns table (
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
  select b.slug, b.name, b.tagline, b.city, b.country_code, b.currency,
         cb.cuisine_tags, cb.offers_pickup, cb.offers_delivery, b.is_demo, b.temporarily_closed,
         (select count(*)::integer from public.menu_items mi
           where mi.business_id = b.id and mi.is_published and mi.deleted_at is null) as dish_count,
         count(*) over () as total_count
    from public.businesses b
    join public.chef_businesses cb on cb.business_id = b.id
   where b.status = 'active' and b.deleted_at is null and b.kind = 'home_chef'
     and (v_q is null or b.name ilike v_like or coalesce(b.tagline, '') ilike v_like
          or coalesce(b.city, '') ilike v_like or extensions.word_similarity(v_q, b.name) > 0.45)
     and (p_cuisine is null or p_cuisine = any (cb.cuisine_tags))
   order by b.name, b.slug
   limit least(greatest(coalesce(p_limit, 24), 1), 48)
   offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;
revoke execute on function public.list_kitchens(text, text, integer, integer) from public;
grant execute on function public.list_kitchens(text, text, integer, integer) to anon, authenticated, service_role;
