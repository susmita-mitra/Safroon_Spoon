import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => null }));
const { minorToMajorString, parseRange, toCsv } = await import("@/server/admin/analytics");

describe("admin analytics helpers", () => {
  it("formats minor units with integer maths", () => {
    expect(minorToMajorString(123450, 2)).toBe("1234.50");
    expect(minorToMajorString(5, 2)).toBe("0.05");
    expect(minorToMajorString(-1999, 2)).toBe("-19.99");
    expect(minorToMajorString(1500, 0)).toBe("1500");
    expect(minorToMajorString(1234, 3)).toBe("1.234");
  });

  it("only accepts the offered ranges", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("1000")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
  });

  it("writes RFC 4180 CSV and neutralises formula-looking text", () => {
    expect(toCsv(["a", "b"], [["x,y", 1], ['say "hi"', 2], ["=1+1", 3]])).toBe('a,b\r\n"x,y",1\r\n"say ""hi""",2\r\n\'=1+1,3\r\n');
  });
});
