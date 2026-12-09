-- =====================================================================
-- KhaiKhai AI · 0014 kitchen dashboard: settings, hours, closures
-- =====================================================================
-- Phase 3 · Milestone 1. Kitchen members manage their own kitchen from /app:
--   * kitchen_settings(): the Phase 3 prerequisite from 0009 — members READ their
--     private columns (daily_order_limit, closure reasons) through this membership-
--     checked SECURITY DEFINER function. The columns stay ungranted (ADR-014).
--   * update_kitchen_profile(): owner-only (business.manage_own), validated, audited.
--   * set_weekly_hours(), add_closure(), remove_closure(): members with
--     availability.manage_own. Hours are replaced as a whole week, validated
--     (no overlaps, ≤ 3 windows a day).
--   * submit_kitchen_for_review(): draft → pending_review (approval is Phase 5 moderation).
-- Denials return {ok:false, error} after an audit row, never raise (ADR-010).

create or replace function public.kitchen_settings(p_business_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return null;
  end if;
  select jsonb_build_object(
    'id', b.id, 'slug', b.slug, 'name', b.name, 'tagline', b.tagline, 'description', b.description, 'story', b.story,
    'city', b.city, 'country_code', b.country_code, 'currency', b.currency, 'time_zone', b.time_zone,
    'status', b.status, 'accepting_orders', b.accepting_orders, 'temporarily_closed', b.temporarily_closed,
    'is_demo', b.is_demo, 'is_owner', private.is_business_member(b.id, true),
    'cuisine_tags', coalesce(cb.cuisine_tags, '{}'), 'offers_pickup', coalesce(cb.offers_pickup, true),
    'offers_delivery', coalesce(cb.offers_delivery, false), 'delivery_fee_minor', coalesce(cb.delivery_fee_minor, 0),
    'default_lead_time_minutes', coalesce(cb.default_lead_time_minutes, 120), 'daily_order_limit', cb.daily_order_limit,
    'hours', coalesce((select jsonb_agg(jsonb_build_object('weekday', a.weekday, 'opens', to_char(a.opens_at, 'HH24:MI'), 'closes', to_char(a.closes_at, 'HH24:MI'))
                               order by a.weekday, a.opens_at)
                         from public.chef_availability a where a.business_id = b.id), '[]'::jsonb),
    'closures', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'starts_on', c.starts_on, 'ends_on', c.ends_on, 'reason', c.reason)
                                  order by c.starts_on)
                            from public.business_closures c where c.business_id = b.id and c.ends_on >= current_date - 1), '[]'::jsonb)
  ) into v
    from public.businesses b left join public.chef_businesses cb on cb.business_id = b.id
   where b.id = p_business_id and b.deleted_at is null;
  return v;
end;
$$;

create or replace function public.update_kitchen_profile(p_business_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_tags text[];
  v_pickup boolean := coalesce((p ->> 'offers_pickup')::boolean, true);
  v_delivery boolean := coalesce((p ->> 'offers_delivery')::boolean, false);
  v_fee bigint := coalesce((p ->> 'delivery_fee_minor')::bigint, 0);
  v_lead integer := coalesce((p ->> 'default_lead_time_minutes')::integer, 120);
  v_limit integer := nullif(p ->> 'daily_order_limit', '')::integer;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.is_business_member(p_business_id, true) or not private.has_permission('business.manage_own') then
    perform private.write_audit('kitchen.profile_update', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select coalesce(array_agg(x), '{}') into v_tags from jsonb_array_elements_text(coalesce(p -> 'cuisine_tags', '[]'::jsonb)) x;
  if char_length(v_name) not between 2 and 100
     or char_length(coalesce(p ->> 'tagline', '')) > 160
     or char_length(coalesce(p ->> 'description', '')) > 4000
     or char_length(coalesce(p ->> 'story', '')) > 8000
     or char_length(coalesce(p ->> 'city', '')) > 80
     or cardinality(v_tags) > 5
     or exists (select 1 from unnest(v_tags) t where not exists (select 1 from public.cuisines c where c.key = t and c.is_active))
     or not (v_pickup or v_delivery)
     or v_fee not between 0 and 100000000
     or v_lead not between 0 and 20160
     or (v_limit is not null and v_limit not between 1 and 1000) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  update public.businesses b set
    name = v_name,
    tagline = nullif(btrim(coalesce(p ->> 'tagline', '')), ''),
    description = nullif(btrim(coalesce(p ->> 'description', '')), ''),
    story = nullif(btrim(coalesce(p ->> 'story', '')), ''),
    city = nullif(btrim(coalesce(p ->> 'city', '')), ''),
    accepting_orders = coalesce((p ->> 'accepting_orders')::boolean, b.accepting_orders),
    temporarily_closed = coalesce((p ->> 'temporarily_closed')::boolean, b.temporarily_closed)
   where b.id = p_business_id;
  insert into public.chef_businesses (business_id) values (p_business_id) on conflict (business_id) do nothing;
  update public.chef_businesses cb set
    cuisine_tags = v_tags, offers_pickup = v_pickup, offers_delivery = v_delivery,
    delivery_fee_minor = v_fee, default_lead_time_minutes = v_lead, daily_order_limit = v_limit
   where cb.business_id = p_business_id;
  perform private.write_audit('kitchen.profile_update', 'success', 'business', p_business_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
exception
  when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'error', 'invalid');
end;
$$;

create or replace function public.set_weekly_hours(p_business_id uuid, p_hours jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('availability.manage_own') then
    perform private.write_audit('kitchen.hours_update', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 21 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  create temporary table if not exists pg_temp.new_hours (weekday smallint, opens time, closes time) on commit drop;
  delete from pg_temp.new_hours;
  insert into pg_temp.new_hours
  select (h ->> 'weekday')::smallint, (h ->> 'opens')::time, (h ->> 'closes')::time from jsonb_array_elements(p_hours) h;
  if exists (select 1 from pg_temp.new_hours where weekday not between 1 and 7 or opens is null or closes is null or opens >= closes)
     or exists (select 1 from pg_temp.new_hours group by weekday having count(*) > 3)
     or exists (select 1 from pg_temp.new_hours a join pg_temp.new_hours b
                  on a.weekday = b.weekday and (a.opens, a.closes) <> (b.opens, b.closes)
                 where a.opens < b.closes and b.opens < a.closes) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  delete from public.chef_availability a where a.business_id = p_business_id;
  for r in select distinct weekday, opens, closes from pg_temp.new_hours loop
    insert into public.chef_availability (business_id, weekday, opens_at, closes_at) values (p_business_id, r.weekday, r.opens, r.closes);
  end loop;
  perform private.write_audit('kitchen.hours_update', 'success', 'business', p_business_id::text,
    jsonb_build_object('windows', jsonb_array_length(p_hours)));
  return jsonb_build_object('ok', true);
exception
  when invalid_datetime_format or invalid_text_representation or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'invalid');
end;
$$;

create or replace function public.add_closure(p_business_id uuid, p_starts date, p_ends date, p_reason text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('availability.manage_own') then
    perform private.write_audit('kitchen.closure_add', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_starts is null or p_ends is null or p_ends < p_starts or p_starts < current_date - 1
     or p_ends > current_date + 366 or char_length(coalesce(v_reason, '')) > 200 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.business_closures (business_id, starts_on, ends_on, reason) values (p_business_id, p_starts, p_ends, v_reason);
  perform private.write_audit('kitchen.closure_add', 'success', 'business', p_business_id::text,
    jsonb_build_object('starts_on', p_starts, 'ends_on', p_ends));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_closure(p_closure_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select c.business_id into v_business from public.business_closures c where c.id = p_closure_id;
  if (select auth.uid()) is null or v_business is null or not private.is_business_member(v_business) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('availability.manage_own') then
    perform private.write_audit('kitchen.closure_remove', 'denied', 'business', v_business::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  delete from public.business_closures c where c.id = p_closure_id;
  perform private.write_audit('kitchen.closure_remove', 'success', 'business', v_business::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.submit_kitchen_for_review(p_business_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status public.business_status;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id, true) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select b.status into v_status from public.businesses b where b.id = p_business_id for update;
  if v_status <> 'draft' then
    return jsonb_build_object('ok', false, 'error', 'invalid_transition');
  end if;
  if not exists (select 1 from public.chef_availability a where a.business_id = p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'hours_required');
  end if;
  update public.businesses b set status = 'pending_review' where b.id = p_business_id;
  perform private.write_audit('kitchen.submitted_for_review', 'success', 'business', p_business_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.kitchen_settings(uuid) from public;
revoke execute on function public.update_kitchen_profile(uuid, jsonb) from public;
revoke execute on function public.set_weekly_hours(uuid, jsonb) from public;
revoke execute on function public.add_closure(uuid, date, date, text) from public;
revoke execute on function public.remove_closure(uuid) from public;
revoke execute on function public.submit_kitchen_for_review(uuid) from public;
grant execute on function public.kitchen_settings(uuid) to authenticated, service_role;
grant execute on function public.update_kitchen_profile(uuid, jsonb) to authenticated, service_role;
grant execute on function public.set_weekly_hours(uuid, jsonb) to authenticated, service_role;
grant execute on function public.add_closure(uuid, date, date, text) to authenticated, service_role;
grant execute on function public.remove_closure(uuid) to authenticated, service_role;
grant execute on function public.submit_kitchen_for_review(uuid) to authenticated, service_role;
