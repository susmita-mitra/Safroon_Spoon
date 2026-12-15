import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface McpTokenRow {
  id: string;
  name: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** The caller's own tokens (RLS: own rows). Never includes the hash. undefined = unavailable. */
export async function listMcpTokens(): Promise<McpTokenRow[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("mcp_tokens")
    .select("id, name, token_hint, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return undefined;
  return (data ?? []).map((r) => ({ id: r.id, name: r.name, hint: r.token_hint, createdAt: r.created_at, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at }));
}

/** The caller's last 20 tool calls across their tokens (RLS). */
export async function listMcpCalls(): Promise<{ tool: string; ok: boolean; createdAt: string }[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("mcp_calls").select("tool, ok, created_at").order("id", { ascending: false }).limit(20);
  if (error) return undefined;
  return (data ?? []).map((c) => ({ tool: c.tool, ok: c.ok, createdAt: c.created_at }));
}
