import { localized } from "@/features/marketplace/format";
import type { Division } from "@/server/customers/queries";
import type { DivisionOption } from "./components/address-form";

/** Localised <optgroup>/<option> data for the district picker (server → client props). */
export function districtOptions(divisions: Division[], locale: string): DivisionOption[] {
  return divisions.map((d) => ({
    key: d.key,
    name: localized(locale, d.nameEn, d.nameBn),
    districts: d.districts
      .map((x) => ({ key: x.key, name: localized(locale, x.nameEn, x.nameBn) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale === "bn" ? "bn" : "en")),
  }));
}
