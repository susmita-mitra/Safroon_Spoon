-- =====================================================================
-- KhaiKhai AI · 0028 CMS: edit any site text from the admin panel (owner request 2026-12-16)
-- =====================================================================
-- Kept simple: every UI string already lives in messages/{en,bn}.json under a dotted key
-- (e.g. "info.pricing.s2.body"). content_overrides stores an edited en / bn value per key;
-- the app merges overrides over the bundled text on every request, so no code change or
-- deploy is needed. Delete the row = back to the default text.
-- Who: admin.content.manage → platform_admin and super_admin (super admin keeps every other
-- power: roles, settings, commission). Every change is audited.

insert into public.role_permissions (role, permission) values
  ('platform_admin', 'admin.content.manage'), ('super_admin', 'admin.content.manage')
on conflict do nothing;

create table public.content_overrides (
  key text primary key check (key ~ '^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$' and char_length(key) <= 200),
  en text check (char_length(en) <= 5000),
  bn text check (char_length(bn) <= 5000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (en is not null or bn is not null)
);
alter table public.content_overrides enable row level security;
-- Site text is public by nature (it is shown on public pages).
create policy content_overrides_read on public.content_overrides for select to anon, authenticated using (true);
grant select on public.content_overrides to anon, authenticated;
grant all on public.content_overrides to service_role;

-- Save (null = keep the default for that language). The app checks that the key exists and that
-- {placeholders} match the default text before calling this.
create or replace function public.save_content_override(p_key text, p_en text, p_bn text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_en text := nullif(btrim(coalesce(p_en, '')), '');
  v_bn text := nullif(btrim(coalesce(p_bn, '')), '');
begin
  if auth.uid() is null or not private.has_permission('admin.content.manage') then
    perform private.write_audit('content.saved', 'denied', 'content', left(coalesce(p_key, ''), 200), '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if coalesce(p_key, '') !~ '^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$' or char_length(p_key) > 200
     or char_length(coalesce(v_en, '')) > 5000 or char_length(coalesce(v_bn, '')) > 5000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_en is null and v_bn is null then
    delete from public.content_overrides where key = p_key;
  else
    insert into public.content_overrides as c (key, en, bn, updated_by)
    values (p_key, v_en, v_bn, auth.uid())
    on conflict (key) do update set en = excluded.en, bn = excluded.bn, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform private.write_audit('content.saved', 'success', 'content', p_key,
    jsonb_build_object('en', v_en is not null, 'bn', v_bn is not null));
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.save_content_override(text, text, text) from public;
grant execute on function public.save_content_override(text, text, text) to authenticated, service_role;
