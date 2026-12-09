"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listBdDistricts } from "@/server/customers/queries";
import {
  addressIdSchema,
  addressSchema,
  favoriteSchema,
  normalizePhone,
  type CustomerActionResult,
  type CustomerErrorKey,
} from "./schemas";

/**
 * Customer self-service actions. Every action: authenticate → can() → Zod →
 * RLS-scoped client. The database enforces ownership, limits and the default
 * address rules again (migration 0010), so these checks are never the only line.
 */

type Gate = { ok: true; supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>> } | { ok: false; error: CustomerErrorKey };

async function gate(permission: Permission): Promise<Gate> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };
  const session = await getSession();
  if (!session) return { ok: false, error: "signInRequired" };
  if (!can(session.roles, permission)) return { ok: false, error: "forbidden" };
  return { ok: true, supabase };
}

/** State for small form actions driven by useActionState. */
export interface ActionState {
  error: CustomerErrorKey | null;
}

/** Save / remove a dish or kitchen. Form-compatible (works before hydration, ADR-012). */
export async function toggleFavoriteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("favorites.manage");
  if (!g.ok) return { error: g.error };
  const parsed = favoriteSchema.safeParse({
    kind: formData.get("kind"),
    slug: formData.get("slug"),
    intent: formData.get("intent"),
  });
  if (!parsed.success) return { error: "notFound" };
  const { kind, slug, intent } = parsed.data;
  const { data, error } = await g.supabase.rpc("set_favorite", { p_kind: kind, p_slug: slug, p_saved: intent === "save" });
  if (error) {
    logDbError("set_favorite", error);
    return { error: "generic" };
  }
  const outcome: Record<string, CustomerErrorKey | null> = {
    saved: null,
    removed: null,
    not_found: "notFound",
    limit: "favoritesLimit",
    forbidden: "forbidden",
  };
  const known = Object.hasOwn(outcome, String(data));
  const result = known ? outcome[String(data)] : "generic";
  if (!known) console.error("[customers] set_favorite: unexpected result", JSON.stringify(data));
  if (!result) refresh();
  return { error: result };
}

/** Server-side log of a database error (code + message only; never user data). */
function logDbError(where: string, e: { code?: string; message?: string; details?: string | null; hint?: string | null }) {
  console.error(`[customers] ${where} failed: ${e.code ?? "?"} ${e.message ?? ""}${e.hint ? ` (hint: ${e.hint})` : ""}`);
}

type AddressFields = Record<string, unknown>;

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

/** Create (no id) or update (id) one of the caller's addresses. */
export async function saveAddressAction(id: string | null, input: AddressFields): Promise<CustomerActionResult> {
  const g = await gate("addresses.manage");
  if (!g.ok) return { ok: false, error: g.error };
  if (id !== null && !addressIdSchema.safeParse(id).success) return { ok: false, error: "notFound" };
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  const v = parsed.data;

  // The division is derived from the district on the server (never trusted from the client).
  let divisionKey: string | null = null;
  let districtKey: string | null = null;
  if (v.countryCode === "BD") {
    const divisions = await listBdDistricts();
    const district = divisions?.flatMap((d) => d.districts).find((d) => d.key === v.districtKey);
    if (!divisions) return { ok: false, error: "generic" };
    if (!district) return { ok: false, error: "generic", fieldErrors: { districtKey: "districtRequired" } };
    divisionKey = district.divisionKey;
    districtKey = district.key;
  }
  const row = {
    label: v.label,
    recipient_name: v.recipientName,
    phone: v.phone ? normalizePhone(v.phone, v.countryCode) : null,
    country_code: v.countryCode,
    division_key: divisionKey,
    district_key: districtKey,
    area: v.area || null,
    address_line: v.addressLine,
    landmark: v.landmark || null,
    city: v.city || null,
    postal_code: v.postalCode || null,
    delivery_notes: v.deliveryNotes || null,
    latitude: v.latitude === null ? null : Math.round(v.latitude * 1e6) / 1e6,
    longitude: v.longitude === null ? null : Math.round(v.longitude * 1e6) / 1e6,
  };

  if (id === null) {
    const { error } = await g.supabase.from("customer_addresses").insert({ ...row, is_default: v.isDefault });
    if (error) {
      if (/addresses_limit/.test(error.message)) return { ok: false, error: "addressLimit" };
      logDbError("insert address", error);
      return { ok: false, error: "generic" };
    }
  } else {
    // Unchecking "default" is not an action: the default only moves when another address takes it.
    const update = v.isDefault ? { ...row, is_default: true } : row;
    const { data, error } = await g.supabase.from("customer_addresses").update(update).eq("id", id).select("id");
    if (error) {
      logDbError("update address", error);
      return { ok: false, error: "generic" };
    }
    if (!data?.length) return { ok: false, error: "notFound" };
  }
  return { ok: true };
}

function idFrom(formData: FormData): string | null {
  const parsed = addressIdSchema.safeParse(formData.get("id"));
  return parsed.success ? parsed.data : null;
}

/** Form actions (progressive enhancement, used with useActionState). RLS limits them to the caller's own rows. */
export async function deleteAddressAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("addresses.manage");
  if (!g.ok) return { error: g.error };
  const id = idFrom(formData);
  if (!id) return { error: "notFound" };
  const { data, error } = await g.supabase.from("customer_addresses").delete().eq("id", id).select("id");
  if (error) {
    logDbError("delete address", error);
    return { error: "generic" };
  }
  if (!data?.length) return { error: "notFound" };
  refresh();
  return { error: null };
}

export async function setDefaultAddressAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("addresses.manage");
  if (!g.ok) return { error: g.error };
  const id = idFrom(formData);
  if (!id) return { error: "notFound" };
  const { data, error } = await g.supabase.from("customer_addresses").update({ is_default: true }).eq("id", id).select("id");
  if (error) {
    logDbError("set default address", error);
    return { error: "generic" };
  }
  if (!data?.length) return { error: "notFound" };
  refresh();
  return { error: null };
}
