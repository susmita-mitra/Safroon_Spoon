/**
 * Regional defaults. These are UI/format defaults ONLY — tax rates, fees,
 * delivery zones and compliance rules are admin-configured data in
 * `platform_settings` / `compliance_requirements`, never hardcoded here.
 */

export interface RegionConfig {
  country: string; // ISO-3166 alpha-2
  name: string;
  defaultCurrency: string; // ISO-4217
  timeZone: string; // IANA
  formatLocale: string; // BCP-47 for Intl formatting
  addressFormat: "bd" | "generic";
}

export const DEFAULT_REGION: RegionConfig = {
  country: "BD",
  name: "Bangladesh",
  defaultCurrency: "BDT",
  timeZone: "Asia/Dhaka",
  formatLocale: "bn-BD",
  addressFormat: "bd",
};

/**
 * Bangladesh only, prices in Taka (owner decision 2026-12-18). The money and
 * address code still handles other ISO codes, so adding a region back later is
 * a one-line change here plus platform_settings.regions.catalog.
 */
export const SUPPORTED_REGIONS: readonly RegionConfig[] = [DEFAULT_REGION];

/** The eight administrative divisions of Bangladesh (districts are seeded data). */
export const BD_DIVISIONS = [
  "Barishal",
  "Chattogram",
  "Dhaka",
  "Khulna",
  "Mymensingh",
  "Rajshahi",
  "Rangpur",
  "Sylhet",
] as const;
