-- =====================================================================
-- KhaiKhai AI · 0017 pricing calculator (Phase 3 · Milestone 4, spec §10)
-- =====================================================================
-- Saved, deterministic cost/price calculations per kitchen. The SQL here is the
-- source of truth for saved results and mirrors src/lib/pricing.ts exactly
-- (unit-tested on both sides). All costs per batch, integer minor units:
--   line          = round(quantity_milli × unit_cost / 1000)
--   ingredients   = Σ lines
--   total         = ingredients + preparation + labour + packaging + delivery + overhead
--   per portion   = round(total / servings)
--   suggested     = round(per portion × 10000 / (10000 − margin_bp))
--   gross profit  = suggested − per portion;  gross margin = round(profit × 10000 / suggested)
-- round = half-up (all values non-negative). Input caps keep everything exact.
-- Owner decision (2026-12-10): a suggested price is applied to a dish ONLY by an explicit
-- kitchen action (button + confirmation) via apply_pricing_suggestion — never automatically.

create table public.pricing_calculations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  variant_id uuid references public.menu_variants (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  inputs jsonb not null,
  ingredients_minor bigint not null check (ingredients_minor >= 0),
  total_cost_minor bigint not null check (total_cost_minor >= 0),
  servings integer not null check (servings between 1 and 10000),
  cost_per_portion_minor bigint not null check (cost_per_portion_minor >= 0),
  margin_bp integer not null check (margin_bp between 0 and 9000),
  suggested_price_minor bigint not null check (suggested_price_minor >= 0),
  gross_profit_minor bigint not null check (gross_profit_minor >= 0),
  gross_margin_bp integer not null check (gross_margin_bp between 0 and 10000),
  notes text check (char_length(notes) <= 1000),
  applied_at timestamptz,
  applied_price_minor bigint,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.pricing_calculations is 'Kitchen cost/price workings (estimates, not verified accounts). Results computed by private.pricing_compute.';
create index pricing_calculations_business_idx on public.pricing_calculations (business_id, updated_at desc);
create trigger pricing_calculations_updated_at before update on public.pricing_calculations
  for each row execute function private.set_updated_at();
alter table public.pricing_calculations enable row level security;
create policy pricing_calculations_member_read on public.pricing_calculations for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.pricing_calculations to authenticated;
grant all on public.pricing_calculations to service_role;

-- ---------------------------------------------------------------- maths
/** round(a / b) half-up for a ≥ 0, b > 0, without bigint overflow. */
create or replace function private.div_round(a numeric, b numeric)
returns bigint
language sql
immutable
set search_path = ''
as $$ select floor((2 * a + b) / (2 * b))::bigint; $$;
revoke execute on function private.div_round(numeric, numeric) from public;

/**
 * Validates and computes a calculation. Returns {ok:true, inputs (normalised), results…}
 * or {ok:false, error:'invalid'}. Never raises on bad input.
 */
create or replace function private.pricing_compute(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_items jsonb := coalesce(p -> 'ingredients', '[]'::jsonb);
  v_norm jsonb := '[]'::jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_ing numeric := 0;
  v_line numeric;
  v_qty bigint;
  v_cost bigint;
  v_unit text;
  v_name text;
  v_prep bigint; v_lab bigint; v_pack bigint; v_del bigint; v_over bigint;
  v_serv integer;
  v_margin integer;
  v_total numeric;
  v_pp bigint;
  v_sugg bigint;
  v_profit bigint;
  v_mbp bigint;
  r record;
begin
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 50 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  begin
    v_prep := coalesce((p ->> 'preparation_minor')::bigint, 0);
    v_lab := coalesce((p ->> 'labour_minor')::bigint, 0);
    v_pack := coalesce((p ->> 'packaging_minor')::bigint, 0);
    v_del := coalesce((p ->> 'delivery_minor')::bigint, 0);
    v_over := coalesce((p ->> 'overhead_minor')::bigint, 0);
    v_serv := (p ->> 'servings')::integer;
    v_margin := (p ->> 'margin_bp')::integer;
    for r in select value from jsonb_array_elements(v_items) loop
      v_name := btrim(coalesce(r.value ->> 'name', ''));
      v_unit := btrim(coalesce(r.value ->> 'unit', ''));
      v_qty := (r.value ->> 'quantity_milli')::bigint;
      v_cost := (r.value ->> 'unit_cost_minor')::bigint;
      if char_length(v_name) not between 1 and 80 or char_length(v_unit) > 20
         or v_qty is null or v_qty not between 0 and 10000000
         or v_cost is null or v_cost not between 0 and 1000000000 then
        return jsonb_build_object('ok', false, 'error', 'invalid');
      end if;
      v_line := private.div_round(v_qty::numeric * v_cost, 1000);
      v_ing := v_ing + v_line;
      v_lines := v_lines || to_jsonb(v_line::bigint);
      v_norm := v_norm || jsonb_build_object('name', v_name, 'unit', v_unit, 'quantity_milli', v_qty, 'unit_cost_minor', v_cost);
    end loop;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if v_prep not between 0 and 1000000000 or v_lab not between 0 and 1000000000 or v_pack not between 0 and 1000000000
     or v_del not between 0 and 1000000000 or v_over not between 0 and 1000000000
     or v_serv is null or v_serv not between 1 and 10000 or v_margin is null or v_margin not between 0 and 9000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  v_total := v_ing + v_prep + v_lab + v_pack + v_del + v_over;
  v_pp := private.div_round(v_total, v_serv);
  v_sugg := private.div_round(v_pp::numeric * 10000, 10000 - v_margin);
  v_profit := v_sugg - v_pp;
  v_mbp := case when v_sugg > 0 then private.div_round(v_profit::numeric * 10000, v_sugg) else 0 end;
  return jsonb_build_object(
    'ok', true,
    'inputs', jsonb_build_object('ingredients', v_norm, 'preparation_minor', v_prep, 'labour_minor', v_lab, 'packaging_minor', v_pack,
      'delivery_minor', v_del, 'overhead_minor', v_over, 'servings', v_serv, 'margin_bp', v_margin),
    'line_costs_minor', v_lines,
    'ingredients_minor', v_ing::bigint,
    'total_cost_minor', v_total::bigint,
    'cost_per_portion_minor', v_pp,
    'suggested_price_minor', v_sugg,
    'gross_profit_minor', v_profit,
    'gross_margin_bp', v_mbp
  );
end;
$$;
revoke execute on function private.pricing_compute(jsonb) from public;

/** Guard: NULL when the caller is a member of the kitchen and may use the pricing tools. */
create or replace function private.pricing_guard(p_business_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_business_id is null or not private.is_business_member(p_business_id) then 'not_found'
    when not private.has_permission('pricing.use') then 'forbidden'
    else null end;
$$;
revoke execute on function private.pricing_guard(uuid) from public;

-- ---------------------------------------------------------------- save / delete
-- p = { name, notes?, menu_item_id?, variant_id?, ingredients[], preparation_minor, labour_minor,
--       packaging_minor, delivery_minor, overhead_minor, servings, margin_bp }
create or replace function public.save_pricing_calculation(p_business_id uuid, p_calc_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.pricing_guard(p_business_id);
  v_res jsonb;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_item uuid;
  v_variant uuid;
  v_currency char(3);
  v_id uuid;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('pricing.saved', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  begin
    v_item := nullif(p ->> 'menu_item_id', '')::uuid;
    v_variant := nullif(p ->> 'variant_id', '')::uuid;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if char_length(v_name) not between 1 and 80 or char_length(coalesce(v_notes, '')) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  -- Linked dish / variant must belong to this kitchen (and the variant to that dish).
  if v_variant is not null and v_item is null then
    select v.menu_item_id into v_item from public.menu_variants v where v.id = v_variant;
  end if;
  if v_item is not null and not exists (
       select 1 from public.menu_items mi where mi.id = v_item and mi.business_id = p_business_id and mi.deleted_at is null) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_variant is not null and not exists (select 1 from public.menu_variants v where v.id = v_variant and v.menu_item_id = v_item) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  v_res := private.pricing_compute(p);
  if not (v_res ->> 'ok')::boolean then return v_res; end if;
  select b.currency into v_currency from public.businesses b where b.id = p_business_id;
  if p_calc_id is null then
    insert into public.pricing_calculations (business_id, menu_item_id, variant_id, name, currency, inputs, ingredients_minor, total_cost_minor,
      servings, cost_per_portion_minor, margin_bp, suggested_price_minor, gross_profit_minor, gross_margin_bp, notes, created_by)
    values (p_business_id, v_item, v_variant, v_name, v_currency, v_res -> 'inputs', (v_res ->> 'ingredients_minor')::bigint,
      (v_res ->> 'total_cost_minor')::bigint, (v_res -> 'inputs' ->> 'servings')::integer, (v_res ->> 'cost_per_portion_minor')::bigint,
      (v_res -> 'inputs' ->> 'margin_bp')::integer, (v_res ->> 'suggested_price_minor')::bigint, (v_res ->> 'gross_profit_minor')::bigint,
      (v_res ->> 'gross_margin_bp')::integer, v_notes, (select auth.uid()))
    returning id into v_id;
  else
    update public.pricing_calculations c
       set menu_item_id = v_item, variant_id = v_variant, name = v_name, inputs = v_res -> 'inputs',
           ingredients_minor = (v_res ->> 'ingredients_minor')::bigint, total_cost_minor = (v_res ->> 'total_cost_minor')::bigint,
           servings = (v_res -> 'inputs' ->> 'servings')::integer, cost_per_portion_minor = (v_res ->> 'cost_per_portion_minor')::bigint,
           margin_bp = (v_res -> 'inputs' ->> 'margin_bp')::integer, suggested_price_minor = (v_res ->> 'suggested_price_minor')::bigint,
           gross_profit_minor = (v_res ->> 'gross_profit_minor')::bigint, gross_margin_bp = (v_res ->> 'gross_margin_bp')::integer,
           notes = v_notes, applied_at = null, applied_price_minor = null
     where c.id = p_calc_id and c.business_id = p_business_id
    returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  perform private.write_audit('pricing.saved', 'success', 'pricing_calculation', v_id::text,
    jsonb_build_object('suggested_price_minor', (v_res ->> 'suggested_price_minor')::bigint));
  return v_res || jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.delete_pricing_calculation(p_calc_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_business uuid := (select c.business_id from public.pricing_calculations c where c.id = p_calc_id);
  v_err text := private.pricing_guard(v_business);
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  delete from public.pricing_calculations c where c.id = p_calc_id;
  perform private.write_audit('pricing.deleted', 'success', 'pricing_calculation', p_calc_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- explicit apply
-- p_expected_price_minor must equal the saved suggestion the kitchen confirmed (stale-guard):
-- if the calculation changed after the dialog opened, nothing is applied.
create or replace function public.apply_pricing_suggestion(p_calc_id uuid, p_variant_id uuid, p_expected_price_minor bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_calc public.pricing_calculations;
  v_err text;
  v_old bigint;
  v_currency char(3);
begin
  select * into v_calc from public.pricing_calculations c where c.id = p_calc_id for update;
  v_err := private.pricing_guard(v_calc.business_id);
  if v_err is null and not private.has_permission('menu.manage_own') then v_err := 'forbidden'; end if;
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('pricing.applied', 'denied', 'pricing_calculation', p_calc_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  select v.price_minor, v.currency into v_old, v_currency
    from public.menu_variants v join public.menu_items mi on mi.id = v.menu_item_id
   where v.id = p_variant_id and mi.business_id = v_calc.business_id and mi.deleted_at is null
     for update of v;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_currency <> v_calc.currency then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if p_expected_price_minor is distinct from v_calc.suggested_price_minor then
    return jsonb_build_object('ok', false, 'error', 'stale');
  end if;
  if v_calc.suggested_price_minor <= 0 then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  update public.menu_variants v set price_minor = v_calc.suggested_price_minor where v.id = p_variant_id;
  update public.pricing_calculations c set applied_at = now(), applied_price_minor = v_calc.suggested_price_minor,
         variant_id = p_variant_id, menu_item_id = (select v.menu_item_id from public.menu_variants v where v.id = p_variant_id)
   where c.id = p_calc_id;
  perform private.write_audit('pricing.applied', 'success', 'menu_variant', p_variant_id::text,
    jsonb_build_object('calculation', p_calc_id, 'old_price_minor', v_old, 'new_price_minor', v_calc.suggested_price_minor));
  return jsonb_build_object('ok', true, 'old_price_minor', v_old, 'new_price_minor', v_calc.suggested_price_minor);
end;
$$;

revoke execute on function public.save_pricing_calculation(uuid, uuid, jsonb) from public;
revoke execute on function public.delete_pricing_calculation(uuid) from public;
revoke execute on function public.apply_pricing_suggestion(uuid, uuid, bigint) from public;
grant execute on function public.save_pricing_calculation(uuid, uuid, jsonb) to authenticated, service_role;
grant execute on function public.delete_pricing_calculation(uuid) to authenticated, service_role;
grant execute on function public.apply_pricing_suggestion(uuid, uuid, bigint) to authenticated, service_role;
