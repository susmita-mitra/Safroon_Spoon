import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PricingIngredient, PricingInput } from "@/lib/pricing";

/**
 * Pricing calculator reads (migration 0017). Members read their kitchen's saved
 * calculations through RLS. Fail soft: undefined = unavailable.
 */

export interface SavedCalculation {
  id: string;
  name: string;
  notes: string | null;
  currency: string;
  input: PricingInput;
  menuItemId: string | null;
  variantId: string | null;
  totalCostMinor: number;
  costPerPortionMinor: number;
  suggestedPriceMinor: number;
  grossProfitMinor: number;
  grossMarginBp: number;
  appliedAt: string | null;
  appliedPriceMinor: number | null;
  updatedAt: string;
}

export interface PriceableVariant {
  variantId: string;
  itemName: string;
  itemNameBn: string | null;
  variantName: string;
  variantNameBn: string | null;
  priceMinor: number;
  currency: string;
}

const num = (v: unknown) => Number(v ?? 0);

function toInput(raw: unknown): PricingInput {
  const r = (raw ?? {}) as Record<string, unknown>;
  const ingredients = Array.isArray(r.ingredients) ? (r.ingredients as Record<string, unknown>[]) : [];
  return {
    ingredients: ingredients.map(
      (i): PricingIngredient => ({ name: String(i.name ?? ""), unit: String(i.unit ?? ""), quantityMilli: num(i.quantity_milli), unitCostMinor: num(i.unit_cost_minor) }),
    ),
    preparationMinor: num(r.preparation_minor),
    labourMinor: num(r.labour_minor),
    packagingMinor: num(r.packaging_minor),
    deliveryMinor: num(r.delivery_minor),
    overheadMinor: num(r.overhead_minor),
    servings: num(r.servings) || 1,
    marginBp: num(r.margin_bp),
  };
}

export async function listCalculations(businessId: string): Promise<SavedCalculation[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("pricing_calculations")
    .select(
      "id, name, notes, currency, inputs, menu_item_id, variant_id, total_cost_minor, cost_per_portion_minor, suggested_price_minor, gross_profit_minor, gross_margin_bp, applied_at, applied_price_minor, updated_at",
    )
    .eq("business_id", businessId)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error(`[pricing] list failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    notes: c.notes,
    currency: String(c.currency).trim(),
    input: toInput(c.inputs),
    menuItemId: c.menu_item_id,
    variantId: c.variant_id,
    totalCostMinor: num(c.total_cost_minor),
    costPerPortionMinor: num(c.cost_per_portion_minor),
    suggestedPriceMinor: num(c.suggested_price_minor),
    grossProfitMinor: num(c.gross_profit_minor),
    grossMarginBp: num(c.gross_margin_bp),
    appliedAt: c.applied_at,
    appliedPriceMinor: c.applied_price_minor === null ? null : num(c.applied_price_minor),
    updatedAt: c.updated_at,
  }));
}

/** Every size/variant of the kitchen's live (not deleted) dishes — targets for "apply price". */
export async function listPriceableVariants(businessId: string): Promise<PriceableVariant[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("menu_items")
    .select("name, name_bn, menu_variants(id, name, name_bn, price_minor, currency, sort_order)")
    .eq("business_id", businessId)
    .is("deleted_at", null)
    .order("name");
  if (error) {
    console.error(`[pricing] variants failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  return (data ?? []).flatMap((item) =>
    ((item.menu_variants ?? []) as { id: string; name: string; name_bn: string | null; price_minor: number; currency: string; sort_order: number }[])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({
        variantId: v.id,
        itemName: item.name,
        itemNameBn: item.name_bn,
        variantName: v.name,
        variantNameBn: v.name_bn,
        priceMinor: Number(v.price_minor),
        currency: String(v.currency).trim(),
      })),
  );
}
