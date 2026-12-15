-- =====================================================================
-- KhaiKhai AI · 0021 vendor ledger, commission, simulated payouts (Phase 3 · Milestone 5, spec §9)
-- =====================================================================
-- Owner decision (2026-12-15): platform commission 10 % of the FOOD subtotal (delivery charge
-- stays with the kitchen); configurable by super admins with an effective date.
-- Payouts are SIMULATED: no money moves; every payout row is is_simulated = true.
--
-- Ledger = what the platform owes the kitchen (sum of signed entries, per currency):
--   order completed, online (simulated) payment: sale +total, commission −c
--   order completed, cash:                       sale +total, cash_collected −total, commission −c
--   refund approved, online:                     refund −total, commission_reversal +c
--   refund approved, cash (kitchen repaid cash): commission_reversal +c
--   simulated payout:                            payout −amount
--   c = round_half_up(subtotal × rate_bp / 10000), rate = rule in force when the order completed.
-- Entries are written only by triggers / audited functions, once per (order, kind).
-- Orders completed before this migration are not back-filled (documented).

-- ---------------------------------------------------------------- 1. commission rules
create table public.commission_rules (
  id bigint generated always as identity primary key,
  rate_bp integer not null check (rate_bp between 0 and 5000),
  effective_from timestamptz not null,
  note text check (char_length(note) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index commission_rules_effective_idx on public.commission_rules (effective_from desc);
alter table public.commission_rules enable row level security;
create policy commission_rules_read on public.commission_rules for select to authenticated using (true);
grant select on public.commission_rules to authenticated;
grant all on public.commission_rules to service_role;
insert into public.commission_rules (rate_bp, effective_from, note)
values (1000, '2026-12-15T00:00:00+06', 'Owner decision 2026-12-15: 10% of the food subtotal');

create or replace function private.commission_rate_at(p_at timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select r.rate_bp from public.commission_rules r where r.effective_from <= p_at
                    order by r.effective_from desc, r.id desc limit 1), 0);
$$;
revoke execute on function private.commission_rate_at(timestamptz) from public;

-- ---------------------------------------------------------------- 2. ledger
create table public.vendor_ledger_entries (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  kind text not null check (kind in ('sale', 'cash_collected', 'commission', 'refund', 'commission_reversal', 'payout')),
  amount_minor bigint not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  commission_rate_bp integer check (commission_rate_bp between 0 and 5000),
  is_simulated boolean not null default false,
  memo text check (char_length(memo) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind <> 'payout' or (is_simulated and amount_minor < 0)),
  check ((kind in ('sale', 'commission_reversal') and amount_minor >= 0)
      or (kind in ('cash_collected', 'commission', 'refund', 'payout') and amount_minor <= 0))
);
comment on table public.vendor_ledger_entries is 'Kitchen earnings ledger. Payouts are SIMULATED (no money moves). Written only by triggers and audited functions.';
create unique index vendor_ledger_once_per_order on public.vendor_ledger_entries (order_id, kind) where order_id is not null;
create index vendor_ledger_business_idx on public.vendor_ledger_entries (business_id, id desc);
alter table public.vendor_ledger_entries enable row level security;
create policy vendor_ledger_read on public.vendor_ledger_entries for select to authenticated
  using ((select private.is_business_member(business_id)) or (select private.has_permission('admin.reports.view')));
grant select on public.vendor_ledger_entries to authenticated;
grant all on public.vendor_ledger_entries to service_role;

-- ---------------------------------------------------------------- 3. triggers
create or replace function private.ledger_on_order_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate integer := private.commission_rate_at(now());
  v_commission bigint := ((new.subtotal_minor * v_rate) * 2 + 10000) / 20000; -- half-up, exact integers
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    insert into public.vendor_ledger_entries (business_id, order_id, kind, amount_minor, currency, memo)
    values (new.business_id, new.id, 'sale', new.total_minor, new.currency, new.order_number)
    on conflict do nothing;
    if new.payment_method = 'cash' then
      insert into public.vendor_ledger_entries (business_id, order_id, kind, amount_minor, currency, memo)
      values (new.business_id, new.id, 'cash_collected', -new.total_minor, new.currency, 'Collected in cash by the kitchen')
      on conflict do nothing;
    end if;
    insert into public.vendor_ledger_entries (business_id, order_id, kind, amount_minor, currency, commission_rate_bp, memo)
    values (new.business_id, new.id, 'commission', -v_commission, new.currency, v_rate, 'Platform commission on the food subtotal')
    on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function private.ledger_on_order_completed() from public;
create trigger orders_ledger_completed after update of status on public.orders
  for each row execute function private.ledger_on_order_completed();

create or replace function private.ledger_on_refund_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_commission bigint;
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    select * into v_order from public.orders o where o.id = new.order_id;
    select -e.amount_minor into v_commission from public.vendor_ledger_entries e where e.order_id = new.order_id and e.kind = 'commission';
    if v_order.payment_method <> 'cash' then
      insert into public.vendor_ledger_entries (business_id, order_id, kind, amount_minor, currency, is_simulated, memo)
      values (v_order.business_id, v_order.id, 'refund', -v_order.total_minor, v_order.currency, true, 'Refund to the customer (simulated)')
      on conflict do nothing;
    end if;
    if v_commission is not null then
      insert into public.vendor_ledger_entries (business_id, order_id, kind, amount_minor, currency, memo)
      values (v_order.business_id, v_order.id, 'commission_reversal', v_commission, v_order.currency, 'Commission returned on refund')
      on conflict do nothing;
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.ledger_on_refund_approved() from public;
create trigger refund_requests_ledger after update of status on public.refund_requests
  for each row execute function private.ledger_on_refund_approved();

-- ---------------------------------------------------------------- 4. reads
/** Per-currency totals for one kitchen (members). */
create or replace function public.kitchen_ledger_summary(p_business_id uuid)
returns table (currency text, balance_minor bigint, sales_minor bigint, commission_minor bigint, refunds_minor bigint,
               cash_collected_minor bigint, payouts_minor bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then return; end if;
  return query
    select e.currency::text, sum(e.amount_minor)::bigint,
           coalesce(sum(e.amount_minor) filter (where e.kind = 'sale'), 0)::bigint,
           coalesce(sum(e.amount_minor) filter (where e.kind in ('commission', 'commission_reversal')), 0)::bigint,
           coalesce(sum(e.amount_minor) filter (where e.kind = 'refund'), 0)::bigint,
           coalesce(sum(e.amount_minor) filter (where e.kind = 'cash_collected'), 0)::bigint,
           coalesce(sum(e.amount_minor) filter (where e.kind = 'payout'), 0)::bigint
      from public.vendor_ledger_entries e
     where e.business_id = p_business_id
     group by e.currency
     order by e.currency;
end;
$$;

/** Platform revenue by month and currency (admin.reports.view). Commission net of reversals. */
create or replace function public.platform_revenue()
returns table (month date, currency text, orders integer, gross_sales_minor bigint, commission_minor bigint, simulated_payouts_minor bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.has_permission('admin.reports.view') then return; end if;
  return query
    select date_trunc('month', e.created_at at time zone 'Asia/Dhaka')::date, e.currency::text,
           (count(*) filter (where e.kind = 'sale'))::integer,
           coalesce(sum(e.amount_minor) filter (where e.kind = 'sale'), 0)::bigint,
           (-coalesce(sum(e.amount_minor) filter (where e.kind in ('commission', 'commission_reversal')), 0))::bigint,
           (-coalesce(sum(e.amount_minor) filter (where e.kind = 'payout'), 0))::bigint
      from public.vendor_ledger_entries e
     group by 1, 2
     order by 1 desc, 2
     limit 120;
end;
$$;

-- ---------------------------------------------------------------- 5. writes
/** Owner requests a SIMULATED payout of the full positive balance in one currency. No money moves. */
create or replace function public.request_simulated_payout(p_business_id uuid, p_currency text, p_expected_minor bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_balance bigint;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.is_business_member(p_business_id, true) or not private.has_permission('business.manage_own') then
    perform private.write_audit('ledger.payout_requested', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || p_business_id::text));
  select coalesce(sum(e.amount_minor), 0) into v_balance from public.vendor_ledger_entries e
   where e.business_id = p_business_id and e.currency = p_currency;
  if v_balance <= 0 then return jsonb_build_object('ok', false, 'error', 'nothing_to_pay'); end if;
  if p_expected_minor is distinct from v_balance then return jsonb_build_object('ok', false, 'error', 'stale'); end if;
  insert into public.vendor_ledger_entries (business_id, kind, amount_minor, currency, is_simulated, memo, created_by)
  values (p_business_id, 'payout', -v_balance, p_currency, true, 'Simulated payout — no money was transferred', (select auth.uid()));
  perform private.write_audit('ledger.payout_requested', 'success', 'business', p_business_id::text,
    jsonb_build_object('amount_minor', v_balance, 'currency', p_currency, 'simulated', true));
  return jsonb_build_object('ok', true, 'amount_minor', v_balance);
end;
$$;

/** Super admins change the commission rate from a date (never retroactive to completed orders). */
create or replace function public.set_commission_rate(p_rate_bp integer, p_effective_from timestamptz, p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if (select auth.uid()) is null or not private.has_permission('admin.settings.manage') then
    if (select auth.uid()) is not null then
      perform private.write_audit('commission.rate_set', 'denied', 'commission_rules', null, jsonb_build_object('rate_bp', p_rate_bp));
    end if;
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_rate_bp is null or p_rate_bp not between 0 and 5000 or p_effective_from is null
     or p_effective_from < now() - interval '1 minute' or char_length(coalesce(v_note, '')) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.commission_rules (rate_bp, effective_from, note, created_by)
  values (p_rate_bp, greatest(p_effective_from, now()), v_note, (select auth.uid()));
  perform private.write_audit('commission.rate_set', 'success', 'commission_rules', null,
    jsonb_build_object('rate_bp', p_rate_bp, 'effective_from', p_effective_from));
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.kitchen_ledger_summary(uuid) from public;
revoke execute on function public.platform_revenue() from public;
revoke execute on function public.request_simulated_payout(uuid, text, bigint) from public;
revoke execute on function public.set_commission_rate(integer, timestamptz, text) from public;
grant execute on function public.kitchen_ledger_summary(uuid) to authenticated, service_role;
grant execute on function public.platform_revenue() to authenticated, service_role;
grant execute on function public.request_simulated_payout(uuid, text, bigint) to authenticated, service_role;
grant execute on function public.set_commission_rate(integer, timestamptz, text) to authenticated, service_role;
