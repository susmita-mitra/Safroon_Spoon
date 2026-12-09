import { getLocale, getTranslations } from "next-intl/server";
import { DISH_PHOTOS, samplePhotoFor } from "@/content/dish-photos";
import { localized } from "@/features/marketplace/format";
import { emptyFilters } from "@/features/marketplace/search-params";
import { searchDishes } from "@/server/catalog/queries";
import { DishMarquee, type MarqueeDish } from "./dish-marquee";

/** Real, currently listed dishes (with verified photos) for the homepage marquee. Hidden if unavailable. */
export async function DishMarqueeSection() {
  const [t, locale] = await Promise.all([getTranslations("home.marquee"), getLocale()]);
  const result = await searchDishes(emptyFilters(), { slugs: Object.keys(DISH_PHOTOS), pageSize: 48 }).catch(() => null);
  const dishes: MarqueeDish[] = (result?.items ?? []).flatMap((d) => {
    const photo = samplePhotoFor(d.slug, d.isSample);
    return photo ? [{ slug: d.slug, name: localized(locale, d.name, d.nameBn), photo: photo.src, lang: locale === "bn" && d.nameBn ? "bn" : undefined }] : [];
  });
  if (dishes.length < 6) return null;
  const half = Math.ceil(dishes.length / 2);
  return <DishMarquee label={t("label")} rows={[dishes.slice(0, half), dishes.slice(half)]} />;
}
