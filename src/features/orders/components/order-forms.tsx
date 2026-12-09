"use client";

import { useActionState, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cancelOrderAction, updateOrderStatusAction, type OrderFormState } from "../actions";
import type { OrderStatus } from "@/server/orders/queries";

/** Customer cancels a pending order (asks for confirmation first). */
export function CancelOrderForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.detail");
  const te = useTranslations("orders.errors");
  const [state, action, pending] = useActionState<OrderFormState, FormData>(cancelOrderAction, { error: null });
  const [confirming, setConfirming] = useState(false);
  const reasonId = useId();
  if (state.done) return <p role="status" className="text-sm font-medium">{t("cancelled")}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      {confirming ? (
        <>
          <label htmlFor={reasonId} className="block text-sm font-semibold">
            {t("cancelReason")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
          </label>
          <input id={reasonId} name="reason" maxLength={300} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending} aria-busy={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
              {t("confirmCancel")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)} className="rounded-full">{t("keepOrder")}</Button>
          </div>
        </>
      ) : (
        <Button type="button" variant="outline" onClick={() => setConfirming(true)} className="rounded-full">{t("cancel")}</Button>
      )}
      <p role="status" className={state.error ? "text-sm font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>
    </form>
  );
}

/** Kitchen: one button per allowed next status; rejecting asks for an optional reason. */
export function KitchenStatusForm({ orderId, next, orderNumber }: { orderId: string; next: OrderStatus[]; orderNumber: string }) {
  const t = useTranslations("orders.kitchen");
  const ts = useTranslations("orders.status");
  const te = useTranslations("orders.errors");
  const [state, action, pending] = useActionState<OrderFormState, FormData>(updateOrderStatusAction, { error: null });
  const [rejecting, setRejecting] = useState(false);
  const noteId = useId();
  if (!next.length) return null;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      {rejecting ? (
        <div className="space-y-2">
          <label htmlFor={noteId} className="block text-sm font-semibold">{t("rejectReason")}</label>
          <input id={noteId} name="note" maxLength={300} className="h-10 w-full rounded-xl border border-input bg-background px-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="status" value="rejected" variant="destructive" size="sm" disabled={pending} className="rounded-full">
              {t("confirmReject", { order: orderNumber })}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRejecting(false)} className="rounded-full">{t("back")}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2" aria-busy={pending}>
          {next.map((s) =>
            s === "rejected" ? (
              <Button key={s} type="button" variant="outline" size="sm" disabled={pending} onClick={() => setRejecting(true)} className="rounded-full">
                {t("reject")}<span className="sr-only"> {orderNumber}</span>
              </Button>
            ) : (
              <Button key={s} type="submit" name="status" value={s} size="sm" disabled={pending} className="rounded-full">
                {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
                {t("markAs", { status: ts(s) })}<span className="sr-only"> {orderNumber}</span>
              </Button>
            ),
          )}
        </div>
      )}
      <p role="status" className={state.error ? "text-sm font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>
    </form>
  );
}
