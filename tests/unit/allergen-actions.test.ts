import { beforeEach, describe, expect, it, vi } from "vitest";

const env = { GEMINI_API_KEY: "" as string | undefined, GEMINI_MODEL: "m", AI_DAILY_REQUEST_LIMIT: 5, AI_GLOBAL_DAILY_LIMIT: 10, AI_REQUEST_TIMEOUT_MS: 1000 };
let consent: { useGemini: boolean | null; useMemory: boolean } | null = null;
let geminiJson: unknown = { allergens: [] };
let quotaOk = true;
const generateJson = vi.fn(async () => ({ json: geminiJson, inputTokens: 1, outputTokens: 1 }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env.server", () => ({ serverEnv: env }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ userId: "u1", email: null, roles: ["home_chef"], profile: null }) }));
vi.mock("@/lib/auth/roles", () => ({ can: () => true }));
vi.mock("@/server/ai/queries", () => ({ getAiConsent: async () => consent }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: async () => ({ data: { ok: quotaOk }, error: null }) }) }));
vi.mock("@/ai/providers/gemini", () => ({ createGeminiProvider: () => ({ name: "gemini", model: "m", generateJson }) }));

const { suggestAllergensAction } = await import("@/features/menu/allergen-actions");
const dish = (over: Record<string, unknown> = {}) => ({ name: "Shorshe ilish", nameBn: "", description: "", descriptionBn: "", ingredients: "", already: [], ...over });

beforeEach(() => {
  env.GEMINI_API_KEY = "";
  consent = null;
  geminiJson = { allergens: [] };
  quotaOk = true;
  generateJson.mockClear();
});

describe("suggestAllergensAction", () => {
  it("uses the word check only when no key is set", async () => {
    const r = await suggestAllergensAction(dish());
    expect(r).toMatchObject({ ok: true, ai: "no_key" });
    expect(r.hints.map((h) => h.key).sort()).toEqual(["fish", "mustard"]);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("does not call Gemini unless the user opted in", async () => {
    env.GEMINI_API_KEY = "k";
    consent = { useGemini: null, useMemory: false };
    expect((await suggestAllergensAction(dish())).ai).toBe("no_consent");
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("adds Gemini's extra allergens without duplicates", async () => {
    env.GEMINI_API_KEY = "k";
    consent = { useGemini: true, useMemory: false };
    geminiJson = { allergens: [{ key: "fish", reason: "hilsa" }, { key: "milk", reason: "often finished with cream" }] };
    const r = await suggestAllergensAction(dish());
    expect(r.ai).toBe("used");
    expect(r.hints.filter((h) => h.source === "ai")).toEqual([{ key: "milk", because: "often finished with cream", source: "ai" }]);
  });

  it("ignores invalid model output and respects the quota", async () => {
    env.GEMINI_API_KEY = "k";
    consent = { useGemini: true, useMemory: false };
    geminiJson = { allergens: [{ key: "pork", reason: "x" }] };
    expect((await suggestAllergensAction(dish())).ai).toBe("failed");
    quotaOk = false;
    expect((await suggestAllergensAction(dish())).ai).toBe("quota");
  });

  it("rejects bad input", async () => {
    expect((await suggestAllergensAction({ name: "x".repeat(500) })).ok).toBe(false);
  });
});
