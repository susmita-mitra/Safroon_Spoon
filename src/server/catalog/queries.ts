import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toSearchArgs, type DiscoverFilters } from "@/features/marketplace/search-params";
import { toAvailability, type Availability, type HoursRow } from "@/features/marketplace/format";

/**
 * Public catalogue reads. Rules:
 *  - Always the RLS-scoped server client (never the service-role client).
 *  - Explicit PUBLIC column lists (never `*`): owner ids, capacity limits and
 *    stock counts are not selectable here (and anon lacks column grants anyway).
 *  - Public pages additionally require status = 'active' / published, so a
 *    signed-in owner never sees their own drafts rendered as public pages.
 * Returns `null` when Supabase isn't configured so pages can render an
 * honest "unavailable" state.
 */

export interface DishSummary {
  id: string;
  slug: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  descriptionBn: string | null;
  cuisineKey: string | null;
  category: string | null;
  portionSize: string | null;
  serves: number;
  prepMinutes: number;
  minQuantity: number;
  offersPickup: boolean;
  offersDelivery: boolean;
  kitchenSlug: string;
  kitchenName: string;
  kitchenCity: string | null;
  kitchenArea: string | null;
  kitchenTimeZone: string;
  isSample: boolean;
  priceMinor: number;
  currency: string;
  variantCount: number;
  dietary: string[];
  allergens: string[];
  availability: Availability;
  /** Kitchen-uploaded photo (path in the menu-photos bucket), if any. */
  photoPath: string | null;
}

export interface SearchResult {
  items: DishSummary[];
  total: number;
}

type RpcRow = Record<string, unknown>;

function toDish(r: RpcRow): DishSummary {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    nameBn: (r.name_bn as string | null) ?? null,
    description: (r.description as string | null) ?? null,
    descriptionBn: (r.description_bn as string | null) ?? null,
    cuisineKey: (r.cuisine_key as string | null) ?? null,
    category: (r.category as string | null) ?? null,
    portionSize: (r.portion_size as string | null) ?? null,
    serves: Number(r.serves),
    prepMinutes: Number(r.prep_time_minutes),
    minQuantity: Number(r.min_quantity),
    offersPickup: Boolean(r.offers_pickup),
    offersDelivery: Boolean(r.offers_delivery),
    kitchenSlug: String(r.kitchen_slug),
    kitchenName: String(r.kitchen_name),
    kitchenCity: (r.kitchen_city as string | null) ?? null,
    kitchenArea: (r.kitchen_area as string | null) ?? null,
    kitchenTimeZone: String(r.kitchen_time_zone),
    isSample: Boolean(r.is_sample),
    priceMinor: Number(r.price_minor),
    currency: String(r.currency).trim(),
    variantCount: Number(r.variant_count),
    dietary: (r.dietary as string[]) ?? [],
    allergens: (r.allergens as string[]) ?? [],
    availability: toAvailability(r.availability),
    photoPath: (r.photo_path as string | null) ?? null,
  };
}

async function client() {
  return createSupabaseServerClient();
}

export async function searchDishes(
  filters: DiscoverFilters,
  extra: { kitchen?: string; slugs?: string[]; pageSize?: number } = {},
): Promise<SearchResult | null> {
  const supabase = await client();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("search_dishes", {
    ...toSearchArgs(filters, extra.pageSize),
    p_kitchen: extra.kitchen ?? null,
    p_slugs: extra.slugs?.length ? extra.slugs : null,
  });
  if (error) throw new Error(`search_dishes failed: ${error.message}`);
  const rows = (data ?? []) as RpcRow[];
  return { items: rows.map(toDish), total: rows.length ? Number(rows[0].total_count) : 0 };
}

export interface Facet {
  key: string;
  nameEn: string;
  nameBn: string;
  count?: number;
  palette?: string[];
}

export interface Facets {
  dishCount: number;
  kitchenCount: number;
  cuisines: Facet[];
  categories: { key: string; name: string; count: number }[];
  dietary: Facet[];
  allergens: Facet[];
  currencies: { code: string; count: number; min: number; max: number }[];
}

export const getFacets = cache(async (): Promise<Facets | null> => {
  const supabase = await client();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("discover_facets");
  if (error) throw new Error(`discover_facets failed: ${error.message}`);
  const f = (data ?? {}) as Record<string, unknown>;
  const facet = (x: RpcRow): Facet => ({
    key: String(x.key),
    nameEn: String(x.name_en),
    nameBn: String(x.name_bn),
    count: x.count === undefined ? undefined : Number(x.count),
    palette: Array.isArray(x.palette) ? (x.palette as string[]) : undefined,
  });
  return {
    dishCount: Number(f.dish_count ?? 0),
    kitchenCount: Number(f.kitchen_count ?? 0),
    cuisines: ((f.cuisines as RpcRow[]) ?? []).map(facet),
    categories: ((f.categories as RpcRow[]) ?? []).map((c) => ({ key: String(c.key), name: String(c.name), count: Number(c.count) })),
    dietary: ((f.dietary as RpcRow[]) ?? []).map(facet),
    allergens: ((f.allergens as RpcRow[]) ?? []).map(facet),
    currencies: ((f.currencies as RpcRow[]) ?? []).map((c) => ({
      code: String(c.code).trim(),
      count: Number(c.count),
      min: Number(c.min),
      max: Number(c.max),
    })),
  };
});

/** Editorial row: slugs come from the public `discover.featured_dishes` setting. */
export async function getFeaturedDishes(): Promise<DishSummary[] | null> {
  const supabase = await client();
  if (!supabase) return null;
  const { data } = await supabase.from("platform_settings").select("value").eq("key", "discover.featured_dishes").maybeSingle();
  const slugs = Array.isArray(data?.value) ? (data.value as unknown[]).filter((s): s is string => typeof s === "string").slice(0, 12) : [];
  if (!slugs.length) return [];
  const res = await searchDishes(
    { cuisine: [], category: [], diet: [], noAllergen: [], sort: "relevance", page: 1 },
    { slugs, pageSize: 12 },
  );
  return res?.items ?? [];
}

export interface KitchenSummary {
  slug: string;
  name: string;
  tagline: string | null;
  city: string | null;
  area: string | null;
  countryCode: string;
  currency: string;
  cuisineTags: string[];
  offersPickup: boolean;
  offersDelivery: boolean;
  isSample: boolean;
  temporarilyClosed: boolean;
  dishCount: number;
}

export async function listKitchens(opts: { q?: string; cuisine?: string; district?: string; limit?: number; offset?: number } = {}) {
  const supabase = await client();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("list_kitchens", {
    p_query: opts.q ?? null,
    p_cuisine: opts.cuisine ?? null,
    p_limit: opts.limit ?? 24,
    p_offset: opts.offset ?? 0,
    ...(opts.district && opts.district !== "all" ? { p_district: opts.district } : {}),
  });
  if (error) throw new Error(`list_kitchens failed: ${error.message}`);
  const rows = (data ?? []) as RpcRow[];
  return {
    total: rows.length ? Number(rows[0].total_count) : 0,
    items: rows.map(
      (r): KitchenSummary => ({
        slug: String(r.slug),
        name: String(r.name),
        tagline: (r.tagline as string | null) ?? null,
        city: (r.city as string | null) ?? null,
        area: (r.area as string | null) ?? null,
        countryCode: String(r.country_code).trim(),
        currency: String(r.currency).trim(),
        cuisineTags: (r.cuisine_tags as string[]) ?? [],
        offersPickup: Boolean(r.offers_pickup),
        offersDelivery: Boolean(r.offers_delivery),
        isSample: Boolean(r.is_sample),
        temporarilyClosed: Boolean(r.temporarily_closed),
        dishCount: Number(r.dish_count),
      }),
    ),
  };
}

export interface KitchenDetail extends Omit<KitchenSummary, "dishCount"> {
  id: string;
  description: string | null;
  story: string | null;
  timeZone: string;
  defaultLeadMinutes: number;
  hours: HoursRow[];
  /** Dates only — closure reasons are private (security review finding C). */
  closures: { startsOn: string; endsOn: string }[];
}

const BUSINESS_PUBLIC_COLUMNS =
  "id, slug, name, tagline, description, story, city, country_code, currency, time_zone, temporarily_closed, is_demo";

export const getKitchen = cache(async (slug: string): Promise<KitchenDetail | null | undefined> => {
  const supabase = await client();
  if (!supabase) return undefined; // not configured
  const { data: b, error } = await supabase
    .from("businesses")
    .select(BUSINESS_PUBLIC_COLUMNS)
    .eq("slug", slug)
    .eq("status", "active")
    .eq("kind", "home_chef")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`kitchen lookup failed: ${error.message}`);
  if (!b) return null;

  const today = new Date().toISOString().slice(0, 10);
  const [chef, hours, closures] = await Promise.all([
    supabase
      .from("chef_businesses")
      .select("cuisine_tags, offers_pickup, offers_delivery, default_lead_time_minutes")
      .eq("business_id", b.id)
      .maybeSingle(),
    supabase.from("chef_availability").select("weekday, opens_at, closes_at").eq("business_id", b.id),
    supabase
      .from("business_closures")
      .select("starts_on, ends_on")
      .eq("business_id", b.id)
      .gte("ends_on", today)
      .order("starts_on")
      .limit(5),
  ]);
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    tagline: b.tagline,
    description: b.description,
    story: b.story,
    city: b.city,
    area: null, // storefront header keeps city only (cards show the area)
    countryCode: String(b.country_code).trim(),
    currency: String(b.currency).trim(),
    timeZone: b.time_zone,
    temporarilyClosed: b.temporarily_closed,
    isSample: b.is_demo,
    cuisineTags: chef.data?.cuisine_tags ?? [],
    offersPickup: chef.data?.offers_pickup ?? true,
    offersDelivery: chef.data?.offers_delivery ?? false,
    defaultLeadMinutes: chef.data?.default_lead_time_minutes ?? 0,
    hours: (hours.data ?? []) as HoursRow[],
    closures: (closures.data ?? []).map((c) => ({ startsOn: c.starts_on, endsOn: c.ends_on })),
  };
});

export interface DishDetail {
  id: string;
  slug: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  descriptionBn: string | null;
  cuisine: Facet | null;
  category: string | null;
  portionSize: string | null;
  serves: number;
  prepMinutes: number;
  minQuantity: number;
  offersPickup: boolean;
  offersDelivery: boolean;
  variants: { id: string; name: string; nameBn: string | null; priceMinor: number; currency: string; isDefault: boolean }[];
  allergens: Facet[];
  dietary: Facet[];
  ingredients: { name: string; nameBn: string | null }[];
  preorder: { leadMinutes: number; cutoffTime: string | null; cutoffDaysBefore: number; allowedWeekdays: number[] | null } | null;
  kitchen: { slug: string; name: string; city: string | null; timeZone: string; isSample: boolean; defaultLeadMinutes: number; temporarilyClosed: boolean };
  availability: Availability;
  photoPath: string | null;
}

export const getDish = cache(async (slug: string): Promise<DishDetail | null | undefined> => {
  const supabase = await client();
  if (!supabase) return undefined;
  const { data: d, error } = await supabase
    .from("menu_items")
    .select(
      `id, slug, name, name_bn, description, description_bn, portion_size, serves, prep_time_minutes, min_quantity,
       offers_pickup, offers_delivery, business_id,
       cuisines(key, name_en, name_bn),
       menu_categories(name),
       menu_variants(id, name, name_bn, price_minor, currency, is_default, is_available, sort_order),
       menu_item_allergens(allergens(key, name_en, name_bn, sort_order)),
       menu_item_dietary_tags(dietary_tags(key, name_en, name_bn, sort_order)),
       menu_item_ingredients(sort_order, ingredients(name, name_bn)),
       preorder_rules(lead_time_minutes, cutoff_time, cutoff_days_before, allowed_weekdays)`,
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`dish lookup failed: ${error.message}`);
  if (!d) return null;

  const [{ data: b }, { data: chef }, avail, photo] = await Promise.all([
    supabase
      .from("businesses")
      .select("slug, name, city, time_zone, is_demo, temporarily_closed, status, deleted_at")
      .eq("id", d.business_id)
      .maybeSingle(),
    supabase.from("chef_businesses").select("default_lead_time_minutes").eq("business_id", d.business_id).maybeSingle(),
    supabase.rpc("item_availability", { p_item_id: d.id }),
    // Separate and fail-soft: photo_path arrives with migration 0015.
    supabase.from("menu_items").select("photo_path").eq("id", d.id).maybeSingle(),
  ]);
  // Public page: the kitchen itself must be active (owners can see their drafts via RLS).
  if (!b || b.status !== "active" || b.deleted_at) return null;

  const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
  const cuisine = one(d.cuisines as unknown as { key: string; name_en: string; name_bn: string } | null);
  const rule = one(d.preorder_rules as unknown as {
    lead_time_minutes: number; cutoff_time: string | null; cutoff_days_before: number; allowed_weekdays: number[] | null;
  } | null);
  const bySort = <T extends { sort_order?: number }>(a: T, z: T) => (a.sort_order ?? 0) - (z.sort_order ?? 0);
  type Tag = { key: string; name_en: string; name_bn: string; sort_order: number };

  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    nameBn: d.name_bn,
    description: d.description,
    descriptionBn: d.description_bn,
    cuisine: cuisine ? { key: cuisine.key, nameEn: cuisine.name_en, nameBn: cuisine.name_bn } : null,
    category: one(d.menu_categories as unknown as { name: string } | null)?.name ?? null,
    portionSize: d.portion_size,
    serves: d.serves,
    prepMinutes: d.prep_time_minutes,
    minQuantity: d.min_quantity,
    offersPickup: d.offers_pickup,
    offersDelivery: d.offers_delivery,
    variants: ((d.menu_variants ?? []) as { id: string; name: string; name_bn: string | null; price_minor: number; currency: string; is_default: boolean; is_available: boolean; sort_order: number }[])
      .filter((v) => v.is_available)
      .sort(bySort)
      .map((v) => ({ id: v.id, name: v.name, nameBn: v.name_bn, priceMinor: Number(v.price_minor), currency: v.currency.trim(), isDefault: v.is_default })),
    allergens: ((d.menu_item_allergens ?? []) as unknown as { allergens: Tag | Tag[] }[])
      .map((x) => one(x.allergens))
      .filter((x): x is Tag => Boolean(x))
      .sort(bySort)
      .map((a) => ({ key: a.key, nameEn: a.name_en, nameBn: a.name_bn })),
    dietary: ((d.menu_item_dietary_tags ?? []) as unknown as { dietary_tags: Tag | Tag[] }[])
      .map((x) => one(x.dietary_tags))
      .filter((x): x is Tag => Boolean(x))
      .sort(bySort)
      .map((a) => ({ key: a.key, nameEn: a.name_en, nameBn: a.name_bn })),
    ingredients: ((d.menu_item_ingredients ?? []) as unknown as { sort_order: number; ingredients: { name: string; name_bn: string | null } | { name: string; name_bn: string | null }[] }[])
      .sort(bySort)
      .map((x) => one(x.ingredients))
      .filter((x): x is { name: string; name_bn: string | null } => Boolean(x))
      .map((i) => ({ name: i.name, nameBn: i.name_bn })),
    preorder: rule
      ? { leadMinutes: rule.lead_time_minutes, cutoffTime: rule.cutoff_time, cutoffDaysBefore: rule.cutoff_days_before, allowedWeekdays: rule.allowed_weekdays }
      : null,
    kitchen: {
      slug: b.slug,
      name: b.name,
      city: b.city,
      timeZone: b.time_zone,
      isSample: b.is_demo,
      defaultLeadMinutes: chef?.default_lead_time_minutes ?? 0,
      temporarilyClosed: b.temporarily_closed,
    },
    availability: toAvailability(avail.data),
    photoPath: photo.error ? null : ((photo.data as { photo_path: string | null } | null)?.photo_path ?? null),
  };
});

export interface CuisineSummary {
  key: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  palette: readonly [string, string, string] | null;
}

/** Active cuisines for homepage cultural collections (falls back to static config when unconfigured/empty). */
export const listCuisines = cache(async (): Promise<CuisineSummary[] | null> => {
  const supabase = await client();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("cuisines")
    .select("key, name_en, name_bn, description_en, description_bn, palette")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error || !data?.length) return null;
  return data.map((c) => {
    const pal = Array.isArray(c.palette) && c.palette.length === 3 ? (c.palette as [string, string, string]) : null;
    return {
      key: String(c.key),
      nameEn: String(c.name_en),
      nameBn: String(c.name_bn),
      descriptionEn: c.description_en ?? null,
      descriptionBn: c.description_bn ?? null,
      palette: pal,
    };
  });
});
