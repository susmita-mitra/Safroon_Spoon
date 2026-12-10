import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice, localized } from "@/features/marketplace/format";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { CategoryManager, PublishToggle, StockForm } from "@/features/menu/components/menu-controls";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { listEditorMenu, type EditorListItem } from "@/server/menu/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.menu");
  return { title: t("title"), robots: { index: false } };
}

/** /app/menu — the kitchen's dishes (drafts included) grouped by category, with quick publish/stock controls. */
export default async function MenuPage({ searchParams }: PageProps<"/app/menu">) {
  const sp = await searchParams;
  const session = await requireUser("/app/menu");
  const [t, td, locale] = await Promise.all([getTranslations("dashboard.menu"), getTranslations("dashboard"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  if (!can(session.roles, "menu.manage_own")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [menu, settings] = await Promise.all([listEditorMenu(kitchen.id), getKitchenSettings(kitchen.id)]);
  if (!menu || !settings) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{td("unavailable")}</p></AccountShell>;
  }
  const groups = [
    ...menu.categories.map((c) => ({ key: c.id, title: localized(locale, c.name, c.nameBn), items: menu.items.filter((i) => i.categoryId === c.id) })),
    { key: "none", title: t("uncategorised"), items: menu.items.filter((i) => !i.categoryId || !menu.categories.some((c) => c.id === i.categoryId)) },
  ].filter((g) => g.items.length);
  const row = (i: EditorListItem) => {
    const name = localized(locale, i.name, i.nameBn);
    return (
      <li key={i.id} className="flex flex-col gap-3 rounded-2xl bg-card p-5 ring-1 ring-border lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-lg text-primary">{name}</p>
            <Badge variant={i.isPublished ? "default" : "secondary"}>{i.isPublished ? t("live") : t("draft")}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {i.minPriceMinor !== null ? t("from", { price: formatPrice(i.minPriceMinor, settings.currency, intl) }) : t("noPrice")} · {t("variantCount", { count: i.variantCount })}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <StockForm itemId={i.id} stock={i.stock} name={name} />
          <PublishToggle itemId={i.id} published={i.isPublished} name={name} />
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link href={`/app/menu/${i.id}`}><Pencil aria-hidden className="size-4" />{t("edit")}<span className="sr-only"> {name}</span></Link>
          </Button>
          {i.isPublished && settings.status === "active" ? (
            <Link href={`/food/${i.slug}`} className="inline-flex h-8 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("view")}<ExternalLink aria-hidden className="size-3.5" /><span className="sr-only"> {name}</span></Link>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <AccountShell title={t("title")} eyebrow={settings.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/menu" />
      {sp.deleted ? <p role="status" className="mb-6 rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">{t("deleted")}</p> : null}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-foreground/75">{t("intro")}</p>
        <Button asChild size="lg" className="rounded-full"><Link href={`/app/menu/new?b=${kitchen.id}`}><Plus aria-hidden className="size-4" />{t("add")}</Link></Button>
      </div>
      {groups.length ? (
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`g-${g.key}`}>
              <h2 id={`g-${g.key}`} className="mb-3 text-sm font-bold tracking-widest text-brand uppercase">{g.title}</h2>
              <ul className="space-y-3">{g.items.map(row)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
      <div className="mt-12">
        <CategoryManager businessId={kitchen.id} categories={menu.categories} />
      </div>
    </AccountShell>
  );
}
