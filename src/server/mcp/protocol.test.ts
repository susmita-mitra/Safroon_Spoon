import { describe, expect, it, vi } from "vitest";
import { bearerToken, handleMcpMessage, hashToken, MCP_TOOLS } from "./protocol";

const TOKEN = "kk_mcp_abc123";

describe("bearerToken", () => {
  it("accepts only our prefixed bearer tokens", () => {
    expect(bearerToken(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(bearerToken("Bearer something-else")).toBeNull();
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken(`Basic ${TOKEN}`)).toBeNull();
  });
});

describe("handleMcpMessage", () => {
  const call = vi.fn(async () => ({ ok: true as const, data: [{ name: "Ruma's Kitchen" }] }));

  it("initializes, lists tools and ignores notifications", async () => {
    const init = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, TOKEN, call);
    expect(init?.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} } });
    const list = await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" }, TOKEN, call);
    expect((list?.result as { tools: unknown[] }).tools).toHaveLength(MCP_TOOLS.length);
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, TOKEN, call)).toBeNull();
  });

  it("calls the database with the token HASH and wraps results as MCP content", async () => {
    const r = await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_my_kitchens", arguments: {} } }, TOKEN, call);
    expect(call).toHaveBeenCalledWith(hashToken(TOKEN), "list_my_kitchens", {});
    expect(r?.result).toMatchObject({ content: [{ type: "text" }], structuredContent: { result: [{ name: "Ruma's Kitchen" }] } });
  });

  it("refuses unknown tools without touching the database and reports tool errors as isError", async () => {
    call.mockClear();
    const r = await handleMcpMessage({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "drop_tables" } }, TOKEN, call);
    expect(r?.error?.code).toBe(-32602);
    expect(call).not.toHaveBeenCalled();
    const denied = await handleMcpMessage({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "list_kitchen_menu", arguments: { business_id: "x" } } }, TOKEN,
      async () => ({ ok: false as const, error: "forbidden" }));
    expect(denied?.result).toMatchObject({ isError: true });
    expect((await handleMcpMessage({ jsonrpc: "2.0", id: 6, method: "resources/list" }, TOKEN, call))?.error?.code).toBe(-32601);
    expect((await handleMcpMessage({ id: 7 }, TOKEN, call))?.error?.code).toBe(-32600);
  });
});
