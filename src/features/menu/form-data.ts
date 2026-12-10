import { minorUnitDigits, toCurrencyCode } from "@/lib/money";
import type { EditorItem } from "@/server/menu/queries";
import type { MenuItemInput } from "./actions";

/** Integer minor units → editable major-unit string (e.g. 18000 BDT → "180.00"). */
export function toMajorString(minor: number, currency: string) {
  const d = minorUnitDigits(toCurrencyCode(currency));
  return (minor / 10 ** d).toFixed(d);
}

export function emptyDish(): MenuItemInput {
  return {
    name: "", nameBn: "", description: "", descriptionBn: "", categoryId: "", cuisineKey: "", portionSize: "",
    serves: 1, prepTimeMinutes: 30, minQuantity: 1, offersPickup: true, offersDelivery: false,
    variants: [{ id: "", name: "", nameBn: "", price: "", isDefault: true, isAvailable: true }],
    allergens: [], dietary: [], ingredients: [], preorder: null,
  };
}

export function dishToInput(e: EditorItem, currency: string): MenuItemInput {
  return {
    name: e.name, nameBn: e.nameBn ?? "", description: e.description ?? "", descriptionBn: e.descriptionBn ?? "",
    categoryId: e.categoryId ?? "", cuisineKey: e.cuisineKey ?? "", portionSize: e.portionSize ?? "",
    serves: e.serves, prepTimeMinutes: e.prepTimeMinutes, minQuantity: e.minQuantity,
    offersPickup: e.offersPickup, offersDelivery: e.offersDelivery,
    variants: e.variants.map((v) => ({ id: v.id, name: v.name, nameBn: v.nameBn ?? "", price: toMajorString(v.priceMinor, currency), isDefault: v.isDefault, isAvailable: v.isAvailable })),
    allergens: e.allergens, dietary: e.dietary, ingredients: e.ingredients,
    preorder: e.preorder
      ? { leadTimeMinutes: e.preorder.leadTimeMinutes, cutoffTime: e.preorder.cutoffTime ?? "", cutoffDaysBefore: e.preorder.cutoffDaysBefore, allowedWeekdays: e.preorder.allowedWeekdays ?? [], maxPerDay: e.preorder.maxPerDay ?? "" }
      : null,
  };
}
