"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hashToken, TOKEN_PREFIX } from "@/server/mcp/protocol";

/** Personal access tokens for the MCP server. The plain token is returned ONCE; only its hash is stored. */

export type McpErrorKey = "generic" | "notConfigured" | "signInRequired" | "invalid" | "limit" | "not_found";
export interface McpTokenState {
  error: McpErrorKey | null;
  token?: string;
  done?: boolean;
  at?: number;
}

export async function createMcpTokenAction(_prev: McpTokenState, formData: FormData): Promise<McpTokenState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  if (!(await getSession())) return { error: "signInRequired" };
  const name = z.string().trim().min(1).max(60).safeParse(formData.get("name") ?? "");
  if (!name.success) return { error: "invalid" };
  const token = TOKEN_PREFIX + randomBytes(24).toString("base64url");
  const { data, error } = await supabase.rpc("create_mcp_token", { p_name: name.data, p_token_hash: hashToken(token), p_hint: token.slice(-4) });
  if (error) return { error: "generic" };
  const r = data as { ok: boolean; error?: string };
  if (!r.ok) return { error: r.error === "limit" ? "limit" : r.error === "invalid" ? "invalid" : "generic" };
  refresh();
  return { error: null, token, at: Date.now() };
}

export async function revokeMcpTokenAction(_prev: McpTokenState, formData: FormData): Promise<McpTokenState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  if (!(await getSession())) return { error: "signInRequired" };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("revoke_mcp_token", { p_id: id.data });
  if (error) return { error: "generic" };
  if (!(data as { ok: boolean }).ok) return { error: "not_found" };
  refresh();
  return { error: null, done: true, at: Date.now() };
}
