import { describe, expect, it } from "vitest";
import { clearFiltersHref, parseDiscoverParams, toQueryString, toSearchArgs } from "@/features/marketplace/search-params";

describe("discover location params", () => {
  it("parses district + area and sends them to search_dishes", () => {
    const f = parseDiscoverParams({ district: "dhaka", area: "  Uttara " });
    expect(f).toMatchObject({ district: "dhaka", area: "Uttara" });
    expect(toSearchArgs(f)).toMatchObject({ p_district: "dhaka", p_area: "Uttara" });
    expect(toQueryString(f)).toBe("?district=dhaka&area=Uttara");
  });

  it("'all' means the whole country and sends no location", () => {
    const f = parseDiscoverParams({ district: "all", area: "Uttara" });
    const args = toSearchArgs(f);
    expect(args).not.toHaveProperty("p_district");
    expect(args).not.toHaveProperty("p_area");
    expect(toQueryString(f)).toBe("?district=all");
  });

  it("drops invalid districts and keeps location when filters are cleared", () => {
    expect(parseDiscoverParams({ district: "Dhaka; drop" }).district).toBeUndefined();
    const f = parseDiscoverParams({ district: "sylhet", cuisine: "bengali" });
    expect(clearFiltersHref(f)).toBe("/discover?district=sylhet");
  });
});
