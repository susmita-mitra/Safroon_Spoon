import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { weekdayName } from "@/features/marketplace/format";
import { ClosuresManager, HoursEditor } from "@/features/kitchen/components/hours-editor";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.hours");
  return { title: t("pageTitle"), robots: { index: false } };
}

/** /app/availability — weekly opening hours and closures (closure reasons stay private). */
export default async function AvailabilityPage({ searchParams }: PageProps<"/app/availability">) {
  const sp = await searchParams;
  const session = await requireUser("/app/availability");
  const [t, td, locale] = await Promise.all([getTranslations("dashboard.hours"), getTranslations("dashboard"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  if (!can(session.roles, "availability.manage_own")) {
    return <AccountShell title={t("pageTitle")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("pageTitle")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const settings = await getKitchenSettings(kitchen.id);
  if (!settings) {
    return <AccountShell title={t("pageTitle")}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  }
  const date = (d: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  return (
    <AccountShell title={t("pageTitle")} eyebrow={settings.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/availability" />
      <p className="-mt-2 mb-6 text-sm text-muted-foreground">{t("timeZone", { timeZone: settings.timeZone })}</p>
      <div className="space-y-8">
        <HoursEditor
          key={JSON.stringify(settings.hours)}
          businessId={settings.id}
          hours={settings.hours}
          canEdit
          dayNames={[1, 2, 3, 4, 5, 6, 7].map((d) => weekdayName(d, intl))}
        />
        <ClosuresManager
          businessId={settings.id}
          canEdit
          closures={settings.closures.map((c) => ({ id: c.id, reason: c.reason, label: c.startsOn === c.endsOn ? date(c.startsOn) : `${date(c.startsOn)} – ${date(c.endsOn)}` }))}
        />
      </div>
    </AccountShell>
  );
}
