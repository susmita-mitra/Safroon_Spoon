import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Menu editor reads. Members can read their own drafts through RLS (0006
 * menu_items_member_read); private fields (max_per_day, stock) come from the
 * membership-checked menu_editor_item() (0015). Fail soft: null = unavailable.
 */

export interface EditorCategory {
  id: string;
  name: string;
  nameBn: string | null;
  sortOrder: number;
}
export interface EditorListItem {
  id: string;
  slug: string;
  name: string;
  nameBn: string | null;
  categoryId: string | null;
  isPublished: boolean;
  minPriceMinor: number | null;
  variantCount: number;
  stock: number | null;
}

export async function listEditorMenu(businessId: string): Promise<{ categories: EditorCategory[]; items: EditorListItem[] } | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [cats, items, stock] = await Promise.all([
    supabase.from("menu_categories").select("id, name, name_bn, sort_order").eq("business_id", businessId).order("sort_order").order("name"),
    supabase
      .from("menu_items")
      .select("id, slug, name, name_bn, category_id, is_published, menu_variants(price_minor, is_available)")
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .order("name"),
    supabase.from("inventory_records").select("menu_item_id, quantity").is("on_date", null),
  ]);
  if (cats.error || items.error) return null;
  const stockBy = new Map((stock.data ?? []).map((r) => [r.menu_item_id as string, Number(r.quantity)]));
  return {
    categories: (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, nameBn: c.name_bn, sortOrder: c.sort_order })),
    items: (items.data ?? []).map((i) => {
      const prices = ((i.menu_variants ?? []) as { price_minor: number; is_available: boolean }[]).filter((v) => v.is_available).map((v) => Number(v.price_minor));
      return {
        id: i.id,
        slug: i.slug,
        name: i.name,
        nameBn: i.name_bn,
        categoryId: i.category_id,
        isPublished: i.is_published,
        minPriceMinor: prices.length ? Math.min(...prices) : null,
        variantCount: ((i.menu_variants ?? []) as unknown[]).length,
        stock: stockBy.get(i.id) ?? null,
      };
    }),
  };
}

export interface EditorItem {
  id: string;
  businessId: string;
  slug: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  descriptionBn: string | null;
  categoryId: string | null;
  cuisineKey: string | null;
  portionSize: string | null;
  serves: number;
  prepTimeMinutes: number;
  minQuantity: number;
  offersPickup: boolean;
  offersDelivery: boolean;
  isPublished: boolean;
  photoPath: string | null;
  variants: { id: string; name: string; nameBn: string | null; priceMinor: number; isDefault: boolean; isAvailable: boolean }[];
  allergens: string[];
  dietary: string[];
  ingredients: string[];
  preorder: { leadTimeMinutes: number; cutoffTime: string | null; cutoffDaysBefore: number; allowedWeekdays: number[] | null; maxPerDay: number | null } | null;
  stock: number | null;
}

/** null = not found / not a member; undefined = unavailable. */
export async function getEditorItem(itemId: string): Promise<EditorItem | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("menu_editor_item", { p_item_id: itemId });
  if (error) return undefined;
  if (!data) return null;
  const e = data as Record<string, unknown>;
  const pre = e.preorder as Record<string, unknown> | null;
  return {
    id: String(e.id),
    businessId: String(e.business_id),
    slug: String(e.slug),
    name: String(e.name),
    nameBn: (e.name_bn as string | null) ?? null,
    description: (e.description as string | null) ?? null,
    descriptionBn: (e.description_bn as string | null) ?? null,
    categoryId: (e.category_id as string | null) ?? null,
    cuisineKey: (e.cuisine_key as string | null) ?? null,
    portionSize: (e.portion_size as string | null) ?? null,
    serves: Number(e.serves),
    prepTimeMinutes: Number(e.prep_time_minutes),
    minQuantity: Number(e.min_quantity),
    offersPickup: Boolean(e.offers_pickup),
    offersDelivery: Boolean(e.offers_delivery),
    isPublished: Boolean(e.is_published),
    photoPath: (e.photo_path as string | null) ?? null,
    variants: ((e.variants as Record<string, unknown>[]) ?? []).map((v) => ({
      id: String(v.id),
      name: String(v.name),
      nameBn: (v.name_bn as string | null) ?? null,
      priceMinor: Number(v.price_minor),
      isDefault: Boolean(v.is_default),
      isAvailable: Boolean(v.is_available),
    })),
    allergens: (e.allergens as string[]) ?? [],
    dietary: (e.dietary as string[]) ?? [],
    ingredients: (e.ingredients as string[]) ?? [],
    preorder: pre
      ? {
          leadTimeMinutes: Number(pre.lead_time_minutes ?? 0),
          cutoffTime: (pre.cutoff_time as string | null) ?? null,
          cutoffDaysBefore: Number(pre.cutoff_days_before ?? 0),
          allowedWeekdays: (pre.allowed_weekdays as number[] | null) ?? null,
          maxPerDay: pre.max_per_day === null || pre.max_per_day === undefined ? null : Number(pre.max_per_day),
        }
      : null,
    stock: e.stock === null || e.stock === undefined ? null : Number(e.stock),
  };
}

export interface TagOption {
  key: string;
  nameEn: string;
  nameBn: string;
}

/** Allergen and dietary-tag reference lists (public data). */
export const getMenuReference = cache(async (): Promise<{ allergens: TagOption[]; dietary: TagOption[] } | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [a, d] = await Promise.all([
    supabase.from("allergens").select("key, name_en, name_bn").order("sort_order"),
    supabase.from("dietary_tags").select("key, name_en, name_bn").order("sort_order"),
  ]);
  if (a.error || d.error) return null;
  const map = (rows: { key: string; name_en: string; name_bn: string }[]) => rows.map((r) => ({ key: r.key, nameEn: r.name_en, nameBn: r.name_bn }));
  return { allergens: map(a.data ?? []), dietary: map(d.data ?? []) };
});
