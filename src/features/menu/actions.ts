"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fromMajor } from "@/lib/money";
import { sniffImage } from "@/lib/image-sniff";

/**
 * Menu editor actions: authenticate → can("menu.manage_own") → Zod → RLS client
 * calling the audited SQL functions of migration 0015 (which re-check membership
 * and validate everything again). Prices arrive as major-unit strings and are
 * converted to integer minor units with fromMajor — never floats.
 */

export type MenuErrorKey =
  | "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "duplicate"
  | "no_available_variant" | "photoType" | "photoSize" | "photoUpload";
export interface MenuFormState {
  error: MenuErrorKey | null;
  done?: boolean;
}
const KNOWN: readonly string[] = ["forbidden", "invalid", "not_found", "duplicate", "no_available_variant"];
const toError = (e: unknown): MenuErrorKey => (KNOWN.includes(String(e)) ? (e as MenuErrorKey) : "generic");

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
async function gate(): Promise<{ ok: true; supabase: Client } | { ok: false; error: MenuErrorKey }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };
  const session = await getSession();
  if (!session) return { ok: false, error: "signInRequired" };
  if (!can(session.roles, "menu.manage_own")) return { ok: false, error: "forbidden" };
  return { ok: true, supabase };
}

async function rpc(supabase: Client, fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; error?: MenuErrorKey; id?: string }> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[menu] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { ok: false, error: "generic" };
  }
  const r = data as { ok?: boolean; error?: string; id?: string } | null;
  return r?.ok ? { ok: true, id: r.id } : { ok: false, error: toError(r?.error) };
}

const uuid = z.uuid();
const text = (max: number) => z.string().trim().max(max);
const itemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  nameBn: text(120),
  description: text(2000),
  descriptionBn: text(2000),
  categoryId: z.union([uuid, z.literal("")]),
  cuisineKey: z.string().regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/),
  portionSize: text(60),
  serves: z.coerce.number().int().min(1).max(500),
  prepTimeMinutes: z.coerce.number().int().min(0).max(10080),
  minQuantity: z.coerce.number().int().min(1).max(1000),
  offersPickup: z.boolean(),
  offersDelivery: z.boolean(),
  variants: z
    .array(z.object({ id: z.union([uuid, z.literal("")]), name: z.string().trim().min(1).max(60), nameBn: text(60), price: z.string().trim().regex(/^\d{1,9}(\.\d{1,3})?$/), isDefault: z.boolean(), isAvailable: z.boolean() }))
    .min(1)
    .max(10),
  allergens: z.array(z.string().regex(/^[a-z_]+$/)).max(20),
  dietary: z.array(z.string().regex(/^[a-z_]+$/)).max(20),
  ingredients: z.array(z.string().trim().min(1).max(80)).max(40),
  preorder: z
    .object({
      leadTimeMinutes: z.coerce.number().int().min(0).max(20160),
      cutoffTime: z.union([z.string().regex(/^\d{2}:\d{2}$/), z.literal("")]),
      cutoffDaysBefore: z.coerce.number().int().min(0).max(14),
      allowedWeekdays: z.array(z.number().int().min(1).max(7)).max(7),
      maxPerDay: z.union([z.coerce.number().int().min(1).max(100000), z.literal("")]),
    })
    .nullable(),
}).refine((v) => v.offersPickup || v.offersDelivery, { path: ["offersPickup"] });
export type MenuItemInput = z.input<typeof itemSchema>;

/** Create (itemId null) or update a dish. On create, continues to the dish's edit page. */
export async function saveMenuItemAction(businessId: string, itemId: string | null, input: MenuItemInput): Promise<MenuFormState> {
  const g = await gate();
  if (!g.ok) return { error: g.error };
  if (!uuid.safeParse(businessId).success || (itemId !== null && !uuid.safeParse(itemId).success)) return { error: "not_found" };
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  const { data: biz } = await g.supabase.from("businesses").select("currency").eq("id", businessId).maybeSingle();
  if (!biz) return { error: "not_found" };
  let variants;
  try {
    variants = v.variants.map((x) => ({
      id: x.id || null,
      name: x.name,
      name_bn: x.nameBn,
      price_minor: fromMajor(x.price, String(biz.currency).trim()).amountMinor,
      is_default: x.isDefault,
      is_available: x.isAvailable,
    }));
  } catch {
    return { error: "invalid" };
  }
  const res = await rpc(g.supabase, "save_menu_item", {
    p_business_id: businessId,
    p_item_id: itemId,
    p: {
      name: v.name, name_bn: v.nameBn, description: v.description, description_bn: v.descriptionBn,
      category_id: v.categoryId || null, cuisine_key: v.cuisineKey || null, portion_size: v.portionSize,
      serves: v.serves, prep_time_minutes: v.prepTimeMinutes, min_quantity: v.minQuantity,
      offers_pickup: v.offersPickup, offers_delivery: v.offersDelivery,
      variants, allergens: v.allergens, dietary: v.dietary, ingredients: v.ingredients,
      preorder: v.preorder
        ? {
            lead_time_minutes: v.preorder.leadTimeMinutes,
            cutoff_time: v.preorder.cutoffTime || null,
            cutoff_days_before: v.preorder.cutoffDaysBefore,
            allowed_weekdays: v.preorder.allowedWeekdays,
            max_per_day: v.preorder.maxPerDay === "" ? null : v.preorder.maxPerDay,
          }
        : null,
    },
  });
  if (!res.ok) return { error: res.error ?? "generic" };
  if (itemId === null && res.id) redirect(`/app/menu/${res.id}?created=1`);
  refresh();
  return { error: null, done: true };
}

async function simple(fn: string, args: Record<string, unknown>): Promise<MenuFormState> {
  const g = await gate();
  if (!g.ok) return { error: g.error };
  const res = await rpc(g.supabase, fn, args);
  if (!res.ok) return { error: res.error ?? "generic" };
  refresh();
  return { error: null, done: true };
}

export async function setPublishedAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const id = uuid.safeParse(fd.get("itemId"));
  if (!id.success) return { error: "not_found" };
  return simple("set_menu_item_published", { p_item_id: id.data, p_published: fd.get("publish") === "1" });
}

export async function deleteItemAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const id = uuid.safeParse(fd.get("itemId"));
  if (!id.success) return { error: "not_found" };
  const res = await simple("delete_menu_item", { p_item_id: id.data });
  if (res.done && fd.get("from") === "editor") redirect("/app/menu?deleted=1");
  return res;
}

export async function setStockAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const id = uuid.safeParse(fd.get("itemId"));
  const raw = String(fd.get("stock") ?? "").trim();
  const qty = raw === "" ? null : Number(raw);
  if (!id.success || (qty !== null && (!Number.isInteger(qty) || qty < 0 || qty > 100000))) return { error: "invalid" };
  return simple("set_menu_item_stock", { p_item_id: id.data, p_quantity: qty });
}

export async function saveCategoryAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const parsed = z
    .object({ businessId: uuid, categoryId: z.union([uuid, z.literal("")]), name: z.string().trim().min(1).max(60), nameBn: text(60), sort: z.coerce.number().int().min(0).max(32000) })
    .safeParse({ businessId: fd.get("businessId"), categoryId: fd.get("categoryId") ?? "", name: fd.get("name"), nameBn: fd.get("nameBn") ?? "", sort: fd.get("sort") || 100 });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  return simple("save_menu_category", { p_business_id: v.businessId, p_category_id: v.categoryId || null, p_name: v.name, p_name_bn: v.nameBn, p_sort: v.sort });
}

export async function deleteCategoryAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const id = uuid.safeParse(fd.get("categoryId"));
  if (!id.success) return { error: "not_found" };
  return simple("delete_menu_category", { p_category_id: id.data });
}

const MAX_PHOTO = 5 * 1024 * 1024;
/** Upload a dish photo to Storage (bucket policy: members of this kitchen only), then attach it. */
export async function uploadPhotoAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const g = await gate();
  if (!g.ok) return { error: g.error };
  const businessId = uuid.safeParse(fd.get("businessId"));
  const itemId = uuid.safeParse(fd.get("itemId"));
  const file = fd.get("photo");
  if (!businessId.success || !itemId.success) return { error: "not_found" };
  if (!(file instanceof File) || file.size === 0) return { error: "photoType" };
  if (file.size > MAX_PHOTO) return { error: "photoSize" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return { error: "photoType" };
  const path = `${businessId.data}/${itemId.data}/${randomUUID()}.${kind.ext}`;
  const { error: upErr } = await g.supabase.storage.from("menu-photos").upload(path, bytes, { contentType: kind.type, upsert: false });
  if (upErr) {
    console.error(`[menu] photo upload failed: ${upErr.message}`);
    return { error: "photoUpload" };
  }
  const { data: prev } = await g.supabase.from("menu_items").select("photo_path").eq("id", itemId.data).maybeSingle();
  const res = await rpc(g.supabase, "set_menu_item_photo", { p_item_id: itemId.data, p_path: path });
  if (!res.ok) {
    await g.supabase.storage.from("menu-photos").remove([path]);
    return { error: res.error ?? "generic" };
  }
  const old = (prev as { photo_path: string | null } | null)?.photo_path;
  if (old && old !== path) await g.supabase.storage.from("menu-photos").remove([old]); // best effort
  refresh();
  return { error: null, done: true };
}

export async function removePhotoAction(_prev: MenuFormState, fd: FormData): Promise<MenuFormState> {
  const g = await gate();
  if (!g.ok) return { error: g.error };
  const itemId = uuid.safeParse(fd.get("itemId"));
  if (!itemId.success) return { error: "not_found" };
  const { data: prev } = await g.supabase.from("menu_items").select("photo_path").eq("id", itemId.data).maybeSingle();
  const res = await rpc(g.supabase, "set_menu_item_photo", { p_item_id: itemId.data, p_path: null });
  if (!res.ok) return { error: res.error ?? "generic" };
  const old = (prev as { photo_path: string | null } | null)?.photo_path;
  if (old) await g.supabase.storage.from("menu-photos").remove([old]);
  refresh();
  return { error: null, done: true };
}
