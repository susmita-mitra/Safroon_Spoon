-- =====================================================================
-- KhaiKhai AI · 0019 delivery (Phase 3 · Milestone 5, spec §12)
-- =====================================================================
-- Owner decisions (2026-12-15): kitchen self-delivery OR a SIMULATED courier (same tracking
-- states; the simulated courier is advanced by the kitchen and always labelled "Simulated" —
-- no real courier integration exists); two-pin map (kitchen + drop-off), no live GPS.
--
-- * kitchen_delivery_settings — delivery window length + optional kitchen pin. PRIVATE
--   (chef_businesses is public, so the pin must not live there). The pin is shown only to
--   the kitchen's members and to the customer of one of its delivery orders.
-- * delivery_records — one per delivery order: mode, courier label, window, status.
-- * delivery_events — every tracking step with note and side.
-- Status: assigned → picked_up → on_the_way → delivered; picked_up|on_the_way → failed;
--         failed → assigned (retry, via assign_delivery) | returned.
-- The order follows the delivery: picked_up moves preparing → out_for_delivery; delivered
-- completes the order; returned cancels it (payment voided / simulated refund; food was
-- cooked, so stock is not restored). update_order_status therefore refuses those two order
-- moves for delivery orders ('use_delivery') so the two can never disagree.

-- ---------------------------------------------------------------- 1. settings (private)
create table public.kitchen_delivery_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  window_minutes smallint not null default 30 check (window_minutes between 10 and 240),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);
comment on table public.kitchen_delivery_settings is 'Delivery window + optional kitchen pin. Members only; the pin reaches a customer only through delivery_tracking() for their own order.';
create trigger kitchen_delivery_settings_updated_at before update on public.kitchen_delivery_settings
  for each row execute function private.set_updated_at();
alter table public.kitchen_delivery_settings enable row level security;
create policy kitchen_delivery_settings_member_read on public.kitchen_delivery_settings for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.kitchen_delivery_settings to authenticated;
grant all on public.kitchen_delivery_settings to service_role;

-- ---------------------------------------------------------------- 2. records + events
create table public.delivery_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  mode text not null check (mode in ('self', 'simulated_courier')),
  is_simulated boolean not null generated always as (mode = 'simulated_courier') stored,
  courier_name text check (char_length(courier_name) <= 60),
  status text not null check (status in ('assigned', 'picked_up', 'on_the_way', 'delivered', 'failed', 'returned')),
  window_start timestamptz not null,
  window_end timestamptz not null,
  failure_reason text check (char_length(failure_reason) <= 300),
  attempts smallint not null default 1 check (attempts between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (window_end > window_start)
);
comment on table public.delivery_records is 'Delivery tracking per order. mode=simulated_courier is a SIMULATION (no courier company is involved).';
create index delivery_records_business_idx on public.delivery_records (business_id, status);
create trigger delivery_records_updated_at before update on public.delivery_records
  for each row execute function private.set_updated_at();
alter table public.delivery_records enable row level security;
create policy delivery_records_party_read on public.delivery_records for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id)); -- orders RLS: customer or kitchen member
grant select on public.delivery_records to authenticated;
grant all on public.delivery_records to service_role;

create table public.delivery_events (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.delivery_records (id) on delete cascade,
  status text not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index delivery_events_delivery_idx on public.delivery_events (delivery_id, id);
alter table public.delivery_events enable row level security;
create policy delivery_events_party_read on public.delivery_events for select to authenticated
  using (exists (select 1 from public.delivery_records d where d.id = delivery_id));
grant select on public.delivery_events to authenticated;
grant all on public.delivery_events to service_role;

-- Orders already out for delivery before this migration: the kitchen was delivering itself.
insert into public.delivery_records (order_id, business_id, mode, status, window_start, window_end)
select o.id, o.business_id, 'self', 'on_the_way', o.scheduled_for, o.scheduled_for + interval '30 minutes'
  from public.orders o where o.status = 'out_for_delivery' and o.fulfilment = 'delivery';
insert into public.delivery_events (delivery_id, status, note)
select d.id, 'on_the_way', 'Recorded when delivery tracking was introduced' from public.delivery_records d;

-- ---------------------------------------------------------------- 3. guard
/** Locks the order and checks the caller may run its delivery. NULL = ok. */
create or replace function private.delivery_guard(p_order public.orders)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_order.id is null or not private.is_business_member(p_order.business_id) then 'not_found'
    when not private.has_permission('orders.fulfil_own') then 'forbidden'
    when p_order.fulfilment <> 'delivery' then 'not_delivery'
    else null end;
$$;
revoke execute on function private.delivery_guard(public.orders) from public;

-- ---------------------------------------------------------------- 4. kitchen: settings
create or replace function public.save_delivery_settings(p_business_id uuid, p_window_minutes integer, p_latitude numeric, p_longitude numeric)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('business.manage_own') then
    perform private.write_audit('delivery.settings_saved', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_window_minutes is null or p_window_minutes not between 10 and 240
     or (p_latitude is null) <> (p_longitude is null)
     or (p_latitude is not null and (p_latitude not between -90 and 90 or p_longitude not between -180 and 180)) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.kitchen_delivery_settings (business_id, window_minutes, latitude, longitude)
  values (p_business_id, p_window_minutes, round(p_latitude, 6), round(p_longitude, 6))
  on conflict (business_id) do update
    set window_minutes = excluded.window_minutes, latitude = excluded.latitude, longitude = excluded.longitude;
  perform private.write_audit('delivery.settings_saved', 'success', 'business', p_business_id::text,
    jsonb_build_object('window_minutes', p_window_minutes, 'has_pin', p_latitude is not null));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 5. kitchen: assign (and retry)
create or replace function public.assign_delivery(p_order_id uuid, p_mode text, p_courier_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_err text;
  v_rec public.delivery_records;
  v_name text := nullif(btrim(coalesce(p_courier_name, '')), '');
  v_minutes integer;
begin
  select * into v_order from public.orders o where o.id = p_order_id for update;
  v_err := private.delivery_guard(v_order);
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('delivery.assigned', 'denied', 'order', p_order_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  if p_mode not in ('self', 'simulated_courier') or char_length(coalesce(v_name, '')) > 60 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_rec from public.delivery_records d where d.order_id = p_order_id for update;
  if v_rec.id is null then
    if v_order.status not in ('accepted', 'preparing') then
      return jsonb_build_object('ok', false, 'error', 'bad_state');
    end if;
    select coalesce((select s.window_minutes from public.kitchen_delivery_settings s where s.business_id = v_order.business_id), 30) into v_minutes;
    insert into public.delivery_records (order_id, business_id, mode, courier_name, status, window_start, window_end)
    values (p_order_id, v_order.business_id, p_mode, v_name, 'assigned', v_order.scheduled_for,
            v_order.scheduled_for + make_interval(mins => v_minutes))
    returning * into v_rec;
  elsif v_rec.status = 'assigned' then
    update public.delivery_records d set mode = p_mode, courier_name = v_name where d.id = v_rec.id;
  elsif v_rec.status = 'failed' then
    if v_rec.attempts >= 10 then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
    update public.delivery_records d
       set mode = p_mode, courier_name = v_name, status = 'assigned', attempts = d.attempts + 1, failure_reason = null
     where d.id = v_rec.id;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  insert into public.delivery_events (delivery_id, status, note)
  values (v_rec.id, 'assigned', case when p_mode = 'simulated_courier' then 'Simulated courier' else 'Kitchen delivery' end
                                 || coalesce(' · ' || v_name, ''));
  perform private.write_audit('delivery.assigned', 'success', 'order', p_order_id::text, jsonb_build_object('mode', p_mode));
  return jsonb_build_object('ok', true, 'id', v_rec.id);
end;
$$;

-- ---------------------------------------------------------------- 6. kitchen: advance
create or replace function public.advance_delivery(p_order_id uuid, p_status text, p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_err text;
  v_rec public.delivery_records;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_order_to text;
begin
  select * into v_order from public.orders o where o.id = p_order_id for update;
  v_err := private.delivery_guard(v_order);
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('delivery.advanced', 'denied', 'order', p_order_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  if char_length(coalesce(v_note, '')) > 300 then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  select * into v_rec from public.delivery_records d where d.order_id = p_order_id for update;
  if v_rec.id is null then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
  if not ((v_rec.status = 'assigned' and p_status = 'picked_up')
       or (v_rec.status = 'picked_up' and p_status in ('on_the_way', 'failed'))
       or (v_rec.status = 'on_the_way' and p_status in ('delivered', 'failed'))
       or (v_rec.status = 'failed' and p_status = 'returned')) then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if p_status = 'failed' and v_note is null then return jsonb_build_object('ok', false, 'error', 'reason_required'); end if;
  -- The food must be cooked before it leaves.
  if p_status = 'picked_up' and v_order.status not in ('preparing', 'out_for_delivery') then
    return jsonb_build_object('ok', false, 'error', 'not_ready');
  end if;

  update public.delivery_records d
     set status = p_status, failure_reason = case when p_status = 'failed' then v_note else d.failure_reason end
   where d.id = v_rec.id;
  insert into public.delivery_events (delivery_id, status, note) values (v_rec.id, p_status, v_note);

  v_order_to := case
    when p_status = 'picked_up' and v_order.status = 'preparing' then 'out_for_delivery'
    when p_status = 'delivered' then 'completed'
    when p_status = 'returned' then 'cancelled'
    else null end;
  if v_order_to is not null then
    update public.orders o set
      status = v_order_to,
      status_reason = case when v_order_to = 'cancelled' then left('Delivery failed: ' || coalesce(v_rec.failure_reason, ''), 300) else o.status_reason end,
      payment_status = case
        when v_order_to = 'completed' and o.payment_method = 'cash' then 'cash_collected'
        when v_order_to = 'cancelled' and o.payment_method = 'cash' then 'void'
        when v_order_to = 'cancelled' then 'simulated_refunded'
        else o.payment_status end
     where o.id = p_order_id;
    insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
    values (p_order_id, v_order.status, v_order_to, 'kitchen',
            case p_status when 'picked_up' then 'Picked up for delivery' when 'delivered' then 'Delivered'
                          else 'Returned to kitchen after a failed delivery' end);
    if v_order_to = 'cancelled' then
      insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
      values (p_order_id, v_order.payment_method, case when v_order.payment_method = 'cash' then 'void' else 'refund' end,
              v_order.total_minor, v_order.currency, v_order.payment_method <> 'cash',
              'SIM-R-' || upper(substr(md5(p_order_id::text || 'delivery-return'), 1, 8)));
    end if;
  end if;
  perform private.write_audit('delivery.advanced', 'success', 'order', p_order_id::text,
    jsonb_build_object('from', v_rec.status, 'to', p_status, 'order_to', v_order_to, 'simulated', v_rec.is_simulated));
  return jsonb_build_object('ok', true, 'status', p_status, 'order_status', coalesce(v_order_to, v_order.status));
end;
$$;

-- ---------------------------------------------------------------- 7. tracking read (both parties)
/** Delivery record, events, window and both pins — for the order's customer or kitchen members only. */
create or replace function public.delivery_tracking(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_rec public.delivery_records;
  v_set public.kitchen_delivery_settings;
begin
  select * into v_order from public.orders o where o.id = p_order_id;
  if (select auth.uid()) is null or v_order.id is null
     or not (v_order.customer_id = (select auth.uid()) or private.is_business_member(v_order.business_id)) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_order.fulfilment <> 'delivery' then return jsonb_build_object('ok', false, 'error', 'not_delivery'); end if;
  select * into v_rec from public.delivery_records d where d.order_id = p_order_id;
  select * into v_set from public.kitchen_delivery_settings s where s.business_id = v_order.business_id;
  return jsonb_build_object(
    'ok', true,
    'delivery', case when v_rec.id is null then null else jsonb_build_object(
      'id', v_rec.id, 'mode', v_rec.mode, 'is_simulated', v_rec.is_simulated, 'courier_name', v_rec.courier_name,
      'status', v_rec.status, 'window_start', v_rec.window_start, 'window_end', v_rec.window_end,
      'failure_reason', v_rec.failure_reason, 'attempts', v_rec.attempts) end,
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at) order by e.id)
                          from public.delivery_events e where e.delivery_id = v_rec.id), '[]'::jsonb),
    'kitchen_pin', case when v_set.latitude is null then null
                        else jsonb_build_object('lat', v_set.latitude, 'lng', v_set.longitude) end,
    'dropoff_pin', case when (v_order.delivery_address ->> 'latitude') is null then null
                        else jsonb_build_object('lat', (v_order.delivery_address ->> 'latitude')::numeric,
                                                'lng', (v_order.delivery_address ->> 'longitude')::numeric) end
  );
end;
$$;

-- ---------------------------------------------------------------- 8. order status: delivery moves go through delivery
create or replace function public.update_order_status(p_order_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_allowed boolean;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_order from public.orders o where o.id = p_order_id for update;
  if v_uid is null or not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.is_business_member(v_order.business_id) then
    perform private.write_audit('order.status_change', 'denied', 'order', p_order_id::text,
      jsonb_build_object('to', p_status, 'reason', 'not_member'));
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('orders.fulfil_own') then
    perform private.write_audit('order.status_change', 'denied', 'order', p_order_id::text,
      jsonb_build_object('to', p_status, 'reason', 'permission'));
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(coalesce(v_note, '')) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  -- 0019: a delivery order leaves and completes only through the delivery workflow.
  if v_order.fulfilment = 'delivery' and p_status in ('out_for_delivery', 'completed') then
    return jsonb_build_object('ok', false, 'error', 'use_delivery', 'status', v_order.status);
  end if;

  v_allowed := case v_order.status
    when 'pending_confirmation' then p_status in ('accepted', 'rejected')
    when 'accepted' then p_status = 'preparing'
    when 'preparing' then (p_status = 'ready_for_pickup' and v_order.fulfilment = 'pickup')
    when 'ready_for_pickup' then p_status = 'completed'
    else false end;
  if not v_allowed then
    return jsonb_build_object('ok', false, 'error', 'invalid_transition', 'status', v_order.status);
  end if;

  update public.orders o set
    status = p_status,
    status_reason = case when p_status = 'rejected' then v_note else o.status_reason end,
    payment_status = case
      when p_status = 'rejected' and o.payment_method = 'cash' then 'void'
      when p_status = 'rejected' then 'simulated_refunded'
      when p_status = 'completed' and o.payment_method = 'cash' then 'cash_collected'
      else o.payment_status end
   where o.id = p_order_id;
  insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
  values (p_order_id, v_order.status, p_status, 'kitchen', v_note);
  if p_status = 'rejected' then
    perform private.restore_order_stock(p_order_id);
    insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
    values (p_order_id, v_order.payment_method, case when v_order.payment_method = 'cash' then 'void' else 'refund' end,
            v_order.total_minor, v_order.currency, v_order.payment_method <> 'cash',
            'SIM-R-' || upper(substr(md5(p_order_id::text || 'refund'), 1, 8)));
  end if;
  perform private.write_audit('order.status_change', 'success', 'order', p_order_id::text,
    jsonb_build_object('from', v_order.status, 'to', p_status));
  return jsonb_build_object('ok', true, 'status', p_status);
end;
$$;

revoke execute on function public.save_delivery_settings(uuid, integer, numeric, numeric) from public;
revoke execute on function public.assign_delivery(uuid, text, text) from public;
revoke execute on function public.advance_delivery(uuid, text, text) from public;
revoke execute on function public.delivery_tracking(uuid) from public;
grant execute on function public.save_delivery_settings(uuid, integer, numeric, numeric) to authenticated, service_role;
grant execute on function public.assign_delivery(uuid, text, text) to authenticated, service_role;
grant execute on function public.advance_delivery(uuid, text, text) to authenticated, service_role;
grant execute on function public.delivery_tracking(uuid) to authenticated, service_role;
-- update_order_status keeps its 0011 grants (create or replace preserves them).
