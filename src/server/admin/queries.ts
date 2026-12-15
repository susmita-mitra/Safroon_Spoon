import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Admin + notification reads. All go through the signed-in user's RLS client / permission-checked SQL. */

export type AdminOverview = Record<"users" | "kitchens_active" | "kitchens_pending" | "kitchens_suspended" | "orders_total" | "orders_7d" | "disputes_open" | "documents_waiting" | "catering_open", number>;

export async function getAdminOverview(): Promise<AdminOverview | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("admin_overview");
  if (error || !(data as { ok: boolean }).ok) return undefined;
  return data as AdminOverview;
}

export interface AdminKitchen {
  id: string;
  name: string;
  slug: string;
  kind: string;
  city: string | null;
  status: "draft" | "pending_review" | "active" | "suspended" | "closed";
  createdAt: string;
}

const STATUS_ORDER = { pending_review: 0, active: 1, suspended: 2, draft: 3, closed: 4 } as const;

export async function listKitchensForAdmin(): Promise<AdminKitchen[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("businesses")
    .select("id, name, slug, kind, city, status, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return undefined;
  return (data ?? [])
    .map((b) => ({ id: b.id, name: b.name, slug: b.slug, kind: b.kind, city: b.city, status: b.status as AdminKitchen["status"], createdAt: b.created_at }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

export interface Dispute {
  order_id: string;
  order_number: string;
  kitchen: string;
  total_minor: number;
  currency: string;
  payment_method: string;
  reason: string;
  kitchen_note: string | null;
  escalation_reason: string | null;
  escalated_at: string;
}

export async function listDisputes(): Promise<Dispute[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("admin_list_disputes");
  if (error || !(data as { ok: boolean }).ok) return undefined;
  return (data as { items: Dispute[] }).items;
}

export interface AdminUser {
  id: string;
  name: string;
  isDemo: boolean;
  createdAt: string;
  roles: string[];
}

export async function listUsersForAdmin(search: string): Promise<AdminUser[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  let q = supabase.from("profiles").select("id, display_name, is_demo, created_at").order("created_at", { ascending: false }).limit(100);
  if (search) q = q.ilike("display_name", `%${search.replace(/[%_\\]/g, "\\$&")}%`);
  const { data, error } = await q;
  if (error) return undefined;
  const ids = (data ?? []).map((p) => p.id);
  const { data: roles, error: rolesError } = ids.length ? await supabase.from("user_roles").select("user_id, role").in("user_id", ids) : { data: [], error: null };
  if (rolesError) return undefined;
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.display_name,
    isDemo: p.is_demo,
    createdAt: p.created_at,
    roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as string).sort(),
  }));
}

export interface AuditRow {
  id: number;
  occurredAt: string;
  actorType: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  outcome: string;
}

export async function listAuditLogs(action?: string): Promise<AuditRow[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  let q = supabase.from("audit_logs").select("id, occurred_at, actor_type, action, resource_type, resource_id, outcome").order("id", { ascending: false }).limit(100);
  if (action) q = q.eq("action", action);
  const { data, error } = await q;
  if (error) return undefined;
  return (data ?? []).map((a) => ({ id: a.id, occurredAt: a.occurred_at, actorType: a.actor_type, action: a.action, resourceType: a.resource_type, resourceId: a.resource_id, outcome: a.outcome }));
}

/** null = chain intact; a number = first broken row; undefined = could not check. */
export async function verifyAuditChain(): Promise<number | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("verify_audit_chain");
  if (error) return undefined;
  return data === null ? null : Number(data);
}

export interface NotificationRow {
  id: number;
  kind: "order_new" | "order_status" | "refund_requested" | "refund_status" | "kitchen_status" | "document_expiring";
  params: Record<string, string | null>;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export async function listNotifications(): Promise<NotificationRow[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("notifications").select("id, kind, params, link, read_at, created_at").order("id", { ascending: false }).limit(50);
  if (error) return undefined;
  return (data ?? []).map((n) => ({ id: n.id, kind: n.kind as NotificationRow["kind"], params: n.params as NotificationRow["params"], link: n.link, readAt: n.read_at, createdAt: n.created_at }));
}

/** Unread in-app notifications for the sidebar badge (RLS: own rows). 0 on any error. */
export const getUnreadNotificationCount = cache(async (): Promise<number> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return 0;
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return error ? 0 : (count ?? 0);
});
