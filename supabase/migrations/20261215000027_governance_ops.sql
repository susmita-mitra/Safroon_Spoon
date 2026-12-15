-- =====================================================================
-- KhaiKhai AI · 0027 Admin moderation, disputes, notifications, automation (Phase 5)
-- =====================================================================
-- Kept simple (owner, 2026-12-15):
--   1. admin_set_business_status — approve / send back / suspend / restore a kitchen (audited).
--   2. Disputes — a customer may escalate a DECLINED refund; an admin with
--      admin.disputes.manage decides it (approve = the same simulated / cash refund record).
--   3. notifications — in-app only (no email / SMS yet). Written by triggers and functions;
--      users read, mark read and delete their own.
--   4. run_automation() — housekeeping jobs, run from the admin page or pg_cron (owner enables).
--   5. admin_overview() — counts for the admin dashboard.

-- ---------------------------------------------------------------- 3. notifications (first: used below)
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('order_new', 'order_status', 'refund_requested', 'refund_status', 'kitchen_status', 'document_expiring')),
  params jsonb not null default '{}'::jsonb,
  link text check (link is null or (link ~ '^/' and link !~ '^//')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_own_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

create or replace function private.notify(p_user uuid, p_kind text, p_params jsonb, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, params, link) values (p_user, p_kind, coalesce(p_params, '{}'::jsonb), p_link);
$$;

create or replace function private.notify_kitchen(p_business uuid, p_kind text, p_params jsonb, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, params, link)
  select bm.user_id, p_kind, coalesce(p_params, '{}'::jsonb), p_link
    from public.business_members bm where bm.business_id = p_business;
$$;

-- New order → the kitchen's members. Status change → the customer (unless they did it).
create or replace function private.orders_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify_kitchen(new.business_id, 'order_new', jsonb_build_object('order_number', new.order_number), '/app/kitchen/orders');
  elsif new.status is distinct from old.status and new.customer_id is distinct from auth.uid() then
    perform private.notify(new.customer_id, 'order_status', jsonb_build_object('order_number', new.order_number, 'status', new.status), '/app/orders/' || new.order_number);
  end if;
  return null;
end;
$$;
create trigger orders_notify_insert after insert on public.orders for each row execute function private.orders_notify();
create trigger orders_notify_status after update of status on public.orders for each row execute function private.orders_notify();

-- ---------------------------------------------------------------- 2. disputes (escalated refunds)
alter table public.refund_requests drop constraint if exists refund_requests_status_check;
alter table public.refund_requests add constraint refund_requests_status_check
  check (status in ('requested', 'approved', 'declined', 'escalated'));
alter table public.refund_requests
  add column escalated_at timestamptz,
  add column escalation_reason text check (char_length(escalation_reason) <= 1000),
  add column resolved_by_admin boolean not null default false;

create or replace function private.refunds_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number text;
begin
  select o.order_number into v_number from public.orders o where o.id = new.order_id;
  if tg_op = 'INSERT' then
    perform private.notify_kitchen(new.business_id, 'refund_requested', jsonb_build_object('order_number', v_number), '/app/kitchen/orders');
  elsif new.status is distinct from old.status and new.status in ('approved', 'declined') then
    perform private.notify(new.customer_id, 'refund_status', jsonb_build_object('order_number', v_number, 'status', new.status), '/app/orders/' || v_number);
  end if;
  return null;
end;
$$;
create trigger refunds_notify_insert after insert on public.refund_requests for each row execute function private.refunds_notify();
create trigger refunds_notify_status after update of status on public.refund_requests for each row execute function private.refunds_notify();

create or replace function public.escalate_refund(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(v_reason) not between 5 and 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.refund_requests rr
     set status = 'escalated', escalated_at = now(), escalation_reason = v_reason
   where rr.order_id = p_order_id and rr.customer_id = auth.uid() and rr.status = 'declined';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.write_audit('order.refund_escalated', 'success', 'order', p_order_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_resolve_refund(p_order_id uuid, p_approve boolean, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.refund_requests;
  v_order public.orders;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not private.has_permission('admin.disputes.manage') then
    perform private.write_audit('order.dispute_resolved', 'denied', 'order', p_order_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_approve is null or v_note is null or char_length(v_note) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_req from public.refund_requests rr where rr.order_id = p_order_id for update;
  if v_req.id is null or v_req.status <> 'escalated' then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_order from public.orders o where o.id = p_order_id for update;
  update public.refund_requests rr
     set status = case when p_approve then 'approved' else 'declined' end,
         decision_note = v_note, decided_at = now(), resolved_by_admin = true
   where rr.id = v_req.id;
  if p_approve then
    if v_order.payment_method <> 'cash' then
      update public.orders o set payment_status = 'simulated_refunded' where o.id = p_order_id;
    end if;
    insert into public.payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference)
    values (p_order_id, v_order.payment_method, 'refund', v_order.total_minor, v_order.currency,
            v_order.payment_method <> 'cash',
            case when v_order.payment_method = 'cash' then 'CASH-R-' else 'SIM-R-' end
              || upper(substr(md5(p_order_id::text || 'refund-dispute'), 1, 8)));
  end if;
  insert into public.order_status_history (order_id, from_status, to_status, actor_role, note)
  values (p_order_id, v_order.status, v_order.status, 'system',
          case when p_approve then 'Dispute: refund approved by KhaiKhai' else 'Dispute: refund declined by KhaiKhai' end || ': ' || v_note);
  perform private.notify_kitchen(v_order.business_id, 'refund_status',
    jsonb_build_object('order_number', v_order.order_number, 'status', case when p_approve then 'approved' else 'declined' end), '/app/kitchen/orders');
  perform private.write_audit('order.dispute_resolved', 'success', 'order', p_order_id::text, jsonb_build_object('approved', p_approve));
  return jsonb_build_object('ok', true);
end;
$$;

-- Escalated refunds for the admin queue (order facts only; no contact details).
create or replace function public.admin_list_disputes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('admin.disputes.manage') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'order_id', o.id, 'order_number', o.order_number, 'kitchen', b.name,
      'total_minor', o.total_minor, 'currency', o.currency, 'payment_method', o.payment_method,
      'reason', rr.reason, 'kitchen_note', rr.decision_note, 'escalation_reason', rr.escalation_reason,
      'escalated_at', rr.escalated_at) order by rr.escalated_at)
      from public.refund_requests rr
      join public.orders o on o.id = rr.order_id
      join public.businesses b on b.id = rr.business_id
     where rr.status = 'escalated'), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------- 1. kitchen moderation
create or replace function public.admin_set_business_status(p_business_id uuid, p_status text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_biz public.businesses;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not private.has_permission('admin.listings.moderate') then
    perform private.write_audit('business.status_changed', 'denied', 'business', p_business_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_biz from public.businesses b where b.id = p_business_id and b.deleted_at is null for update;
  if v_biz.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not ((v_biz.status = 'pending_review' and p_status in ('active', 'draft'))
       or (v_biz.status = 'active' and p_status = 'suspended')
       or (v_biz.status = 'suspended' and p_status = 'active')) then
    return jsonb_build_object('ok', false, 'error', 'invalid_transition');
  end if;
  if p_status in ('draft', 'suspended') and v_note is null then
    return jsonb_build_object('ok', false, 'error', 'note_required');
  end if;
  update public.businesses b set status = p_status::public.business_status where b.id = p_business_id;
  perform private.notify(v_biz.owner_id, 'kitchen_status', jsonb_build_object('kitchen', v_biz.name, 'status', p_status, 'note', v_note), '/app/kitchen');
  perform private.write_audit('business.status_changed', 'success', 'business', p_business_id::text,
    jsonb_build_object('from', v_biz.status, 'to', p_status));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- 4. automation
create or replace function public.run_automation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer;
  v_chats integer;
  v_docs integer;
  v_notes integer;
  v_result jsonb;
begin
  if not private.has_permission('admin.settings.manage') and private.jwt_role() not in ('service_role', 'postgres') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  -- a) AI price-change requests past their 7-day window.
  update public.ai_approval_requests set status = 'expired' where status = 'pending' and expires_at < now();
  get diagnostics v_expired = row_count;
  -- b) Assistant chats idle for 180 days (retention).
  delete from public.ai_conversations where updated_at < now() - interval '180 days';
  get diagnostics v_chats = row_count;
  -- c) Compliance documents expiring within 30 days → remind the kitchen once a month.
  with due as (
    select r.id, r.business_id, r.expires_on, q.title
      from public.compliance_records r join public.compliance_requirements q on q.id = r.requirement_id
     where r.status = 'approved' and r.expires_on is not null
       and r.expires_on between current_date and current_date + 30
       and not exists (select 1 from public.notifications n
                        where n.kind = 'document_expiring' and n.params ->> 'record_id' = r.id::text
                          and n.created_at > now() - interval '30 days')
  ), sent as (
    insert into public.notifications (user_id, kind, params, link)
    select bm.user_id, 'document_expiring',
           jsonb_build_object('record_id', due.id, 'title', due.title, 'expires_on', due.expires_on), '/app/compliance'
      from due join public.business_members bm on bm.business_id = due.business_id
    returning 1
  ) select count(*) into v_docs from sent;
  -- d) Read notifications older than 90 days.
  delete from public.notifications where read_at is not null and created_at < now() - interval '90 days';
  get diagnostics v_notes = row_count;

  v_result := jsonb_build_object('approvals_expired', v_expired, 'chats_deleted', v_chats,
                                 'expiry_reminders', v_docs, 'notifications_deleted', v_notes);
  perform private.write_audit('system.automation_run', 'success', 'automation', null, v_result);
  return jsonb_build_object('ok', true) || v_result;
end;
$$;

-- ---------------------------------------------------------------- 5. admin overview
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('admin.reports.view') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  return jsonb_build_object(
    'ok', true,
    'users', (select count(*) from public.profiles),
    'kitchens_active', (select count(*) from public.businesses where status = 'active' and deleted_at is null),
    'kitchens_pending', (select count(*) from public.businesses where status = 'pending_review' and deleted_at is null),
    'kitchens_suspended', (select count(*) from public.businesses where status = 'suspended' and deleted_at is null),
    'orders_total', (select count(*) from public.orders),
    'orders_7d', (select count(*) from public.orders where created_at > now() - interval '7 days'),
    'disputes_open', (select count(*) from public.refund_requests where status = 'escalated'),
    'documents_waiting', (select count(*) from public.compliance_records where status in ('submitted', 'under_review')),
    'catering_open', (select count(*) from public.catering_inquiries where status in ('inquiry', 'review', 'quote_sent', 'negotiation'))
  );
end;
$$;

-- ---------------------------------------------------------------- grants
revoke execute on function private.notify(uuid, text, jsonb, text) from public, anon, authenticated;
revoke execute on function private.notify_kitchen(uuid, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.escalate_refund(uuid, text) from public;
revoke execute on function public.admin_resolve_refund(uuid, boolean, text) from public;
revoke execute on function public.admin_list_disputes() from public;
revoke execute on function public.admin_set_business_status(uuid, text, text) from public;
revoke execute on function public.run_automation() from public;
revoke execute on function public.admin_overview() from public;
grant execute on function public.escalate_refund(uuid, text) to authenticated, service_role;
grant execute on function public.admin_resolve_refund(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.admin_list_disputes() to authenticated, service_role;
grant execute on function public.admin_set_business_status(uuid, text, text) to authenticated, service_role;
grant execute on function public.run_automation() to authenticated, service_role;
grant execute on function public.admin_overview() to authenticated, service_role;

-- Optional, owner decision: schedule the housekeeping daily with pg_cron (Dashboard → Integrations → Cron):
--   select cron.schedule('khaikhai-automation', '15 3 * * *', $$select public.run_automation()$$);
