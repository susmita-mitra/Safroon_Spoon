import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Bike, ChefHat, ShoppingBag } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice } from "@/features/marketplace/format";
import { KitchenStatusForm } from "@/features/orders/components/order-forms";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { isOpenStatus, nextKitchenStatuses } from "@/features/orders/status";
import { listKitchenOrders, type OrderSummary } from "@/server/orders/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders.kitchen");
  return { title: t("title"), robots: { index: false } };
}

/**
 * /app/kitchen/orders — a SIMPLE order queue for kitchen members (owner decision,
 * 2026-12-09); the Phase 3 chef dashboard replaces it. RLS returns only orders of
 * kitchens the caller belongs to; every status change is re-checked in the database.
 */
export default async function KitchenOrdersPage() {
  const session = await requireUser("/app/kitchen/orders");
  const [t, to, locale] = await Promise.all([getTranslations("orders.kitchen"), getTranslations("orders"), getLocale()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const back = { href: "/app", label: to("backToAccount") };
  if (!can(session.roles, "orders.fulfil_own")) {
    return <AccountShell title={t("title")} back={back}><NotKitchen /></AccountShell>;
  }
  const orders = await listKitchenOrders(session.userId);
  if (!orders) {
    return <AccountShell title={t("title")} back={back}><p role="status" className="text-lg text-foreground/75">{to("unavailable")}</p></AccountShell>;
  }
  const needsAction = (o: OrderSummary) => isOpenStatus(o.status) || o.refundStatus === "requested";
  const open = orders.filter(needsAction);
  const closed = orders.filter((o) => !needsAction(o)).reverse().slice(0, 30);

  const row = (o: OrderSummary) => {
    const when = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: o.kitchen.timeZone }).format(new Date(o.scheduledFor));
    const Icon = o.fulfilment === "pickup" ? ShoppingBag : Bike;
    return (
      <li key={o.id} className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href={`/app/orders/${o.orderNumber}`} className="font-mono font-semibold text-primary underline-offset-4 hover:underline">{o.orderNumber}</Link>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-foreground/80">
              <Icon aria-hidden className="size-4" /> {t(o.fulfilment === "pickup" ? "pickupAt" : "deliveryAt", { when })}
            </p>
            <p className="text-sm text-muted-foreground">{o.kitchen.name}</p>
          </div>
          <div className="flex items-center gap-3">
            <OrderStatusBadge status={o.status} />
            {o.refundStatus === "requested" ? (
              <Link href={`/app/orders/${o.orderNumber}`} className="rounded-full bg-warning px-3 py-1 text-xs font-bold text-warning-foreground underline-offset-2 hover:underline">
                {t("refundRequested")}
              </Link>
            ) : null}
            <span className="font-bold tabular-nums">{formatPrice(o.totalMinor, o.currency, intl)}</span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <KitchenStatusForm orderId={o.id} orderNumber={o.orderNumber} next={nextKitchenStatuses(o.status, o.fulfilment)} />
          {o.fulfilment === "delivery" && ["accepted", "preparing", "out_for_delivery"].includes(o.status) ? (
            <Link href={`/app/orders/${o.orderNumber}#delivery-h`} className="inline-flex h-8 items-center rounded-full border border-border px-3 text-sm font-semibold text-primary hover:bg-muted">
              {t("manageDelivery")}<span className="sr-only"> {o.orderNumber}</span>
            </Link>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <AccountShell title={t("title")} back={back}>
      <p className="-mt-2 mb-8 text-foreground/75">{t("intro")}</p>
      <section aria-labelledby="open-h">
        <h2 id="open-h" className="font-display text-xl text-primary">{t("open", { count: open.length })}</h2>
        {open.length ? (
          <ul className="mt-4 space-y-3">{open.map(row)}</ul>
        ) : (
          <div className="mt-4 rounded-3xl border border-dashed border-border p-8 text-center">
            <ChefHat aria-hidden className="mx-auto size-7 text-brand" />
            <p className="mt-3 text-foreground/75">{t("noOpen")}</p>
          </div>
        )}
      </section>
      {closed.length ? (
        <section aria-labelledby="closed-h" className="mt-12">
          <h2 id="closed-h" className="font-display text-xl text-primary">{t("closed")}</h2>
          <ul className="mt-4 space-y-3">{closed.map(row)}</ul>
        </section>
      ) : null}
    </AccountShell>
  );
}
