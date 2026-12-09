"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addToCartAction, type OrderFormState } from "../actions";
import { cn } from "@/lib/utils";

export interface VariantOption {
  id: string;
  label: string;
  price: string;
}

/**
 * Add a dish to the cart. Posts to a Server Action (works before hydration). Inputs
 * are controlled so their values survive React's post-action form reset — needed
 * for the "replace the other kitchen's cart" follow-up submit.
 */
export function AddToCartForm({ variants, minQuantity }: { variants: VariantOption[]; minQuantity: number }) {
  const t = useTranslations("orders.add");
  const te = useTranslations("orders.errors");
  const [state, action, pending] = useActionState<OrderFormState, FormData>(addToCartAction, { error: null });
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(String(Math.max(1, minQuantity)));
  const [instructions, setInstructions] = useState("");
  const qtyId = useId();
  const notesId = useId();
  const statusId = useId();

  return (
    <form action={action} className="space-y-4 rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border" aria-describedby={statusId}>
      {variants.length > 1 ? (
        <fieldset>
          <legend className="text-sm font-semibold">{t("variant")}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {variants.map((v) => (
              <label
                key={v.id}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-background px-4 py-3 text-sm transition-colors",
                  variantId === v.id ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/40",
                )}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input type="radio" name="variantId" value={v.id} checked={variantId === v.id} onChange={() => setVariantId(v.id)} className="accent-primary" />
                  {v.label}
                </span>
                <span className="font-bold tabular-nums">{v.price}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="variantId" value={variantId} />
      )}

      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor={qtyId} className="text-sm font-semibold">{t("quantity")}</Label>
          <input
            id={qtyId}
            name="quantity"
            type="number"
            inputMode="numeric"
            min={Math.max(1, minQuantity)}
            max={99}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-describedby={minQuantity > 1 ? `${qtyId}-hint` : undefined}
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-base tabular-nums focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
          {minQuantity > 1 ? <p id={`${qtyId}-hint`} className="text-xs text-muted-foreground">{t("minHint", { count: minQuantity })}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={notesId} className="text-sm font-semibold">
            {t("instructions")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
          </Label>
          <Textarea
            id={notesId}
            name="instructions"
            rows={2}
            maxLength={200}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={t("instructionsPlaceholder")}
            className="rounded-xl bg-background text-base"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="h-11 rounded-full px-6 text-base">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ShoppingBag aria-hidden className="size-4" />}
          {t("submit")}
        </Button>
        {state.error === "other_kitchen" ? (
          <Button type="submit" name="replace" value="1" variant="outline" size="lg" disabled={pending} className="h-11 rounded-full px-5">
            {t("replace")}
          </Button>
        ) : null}
      </div>

      <div id={statusId} role="status" aria-live="polite" className="text-sm">
        {state.done && !pending ? (
          <p className="flex flex-wrap items-center gap-2 font-medium text-success">
            <CheckCircle2 aria-hidden className="size-4" /> {t("added")}
            <Link href="/cart" className="font-semibold text-primary underline underline-offset-4">{t("viewCart")}</Link>
          </p>
        ) : state.error ? (
          <p className="font-medium text-destructive">
            {state.error === "other_kitchen" ? t("otherKitchen", { kitchen: state.detail ?? "" }) : te(state.error)}
          </p>
        ) : null}
      </div>
    </form>
  );
}
