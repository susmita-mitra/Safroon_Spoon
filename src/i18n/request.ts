import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_REGION } from "@/config/regions";
import { applyOverrides, type Messages } from "@/server/cms/messages";
import { loadContentOverrides } from "@/server/cms/overrides";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";

async function resolveLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;

  const accept = (await headers()).get("accept-language") ?? "";
  if (/^bn\b/i.test(accept.split(",")[0]?.trim() ?? "")) return "bn";

  return DEFAULT_LOCALE;
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  const [base, overrides] = await Promise.all([
    import(`../../messages/${locale}.json`).then((m) => m.default as Messages),
    loadContentOverrides(),
  ]);
  return {
    locale,
    timeZone: DEFAULT_REGION.timeZone,
    // Text edited in the admin CMS (0028) replaces the bundled text — no deploy needed.
    messages: applyOverrides(base, overrides, locale),
  };
});
