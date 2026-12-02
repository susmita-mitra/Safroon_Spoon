/**
 * i18n strategy (ADR-003): cookie-based locale, NO URL prefix. Required public
 * routes (/discover, /app, …) keep their exact paths, and no proxy.ts is needed
 * (ADR-002). Trade-off: locale is not in the URL, so Bengali pages share URLs
 * with English (hreflang alternates are not emitted). Revisit if SEO requires it.
 */
export const LOCALES = ["en", "bn"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "KHAIKHAI_LOCALE";

export const LOCALE_LABELS: Record<Locale, { native: string; english: string }> = {
  en: { native: "English", english: "English" },
  bn: { native: "বাংলা", english: "Bengali" },
};

/** BCP-47 tag used for Intl number/date formatting per UI locale. */
export const INTL_LOCALE: Record<Locale, string> = {
  en: "en-GB",
  bn: "bn-BD",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}
