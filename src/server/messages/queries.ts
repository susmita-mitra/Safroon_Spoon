import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Conversations + kitchen CRM reads (migration 0020). Names only — never e-mail or phone. Fail soft. */

export interface ConversationRow {
  id: string; kind: "order" | "general"; orderNumber: string | null; counterpart: string; lastMessageAt: string | null; preview: string | null; unread: number;
}
export interface ConversationDetail {
  id: string; kind: "order" | "general"; side: "customer" | "kitchen"; businessId: string; orderNumber: string | null;
  kitchenName: string; kitchenSlug: string; customerName: string;
  messages: { id: number; side: "customer" | "kitchen"; body: string; at: string }[];
}
export interface KitchenCustomer {
  customerId: string; displayName: string; ordersCount: number; completedCount: number; completedTotalMinor: number; currency: string;
  firstOrderAt: string; lastOrderAt: string; conversationId: string | null;
}

/** Unread message counts for the nav (0 when signed out or unavailable). Cached per request. */
export const getUnreadCounts = cache(async (): Promise<{ customer: number; kitchen: number }> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { customer: 0, kitchen: 0 };
  const { data, error } = await supabase.rpc("my_unread_messages");
  if (error || !data) return { customer: 0, kitchen: 0 };
  const r = data as { customer?: number; kitchen?: number };
  return { customer: Number(r.customer ?? 0), kitchen: Number(r.kitchen ?? 0) };
});

/** businessId null → my conversations as a customer; else that kitchen's. */
export async function listConversations(businessId: string | null): Promise<ConversationRow[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("list_conversations", { p_business_id: businessId });
  if (error) {
    console.error(`[messages] list failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  return ((data ?? []) as { id: string; kind: "order" | "general"; order_number: string | null; counterpart: string; last_message_at: string | null; preview: string | null; unread: number }[]).map((c) => ({
    id: c.id, kind: c.kind, orderNumber: c.order_number, counterpart: c.counterpart, lastMessageAt: c.last_message_at, preview: c.preview, unread: Number(c.unread),
  }));
}

export async function getConversation(id: string): Promise<ConversationDetail | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("conversation_detail", { p_conversation_id: id });
  if (error) return undefined;
  const r = data as Record<string, unknown> | null;
  if (!r?.ok) return null;
  return {
    id: String(r.id), kind: r.kind as "order" | "general", side: r.side as "customer" | "kitchen", businessId: String(r.business_id),
    orderNumber: (r.order_number as string | null) ?? null, kitchenName: String(r.kitchen_name ?? ""), kitchenSlug: String(r.kitchen_slug ?? ""),
    customerName: String(r.customer_name ?? ""),
    messages: ((r.messages ?? []) as { id: number; side: "customer" | "kitchen"; body: string; at: string }[]).map((m) => ({ id: Number(m.id), side: m.side, body: m.body, at: m.at })),
  };
}

export async function listKitchenCustomers(businessId: string): Promise<KitchenCustomer[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("kitchen_customers", { p_business_id: businessId });
  if (error) return undefined;
  return ((data ?? []) as Record<string, unknown>[]).map((c) => ({
    customerId: String(c.customer_id), displayName: String(c.display_name), ordersCount: Number(c.orders_count), completedCount: Number(c.completed_count),
    completedTotalMinor: Number(c.completed_total_minor), currency: String(c.currency ?? "BDT").trim(), firstOrderAt: String(c.first_order_at),
    lastOrderAt: String(c.last_order_at), conversationId: (c.conversation_id as string | null) ?? null,
  }));
}

/** Public: an active kitchen's id + name by slug (for "ask the kitchen"). */
export async function getKitchenForInquiry(slug: string): Promise<{ id: string; name: string } | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("businesses").select("id, name").eq("slug", slug).eq("status", "active").maybeSingle();
  if (error) return undefined;
  return data ? { id: data.id, name: data.name } : null;
}
