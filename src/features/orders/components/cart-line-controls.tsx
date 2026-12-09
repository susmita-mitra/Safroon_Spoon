"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus, Trash2 } from "lucide-react";
import { setCartQuantityAction, clearCartAction, type OrderFormState } from "../actions";

const btn =
  "inline-flex size-9 items-center justify-center rounded-full ring-1 ring-border bg-background transition-colors hover:bg-muted disabled:opacity-50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** −/+ and remove for one cart line. Each button submits the target quantity. */
export function CartLineControls({ lineId, quantity, minQuantity, name }: { lineId: string; quantity: number; minQuantity: number; name: string }) {
  const t = useTranslations("orders.cart");
  const te = useTranslations("orders.errors");
  const [state, action, pending] = useActionState<OrderFormState, FormData>(setCartQuantityAction, { error: null });
  const floor = Math.max(1, minQuantity);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="lineId" value={lineId} />
      <div className="flex items-center gap-2" aria-busy={pending}>
        <button type="submit" name="quantity" value={quantity - 1} disabled={pending || quantity <= floor} className={btn} aria-label={t("decrease", { name })}>
          <Minus aria-hidden className="size-4" />
        </button>
        <span aria-hidden className="min-w-8 text-center font-bold tabular-nums">{quantity}</span>
        <span className="sr-only">{t("quantityOf", { name, count: quantity })}</span>
        <button type="submit" name="quantity" value={quantity + 1} disabled={pending || quantity >= 99} className={btn} aria-label={t("increase", { name })}>
          <Plus aria-hidden className="size-4" />
        </button>
        <button type="submit" name="quantity" value={0} disabled={pending} className={btn} aria-label={t("remove", { name })}>
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
      <p role="status" className={state.error ? "text-xs font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>
    </form>
  );
}

export function ClearCartButton() {
  const t = useTranslations("orders.cart");
  const [, action, pending] = useActionState<OrderFormState, FormData>(clearCartAction, { error: null });
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className="text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50">
        {t("clear")}
      </button>
    </form>
  );
}
