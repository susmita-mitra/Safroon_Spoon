-- =====================================================================
-- KhaiKhai AI · 0018 compliance centre (Phase 3 · Milestone 4, spec §11)
-- =====================================================================
-- * compliance_requirements — platform-maintained list (researched, cited, dated). Admin-editable.
--   Every entry carries its source and the date it was checked; the UI always says "verify with
--   the authority before relying on this" — this is guidance, never legal advice.
-- * compliance_records — one per kitchen × requirement: reference, dates, private document,
--   status. Kitchens SUBMIT; only a platform reviewer (admin.documents.review) can approve.
--   "expired" is derived at read time from expires_on (no cron needed).
-- * compliance_status_history — every status change with actor side and note.
-- * Documents live in the PRIVATE bucket `compliance-docs` (<business_id>/<requirement_id>/<uuid>.<ext>),
--   read only through short-lived signed URLs after an audited path lookup. Never sent to AI.
-- * temperature_units / temperature_logs — kitchen-defined safe ranges; in_range stored at log time.
-- * hygiene_checks — a simple daily checklist (fixed item keys) per kitchen-local date.
-- Statuses: not_started | information_required | submitted | under_review | approved | needs_attention | expired

-- ---------------------------------------------------------------- 1. requirements
create table public.compliance_requirements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,40}$'),
  country char(2) not null default 'BD' check (country ~ '^[A-Z]{2}$'),
  title text not null check (char_length(title) between 1 and 120),
  title_bn text check (char_length(title_bn) <= 120),
  description text not null check (char_length(description) between 1 and 1000),
  description_bn text check (char_length(description_bn) <= 1000),
  applies_to text not null default 'all' check (applies_to in ('all', 'packaged', 'catering')),
  needs_document boolean not null default true,
  source_title text not null check (char_length(source_title) between 1 and 200),
  source_url text not null check (source_url ~ '^https://' and char_length(source_url) <= 500),
  source_checked_on date not null,
  confidence text not null default 'medium' check (confidence in ('high', 'medium')),
  is_active boolean not null default true,
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.compliance_requirements is 'Researched guidance with sources (not legal advice). Kitchens must verify with the issuing authority.';
create trigger compliance_requirements_updated_at before update on public.compliance_requirements
  for each row execute function private.set_updated_at();
alter table public.compliance_requirements enable row level security;
create policy compliance_requirements_read on public.compliance_requirements for select to anon, authenticated
  using (is_active or (select private.has_permission('admin.documents.review')));
grant select on public.compliance_requirements to anon, authenticated;
grant all on public.compliance_requirements to service_role;

-- ---------------------------------------------------------------- 2. records + history
create table public.compliance_records (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  requirement_id uuid not null references public.compliance_requirements (id) on delete restrict,
  status text not null default 'not_started'
    check (status in ('not_started', 'information_required', 'submitted', 'under_review', 'approved', 'needs_attention')),
  reference_number text check (char_length(reference_number) <= 80),
  issued_on date,
  expires_on date,
  document_path text check (char_length(document_path) <= 300),
  document_name text check (char_length(document_name) <= 200),
  document_type text check (document_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  kitchen_note text check (char_length(kitchen_note) <= 1000),
  review_note text check (char_length(review_note) <= 1000),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, requirement_id),
  check (expires_on is null or issued_on is null or expires_on >= issued_on)
);
create index compliance_records_status_idx on public.compliance_records (status, submitted_at);
create trigger compliance_records_updated_at before update on public.compliance_records
  for each row execute function private.set_updated_at();
alter table public.compliance_records enable row level security;
create policy compliance_records_read on public.compliance_records for select to authenticated
  using ((select private.is_business_member(business_id)) or (select private.has_permission('admin.documents.review')));
grant select on public.compliance_records to authenticated;
grant all on public.compliance_records to service_role;

create table public.compliance_status_history (
  id bigint generated always as identity primary key,
  record_id uuid not null references public.compliance_records (id) on delete cascade,
  from_status text,
  to_status text not null,
  side text not null check (side in ('kitchen', 'reviewer')),
  note text check (char_length(note) <= 1000),
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index compliance_status_history_record_idx on public.compliance_status_history (record_id, created_at);
alter table public.compliance_status_history enable row level security;
create policy compliance_status_history_read on public.compliance_status_history for select to authenticated
  using (exists (select 1 from public.compliance_records r where r.id = record_id
                 and ((select private.is_business_member(r.business_id)) or (select private.has_permission('admin.documents.review')))));
grant select on public.compliance_status_history to authenticated;
grant all on public.compliance_status_history to service_role;

-- ---------------------------------------------------------------- 3. temperature + checklist
create table public.temperature_units (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  min_c numeric(4, 1) not null check (min_c between -40 and 120),
  max_c numeric(4, 1) not null check (max_c between -40 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name),
  check (min_c < max_c)
);
create trigger temperature_units_updated_at before update on public.temperature_units
  for each row execute function private.set_updated_at();
alter table public.temperature_units enable row level security;
create policy temperature_units_member_read on public.temperature_units for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.temperature_units to authenticated;
grant all on public.temperature_units to service_role;

create table public.temperature_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  unit_id uuid not null references public.temperature_units (id) on delete cascade,
  reading_c numeric(4, 1) not null check (reading_c between -50 and 150),
  min_c numeric(4, 1) not null,
  max_c numeric(4, 1) not null,
  in_range boolean not null,
  note text check (char_length(note) <= 300),
  logged_by uuid references public.profiles (id) on delete set null,
  logged_at timestamptz not null default now()
);
create index temperature_logs_business_idx on public.temperature_logs (business_id, logged_at desc);
alter table public.temperature_logs enable row level security;
create policy temperature_logs_member_read on public.temperature_logs for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.temperature_logs to authenticated;
grant all on public.temperature_logs to service_role;

create table public.hygiene_checks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  check_date date not null,
  items text[] not null default '{}'
    check (items <@ array['handwash', 'surfaces', 'fridge', 'separate', 'pests', 'waste', 'health']::text[]),
  note text check (char_length(note) <= 500),
  checked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, check_date)
);
create trigger hygiene_checks_updated_at before update on public.hygiene_checks
  for each row execute function private.set_updated_at();
alter table public.hygiene_checks enable row level security;
create policy hygiene_checks_member_read on public.hygiene_checks for select to authenticated
  using ((select private.is_business_member(business_id)));
grant select on public.hygiene_checks to authenticated;
grant all on public.hygiene_checks to service_role;

-- ---------------------------------------------------------------- 4. guards
create or replace function private.compliance_guard(p_business_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_business_id is null or not private.is_business_member(p_business_id) then 'not_found'
    when not private.has_permission('compliance.manage_own') then 'forbidden'
    else null end;
$$;
revoke execute on function private.compliance_guard(uuid) from public;

-- ---------------------------------------------------------------- 5. kitchen: submit a record
-- p = { reference_number?, issued_on?, expires_on?, kitchen_note?, document_path?, document_name?, document_type? }
-- A new document_path replaces the old one (returned as old_document_path so the server can delete it).
create or replace function public.submit_compliance_record(p_business_id uuid, p_requirement_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.compliance_guard(p_business_id);
  v_req public.compliance_requirements;
  v_rec public.compliance_records;
  v_ref text := nullif(btrim(coalesce(p ->> 'reference_number', '')), '');
  v_note text := nullif(btrim(coalesce(p ->> 'kitchen_note', '')), '');
  v_path text := nullif(p ->> 'document_path', '');
  v_name text := nullif(btrim(coalesce(p ->> 'document_name', '')), '');
  v_type text := nullif(p ->> 'document_type', '');
  v_issued date;
  v_expires date;
  v_old_path text;
  v_from text;
begin
  if v_err is not null then
    if v_err = 'forbidden' then perform private.write_audit('compliance.submitted', 'denied', 'business', p_business_id::text, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;
  select * into v_req from public.compliance_requirements r where r.id = p_requirement_id and r.is_active;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  begin
    v_issued := nullif(p ->> 'issued_on', '')::date;
    v_expires := nullif(p ->> 'expires_on', '')::date;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if char_length(coalesce(v_ref, '')) > 80 or char_length(coalesce(v_note, '')) > 1000 or char_length(coalesce(v_name, '')) > 200
     or (v_issued is not null and v_expires is not null and v_expires < v_issued)
     or (v_issued is not null and v_issued > private.business_today(p_business_id)) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_expires is not null and v_expires < private.business_today(p_business_id) then
    return jsonb_build_object('ok', false, 'error', 'already_expired');
  end if;
  if v_path is not null and (
       v_path !~ ('^' || p_business_id::text || '/' || p_requirement_id::text || '/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$')
       or v_type is null or v_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  select * into v_rec from public.compliance_records r
   where r.business_id = p_business_id and r.requirement_id = p_requirement_id for update;
  if found and v_rec.status = 'under_review' then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  if v_req.needs_document and v_path is null and (not found or v_rec.document_path is null) then
    return jsonb_build_object('ok', false, 'error', 'document_required');
  end if;
  if not v_req.needs_document and v_path is null and v_ref is null and v_note is null and (not found or v_rec.document_path is null) then
    return jsonb_build_object('ok', false, 'error', 'details_required');
  end if;

  if v_rec.id is null then
    insert into public.compliance_records (business_id, requirement_id, status, reference_number, issued_on, expires_on,
      document_path, document_name, document_type, kitchen_note, submitted_at)
    values (p_business_id, p_requirement_id, 'submitted', v_ref, v_issued, v_expires, v_path, v_name, v_type, v_note, now())
    returning * into v_rec;
    v_from := 'not_started';
  else
    v_from := v_rec.status;
    v_old_path := case when v_path is not null and v_rec.document_path is distinct from v_path then v_rec.document_path end;
    update public.compliance_records r
       set status = 'submitted', reference_number = v_ref, issued_on = v_issued, expires_on = v_expires, kitchen_note = v_note,
           document_path = coalesce(v_path, r.document_path),
           document_name = case when v_path is not null then v_name else r.document_name end,
           document_type = case when v_path is not null then v_type else r.document_type end,
           submitted_at = now(), reviewed_at = null, reviewed_by = null, review_note = null
     where r.id = v_rec.id;
  end if;
  insert into public.compliance_status_history (record_id, from_status, to_status, side, note, actor_id)
  values (v_rec.id, v_from, 'submitted', 'kitchen', v_note, (select auth.uid()));
  perform private.write_audit('compliance.submitted', 'success', 'compliance_record', v_rec.id::text,
    jsonb_build_object('requirement', v_req.code, 'has_document', v_path is not null or v_rec.document_path is not null));
  return jsonb_build_object('ok', true, 'id', v_rec.id, 'old_document_path', v_old_path);
end;
$$;

-- ---------------------------------------------------------------- 6. reviewer
create or replace function public.review_compliance_record(p_record_id uuid, p_status text, p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rec public.compliance_records;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if (select auth.uid()) is null or not private.has_permission('admin.documents.review') then
    if (select auth.uid()) is not null then
      perform private.write_audit('compliance.reviewed', 'denied', 'compliance_record', p_record_id::text, '{}'::jsonb);
    end if;
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_status not in ('under_review', 'approved', 'needs_attention', 'information_required') or char_length(coalesce(v_note, '')) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if p_status in ('needs_attention', 'information_required') and v_note is null then
    return jsonb_build_object('ok', false, 'error', 'note_required');
  end if;
  select * into v_rec from public.compliance_records r where r.id = p_record_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (
       (v_rec.status = 'submitted' and p_status in ('under_review', 'approved', 'needs_attention', 'information_required'))
    or (v_rec.status = 'under_review' and p_status in ('approved', 'needs_attention', 'information_required'))
    or (v_rec.status = 'approved' and p_status = 'needs_attention')) then
    return jsonb_build_object('ok', false, 'error', 'bad_state');
  end if;
  update public.compliance_records r
     set status = p_status, review_note = coalesce(v_note, r.review_note), reviewed_at = now(), reviewed_by = (select auth.uid())
   where r.id = p_record_id;
  insert into public.compliance_status_history (record_id, from_status, to_status, side, note, actor_id)
  values (p_record_id, v_rec.status, p_status, 'reviewer', v_note, (select auth.uid()));
  perform private.write_audit('compliance.reviewed', 'success', 'compliance_record', p_record_id::text,
    jsonb_build_object('from', v_rec.status, 'to', p_status, 'business', v_rec.business_id));
  return jsonb_build_object('ok', true);
end;
$$;

-- Requirement list maintenance (reviewers). code is fixed once created.
create or replace function public.save_compliance_requirement(p_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null or not private.has_permission('admin.documents.review') then
    if (select auth.uid()) is not null then
      perform private.write_audit('compliance.requirement_saved', 'denied', 'compliance_requirement', coalesce(p_id::text, 'new'), '{}'::jsonb);
    end if;
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  begin
    if p_id is null then
      insert into public.compliance_requirements (code, country, title, title_bn, description, description_bn, applies_to, needs_document,
        source_title, source_url, source_checked_on, confidence, is_active, sort_order)
      values (p ->> 'code', coalesce(nullif(p ->> 'country', ''), 'BD'), btrim(p ->> 'title'), nullif(btrim(coalesce(p ->> 'title_bn', '')), ''),
        btrim(p ->> 'description'), nullif(btrim(coalesce(p ->> 'description_bn', '')), ''), coalesce(p ->> 'applies_to', 'all'),
        coalesce((p ->> 'needs_document')::boolean, true), btrim(p ->> 'source_title'), btrim(p ->> 'source_url'),
        (p ->> 'source_checked_on')::date, coalesce(p ->> 'confidence', 'medium'), coalesce((p ->> 'is_active')::boolean, true),
        coalesce((p ->> 'sort_order')::smallint, 100))
      returning id into v_id;
    else
      update public.compliance_requirements r
         set title = btrim(p ->> 'title'), title_bn = nullif(btrim(coalesce(p ->> 'title_bn', '')), ''),
             description = btrim(p ->> 'description'), description_bn = nullif(btrim(coalesce(p ->> 'description_bn', '')), ''),
             applies_to = coalesce(p ->> 'applies_to', r.applies_to), needs_document = coalesce((p ->> 'needs_document')::boolean, r.needs_document),
             source_title = btrim(p ->> 'source_title'), source_url = btrim(p ->> 'source_url'),
             source_checked_on = (p ->> 'source_checked_on')::date, confidence = coalesce(p ->> 'confidence', r.confidence),
             is_active = coalesce((p ->> 'is_active')::boolean, r.is_active), sort_order = coalesce((p ->> 'sort_order')::smallint, r.sort_order)
       where r.id = p_id
      returning id into v_id;
      if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    end if;
  exception
    when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate');
    when others then return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  perform private.write_audit('compliance.requirement_saved', 'success', 'compliance_requirement', v_id::text,
    jsonb_build_object('created', p_id is null));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Audited document lookup: the server turns the returned path into a short-lived signed URL.
create or replace function public.compliance_document_path(p_record_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rec public.compliance_records;
  v_member boolean;
  v_reviewer boolean;
begin
  select * into v_rec from public.compliance_records r where r.id = p_record_id;
  if not found or (select auth.uid()) is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  v_member := private.is_business_member(v_rec.business_id) and private.has_permission('compliance.manage_own');
  v_reviewer := private.has_permission('admin.documents.review');
  if not (v_member or v_reviewer) then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_rec.document_path is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform private.write_audit('compliance.document_viewed', 'success', 'compliance_record', p_record_id::text,
    jsonb_build_object('as', case when v_member then 'kitchen' else 'reviewer' end));
  return jsonb_build_object('ok', true, 'path', v_rec.document_path, 'name', v_rec.document_name, 'type', v_rec.document_type);
end;
$$;

-- ---------------------------------------------------------------- 7. temperature + checklist
create or replace function public.save_temperature_unit(p_business_id uuid, p_unit_id uuid, p_name text, p_min numeric, p_max numeric, p_active boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.compliance_guard(p_business_id);
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if char_length(v_name) not between 1 and 60 or p_min is null or p_max is null or p_min < -40 or p_max > 120 or p_min >= p_max
     or round(p_min, 1) <> p_min or round(p_max, 1) <> p_max then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  begin
    if p_unit_id is null then
      insert into public.temperature_units (business_id, name, min_c, max_c) values (p_business_id, v_name, p_min, p_max) returning id into v_id;
    else
      update public.temperature_units u set name = v_name, min_c = p_min, max_c = p_max, is_active = coalesce(p_active, u.is_active)
       where u.id = p_unit_id and u.business_id = p_business_id returning id into v_id;
      if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.log_temperature(p_unit_id uuid, p_reading numeric, p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_unit public.temperature_units;
  v_err text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_in boolean;
begin
  select * into v_unit from public.temperature_units u where u.id = p_unit_id and u.is_active;
  v_err := private.compliance_guard(v_unit.business_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if p_reading is null or p_reading < -50 or p_reading > 150 or round(p_reading, 1) <> p_reading or char_length(coalesce(v_note, '')) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  v_in := p_reading between v_unit.min_c and v_unit.max_c;
  insert into public.temperature_logs (business_id, unit_id, reading_c, min_c, max_c, in_range, note, logged_by)
  values (v_unit.business_id, v_unit.id, p_reading, v_unit.min_c, v_unit.max_c, v_in, v_note, (select auth.uid()));
  return jsonb_build_object('ok', true, 'in_range', v_in);
end;
$$;

create or replace function public.save_hygiene_check(p_business_id uuid, p_items text[], p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err text := private.compliance_guard(p_business_id);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_items text[] := coalesce((select array_agg(distinct i order by i) from unnest(coalesce(p_items, '{}')) i), '{}');
begin
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if not (v_items <@ array['handwash', 'surfaces', 'fridge', 'separate', 'pests', 'waste', 'health']::text[])
     or char_length(coalesce(v_note, '')) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  insert into public.hygiene_checks (business_id, check_date, items, note, checked_by)
  values (p_business_id, private.business_today(p_business_id), v_items, v_note, (select auth.uid()))
  on conflict (business_id, check_date) do update set items = excluded.items, note = excluded.note, checked_by = excluded.checked_by;
  return jsonb_build_object('ok', true, 'date', private.business_today(p_business_id));
end;
$$;

revoke execute on function public.submit_compliance_record(uuid, uuid, jsonb) from public;
revoke execute on function public.review_compliance_record(uuid, text, text) from public;
revoke execute on function public.save_compliance_requirement(uuid, jsonb) from public;
revoke execute on function public.compliance_document_path(uuid) from public;
revoke execute on function public.save_temperature_unit(uuid, uuid, text, numeric, numeric, boolean) from public;
revoke execute on function public.log_temperature(uuid, numeric, text) from public;
revoke execute on function public.save_hygiene_check(uuid, text[], text) from public;
grant execute on function public.submit_compliance_record(uuid, uuid, jsonb) to authenticated, service_role;
grant execute on function public.review_compliance_record(uuid, text, text) to authenticated, service_role;
grant execute on function public.save_compliance_requirement(uuid, jsonb) to authenticated, service_role;
grant execute on function public.compliance_document_path(uuid) to authenticated, service_role;
grant execute on function public.save_temperature_unit(uuid, uuid, text, numeric, numeric, boolean) to authenticated, service_role;
grant execute on function public.log_temperature(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.save_hygiene_check(uuid, text[], text) to authenticated, service_role;

-- ---------------------------------------------------------------- 8. researched Bangladesh list
-- Research checked 2026-12-15 against official sources where readable (BFSA, DNCC, NBR, Food Safety
-- Act 2013 official English translation). Deliberately NOT listed: VAT threshold figures (sources
-- conflict), a mandatory medical certificate (none found), BSTI for cooked meals (unconfirmed),
-- fire/environmental clearance for home kitchens, any home-business exemption.
insert into public.compliance_requirements
  (code, country, title, title_bn, description, description_bn, applies_to, needs_document, source_title, source_url, source_checked_on, confidence, sort_order)
values
  ('bfsa_registration', 'BD',
   'Food business registration (BFSA)', 'খাদ্য ব্যবসা নিবন্ধন (বিএফএসএ)',
   'Most food businesses, including caterers and restaurants, must register with the Bangladesh Food Safety Authority (Food Safety Act 2013 s.39; Safe Food (Registration and Licence) Regulations 2026, mandatory from 1 November 2026 per news reports). First registration is reported to be free for the listed categories and valid for 3 years. Apply through your BFSA district office. Whether home kitchens are covered or exempt is not confirmed — ask your district office.',
   'ক্যাটারার ও রেস্তোরাঁসহ বেশিরভাগ খাদ্য ব্যবসাকে বাংলাদেশ নিরাপদ খাদ্য কর্তৃপক্ষে নিবন্ধন করতে হয় (নিরাপদ খাদ্য আইন ২০১৩ ধারা ৩৯; নিরাপদ খাদ্য (রেজিস্ট্রেশন ও লাইসেন্স) প্রবিধানমালা ২০২৬, সংবাদ অনুযায়ী ১ নভেম্বর ২০২৬ থেকে বাধ্যতামূলক)। সংবাদ অনুযায়ী তালিকাভুক্ত শ্রেণির প্রথম নিবন্ধন বিনামূল্যে ও ৩ বছর মেয়াদি। বিএফএসএ-র জেলা অফিসে আবেদন করুন। বাসার কিচেন এর আওতায় কি না তা নিশ্চিত নয় — জেলা অফিসে জেনে নিন।',
   'all', true, 'BFSA — laws & regulations (Registration and Licence Regulations 2026)', 'https://bfsa.gov.bd/pages/laws', '2026-12-15', 'medium', 10),
  ('trade_licence', 'BD',
   'Trade licence', 'ট্রেড লাইসেন্স',
   'Get a trade licence from your city corporation, pourashava or union parishad and renew it every fiscal year. In Dhaka North (DNCC) you can apply online through eRevenue with your photo, NID copy and proof of premises. Other local authorities have their own process.',
   'আপনার সিটি কর্পোরেশন, পৌরসভা বা ইউনিয়ন পরিষদ থেকে ট্রেড লাইসেন্স নিন এবং প্রতি অর্থবছরে নবায়ন করুন। ঢাকা উত্তরে (ডিএনসিসি) ছবি, এনআইডি-র কপি ও জায়গার প্রমাণসহ ই-রেভিনিউতে অনলাইনে আবেদন করা যায়। অন্যান্য স্থানীয় কর্তৃপক্ষের নিজস্ব প্রক্রিয়া আছে।',
   'all', true, 'DNCC — trade licence procedure', 'https://dncc.gov.bd/pages/static-pages/6922e06d933eb65569e27049', '2026-12-15', 'medium', 20),
  ('food_handler_health', 'BD',
   'Food handlers free of contagious disease', 'সংক্রামক রোগমুক্ত খাদ্য প্রস্তুতকারী',
   'By law, no one suffering from a contagious disease may prepare, store or sell food (Food Safety Act 2013 s.36). No official rule requiring a medical certificate for cooked-food handlers was found — record how you make sure of this (for example, a staff health check routine).',
   'আইন অনুযায়ী সংক্রামক রোগে আক্রান্ত কেউ খাদ্য প্রস্তুত, সংরক্ষণ বা বিক্রি করতে পারবেন না (নিরাপদ খাদ্য আইন ২০১৩ ধারা ৩৬)। রান্না করা খাবারের ক্ষেত্রে মেডিকেল সার্টিফিকেট বাধ্যতামূলক এমন কোনো সরকারি বিধান পাওয়া যায়নি — আপনি কীভাবে এটি নিশ্চিত করেন তা লিখে রাখুন (যেমন কর্মীদের স্বাস্থ্য যাচাইয়ের নিয়ম)।',
   'all', false, 'Food Safety Act 2013 (official English translation, FAOLEX)', 'https://faolex.fao.org/docs/pdf/bgd153882.pdf', '2026-12-15', 'high', 30),
  ('hygiene_records', 'BD',
   'Hygienic preparation and supplier records', 'স্বাস্থ্যসম্মত প্রস্তুতি ও সরবরাহকারীর রেকর্ড',
   'Prepare and serve food hygienically, and keep the names and addresses of your suppliers with purchase receipts (Food Safety Act 2013 ss.33, 35 and 38). The daily checklist and temperature log on this page can help you keep that record.',
   'স্বাস্থ্যসম্মতভাবে খাবার প্রস্তুত ও পরিবেশন করুন এবং সরবরাহকারীদের নাম-ঠিকানা ও কেনার রসিদ রাখুন (নিরাপদ খাদ্য আইন ২০১৩ ধারা ৩৩, ৩৫ ও ৩৮)। এই পেজের দৈনিক চেকলিস্ট ও তাপমাত্রা লগ এই রেকর্ড রাখতে সাহায্য করবে।',
   'all', false, 'Food Safety Act 2013 (official English translation, FAOLEX)', 'https://faolex.fao.org/docs/pdf/bgd153882.pdf', '2026-12-15', 'high', 40),
  ('packaged_labelling', 'BD',
   'Labels on packaged food', 'প্যাকেটজাত খাদ্যের লেবেল',
   'If you sell packaged food, it must be labelled as the regulations prescribe (Food Safety Act 2013 s.32). Detailed packaged-food labelling regulations were still a draft when checked. Freshly cooked meals delivered to order are not clearly covered.',
   'প্যাকেটজাত খাদ্য বিক্রি করলে বিধি অনুযায়ী লেবেল দিতে হবে (নিরাপদ খাদ্য আইন ২০১৩ ধারা ৩২)। যাচাইয়ের সময় বিস্তারিত লেবেলিং প্রবিধানমালা খসড়া পর্যায়ে ছিল। অর্ডারে রান্না করে পাঠানো খাবার এর আওতায় কি না স্পষ্ট নয়।',
   'packaged', false, 'Food Safety Act 2013 (official English translation, FAOLEX)', 'https://faolex.fao.org/docs/pdf/bgd153882.pdf', '2026-12-15', 'high', 50),
  ('tax_registration', 'BD',
   'TIN and VAT registration or enlistment', 'টিআইএন ও ভ্যাট নিবন্ধন বা তালিকাভুক্তি',
   'Depending on your turnover you may need a TIN and VAT registration or turnover-tax enlistment with the National Board of Revenue. Thresholds have changed recently and published figures conflict — check the current rules at vat.gov.bd or with a tax adviser.',
   'আপনার টার্নওভার অনুযায়ী জাতীয় রাজস্ব বোর্ডে টিআইএন এবং ভ্যাট নিবন্ধন বা টার্নওভার করে তালিকাভুক্তি লাগতে পারে। সীমা সম্প্রতি বদলেছে এবং প্রকাশিত অঙ্কগুলোতে অমিল আছে — vat.gov.bd-তে বা কর পরামর্শকের কাছে বর্তমান নিয়ম জেনে নিন।',
   'all', false, 'National Board of Revenue — VAT online', 'https://vat.gov.bd', '2026-12-15', 'medium', 60);

-- ---------------------------------------------------------------- 9. storage (Supabase only)
-- Private bucket; the PGlite harness has no `storage` schema, so this block is skipped there.
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('compliance-docs', 'compliance-docs', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$create policy compliance_docs_member_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'compliance-docs'
                  and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
                  and private.is_business_member(((storage.foldername(name))[1])::uuid)
                  and private.has_permission('compliance.manage_own'))$p$;
    execute $p$create policy compliance_docs_read on storage.objects for select to authenticated
      using (bucket_id = 'compliance-docs'
             and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             and ((private.is_business_member(((storage.foldername(name))[1])::uuid) and private.has_permission('compliance.manage_own'))
                  or private.has_permission('admin.documents.review')))$p$;
    execute $p$create policy compliance_docs_member_delete on storage.objects for delete to authenticated
      using (bucket_id = 'compliance-docs'
             and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             and private.is_business_member(((storage.foldername(name))[1])::uuid)
             and private.has_permission('compliance.manage_own'))$p$;
  end if;
end;
$storage$;
