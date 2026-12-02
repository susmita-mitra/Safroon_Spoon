import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/env";

describe("server env", () => {
  it("applies safe defaults when nothing is configured (app runs without AI key)", () => {
    const env = parseServerEnv({});
    expect(env.GEMINI_API_KEY).toBeUndefined();
    expect(env.SUPABASE_SECRET_KEY).toBeUndefined();
    expect(env.AI_DAILY_REQUEST_LIMIT).toBe(200);
    expect(env.AI_REQUEST_TIMEOUT_MS).toBe(20000);
  });

  it("treats empty strings as unset", () => {
    expect(parseServerEnv({ GEMINI_API_KEY: "  " }).GEMINI_API_KEY).toBeUndefined();
  });

  it("rejects invalid numeric limits", () => {
    expect(() => parseServerEnv({ AI_DAILY_REQUEST_LIMIT: "-5" })).toThrow();
  });
});
