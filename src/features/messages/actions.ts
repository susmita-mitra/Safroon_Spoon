"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Messaging actions: authenticate → Zod → RLS client calling the SQL functions of
 * migration 0020, which decide the caller's side (customer / kitchen) themselves and
 * enforce membership and rate limits. Message text is stored and shown as plain text.
 */

export type MessageErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "rate_limited" | "own_kitchen";
export interface MessageFormState { error: MessageErrorKey | null; done?: boolean; at?: number }

const KNOWN: readonly MessageErrorKey[] = ["forbidden", "invalid", "not_found", "rate_limited", "own_kitchen"];
const toError = (e: unknown): MessageErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as MessageErrorKey) : "generic");
type Result = { ok?: boolean; error?: string; id?: string } | null;

async function call(fn: string, args: Record<string, unknown>, needsOne: ("orders.view_own" | "customers.view_own")[]): Promise<{ state: MessageFormState; data?: Result }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { state: { error: "notConfigured" } };
  const session = await getSession();
  if (!session) return { state: { error: "signInRequired" } };
  if (!needsOne.some((p) => can(session.roles, p))) return { state: { error: "forbidden" } };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[messages] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { state: { error: "generic" } };
  }
  const r = data as Result;
  if (!r?.ok) return { state: { error: toError(r?.error) }, data: r };
  return { state: { error: null, done: true, at: Date.now() }, data: r };
}

const id = z.uuid();
const body = z.string().trim().min(1).max(2000);

export async function openOrderConversationAction(_prev: MessageFormState, fd: FormData): Promise<MessageFormState> {
  const p = id.safeParse(fd.get("orderId"));
  if (!p.success) return { error: "invalid" };
  const { state, data } = await call("open_order_conversation", { p_order_id: p.data }, ["orders.view_own", "customers.view_own"]);
  if (!state.done || !data?.id) return state;
  redirect(`/app/messages/${data.id}`);
}

export async function startGeneralConversationAction(_prev: MessageFormState, fd: FormData): Promise<MessageFormState> {
  const p = z.object({ businessId: id, body }).safeParse({ businessId: fd.get("businessId"), body: fd.get("body") });
  if (!p.success) return { error: "invalid" };
  const { state, data } = await call("start_general_conversation", { p_business_id: p.data.businessId, p_body: p.data.body }, ["orders.view_own"]);
  if (!state.done || !data?.id) return state;
  redirect(`/app/messages/${data.id}`);
}

export async function sendMessageAction(_prev: MessageFormState, fd: FormData): Promise<MessageFormState> {
  const p = z.object({ conversationId: id, body }).safeParse({ conversationId: fd.get("conversationId"), body: fd.get("body") });
  if (!p.success) return { error: "invalid" };
  const { state } = await call("send_message", { p_conversation_id: p.data.conversationId, p_body: p.data.body }, ["orders.view_own", "customers.view_own"]);
  if (state.done) refresh();
  return state;
}

/** Called once when a thread is opened (from a client effect, not during render). */
export async function markReadAction(conversationId: string): Promise<void> {
  if (!id.safeParse(conversationId).success) return;
  const { state } = await call("mark_conversation_read", { p_conversation_id: conversationId }, ["orders.view_own", "customers.view_own"]);
  if (state.done) refresh();
}
