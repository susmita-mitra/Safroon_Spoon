-- =====================================================================
-- KhaiKhai AI · 0026 MCP personal access tokens (Phase 4 · M4, spec §15)
-- =====================================================================
-- Kept simple (owner, 2026-12-15):
--   mcp_tokens — a user's personal access tokens. Only the SHA-256 hash is stored (the app
--                shows the token once). ≤ 5 active tokens per user. Revoke = set revoked_at.
--   mcp_calls  — one row per tool call (tool name + ok flag only — no arguments, no results).
--   mcp_call(token_hash, tool, args) — the ONLY entry point for /api/mcp. It resolves the
--                token's user and runs a small, fixed, READ-ONLY tool set with that user's
--                own permissions and kitchen memberships. 30 calls / minute / token.
-- MCP tools never write anything and never see customer contact details.

create table public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  token_hint text not null check (char_length(token_hint) = 4),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index mcp_tokens_user_idx on public.mcp_tokens (user_id, created_at desc);
alter table public.mcp_tokens enable row level security;
create policy mcp_tokens_own_read on public.mcp_tokens for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.mcp_tokens to authenticated;
grant all on public.mcp_tokens to service_role;

create table public.mcp_calls (
  id bigint generated always as identity primary key,
  token_id uuid not null references public.mcp_tokens (id) on delete cascade,
  tool text not null check (char_length(tool) <= 60),
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index mcp_calls_token_idx on public.mcp_calls (token_id, created_at desc);
alter table public.mcp_calls enable row level security;
create policy mcp_calls_own_read on public.mcp_calls for select to authenticated
  using (exists (select 1 from public.mcp_tokens t where t.id = token_id and t.user_id = (select auth.uid())));
grant select on public.mcp_calls to authenticated;
grant all on public.mcp_calls to service_role;

-- ---------------------------------------------------------------- token management (signed-in user)
create or replace function public.create_mcp_token(p_name text, p_token_hash text, p_hint text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60
     or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' or char_length(coalesce(p_hint, '')) <> 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtext('mcp:' || v_uid::text));
  if (select count(*) from public.mcp_tokens t where t.user_id = v_uid and t.revoked_at is null) >= 5 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into public.mcp_tokens (user_id, name, token_hash, token_hint)
  values (v_uid, btrim(p_name), p_token_hash, p_hint)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.revoke_mcp_token(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mcp_tokens set revoked_at = now()
   where id = p_id and user_id = auth.uid() and revoked_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- the MCP entry point (called with the anon key)
create or replace function public.mcp_call(p_token_hash text, p_tool text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token public.mcp_tokens;
  v_uid uuid;
  v_biz uuid;
  v_limit integer;
  v_data jsonb;
begin
  select * into v_token from public.mcp_tokens t
   where t.token_hash = p_token_hash and t.revoked_at is null;
  if v_token.id is null then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  v_uid := v_token.user_id;
  if (select count(*) from public.mcp_calls c where c.token_id = v_token.id and c.created_at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  update public.mcp_tokens set last_used_at = now() where id = v_token.id;

  -- Kitchen-scoped tools: the token's user must be a member AND hold the permission.
  if p_tool in ('list_kitchen_orders', 'list_kitchen_menu') then
    begin
      v_biz := (p_args ->> 'business_id')::uuid;
    exception when others then
      v_biz := null;
    end;
    if v_biz is null
       or not exists (select 1 from public.business_members bm where bm.business_id = v_biz and bm.user_id = v_uid)
       or not exists (
         select 1 from public.user_roles ur join public.role_permissions rp on rp.role = ur.role
          where ur.user_id = v_uid
            and rp.permission = case p_tool when 'list_kitchen_orders' then 'orders.fulfil_own' else 'menu.manage_own' end) then
      insert into public.mcp_calls (token_id, tool, ok) values (v_token.id, left(p_tool, 60), false);
      return jsonb_build_object('ok', false, 'error', 'forbidden');
    end if;
  end if;

  v_limit := least(greatest(coalesce((p_args ->> 'limit')::integer, 10), 1), 20);

  if p_tool = 'list_my_kitchens' then
    select coalesce(jsonb_agg(jsonb_build_object('business_id', b.id, 'name', b.name, 'slug', b.slug, 'status', b.status, 'role', bm.member_role) order by b.name), '[]')
      into v_data
      from public.business_members bm join public.businesses b on b.id = bm.business_id
     where bm.user_id = v_uid;
  elsif p_tool = 'list_my_orders' then
    select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]') into v_data from (
      select jsonb_build_object('order_number', o.order_number, 'kitchen', b.name, 'status', o.status,
                                'total_minor', o.total_minor, 'currency', o.currency,
                                'fulfilment_day', o.fulfilment_day, 'created_at', o.created_at) x
        from public.orders o join public.businesses b on b.id = o.business_id
       where o.customer_id = v_uid
       order by o.created_at desc limit v_limit) s;
  elsif p_tool = 'list_kitchen_orders' then
    select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]') into v_data from (
      select jsonb_build_object('order_number', o.order_number, 'status', o.status,
                                'total_minor', o.total_minor, 'currency', o.currency,
                                'fulfilment_day', o.fulfilment_day, 'created_at', o.created_at) x
        from public.orders o
       where o.business_id = v_biz
       order by o.created_at desc limit v_limit) s;
  elsif p_tool = 'list_kitchen_menu' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'name', mi.name, 'published', mi.is_published,
             'variants', (select coalesce(jsonb_agg(jsonb_build_object('name', v.name, 'price_minor', v.price_minor, 'currency', v.currency, 'available', v.is_available) order by v.sort_order), '[]')
                            from public.menu_variants v where v.menu_item_id = mi.id)) order by mi.name), '[]')
      into v_data
      from public.menu_items mi
     where mi.business_id = v_biz;
  else
    insert into public.mcp_calls (token_id, tool, ok) values (v_token.id, left(coalesce(p_tool, ''), 60), false);
    return jsonb_build_object('ok', false, 'error', 'unknown_tool');
  end if;

  insert into public.mcp_calls (token_id, tool, ok) values (v_token.id, p_tool, true);
  return jsonb_build_object('ok', true, 'data', v_data);
exception when invalid_text_representation or numeric_value_out_of_range then
  return jsonb_build_object('ok', false, 'error', 'invalid');
end;
$$;

revoke execute on function public.create_mcp_token(text, text, text) from public;
revoke execute on function public.revoke_mcp_token(uuid) from public;
revoke execute on function public.mcp_call(text, text, jsonb) from public;
grant execute on function public.create_mcp_token(text, text, text) to authenticated, service_role;
grant execute on function public.revoke_mcp_token(uuid) to authenticated, service_role;
grant execute on function public.mcp_call(text, text, jsonb) to anon, authenticated, service_role;
