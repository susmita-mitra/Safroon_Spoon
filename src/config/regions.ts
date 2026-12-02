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

/** Starter set; additional regions are added via platform settings. */
export const SUPPORTED_REGIONS: readonly RegionConfig[] = [
  DEFAULT_REGION,
  { country: "GB", name: "United Kingdom", defaultCurrency: "GBP", timeZone: "Europe/London", formatLocale: "en-GB", addressFormat: "generic" },
  { country: "US", name: "United States", defaultCurrency: "USD", timeZone: "America/New_York", formatLocale: "en-US", addressFormat: "generic" },
  { country: "CA", name: "Canada", defaultCurrency: "CAD", timeZone: "America/Toronto", formatLocale: "en-CA", addressFormat: "generic" },
  { country: "AE", name: "United Arab Emirates", defaultCurrency: "AED", timeZone: "Asia/Dubai", formatLocale: "en-AE", addressFormat: "generic" },
  { country: "AU", name: "Australia", defaultCurrency: "AUD", timeZone: "Australia/Sydney", formatLocale: "en-AU", addressFormat: "generic" },
];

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
