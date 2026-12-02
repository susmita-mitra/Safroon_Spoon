-- =====================================================================
-- KhaiKhai AI · 0007 availability: hours, closures, preorder rules, stock
-- =====================================================================
-- All times are interpreted in the BUSINESS's time zone (businesses.time_zone).
-- ONE function decides whether a fulfilment time is valid
-- (private.fulfilment_problem) — the public "earliest slot" lookup and
-- place_order (0009) both use it, so they can never disagree.
-- Raw stock numbers are private to the business; the public sees only the
-- computed availability returned by public.item_availability().

-- ISO weekday: 1 = Monday … 7 = Sunday.
create table public.chef_availability (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null,
  check (opens_at < closes_at),
  unique (business_id, weekday, opens_at)
);
create index chef_availability_business_idx on public.chef_availability (business_id, weekday);

create table public.business_closures (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (starts_on <= ends_on)
);
create index business_closures_idx on public.business_closures (business_id, starts_on, ends_on);

-- Per-item preorder rules. No row = business defaults (chef_businesses.default_lead_time_minutes).
create table public.preorder_rules (
  menu_item_id uuid primary key references public.menu_items (id) on delete cascade,
  lead_time_minutes integer not null default 0 check (lead_time_minutes between 0 and 20160),
  cutoff_time time,                       -- order must be placed before this local time …
  cutoff_days_before smallint not null default 0 check (cutoff_days_before between 0 and 14), -- … this many days before the fulfilment day
  allowed_weekdays smallint[] check (allowed_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  max_per_day integer check (max_per_day is null or max_per_day > 0),
  updated_at timestamptz not null default now()
);
create trigger preorder_rules_updated_at before update on public.preorder_rules
  for each row execute function private.set_updated_at();

-- Stock in portions. on_date NULL = general stock; a dated row overrides for that day.
create table public.inventory_records (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  on_date date,
  quantity integer not null check (quantity >= 0),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (menu_item_id, on_date)
);
create trigger inventory_records_updated_at before update on public.inventory_records
  for each row execute function private.set_updated_at();

-- Per-day order capacity override (default: chef_businesses.daily_order_limit).
create table public.daily_capacity (
  business_id uuid not null references public.businesses (id) on delete cascade,
  on_date date not null,
  max_orders integer not null check (max_orders >= 0),
  primary key (business_id, on_date)
);

-- ---------------------------------------------------------------- helpers
-- Orders already committed for a business on a local day. Replaced in 0009
-- once the orders table exists; returns 0 until then.
create or replace function private.capacity_used(p_business_id uuid, p_day date)
returns integer
language sql
stable
set search_path = ''
as $$ select 0 $$;

-- Portions of an item already ordered for a local day. Replaced in 0009.
create or replace function private.item_quantity_ordered(p_item_id uuid, p_day date)
returns integer
language sql
stable
set search_path = ''
as $$ select 0 $$;

/**
 * Returns NULL if `p_at` is a valid fulfilment time for `p_quantity` of the
 * item, otherwise a machine-readable reason code. Pure function of DB state
 * and `p_now` (injectable for deterministic tests).
 */
create or replace function private.fulfilment_problem(
  p_item_id uuid,
  p_at timestamptz,
  p_quantity integer default 1,
  p_now timestamptz default now()
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_rule record;
  v_tz text;
  v_local timestamp;
  v_day date;
  v_lead integer;
  v_deadline timestamptz;
  v_limit integer;
  v_stock integer;
  v_has_stock_row boolean;
begin
  select mi.id, mi.business_id, mi.min_quantity, mi.is_published, mi.deleted_at,
         b.status, b.deleted_at as b_deleted, b.temporarily_closed, b.time_zone,
         cb.default_lead_time_minutes, cb.daily_order_limit
    into v_item
    from public.menu_items mi
    join public.businesses b on b.id = mi.business_id
    left join public.chef_businesses cb on cb.business_id = b.id
   where mi.id = p_item_id;

  if not found or not v_item.is_published or v_item.deleted_at is not null
     or v_item.status <> 'active' or v_item.b_deleted is not null then
    return 'item_unavailable';
  end if;
  if v_item.temporarily_closed then
    return 'business_closed';
  end if;
  if p_quantity < v_item.min_quantity then
    return 'below_min_quantity';
  end if;

  v_tz := v_item.time_zone;
  v_local := p_at at time zone v_tz;
  v_day := v_local::date;

  select * into v_rule from public.preorder_rules pr where pr.menu_item_id = p_item_id;
  v_lead := coalesce(v_rule.lead_time_minutes, v_item.default_lead_time_minutes, 0);

  if p_at < p_now + make_interval(mins => v_lead) then
    return 'lead_time';
  end if;

  if v_rule.cutoff_time is not null then
    v_deadline := ((v_day - v_rule.cutoff_days_before) + v_rule.cutoff_time) at time zone v_tz;
    if p_now > v_deadline then
      return 'past_cutoff';
    end if;
  end if;

  if v_rule.allowed_weekdays is not null
     and not (extract(isodow from v_day)::smallint = any (v_rule.allowed_weekdays)) then
    return 'weekday_not_offered';
  end if;

  if exists (select 1 from public.business_closures c
              where c.business_id = v_item.business_id and v_day between c.starts_on and c.ends_on) then
    return 'business_closed';
  end if;

  if not exists (
    select 1 from public.chef_availability a
     where a.business_id = v_item.business_id
       and a.weekday = extract(isodow from v_day)
       and v_local::time >= a.opens_at and v_local::time < a.closes_at
  ) then
    return 'outside_hours';
  end if;

  if v_rule.max_per_day is not null
     and private.item_quantity_ordered(p_item_id, v_day) + p_quantity > v_rule.max_per_day then
    return 'sold_out';
  end if;

  select ir.quantity, true into v_stock, v_has_stock_row
    from public.inventory_records ir
   where ir.menu_item_id = p_item_id and (ir.on_date = v_day or ir.on_date is null)
   order by ir.on_date nulls last
   limit 1;
  if coalesce(v_has_stock_row, false) and v_stock < p_quantity then
    return 'sold_out';
  end if;

  select coalesce(dc.max_orders, v_item.daily_order_limit) into v_limit
    from (select 1) one
    left join public.daily_capacity dc on dc.business_id = v_item.business_id and dc.on_date = v_day;
  if v_limit is not null and private.capacity_used(v_item.business_id, v_day) >= v_limit then
    return 'capacity_full';
  end if;

  return null;
end;
$$;
revoke execute on function private.fulfilment_problem(uuid, timestamptz, integer, timestamptz) from public;
grant execute on function private.fulfilment_problem(uuid, timestamptz, integer, timestamptz) to service_role;

/**
 * Earliest valid fulfilment time within the next 14 local days, or NULL.
 * Candidates: each opening window's start, or (now + lead) if inside a window,
 * rounded up to the next 15 minutes. Every candidate is checked with
 * fulfilment_problem, so this can never return a slot place_order would reject.
 */
create or replace function private.earliest_fulfilment(
  p_item_id uuid,
  p_quantity integer default 1,
  p_now timestamptz default now()
) returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_tz text;
  v_lead integer;
  v_today date;
  v_day date;
  w record;
  v_start timestamptz;
  v_end timestamptz;
  v_candidate timestamptz;
begin
  select mi.business_id, b.time_zone,
         coalesce(pr.lead_time_minutes, cb.default_lead_time_minutes, 0)
    into v_business, v_tz, v_lead
    from public.menu_items mi
    join public.businesses b on b.id = mi.business_id
    left join public.chef_businesses cb on cb.business_id = b.id
    left join public.preorder_rules pr on pr.menu_item_id = mi.id
   where mi.id = p_item_id;
  if v_business is null then
    return null;
  end if;

  v_today := (p_now at time zone v_tz)::date;
  for i in 0..14 loop
    v_day := v_today + i;
    for w in
      select a.opens_at, a.closes_at from public.chef_availability a
       where a.business_id = v_business and a.weekday = extract(isodow from v_day)
       order by a.opens_at
    loop
      v_start := (v_day + w.opens_at) at time zone v_tz;
      v_end := (v_day + w.closes_at) at time zone v_tz;
      v_candidate := greatest(v_start, p_now + make_interval(mins => v_lead));
      -- round up to the next quarter hour for human-friendly slots
      -- (epoch ceiling: never rounds DOWN, so seconds can't push a slot before the lead time)
      v_candidate := to_timestamp(ceil(extract(epoch from v_candidate) / 900) * 900);
      if v_candidate < v_end
         and private.fulfilment_problem(p_item_id, v_candidate, p_quantity, p_now) is null then
        return v_candidate;
      end if;
    end loop;
  end loop;
  return null;
end;
$$;
revoke execute on function private.earliest_fulfilment(uuid, integer, timestamptz) from public;
grant execute on function private.earliest_fulfilment(uuid, integer, timestamptz) to service_role;

/**
 * Public, privacy-preserving availability for listings. Never reveals raw
 * stock counts — only a status, the earliest slot, and a coarse low-stock flag.
 */
create or replace function public.item_availability(p_item_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_earliest timestamptz;
  v_tz text;
  v_low boolean := false;
  v_stock integer;
  v_status text;
begin
  if not private.is_item_public(p_item_id) then
    return jsonb_build_object('status', 'unavailable');
  end if;
  select b.time_zone into v_tz from public.menu_items mi join public.businesses b on b.id = mi.business_id where mi.id = p_item_id;
  if (select b.temporarily_closed from public.menu_items mi join public.businesses b on b.id = mi.business_id where mi.id = p_item_id) then
    return jsonb_build_object('status', 'closed');
  end if;

  v_earliest := private.earliest_fulfilment(p_item_id, 1, v_now);
  if v_earliest is null then
    return jsonb_build_object('status', 'sold_out');
  end if;

  select ir.quantity into v_stock from public.inventory_records ir
   where ir.menu_item_id = p_item_id
     and (ir.on_date = (v_earliest at time zone v_tz)::date or ir.on_date is null)
   order by ir.on_date nulls last limit 1;
  v_low := v_stock is not null and v_stock <= 3;

  v_status := case when (v_earliest at time zone v_tz)::date = (v_now at time zone v_tz)::date
                   then 'available_today' else 'preorder' end;
  return jsonb_build_object('status', v_status, 'earliest', v_earliest, 'low_stock', v_low);
end;
$$;
revoke execute on function public.item_availability(uuid) from public;
grant execute on function public.item_availability(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- RLS
alter table public.chef_availability enable row level security;
alter table public.business_closures enable row level security;
alter table public.preorder_rules enable row level security;
alter table public.inventory_records enable row level security;
alter table public.daily_capacity enable row level security;

-- Opening hours, closures and preorder rules are public information for visible businesses.
create policy chef_availability_read on public.chef_availability for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));
create policy business_closures_read on public.business_closures for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));
create policy preorder_rules_read on public.preorder_rules for select to anon, authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id));

-- Stock and capacity: business members (and moderators) only.
create policy inventory_member_read on public.inventory_records for select to authenticated
  using (exists (select 1 from public.menu_items mi where mi.id = menu_item_id
                   and (select private.is_business_member(mi.business_id))));
create policy daily_capacity_member_read on public.daily_capacity for select to authenticated
  using ((select private.is_business_member(business_id)));

-- ---------------------------------------------------------------- grants (ADR-013)
grant select on public.chef_availability, public.business_closures, public.preorder_rules to anon, authenticated;
grant select on public.inventory_records, public.daily_capacity to authenticated;
grant select, insert, update, delete on public.chef_availability, public.business_closures,
  public.preorder_rules, public.inventory_records, public.daily_capacity to service_role;
