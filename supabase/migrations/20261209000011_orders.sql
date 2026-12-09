-- =====================================================================
-- KhaiKhai AI · 0011 orders: cart, checkout, orders, kitchen lifecycle
-- =====================================================================
-- Phase 2 · Milestone 4. Owner decisions (2026-12-09):
--   * Payment: cash on delivery/pickup, plus bKash / Nagad / card that are
--     SIMULATED (no money moves; every record says is_simulated = true).
--   * Delivery charge: one flat fee per kitchen (chef_businesses.delivery_fee_minor).
--   * Kitchens accept / reject / progress orders on a simple page (Phase 3 replaces it).
--   * Cart is stored in the database for signed-in customers; one kitchen per cart.
-- Rules: money is integer minor units + currency (never floats); all order maths
-- happens here, deterministically. Orders are written ONLY by SECURITY DEFINER
-- functions that check auth.uid(), permission and ownership, and audit what they do.
-- Denials return {ok:false, error} instead of raising (ADR-010).

-- ---------------------------------------------------------------- 1. delivery fee
alter table public.chef_businesses
  add column delivery_fee_minor bigint not null default 0 check (delivery_fee_minor between 0 and 100000000);
grant select (delivery_fee_minor) on public.chef_businesses to anon, authenticated;
comment on column public.chef_businesses.delivery_fee_minor is 'Flat delivery charge in the business currency (minor units). Zones may replace it later.';

-- Sample kitchens (seed data) get realistic fees so the live demo works without re-seeding.
update public.chef_businesses cb set delivery_fee_minor = v.fee
  from public.businesses b,
       (values ('ruma-kitchen', 6000), ('old-dhaka-kacchi-collective', 8000),
               ('chattogram-mezban-house', 7000), ('linas-levant-table', 399)) as v(slug, fee)
 where b.id = cb.business_id and b.is_demo and b.slug = v.slug;

-- ---------------------------------------------------------------- 2. cart
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.carts is 'One cart per customer; all lines belong to one kitchen (one vendor per checkout).';
create trigger carts_updated_at before update on public.carts
  for each row execute function private.set_updated_at();

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  variant_id uuid not null references public.menu_variants (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 99),
  instructions text not null default '' check (char_length(instructions) <= 200),
  created_at timestamptz not null default now(),
  unique (cart_id, variant_id, instructions)
);
create index cart_items_cart_idx on public.cart_items (cart_id);

alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
create policy carts_select_own on public.carts for select to authenticated
  using (user_id = (select auth.uid()));
create policy cart_items_select_own on public.cart_items for select to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));
-- Writes only through the cart_* functions below.
grant select on public.carts, public.cart_items to authenticated;
grant all on public.carts, public.cart_items to service_role;

-- ---------------------------------------------------------------- 3. orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique check (order_number ~ '^KK-[0-9]{6}-[A-Z0-9]{6}$'),
  customer_id uuid not null references public.profiles (id) on delete restrict,
  business_id uuid not null references public.businesses (id) on delete restrict,
  status text not null default 'pending_confirmation' check (status in (
    'pending_confirmation', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery',
    'completed', 'cancelled', 'rejected')),
  fulfilment text not null check (fulfilment in ('pickup', 'delivery')),
  scheduled_for timestamptz not null,
  fulfilment_day date not null,                       -- local day in the kitchen's time zone
  delivery_address jsonb,                             -- snapshot (never a live link to the address book)
  customer_notes text not null default '' check (char_length(customer_notes) <= 500),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  delivery_fee_minor bigint not null default 0 check (delivery_fee_minor >= 0),
  total_minor bigint not null check (total_minor = subtotal_minor + delivery_fee_minor),
  payment_method text not null check (payment_method in ('cash', 'bkash', 'nagad', 'card')),
  payment_status text not null check (payment_status in (
    'due_on_fulfilment', 'simulated_paid', 'simulated_refunded', 'void', 'cash_collected')),
  is_demo boolean not null default false,             -- placed with a sample kitchen
  idempotency_key uuid not null,
  status_reason text check (char_length(status_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, idempotency_key),
  check ((fulfilment = 'delivery') = (delivery_address is not null))
);
comment on table public.orders is 'Customer orders. Written only by place_order / update_order_status / cancel_my_order.';
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_business_idx on public.orders (business_id, created_at desc);
create index orders_business_day_idx on public.orders (business_id, fulfilment_day) where status not in ('cancelled', 'rejected');
create trigger orders_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  variant_id uuid references public.menu_variants (id) on delete set null,
  item_slug text not null,
  item_name text not null,
  item_name_bn text,
  variant_name text not null,
  variant_name_bn text,
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  quantity integer not null check (quantity between 1 and 99),
  line_total_minor bigint not null check (line_total_minor = unit_price_minor * quantity),
  instructions text not null default '' check (char_length(instructions) <= 200),
  inventory_record_id uuid references public.inventory_records (id) on delete set null -- stock to restore on cancel
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_item_idx on public.order_items (menu_item_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_role text not null check (actor_role in ('customer', 'kitchen', 'system')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, id);

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method text not null check (method in ('cash', 'bkash', 'nagad', 'card')),
  kind text not null check (kind in ('charge', 'refund', 'cash_due', 'void')),
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null,
  is_simulated boolean not null,
  reference text not null,
  created_at timestamptz not null default now(),
  check (method = 'cash' or is_simulated)        -- no real online payment provider exists yet
);
comment on table public.payment_records is 'Payment events. Online methods are SIMULATED until a real, credentialed provider is integrated.';
create index payment_records_order_idx on public.payment_records (order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payment_records enable row level security;

-- Visible to the customer who placed it and to members of the kitchen it was placed with.
create policy orders_select_party on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_business_member(business_id)));
create policy order_items_select_party on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy order_status_history_select_party on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy payment_records_select_party on public.payment_records for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
grant select on public.orders, public.order_items, public.order_status_history, public.payment_records to authenticated;
grant all on public.orders, public.order_items, public.order_status_history, public.payment_records to service_role;

-- ---------------------------------------------------------------- 4. capacity now counts real orders
create or replace function private.capacity_used(p_business_id uuid, p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.orders o
   where o.business_id = p_business_id and o.fulfilment_day = p_day
     and o.status not in ('cancelled', 'rejected');
$$;

create or replace function private.item_quantity_ordered(p_item_id uuid, p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(oi.quantity), 0)::integer
    from public.order_items oi join public.orders o on o.id = oi.order_id
   where oi.menu_item_id = p_item_id and o.fulfilment_day = p_day
     and o.status not in ('cancelled', 'rejected');
$$;

-- ---------------------------------------------------------------- 5. cart functions
/** Adds a variant to the caller's cart. One kitchen per cart: returns other_kitchen unless p_replace. */
create or replace function public.cart_add(
  p_variant_id uuid,
  p_quantity integer,
  p_instructions text default '',
  p_replace boolean default false
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item record;
  v_cart public.carts;
  v_lines integer;
  v_other text;
  v_instr text := btrim(coalesce(p_instructions, ''));
begin
  if v_uid is null or not private.has_permission('orders.place') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 99 or char_length(v_instr) > 200 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  select mi.id, mi.business_id, v.is_available
    into v_item
    from public.menu_variants v join public.menu_items mi on mi.id = v.menu_item_id
   where v.id = p_variant_id;
  if not found or not v_item.is_available or not private.is_item_public(v_item.id) then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;
  if private.is_business_member(v_item.business_id) then
    return jsonb_build_object('ok', false, 'error', 'own_kitchen');
  end if;

  insert into public.carts (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_cart from public.carts c where c.user_id = v_uid for update;

  if exists (select 1 from public.cart_items ci where ci.cart_id = v_cart.id)
     and v_cart.business_id is distinct from v_item.business_id then
    if not coalesce(p_replace, false) then
      select b.name into v_other from public.businesses b where b.id = v_cart.business_id;
      return jsonb_build_object('ok', false, 'error', 'other_kitchen', 'kitchen', v_other);
    end if;
    delete from public.cart_items ci where ci.cart_id = v_cart.id;
  end if;
  update public.carts c set business_id = v_item.business_id where c.id = v_cart.id;

  select count(*) into v_lines from public.cart_items ci where ci.cart_id = v_cart.id;
  if v_lines >= 30 and not exists (select 1 from public.cart_items ci
                                    where ci.cart_id = v_cart.id and ci.variant_id = p_variant_id and ci.instructions = v_instr) then
    return jsonb_build_object('ok', false, 'error', 'cart_full');
  end if;

  insert into public.cart_items (cart_id, menu_item_id, variant_id, quantity, instructions)
  values (v_cart.id, v_item.id, p_variant_id, p_quantity, v_instr)
  on conflict (cart_id, variant_id, instructions)
  do update set quantity = least(99, public.cart_items.quantity + excluded.quantity);

  return jsonb_build_object('ok', true, 'lines', (select count(*) from public.cart_items ci where ci.cart_id = v_cart.id));
end;
$$;

/** Sets a line's quantity (0 removes it). Only the caller's own lines. */
create or replace function public.cart_set_quantity(p_line_id uuid, p_quantity integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_found boolean;
begin
  if v_uid is null or not private.has_permission('orders.place') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 99 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if p_quantity = 0 then
    delete from public.cart_items ci using public.carts c
     where ci.id = p_line_id and c.id = ci.cart_id and c.user_id = v_uid;
  else
    update public.cart_items ci set quantity = p_quantity
      from public.carts c
     where ci.id = p_line_id and c.id = ci.cart_id and c.user_id = v_uid;
  end if;
  get diagnostics v_found = row_count;
  return jsonb_build_object('ok', v_found, 'error', case when v_found then null else 'not_found' end);
end;
$$;

create or replace function public.cart_clear()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  delete from public.cart_items ci using public.carts c where c.id = ci.cart_id and c.user_id = (select auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;

/**
 * The caller's cart lines with CURRENT prices. SECURITY DEFINER (filtered to auth.uid())
 * so a line whose dish was unpublished still shows up — as available = false — instead
 * of silently disappearing from the cart while still blocking checkout.
 */
create or replace function public.my_cart()
returns table (
  line_id uuid,
  item_slug text,
  item_name text,
  item_name_bn text,
  variant_id uuid,
  variant_name text,
  variant_name_bn text,
  unit_price_minor bigint,
  currency char(3),
  quantity integer,
  min_quantity integer,
  instructions text,
  line_total_minor bigint,
  item_offers_pickup boolean,
  item_offers_delivery boolean,
  available boolean,
  kitchen_slug text,
  kitchen_name text,
  kitchen_is_sample boolean,
  kitchen_offers_pickup boolean,
  kitchen_offers_delivery boolean,
  delivery_fee_minor bigint,
  kitchen_time_zone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select ci.id, mi.slug, mi.name, mi.name_bn, v.id, v.name, v.name_bn, v.price_minor, v.currency,
         ci.quantity, mi.min_quantity, ci.instructions, v.price_minor * ci.quantity,
         mi.offers_pickup, mi.offers_delivery,
         (v.is_available and mi.is_published and mi.deleted_at is null and b.status = 'active'
            and b.deleted_at is null and b.accepting_orders and not b.temporarily_closed),
         b.slug, b.name, b.is_demo, cb.offers_pickup, cb.offers_delivery, cb.delivery_fee_minor, b.time_zone
    from public.carts c
    join public.cart_items ci on ci.cart_id = c.id
    join public.menu_items mi on mi.id = ci.menu_item_id
    join public.menu_variants v on v.id = ci.variant_id
    join public.businesses b on b.id = mi.business_id
    left join public.chef_businesses cb on cb.business_id = b.id
   where c.user_id = (select auth.uid())
   order by ci.created_at, ci.id;
$$;

/**
 * Up to p_limit valid fulfilment times for the caller's WHOLE cart (every line,
 * aggregated per dish, passes fulfilment_problem), on a 30-minute grid within the
 * kitchen's opening windows over the next 14 local days. place_order re-checks.
 */
create or replace function public.checkout_slots(p_limit integer default 24)
returns setof timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_business uuid;
  v_tz text;
  v_now timestamptz := now();
  v_today date;
  v_day date;
  w record;
  v_slot timestamptz;
  v_end timestamptz;
  v_found integer := 0;
  v_ok boolean;
  r record;
begin
  if v_uid is null then return; end if;
  select c.business_id, b.time_zone into v_business, v_tz
    from public.carts c join public.businesses b on b.id = c.business_id
   where c.user_id = v_uid and exists (select 1 from public.cart_items ci where ci.cart_id = c.id);
  if v_business is null then return; end if;

  v_today := (v_now at time zone v_tz)::date;
  for i in 0..14 loop
    v_day := v_today + i;
    for w in select a.opens_at, a.closes_at from public.chef_availability a
              where a.business_id = v_business and a.weekday = extract(isodow from v_day) order by a.opens_at loop
      v_slot := (v_day + w.opens_at) at time zone v_tz;
      v_end := (v_day + w.closes_at) at time zone v_tz;
      while v_slot < v_end loop
        if v_slot > v_now then
          v_ok := true;
          for r in select ci.menu_item_id, sum(ci.quantity)::integer as qty
                     from public.cart_items ci join public.carts c on c.id = ci.cart_id
                    where c.user_id = v_uid group by ci.menu_item_id loop
            if private.fulfilment_problem(r.menu_item_id, v_slot, r.qty, v_now) is not null then
              v_ok := false;
              exit;
            end if;
          end loop;
          if v_ok then
            return next v_slot;
            v_found := v_found + 1;
            if v_found >= least(greatest(coalesce(p_limit, 24), 1), 96) then return; end if;
          end if;
        end if;
        v_slot := v_slot + interval '30 minutes';
      end loop;
    end loop;
  end loop;
end;
$$;

-- ---------------------------------------------------------------- 6. place_order
/**
 * Turns the caller's cart into an order, atomically. Re-validates EVERYTHING
 * server-side (availability, opening hours, lead time, cutoff, minimum quantity,
 * per-day dish limits, stock, kitchen capacity, fulfilment method, address
 * ownership) with current prices. Idempotent per (customer, p_idempotency_key):
 * a repeated submit returns the first order instead of creating a second one.
 */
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
      'delivery_notes', v_addr.delivery_notes));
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

-- ---------------------------------------------------------------- 7. lifecycle
/** Returns stock taken by an order (used when it is cancelled or rejected). */
create or replace function private.restore_order_stock(p_order_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.inventory_records ir set quantity = ir.quantity + s.qty
    from (select oi.inventory_record_id as id, sum(oi.quantity)::integer as qty
            from public.order_items oi
           where oi.order_id = p_order_id and oi.inventory_record_id is not null
           group by oi.inventory_record_id) s
   where ir.id = s.id;
$$;

/**
 * Kitchen moves an order forward. Allowed transitions:
 *   pending_confirmation → accepted | rejected
 *   accepted → preparing
 *   preparing → ready_for_pickup (pickup) | out_for_delivery (delivery)
 *   ready_for_pickup | out_for_delivery → completed
 * Caller must be a member of the order's kitchen with orders.fulfil_own.
 */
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
    -- Not this kitchen's order: indistinguishable from a missing one (no existence leak).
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

  v_allowed := case v_order.status
    when 'pending_confirmation' then p_status in ('accepted', 'rejected')
    when 'accepted' then p_status = 'preparing'
    when 'preparing' then (p_status = 'ready_for_pickup' and v_order.fulfilment = 'pickup')
                       or (p_status = 'out_for_delivery' and v_order.fulfilment = 'delivery')
    when 'ready_for_pickup' then p_status = 'completed'
    when 'out_for_delivery' then p_status = 'completed'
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

/** Customer cancels their own order — only before the kitchen accepts it. */
create or replace function public.cancel_my_order(p_order_id uuid, p_reason text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_order from public.orders o where o.id = p_order_id and o.customer_id = v_uid for update;
  if v_uid is null or not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if char_length(coalesce(v_reason, '')) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_order.status <> 'pending_confirmation' then
    return jsonb_build_object('ok', false, 'error', 'too_late', 'status', v_order.status);
  end if;

  update public.orders o set status = 'cancelled', status_reason = v_reason,
    payment_status = case when o.payment_method = 'cash' then 'void' else 'simulated_refunded' end
   where o.id = p_order_id;
  insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
  values (p_order_id, v_order.status, 'cancelled', 'customer', v_reason);
  perform private.restore_order_stock(p_order_id);
  insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
  values (p_order_id, v_order.payment_method, case when v_order.payment_method = 'cash' then 'void' else 'refund' end,
          v_order.total_minor, v_order.currency, v_order.payment_method <> 'cash',
          'SIM-R-' || upper(substr(md5(p_order_id::text || 'refund'), 1, 8)));
  perform private.write_audit('order.cancelled', 'success', 'order', p_order_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 8. function grants (ADR-013)
revoke execute on function public.cart_add(uuid, integer, text, boolean) from public;
revoke execute on function public.cart_set_quantity(uuid, integer) from public;
revoke execute on function public.cart_clear() from public;
revoke execute on function public.my_cart() from public;
revoke execute on function public.checkout_slots(integer) from public;
revoke execute on function public.place_order(uuid, text, timestamptz, text, uuid, boolean, text) from public;
revoke execute on function public.update_order_status(uuid, text, text) from public;
revoke execute on function public.cancel_my_order(uuid, text) from public;
revoke execute on function private.restore_order_stock(uuid) from public;
revoke execute on function private.capacity_used(uuid, date) from public;
revoke execute on function private.item_quantity_ordered(uuid, date) from public;
grant execute on function public.cart_add(uuid, integer, text, boolean) to authenticated, service_role;
grant execute on function public.cart_set_quantity(uuid, integer) to authenticated, service_role;
grant execute on function public.cart_clear() to authenticated, service_role;
grant execute on function public.my_cart() to authenticated, service_role;
grant execute on function public.checkout_slots(integer) to authenticated, service_role;
grant execute on function public.place_order(uuid, text, timestamptz, text, uuid, boolean, text) to authenticated, service_role;
grant execute on function public.update_order_status(uuid, text, text) to authenticated, service_role;
grant execute on function public.cancel_my_order(uuid, text) to authenticated, service_role;
