import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { localized, weekdayName } from "@/features/marketplace/format";
import { MenuItemForm } from "@/features/menu/components/menu-item-form";
import { emptyDish } from "@/features/menu/form-data";
import { listCuisines } from "@/server/catalog/queries";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { getMenuReference, listEditorMenu } from "@/server/menu/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.menu");
  return { title: t("newTitle"), robots: { index: false } };
}

export default async function NewDishPage({ searchParams }: PageProps<"/app/menu/new">) {
  const sp = await searchParams;
  const session = await requireUser("/app/menu/new");
  const [t, td, locale] = await Promise.all([getTranslations("dashboard.menu"), getTranslations("dashboard"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const back = { href: "/app/menu", label: t("back") };
  if (!can(session.roles, "menu.manage_own")) {
    return <AccountShell title={t("newTitle")} back={back}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchen) {
    return <AccountShell title={t("newTitle")} back={back}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [settings, menu, ref, cuisines] = await Promise.all([getKitchenSettings(kitchen.id), listEditorMenu(kitchen.id), getMenuReference(), listCuisines()]);
  if (!settings || !menu || !ref) {
    return <AccountShell title={t("newTitle")} back={back}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  }
  const initial = { ...emptyDish(), offersPickup: settings.offersPickup, offersDelivery: settings.offersDelivery, cuisineKey: settings.cuisineTags[0] ?? "" };
  return (
    <AccountShell title={t("newTitle")} eyebrow={settings.name} back={back} wide>
      <p className="-mt-2 mb-6 text-foreground/75">{t("newIntro")}</p>
      <MenuItemForm
        businessId={kitchen.id}
        itemId={null}
        currency={settings.currency}
        initial={initial}
        categories={menu.categories.map((c) => ({ key: c.id, label: localized(locale, c.name, c.nameBn) }))}
        cuisines={(cuisines ?? []).map((c) => ({ key: c.key, label: localized(locale, c.nameEn, c.nameBn) }))}
        allergens={ref.allergens.map((a) => ({ key: a.key, label: localized(locale, a.nameEn, a.nameBn) }))}
        dietary={ref.dietary.map((a) => ({ key: a.key, label: localized(locale, a.nameEn, a.nameBn) }))}
        weekdays={[1, 2, 3, 4, 5, 6, 7].map((d) => ({ key: String(d), label: weekdayName(d, intl, "short") }))}
      />
    </AccountShell>
  );
}
