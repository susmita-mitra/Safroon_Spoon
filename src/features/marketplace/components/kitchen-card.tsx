import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bike, MapPin, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InteractiveCard } from "@/components/marketing/interactive-card";
import { PlateArt } from "@/components/marketing/plate-art";
import { readableTextOn } from "@/lib/color";
import { SaveButton } from "@/features/customers/components/save-button";
import type { KitchenSummary } from "@/server/catalog/queries";

export async function KitchenCard({
  kitchen,
  palette,
  cuisineNames,
}: {
  kitchen: KitchenSummary;
  palette?: string[];
  cuisineNames: Record<string, string>;
}) {
  const t = await getTranslations("market");
  const p = (palette?.length === 3 ? palette : ["#26523c", "#ebb353", "#d77753"]) as unknown as readonly [string, string, string];
  const initials = kitchen.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <InteractiveCard>
      <article className="relative flex h-full flex-col rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] duration-300 hover:shadow-lift hover:ring-gold/70">
        <div className="flex items-start justify-between gap-3">
          <div className="relative size-16 shrink-0">
            <PlateArt seed={kitchen.slug} palette={p} className="size-16" />
            <span
              aria-hidden
              className="absolute inset-0 m-auto grid size-8 place-items-center rounded-full font-display text-sm font-semibold"
              style={{ background: p[0], color: readableTextOn(p[0]) }}
            >
              {initials}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {kitchen.isSample ? (
              <Badge variant="outline" className="border-dashed">
                {t("card.sample")}
              </Badge>
            ) : null}
            {/* Above the stretched link's overlay, so it stays its own control. */}
            <div className="relative z-10">
              <SaveButton kind="kitchen" slug={kitchen.slug} name={kitchen.name} variant="icon" />
            </div>
          </div>
        </div>
        <h3 className="mt-4 font-display text-xl text-primary">
          <Link href={`/chefs/${kitchen.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {kitchen.name}
          </Link>
        </h3>
        {kitchen.tagline ? <p className="mt-1 line-clamp-2 text-sm text-foreground/75">{kitchen.tagline}</p> : null}
        <p className="mt-3 flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin aria-hidden className="size-3.5" />
          {kitchen.area && kitchen.city ? `${kitchen.area}, ${kitchen.city}` : (kitchen.city ?? kitchen.countryCode)}
          <span aria-hidden>·</span>
          {t("chefs.dishCount", { count: kitchen.dishCount })}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("kitchen.cuisines")}>
          {kitchen.cuisineTags.map((c) => (
            <li key={c} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              {cuisineNames[c] ?? c}
            </li>
          ))}
        </ul>
        <p className="mt-auto flex gap-3 pt-4 text-xs font-semibold text-muted-foreground">
          {kitchen.offersPickup ? (
            <span className="inline-flex items-center gap-1">
              <ShoppingBag aria-hidden className="size-3.5" /> {t("kitchen.pickup")}
            </span>
          ) : null}
          {kitchen.offersDelivery ? (
            <span className="inline-flex items-center gap-1">
              <Bike aria-hidden className="size-3.5" /> {t("kitchen.delivery")}
            </span>
          ) : null}
        </p>
      </article>
    </InteractiveCard>
  );
}
