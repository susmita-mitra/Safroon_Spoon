import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice } from "@/features/marketplace/format";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { listMyOrders } from "@/server/orders/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.list");
  return { title: t("title"), robots: { index: false } };
}

/** /app/orders — the customer's orders, newest first. */
export default async function MyOrdersPage() {
  const session = await requireUser("/app/orders");
  const [t, to, locale] = await Promise.all([getTranslations("orders.list"), getTranslations("orders"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const back = { href: "/app", label: to("backToAccount") };
  if (!can(session.roles, "orders.view_own")) {
    return <AccountShell title={t("title")} back={back}><p role="status" className="text-lg text-foreground/75">{to("noPermission")}</p></AccountShell>;
  }
  const orders = await listMyOrders(session.userId);
  if (!orders) {
    return <AccountShell title={t("title")} back={back}><p role="status" className="text-lg text-foreground/75">{to("unavailable")}</p></AccountShell>;
  }
  if (!orders.length) {
    return (
      <AccountShell title={t("title")} back={back}>
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <Receipt aria-hidden className="mx-auto size-8 text-brand" />
          <p className="mt-4 font-display text-xl text-primary">{t("emptyTitle")}</p>
          <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("emptyBody")}</p>
          <Button asChild size="lg" className="mt-6 rounded-full px-6"><Link href="/discover">{t("browse")}</Link></Button>
        </div>
      </AccountShell>
    );
  }
  return (
    <AccountShell title={t("title")} back={back}>
      <ul className="space-y-3">
        {orders.map((o) => {
          const when = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: o.kitchen.timeZone }).format(new Date(o.scheduledFor));
          return (
            <li key={o.id} className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring">
              <div>
                <Link href={`/app/orders/${o.orderNumber}`} className="font-display text-lg text-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                  {o.kitchen.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  <span className="font-mono">{o.orderNumber}</span> · {t(o.fulfilment === "pickup" ? "pickupAt" : "deliveryAt", { when })}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <OrderStatusBadge status={o.status} />
                <span className="font-bold tabular-nums">{formatPrice(o.totalMinor, o.currency, intl)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </AccountShell>
  );
}
