import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { menuPhotoUrl } from "@/lib/storage";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { localized, weekdayName } from "@/features/marketplace/format";
import { MenuItemForm } from "@/features/menu/components/menu-item-form";
import { DeleteItem, PhotoUploader, PublishToggle, StockForm } from "@/features/menu/components/menu-controls";
import { dishToInput } from "@/features/menu/form-data";
import { listCuisines } from "@/server/catalog/queries";
import { getKitchenSettings } from "@/server/kitchens/queries";
import { getEditorItem, getMenuReference, listEditorMenu } from "@/server/menu/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.menu");
  return { title: t("editTitle"), robots: { index: false } };
}

/** Edit one dish. Non-members get a 404 (menu_editor_item returns nothing). */
export default async function EditDishPage({ params, searchParams }: PageProps<"/app/menu/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await requireUser(`/app/menu/${encodeURIComponent(id)}`);
  if (!UUID.test(id)) notFound();
  const [t, td, locale] = await Promise.all([getTranslations("dashboard.menu"), getTranslations("dashboard"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const back = { href: "/app/menu", label: t("back") };
  if (!can(session.roles, "menu.manage_own")) {
    return <AccountShell title={t("editTitle")} back={back}><NotKitchen /></AccountShell>;
  }
  const item = await getEditorItem(id);
  if (item === null) notFound();
  if (!item) return <AccountShell title={t("editTitle")} back={back}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  const [settings, menu, ref, cuisines] = await Promise.all([getKitchenSettings(item.businessId), listEditorMenu(item.businessId), getMenuReference(), listCuisines()]);
  if (!settings || !menu || !ref) {
    return <AccountShell title={t("editTitle")} back={back}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  }
  const name = localized(locale, item.name, item.nameBn);
  return (
    <AccountShell title={name} eyebrow={settings.name} back={back} wide>
      {sp.created ? (
        <p role="status" className="mb-6 flex items-center gap-2 rounded-2xl bg-success p-4 text-sm font-semibold text-success-foreground"><CheckCircle2 aria-hidden className="size-4" />{t("created")}</p>
      ) : null}
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <Badge variant={item.isPublished ? "default" : "secondary"}>{item.isPublished ? t("live") : t("draft")}</Badge>
        <PublishToggle itemId={item.id} published={item.isPublished} name={name} />
        <StockForm itemId={item.id} stock={item.stock} name={name} />
      </div>
      <div className="grid gap-8 xl:grid-cols-[1fr_22rem]">
        <MenuItemForm
          businessId={item.businessId}
          itemId={item.id}
          currency={settings.currency}
          initial={dishToInput(item, settings.currency)}
          categories={menu.categories.map((c) => ({ key: c.id, label: localized(locale, c.name, c.nameBn) }))}
          cuisines={(cuisines ?? []).map((c) => ({ key: c.key, label: localized(locale, c.nameEn, c.nameBn) }))}
          allergens={ref.allergens.map((a) => ({ key: a.key, label: localized(locale, a.nameEn, a.nameBn) }))}
          dietary={ref.dietary.map((a) => ({ key: a.key, label: localized(locale, a.nameEn, a.nameBn) }))}
          weekdays={[1, 2, 3, 4, 5, 6, 7].map((d) => ({ key: String(d), label: weekdayName(d, intl, "short") }))}
        />
        <div className="space-y-8">
          <PhotoUploader businessId={item.businessId} itemId={item.id} photoUrl={menuPhotoUrl(item.photoPath)} />
          <section aria-labelledby="danger-h" className="space-y-3 rounded-3xl bg-card p-6 ring-1 ring-border">
            <h2 id="danger-h" className="font-display text-xl text-primary">{t("removeTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("removeNote")}</p>
            <DeleteItem itemId={item.id} name={name} />
          </section>
        </div>
      </div>
    </AccountShell>
  );
}
