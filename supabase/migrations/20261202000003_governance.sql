-- =====================================================================
-- KhaiKhai AI · 0003 governance: tamper-evident audit log, platform settings
-- =====================================================================

-- ---------------------------------------------------------------------
-- Audit log: append-only + SHA-256 hash chain.
--  * No INSERT/UPDATE/DELETE grants or policies for API roles.
--  * Rows are written only by private.write_audit (SECURITY DEFINER).
--  * A trigger rejects UPDATE/DELETE/TRUNCATE for every role, including
--    service_role. (A database superuser can still disable triggers; the hash
--    chain makes such tampering detectable via public.verify_audit_chain.)
--  * Never store passwords, tokens or unnecessary personal data in metadata.
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_type text not null check (actor_type in ('user', 'system', 'ai', 'anonymous')),
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  resource_type text,
  resource_id text,
  outcome text not null check (outcome in ('success', 'denied', 'failure')),
  auth_context jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  prev_hash text,
  row_hash text not null
);
create index audit_logs_occurred_idx on public.audit_logs (occurred_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, occurred_at desc);
create index audit_logs_action_idx on public.audit_logs (action, occurred_at desc);
create index audit_logs_resource_idx on public.audit_logs (resource_type, resource_id);

-- Role of the calling API principal (anon / authenticated / service_role), from the
-- PostgREST JWT claims; falls back to the DB role for direct connections.
create or replace function private.jwt_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    nullif(current_setting('request.jwt.claim.role', true), ''),
    current_user::text
  );
$$;

create or replace function private.audit_row_hash(
  p_prev text, p_occurred timestamptz, p_actor uuid, p_actor_type text, p_action text,
  p_resource_type text, p_resource_id text, p_outcome text, p_auth jsonb, p_meta jsonb
) returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(concat_ws('|',
    coalesce(p_prev, 'GENESIS'),
    to_char(p_occurred at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    coalesce(p_actor::text, ''), p_actor_type, p_action,
    coalesce(p_resource_type, ''), coalesce(p_resource_id, ''), p_outcome,
    p_auth::text, p_meta::text
  ), 'UTF8')), 'hex');
$$;

create or replace function private.write_audit(
  p_action text,
  p_outcome text,
  p_resource_type text default null,
  p_resource_id text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_actor_type text default null,
  p_actor_id uuid default null
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev text;
  v_now timestamptz := clock_timestamp();
  v_actor uuid := coalesce(p_actor_id, (select auth.uid()));
  v_actor_type text := coalesce(p_actor_type, case when v_actor is null then 'system' else 'user' end);
  v_auth jsonb := jsonb_build_object(
    'role', private.jwt_role(),
    'roles', coalesce((select to_jsonb(array_agg(ur.role order by ur.role)) from public.user_roles ur where ur.user_id = v_actor), '[]'::jsonb)
  );
  v_hash text;
  v_id bigint;
begin
  -- Serialise writers so the chain is strictly linear.
  perform pg_advisory_xact_lock(hashtext('khaikhai.audit_chain'));
  select a.row_hash into v_prev from public.audit_logs a order by a.id desc limit 1;
  v_hash := private.audit_row_hash(v_prev, v_now, v_actor, v_actor_type, p_action,
    p_resource_type, p_resource_id, p_outcome, v_auth, coalesce(p_metadata, '{}'::jsonb));
  insert into public.audit_logs (occurred_at, actor_id, actor_type, action, resource_type, resource_id,
    outcome, auth_context, metadata, prev_hash, row_hash)
  values (v_now, v_actor, v_actor_type, p_action, p_resource_type, p_resource_id,
    p_outcome, v_auth, coalesce(p_metadata, '{}'::jsonb), v_prev, v_hash)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function private.write_audit(text, text, text, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function private.write_audit(text, text, text, text, jsonb, text, uuid) to service_role;

create or replace function private.audit_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only (% rejected)', tg_op using errcode = '42501';
end;
$$;

create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function private.audit_immutable();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.audit_immutable();

-- Client-reportable events. The actor is ALWAYS the caller; only allowlisted
-- actions can be self-reported, so users cannot forge administrative events.
create or replace function public.log_auth_event(p_action text, p_outcome text default 'success')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_action not in ('auth.sign_in', 'auth.sign_out', 'auth.password_reset_completed', 'auth.email_confirmed') then
    raise exception 'action not allowed' using errcode = '42501';
  end if;
  if p_outcome not in ('success', 'failure') then
    raise exception 'invalid outcome' using errcode = '22023';
  end if;
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.write_audit(p_action, p_outcome, 'user', (select auth.uid())::text);
end;
$$;
revoke execute on function public.log_auth_event(text, text) from public, anon;
grant execute on function public.log_auth_event(text, text) to authenticated;

-- Server-side (service_role) audit entry point used for system/anonymous events
-- such as failed sign-in attempts. Not callable by end users.
create or replace function public.log_system_event(
  p_action text, p_outcome text, p_resource_type text default null, p_resource_id text default null,
  p_metadata jsonb default '{}'::jsonb, p_actor_type text default 'system', p_actor_id uuid default null
) returns bigint
language sql
security definer
set search_path = ''
as $$
  select private.write_audit(p_action, p_outcome, p_resource_type, p_resource_id, p_metadata, p_actor_type, p_actor_id);
$$;
revoke execute on function public.log_system_event(text, text, text, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.log_system_event(text, text, text, text, jsonb, text, uuid) to service_role;

alter table public.audit_logs enable row level security;
create policy audit_logs_admin_read on public.audit_logs
  for select to authenticated using ((select private.has_permission('admin.audit.view')));
revoke insert, update, delete, truncate on public.audit_logs from authenticated, anon;

-- Recompute the chain; returns the first id whose hash does not verify (null = intact).
create or replace function public.verify_audit_chain()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r record;
  v_prev text := null;
begin
  if not private.has_permission('admin.audit.view') and private.jwt_role() not in ('service_role', 'postgres') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for r in select * from public.audit_logs order by id loop
    if r.prev_hash is distinct from v_prev
       or r.row_hash <> private.audit_row_hash(r.prev_hash, r.occurred_at, r.actor_id, r.actor_type, r.action,
            r.resource_type, r.resource_id, r.outcome, r.auth_context, r.metadata) then
      return r.id;
    end if;
    v_prev := r.row_hash;
  end loop;
  return null;
end;
$$;
revoke execute on function public.verify_audit_chain() from public, anon;
grant execute on function public.verify_audit_chain() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Platform settings: configurable fees, regions, flags. Values are DATA,
-- never hardcoded business/legal assumptions.
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  value jsonb not null,
  description text,
  is_public boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function private.set_updated_at();

alter table public.platform_settings enable row level security;
create policy platform_settings_public_read on public.platform_settings
  for select to anon, authenticated using (is_public);
create policy platform_settings_admin_read on public.platform_settings
  for select to authenticated using ((select private.is_admin()));
create policy platform_settings_super_write on public.platform_settings
  for update to authenticated
  using ((select private.has_permission('admin.settings.manage')))
  with check ((select private.has_permission('admin.settings.manage')));
revoke insert, delete on public.platform_settings from authenticated, anon;

create or replace function private.audit_settings_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  perform private.write_audit('settings.update', 'success', 'platform_setting', new.key,
    jsonb_build_object('old', old.value, 'new', new.value));
  return new;
end;
$$;
create trigger platform_settings_audit before update on public.platform_settings
  for each row execute function private.audit_settings_change();

insert into public.platform_settings (key, value, description, is_public) values
  ('regions.default', '{"country":"BD","currency":"BDT","time_zone":"Asia/Dhaka","locale":"bn-BD"}', 'Default region for new users and businesses.', true),
  ('regions.catalog', '{"BD":{"currency":"BDT","time_zone":"Asia/Dhaka"},"GB":{"currency":"GBP","time_zone":"Europe/London"},"US":{"currency":"USD","time_zone":"America/New_York"},"CA":{"currency":"CAD","time_zone":"America/Toronto"},"AE":{"currency":"AED","time_zone":"Asia/Dubai"},"AU":{"currency":"AUD","time_zone":"Australia/Sydney"}}', 'Countries enabled for onboarding, with their default currency and time zone. Edit to add regions.', true),
  ('i18n.locales', '["en","bn"]', 'Enabled UI languages.', true),
  ('commerce.commission_bps', '0', 'Platform commission in basis points. 0 until the business owner configures it.', false),
  ('commerce.checkout_single_vendor', 'true', 'One vendor per checkout (ADR-008).', true),
  ('payments.mode', '"simulated"', 'simulated | live. Live requires a configured, tested provider adapter.', true),
  ('ai.daily_request_limit_per_user', '50', 'Per-user AI request cap per day.', false),
  ('demo.enabled', 'true', 'Show one-click synthetic demo entry points.', true);
