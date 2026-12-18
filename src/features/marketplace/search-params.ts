import { z } from "zod";
import { DEFAULT_REGION } from "@/config/regions";
import { fromMajor, minorUnitDigits, toCurrencyCode } from "@/lib/money";

/**
 * /discover URL state. URL params are untrusted input: every value is
 * validated, unknown/invalid values are DROPPED (never echoed or thrown), and
 * the result maps 1:1 onto public.search_dishes arguments.
 */

export const SORTS = ["relevance", "price_asc", "price_desc", "newest", "name"] as const;
export const AVAILABILITY = ["today", "orderable"] as const;
export const FULFILMENT = ["pickup", "delivery"] as const;
export const PREP_LIMITS = [30, 60, 120, 240] as const;
export const PAGE_SIZE = 24;

const key = z.string().regex(/^[a-z0-9]+([_-][a-z0-9]+)*$/).max(40);
const category = z.string().trim().min(1).max(60);

export interface DiscoverFilters {
  q?: string;
  cuisine: string[];
  category: string[];
  diet: string[];
  noAllergen: string[];
  avail?: (typeof AVAILABILITY)[number];
  fulfil?: (typeof FULFILMENT)[number];
  prep?: (typeof PREP_LIMITS)[number];
  currency?: string;
  /** Major-unit strings as typed by the user (kept for redisplay). */
  min?: string;
  max?: string;
  sort: (typeof SORTS)[number];
  page: number;
  /** Location (not counted as a filter): a BD district key, or "all" for the whole country. */
  district?: string;
  /** Free-text area inside the district (e.g. Uttara); same-area kitchens list first. */
  area?: string;
}

type Raw = Record<string, string | string[] | undefined>;

const many = (raw: Raw, name: string): string[] => {
  const v = raw[name];
  return (Array.isArray(v) ? v : v === undefined ? [] : [v]).slice(0, 20);
};
const one = (raw: Raw, name: string): string | undefined => many(raw, name)[0];
const uniqValid = <T>(values: string[], schema: z.ZodType<T>) =>
  Array.from(new Set(values.flatMap((v) => (schema.safeParse(v).success ? [v] : []))));

function validCurrency(v: string | undefined): string | undefined {
  if (!v) return undefined;
  try {
    return toCurrencyCode(v);
  } catch {
    return undefined;
  }
}

function validAmount(v: string | undefined, currency: string): string | undefined {
  if (!v || !/^\d{1,9}(\.\d{1,2})?$/.test(v.trim())) return undefined;
  try {
    fromMajor(v.trim(), currency);
    return v.trim();
  } catch {
    return undefined;
  }
}

/** Homepage "craving" deep links → real filters (unknown cravings are ignored). */
const CRAVINGS: Record<string, Partial<Pick<DiscoverFilters, "avail" | "diet">>> = {
  vegetarian: { diet: ["vegetarian"] },
  today: { avail: "today" },
  festive: { avail: "orderable" },
};

export function parseDiscoverParams(raw: Raw): DiscoverFilters {
  const q = one(raw, "q")?.trim().slice(0, 100) || undefined;
  const craving = CRAVINGS[one(raw, "craving") ?? ""] ?? {};
  const avail = z.enum(AVAILABILITY).safeParse(one(raw, "avail")).data ?? craving.avail;
  const prepRaw = Number(one(raw, "prep"));
  const prep = (PREP_LIMITS as readonly number[]).includes(prepRaw) ? (prepRaw as DiscoverFilters["prep"]) : undefined;

  const minRaw = one(raw, "min");
  const maxRaw = one(raw, "max");
  // A price bound needs a currency; default to the region currency rather than
  // ever comparing prices across currencies.
  const currency = validCurrency(one(raw, "currency")) ?? (minRaw || maxRaw ? DEFAULT_REGION.defaultCurrency : undefined);
  let min = currency ? validAmount(minRaw, currency) : undefined;
  let max = currency ? validAmount(maxRaw, currency) : undefined;
  if (min && max && Number(min) > Number(max)) [min, max] = [max, min];

  const pageRaw = Number.parseInt(one(raw, "page") ?? "1", 10);
  return {
    q,
    cuisine: uniqValid(many(raw, "cuisine"), key),
    category: uniqValid(many(raw, "category"), category),
    diet: uniqValid([...many(raw, "diet"), ...(craving.diet ?? [])], key),
    noAllergen: uniqValid(many(raw, "noallergen"), key),
    avail,
    fulfil: z.enum(FULFILMENT).safeParse(one(raw, "fulfil")).data,
    prep,
    currency,
    min,
    max,
    sort: z.enum(SORTS).safeParse(one(raw, "sort")).data ?? "relevance",
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, 200) : 1,
    district: key.safeParse(one(raw, "district")).data,
    area: one(raw, "area")?.trim().slice(0, 60) || undefined,
  };
}

/** Count of user-applied filters (excludes query, sort, page). */
export function activeFilterCount(f: DiscoverFilters): number {
  return (
    f.cuisine.length + f.category.length + f.diet.length + f.noAllergen.length +
    (f.avail ? 1 : 0) + (f.fulfil ? 1 : 0) + (f.prep ? 1 : 0) + (f.min ? 1 : 0) + (f.max ? 1 : 0) +
    (f.currency && !f.min && !f.max ? 1 : 0)
  );
}

export const hasAnyCriteria = (f: DiscoverFilters) => Boolean(f.q) || activeFilterCount(f) > 0;

/** Arguments for public.search_dishes (named, snake_case, p_-prefixed). */
export function toSearchArgs(f: DiscoverFilters, pageSize = PAGE_SIZE) {
  const toMinor = (v?: string) =>
    v && f.currency ? fromMajor(v, f.currency).amountMinor : undefined;
  return {
    p_query: f.q ?? null,
    p_cuisines: f.cuisine.length ? f.cuisine : null,
    p_categories: f.category.length ? f.category : null,
    p_dietary: f.diet.length ? f.diet : null,
    p_exclude_allergens: f.noAllergen.length ? f.noAllergen : null,
    p_currency: f.currency ?? null,
    p_min_price: toMinor(f.min) ?? null,
    p_max_price: toMinor(f.max) ?? null,
    p_availability: f.avail ?? null,
    p_fulfilment: f.fulfil ?? null,
    p_max_prep: f.prep ?? null,
    p_sort: f.sort,
    p_limit: pageSize,
    p_offset: (f.page - 1) * pageSize,
    // Sent only when set, so the call also works before migration 0031 is applied.
    ...(f.district && f.district !== "all" ? { p_district: f.district, ...(f.area ? { p_area: f.area } : {}) } : {}),
  };
}

/** Serialise filters back to a query string (stable order, defaults omitted). */
export function toQueryString(f: DiscoverFilters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const v of f.cuisine) p.append("cuisine", v);
  for (const v of f.category) p.append("category", v);
  for (const v of f.diet) p.append("diet", v);
  for (const v of f.noAllergen) p.append("noallergen", v);
  if (f.avail) p.set("avail", f.avail);
  if (f.fulfil) p.set("fulfil", f.fulfil);
  if (f.prep) p.set("prep", String(f.prep));
  if (f.currency) p.set("currency", f.currency);
  if (f.min) p.set("min", f.min);
  if (f.max) p.set("max", f.max);
  if (f.sort !== "relevance") p.set("sort", f.sort);
  if (f.page > 1) p.set("page", String(f.page));
  if (f.district) p.set("district", f.district);
  if (f.district && f.district !== "all" && f.area) p.set("area", f.area);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export type RemovableFilter =
  | { kind: "q" }
  | { kind: "cuisine" | "category" | "diet" | "noAllergen"; value: string }
  | { kind: "avail" | "fulfil" | "prep" | "price" | "currency" };

/** Href for the same search with one filter removed (always resets to page 1). */
export function withoutFilter(f: DiscoverFilters, r: RemovableFilter): string {
  const next: DiscoverFilters = { ...f, page: 1 };
  switch (r.kind) {
    case "q": next.q = undefined; break;
    case "cuisine": case "category": case "diet": case "noAllergen":
      next[r.kind] = f[r.kind].filter((v) => v !== r.value); break;
    case "avail": next.avail = undefined; break;
    case "fulfil": next.fulfil = undefined; break;
    case "prep": next.prep = undefined; break;
    case "price": next.min = undefined; next.max = undefined; break;
    case "currency": next.currency = undefined; next.min = undefined; next.max = undefined; break;
  }
  return `/discover${toQueryString(next)}`;
}

/** Href keeping only the text query (the "clear filters" action). */
export const clearFiltersHref = (f: DiscoverFilters) =>
  `/discover${toQueryString({ ...emptyFilters(), q: f.q, sort: f.sort, district: f.district, area: f.area })}`;

export const pageHref = (f: DiscoverFilters, page: number) => `/discover${toQueryString({ ...f, page })}`;

export function emptyFilters(): DiscoverFilters {
  return { cuisine: [], category: [], diet: [], noAllergen: [], sort: "relevance", page: 1 };
}

/** Step attribute for price inputs in the chosen currency (e.g. 0.01, or 1 for JPY). */
export const priceStep = (currency: string) => {
  const d = minorUnitDigits(toCurrencyCode(currency));
  return d === 0 ? "1" : (1 / 10 ** d).toFixed(d);
};
