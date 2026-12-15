-- =====================================================================
-- KhaiKhai AI · 0020 conversations + kitchen CRM (Phase 3 · Milestone 5, spec §12 CRM)
-- =====================================================================
-- Owner decision (2026-12-15): messages per order AND one general inquiry thread per
-- customer × kitchen (customer-started, rate-limited). Authorised parties only: the
-- customer and members of the kitchen. Kitchens see a customer's display name — never
-- their e-mail or phone. Message bodies are user content: stored and shown as text only,
-- never treated as instructions and never sent to AI.
-- Rate limits: ≤ 5 new general threads per customer per 24 h; ≤ 20 messages per sender
-- per thread per hour. Unread = messages from the other side after my last-read time.

-- ---------------------------------------------------------------- 1. tables
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid unique references public.orders (id) on delete cascade,
  kind text not null check (kind in ('order', 'general')),
  last_message_at timestamptz,
  customer_last_read_at timestamptz,
  kitchen_last_read_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'order') = (order_id is not null))
);
create unique index conversations_one_general on public.conversations (business_id, customer_id) where kind = 'general';
create index conversations_customer_idx on public.conversations (customer_id, last_message_at desc nulls last);
create index conversations_business_idx on public.conversations (business_id, last_message_at desc nulls last);
alter table public.conversations enable row level security;
create policy conversations_party_read on public.conversations for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_business_member(business_id)));
grant select on public.conversations to authenticated;
grant all on public.conversations to service_role;

create table public.conversation_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  side text not null check (side in ('customer', 'kitchen')),
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index conversation_messages_conv_idx on public.conversation_messages (conversation_id, id);
alter table public.conversation_messages enable row level security;
create policy conversation_messages_party_read on public.conversation_messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id));
grant select on public.conversation_messages to authenticated;
grant all on public.conversation_messages to service_role;

-- ---------------------------------------------------------------- 2. helpers
/** The caller's side in a conversation: 'customer', 'kitchen' or NULL (no access). */
create or replace function private.conversation_side(p_conv public.conversations)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_conv.id is null then null
    when p_conv.customer_id = (select auth.uid()) and private.has_permission('orders.view_own') then 'customer'
    when private.is_business_member(p_conv.business_id) and private.has_permission('customers.view_own') then 'kitchen'
    else null end;
$$;
revoke execute on function private.conversation_side(public.conversations) from public;

/** Inserts a message after the rate limit; returns an error code or NULL. */
create or replace function private.conversation_post(p_conv public.conversations, p_side text, p_body text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 2000 then return 'invalid'; end if;
  if (select count(*) from public.conversation_messages m
       where m.conversation_id = p_conv.id and m.sender_id = (select auth.uid()) and m.created_at > now() - interval '1 hour') >= 20 then
    return 'rate_limited';
  end if;
  insert into public.conversation_messages (conversation_id, side, sender_id, body) values (p_conv.id, p_side, (select auth.uid()), v_body);
  update public.conversations c set last_message_at = now(),
         customer_last_read_at = case when p_side = 'customer' then now() else c.customer_last_read_at end,
         kitchen_last_read_at = case when p_side = 'kitchen' then now() else c.kitchen_last_read_at end
   where c.id = p_conv.id;
  return null;
end;
$$;
revoke execute on function private.conversation_post(public.conversations, text, text) from public;

-- ---------------------------------------------------------------- 3. open / start / send / read
/** Order thread: the order's customer or a kitchen member opens (creates once) its conversation. */
create or replace function public.open_order_conversation(p_order_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_id uuid;
begin
  select * into v_order from public.orders o where o.id = p_order_id;
  if (select auth.uid()) is null or v_order.id is null
     or not ((v_order.customer_id = (select auth.uid()) and private.has_permission('orders.view_own'))
             or (private.is_business_member(v_order.business_id) and private.has_permission('customers.view_own'))) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  insert into public.conversations (business_id, customer_id, order_id, kind)
  values (v_order.business_id, v_order.customer_id, v_order.id, 'order')
  on conflict (order_id) do nothing;
  select c.id into v_id from public.conversations c where c.order_id = p_order_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

/** General inquiry: customer → an active kitchen; one thread per pair; first message required. */
create or replace function public.start_general_conversation(p_business_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_conv public.conversations;
  v_err text;
begin
  if v_uid is null or not private.has_permission('orders.view_own') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_business_id and b.status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if private.is_business_member(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'own_kitchen');
  end if;
  select * into v_conv from public.conversations c where c.business_id = p_business_id and c.customer_id = v_uid and c.kind = 'general';
  if v_conv.id is null then
    if (select count(*) from public.conversations c where c.customer_id = v_uid and c.kind = 'general' and c.created_at > now() - interval '24 hours') >= 5 then
      perform private.write_audit('conversation.started', 'denied', 'business', p_business_id::text, jsonb_build_object('reason', 'rate_limited'));
      return jsonb_build_object('ok', false, 'error', 'rate_limited');
    end if;
    if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then
      return jsonb_build_object('ok', false, 'error', 'invalid');
    end if;
    insert into public.conversations (business_id, customer_id, kind) values (p_business_id, v_uid, 'general') returning * into v_conv;
  end if;
  v_err := private.conversation_post(v_conv, 'customer', p_body);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err, 'id', v_conv.id); end if;
  return jsonb_build_object('ok', true, 'id', v_conv.id);
end;
$$;

create or replace function public.send_message(p_conversation_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_side text;
  v_err text;
begin
  select * into v_conv from public.conversations c where c.id = p_conversation_id for update;
  v_side := private.conversation_side(v_conv);
  if v_side is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  v_err := private.conversation_post(v_conv, v_side, p_body);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_side text;
begin
  select * into v_conv from public.conversations c where c.id = p_conversation_id;
  v_side := private.conversation_side(v_conv);
  if v_side is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  update public.conversations c
     set customer_last_read_at = case when v_side = 'customer' then now() else c.customer_last_read_at end,
         kitchen_last_read_at = case when v_side = 'kitchen' then now() else c.kitchen_last_read_at end
   where c.id = p_conversation_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 4. reads with names (no e-mail / phone)
/** Conversation list: p_business_id NULL → mine as a customer; else that kitchen's (members). */
create or replace function public.list_conversations(p_business_id uuid)
returns table (id uuid, kind text, order_number text, counterpart text, last_message_at timestamptz, preview text, unread integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return; end if;
  if p_business_id is null then
    if not private.has_permission('orders.view_own') then return; end if;
    return query
      select c.id, c.kind, o.order_number, b.name, c.last_message_at,
             (select left(m.body, 140) from public.conversation_messages m where m.conversation_id = c.id order by m.id desc limit 1),
             (select count(*)::integer from public.conversation_messages m
               where m.conversation_id = c.id and m.side = 'kitchen' and m.created_at > coalesce(c.customer_last_read_at, '-infinity'))
        from public.conversations c
        join public.businesses b on b.id = c.business_id
        left join public.orders o on o.id = c.order_id
       where c.customer_id = (select auth.uid())
       order by c.last_message_at desc nulls last, c.created_at desc
       limit 200;
  else
    if not private.is_business_member(p_business_id) or not private.has_permission('customers.view_own') then return; end if;
    return query
      select c.id, c.kind, o.order_number, p.display_name, c.last_message_at,
             (select left(m.body, 140) from public.conversation_messages m where m.conversation_id = c.id order by m.id desc limit 1),
             (select count(*)::integer from public.conversation_messages m
               where m.conversation_id = c.id and m.side = 'customer' and m.created_at > coalesce(c.kitchen_last_read_at, '-infinity'))
        from public.conversations c
        join public.profiles p on p.id = c.customer_id
        left join public.orders o on o.id = c.order_id
       where c.business_id = p_business_id and c.last_message_at is not null
       order by c.last_message_at desc
       limit 200;
  end if;
end;
$$;

create or replace function public.conversation_detail(p_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_side text;
begin
  select * into v_conv from public.conversations c where c.id = p_conversation_id;
  v_side := private.conversation_side(v_conv);
  if v_side is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object(
    'ok', true,
    'id', v_conv.id, 'kind', v_conv.kind, 'side', v_side, 'business_id', v_conv.business_id,
    'order_number', (select o.order_number from public.orders o where o.id = v_conv.order_id),
    'kitchen_name', (select b.name from public.businesses b where b.id = v_conv.business_id),
    'kitchen_slug', (select b.slug from public.businesses b where b.id = v_conv.business_id),
    'customer_name', (select p.display_name from public.profiles p where p.id = v_conv.customer_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'side', m.side, 'body', m.body, 'at', m.created_at) order by m.id)
                            from (select * from public.conversation_messages m2 where m2.conversation_id = v_conv.id order by m2.id desc limit 200) m), '[]'::jsonb)
  );
end;
$$;

/** Kitchen CRM: the kitchen's own customers (anyone who ordered), aggregated. Display names only. */
create or replace function public.kitchen_customers(p_business_id uuid)
returns table (customer_id uuid, display_name text, orders_count integer, completed_count integer,
               completed_total_minor bigint, currency text, first_order_at timestamptz, last_order_at timestamptz, conversation_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) or not private.has_permission('customers.view_own') then
    return;
  end if;
  return query
    select o.customer_id, p.display_name, count(*)::integer, (count(*) filter (where o.status = 'completed'))::integer,
           coalesce(sum(o.total_minor) filter (where o.status = 'completed'), 0)::bigint, max(o.currency)::text,
           min(o.created_at), max(o.created_at),
           (select c.id from public.conversations c where c.business_id = p_business_id and c.customer_id = o.customer_id
             order by c.last_message_at desc nulls last limit 1)
      from public.orders o join public.profiles p on p.id = o.customer_id
     where o.business_id = p_business_id
     group by o.customer_id, p.display_name
     order by max(o.created_at) desc
     limit 500;
end;
$$;

/** Unread counts for the nav: as a customer, and across the kitchens I belong to. */
create or replace function public.my_unread_messages()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'customer', (select count(*) from public.conversation_messages m join public.conversations c on c.id = m.conversation_id
                  where c.customer_id = (select auth.uid()) and m.side = 'kitchen' and m.created_at > coalesce(c.customer_last_read_at, '-infinity')),
    'kitchen', (select count(*) from public.conversation_messages m join public.conversations c on c.id = m.conversation_id
                 where private.is_business_member(c.business_id) and private.has_permission('customers.view_own')
                   and m.side = 'customer' and m.created_at > coalesce(c.kitchen_last_read_at, '-infinity')));
$$;

revoke execute on function public.open_order_conversation(uuid) from public;
revoke execute on function public.start_general_conversation(uuid, text) from public;
revoke execute on function public.send_message(uuid, text) from public;
revoke execute on function public.mark_conversation_read(uuid) from public;
revoke execute on function public.list_conversations(uuid) from public;
revoke execute on function public.conversation_detail(uuid) from public;
revoke execute on function public.kitchen_customers(uuid) from public;
revoke execute on function public.my_unread_messages() from public;
grant execute on function public.open_order_conversation(uuid) to authenticated, service_role;
grant execute on function public.start_general_conversation(uuid, text) to authenticated, service_role;
grant execute on function public.send_message(uuid, text) to authenticated, service_role;
grant execute on function public.mark_conversation_read(uuid) to authenticated, service_role;
grant execute on function public.list_conversations(uuid) to authenticated, service_role;
grant execute on function public.conversation_detail(uuid) to authenticated, service_role;
grant execute on function public.kitchen_customers(uuid) to authenticated, service_role;
grant execute on function public.my_unread_messages() to authenticated, service_role;
