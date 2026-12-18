import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { minorUnitDigits, toCurrencyCode } from "@/lib/money";
import { localized } from "@/features/marketplace/format";
import { KitchenProfileForm } from "@/features/kitchen/components/kitchen-profile-form";
import { KitchenPicker, KitchenStatusBanner } from "@/features/kitchen/components/kitchen-picker";
import { SubmitForReview } from "@/features/kitchen/components/kitchen-status";
import { listCuisines } from "@/server/catalog/queries";
import { getKitchenLocation, getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { KitchenLocationForm } from "@/features/kitchen/components/kitchen-location-form";
import { districtOptions } from "@/features/customers/district-options";
import { listBdDistricts } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.kitchen");
  return { title: t("title"), robots: { index: false } };
}

/** /app/kitchen — kitchen profile & operations (owner edits; reads go through kitchen_settings()). */
export default async function KitchenSettingsPage({ searchParams }: PageProps<"/app/kitchen">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen");
  const [t, td, locale] = await Promise.all([getTranslations("dashboard.kitchen"), getTranslations("dashboard"), getLocale()]);
  if (!can(session.roles, "business.manage_own")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [settings, cuisines, location, divisions] = await Promise.all([getKitchenSettings(kitchen.id), listCuisines(), getKitchenLocation(kitchen.id), listBdDistricts()]);
  if (!settings) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  }
  const digits = minorUnitDigits(toCurrencyCode(settings.currency));
  return (
    <AccountShell title={t("title")} eyebrow={settings.name}>
      {sp.opened ? <p role="status" className="mb-6 rounded-2xl bg-success p-4 text-sm font-semibold text-success-foreground">{td("openedKitchen")}</p> : null}
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen" />
      <KitchenStatusBanner status={settings.status} slug={settings.slug}>
        {settings.status === "draft" && settings.isOwner ? <SubmitForReview businessId={settings.id} /> : null}
      </KitchenStatusBanner>
      <KitchenProfileForm
        canEdit={settings.isOwner}
        cuisines={(cuisines ?? []).map((c) => ({ key: c.key, name: localized(locale, c.nameEn, c.nameBn) }))}
        values={{
          businessId: settings.id,
          currency: settings.currency,
          name: settings.name,
          tagline: settings.tagline ?? "",
          description: settings.description ?? "",
          story: settings.story ?? "",
          city: settings.city ?? "",
          cuisineTags: settings.cuisineTags,
          offersPickup: settings.offersPickup,
          offersDelivery: settings.offersDelivery,
          deliveryFee: (settings.deliveryFeeMinor / 10 ** digits).toFixed(digits),
          leadHours: Math.floor(settings.defaultLeadTimeMinutes / 60),
          leadMinutes: settings.defaultLeadTimeMinutes % 60,
          dailyOrderLimit: settings.dailyOrderLimit === null ? "" : String(settings.dailyOrderLimit),
          acceptingOrders: settings.acceptingOrders,
          temporarilyClosed: settings.temporarilyClosed,
        }}
      />
      {location && divisions ? (
        <KitchenLocationForm
          businessId={settings.id}
          divisions={districtOptions(divisions, locale)}
          district={location.district}
          area={location.area}
          canEdit={settings.isOwner}
        />
      ) : null}
    </AccountShell>
  );
}
