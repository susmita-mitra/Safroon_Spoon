-- =====================================================================
-- KhaiKhai AI · 0008 fix: public availability respects minimum quantity
-- =====================================================================
-- Bug (found in live verification after seeding, 2026-12-02): item_availability
-- searched for the earliest slot for quantity 1. For dishes with
-- min_quantity > 1, fulfilment_problem() correctly rejects quantity 1 with
-- 'below_min_quantity', so every slot failed and the dish showed "sold_out".
-- Fix: evaluate availability for the dish's own minimum order (at least 1).
-- The low-stock flag uses the same quantity: it is set when remaining stock
-- covers at most one minimum order (or ≤ 3 portions, whichever is larger).
-- Response shape is unchanged: {status, earliest, low_stock}.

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
  v_closed boolean;
  v_min integer;
  v_low boolean := false;
  v_stock integer;
  v_status text;
begin
  if not private.is_item_public(p_item_id) then
    return jsonb_build_object('status', 'unavailable');
  end if;

  select b.time_zone, b.temporarily_closed, greatest(1, mi.min_quantity)
    into v_tz, v_closed, v_min
    from public.menu_items mi join public.businesses b on b.id = mi.business_id
   where mi.id = p_item_id;
  if v_closed then
    return jsonb_build_object('status', 'closed');
  end if;

  v_earliest := private.earliest_fulfilment(p_item_id, v_min, v_now);
  if v_earliest is null then
    return jsonb_build_object('status', 'sold_out');
  end if;

  select ir.quantity into v_stock from public.inventory_records ir
   where ir.menu_item_id = p_item_id
     and (ir.on_date = (v_earliest at time zone v_tz)::date or ir.on_date is null)
   order by ir.on_date nulls last limit 1;
  v_low := v_stock is not null and v_stock <= greatest(3, v_min);

  v_status := case when (v_earliest at time zone v_tz)::date = (v_now at time zone v_tz)::date
                   then 'available_today' else 'preorder' end;
  return jsonb_build_object('status', v_status, 'earliest', v_earliest, 'low_stock', v_low);
end;
$$;
revoke execute on function public.item_availability(uuid) from public;
grant execute on function public.item_availability(uuid) to anon, authenticated, service_role;
