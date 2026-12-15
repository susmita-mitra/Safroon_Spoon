import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AgentId, Citation } from "@/ai/types";

/** The caller's own assistant chats and today's usage (RLS: own rows only). Fail soft. */

export interface AiConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}
export interface AiMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  agent: AgentId | null;
  provider: "gemini" | "deterministic" | null;
  citations: Citation[];
  createdAt: string;
}

export async function listAiConversations(): Promise<AiConversationSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("ai_conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(50);
  if (error) return null;
  return (data ?? []).map((c) => ({ id: c.id, title: c.title, updatedAt: c.updated_at }));
}

/** null = not found (or not the caller's); undefined = unavailable. */
export async function getAiConversation(id: string): Promise<{ id: string; title: string; messages: AiMessage[] } | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const [conv, msgs] = await Promise.all([
    supabase.from("ai_conversations").select("id, title").eq("id", id).maybeSingle(),
    supabase.from("ai_messages").select("id, role, content, agent, provider, citations, created_at").eq("conversation_id", id).order("id").limit(200),
  ]);
  if (conv.error || msgs.error) return undefined;
  if (!conv.data) return null;
  return {
    id: conv.data.id,
    title: conv.data.title,
    messages: (msgs.data ?? []).map((m) => ({
      id: Number(m.id),
      role: m.role as AiMessage["role"],
      content: m.content,
      agent: (m.agent as AgentId | null) ?? null,
      provider: (m.provider as AiMessage["provider"]) ?? null,
      citations: Array.isArray(m.citations)
        ? (m.citations as Citation[]).filter((c) => typeof c?.href === "string" && c.href.startsWith("/") && !c.href.startsWith("//"))
        : [],
      createdAt: m.created_at,
    })),
  };
}

export async function getAiUsageToday(userId: string): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const { data, error } = await supabase.from("ai_usage_counters").select("requests").eq("user_id", userId).eq("day", day).maybeSingle();
  if (error) return null;
  return data ? Number(data.requests) : 0;
}

export interface AiConsent {
  /** null = the user has not been asked yet (Gemini stays off). */
  useGemini: boolean | null;
  useMemory: boolean;
}

export async function getAiConsent(userId: string): Promise<AiConsent | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("ai_consents").select("use_gemini, use_memory").eq("user_id", userId).maybeSingle();
  if (error) return null;
  return { useGemini: data ? (data.use_gemini as boolean | null) : null, useMemory: Boolean(data?.use_memory) };
}

export async function listAiMemory(): Promise<{ id: number; content: string; createdAt: string }[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("ai_memory_items").select("id, content, created_at").order("id").limit(20);
  if (error) return null;
  return (data ?? []).map((m) => ({ id: Number(m.id), content: m.content, createdAt: m.created_at }));
}

export interface KnowledgeEntry {
  id: string;
  kind: "faq" | "policy" | "delivery" | "catering" | "allergens" | "other";
  title: string;
  body: string;
  isPublic: boolean;
  updatedAt: string;
}

/** A kitchen's knowledge entries (members see all, RLS). undefined = unavailable. */
export async function listBusinessKnowledge(businessId: string): Promise<KnowledgeEntry[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("business_knowledge")
    .select("id, kind, title, body, is_public, updated_at")
    .eq("business_id", businessId)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return undefined;
  return (data ?? []).map((k) => ({ id: k.id, kind: k.kind as KnowledgeEntry["kind"], title: k.title, body: k.body, isPublic: k.is_public, updatedAt: k.updated_at }));
}
