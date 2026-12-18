import { createHash } from "node:crypto";

/**
 * Minimal MCP (Model Context Protocol) over Streamable HTTP, JSON responses only — no SSE,
 * no sessions. Kept small on purpose: initialize, ping, tools/list, tools/call. Every tool
 * is read-only and runs inside the SQL function mcp_call (0026) with the token owner's
 * own permissions. Pure module (the database call is injected) so it can be unit-tested.
 */

export const MCP_PROTOCOL_VERSION = "2025-06-18";
export const TOKEN_PREFIX = "kk_mcp_";

export const MCP_TOOLS = [
  {
    name: "list_my_kitchens",
    description: "List the kitchens you are a member of (id, name, status, your role).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_my_orders",
    description: "Your own most recent orders as a customer (order number, kitchen, status, total in minor units).",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20 } }, additionalProperties: false },
  },
  {
    name: "list_kitchen_orders",
    description: "Recent orders of one of your kitchens (no customer contact details). Needs order-fulfilment access.",
    inputSchema: {
      type: "object",
      properties: { business_id: { type: "string", format: "uuid" }, limit: { type: "integer", minimum: 1, maximum: 20 } },
      required: ["business_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_kitchen_menu",
    description: "The menu of one of your kitchens with variant prices in minor units. Needs menu access.",
    inputSchema: {
      type: "object",
      properties: { business_id: { type: "string", format: "uuid" } },
      required: ["business_id"],
      additionalProperties: false,
    },
  },
] as const;

export type McpCallResult = { ok: true; data: unknown } | { ok: false; error: string };
export type McpCall = (tokenHash: string, tool: string, args: Record<string, unknown>) => Promise<McpCallResult>;

type JsonRpcId = string | number | null;
interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: { code: number; message: string };
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Bearer token from the Authorization header, or null when missing / malformed. */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  const token = m?.[1] ?? null;
  return token && token.startsWith(TOKEN_PREFIX) && token.length <= 100 ? token : null;
}

const ERROR_TEXT: Record<string, string> = {
  unauthorized: "The access token is invalid or revoked.",
  rate_limited: "Too many calls — limit is 30 per minute per token.",
  forbidden: "You do not have access to that kitchen or tool.",
  unknown_tool: "Unknown tool.",
  invalid: "Invalid arguments.",
};

/** Handle one JSON-RPC message. Returns null for notifications (no response body). */
export async function handleMcpMessage(msg: unknown, token: string, call: McpCall): Promise<JsonRpcResponse | null> {
  const m = (msg ?? {}) as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  const id: JsonRpcId = typeof m.id === "string" || typeof m.id === "number" ? m.id : null;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request" } };
  if (m.id === undefined) return null; // notification (e.g. notifications/initialized)
  const ok = (result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });
  const params = (m.params ?? {}) as { name?: unknown; arguments?: unknown; protocolVersion?: unknown };

  switch (m.method) {
    case "initialize":
      return ok({
        protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "saffron-spoon", version: "0.1.0" },
        instructions: "Read-only access to your own Saffron Spoon kitchens, menus and orders. Money is in integer minor units with an ISO currency code.",
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: MCP_TOOLS });
    case "tools/call": {
      const name = typeof params.name === "string" ? params.name : "";
      if (!MCP_TOOLS.some((t) => t.name === name)) return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${name.slice(0, 60)}` } };
      const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? (params.arguments as Record<string, unknown>) : {};
      const r = await call(hashToken(token), name, args);
      if (!r.ok) return ok({ content: [{ type: "text", text: ERROR_TEXT[r.error] ?? "The tool failed." }], isError: true });
      return ok({ content: [{ type: "text", text: JSON.stringify(r.data) }], structuredContent: { result: r.data } });
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
  }
}
