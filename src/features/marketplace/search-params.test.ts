import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  clearFiltersHref,
  hasAnyCriteria,
  pageHref,
  parseDiscoverParams,
  toQueryString,
  toSearchArgs,
  withoutFilter,
} from "./search-params";

describe("parseDiscoverParams", () => {
  it("parses a full, valid query", () => {
    const f = parseDiscoverParams({
      q: "  biryani ",
      cuisine: ["bengali", "south-asian"],
      category: "Mains",
      diet: ["vegetarian", "vegetarian"],
      noallergen: "milk",
      avail: "today",
      fulfil: "pickup",
      prep: "60",
      currency: "bdt",
      min: "100",
      max: "450.50",
      sort: "price_asc",
      page: "2",
    });
    expect(f).toMatchObject({
      q: "biryani",
      cuisine: ["bengali", "south-asian"],
      category: ["Mains"],
      diet: ["vegetarian"],
      noAllergen: ["milk"],
      avail: "today",
      fulfil: "pickup",
      prep: 60,
      currency: "BDT",
      min: "100",
      max: "450.50",
      sort: "price_asc",
      page: 2,
    });
  });

  it("drops invalid and malicious values instead of throwing", () => {
    const f = parseDiscoverParams({
      cuisine: ["bengali", "<script>", "x".repeat(80), "a b"],
      avail: "sometime",
      fulfil: "teleport",
      prep: "17",
      currency: "XXXX",
      min: "-5",
      max: "1e9",
      sort: "drop table",
      page: "-3",
    });
    expect(f.cuisine).toEqual(["bengali"]);
    expect(f.avail).toBeUndefined();
    expect(f.fulfil).toBeUndefined();
    expect(f.prep).toBeUndefined();
    expect(f.min).toBeUndefined();
    expect(f.max).toBeUndefined();
    expect(f.sort).toBe("relevance");
    expect(f.page).toBe(1);
  });

  it("never compares prices across currencies: bounds default to the region currency", () => {
    const f = parseDiscoverParams({ min: "200" });
    expect(f.currency).toBe("BDT");
    expect(toSearchArgs(f).p_min_price).toBe(20000);
  });

  it("swaps an inverted price range and converts to minor units exactly", () => {
    const f = parseDiscoverParams({ currency: "GBP", min: "30", max: "8.5" });
    expect([f.min, f.max]).toEqual(["8.5", "30"]);
    const args = toSearchArgs(f);
    expect([args.p_min_price, args.p_max_price]).toEqual([850, 3000]);
  });

  it("maps homepage craving links to real filters", () => {
    expect(parseDiscoverParams({ craving: "vegetarian" }).diet).toEqual(["vegetarian"]);
    expect(parseDiscoverParams({ craving: "today" }).avail).toBe("today");
    expect(parseDiscoverParams({ craving: "festive" }).avail).toBe("orderable");
    expect(hasAnyCriteria(parseDiscoverParams({ craving: "comfort" }))).toBe(false);
  });

  it("caps page and query length", () => {
    expect(parseDiscoverParams({ page: "99999" }).page).toBe(200);
    expect(parseDiscoverParams({ q: "a".repeat(500) }).q).toHaveLength(100);
  });
});

describe("search args & links", () => {
  const f = parseDiscoverParams({ q: "dal", cuisine: ["bengali", "african"], diet: "vegan", avail: "today", currency: "BDT", min: "50", page: "3" });

  it("maps to search_dishes arguments with pagination offset", () => {
    expect(toSearchArgs(f)).toMatchObject({
      p_query: "dal",
      p_cuisines: ["bengali", "african"],
      p_dietary: ["vegan"],
      p_availability: "today",
      p_currency: "BDT",
      p_min_price: 5000,
      p_max_price: null,
      p_limit: 24,
      p_offset: 48,
    });
    expect(toSearchArgs(parseDiscoverParams({})).p_cuisines).toBeNull();
  });

  it("round-trips through the query string", () => {
    expect(parseDiscoverParams(Object.fromEntries(groupParams(toQueryString(f))))).toEqual(f);
  });

  it("removes a single filter value and resets to page 1", () => {
    const href = withoutFilter(f, { kind: "cuisine", value: "african" });
    expect(href).toBe("/discover?q=dal&cuisine=bengali&diet=vegan&avail=today&currency=BDT&min=50");
    expect(withoutFilter(f, { kind: "price" })).not.toContain("min=");
    expect(withoutFilter(f, { kind: "q" })).not.toContain("q=");
  });

  it("clear keeps only the text query; pages link correctly", () => {
    expect(clearFiltersHref(f)).toBe("/discover?q=dal");
    expect(pageHref(f, 1)).not.toContain("page=");
    expect(pageHref(f, 4)).toContain("page=4");
  });

  it("counts active filters (not query/sort/page)", () => {
    expect(activeFilterCount(f)).toBe(5); // 2 cuisines + vegan + today + min
    expect(activeFilterCount(parseDiscoverParams({ q: "x", sort: "newest" }))).toBe(0);
  });
});

/** URLSearchParams → Raw record (repeated keys become arrays). */
function groupParams(qs: string) {
  const out = new Map<string, string | string[]>();
  for (const [k, v] of new URLSearchParams(qs)) {
    const prev = out.get(k);
    out.set(k, prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v]);
  }
  return out;
}
