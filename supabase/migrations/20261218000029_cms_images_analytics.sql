-- =====================================================================
-- KhaiKhai AI · 0029 CMS images + admin analytics (owner request 2026-12-18)
-- =====================================================================
-- 1. image_overrides: swap a site photo (homepage, page headers, hero dishes) from the admin
--    panel. The app lists the slots; an admin uploads a file to the public `site-images` bucket
--    and this table points the slot at it. Delete the row = back to the bundled photo.
--    Who: admin.content.manage (platform_admin + super_admin), same as the text CMS. Audited.
-- 2. admin_daily_stats(days): orders / completed / cancelled / new users per day for the
--    analytics charts and CSV export. admin.reports.view. Read-only.

-- ---------------------------------------------------------------- 1. image overrides
create table public.image_overrides (
  slot text primary key check (slot ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slot) <= 80),
  path text not null check (path ~ '^[a-z0-9-]+/[0-9a-f-]{36}\.(jpg|png|webp)$' and char_length(path) <= 200),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.image_overrides enable row level security;
-- Site photos are public by nature (shown on public pages).
create policy image_overrides_read on public.image_overrides for select to anon, authenticated using (true);
grant select on public.image_overrides to anon, authenticated;
grant all on public.image_overrides to service_role;

-- Point a slot at an uploaded file (p_path null = back to the default). Returns the previous
-- path so the app can delete the old file.
create or replace function public.save_image_override(p_slot text, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if auth.uid() is null or not private.has_permission('admin.content.manage') then
    perform private.write_audit('content.image_saved', 'denied', 'content', left(coalesce(p_slot, ''), 80), '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if coalesce(p_slot, '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slot) > 80
     or (p_path is not null and (p_path !~ '^[a-z0-9-]+/[0-9a-f-]{36}\.(jpg|png|webp)$' or split_part(p_path, '/', 1) <> p_slot)) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select path into v_old from public.image_overrides where slot = p_slot;
  if p_path is null then
    delete from public.image_overrides where slot = p_slot;
  else
    insert into public.image_overrides as i (slot, path, updated_by)
    values (p_slot, p_path, auth.uid())
    on conflict (slot) do update set path = excluded.path, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform private.write_audit('content.image_saved', 'success', 'content', p_slot,
    jsonb_build_object('reset', p_path is null));
  return jsonb_build_object('ok', true, 'old_path', v_old);
end;
$$;
revoke execute on function public.save_image_override(text, text) from public;
grant execute on function public.save_image_override(text, text) to authenticated, service_role;

-- Storage (hosted Supabase only; the PGlite test harness has no `storage` schema).
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('site-images', 'site-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$create policy site_images_admin_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'site-images' and private.has_permission('admin.content.manage'))$p$;
    execute $p$create policy site_images_admin_delete on storage.objects for delete to authenticated
      using (bucket_id = 'site-images' and private.has_permission('admin.content.manage'))$p$;
  end if;
end;
$storage$;

-- ---------------------------------------------------------------- 2. daily stats
create or replace function public.admin_daily_stats(p_days integer default 30)
returns table (day date, orders integer, completed integer, cancelled integer, new_users integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 366);
  v_from date := (now() at time zone 'Asia/Dhaka')::date - (v_days - 1);
begin
  if (select auth.uid()) is null or not private.has_permission('admin.reports.view') then return; end if;
  return query
    with days as (select generate_series(v_from, v_from + (v_days - 1), interval '1 day')::date d),
    o as (
      select (created_at at time zone 'Asia/Dhaka')::date d,
             count(*) n,
             count(*) filter (where status = 'completed') c,
             count(*) filter (where status in ('cancelled', 'rejected')) x
        from public.orders
       where created_at >= (v_from::timestamp at time zone 'Asia/Dhaka')
       group by 1
    ),
    u as (
      select (created_at at time zone 'Asia/Dhaka')::date d, count(*) n
        from public.profiles
       where created_at >= (v_from::timestamp at time zone 'Asia/Dhaka')
       group by 1
    )
    select days.d, coalesce(o.n, 0)::integer, coalesce(o.c, 0)::integer, coalesce(o.x, 0)::integer, coalesce(u.n, 0)::integer
      from days
      left join o on o.d = days.d
      left join u on u.d = days.d
     order by days.d;
end;
$$;
revoke execute on function public.admin_daily_stats(integer) from public;
grant execute on function public.admin_daily_stats(integer) to authenticated, service_role;
