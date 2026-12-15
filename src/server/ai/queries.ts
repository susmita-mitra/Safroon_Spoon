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
