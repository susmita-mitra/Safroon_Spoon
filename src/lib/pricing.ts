/**
 * Deterministic pricing calculator (spec §10). Pure integer maths on minor units — no
 * floats, no AI. Mirrored exactly by `private.pricing_compute` in migration 0017, which
 * is what gets saved; this module powers the live preview and is unit-tested against it.
 *
 * Model (all costs per BATCH, in minor units of one currency):
 *   ingredient line   = round(quantity × unit cost)            quantity has ≤ 3 decimals
 *   ingredients       = Σ ingredient lines
 *   total cost        = ingredients + preparation + labour + packaging + delivery + overhead
 *   cost per portion  = round(total cost ÷ servings)
 *   suggested price   = round(cost per portion ÷ (1 − desired margin))   margin on the selling price
 *   gross profit      = suggested price − cost per portion            (per portion)
 *   gross margin      = gross profit ÷ suggested price
 * "round" is half-up to a whole minor unit (all values are non-negative).
 */

export const MAX_INGREDIENTS = 50;
export const MAX_MARGIN_BP = 9000; // 90 % — beyond that the formula explodes
/** Input caps keep every intermediate value far below 2^53 (50 lines × 1e13 ≪ 9e15). */
export const MAX_QUANTITY_MILLI = 10_000_000; // 10 000 units
export const MAX_COST_MINOR = 1_000_000_000; // per unit / per cost line (e.g. ৳1 crore)

export interface PricingIngredient {
  name: string;
  /** Quantity in thousandths of the unit (1.25 kg → 1250). */
  quantityMilli: number;
  unit: string;
  /** Cost of ONE unit, minor units. */
  unitCostMinor: number;
}

export interface PricingInput {
  ingredients: PricingIngredient[];
  preparationMinor: number;
  labourMinor: number;
  packagingMinor: number;
  deliveryMinor: number;
  overheadMinor: number;
  servings: number;
  /** Desired gross margin on the selling price, basis points (2500 = 25 %). */
  marginBp: number;
}

export interface PricingResult {
  lineCostsMinor: number[];
  ingredientsMinor: number;
  totalCostMinor: number;
  costPerPortionMinor: number;
  suggestedPriceMinor: number;
  grossProfitMinor: number;
  grossMarginBp: number;
}

/** round(a / b) half-up for a ≥ 0, b > 0, exact (BigInt). */
function divRound(a: bigint, b: bigint): bigint {
  return (BigInt(2) * a + b) / (BigInt(2) * b);
}

const nonNegInt = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Returns a list of problems; empty means the input is valid. */
export function validatePricingInput(input: PricingInput): string[] {
  const errors: string[] = [];
  if (input.ingredients.length > MAX_INGREDIENTS) errors.push("tooManyIngredients");
  input.ingredients.forEach((i, idx) => {
    if (!i.name.trim() || i.name.length > 80) errors.push(`ingredient.${idx}.name`);
    if (!nonNegInt(i.quantityMilli) || i.quantityMilli > MAX_QUANTITY_MILLI) errors.push(`ingredient.${idx}.quantity`);
    if (!nonNegInt(i.unitCostMinor) || i.unitCostMinor > MAX_COST_MINOR) errors.push(`ingredient.${idx}.unitCost`);
    if (i.unit.length > 20) errors.push(`ingredient.${idx}.unit`);
  });
  for (const k of ["preparationMinor", "labourMinor", "packagingMinor", "deliveryMinor", "overheadMinor"] as const) {
    if (!nonNegInt(input[k]) || input[k] > MAX_COST_MINOR) errors.push(k);
  }
  if (!Number.isSafeInteger(input.servings) || input.servings < 1 || input.servings > 10_000) errors.push("servings");
  if (!Number.isSafeInteger(input.marginBp) || input.marginBp < 0 || input.marginBp > MAX_MARGIN_BP) errors.push("marginBp");
  return errors;
}

export function computePricing(input: PricingInput): PricingResult {
  const lines = input.ingredients.map((i) => divRound(BigInt(i.quantityMilli) * BigInt(i.unitCostMinor), BigInt(1000)));
  const ingredients = lines.reduce((s, l) => s + l, BigInt(0));
  const total =
    ingredients +
    BigInt(input.preparationMinor) + BigInt(input.labourMinor) + BigInt(input.packagingMinor) +
    BigInt(input.deliveryMinor) + BigInt(input.overheadMinor);
  const perPortion = divRound(total, BigInt(input.servings));
  const suggested = divRound(perPortion * BigInt(10000), BigInt(10000 - input.marginBp));
  const profit = suggested - perPortion;
  const marginBp = suggested > BigInt(0) ? divRound(profit * BigInt(10000), suggested) : BigInt(0);
  return {
    lineCostsMinor: lines.map(Number),
    ingredientsMinor: Number(ingredients),
    totalCostMinor: Number(total),
    costPerPortionMinor: Number(perPortion),
    suggestedPriceMinor: Number(suggested),
    grossProfitMinor: Number(profit),
    grossMarginBp: Number(marginBp),
  };
}

/** Margin (basis points) and profit a given selling price would give at this cost per portion. */
export function marginAt(priceMinor: number, costPerPortionMinor: number): { profitMinor: number; marginBp: number | null } {
  const profit = priceMinor - costPerPortionMinor;
  if (priceMinor <= 0) return { profitMinor: profit, marginBp: null };
  const p = BigInt(profit);
  const abs = p < BigInt(0) ? -p : p;
  const bp = divRound(abs * BigInt(10000), BigInt(priceMinor));
  return { profitMinor: profit, marginBp: Number(p < BigInt(0) ? -bp : bp) };
}

/** "1.25" → 1250 (thousandths); null when not a non-negative decimal with ≤ 3 places. */
export function parseQuantityMilli(value: string): number | null {
  const m = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0") || "0");
}

/** "25" or "25.5" (%) → basis points; null when out of 0–90 % or more than 2 decimals. */
export function parsePercentBp(value: string): number | null {
  const m = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return bp <= MAX_MARGIN_BP ? bp : null;
}
