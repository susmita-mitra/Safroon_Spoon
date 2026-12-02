import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeNextPath("/app/orders?tab=open#x")).toBe("/app/orders?tab=open#x");
    expect(safeNextPath("/onboarding")).toBe("/onboarding");
  });
  it.each([
    "https://evil.example/app",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "app",
    "/\u0000x",
    "",
    null,
    42,
  ])("rejects %s", (v) => {
    expect(safeNextPath(v)).toBe("/app");
  });
});
