-- =====================================================================
-- KhaiKhai AI · 0024 AI approval queue (Phase 4 · M2 part C, spec §14.3)
-- =====================================================================
-- AI may PREPARE consequential actions; a human with the right permission decides.
-- Owner decision (2026-12-15): the only AI-proposable action is a PRICE CHANGE — applying
-- a saved costing's suggested price to a dish size. Approving runs the same audited,
-- stale-guarded public.apply_pricing_suggestion (0017) as the caller; nothing else can
-- execute a request. Requests expire after 7 days and are visible to the kitchen's members.

create table public.ai_approval_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  action text not null check (action = 'apply_price'),
  calc_id uuid references public.pricing_calculations (id) on delete set null,
  variant_id uuid references public.menu_variants (id) on delete set null,
  currency char(3) not null,
  from_price_minor bigint not null check (from_price_minor >= 0),
  to_price_minor bigint not null check (to_price_minor > 0),
  summary text not null check (char_length(summary) between 1 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'failed', 'expired')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 500),
  failure_reason text check (char_length(failure_reason) <= 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create unique index ai_approval_one_pending on public.ai_approval_requests (variant_id) where status = 'pending';
create index ai_approval_business_idx on public.ai_approval_requests (business_id, created_at desc);
alter table public.ai_approval_requests enable row level security;
create policy ai_approval_requests_member_read on public.ai_approval_requests for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.ai_approval_requests to authenticated;
grant all on public.ai_approval_requests to service_role;

-- Prepares (never applies) a price change. Members with pricing.use + menu.manage_own.
create or replace function public.create_ai_price_approval(p_calc_id uuid, p_variant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_calc public.pricing_calculations;
  v_price bigint;
  v_currency char(3);
  v_name text;
  v_existing uuid;
  v_id uuid;
begin
  select * into v_calc from public.pricing_calculations c where c.id = p_calc_id;
  if v_uid is null or v_calc.id is null or not private.is_business_member(v_calc.business_id)
     or not private.has_permission('pricing.use') or not private.has_permission('menu.manage_own') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select v.price_minor, v.currency, mi.name || ' · ' || v.name into v_price, v_currency, v_name
    from public.menu_variants v join public.menu_items mi on mi.id = v.menu_item_id
   where v.id = p_variant_id and mi.business_id = v_calc.business_id and mi.deleted_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_currency <> v_calc.currency or v_calc.suggested_price_minor <= 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_price = v_calc.suggested_price_minor then
    return jsonb_build_object('ok', false, 'error', 'no_change');
  end if;
  update public.ai_approval_requests set status = 'expired'
   where variant_id = p_variant_id and status = 'pending' and expires_at < now();
  select r.id into v_existing from public.ai_approval_requests r where r.variant_id = p_variant_id and r.status = 'pending';
  if v_existing is not null then
    return jsonb_build_object('ok', true, 'id', v_existing, 'duplicate', true);
  end if;
  insert into public.ai_approval_requests (business_id, requested_by, action, calc_id, variant_id, currency,
    from_price_minor, to_price_minor, summary)
  values (v_calc.business_id, v_uid, 'apply_price', v_calc.id, p_variant_id, v_currency, v_price,
    v_calc.suggested_price_minor, left(v_name || ' ← ' || v_calc.name, 300))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', false,
    'from_price_minor', v_price, 'to_price_minor', v_calc.suggested_price_minor, 'currency', v_currency);
end;
$$;

-- A human decides. Approve = apply_pricing_suggestion as the caller (it re-checks membership,
-- menu.manage_own, currency and staleness, and writes the audit row). Never raises.
create or replace function public.decide_ai_approval(p_id uuid, p_approve boolean, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.ai_approval_requests;
  v_current bigint;
  v_result jsonb;
begin
  select * into v_req from public.ai_approval_requests r where r.id = p_id for update;
  if v_uid is null or v_req.id is null or not private.is_business_member(v_req.business_id)
     or not private.has_permission('pricing.use') or not private.has_permission('menu.manage_own') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_req.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'already_decided');
  end if;
  if v_req.expires_at < now() then
    update public.ai_approval_requests set status = 'expired' where id = p_id;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if not p_approve then
    update public.ai_approval_requests
       set status = 'rejected', decided_by = v_uid, decided_at = now(), decision_note = nullif(btrim(p_note), '')
     where id = p_id;
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;
  -- The dish price or the costing may have changed since the proposal: never apply a stale one.
  select v.price_minor into v_current from public.menu_variants v where v.id = v_req.variant_id;
  if v_req.calc_id is null or v_current is null or v_current <> v_req.from_price_minor
     or (select c.suggested_price_minor from public.pricing_calculations c where c.id = v_req.calc_id) is distinct from v_req.to_price_minor then
    update public.ai_approval_requests
       set status = 'failed', failure_reason = 'stale', decided_by = v_uid, decided_at = now(), decision_note = nullif(btrim(p_note), '')
     where id = p_id;
    return jsonb_build_object('ok', false, 'error', 'stale');
  end if;
  v_result := public.apply_pricing_suggestion(v_req.calc_id, v_req.variant_id, v_req.to_price_minor);
  update public.ai_approval_requests
     set status = case when (v_result ->> 'ok')::boolean then 'approved' else 'failed' end,
         failure_reason = case when (v_result ->> 'ok')::boolean then null else left(coalesce(v_result ->> 'error', 'failed'), 40) end,
         decided_by = v_uid, decided_at = now(), decision_note = nullif(btrim(p_note), '')
   where id = p_id;
  if (v_result ->> 'ok')::boolean then
    return jsonb_build_object('ok', true, 'status', 'approved');
  end if;
  return jsonb_build_object('ok', false, 'error', coalesce(v_result ->> 'error', 'failed'));
end;
$$;

revoke execute on function public.create_ai_price_approval(uuid, uuid) from public;
revoke execute on function public.decide_ai_approval(uuid, boolean, text) from public;
grant execute on function public.create_ai_price_approval(uuid, uuid) to authenticated, service_role;
grant execute on function public.decide_ai_approval(uuid, boolean, text) to authenticated, service_role;
