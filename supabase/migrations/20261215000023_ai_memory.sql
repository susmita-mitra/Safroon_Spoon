-- =====================================================================
-- KhaiKhai AI · 0023 AI consent, memory, kitchen knowledge, retention (Phase 4 · M2 part A, spec §14.4)
-- =====================================================================
-- Owner decision (2026-12-15): Gemini use is OPT-IN per user. Until a user says yes,
-- the assistant answers with built-in rules only (nothing leaves the platform).
--   ai_consents        — per user: use_gemini (null = not asked yet), use_memory.
--   ai_memory_items    — things the USER asked the assistant to remember (typed by them,
--                        ≤ 20 × 200 chars). Used only while use_memory is on; turning it
--                        off deletes them (data minimisation). Inspect + delete per item.
--   business_knowledge — a kitchen's own FAQ / policy notes for the assistant (tenant
--                        memory). Public entries of ACTIVE kitchens are readable by anyone
--                        (they are meant for customers); private ones by members only.
--                        Searched with PostgreSQL full-text ('simple' config — works for
--                        Bengali word tokens), always scoped to ONE kitchen.
-- Retention: a user's assistant chats idle for 180 days are deleted the next time they
-- use the assistant (ai_record_exchange), so old conversation memory does not pile up.

-- ---------------------------------------------------------------- 1. consent
create table public.ai_consents (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  use_gemini boolean,
  use_memory boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.ai_consents enable row level security;
create policy ai_consents_own_read on public.ai_consents for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.ai_consents to authenticated;
grant all on public.ai_consents to service_role;

-- Null leaves a setting as it is. Turning memory off deletes the stored memory items.
create or replace function public.set_ai_consent(p_use_gemini boolean, p_use_memory boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  insert into public.ai_consents as c (user_id, use_gemini, use_memory)
  values (v_uid, p_use_gemini, coalesce(p_use_memory, false))
  on conflict (user_id) do update set
    use_gemini = coalesce(p_use_gemini, c.use_gemini),
    use_memory = coalesce(p_use_memory, c.use_memory),
    updated_at = now();
  if p_use_memory is false then
    delete from public.ai_memory_items where user_id = v_uid;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 2. user memory
create table public.ai_memory_items (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 200),
  created_at timestamptz not null default now()
);
create index ai_memory_items_user_idx on public.ai_memory_items (user_id, id);
alter table public.ai_memory_items enable row level security;
create policy ai_memory_items_own_read on public.ai_memory_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_memory_items_own_delete on public.ai_memory_items for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.ai_memory_items to authenticated;
grant all on public.ai_memory_items to service_role;

create or replace function public.add_ai_memory(p_content text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_text text := btrim(coalesce(p_content, ''));
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(v_text) not between 1 and 200 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if not exists (select 1 from public.ai_consents c where c.user_id = v_uid and c.use_memory) then
    return jsonb_build_object('ok', false, 'error', 'no_consent');
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_memory:' || v_uid::text));
  if (select count(*) from public.ai_memory_items m where m.user_id = v_uid) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into public.ai_memory_items (user_id, content) values (v_uid, v_text);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 3. kitchen knowledge
create table public.business_knowledge (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('faq', 'policy', 'delivery', 'catering', 'allergens', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  is_public boolean not null default true,
  search tsvector generated always as (to_tsvector('simple', title || ' ' || body)) stored,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_knowledge_business_idx on public.business_knowledge (business_id, updated_at desc);
create index business_knowledge_search_idx on public.business_knowledge using gin (search);
alter table public.business_knowledge enable row level security;
create policy business_knowledge_read on public.business_knowledge for select to anon, authenticated
  using (
    (is_public and exists (select 1 from public.businesses b where b.id = business_id and b.status = 'active' and b.deleted_at is null))
    or (select private.is_business_member(business_id))
  );
grant select on public.business_knowledge to anon, authenticated;
grant all on public.business_knowledge to service_role;

-- Create (p_id null) or update one entry. Members with business.manage_own; ≤ 100 per kitchen.
create or replace function public.save_business_knowledge(
  p_business_id uuid, p_id uuid, p_kind text, p_title text, p_body text, p_is_public boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
begin
  if v_uid is null or not private.is_business_member(p_business_id) or not private.has_permission('business.manage_own') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if coalesce(p_kind, '') not in ('faq', 'policy', 'delivery', 'catering', 'allergens', 'other')
     or char_length(btrim(coalesce(p_title, ''))) not between 1 and 120
     or char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtext('knowledge:' || p_business_id::text));
  if v_id is null then
    if (select count(*) from public.business_knowledge k where k.business_id = p_business_id) >= 100 then
      return jsonb_build_object('ok', false, 'error', 'limit');
    end if;
    insert into public.business_knowledge (business_id, kind, title, body, is_public, updated_by)
    values (p_business_id, p_kind, btrim(p_title), btrim(p_body), coalesce(p_is_public, true), v_uid)
    returning id into v_id;
  else
    update public.business_knowledge
       set kind = p_kind, title = btrim(p_title), body = btrim(p_body), is_public = coalesce(p_is_public, true),
           updated_by = v_uid, updated_at = now()
     where id = v_id and business_id = p_business_id;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.delete_business_knowledge(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_biz uuid;
begin
  select k.business_id into v_biz from public.business_knowledge k where k.id = p_id;
  if v_biz is null or not private.is_business_member(v_biz) or not private.has_permission('business.manage_own') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  delete from public.business_knowledge where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Full-text search inside ONE kitchen, as the caller (RLS decides public vs private).
create or replace function public.search_business_knowledge(p_business_id uuid, p_query text, p_limit integer default 3)
returns table (id uuid, kind text, title text, body text, is_public boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select websearch_to_tsquery('simple', left(coalesce(p_query, ''), 300)) as ts
  )
  select k.id, k.kind, k.title, k.body, k.is_public
    from public.business_knowledge k, q
   where k.business_id = p_business_id
     and (k.search @@ q.ts
          -- websearch on a whole sentence ANDs every word; also accept any shared word.
          or k.search @@ to_tsquery('simple', nullif(array_to_string(array(
               select quote_literal(w) from unnest(regexp_split_to_array(lower(left(coalesce(p_query, ''), 300)), '[^[:alnum:]ঀ-৿]+')) w
                where char_length(w) >= 3 limit 12), ' | '), '')))
   order by ts_rank(k.search, q.ts) desc, k.updated_at desc
   limit least(greatest(coalesce(p_limit, 3), 1), 10);
$$;

-- ---------------------------------------------------------------- 4. run log + retention
alter table public.ai_agent_runs drop constraint ai_agent_runs_fallback_reason_check;
alter table public.ai_agent_runs add constraint ai_agent_runs_fallback_reason_check
  check (fallback_reason in ('no_key', 'no_consent', 'timeout', 'provider_error', 'invalid_output', 'unsafe_output'));

-- Same as 0022, plus: the caller's chats idle for 180 days are deleted (retention).
create or replace function public.ai_record_exchange(
  p_conversation_id uuid,
  p_question text,
  p_answer text,
  p_agent text,
  p_provider text,
  p_citations jsonb,
  p_run jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_conversation_id;
  v_title text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(coalesce(p_question, '')) not between 1 and 2000
     or char_length(coalesce(p_answer, '')) not between 1 and 8000
     or coalesce(p_run ->> 'status', '') not in ('ok', 'fallback')
     or jsonb_typeof(coalesce(p_citations, 'null'::jsonb)) <> 'array'
     or jsonb_array_length(p_citations) > 20 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  delete from public.ai_conversations c
   where c.user_id = v_uid and c.updated_at < now() - interval '180 days' and c.id is distinct from v_id;
  if v_id is null then
    v_title := left(regexp_replace(btrim(p_question), '\s+', ' ', 'g'), 80);
    insert into public.ai_conversations (user_id, title) values (v_uid, v_title) returning id into v_id;
  elsif not exists (select 1 from public.ai_conversations c where c.id = v_id and c.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  else
    update public.ai_conversations set updated_at = now() where id = v_id;
  end if;
  insert into public.ai_messages (conversation_id, user_id, role, content)
  values (v_id, v_uid, 'user', p_question);
  insert into public.ai_messages (conversation_id, user_id, role, content, agent, provider, citations)
  values (v_id, v_uid, 'assistant', p_answer, p_agent, p_provider, p_citations);
  perform private.ai_insert_run(v_uid, v_id, p_run);
  return jsonb_build_object('ok', true, 'conversation_id', v_id);
end;
$$;

revoke execute on function public.set_ai_consent(boolean, boolean) from public;
revoke execute on function public.add_ai_memory(text) from public;
revoke execute on function public.save_business_knowledge(uuid, uuid, text, text, text, boolean) from public;
revoke execute on function public.delete_business_knowledge(uuid) from public;
revoke execute on function public.search_business_knowledge(uuid, text, integer) from public;
grant execute on function public.set_ai_consent(boolean, boolean) to authenticated, service_role;
grant execute on function public.add_ai_memory(text) to authenticated, service_role;
grant execute on function public.save_business_knowledge(uuid, uuid, text, text, text, boolean) to authenticated, service_role;
grant execute on function public.delete_business_knowledge(uuid) to authenticated, service_role;
grant execute on function public.search_business_knowledge(uuid, text, integer) to anon, authenticated, service_role;
