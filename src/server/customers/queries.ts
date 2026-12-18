import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import type { KitchenSummary } from "@/server/catalog/queries";

/**
 * The signed-in customer's own data (favourites, addresses). Always the RLS-scoped
 * client: every table here is owner-only in the database (migration 0010), so a
 * bug in this file can never reveal another customer's rows.
 */

export interface District {
  key: string;
  divisionKey: string;
  nameEn: string;
  nameBn: string;
}
export interface Division {
  key: string;
  nameEn: string;
  nameBn: string;
  districts: District[];
}

/** Bangladesh divisions with their districts (public reference data). Null if unavailable. */
export const listBdDistricts = cache(async (): Promise<Division[] | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [divs, dists] = await Promise.all([
    supabase.from("bd_divisions").select("key, name_en, name_bn").order("sort_order"),
    supabase.from("bd_districts").select("key, division_key, name_en, name_bn").order("sort_order"),
  ]);
  if (divs.error || dists.error || !divs.data || !dists.data) return null;
  return divs.data.map((d) => ({
    key: d.key as string,
    nameEn: d.name_en as string,
    nameBn: d.name_bn as string,
    districts: dists.data
      .filter((x) => x.division_key === d.key)
      .map((x) => ({ key: x.key as string, divisionKey: x.division_key as string, nameEn: x.name_en as string, nameBn: x.name_bn as string })),
  }));
});

export interface SavedState {
  /** Whether saving is possible for this visitor (signed in with favorites.manage). */
  canSave: boolean;
  signedIn: boolean;
  /** False when the saved list could not be read (then nothing is shown as saved). */
  available: boolean;
  dishes: ReadonlySet<string>;
  kitchens: ReadonlySet<string>;
  /** Dish slugs, newest save first. */
  dishOrder: string[];
}

const EMPTY: ReadonlySet<string> = new Set();

/**
 * The visitor's saved slugs, read once per request. Never throws: if the query
 * fails (e.g. migration 0010 not applied yet) every page still renders, simply
 * with nothing marked as saved.
 */
export const getSavedState = cache(async (): Promise<SavedState> => {
  const session = await getSession();
  const base = { signedIn: Boolean(session), canSave: false, available: true, dishes: EMPTY, kitchens: EMPTY, dishOrder: [] };
  if (!session || !can(session.roles, "favorites.manage")) return base;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return base;
  const { data, error } = await supabase.rpc("my_favorites");
  if (error || !Array.isArray(data)) return { ...base, available: false }; // e.g. 0010 not applied: no toggles rather than dead buttons
  const rows = data as { kind: string; slug: string }[];
  const dishOrder = rows.filter((r) => r.kind === "dish").map((r) => r.slug);
  return {
    ...base,
    canSave: true,
    dishes: new Set(dishOrder),
    kitchens: new Set(rows.filter((r) => r.kind === "kitchen").map((r) => r.slug)),
    dishOrder,
  };
});

export async function listSavedKitchens(): Promise<KitchenSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_saved_kitchens");
  if (error || !Array.isArray(data)) return null;
  return (data as Record<string, unknown>[]).map((k) => ({
    slug: k.slug as string,
    name: k.name as string,
    tagline: (k.tagline as string | null) ?? null,
    city: (k.city as string | null) ?? null,
    area: (k.area as string | null) ?? null,
    countryCode: String(k.country_code).trim(),
    currency: String(k.currency).trim(),
    cuisineTags: (k.cuisine_tags as string[] | null) ?? [],
    offersPickup: Boolean(k.offers_pickup),
    offersDelivery: Boolean(k.offers_delivery),
    isSample: Boolean(k.is_sample),
    temporarilyClosed: Boolean(k.temporarily_closed),
    dishCount: Number(k.dish_count ?? 0),
  }));
}

export interface CustomerAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string | null;
  countryCode: string;
  divisionKey: string | null;
  districtKey: string | null;
  area: string | null;
  addressLine: string;
  landmark: string | null;
  city: string | null;
  postalCode: string | null;
  deliveryNotes: string | null;
  isDefault: boolean;
  latitude: number | null;
  longitude: number | null;
}

const ADDRESS_COLUMNS =
  "id, label, recipient_name, phone, country_code, division_key, district_key, area, address_line, landmark, city, postal_code, delivery_notes, is_default, latitude, longitude";

function toAddress(r: Record<string, unknown>): CustomerAddress {
  return {
    id: r.id as string,
    label: r.label as string,
    recipientName: r.recipient_name as string,
    phone: (r.phone as string | null) ?? null,
    countryCode: String(r.country_code).trim(),
    divisionKey: (r.division_key as string | null) ?? null,
    districtKey: (r.district_key as string | null) ?? null,
    area: (r.area as string | null) ?? null,
    addressLine: r.address_line as string,
    landmark: (r.landmark as string | null) ?? null,
    city: (r.city as string | null) ?? null,
    postalCode: (r.postal_code as string | null) ?? null,
    deliveryNotes: (r.delivery_notes as string | null) ?? null,
    isDefault: Boolean(r.is_default),
    latitude: r.latitude === null || r.latitude === undefined ? null : Number(r.latitude),
    longitude: r.longitude === null || r.longitude === undefined ? null : Number(r.longitude),
  };
}

/** The caller's addresses, default first. Null when unavailable (unconfigured or query failed). */
export async function listMyAddresses(): Promise<CustomerAddress[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("customer_addresses")
    .select(ADDRESS_COLUMNS)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(toAddress);
}

/** One of the caller's addresses; null if missing or not theirs (RLS), undefined if unavailable. */
export async function getMyAddress(id: string): Promise<CustomerAddress | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("customer_addresses").select(ADDRESS_COLUMNS).eq("id", id).maybeSingle();
  if (error) return undefined;
  return data ? toAddress(data as Record<string, unknown>) : null;
}
