"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bike, Banknote, Loader2, ShoppingBag, Smartphone, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/features/auth/components/form-bits";
import { formatPrice } from "@/features/marketplace/format";
import { placeOrderAction, type OrderFormState } from "../actions";
import { PAYMENT_METHODS, isSimulatedMethod, type PaymentMethod } from "../status";
import { cn } from "@/lib/utils";

export interface SlotGroup {
  day: string;
  options: { value: string; label: string }[];
}
export interface AddressOption {
  id: string;
  label: string;
  summary: string;
  hasPhone: boolean;
  isDefault: boolean;
}

const METHOD_ICON = { cash: Banknote, bkash: Smartphone, nagad: Smartphone, card: CreditCard } as const;

/**
 * Checkout. Posts to placeOrderAction (works before hydration); totals shown here
 * are a preview — public.place_order recalculates them from current prices. The
 * idempotency key is fixed for this rendered form, so a double submit (or a retry
 * after a network error) cannot create a second order.
 */
export function CheckoutForm({
  idempotencyKey,
  canPickup,
  canDelivery,
  deliveryFeeMinor,
  subtotalMinor,
  currency,
  intlLocale,
  addresses,
  slots,
}: {
  idempotencyKey: string;
  canPickup: boolean;
  canDelivery: boolean;
  deliveryFeeMinor: number;
  subtotalMinor: number;
  currency: string;
  intlLocale: string;
  addresses: AddressOption[];
  slots: SlotGroup[];
}) {
  const t = useTranslations("orders.checkout");
  const te = useTranslations("orders.errors");
  const [state, action, pending] = useActionState<OrderFormState, FormData>(placeOrderAction, { error: null });
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">(canPickup ? "pickup" : "delivery");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? "");
  const [slot, setSlot] = useState(slots[0]?.options[0]?.value ?? "");
  const [sharePhone, setSharePhone] = useState(false);
  const [notes, setNotes] = useState("");
  const slotId = useId();
  const addrId = useId();
  const notesId = useId();
  const money = (m: number) => formatPrice(m, currency, intlLocale);
  const fee = fulfilment === "delivery" ? deliveryFeeMinor : 0;
  const selectedAddress = addresses.find((a) => a.id === addressId);
  const noSlots = slots.length === 0;

  return (
    <form action={action} className="space-y-8">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state.error ? (
        <FormAlert>{state.detail && state.error !== "address_required" ? t("itemProblem", { problem: te(state.error), item: state.detail }) : te(state.error)}</FormAlert>
      ) : null}

      <fieldset>
        <legend className="font-display text-xl text-primary">{t("fulfilment")}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(["pickup", "delivery"] as const).map((f) => {
            const enabled = f === "pickup" ? canPickup : canDelivery;
            const Icon = f === "pickup" ? ShoppingBag : Bike;
            return (
              <label
                key={f}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border bg-card p-4",
                  !enabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                  fulfilment === f ? "border-primary ring-1 ring-primary" : "border-border",
                )}
              >
                <input type="radio" name="fulfilment" value={f} disabled={!enabled} checked={fulfilment === f} onChange={() => setFulfilment(f)} className="mt-1 accent-primary" />
                <span>
                  <span className="flex items-center gap-2 font-semibold"><Icon aria-hidden className="size-4" />{t(f)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {!enabled ? t("notOffered") : f === "delivery" ? t("deliveryFee", { fee: money(deliveryFeeMinor) }) : t("pickupNote")}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {fulfilment === "delivery" ? (
        <section className="space-y-3" aria-labelledby={`${addrId}-h`}>
          <h2 id={`${addrId}-h`} className="font-display text-xl text-primary">{t("address")}</h2>
          {addresses.length ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor={addrId} className="text-sm font-semibold">{t("deliverTo")}</Label>
                <select
                  id={addrId}
                  name="addressId"
                  value={addressId}
                  onChange={(e) => setAddressId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>{a.label} — {a.summary}</option>
                  ))}
                </select>
              </div>
              {selectedAddress?.hasPhone ? (
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" name="sharePhone" checked={sharePhone} onChange={(e) => setSharePhone(e.target.checked)} className="mt-0.5 size-5 accent-primary" />
                  <span>{t("sharePhone")}</span>
                </label>
              ) : null}
              <Link href="/app/addresses/new" className="inline-block text-sm font-semibold text-primary underline underline-offset-4">{t("addAddress")}</Link>
            </>
          ) : (
            <p className="rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">
              {t("noAddress")}{" "}
              <Link href="/app/addresses/new" className="font-semibold underline underline-offset-4">{t("addAddress")}</Link>
            </p>
          )}
        </section>
      ) : null}

      <section className="space-y-1.5">
        <Label htmlFor={slotId} className="font-display text-xl text-primary">{t("when")}</Label>
        {noSlots ? (
          <p role="status" className="rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">{t("noSlots")}</p>
        ) : (
          <>
            <select
              id={slotId}
              name="scheduledFor"
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              aria-describedby={`${slotId}-hint`}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {slots.map((g) => (
                <optgroup key={g.day} label={g.day}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p id={`${slotId}-hint`} className="text-xs text-muted-foreground">{t("slotHint")}</p>
          </>
        )}
      </section>

      <fieldset>
        <legend className="font-display text-xl text-primary">{t("payment")}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {PAYMENT_METHODS.map((m) => {
            const Icon = METHOD_ICON[m];
            return (
              <label
                key={m}
                className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4", method === m ? "border-primary ring-1 ring-primary" : "border-border")}
              >
                <input type="radio" name="paymentMethod" value={m} checked={method === m} onChange={() => setMethod(m)} className="mt-1 accent-primary" />
                <span>
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    <Icon aria-hidden className="size-4" />
                    {t(`methods.${m}`)}
                    {isSimulatedMethod(m) ? (
                      <span className="rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary">{t("simulated")}</span>
                    ) : null}
                  </span>
                  <span className="block text-sm text-muted-foreground">{isSimulatedMethod(m) ? t("simulatedNote") : t(fulfilment === "pickup" ? "cashPickup" : "cashDelivery")}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor={notesId} className="text-sm font-semibold">
          {t("notes")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
        </Label>
        <Textarea id={notesId} name="notes" rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("notesPlaceholder")} className="rounded-xl bg-card text-base" />
      </div>

      <section aria-labelledby="summary-h" className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
        <h2 id="summary-h" className="font-display text-xl text-primary">{t("summary")}</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd className="tabular-nums">{money(subtotalMinor)}</dd></div>
          <div className="flex justify-between"><dt>{t("deliveryCharge")}</dt><dd className="tabular-nums">{money(fee)}</dd></div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><dt>{t("total")}</dt><dd className="tabular-nums">{money(subtotalMinor + fee)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">{t("totalNote")}</p>
        <Button
          type="submit"
          size="lg"
          disabled={pending || noSlots || (fulfilment === "delivery" && !addressId)}
          aria-busy={pending}
          className="mt-6 h-12 w-full rounded-full text-base"
        >
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {isSimulatedMethod(method) ? t("placeSimulated", { total: money(subtotalMinor + fee) }) : t("place", { total: money(subtotalMinor + fee) })}
        </Button>
      </section>
    </form>
  );
}
