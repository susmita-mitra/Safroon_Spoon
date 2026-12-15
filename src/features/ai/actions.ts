"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { AGENT_IDS } from "@/ai/types";
import { can } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { askAssistant, buildAiContext } from "@/server/ai/assistant";

/**
 * Assistant actions: authenticate → Zod → verified context (membership from RLS) →
 * orchestrator (which checks every agent/tool permission again) → recorded through
 * the ownership-checked 0022 functions. The assistant reads and drafts only.
 */

export type AiErrorKey = "generic" | "notConfigured" | "signInRequired" | "invalid" | "quota" | "quota_global" | "denied" | "not_found";
export interface AiFormState {
  error: AiErrorKey | null;
  at?: number;
}

const askSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  agent: z.enum(["auto", ...AGENT_IDS]).default("auto"),
  conversationId: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
  kitchenId: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
});

export async function askAssistantAction(_prev: AiFormState, formData: FormData): Promise<AiFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const parsed = askSchema.safeParse({
    message: formData.get("message") ?? "",
    agent: formData.get("agent") || "auto",
    conversationId: formData.get("conversationId") ?? "",
    kitchenId: formData.get("kitchenId") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const ctx = await buildAiContext(session, locale, parsed.data.kitchenId);
  let result;
  try {
    result = await askAssistant(ctx, { message: parsed.data.message, choice: parsed.data.agent, conversationId: parsed.data.conversationId });
  } catch (e) {
    console.error(`[ai] ask failed: ${e instanceof Error ? e.name : "error"}`);
    return { error: "generic" };
  }
  if (!result.ok) return { error: result.error };
  if (!parsed.data.conversationId) redirect(`/app/ai-assistant/${result.conversationId}`);
  refresh();
  return { error: null, at: Date.now() };
}

export async function deleteAiConversationAction(_prev: AiFormState, formData: FormData): Promise<AiFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const id = z.uuid().safeParse(formData.get("conversationId"));
  if (!id.success) return { error: "invalid" };
  const { error } = await supabase.from("ai_conversations").delete().eq("id", id.data).eq("user_id", session.userId);
  if (error) return { error: "generic" };
  redirect("/app/ai-assistant");
}

// ---------------------------------------------------------------- consent + memory (0023)

export type AiSettingsErrorKey = AiErrorKey | "no_consent" | "limit" | "forbidden";
export interface AiSettingsState {
  error: AiSettingsErrorKey | null;
  done?: boolean;
  at?: number;
}

async function rpcAs(fn: string, args: Record<string, unknown>): Promise<AiSettingsState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[ai] ${fn} failed: ${error.code ?? "?"}`);
    return { error: "generic" };
  }
  const r = data as { ok: boolean; error?: string };
  if (!r.ok) {
    const e = r.error ?? "generic";
    return { error: (["no_consent", "limit", "invalid", "forbidden", "not_found"].includes(e) ? e : "generic") as AiSettingsErrorKey };
  }
  refresh();
  return { error: null, done: true, at: Date.now() };
}

const choice = z.enum(["yes", "no", ""]).transform((v) => (v === "" ? null : v === "yes"));

/** Opt in / out of Gemini and of memory. Empty = leave unchanged. Memory off deletes stored memory (SQL). */
export async function setAiConsentAction(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  const parsed = z.object({ gemini: choice, memory: choice }).safeParse({ gemini: formData.get("gemini") ?? "", memory: formData.get("memory") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  return rpcAs("set_ai_consent", { p_use_gemini: parsed.data.gemini, p_use_memory: parsed.data.memory });
}

export async function addAiMemoryAction(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  const parsed = z.string().trim().min(1).max(200).safeParse(formData.get("content") ?? "");
  if (!parsed.success) return { error: "invalid" };
  return rpcAs("add_ai_memory", { p_content: parsed.data });
}

export async function deleteAiMemoryAction(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid" };
  const { error } = await supabase.from("ai_memory_items").delete().eq("id", id.data).eq("user_id", session.userId);
  if (error) return { error: "generic" };
  refresh();
  return { error: null, done: true, at: Date.now() };
}

// ---------------------------------------------------------------- kitchen knowledge (0023)

const knowledgeSchema = z.object({
  businessId: z.uuid(),
  id: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
  kind: z.enum(["faq", "policy", "delivery", "catering", "allergens", "other"]),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
  isPublic: z.enum(["yes", "no"]).transform((v) => v === "yes"),
});

export async function saveKnowledgeAction(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, "business.manage_own")) return { error: "forbidden" };
  const parsed = knowledgeSchema.safeParse(Object.fromEntries(["businessId", "id", "kind", "title", "body", "isPublic"].map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) return { error: "invalid" };
  const d = parsed.data;
  return rpcAs("save_business_knowledge", { p_business_id: d.businessId, p_id: d.id, p_kind: d.kind, p_title: d.title, p_body: d.body, p_is_public: d.isPublic });
}

export async function deleteKnowledgeAction(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, "business.manage_own")) return { error: "forbidden" };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid" };
  return rpcAs("delete_business_knowledge", { p_id: id.data });
}

// ---------------------------------------------------------------- approvals (0024)

export type ApprovalErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "already_decided" | "expired" | "stale";
export interface ApprovalState {
  error: ApprovalErrorKey | null;
  done?: "approved" | "rejected";
  at?: number;
}

const decideSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).default(""),
});

/** A human decision on an AI-prepared price change. Approve = the audited apply_pricing_suggestion. */
export async function decideApprovalAction(_prev: ApprovalState, formData: FormData): Promise<ApprovalState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, "pricing.use") || !can(session.roles, "menu.manage_own")) return { error: "forbidden" };
  const parsed = decideSchema.safeParse({ id: formData.get("id"), decision: formData.get("decision"), note: formData.get("note") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("decide_ai_approval", { p_id: parsed.data.id, p_approve: parsed.data.decision === "approve", p_note: parsed.data.note || null });
  if (error) {
    console.error(`[ai] decide failed: ${error.code ?? "?"}`);
    return { error: "generic" };
  }
  const r = data as { ok: boolean; error?: string; status?: "approved" | "rejected" };
  refresh();
  if (!r.ok) {
    const known: ApprovalErrorKey[] = ["not_found", "already_decided", "expired", "stale", "invalid", "forbidden"];
    return { error: known.includes(r.error as ApprovalErrorKey) ? (r.error as ApprovalErrorKey) : "generic", at: Date.now() };
  }
  return { error: null, done: r.status, at: Date.now() };
}
