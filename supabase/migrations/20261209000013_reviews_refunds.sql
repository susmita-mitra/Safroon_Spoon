-- =====================================================================
-- KhaiKhai AI · 0013 verified reviews, refund requests, reorder
-- =====================================================================
-- Phase 2 · Milestone 5. Defaults chosen 2026-12-09 (owner may change):
--   * Reviews are VERIFIED: only the customer of a COMPLETED order can review that
--     kitchen, once per order (1–5 stars, optional text). The kitchen may reply once.
--     Public read shows the reviewer's display name only (never ids or contact data).
--   * Refund requests: within 48 hours of completion; the kitchen approves or declines.
--     Online payments are simulated, so an approved refund records a SIMULATED refund;
--     for cash the kitchen settles outside the platform and the record says so.
--   * Reorder: copies a past order's lines into the cart at CURRENT prices.
-- All writes go through SECURITY DEFINER functions that check auth.uid(), permission
-- and ownership, audit the action, and return {ok:false, error} on denial (ADR-010).

-- ---------------------------------------------------------------- 1. reviews
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  reviewer_name text not null check (char_length(reviewer_name) between 1 and 80), -- snapshot of display name
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  is_hidden boolean not null default false,  -- moderation (Phase 5 admin tools)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.reviews is 'Verified reviews: one per completed order. Public sees rating, text, reviewer display name and the kitchen reply.';
create index reviews_business_idx on public.reviews (business_id, created_at desc) where not is_hidden;
create trigger reviews_updated_at before update on public.reviews
  for each row execute function private.set_updated_at();

alter table public.reviews enable row level security;
-- Visible reviews of public kitchens: everyone. Own reviews: the author. Hidden ones: kitchen members too.
create policy reviews_public_read on public.reviews for select to anon, authenticated
  using ((not is_hidden and private.is_business_public(business_id))
         or customer_id = (select auth.uid())
         or (select private.is_business_member(business_id)));
-- Public columns only (no customer_id / order_id for anon, ADR-014).
grant select (id, business_id, rating, body, reviewer_name, reply, replied_at, created_at) on public.reviews to anon;
grant select (id, order_id, business_id, customer_id, rating, body, reviewer_name, reply, replied_at, is_hidden, created_at, updated_at)
  on public.reviews to authenticated;
grant all on public.reviews to service_role;

/** Rating summary for a kitchen (visible reviews only). */
create or replace function public.kitchen_rating(p_slug text)
returns table (average numeric, review_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(r.rating)::numeric, 1), count(*)::integer
    from public.reviews r join public.businesses b on b.id = r.business_id
   where lower(b.slug) = lower(p_slug) and not r.is_hidden
     and b.status = 'active' and b.deleted_at is null;
$$;

create or replace function public.submit_review(p_order_id uuid, p_rating integer, p_body text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_name text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null or not private.has_permission('reviews.write_verified') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select * into v_order from public.orders o where o.id = p_order_id and o.customer_id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_order.status <> 'completed' then
    return jsonb_build_object('ok', false, 'error', 'not_completed');
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 or char_length(v_body) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if exists (select 1 from public.reviews r where r.order_id = p_order_id) then
    return jsonb_build_object('ok', false, 'error', 'already_reviewed');
  end if;
  select p.display_name into v_name from public.profiles p where p.id = v_uid;
  insert into public.reviews (order_id, business_id, customer_id, rating, body, reviewer_name)
  values (p_order_id, v_order.business_id, v_uid, p_rating, v_body, coalesce(nullif(btrim(v_name), ''), 'Customer'));
  perform private.write_audit('review.submitted', 'success', 'order', p_order_id::text, jsonb_build_object('rating', p_rating));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.reply_to_review(p_review_id uuid, p_reply text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_review public.reviews;
  v_reply text := btrim(coalesce(p_reply, ''));
begin
  select * into v_review from public.reviews r where r.id = p_review_id for update;
  if (select auth.uid()) is null or not found or not private.is_business_member(v_review.business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('orders.fulfil_own') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_review.reply is not null then
    return jsonb_build_object('ok', false, 'error', 'already_replied');
  end if;
  if char_length(v_reply) not between 1 and 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.reviews r set reply = v_reply, replied_at = now() where r.id = p_review_id;
  perform private.write_audit('review.replied', 'success', 'review', p_review_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 2. refund requests
create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined')),
  decision_note text check (char_length(decision_note) <= 500),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.refund_requests is 'Customer refund requests after completion (48 h). Online payments are simulated; cash refunds are settled outside the platform.';
create index refund_requests_business_idx on public.refund_requests (business_id, created_at desc);

alter table public.refund_requests enable row level security;
create policy refund_requests_party_read on public.refund_requests for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_business_member(business_id)));
grant select on public.refund_requests to authenticated;
grant all on public.refund_requests to service_role;

create or replace function public.request_refund(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_completed_at timestamptz;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_uid is null or not private.has_permission('orders.view_own') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select * into v_order from public.orders o where o.id = p_order_id and o.customer_id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_order.status <> 'completed' then
    return jsonb_build_object('ok', false, 'error', 'not_completed');
  end if;
  select max(h.created_at) into v_completed_at from public.order_status_history h
   where h.order_id = p_order_id and h.to_status = 'completed';
  if v_completed_at is null or now() > v_completed_at + interval '48 hours' then
    return jsonb_build_object('ok', false, 'error', 'refund_window_closed');
  end if;
  if char_length(v_reason) not between 5 and 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if exists (select 1 from public.refund_requests rr where rr.order_id = p_order_id) then
    return jsonb_build_object('ok', false, 'error', 'already_requested');
  end if;
  insert into public.refund_requests (order_id, customer_id, business_id, reason)
  values (p_order_id, v_uid, v_order.business_id, v_reason);
  insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
  values (p_order_id, 'completed', 'completed', 'customer', 'Refund requested');
  perform private.write_audit('order.refund_requested', 'success', 'order', p_order_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.decide_refund(p_order_id uuid, p_approve boolean, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_req public.refund_requests;
  v_order public.orders;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_req from public.refund_requests rr where rr.order_id = p_order_id for update;
  if (select auth.uid()) is null or not found or not private.is_business_member(v_req.business_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not private.has_permission('orders.fulfil_own') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_req.status <> 'requested' then
    return jsonb_build_object('ok', false, 'error', 'already_decided');
  end if;
  if p_approve is null or char_length(coalesce(v_note, '')) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_order from public.orders o where o.id = p_order_id for update;

  update public.refund_requests rr
     set status = case when p_approve then 'approved' else 'declined' end, decision_note = v_note, decided_at = now()
   where rr.id = v_req.id;
  if p_approve then
    if v_order.payment_method <> 'cash' then
      update public.orders o set payment_status = 'simulated_refunded' where o.id = p_order_id;
    end if;
    insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
    values (p_order_id, v_order.payment_method, 'refund', v_order.total_minor, v_order.currency,
            v_order.payment_method <> 'cash',
            case when v_order.payment_method = 'cash' then 'CASH-R-' else 'SIM-R-' end
              || upper(substr(md5(p_order_id::text || 'refund-request'), 1, 8)));
  end if;
  insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
  values (p_order_id, 'completed', 'completed', 'kitchen',
          case when p_approve then 'Refund approved' else 'Refund declined' end || coalesce(': ' || v_note, ''));
  perform private.write_audit('order.refund_decided', 'success', 'order', p_order_id::text,
    jsonb_build_object('approved', p_approve));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 3. reorder
/** Replaces the caller's cart with a past order's dishes (current variants and prices; unavailable ones skipped). */
create or replace function public.reorder(p_order_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_cart public.carts;
  v_added integer := 0;
  v_skipped integer := 0;
  r record;
begin
  if v_uid is null or not private.has_permission('orders.place') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select * into v_order from public.orders o where o.id = p_order_id and o.customer_id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  insert into public.carts (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_cart from public.carts c where c.user_id = v_uid for update;
  delete from public.cart_items ci where ci.cart_id = v_cart.id;
  update public.carts c set business_id = v_order.business_id where c.id = v_cart.id;

  for r in select oi.menu_item_id, oi.variant_id, oi.quantity, oi.instructions
             from public.order_items oi where oi.order_id = p_order_id loop
    if r.variant_id is not null
       and exists (select 1 from public.menu_variants v where v.id = r.variant_id and v.is_available)
       and private.is_item_public(r.menu_item_id) then
      insert into public.cart_items (cart_id, menu_item_id, variant_id, quantity, instructions)
      values (v_cart.id, r.menu_item_id, r.variant_id, r.quantity, r.instructions)
      on conflict (cart_id, variant_id, instructions)
      do update set quantity = least(99, public.cart_items.quantity + excluded.quantity);
      v_added := v_added + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;
  if v_added = 0 then
    update public.carts c set business_id = null where c.id = v_cart.id;
    return jsonb_build_object('ok', false, 'error', 'nothing_available');
  end if;
  return jsonb_build_object('ok', true, 'added', v_added, 'skipped', v_skipped);
end;
$$;

-- ---------------------------------------------------------------- 4. grants (ADR-013)
revoke execute on function public.kitchen_rating(text) from public;
revoke execute on function public.submit_review(uuid, integer, text) from public;
revoke execute on function public.reply_to_review(uuid, text) from public;
revoke execute on function public.request_refund(uuid, text) from public;
revoke execute on function public.decide_refund(uuid, boolean, text) from public;
revoke execute on function public.reorder(uuid) from public;
grant execute on function public.kitchen_rating(text) to anon, authenticated, service_role;
grant execute on function public.submit_review(uuid, integer, text) to authenticated, service_role;
grant execute on function public.reply_to_review(uuid, text) to authenticated, service_role;
grant execute on function public.request_refund(uuid, text) to authenticated, service_role;
grant execute on function public.decide_refund(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.reorder(uuid) to authenticated, service_role;
