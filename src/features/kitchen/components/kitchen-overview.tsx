import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, ChefHat, ExternalLink, Star, Store } from "lucide-react";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { listKitchenOrders } from "@/server/orders/queries";
import { kitchenOrderStats, type MyKitchen } from "@/server/kitchens/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/** Dashboard overview cards for the caller's kitchens: real counts from RLS-scoped orders. */
export async function KitchenOverview({ kitchens, userId }: { kitchens: MyKitchen[]; userId: string }) {
  const [t, ts, locale, orders, supabase] = await Promise.all([
    getTranslations("dashboard.overview"),
    getTranslations("dashboard.status"),
    getLocale(),
    listKitchenOrders(userId),
    createSupabaseServerClient(),
  ]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const stats = kitchenOrderStats(orders ?? []);
  const ratings = await Promise.all(
    kitchens.map(async (k) => {
      const { data } = (await supabase?.rpc("kitchen_rating", { p_slug: k.slug })) ?? {};
      const row = (Array.isArray(data) ? data[0] : data) as { average: number | null; review_count: number } | null;
      return [k.id, row] as const;
    }),
  );
  const rating = Object.fromEntries(ratings);
  const num = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 });

  return (
    <section aria-labelledby="kitchens-h" className="mt-10">
      <h2 id="kitchens-h" className="text-sm font-bold tracking-widest text-muted-foreground uppercase">{t("kitchens")}</h2>
      <ul className="mt-3 space-y-4">
        {kitchens.map((k) => {
          const s = stats[k.slug] ?? { open: 0, today: 0, refundRequests: 0 };
          const r = rating[k.id];
          const tiles = [
            { label: t("openOrders"), value: num.format(s.open), highlight: s.open > 0 },
            { label: t("todayOrders"), value: num.format(s.today), highlight: false },
            { label: t("refunds"), value: num.format(s.refundRequests), highlight: s.refundRequests > 0 },
            { label: t("rating"), value: r?.review_count ? `${num.format(Number(r.average))} ★ (${num.format(r.review_count)})` : t("noRating"), highlight: false },
          ];
          return (
            <li key={k.id} className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-2xl text-primary">{k.name}</p>
                  <p className="text-sm text-muted-foreground">{ts(k.status)}</p>
                </div>
                {k.status === "active" ? (
                  <Link href={`/chefs/${k.slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline">
                    {ts("viewPublic")} <ExternalLink aria-hidden className="size-4" />
                  </Link>
                ) : null}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {tiles.map((tile) => (
                  <div key={tile.label} className={cn("rounded-2xl p-4", tile.highlight ? "bg-warning text-warning-foreground" : "bg-secondary text-secondary-foreground")}>
                    <dt className="text-xs font-semibold">{tile.label}</dt>
                    <dd className="mt-1 font-display text-2xl tabular-nums">{tile.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href="/app/kitchen/orders" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/85"><ChefHat aria-hidden className="size-4" />{t("manageOrders")}</Link>
                <Link href={`/app/kitchen?b=${k.id}`} className="inline-flex items-center gap-2 rounded-full bg-background px-4 py-2 text-sm font-semibold ring-1 ring-border hover:bg-secondary"><Store aria-hidden className="size-4" />{t("settings")}</Link>
                <Link href={`/app/availability?b=${k.id}`} className="inline-flex items-center gap-2 rounded-full bg-background px-4 py-2 text-sm font-semibold ring-1 ring-border hover:bg-secondary"><CalendarClock aria-hidden className="size-4" />{t("hours")}</Link>
                {r?.review_count ? <span className="inline-flex items-center gap-1 px-2 text-sm text-muted-foreground"><Star aria-hidden className="size-4" />{t("reviewsLive")}</span> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
