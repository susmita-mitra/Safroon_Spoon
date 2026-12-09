import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, Info, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice, localized } from "@/features/marketplace/format";
import { CartLineControls, ClearCartButton } from "@/features/orders/components/cart-line-controls";
import { getMyCart } from "@/server/orders/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.cart");
  return { title: t("title"), robots: { index: false } };
}

/** /cart — the signed-in customer's cart (one kitchen). Prices shown are current; checkout recalculates. */
export default async function CartPage({ searchParams }: PageProps<"/cart">) {
  const sp = await searchParams;
  const session = await requireUser("/cart");
  const [t, to, locale] = await Promise.all([getTranslations("orders.cart"), getTranslations("orders"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  if (!can(session.roles, "orders.place")) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{to("noPermission")}</p></AccountShell>;
  }
  const cart = await getMyCart();
  if (!cart) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{to("unavailable")}</p></AccountShell>;
  }
  if (!cart.lines.length || !cart.kitchen || !cart.currency) {
    return (
      <AccountShell title={t("title")}>
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <ShoppingBag aria-hidden className="mx-auto size-8 text-brand" />
          <p className="mt-4 font-display text-xl text-primary">{t("emptyTitle")}</p>
          <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("emptyBody")}</p>
          <Button asChild size="lg" className="mt-6 rounded-full px-6"><Link href="/discover">{t("browse")}</Link></Button>
        </div>
      </AccountShell>
    );
  }
  const money = (m: number) => formatPrice(m, cart.currency!, intl);
  const blocked = cart.lines.some((l) => !l.available || l.quantity < l.minQuantity);

  return (
    <AccountShell title={t("title")}>
      <p className="-mt-2 mb-6 text-foreground/80">
        {t.rich("fromKitchen", {
          kitchen: cart.kitchen.name,
          link: (chunks) => <Link href={`/chefs/${cart.kitchen!.slug}`} className="font-semibold text-primary underline underline-offset-4">{chunks}</Link>,
        })}
      </p>
      {sp.reordered ? (
        <p role="status" className="mb-6 rounded-2xl bg-success p-4 text-sm font-semibold text-success-foreground">
          {t(sp.reordered === "partial" ? "reorderedPartial" : "reordered")}
        </p>
      ) : null}
      {cart.kitchen.isSample ? (
        <p className="mb-6 flex items-start gap-2 rounded-2xl border border-dashed border-primary/30 p-4 text-sm text-foreground/80">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" /> {to("sampleKitchen")}
        </p>
      ) : null}

      <ul className="divide-y divide-border rounded-3xl bg-card shadow-soft ring-1 ring-border">
        {cart.lines.map((l) => {
          const name = localized(locale, l.itemName, l.itemNameBn);
          return (
            <li key={l.lineId} className="flex flex-wrap items-start justify-between gap-4 p-5">
              <div className="min-w-0 flex-1">
                <Link href={`/food/${l.itemSlug}`} className="font-display text-lg text-primary hover:underline">{name}</Link>
                <p className="text-sm text-muted-foreground">
                  {localized(locale, l.variantName, l.variantNameBn)} · {money(l.unitPriceMinor)}
                </p>
                {l.instructions ? <p className="mt-1 text-sm text-foreground/80">{t("note", { note: l.instructions })}</p> : null}
                {!l.available ? (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-destructive"><AlertTriangle aria-hidden className="size-4" />{t("lineUnavailable")}</p>
                ) : l.quantity < l.minQuantity ? (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-destructive"><AlertTriangle aria-hidden className="size-4" />{t("belowMin", { count: l.minQuantity })}</p>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-2">
                <CartLineControls lineId={l.lineId} quantity={l.quantity} minQuantity={l.minQuantity} name={name} />
                <p className="font-bold tabular-nums">{money(l.lineTotalMinor)}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <ClearCartButton />
        <p className="text-lg">
          {t("subtotal")}: <strong className="tabular-nums">{money(cart.subtotalMinor)}</strong>
        </p>
      </div>
      <p className="mt-1 text-right text-sm text-muted-foreground">{t("feesAtCheckout")}</p>

      <div className="mt-8 flex justify-end">
        {blocked ? (
          <p role="status" className="text-sm font-medium text-destructive">{t("fixFirst")}</p>
        ) : (
          <Button asChild size="lg" className="h-12 rounded-full px-8 text-base"><Link href="/checkout">{t("checkout")}</Link></Button>
        )}
      </div>
    </AccountShell>
  );
}
