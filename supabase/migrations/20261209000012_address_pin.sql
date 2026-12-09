-- =====================================================================
-- KhaiKhai AI · 0012 address map pin
-- =====================================================================
-- Owner request (2026-12-09): customers can drop a pin on a map (OpenStreetMap +
-- Leaflet) when saving an address. The pin is optional, private to the customer
-- like the rest of the address, and copied into the order's delivery-address
-- snapshot so the kitchen can find the door. No geocoding service is called.

alter table public.customer_addresses
  add column latitude numeric(9, 6) check (latitude between -90 and 90),
  add column longitude numeric(9, 6) check (longitude between -180 and 180),
  add constraint customer_addresses_pin_pair check ((latitude is null) = (longitude is null));
comment on column public.customer_addresses.latitude is 'Optional map pin (WGS84). Owner-only, like the address.';

-- Column grants (ADR-013/014): the owner may write the pin.
grant insert (latitude, longitude), update (latitude, longitude) on public.customer_addresses to authenticated;

-- place_order: unchanged from 0011 except the snapshot now carries the pin.
create or replace function public.place_order(
  p_idempotency_key uuid,
  p_fulfilment text,
  p_scheduled_for timestamptz,
  p_payment_method text,
  p_address_id uuid default null,
  p_share_phone boolean default false,
  p_notes text default ''
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing record;
  v_cart public.carts;
  v_biz record;
  v_day date;
  v_problem text;
  r record;
  v_subtotal bigint := 0;
  v_fee bigint := 0;
  v_address jsonb;
  v_addr record;
  v_order_id uuid;
  v_number text;
  v_stock_id uuid;
  v_notes text := btrim(coalesce(p_notes, ''));
  v_simulated boolean := p_payment_method <> 'cash';
begin
  if v_uid is null or not private.has_permission('orders.place') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_idempotency_key is null or p_scheduled_for is null
     or p_fulfilment is null or p_fulfilment not in ('pickup', 'delivery')
     or p_payment_method is null or p_payment_method not in ('cash', 'bkash', 'nagad', 'card')
     or char_length(v_notes) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  -- Serialise this customer's checkouts, then answer a duplicate submit with the first result.
  perform pg_advisory_xact_lock(hashtextextended('checkout:' || v_uid::text, 0));
  select o.id, o.order_number into v_existing from public.orders o
   where o.customer_id = v_uid and o.idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_cart from public.carts c where c.user_id = v_uid for update;
  if not found or v_cart.business_id is null
     or not exists (select 1 from public.cart_items ci where ci.cart_id = v_cart.id) then
    return jsonb_build_object('ok', false, 'error', 'cart_empty');
  end if;

  select b.id, b.currency, b.time_zone, b.is_demo, b.status, b.deleted_at, b.accepting_orders, b.temporarily_closed,
         cb.offers_pickup, cb.offers_delivery, coalesce(cb.delivery_fee_minor, 0) as delivery_fee_minor
    into v_biz
    from public.businesses b left join public.chef_businesses cb on cb.business_id = b.id
   where b.id = v_cart.business_id;
  if v_biz.status <> 'active' or v_biz.deleted_at is not null or not v_biz.accepting_orders then
    return jsonb_build_object('ok', false, 'error', 'kitchen_unavailable');
  end if;
  if private.is_business_member(v_biz.id) then
    return jsonb_build_object('ok', false, 'error', 'own_kitchen');
  end if;
  if (p_fulfilment = 'pickup' and not coalesce(v_biz.offers_pickup, false))
     or (p_fulfilment = 'delivery' and not coalesce(v_biz.offers_delivery, false))
     or exists (select 1 from public.cart_items ci join public.menu_items mi on mi.id = ci.menu_item_id
                 where ci.cart_id = v_cart.id
                   and ((p_fulfilment = 'pickup' and not mi.offers_pickup)
                        or (p_fulfilment = 'delivery' and not mi.offers_delivery))) then
    return jsonb_build_object('ok', false, 'error', 'fulfilment_unavailable');
  end if;

  -- Serialise orders for this kitchen-day so capacity and per-dish limits cannot be oversold.
  v_day := (p_scheduled_for at time zone v_biz.time_zone)::date;
  perform pg_advisory_xact_lock(hashtextextended('kitchen-day:' || v_biz.id::text || ':' || v_day::text, 0));

  -- Every line: variant still sold at a price in the kitchen's currency.
  if exists (select 1 from public.cart_items ci join public.menu_variants v on v.id = ci.variant_id
              where ci.cart_id = v_cart.id
                and (not v.is_available or v.currency <> v_biz.currency or v.menu_item_id <> ci.menu_item_id)) then
    return jsonb_build_object('ok', false, 'error', 'item_unavailable');
  end if;

  -- Every dish (quantities summed across its variants) at this time.
  for r in select ci.menu_item_id, mi.slug, sum(ci.quantity)::integer as qty
             from public.cart_items ci join public.menu_items mi on mi.id = ci.menu_item_id
            where ci.cart_id = v_cart.id group by ci.menu_item_id, mi.slug loop
    v_problem := private.fulfilment_problem(r.menu_item_id, p_scheduled_for, r.qty, now());
    if v_problem is not null then
      return jsonb_build_object('ok', false, 'error', v_problem, 'item', r.slug);
    end if;
  end loop;

  if p_fulfilment = 'delivery' then
    select a.* into v_addr from public.customer_addresses a where a.id = p_address_id and a.user_id = v_uid;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'address_required');
    end if;
    v_address := jsonb_strip_nulls(jsonb_build_object(
      'label', v_addr.label,
      'recipient_name', v_addr.recipient_name,
      'phone', case when coalesce(p_share_phone, false) then v_addr.phone end,
      'country_code', v_addr.country_code,
      'division_key', v_addr.division_key,
      'district_key', v_addr.district_key,
      'district_name_en', (select d.name_en from public.bd_districts d where d.key = v_addr.district_key),
      'district_name_bn', (select d.name_bn from public.bd_districts d where d.key = v_addr.district_key),
      'area', v_addr.area,
      'address_line', v_addr.address_line,
      'landmark', v_addr.landmark,
      'city', v_addr.city,
      'postal_code', v_addr.postal_code,
      'delivery_notes', v_addr.delivery_notes,
      'latitude', v_addr.latitude,
      'longitude', v_addr.longitude));
    v_fee := v_biz.delivery_fee_minor;
  end if;

  select coalesce(sum(v.price_minor * ci.quantity), 0) into v_subtotal
    from public.cart_items ci join public.menu_variants v on v.id = ci.variant_id
   where ci.cart_id = v_cart.id;

  loop
    v_number := 'KK-' || to_char(now() at time zone 'Asia/Dhaka', 'YYMMDD') || '-'
                || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders o where o.order_number = v_number);
  end loop;

  insert into public.orders (order_number, customer_id, business_id, fulfilment, scheduled_for, fulfilment_day,
                             delivery_address, customer_notes, currency, subtotal_minor, delivery_fee_minor, total_minor,
                             payment_method, payment_status, is_demo, idempotency_key)
  values (v_number, v_uid, v_biz.id, p_fulfilment, p_scheduled_for, v_day,
          v_address, v_notes, v_biz.currency, v_subtotal, v_fee, v_subtotal + v_fee,
          p_payment_method, case when v_simulated then 'simulated_paid' else 'due_on_fulfilment' end,
          v_biz.is_demo, p_idempotency_key)
  returning id into v_order_id;

  for r in select ci.*, mi.slug, mi.name, mi.name_bn, v.name as vname, v.name_bn as vname_bn, v.price_minor
             from public.cart_items ci
             join public.menu_items mi on mi.id = ci.menu_item_id
             join public.menu_variants v on v.id = ci.variant_id
            where ci.cart_id = v_cart.id order by ci.created_at, ci.id loop
    -- Take stock when the kitchen tracks it (day-specific row first, then the general row).
    v_stock_id := null;
    update public.inventory_records ir set quantity = ir.quantity - r.quantity
     where ir.id = (select ir2.id from public.inventory_records ir2
                     where ir2.menu_item_id = r.menu_item_id and (ir2.on_date = v_day or ir2.on_date is null)
                     order by ir2.on_date nulls last limit 1)
       and ir.quantity >= r.quantity
    returning ir.id into v_stock_id;
    if v_stock_id is null and exists (select 1 from public.inventory_records ir2
                                        where ir2.menu_item_id = r.menu_item_id and (ir2.on_date = v_day or ir2.on_date is null)) then
      raise exception 'sold_out' using errcode = 'P0001'; -- rolls back the whole order (no audit row written yet)
    end if;
    insert into public.order_items (order_id, menu_item_id, variant_id, item_slug, item_name, item_name_bn,
                                    variant_name, variant_name_bn, unit_price_minor, quantity, line_total_minor,
                                    instructions, inventory_record_id)
    values (v_order_id, r.menu_item_id, r.variant_id, r.slug, r.name, r.name_bn, r.vname, r.vname_bn,
            r.price_minor, r.quantity, r.price_minor * r.quantity, r.instructions, v_stock_id);
  end loop;

  insert into public.order_status_history (order_id, from_status, to_status, actor_role)
  values (v_order_id, null, 'pending_confirmation', 'customer');
  insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
  values (v_order_id, p_payment_method, case when v_simulated then 'charge' else 'cash_due' end,
          v_subtotal + v_fee, v_biz.currency, v_simulated,
          case when v_simulated then 'SIM-' else 'CASH-' end || upper(substr(md5(v_order_id::text), 1, 10)));

  delete from public.cart_items ci where ci.cart_id = v_cart.id;
  update public.carts c set business_id = null where c.id = v_cart.id;

  perform private.write_audit('order.placed', 'success', 'order', v_order_id::text,
    jsonb_build_object('order_number', v_number, 'business_id', v_biz.id, 'total_minor', v_subtotal + v_fee,
                       'currency', v_biz.currency, 'payment_method', p_payment_method, 'simulated', v_simulated));
  return jsonb_build_object('ok', true, 'order_number', v_number);
exception
  when raise_exception then
    if sqlerrm = 'sold_out' then
      return jsonb_build_object('ok', false, 'error', 'sold_out');
    end if;
    raise;
end;
$$;
revoke execute on function public.place_order(uuid, text, timestamptz, text, uuid, boolean, text) from public;
grant execute on function public.place_order(uuid, text, timestamptz, text, uuid, boolean, text) to authenticated, service_role;
