-- =====================================================================
-- KhaiKhai AI · 0016 event catering (Phase 3 · Milestone 3)
-- =====================================================================
-- Owner decisions (2026-12-10):
--   * ANY kitchen may take catering requests by opting in (home chefs get the
--     catering.* permissions that caterers already had); off by default.
--   * The kitchen sets a deposit % on each quote. Online deposits are SIMULATED
--     (no money moves); cash payments are recorded by the kitchen.
--   * Packages (per-person sets) are built now.
-- Lifecycle (one status on the inquiry, §8):
--   inquiry → review → quote_sent ⇄ negotiation → accepted → confirmed → in_preparation → completed
--   (+ declined by the kitchen, cancelled by the customer before acceptance).
-- A quote is never a booking: the customer accepts a quote, then the kitchen
-- confirms, and only then is a catering_bookings row written.
-- Quote maths is deterministic SQL on integer minor units (never the client,
-- never AI). All writes go through SECURITY DEFINER functions that check
-- auth.uid(), membership and permission, validate, audit, and return
-- {ok:false, error} on denial (ADR-010). Every table GRANTs explicitly (ADR-013).

-- ---------------------------------------------------------------- 0. permissions
insert into public.role_permissions (role, permission) values
  ('home_chef', 'catering.packages.manage_own'), ('home_chef', 'catering.quotes.manage_own'),
  ('home_chef', 'catering.bookings.manage_own')
on conflict do nothing;

-- ---------------------------------------------------------------- 1. catering profile (opt-in)
create table public.catering_profiles (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  accepts_catering boolean not null default false,
  min_guests integer not null default 10 check (min_guests between 1 and 5000),
  max_guests integer not null default 200 check (max_guests between 1 and 5000),
  lead_days integer not null default 3 check (lead_days between 0 and 180),
  event_types text[] not null default '{}'
    check (event_types <@ array['wedding', 'birthday', 'corporate', 'cultural', 'family', 'private_party']::text[]),
  note text check (char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  check (min_guests <= max_guests)
);
comment on table public.catering_profiles is 'Per-kitchen catering opt-in and limits. Public when the kitchen is active and accepts catering.';
create trigger catering_profiles_updated_at before update on public.catering_profiles
  for each row execute function private.set_updated_at();
alter table public.catering_profiles enable row level security;
create policy catering_profiles_read on public.catering_profiles for select to anon, authenticated
  using ((accepts_catering and private.is_business_public(business_id)) or (select private.is_business_member(business_id)));
grant select on public.catering_profiles to anon, authenticated;
grant all on public.catering_profiles to service_role;

-- ---------------------------------------------------------------- 2. packages
create table public.catering_packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  name_bn text check (char_length(name_bn) <= 80),
  description text not null default '' check (char_length(description) <= 1000),
  items text[] not null default '{}' check (cardinality(items) <= 30),
  price_per_person_minor bigint not null check (price_per_person_minor between 1 and 100000000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  min_guests integer not null default 10 check (min_guests between 1 and 5000),
  max_guests integer check (max_guests is null or max_guests between 1 and 5000),
  is_published boolean not null default false,
  sort_order integer not null default 100 check (sort_order between 0 and 32000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (max_guests is null or min_guests <= max_guests)
);
comment on table public.catering_packages is 'Per-person catering sets a kitchen offers. Prices are integer minor units in the kitchen currency.';
create index catering_packages_business_idx on public.catering_packages (business_id, sort_order) where deleted_at is null;
create trigger catering_packages_updated_at before update on public.catering_packages
  for each row execute function private.set_updated_at();
alter table public.catering_packages enable row level security;
create policy catering_packages_read on public.catering_packages for select to anon, authenticated
  using ((is_published and deleted_at is null and private.is_business_public(business_id))
         or (select private.is_business_member(business_id)));
grant select on public.catering_packages to anon, authenticated;
grant all on public.catering_packages to service_role;

-- ---------------------------------------------------------------- 3. inquiries
create table public.catering_inquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 80), -- display-name snapshot
  package_id uuid references public.catering_packages (id) on delete set null,
  event_type text not null check (event_type in ('wedding', 'birthday', 'corporate', 'cultural', 'family', 'private_party')),
  event_date date not null,
  event_time time,
  venue text check (char_length(venue) <= 200),
  city text not null check (char_length(city) between 1 and 80),
  guest_count integer not null check (guest_count between 1 and 5000),
  budget_minor bigint check (budget_minor is null or budget_minor between 1 and 10000000000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  cuisine text check (char_length(cuisine) <= 80),
  dietary text check (char_length(dietary) <= 500),
  service_style text not null default 'buffet' check (service_style in ('buffet', 'plated', 'family_style', 'drop_off')),
  delivery_preference text not null default 'delivery' check (delivery_preference in ('delivery', 'pickup', 'on_site')),
  instructions text check (char_length(instructions) <= 2000),
  status text not null default 'inquiry' check (status in
    ('inquiry', 'review', 'quote_sent', 'negotiation', 'accepted', 'confirmed', 'in_preparation', 'completed', 'declined', 'cancelled')),
  decline_reason text check (char_length(decline_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.catering_inquiries is 'Customer event-catering requests and their lifecycle status. Visible to the customer and the kitchen''s members only.';
create index catering_inquiries_business_idx on public.catering_inquiries (business_id, created_at desc);
create index catering_inquiries_customer_idx on public.catering_inquiries (customer_id, created_at desc);
create trigger catering_inquiries_updated_at before update on public.catering_inquiries
  for each row execute function private.set_updated_at();
alter table public.catering_inquiries enable row level security;
create policy catering_inquiries_read on public.catering_inquiries for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_business_member(business_id)));
grant select on public.catering_inquiries to authenticated;
grant all on public.catering_inquiries to service_role;

/** Caller is the inquiry's customer or a member of its kitchen. */
create or replace function private.can_see_catering_inquiry(p_inquiry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.catering_inquiries i
     where i.id = p_inquiry_id
       and (i.customer_id = (select auth.uid()) or private.is_business_member(i.business_id))
  );
$$;
revoke execute on function private.can_see_catering_inquiry(uuid) from public;
grant execute on function private.can_see_catering_inquiry(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- 4. quotes + items
create table public.catering_quotes (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.catering_inquiries (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  version integer not null check (version >= 1),
  status text not null default 'sent' check (status in ('sent', 'superseded', 'accepted', 'withdrawn')),
  guest_count integer not null check (guest_count between 1 and 5000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null check (total_minor > 0),
  deposit_percent integer not null check (deposit_percent between 0 and 100),
  deposit_minor bigint not null check (deposit_minor >= 0),
  valid_until date not null,
  note text check (char_length(note) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (inquiry_id, version),
  check (total_minor = subtotal_minor - discount_minor and deposit_minor <= total_minor)
);
comment on table public.catering_quotes is 'Versioned itemised quotes. Totals are computed by send_catering_quote (deterministic integer maths).';
create unique index catering_quotes_one_live on public.catering_quotes (inquiry_id) where status in ('sent', 'accepted');
alter table public.catering_quotes enable row level security;
create policy catering_quotes_read on public.catering_quotes for select to authenticated
  using ((select private.can_see_catering_inquiry(inquiry_id)));
grant select on public.catering_quotes to authenticated;
grant all on public.catering_quotes to service_role;

create table public.catering_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.catering_quotes (id) on delete cascade,
  kind text not null check (kind in ('per_person', 'fixed', 'extra')),
  label text not null check (char_length(label) between 1 and 120),
  quantity integer not null check (quantity between 1 and 100000),
  unit_minor bigint not null check (unit_minor between 0 and 10000000000),
  line_total_minor bigint not null check (line_total_minor >= 0),
  sort_order smallint not null default 0,
  check (line_total_minor = quantity * unit_minor)
);
create index catering_quote_items_quote_idx on public.catering_quote_items (quote_id, sort_order);
alter table public.catering_quote_items enable row level security;
create policy catering_quote_items_read on public.catering_quote_items for select to authenticated
  using (exists (select 1 from public.catering_quotes q where q.id = quote_id));  -- quotes RLS applies
grant select on public.catering_quote_items to authenticated;
grant all on public.catering_quote_items to service_role;

-- ---------------------------------------------------------------- 5. negotiation messages
create table public.catering_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.catering_inquiries (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  side text not null check (side in ('customer', 'kitchen', 'system')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index catering_messages_inquiry_idx on public.catering_messages (inquiry_id, created_at);
alter table public.catering_messages enable row level security;
create policy catering_messages_read on public.catering_messages for select to authenticated
  using ((select private.can_see_catering_inquiry(inquiry_id)));
grant select on public.catering_messages to authenticated;
grant all on public.catering_messages to service_role;

-- ---------------------------------------------------------------- 6. payments (simulated / cash)
create table public.catering_payments (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.catering_inquiries (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('deposit', 'balance')),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  method text not null check (method in ('simulated_online', 'cash')),
  is_simulated boolean not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (is_simulated = (method = 'simulated_online'))
);
comment on table public.catering_payments is 'Deposit and balance records. simulated_online moves no money; cash is recorded by the kitchen.';
create index catering_payments_inquiry_idx on public.catering_payments (inquiry_id, created_at);
alter table public.catering_payments enable row level security;
create policy catering_payments_read on public.catering_payments for select to authenticated
  using ((select private.can_see_catering_inquiry(inquiry_id)));
grant select on public.catering_payments to authenticated;
grant all on public.catering_payments to service_role;

-- ---------------------------------------------------------------- 7. bookings (after kitchen confirmation)
create table public.catering_bookings (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null unique references public.catering_inquiries (id) on delete cascade,
  quote_id uuid not null references public.catering_quotes (id) on delete restrict,
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  event_date date not null,
  guest_count integer not null check (guest_count between 1 and 5000),
  total_minor bigint not null check (total_minor > 0),
  deposit_minor bigint not null check (deposit_minor >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz not null default now()
);
comment on table public.catering_bookings is 'A confirmed catering booking: snapshot of the accepted quote at the moment the kitchen confirmed.';
create index catering_bookings_business_idx on public.catering_bookings (business_id, event_date);
alter table public.catering_bookings enable row level security;
create policy catering_bookings_read on public.catering_bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_business_member(business_id)));
grant select on public.catering_bookings to authenticated;
grant all on public.catering_bookings to service_role;

-- ---------------------------------------------------------------- helpers
/** NULL when the caller is a member of this kitchen holding the permission; otherwise an error code. */
create or replace function private.catering_guard(p_business_id uuid, p_permission text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_business_id is null or not private.is_business_member(p_business_id) then 'not_found'
    when not private.has_permission(p_permission) then 'forbidden'
    else null end;
$$;
revoke execute on function private.catering_guard(uuid, text) from public;

/** Today's date in the kitchen's own time zone. */
create or replace function private.business_today(p_business_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce((select b.time_zone from public.businesses b where b.id = p_business_id), 'UTC'))::date;
$$;
revoke execute on function private.business_today(uuid) from public;

create or replace function private.catering_amount_paid(p_inquiry_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(p.amount_minor), 0)::bigint from public.catering_payments p where p.inquiry_id = p_inquiry_id;
$$;
revoke execute on function private.catering_amount_paid(uuid) from public;

-- ---------------------------------------------------------------- 8. kitchen: profile
create or replace function public.save_catering_profile(p_business_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.catering_guard(p_business_id, 'business.manage_own');
  v_accepts boolean;
  v_min integer;
  v_max integer;
  v_lead integer;
  v_types text[];
  v_note text;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('catering.profile_save', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  begin
    v_accepts := coalesce((p ->> 'accepts_catering')::boolean, false);
    v_min := coalesce((p ->> 'min_guests')::integer, 10);
    v_max := coalesce((p ->> 'max_guests')::integer, 200);
    v_lead := coalesce((p ->> 'lead_days')::integer, 3);
    v_types := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'event_types', '[]'::jsonb))), '{}');
    v_note := nullif(btrim(coalesce(p ->> 'note', '')), '');
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if v_min not between 1 and 5000 or v_max not between 1 and 5000 or v_min > v_max or v_lead not between 0 and 180
     or not (v_types <@ array['wedding', 'birthday', 'corporate', 'cultural', 'family', 'private_party']::text[])
     or char_length(coalesce(v_note, '')) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.catering_profiles (business_id, accepts_catering, min_guests, max_guests, lead_days, event_types, note)
  values (p_business_id, v_accepts, v_min, v_max, v_lead, v_types, v_note)
  on conflict (business_id) do update set accepts_catering = excluded.accepts_catering, min_guests = excluded.min_guests,
    max_guests = excluded.max_guests, lead_days = excluded.lead_days, event_types = excluded.event_types, note = excluded.note;
  perform private.write_audit('catering.profile_save', 'success', 'business', p_business_id::text,
    jsonb_build_object('accepts_catering', v_accepts));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 9. kitchen: packages
create or replace function public.save_catering_package(p_business_id uuid, p_package_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.catering_guard(p_business_id, 'catering.packages.manage_own');
  v_currency char(3);
  v_name text;
  v_name_bn text;
  v_desc text;
  v_items text[];
  v_price bigint;
  v_min integer;
  v_max integer;
  v_sort integer;
  v_id uuid;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('catering.package_save', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  begin
    v_name := btrim(coalesce(p ->> 'name', ''));
    v_name_bn := nullif(btrim(coalesce(p ->> 'name_bn', '')), '');
    v_desc := btrim(coalesce(p ->> 'description', ''));
    v_items := array(select btrim(x) from jsonb_array_elements_text(coalesce(p -> 'items', '[]'::jsonb)) x where btrim(x) <> '');
    v_price := (p ->> 'price_per_person_minor')::bigint;
    v_min := coalesce((p ->> 'min_guests')::integer, 10);
    v_max := (p ->> 'max_guests')::integer;
    v_sort := coalesce((p ->> 'sort_order')::integer, 100);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if char_length(v_name) not between 2 and 80 or char_length(coalesce(v_name_bn, '')) > 80 or char_length(v_desc) > 1000
     or cardinality(v_items) > 30 or exists (select 1 from unnest(v_items) x where char_length(x) > 120)
     or v_price is null or v_price not between 1 and 100000000
     or v_min not between 1 and 5000 or (v_max is not null and (v_max not between 1 and 5000 or v_max < v_min))
     or v_sort not between 0 and 32000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select b.currency into v_currency from public.businesses b where b.id = p_business_id;
  if p_package_id is null then
    insert into public.catering_packages (business_id, name, name_bn, description, items, price_per_person_minor, currency, min_guests, max_guests, sort_order)
    values (p_business_id, v_name, v_name_bn, v_desc, v_items, v_price, v_currency, v_min, v_max, v_sort)
    returning id into v_id;
  else
    update public.catering_packages c
       set name = v_name, name_bn = v_name_bn, description = v_desc, items = v_items, price_per_person_minor = v_price,
           min_guests = v_min, max_guests = v_max, sort_order = v_sort
     where c.id = p_package_id and c.business_id = p_business_id and c.deleted_at is null
    returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  perform private.write_audit('catering.package_save', 'success', 'catering_package', v_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.set_catering_package_published(p_package_id uuid, p_published boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select c.business_id from public.catering_packages c where c.id = p_package_id and c.deleted_at is null);
  v_err text := private.catering_guard(v_business, 'catering.packages.manage_own');
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  update public.catering_packages c set is_published = coalesce(p_published, false) where c.id = p_package_id;
  perform private.write_audit('catering.package_publish', 'success', 'catering_package', p_package_id::text,
    jsonb_build_object('published', coalesce(p_published, false)));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.delete_catering_package(p_package_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select c.business_id from public.catering_packages c where c.id = p_package_id and c.deleted_at is null);
  v_err text := private.catering_guard(v_business, 'catering.packages.manage_own');
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  update public.catering_packages c set deleted_at = now(), is_published = false where c.id = p_package_id;
  perform private.write_audit('catering.package_delete', 'success', 'catering_package', p_package_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 10. customer: inquiry
create or replace function public.submit_catering_inquiry(p_business_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.catering_profiles;
  v_currency char(3);
  v_today date;
  v_name text;
  v_pkg uuid;
  v_type text;
  v_date date;
  v_time time;
  v_venue text;
  v_city text;
  v_guests integer;
  v_budget bigint;
  v_cuisine text;
  v_dietary text;
  v_style text;
  v_delivery text;
  v_instr text;
  v_id uuid;
begin
  if v_uid is null or not private.has_permission('catering.request') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select cp.* into v_profile from public.catering_profiles cp where cp.business_id = p_business_id;
  if not found or not v_profile.accepts_catering or not private.is_business_public(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'own_kitchen');
  end if;
  begin
    v_pkg := nullif(p ->> 'package_id', '')::uuid;
    v_type := p ->> 'event_type';
    v_date := (p ->> 'event_date')::date;
    v_time := nullif(p ->> 'event_time', '')::time;
    v_venue := nullif(btrim(coalesce(p ->> 'venue', '')), '');
    v_city := btrim(coalesce(p ->> 'city', ''));
    v_guests := (p ->> 'guest_count')::integer;
    v_budget := nullif(p ->> 'budget_minor', '')::bigint;
    v_cuisine := nullif(btrim(coalesce(p ->> 'cuisine', '')), '');
    v_dietary := nullif(btrim(coalesce(p ->> 'dietary', '')), '');
    v_style := coalesce(nullif(p ->> 'service_style', ''), 'buffet');
    v_delivery := coalesce(nullif(p ->> 'delivery_preference', ''), 'delivery');
    v_instr := nullif(btrim(coalesce(p ->> 'instructions', '')), '');
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if v_type is null or v_type not in ('wedding', 'birthday', 'corporate', 'cultural', 'family', 'private_party')
     or v_date is null or char_length(v_city) not between 1 and 80 or char_length(coalesce(v_venue, '')) > 200
     or v_guests is null or v_guests not between 1 and 5000
     or (v_budget is not null and v_budget not between 1 and 10000000000)
     or char_length(coalesce(v_cuisine, '')) > 80 or char_length(coalesce(v_dietary, '')) > 500
     or char_length(coalesce(v_instr, '')) > 2000
     or v_style not in ('buffet', 'plated', 'family_style', 'drop_off')
     or v_delivery not in ('delivery', 'pickup', 'on_site') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_guests < v_profile.min_guests or v_guests > v_profile.max_guests then
    return jsonb_build_object('ok', false, 'error', 'guests_out_of_range');
  end if;
  v_today := private.business_today(p_business_id);
  if v_date < v_today + v_profile.lead_days then
    return jsonb_build_object('ok', false, 'error', 'too_soon');
  end if;
  if v_date > v_today + 365 then
    return jsonb_build_object('ok', false, 'error', 'too_far');
  end if;
  if v_pkg is not null and not exists (
       select 1 from public.catering_packages c
        where c.id = v_pkg and c.business_id = p_business_id and c.is_published and c.deleted_at is null) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if (select count(*) from public.catering_inquiries i
       where i.customer_id = v_uid and i.status in ('inquiry', 'review', 'quote_sent', 'negotiation')) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_open');
  end if;
  select b.currency into v_currency from public.businesses b where b.id = p_business_id;
  select p2.display_name into v_name from public.profiles p2 where p2.id = v_uid;
  insert into public.catering_inquiries (business_id, customer_id, customer_name, package_id, event_type, event_date, event_time,
    venue, city, guest_count, budget_minor, currency, cuisine, dietary, service_style, delivery_preference, instructions)
  values (p_business_id, v_uid, coalesce(nullif(btrim(v_name), ''), 'Customer'), v_pkg, v_type, v_date, v_time,
    v_venue, v_city, v_guests, v_budget, v_currency, v_cuisine, v_dietary, v_style, v_delivery, v_instr)
  returning id into v_id;
  perform private.write_audit('catering.inquiry_submitted', 'success', 'catering_inquiry', v_id::text,
    jsonb_build_object('guests', v_guests, 'event_type', v_type));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.cancel_catering_inquiry(p_inquiry_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id and i.customer_id = (select auth.uid()) for update;
  if (select auth.uid()) is null or not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_inq.status not in ('inquiry', 'review', 'quote_sent', 'negotiation') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  update public.catering_quotes q set status = 'withdrawn' where q.inquiry_id = p_inquiry_id and q.status = 'sent';
  update public.catering_inquiries i set status = 'cancelled' where i.id = p_inquiry_id;
  insert into public.catering_messages (inquiry_id, side, body) values (p_inquiry_id, 'system', 'cancelled_by_customer');
  perform private.write_audit('catering.inquiry_cancelled', 'success', 'catering_inquiry', p_inquiry_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 11. kitchen: review / decline
create or replace function public.mark_catering_inquiry_reviewing(p_inquiry_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_err text;
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.quotes.manage_own');
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if v_inq.status <> 'inquiry' then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  update public.catering_inquiries i set status = 'review' where i.id = p_inquiry_id;
  perform private.write_audit('catering.inquiry_review', 'success', 'catering_inquiry', p_inquiry_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.decline_catering_inquiry(p_inquiry_id uuid, p_reason text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_err text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.quotes.manage_own');
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if v_inq.status not in ('inquiry', 'review', 'quote_sent', 'negotiation') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if char_length(coalesce(v_reason, '')) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.catering_quotes q set status = 'withdrawn' where q.inquiry_id = p_inquiry_id and q.status = 'sent';
  update public.catering_inquiries i set status = 'declined', decline_reason = v_reason where i.id = p_inquiry_id;
  insert into public.catering_messages (inquiry_id, side, body) values (p_inquiry_id, 'system', 'declined_by_kitchen');
  perform private.write_audit('catering.inquiry_declined', 'success', 'catering_inquiry', p_inquiry_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 12. kitchen: itemised quote
-- p = { guest_count, items: [{kind, label, quantity?, unit_minor}], discount_minor, deposit_percent, valid_until, note }
-- per_person lines default their quantity to guest_count. All maths here, in integers.
create or replace function public.send_catering_quote(p_inquiry_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_err text;
  v_guests integer;
  v_discount bigint;
  v_pct integer;
  v_valid date;
  v_note text;
  v_items jsonb := coalesce(p -> 'items', '[]'::jsonb);
  v_subtotal bigint := 0;
  v_total bigint;
  v_deposit bigint;
  v_version integer;
  v_quote uuid;
  r record;
  v_kind text;
  v_label text;
  v_qty integer;
  v_unit bigint;
  i integer := 0;
begin
  select * into v_inq from public.catering_inquiries x where x.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.quotes.manage_own');
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('catering.quote_sent', 'denied', 'catering_inquiry', p_inquiry_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  if v_inq.status not in ('inquiry', 'review', 'quote_sent', 'negotiation') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  begin
    v_guests := coalesce((p ->> 'guest_count')::integer, v_inq.guest_count);
    v_discount := coalesce((p ->> 'discount_minor')::bigint, 0);
    v_pct := coalesce((p ->> 'deposit_percent')::integer, 0);
    v_valid := (p ->> 'valid_until')::date;
    v_note := nullif(btrim(coalesce(p ->> 'note', '')), '');
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if v_guests not between 1 and 5000 or v_discount < 0 or v_pct not between 0 and 100
     or v_valid is null or v_valid < private.business_today(v_inq.business_id) or v_valid > v_inq.event_date
     or char_length(coalesce(v_note, '')) > 1000
     or jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) not between 1 and 40 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  -- Validate every line before writing anything.
  for r in select value from jsonb_array_elements(v_items) loop
    begin
      v_kind := r.value ->> 'kind';
      v_label := btrim(coalesce(r.value ->> 'label', ''));
      v_unit := (r.value ->> 'unit_minor')::bigint;
      v_qty := case when v_kind = 'per_person' then coalesce((r.value ->> 'quantity')::integer, v_guests)
                    else coalesce((r.value ->> 'quantity')::integer, 1) end;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'invalid');
    end;
    if v_kind is null or v_kind not in ('per_person', 'fixed', 'extra') or char_length(v_label) not between 1 and 120
       or v_unit is null or v_unit not between 0 and 10000000000 or v_qty not between 1 and 100000 then
      return jsonb_build_object('ok', false, 'error', 'invalid');
    end if;
    v_subtotal := v_subtotal + v_qty::bigint * v_unit;
  end loop;
  v_total := v_subtotal - v_discount;
  if v_total <= 0 or v_total > 1000000000000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_total');
  end if;
  -- Deposit: percent of total, rounded half-up to a whole minor unit.
  v_deposit := (v_total * v_pct + 50) / 100;

  update public.catering_quotes q set status = 'superseded' where q.inquiry_id = p_inquiry_id and q.status = 'sent';
  select coalesce(max(q.version), 0) + 1 into v_version from public.catering_quotes q where q.inquiry_id = p_inquiry_id;
  insert into public.catering_quotes (inquiry_id, business_id, version, guest_count, currency, subtotal_minor, discount_minor,
    total_minor, deposit_percent, deposit_minor, valid_until, note, created_by)
  values (p_inquiry_id, v_inq.business_id, v_version, v_guests, v_inq.currency, v_subtotal, v_discount,
    v_total, v_pct, v_deposit, v_valid, v_note, (select auth.uid()))
  returning id into v_quote;
  for r in select value from jsonb_array_elements(v_items) loop
    v_kind := r.value ->> 'kind';
    v_unit := (r.value ->> 'unit_minor')::bigint;
    v_qty := case when v_kind = 'per_person' then coalesce((r.value ->> 'quantity')::integer, v_guests)
                  else coalesce((r.value ->> 'quantity')::integer, 1) end;
    insert into public.catering_quote_items (quote_id, kind, label, quantity, unit_minor, line_total_minor, sort_order)
    values (v_quote, v_kind, btrim(r.value ->> 'label'), v_qty, v_unit, v_qty::bigint * v_unit, i);
    i := i + 1;
  end loop;
  update public.catering_inquiries x set status = 'quote_sent' where x.id = p_inquiry_id;
  insert into public.catering_messages (inquiry_id, side, body) values (p_inquiry_id, 'system', 'quote_sent:' || v_version);
  perform private.write_audit('catering.quote_sent', 'success', 'catering_quote', v_quote::text,
    jsonb_build_object('version', v_version, 'total_minor', v_total));
  return jsonb_build_object('ok', true, 'id', v_quote, 'version', v_version, 'total_minor', v_total, 'deposit_minor', v_deposit);
end;
$$;

-- ---------------------------------------------------------------- 13. negotiation thread
create or replace function public.post_catering_message(p_inquiry_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inq public.catering_inquiries;
  v_side text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  if v_uid is null or not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_inq.customer_id = v_uid then
    v_side := 'customer';
  elsif private.is_business_member(v_inq.business_id) then
    if not private.has_permission('catering.quotes.manage_own') then
      return jsonb_build_object('ok', false, 'error', 'forbidden');
    end if;
    v_side := 'kitchen';
  else
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_inq.status in ('declined', 'cancelled', 'completed') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if char_length(v_body) not between 1 and 2000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.catering_messages (inquiry_id, sender_id, side, body) values (p_inquiry_id, v_uid, v_side, v_body);
  -- A customer reply to a sent quote opens negotiation.
  if v_side = 'customer' and v_inq.status = 'quote_sent' then
    update public.catering_inquiries i set status = 'negotiation' where i.id = p_inquiry_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 14. customer: accept quote
-- p_method: 'simulated_online' records a SIMULATED deposit now; 'cash' leaves it for the kitchen to record.
create or replace function public.accept_catering_quote(p_quote_id uuid, p_method text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_quote public.catering_quotes;
  v_inq public.catering_inquiries;
begin
  select * into v_quote from public.catering_quotes q where q.id = p_quote_id;
  if v_uid is null or not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_inq from public.catering_inquiries i where i.id = v_quote.inquiry_id and i.customer_id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('catering.request') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_method is null or p_method not in ('simulated_online', 'cash') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_quote.status <> 'sent' or v_inq.status not in ('quote_sent', 'negotiation') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if v_quote.valid_until < private.business_today(v_quote.business_id) then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  update public.catering_quotes q set status = 'accepted' where q.id = p_quote_id;
  update public.catering_inquiries i set status = 'accepted' where i.id = v_inq.id;
  if p_method = 'simulated_online' and v_quote.deposit_minor > 0 then
    insert into public.catering_payments (inquiry_id, business_id, kind, amount_minor, currency, method, is_simulated, recorded_by)
    values (v_inq.id, v_quote.business_id, 'deposit', v_quote.deposit_minor, v_quote.currency, 'simulated_online', true, v_uid);
  end if;
  insert into public.catering_messages (inquiry_id, side, body) values (v_inq.id, 'system', 'quote_accepted:' || v_quote.version);
  perform private.write_audit('catering.quote_accepted', 'success', 'catering_quote', p_quote_id::text,
    jsonb_build_object('method', p_method, 'simulated', p_method = 'simulated_online'));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 15. kitchen: confirm, payments, progress
create or replace function public.confirm_catering_booking(p_inquiry_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_quote public.catering_quotes;
  v_err text;
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.bookings.manage_own');
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('catering.booking_confirmed', 'denied', 'catering_inquiry', p_inquiry_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  if v_inq.status <> 'accepted' then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  select * into v_quote from public.catering_quotes q where q.inquiry_id = p_inquiry_id and q.status = 'accepted';
  insert into public.catering_bookings (inquiry_id, quote_id, business_id, customer_id, event_date, guest_count, total_minor, deposit_minor, currency, confirmed_by)
  values (p_inquiry_id, v_quote.id, v_inq.business_id, v_inq.customer_id, v_inq.event_date, v_quote.guest_count,
    v_quote.total_minor, v_quote.deposit_minor, v_quote.currency, (select auth.uid()));
  update public.catering_inquiries i set status = 'confirmed' where i.id = p_inquiry_id;
  insert into public.catering_messages (inquiry_id, side, body) values (p_inquiry_id, 'system', 'booking_confirmed');
  perform private.write_audit('catering.booking_confirmed', 'success', 'catering_inquiry', p_inquiry_id::text,
    jsonb_build_object('total_minor', v_quote.total_minor));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.record_catering_payment(p_inquiry_id uuid, p_kind text, p_amount_minor bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_quote public.catering_quotes;
  v_err text;
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.bookings.manage_own');
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if v_inq.status not in ('accepted', 'confirmed', 'in_preparation', 'completed') then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if p_kind is null or p_kind not in ('deposit', 'balance') or p_amount_minor is null or p_amount_minor <= 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_quote from public.catering_quotes q where q.inquiry_id = p_inquiry_id and q.status = 'accepted';
  if p_amount_minor > v_quote.total_minor - private.catering_amount_paid(p_inquiry_id) then
    return jsonb_build_object('ok', false, 'error', 'exceeds_balance');
  end if;
  insert into public.catering_payments (inquiry_id, business_id, kind, amount_minor, currency, method, is_simulated, recorded_by)
  values (p_inquiry_id, v_inq.business_id, p_kind, p_amount_minor, v_quote.currency, 'cash', false, (select auth.uid()));
  perform private.write_audit('catering.payment_recorded', 'success', 'catering_inquiry', p_inquiry_id::text,
    jsonb_build_object('kind', p_kind, 'amount_minor', p_amount_minor, 'method', 'cash'));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.advance_catering_booking(p_inquiry_id uuid, p_to text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inq public.catering_inquiries;
  v_err text;
begin
  select * into v_inq from public.catering_inquiries i where i.id = p_inquiry_id for update;
  v_err := private.catering_guard(v_inq.business_id, 'catering.bookings.manage_own');
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if not ((v_inq.status = 'confirmed' and p_to = 'in_preparation') or (v_inq.status = 'in_preparation' and p_to = 'completed')) then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  update public.catering_inquiries i set status = p_to where i.id = p_inquiry_id;
  insert into public.catering_messages (inquiry_id, side, body) values (p_inquiry_id, 'system', 'status:' || p_to);
  perform private.write_audit('catering.booking_progress', 'success', 'catering_inquiry', p_inquiry_id::text,
    jsonb_build_object('to', p_to));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- grants
revoke execute on function public.save_catering_profile(uuid, jsonb) from public;
revoke execute on function public.save_catering_package(uuid, uuid, jsonb) from public;
revoke execute on function public.set_catering_package_published(uuid, boolean) from public;
revoke execute on function public.delete_catering_package(uuid) from public;
revoke execute on function public.submit_catering_inquiry(uuid, jsonb) from public;
revoke execute on function public.cancel_catering_inquiry(uuid) from public;
revoke execute on function public.mark_catering_inquiry_reviewing(uuid) from public;
revoke execute on function public.decline_catering_inquiry(uuid, text) from public;
revoke execute on function public.send_catering_quote(uuid, jsonb) from public;
revoke execute on function public.post_catering_message(uuid, text) from public;
revoke execute on function public.accept_catering_quote(uuid, text) from public;
revoke execute on function public.confirm_catering_booking(uuid) from public;
revoke execute on function public.record_catering_payment(uuid, text, bigint) from public;
revoke execute on function public.advance_catering_booking(uuid, text) from public;
grant execute on function public.save_catering_profile(uuid, jsonb) to authenticated, service_role;
grant execute on function public.save_catering_package(uuid, uuid, jsonb) to authenticated, service_role;
grant execute on function public.set_catering_package_published(uuid, boolean) to authenticated, service_role;
grant execute on function public.delete_catering_package(uuid) to authenticated, service_role;
grant execute on function public.submit_catering_inquiry(uuid, jsonb) to authenticated, service_role;
grant execute on function public.cancel_catering_inquiry(uuid) to authenticated, service_role;
grant execute on function public.mark_catering_inquiry_reviewing(uuid) to authenticated, service_role;
grant execute on function public.decline_catering_inquiry(uuid, text) to authenticated, service_role;
grant execute on function public.send_catering_quote(uuid, jsonb) to authenticated, service_role;
grant execute on function public.post_catering_message(uuid, text) to authenticated, service_role;
grant execute on function public.accept_catering_quote(uuid, text) to authenticated, service_role;
grant execute on function public.confirm_catering_booking(uuid) to authenticated, service_role;
grant execute on function public.record_catering_payment(uuid, text, bigint) to authenticated, service_role;
grant execute on function public.advance_catering_booking(uuid, text) to authenticated, service_role;
