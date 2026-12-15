-- =====================================================================
-- KhaiKhai AI · 0025 Marketing Studio drafts (Phase 4 · M3, spec §13)
-- =====================================================================
-- Kept deliberately simple (owner, 2026-12-15): one table of saved drafts per kitchen.
-- Kitchen members with marketing.use can read / write / delete their kitchen's drafts
-- directly through RLS. Nothing is ever published anywhere — drafts are for the kitchen
-- to copy and post themselves.

create table public.marketing_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  channel text not null check (channel in ('facebook', 'instagram', 'whatsapp', 'other')),
  language text not null check (language in ('en', 'bn', 'both')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketing_drafts_business_idx on public.marketing_drafts (business_id, created_at desc);

alter table public.marketing_drafts enable row level security;

create policy marketing_drafts_member_all on public.marketing_drafts for all to authenticated
  using ((select private.is_business_member(business_id)) and (select private.has_permission('marketing.use')))
  with check ((select private.is_business_member(business_id)) and (select private.has_permission('marketing.use')));

grant select, insert, update, delete on public.marketing_drafts to authenticated;
grant all on public.marketing_drafts to service_role;
