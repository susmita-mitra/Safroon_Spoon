-- =====================================================================
-- KhaiKhai AI · 0022 AI core (Phase 4 · Milestone 1, spec §14, §19 AI security)
-- =====================================================================
-- The assistant's own records. Everything here is PRIVATE TO ITS USER:
--   ai_conversations / ai_messages — a user's chats with the assistant (never shared,
--     never readable by kitchens or other customers; admins do not read content either).
--   ai_agent_runs — one row per request: agent, provider, status, latency, token counts,
--     tool NAMES. No message text, no tool data, no secrets (spec §14.1 "log agent runs").
--     Readable by its user and by admin.reports.view (operational monitoring).
--   ai_usage_counters — requests per user per Asia/Dhaka day; enforced by ai_take_quota
--     together with a platform-wide daily cap (protects the free Gemini quota).
-- Writes go through SECURITY DEFINER functions that re-check ownership. The assistant
-- itself never changes any business data in this milestone (read + draft only).

-- ---------------------------------------------------------------- 1. tables
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
alter table public.ai_conversations enable row level security;
create policy ai_conversations_own_read on public.ai_conversations for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_conversations_own_delete on public.ai_conversations for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.ai_conversations to authenticated;
grant all on public.ai_conversations to service_role;

create table public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  agent text check (agent in ('support', 'menu', 'pricing', 'catering', 'compliance', 'marketing', 'operations')),
  provider text check (provider in ('gemini', 'deterministic')),
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array'),
  created_at timestamptz not null default now(),
  check ((role = 'user') = (agent is null and provider is null))
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, id);
alter table public.ai_messages enable row level security;
create policy ai_messages_own_read on public.ai_messages for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.ai_messages to authenticated;
grant all on public.ai_messages to service_role;

create table public.ai_agent_runs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  business_id uuid references public.businesses (id) on delete set null,
  agent text check (agent in ('support', 'menu', 'pricing', 'catering', 'compliance', 'marketing', 'operations')),
  route text not null check (route in ('explicit', 'rules', 'model', 'default')),
  provider text not null check (provider in ('gemini', 'deterministic', 'none')),
  model text check (char_length(model) <= 80),
  status text not null check (status in ('ok', 'fallback', 'denied', 'quota', 'error')),
  fallback_reason text check (fallback_reason in ('no_key', 'timeout', 'provider_error', 'invalid_output', 'unsafe_output')),
  tools text[] not null default '{}' check (cardinality(tools) <= 10),
  latency_ms integer check (latency_ms between 0 and 600000),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  created_at timestamptz not null default now()
);
create index ai_agent_runs_user_idx on public.ai_agent_runs (user_id, created_at desc);
create index ai_agent_runs_created_idx on public.ai_agent_runs (created_at desc);
alter table public.ai_agent_runs enable row level security;
create policy ai_agent_runs_read on public.ai_agent_runs for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_permission('admin.reports.view')));
grant select on public.ai_agent_runs to authenticated;
grant all on public.ai_agent_runs to service_role;

create table public.ai_usage_counters (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (user_id, day)
);
create index ai_usage_counters_day_idx on public.ai_usage_counters (day);
alter table public.ai_usage_counters enable row level security;
create policy ai_usage_counters_own_read on public.ai_usage_counters for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.ai_usage_counters to authenticated;
grant all on public.ai_usage_counters to service_role;

-- ---------------------------------------------------------------- 2. quota
-- Takes one request from today's allowance (Asia/Dhaka day). Limits come from server
-- env and are clamped here; a caller passing a bigger limit only spends its OWN
-- allowance faster — the global cap is the platform's protection and is enforced
-- with an advisory lock so concurrent requests cannot overshoot it.
create or replace function public.ai_take_quota(p_user_limit integer, p_global_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Dhaka')::date;
  v_user_limit integer := least(greatest(coalesce(p_user_limit, 0), 1), 5000);
  v_global_limit integer := least(greatest(coalesce(p_global_limit, 0), 1), 1000000);
  v_global bigint;
  v_used integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_quota_global'));
  select coalesce(sum(requests), 0) into v_global from public.ai_usage_counters where day = v_day;
  if v_global >= v_global_limit then
    return jsonb_build_object('ok', false, 'error', 'quota_global');
  end if;
  insert into public.ai_usage_counters as c (user_id, day, requests)
  values (v_uid, v_day, 1)
  on conflict (user_id, day) do update set requests = c.requests + 1
    where c.requests < v_user_limit
  returning requests into v_used;
  if v_used is null then
    return jsonb_build_object('ok', false, 'error', 'quota', 'used', v_user_limit, 'limit', v_user_limit);
  end if;
  return jsonb_build_object('ok', true, 'used', v_used, 'limit', v_user_limit);
end;
$$;

-- ---------------------------------------------------------------- 3. logging
create or replace function private.ai_insert_run(p_uid uuid, p_conversation_id uuid, p_run jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_biz uuid := nullif(p_run ->> 'business_id', '')::uuid;
begin
  -- A run may name a kitchen only if the caller belongs to it.
  if v_biz is not null and not exists (
    select 1 from public.business_members m where m.business_id = v_biz and m.user_id = p_uid
  ) then
    v_biz := null;
  end if;
  insert into public.ai_agent_runs (user_id, conversation_id, business_id, agent, route, provider, model, status,
    fallback_reason, tools, latency_ms, input_tokens, output_tokens)
  values (
    p_uid, p_conversation_id, v_biz,
    nullif(p_run ->> 'agent', ''),
    coalesce(nullif(p_run ->> 'route', ''), 'default'),
    coalesce(nullif(p_run ->> 'provider', ''), 'none'),
    left(nullif(p_run ->> 'model', ''), 80),
    p_run ->> 'status',
    nullif(p_run ->> 'fallback_reason', ''),
    coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(coalesce(p_run -> 'tools', '[]'::jsonb)) x), '{}'),
    least(greatest(coalesce((p_run ->> 'latency_ms')::integer, 0), 0), 600000),
    nullif(p_run ->> 'input_tokens', '')::integer,
    nullif(p_run ->> 'output_tokens', '')::integer
  );
end;
$$;

-- A request that produced no answer (denied / over quota / error): run row only.
create or replace function public.ai_log_run(p_run jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if coalesce(p_run ->> 'status', '') not in ('denied', 'quota', 'error') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  perform private.ai_insert_run(auth.uid(), null, p_run);
  return jsonb_build_object('ok', true);
end;
$$;

-- One question + answer (+ its run), atomically. p_conversation_id null = new chat.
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

revoke execute on function public.ai_take_quota(integer, integer) from public;
revoke execute on function public.ai_log_run(jsonb) from public;
revoke execute on function public.ai_record_exchange(uuid, text, text, text, text, jsonb, jsonb) from public;
revoke execute on function private.ai_insert_run(uuid, uuid, jsonb) from public;
grant execute on function public.ai_take_quota(integer, integer) to authenticated, service_role;
grant execute on function public.ai_log_run(jsonb) to authenticated, service_role;
grant execute on function public.ai_record_exchange(uuid, text, text, text, text, jsonb, jsonb) to authenticated, service_role;
