import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { getDeliveryTracking } from "@/server/delivery/queries";
import { DELIVERY_STEPS, nextDeliveryMoves } from "../constants";
import { DeliveryControls, DeliveryMapLazy } from "./delivery-forms";
import type { MapPin } from "./delivery-map";

/** Delivery section of an order page — for its customer and the kitchen (delivery_tracking re-checks). */
export async function DeliveryPanel({
  orderId,
  orderNumber,
  orderStatus,
  isKitchen,
  intl,
  timeZone,
}: {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  isKitchen: boolean;
  intl: string;
  timeZone: string;
}) {
  const [t, tracking] = await Promise.all([getTranslations("delivery"), getDeliveryTracking(orderId)]);
  if (!tracking) return null;
  const d = tracking.delivery;
  const time = (iso: string) => new Intl.DateTimeFormat(intl, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));
  const stamp = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));
  const reached = new Set(tracking.events.map((e) => e.status));
  const pins: MapPin[] = [
    ...(tracking.kitchenPin ? [{ ...tracking.kitchenPin, kind: "kitchen" as const, label: t("map.kitchen") }] : []),
    ...(tracking.dropoffPin ? [{ ...tracking.dropoffPin, kind: "dropoff" as const, label: t("map.dropoff") }] : []),
  ];
  const moves = isKitchen ? nextDeliveryMoves(d?.status ?? null, orderStatus) : [];

  return (
    <section aria-labelledby="delivery-h" className="mt-8 space-y-4 rounded-2xl bg-card p-5 ring-1 ring-border">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="delivery-h" className="font-display text-xl text-primary">{t("title")}</h2>
        {d?.isSimulated ? <span className="rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary">{t("simulated")}</span> : null}
      </div>
      {d ? (
        <>
          <p className="text-sm text-foreground/80">
            {t(`mode.${d.mode}`)}{d.courierName ? ` · ${d.courierName}` : ""} · {t("window", { from: time(d.windowStart), to: time(d.windowEnd) })}
            {d.attempts > 1 ? ` · ${t("attempt", { n: d.attempts })}` : ""}
          </p>
          {d.isSimulated ? <p className="text-xs text-muted-foreground">{t("simulatedNote")}</p> : null}
          {d.status === "failed" || d.status === "returned" ? (
            <p role="status" className="rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">
              {t(`status.${d.status}`)}{d.failureReason ? ` — ${d.failureReason}` : ""}
            </p>
          ) : (
            <ol className="grid gap-2 sm:grid-cols-4" aria-label={t("progress")}>
              {DELIVERY_STEPS.map((s) => (
                <li key={s} aria-current={d.status === s ? "step" : undefined}
                  className={cn("rounded-xl px-3 py-2 text-xs font-semibold", reached.has(s) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  {t(`status.${s}`)}
                </li>
              ))}
            </ol>
          )}
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">{t("timeline")}</summary>
            <ol className="mt-2 space-y-1 border-l-2 border-border pl-4 text-sm">
              {tracking.events.map((e, i) => (
                <li key={i}><span className="font-semibold">{t(`status.${e.status}`)}</span> <span className="text-muted-foreground">· {stamp(e.at)}</span>{e.note ? <span className="block text-foreground/80">{e.note}</span> : null}</li>
              ))}
            </ol>
          </details>
        </>
      ) : (
        <p className="text-sm text-foreground/80">{t(isKitchen ? "notAssignedKitchen" : "notAssigned")}</p>
      )}
      {pins.length ? (
        <div>
          <DeliveryMapLazy pins={pins} label={t("map.label")} />
          <p className="mt-1 text-xs text-muted-foreground">{t(pins.length > 1 ? "map.note" : "map.noteOne")}</p>
        </div>
      ) : null}
      {isKitchen ? <DeliveryControls orderId={orderId} orderNumber={orderNumber} moves={moves} mode={d?.mode ?? null} courierName={d?.courierName ?? null} /> : null}
    </section>
  );
}
