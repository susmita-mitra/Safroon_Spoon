import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Info } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { localized } from "@/features/marketplace/format";
import { CheckoutForm, type SlotGroup } from "@/features/orders/components/checkout-form";
import { getCheckoutSlots, getMyCart } from "@/server/orders/queries";
import { listBdDistricts, listMyAddresses } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.checkout");
  return { title: t("title"), robots: { index: false } };
}

/** /checkout — confirm fulfilment, time, address and (cash or simulated) payment for the cart. */
export default async function CheckoutPage() {
  const session = await requireUser("/checkout");
  const [t, to, locale] = await Promise.all([getTranslations("orders.checkout"), getTranslations("orders"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  if (!can(session.roles, "orders.place")) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{to("noPermission")}</p></AccountShell>;
  }
  const cart = await getMyCart();
  if (cart && (!cart.lines.length || !cart.kitchen)) redirect("/cart");
  const [slots, addresses, divisions] = await Promise.all([getCheckoutSlots(48), listMyAddresses(), listBdDistricts()]);
  if (!cart || !cart.kitchen || !cart.currency || !slots) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{to("unavailable")}</p></AccountShell>;
  }
  if (cart.lines.some((l) => !l.available || l.quantity < l.minQuantity)) redirect("/cart");

  const tz = cart.kitchen.timeZone;
  const dayFmt = new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "long", timeZone: tz });
  const timeFmt = new Intl.DateTimeFormat(intl, { hour: "numeric", minute: "2-digit", timeZone: tz });
  const groups: SlotGroup[] = [];
  for (const iso of slots) {
    const day = dayFmt.format(new Date(iso));
    const g = groups.at(-1)?.day === day ? groups.at(-1)! : (groups.push({ day, options: [] }), groups.at(-1)!);
    g.options.push({ value: iso, label: timeFmt.format(new Date(iso)) });
  }
  const districtName = new Map((divisions ?? []).flatMap((d) => d.districts.map((x) => [x.key, localized(locale, x.nameEn, x.nameBn)] as const)));

  return (
    <AccountShell title={t("title")} back={{ href: "/cart", label: t("back") }}>
      <p className="-mt-2 mb-2 text-foreground/80">
        {t.rich("fromKitchen", {
          kitchen: cart.kitchen.name,
          link: (chunks) => <Link href={`/chefs/${cart.kitchen!.slug}`} className="font-semibold text-primary underline underline-offset-4">{chunks}</Link>,
        })}
      </p>
      <p className="mb-8 text-sm text-muted-foreground">{t("timesIn", { timeZone: tz })}</p>
      {cart.kitchen.isSample ? (
        <p className="mb-8 flex items-start gap-2 rounded-2xl border border-dashed border-primary/30 p-4 text-sm text-foreground/80">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" /> {to("sampleKitchen")}
        </p>
      ) : null}
      <CheckoutForm
        idempotencyKey={crypto.randomUUID()}
        canPickup={cart.kitchen.offersPickup && cart.lines.every((l) => l.itemOffersPickup)}
        canDelivery={cart.kitchen.offersDelivery && cart.lines.every((l) => l.itemOffersDelivery)}
        deliveryFeeMinor={cart.kitchen.deliveryFeeMinor}
        subtotalMinor={cart.subtotalMinor}
        currency={cart.currency}
        intlLocale={intl}
        slots={groups}
        addresses={(addresses ?? []).map((a) => ({
          id: a.id,
          label: a.label,
          isDefault: a.isDefault,
          hasPhone: Boolean(a.phone),
          summary: [a.addressLine, a.area, a.districtKey ? districtName.get(a.districtKey) : a.city].filter(Boolean).join(", "),
        }))}
      />
    </AccountShell>
  );
}
