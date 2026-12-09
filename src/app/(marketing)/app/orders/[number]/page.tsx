import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2, Info } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice, localized } from "@/features/marketplace/format";
import { CancelOrderForm, KitchenStatusForm } from "@/features/orders/components/order-forms";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { customerCanCancel, isSimulatedMethod, nextKitchenStatuses, progressSteps } from "@/features/orders/status";
import { getOrder } from "@/server/orders/queries";
import { cn } from "@/lib/utils";

const NUMBER = /^KK-\d{6}-[A-Z0-9]{6}$/;

export async function generateMetadata({ params }: PageProps<"/app/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  return { title: NUMBER.test(number) ? number : undefined, robots: { index: false } };
}

/**
 * One order, for the customer who placed it or the kitchen it was placed with
 * (RLS). Anyone else gets a 404 — the same as a missing order.
 */
export default async function OrderPage({ params, searchParams }: PageProps<"/app/orders/[number]">) {
  const { number } = await params;
  const sp = await searchParams;
  const session = await requireUser(`/app/orders/${encodeURIComponent(number)}`);
  if (!NUMBER.test(number)) notFound();
  const [t, to, ts, locale] = await Promise.all([getTranslations("orders.detail"), getTranslations("orders"), getTranslations("orders.status"), getLocale()]);
  const order = await getOrder(number);
  if (order === null) notFound();
  if (!order) {
    return <AccountShell title={number}><p role="status" className="text-lg text-foreground/75">{to("unavailable")}</p></AccountShell>;
  }
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const money = (m: number) => formatPrice(m, order.currency, intl);
  const isCustomer = order.customerId === session.userId;
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: order.kitchen.timeZone }).format(new Date(iso));
  const reached = new Set(order.history.map((h) => h.toStatus));
  const steps = progressSteps(order.fulfilment);
  const a = order.deliveryAddress;
  const simulated = isSimulatedMethod(order.paymentMethod);

  return (
    <AccountShell
      title={t("title", { number: order.orderNumber })}
      back={isCustomer ? { href: "/app/orders", label: t("backToOrders") } : { href: "/app/kitchen/orders", label: t("backToKitchen") }}
    >
      {sp.placed === "1" && isCustomer ? (
        <p role="status" className="mb-6 flex items-start gap-2 rounded-2xl bg-success p-4 font-semibold text-success-foreground">
          <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0" /> {t("placed")}
        </p>
      ) : null}
      {order.isDemo ? (
        <p className="mb-6 flex items-start gap-2 rounded-2xl border border-dashed border-primary/30 p-4 text-sm text-foreground/80">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" /> {to("sampleKitchen")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <OrderStatusBadge status={order.status} className="text-sm" />
        <span className="text-foreground/80">
          {t.rich("fromKitchen", {
            kitchen: order.kitchen.name,
            link: (chunks) => <Link href={`/chefs/${order.kitchen.slug}`} className="font-semibold text-primary underline underline-offset-4">{chunks}</Link>,
          })}
        </span>
      </div>
      <p className="mt-2 text-foreground/80">{t(order.fulfilment === "pickup" ? "pickupAt" : "deliveryAt", { when: fmt(order.scheduledFor) })}</p>
      {order.statusReason ? <p className="mt-2 text-sm text-foreground/80">{t("reason", { reason: order.statusReason })}</p> : null}

      {order.status !== "cancelled" && order.status !== "rejected" ? (
        <ol className="mt-8 grid gap-2 sm:grid-cols-5" aria-label={t("progress")}>
          {steps.map((s) => (
            <li key={s} aria-current={order.status === s ? "step" : undefined}
              className={cn("rounded-xl px-3 py-2 text-xs font-semibold", reached.has(s) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
              {ts(s)}
            </li>
          ))}
        </ol>
      ) : null}

      <section aria-labelledby="items-h" className="mt-10">
        <h2 id="items-h" className="font-display text-xl text-primary">{t("items")}</h2>
        <ul className="mt-3 divide-y divide-border rounded-2xl bg-card ring-1 ring-border">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-4 px-5 py-3">
              <div>
                <p className="font-medium">{i.quantity} × {localized(locale, i.itemName, i.itemNameBn)}</p>
                <p className="text-sm text-muted-foreground">{localized(locale, i.variantName, i.variantNameBn)} · {money(i.unitPriceMinor)}</p>
                {i.instructions ? <p className="text-sm text-foreground/80">{t("note", { note: i.instructions })}</p> : null}
              </div>
              <span className="font-semibold tabular-nums">{money(i.lineTotalMinor)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 text-sm">
          <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd className="tabular-nums">{money(order.subtotalMinor)}</dd></div>
          <div className="flex justify-between"><dt>{t("deliveryCharge")}</dt><dd className="tabular-nums">{money(order.deliveryFeeMinor)}</dd></div>
          <div className="flex justify-between border-t border-border pt-1 text-base font-bold"><dt>{t("total")}</dt><dd className="tabular-nums">{money(order.totalMinor)}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="pay-h" className="mt-8 rounded-2xl bg-card p-5 ring-1 ring-border">
        <h2 id="pay-h" className="font-display text-xl text-primary">{t("payment")}</h2>
        <p className="mt-2 flex flex-wrap items-center gap-2">
          {to(`checkout.methods.${order.paymentMethod}`)}
          {simulated ? <span className="rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary">{to("checkout.simulated")}</span> : null}
          <span className="text-muted-foreground">· {t(`paymentStatus.${order.paymentStatus}` as never)}</span>
        </p>
        {simulated ? <p className="mt-2 text-sm text-muted-foreground">{to("checkout.simulatedNote")}</p> : null}
      </section>

      {a ? (
        <section aria-labelledby="addr-h" className="mt-8">
          <h2 id="addr-h" className="font-display text-xl text-primary">{t("deliveryAddress")}</h2>
          <address className="mt-2 text-foreground/80 not-italic">
            {a.recipient_name}<br />
            {[a.address_line, a.area, localized(locale, a.district_name_en ?? "", a.district_name_bn ?? null) || a.city, a.postal_code].filter(Boolean).join(", ")}
            {a.landmark ? <><br />{t("landmark", { landmark: a.landmark })}</> : null}
            {a.phone ? <><br /><span dir="ltr">{a.phone}</span></> : null}
          </address>
          {a.delivery_notes ? <p className="mt-1 text-sm text-muted-foreground">{t("note", { note: a.delivery_notes })}</p> : null}
        </section>
      ) : null}
      {order.customerNotes ? <p className="mt-6 text-sm text-foreground/80">{t("customerNotes", { notes: order.customerNotes })}</p> : null}

      <section aria-labelledby="history-h" className="mt-10">
        <h2 id="history-h" className="font-display text-xl text-primary">{t("history")}</h2>
        <ol className="mt-3 space-y-2 border-l-2 border-border pl-4 text-sm">
          {order.history.map((h, idx) => (
            <li key={idx}>
              <span className="font-semibold">{ts(h.toStatus)}</span>{" "}
              <span className="text-muted-foreground">· {t(`actor.${h.actorRole}`)} · {fmt(h.createdAt)}</span>
              {h.note ? <span className="block text-foreground/80">{h.note}</span> : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-10">
        {isCustomer ? (
          customerCanCancel(order.status) ? <CancelOrderForm orderId={order.id} /> : null
        ) : (
          <KitchenStatusForm orderId={order.id} orderNumber={order.orderNumber} next={nextKitchenStatuses(order.status, order.fulfilment)} />
        )}
      </div>
    </AccountShell>
  );
}
