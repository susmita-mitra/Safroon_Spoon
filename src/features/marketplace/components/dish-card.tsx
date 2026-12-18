import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InteractiveCard } from "@/components/marketing/interactive-card";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import type { DishSummary } from "@/server/catalog/queries";
import { formatPrice, localized } from "../format";
import { AvailabilityBadge } from "./availability-badge";
import { DishVisual } from "./dish-visual";
import { samplePhotoFor } from "@/content/dish-photos";
import { menuPhotoUrl } from "@/lib/storage";
import { SaveButton } from "@/features/customers/components/save-button";

export async function DishCard({
  dish,
  palette,
  dietaryNames,
  headingLevel = 3,
}: {
  dish: DishSummary;
  palette?: string[];
  dietaryNames: Record<string, string>;
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations("market.card");
  const tf = await getTranslations("market.filters");
  const locale = await getLocale();
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const H = headingLevel === 2 ? "h2" : "h3";
  const name = localized(locale, dish.name, dish.nameBn);
  const price = formatPrice(dish.priceMinor, dish.currency, intl);

  return (
    <InteractiveCard>
      <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-card shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] duration-300 hover:shadow-lift hover:ring-gold/70">
        <DishVisual slug={dish.slug} palette={palette} photo={samplePhotoFor(dish.slug, dish.isSample) ?? (dish.photoPath ? { src: menuPhotoUrl(dish.photoPath)! } : null)} className="aspect-[4/3]" />
        {dish.isSample ? (
          <Badge variant="outline" className="absolute top-3 left-3 border-dashed bg-card/90 backdrop-blur">
            {t("sample")}
          </Badge>
        ) : null}
        {/* Above the stretched link's overlay, so it stays its own control. */}
        <div className="absolute top-3 right-3 z-10">
          <SaveButton kind="dish" slug={dish.slug} name={name} variant="icon" />
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div>
            <H className="font-display text-xl leading-snug text-primary" lang={locale === "bn" && dish.nameBn ? "bn" : undefined}>
              {/* The whole card is clickable via the stretched link; text stays selectable. */}
              <Link href={`/food/${dish.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                {name}
              </Link>
            </H>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">
                {dish.kitchenName}
                {dish.kitchenCity ? ` · ${dish.kitchenArea ? `${dish.kitchenArea}, ` : ""}${dish.kitchenCity}` : ""}
              </span>
            </p>
          </div>
          {dish.dietary.length ? (
            <ul className="flex flex-wrap gap-1.5" aria-label={tf("dietary")}>
              {dish.dietary.slice(0, 3).map((d) => (
                <li key={d} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                  {dietaryNames[d] ?? d}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-auto space-y-2 pt-1">
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-foreground">
                {dish.variantCount > 1 ? t("from", { price }) : price}
              </span>
              <span className="text-xs text-muted-foreground">
                {dish.minQuantity > 1 ? t("minQty", { count: dish.minQuantity }) : t("serves", { count: dish.serves })}
              </span>
            </p>
            <AvailabilityBadge availability={dish.availability} timeZone={dish.kitchenTimeZone} city={dish.kitchenCity} />
          </div>
        </div>
      </article>
    </InteractiveCard>
  );
}
