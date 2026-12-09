import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { DishCard } from "@/features/marketplace/components/dish-card";
import { KitchenCard } from "@/features/marketplace/components/kitchen-card";
import { localized } from "@/features/marketplace/format";
import { emptyFilters } from "@/features/marketplace/search-params";
import { getFacets, searchDishes, type DishSummary } from "@/server/catalog/queries";
import { getSavedState, listSavedKitchens } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("customers.saved");
  return { title: t("title"), robots: { index: false } };
}

/** Shown on one page; older saves stay saved and reappear as newer ones are removed. */
const MAX_DISHES = 48;

/** /app/saved — the signed-in customer's saved dishes and kitchens (owner-only rows, RLS). */
export default async function SavedPage() {
  const session = await requireUser("/app/saved");
  const [t, ta, locale] = await Promise.all([getTranslations("customers.saved"), getTranslations("customers"), getLocale()]);
  const back = { href: "/app", label: ta("backToAccount") };

  if (!can(session.roles, "favorites.manage")) {
    return (
      <AccountShell title={t("title")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("noPermission")}</p>
      </AccountShell>
    );
  }

  const state = await getSavedState();
  const slugs = state.dishOrder.slice(0, MAX_DISHES);
  const [facets, dishes, kitchens] = await Promise.all([
    getFacets(),
    slugs.length ? searchDishes(emptyFilters(), { slugs, pageSize: MAX_DISHES }).catch(() => null) : Promise.resolve({ items: [] as DishSummary[], total: 0 }),
    listSavedKitchens(),
  ]);

  if (!state.available || !dishes || !kitchens) {
    return (
      <AccountShell title={t("title")} back={back} wide>
        <p role="status" className="text-lg text-foreground/75">{ta("unavailable")}</p>
      </AccountShell>
    );
  }

  const name = (f: { nameEn: string; nameBn: string }) => localized(locale, f.nameEn, f.nameBn);
  const dietNames = Object.fromEntries((facets?.dietary ?? []).map((d) => [d.key, name(d)]));
  const cuisineNames = Object.fromEntries((facets?.cuisines ?? []).map((c) => [c.key, name(c)]));
  const palettes = Object.fromEntries((facets?.cuisines ?? []).map((c) => [c.key, c.palette ?? []]));

  if (!dishes.items.length && !kitchens.length) {
    return (
      <AccountShell title={t("title")} back={back} wide>
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <Heart aria-hidden className="mx-auto size-8 text-brand" />
          <p className="mt-4 font-display text-xl text-primary">{t("emptyTitle")}</p>
          <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("emptyBody")}</p>
          <Button asChild size="lg" className="mt-6 rounded-full px-6">
            <Link href="/discover">{t("browse")}</Link>
          </Button>
        </div>
      </AccountShell>
    );
  }

  return (
    <AccountShell title={t("title")} back={back} wide>
      <p className="-mt-2 mb-10 max-w-2xl text-foreground/75">{t("intro")}</p>
      <section aria-labelledby="saved-dishes-h">
        <h2 id="saved-dishes-h" className="font-display text-display-sm text-primary">
          {t("dishes", { count: dishes.items.length })}
        </h2>
        {dishes.items.length ? (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {dishes.items.map((d) => (
              <li key={d.slug}>
                <DishCard dish={d} palette={d.cuisineKey ? palettes[d.cuisineKey] : undefined} dietaryNames={dietNames} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-foreground/75">{t("noDishes")}</p>
        )}
        {state.dishOrder.length > MAX_DISHES ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("moreDishes", { count: state.dishOrder.length - MAX_DISHES })}</p>
        ) : null}
      </section>

      <section aria-labelledby="saved-kitchens-h" className="mt-14">
        <h2 id="saved-kitchens-h" className="font-display text-display-sm text-primary">
          {t("kitchens", { count: kitchens.length })}
        </h2>
        {kitchens.length ? (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.map((k) => (
              <li key={k.slug}>
                <KitchenCard kitchen={k} palette={palettes[k.cuisineTags[0] ?? ""]} cuisineNames={cuisineNames} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-foreground/75">{t("noKitchens")}</p>
        )}
      </section>
    </AccountShell>
  );
}
