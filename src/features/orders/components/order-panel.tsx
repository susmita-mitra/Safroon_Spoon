import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ShoppingBag } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice, localized } from "@/features/marketplace/format";
import type { DishDetail } from "@/server/catalog/queries";
import { AddToCartForm } from "./add-to-cart-form";

/**
 * What this visitor can do with the dish: add it to the cart, sign in first,
 * or read why it can't be ordered right now. The database decides availability
 * again when the item is added and when the order is placed.
 */
export async function OrderPanel({ dish }: { dish: DishDetail }) {
  const [t, locale, session] = await Promise.all([getTranslations("orders.add"), getLocale(), getSession()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];

  if (!session) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/food/${dish.slug}`)}`}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ShoppingBag aria-hidden className="size-4" />
        {t("signIn")}
      </Link>
    );
  }
  if (!can(session.roles, "orders.place")) return null;

  const status = dish.availability.status;
  if (!dish.variants.length || status === "sold_out" || status === "closed" || status === "unavailable") {
    return <p role="status" className="rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">{t("notOrderable")}</p>;
  }
  return (
    <AddToCartForm
      minQuantity={dish.minQuantity}
      variants={dish.variants.map((v) => ({
        id: v.id,
        label: localized(locale, v.name, v.nameBn),
        price: formatPrice(v.priceMinor, v.currency, intl),
      }))}
    />
  );
}
