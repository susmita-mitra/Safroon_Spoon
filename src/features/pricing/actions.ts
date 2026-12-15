"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fromMajor } from "@/lib/money";
import { MAX_INGREDIENTS, parsePercentBp, parseQuantityMilli, validatePricingInput, type PricingInput } from "@/lib/pricing";

/**
 * Pricing calculator actions: authenticate → can() → Zod → RLS client calling the
 * membership-checked, audited SQL functions of migration 0017, which recompute every
 * number themselves (the browser preview is never trusted). A suggested price reaches a
 * dish only through applyPricingAction — an explicit, confirmed kitchen action.
 */

export type PricingErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "stale";
export interface PricingFormState {
  error: PricingErrorKey | null;
  done?: boolean;
  at?: number;
  fieldErrors?: Record<string, string>;
}

const KNOWN: readonly PricingErrorKey[] = ["forbidden", "invalid", "not_found", "stale"];
const toError = (e: unknown): PricingErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as PricingErrorKey) : "generic");

type RpcResult = { ok?: boolean; error?: string; id?: string } | null;

async function call(permissions: Permission[], fn: string, args: Record<string, unknown>): Promise<{ state: PricingFormState; data?: RpcResult }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { state: { error: "notConfigured" } };
  const session = await getSession();
  if (!session) return { state: { error: "signInRequired" } };
  if (!permissions.every((p) => can(session.roles, p))) return { state: { error: "forbidden" } };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[pricing] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { state: { error: "generic" } };
  }
  const r = data as RpcResult;
  if (!r?.ok) return { state: { error: toError(r?.error) }, data: r };
  return { state: { error: null, done: true, at: Date.now() }, data: r };
}

const id = z.uuid();
const major = z.string().trim().regex(/^\d{1,10}(\.\d{1,3})?$/, "amount");
const optionalMajor = z.union([z.literal(""), major]).transform((v) => v || "0");

const calcSchema = z.object({
  businessId: id,
  calcId: z.union([z.literal(""), id]),
  variantId: z.union([z.literal(""), id]),
  currency: z.string().regex(/^[A-Z]{3}$/),
  name: z.string().trim().min(1, "required").max(80, "tooLong"),
  notes: z.string().trim().max(1000, "tooLong"),
  ingredients: z
    .array(
      z.object({
        name: z.string().trim().min(1, "required").max(80, "tooLong"),
        unit: z.string().trim().max(20, "tooLong"),
        quantity: z.string().trim(),
        unitCost: major,
      }),
    )
    .max(MAX_INGREDIENTS, "tooMany"),
  preparation: optionalMajor,
  labour: optionalMajor,
  packaging: optionalMajor,
  delivery: optionalMajor,
  overhead: optionalMajor,
  servings: z.coerce.number().int("servings").min(1, "servings").max(10_000, "servings"),
  margin: z.string().trim(),
});
export type CalcPayload = z.input<typeof calcSchema>;

const fieldErrors = (e: z.ZodError) =>
  Object.fromEntries(e.issues.map((i) => [i.path.map(String).join("."), i.message])) as Record<string, string>;

/** Validated payload → integer inputs. Returns field errors instead of throwing. */
function toInput(v: z.output<typeof calcSchema>): { input?: PricingInput; fieldErrors?: Record<string, string> } {
  const fe: Record<string, string> = {};
  const minor = (key: string, value: string) => {
    try {
      return fromMajor(value, v.currency).amountMinor;
    } catch {
      fe[key] = "amount";
      return 0;
    }
  };
  const marginBp = parsePercentBp(v.margin);
  if (marginBp === null) fe.margin = "margin";
  const input: PricingInput = {
    ingredients: v.ingredients.map((i, idx) => {
      const q = parseQuantityMilli(i.quantity);
      if (q === null) fe[`ingredients.${idx}.quantity`] = "quantity";
      return { name: i.name, unit: i.unit, quantityMilli: q ?? 0, unitCostMinor: minor(`ingredients.${idx}.unitCost`, i.unitCost) };
    }),
    preparationMinor: minor("preparation", v.preparation),
    labourMinor: minor("labour", v.labour),
    packagingMinor: minor("packaging", v.packaging),
    deliveryMinor: minor("delivery", v.delivery),
    overheadMinor: minor("overhead", v.overhead),
    servings: v.servings,
    marginBp: marginBp ?? 0,
  };
  for (const problem of validatePricingInput(input)) {
    const key = problem.replace(/^ingredient\./, "ingredients.").replace(/Minor$/, "").replace("marginBp", "margin");
    fe[key] ??= "tooLarge";
  }
  return Object.keys(fe).length ? { fieldErrors: fe } : { input };
}

export async function savePricingAction(_prev: PricingFormState, fd: FormData): Promise<PricingFormState> {
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return { error: "invalid" };
  }
  const parsed = calcSchema.safeParse(raw);
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const { input, fieldErrors: fe } = toInput(v);
  if (!input) return { error: "invalid", fieldErrors: fe };
  const { state, data } = await call(["pricing.use"], "save_pricing_calculation", {
    p_business_id: v.businessId,
    p_calc_id: v.calcId || null,
    p: {
      name: v.name,
      notes: v.notes,
      variant_id: v.variantId || null,
      ingredients: input.ingredients.map((i) => ({ name: i.name, unit: i.unit, quantity_milli: i.quantityMilli, unit_cost_minor: i.unitCostMinor })),
      preparation_minor: input.preparationMinor,
      labour_minor: input.labourMinor,
      packaging_minor: input.packagingMinor,
      delivery_minor: input.deliveryMinor,
      overhead_minor: input.overheadMinor,
      servings: input.servings,
      margin_bp: input.marginBp,
    },
  });
  if (!state.done) return state;
  // Land on the saved calculation so "apply to a dish" is right there.
  redirect(`/app/pricing?b=${v.businessId}&calc=${data?.id ?? ""}&saved=1`);
}

export async function deletePricingAction(_prev: PricingFormState, fd: FormData): Promise<PricingFormState> {
  const parsed = z.object({ calcId: id, businessId: id }).safeParse({ calcId: fd.get("calcId"), businessId: fd.get("businessId") });
  if (!parsed.success) return { error: "invalid" };
  const { state } = await call(["pricing.use"], "delete_pricing_calculation", { p_calc_id: parsed.data.calcId });
  if (!state.done) return state;
  redirect(`/app/pricing?b=${parsed.data.businessId}`);
}

export async function applyPricingAction(_prev: PricingFormState, fd: FormData): Promise<PricingFormState> {
  const parsed = z
    .object({ calcId: id, variantId: id, expected: z.coerce.number().int().min(1) })
    .safeParse({ calcId: fd.get("calcId"), variantId: fd.get("variantId"), expected: fd.get("expected") });
  if (!parsed.success) return { error: "invalid" };
  const { state } = await call(["pricing.use", "menu.manage_own"], "apply_pricing_suggestion", {
    p_calc_id: parsed.data.calcId,
    p_variant_id: parsed.data.variantId,
    p_expected_price_minor: parsed.data.expected,
  });
  if (state.done) refresh();
  return state;
}
