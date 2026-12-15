import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { bearerToken, handleMcpMessage, type McpCallResult } from "@/server/mcp/protocol";

/**
 * POST /api/mcp — MCP server (Streamable HTTP, JSON responses). Auth: a personal access
 * token from /app/ai-assistant/connect as "Authorization: Bearer kk_mcp_…". The database
 * call uses the PUBLIC key only; mcp_call (0026) checks the token, the user's permissions
 * and memberships, rate-limits and logs. No admin client here (rule 2).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const token = bearerToken(request.headers.get("authorization"));
  if (!token) return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Missing or malformed bearer token" } }, 401);
  if (!isSupabaseConfigured) return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Service not configured" } }, 503);
  const text = await request.text();
  if (text.length > 64_000) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  let msg: unknown;
  try {
    msg = JSON.parse(text);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  if (Array.isArray(msg)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batches are not supported" } }, 400);

  const supabase = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const response = await handleMcpMessage(msg, token, async (tokenHash, tool, args): Promise<McpCallResult> => {
    const { data, error } = await supabase.rpc("mcp_call", { p_token_hash: tokenHash, p_tool: tool, p_args: args });
    if (error) {
      console.error(`[mcp] call failed: ${error.code ?? "?"}`);
      return { ok: false, error: "failed" };
    }
    return data as McpCallResult;
  });
  if (!response) return new Response(null, { status: 202 });
  return json(response);
}

export function GET() {
  return new Response("Method not allowed — this MCP server answers POST with JSON (no SSE stream).", { status: 405, headers: { Allow: "POST" } });
}
