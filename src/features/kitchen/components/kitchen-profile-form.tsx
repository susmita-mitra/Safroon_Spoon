"use client";

import { useActionState, useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateKitchenProfileAction, type KitchenFormState } from "../actions";
import { cn } from "@/lib/utils";

export interface ProfileValues {
  businessId: string;
  currency: string;
  name: string;
  tagline: string;
  description: string;
  story: string;
  city: string;
  cuisineTags: string[];
  offersPickup: boolean;
  offersDelivery: boolean;
  deliveryFee: string; // major units, e.g. "60.00"
  leadHours: number;
  leadMinutes: number;
  dailyOrderLimit: string;
  acceptingOrders: boolean;
  temporarilyClosed: boolean;
}

function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: (a: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode; className?: string }) {
  const te = useTranslations("dashboard.errors");
  const id = useId();
  const described = [hint ? `${id}-h` : null, error ? `${id}-e` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">{label}</Label>
      {children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {hint ? <p id={`${id}-h`} className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p id={`${id}-e`} className="flex items-center gap-1.5 text-sm font-medium text-destructive">
          <AlertCircle aria-hidden className="size-3.5" />
          {te(error as never)}
        </p>
      ) : null}
    </div>
  );
}

const input = "h-11 rounded-xl bg-card text-base";

/** Kitchen profile & operations. Owners edit; staff see it read-only. Saved through an audited SQL function. */
export function KitchenProfileForm({ values, cuisines, canEdit }: { values: ProfileValues; cuisines: { key: string; name: string }[]; canEdit: boolean }) {
  const t = useTranslations("dashboard.kitchen");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(updateKitchenProfileAction, { error: null });
  const fe = state.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-10" key={JSON.stringify(values)}>
      <input type="hidden" name="businessId" value={values.businessId} />
      <input type="hidden" name="currency" value={values.currency} />
      {!canEdit ? <p role="status" className="rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">{t("readOnly")}</p> : null}

      <fieldset disabled={!canEdit} className="space-y-10 disabled:opacity-100">
        <section aria-labelledby="k-profile" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="k-profile" className="font-display text-xl text-primary">{t("profile")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("name")} error={fe.name}>{(a) => <Input {...a} name="name" defaultValue={values.name} maxLength={100} required className={input} />}</Field>
            <Field label={t("city")} error={fe.city}>{(a) => <Input {...a} name="city" defaultValue={values.city} maxLength={80} className={input} />}</Field>
          </div>
          <Field label={t("tagline")} hint={t("taglineHint")} error={fe.tagline}>{(a) => <Input {...a} name="tagline" defaultValue={values.tagline} maxLength={160} className={input} />}</Field>
          <Field label={t("description")} error={fe.description}>{(a) => <Textarea {...a} name="description" defaultValue={values.description} rows={3} maxLength={4000} className="rounded-xl bg-card text-base" />}</Field>
          <Field label={t("story")} hint={t("storyHint")} error={fe.story}>{(a) => <Textarea {...a} name="story" defaultValue={values.story} rows={4} maxLength={8000} className="rounded-xl bg-card text-base" />}</Field>
          <fieldset>
            <legend className="text-sm font-semibold">{t("cuisines")}</legend>
            <p className="text-xs text-muted-foreground">{t("cuisinesHint")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {cuisines.map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-full bg-background px-3 py-1.5 text-sm ring-1 ring-border has-[input:checked]:bg-primary has-[input:checked]:text-primary-foreground has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring">
                  <input type="checkbox" name="cuisineTags" value={c.key} defaultChecked={values.cuisineTags.includes(c.key)} className="sr-only" />
                  {c.name}
                </label>
              ))}
            </div>
            {fe.cuisineTags ? <p className="mt-1 text-sm font-medium text-destructive">{te(fe.cuisineTags as never)}</p> : null}
          </fieldset>
        </section>

        <section aria-labelledby="k-ops" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="k-ops" className="font-display text-xl text-primary">{t("operations")}</h2>
          <div className="space-y-2">
            <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name="offersPickup" defaultChecked={values.offersPickup} className="size-5 accent-primary" />{t("offersPickup")}</label>
            <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name="offersDelivery" defaultChecked={values.offersDelivery} className="size-5 accent-primary" />{t("offersDelivery")}</label>
            {fe.offersPickup ? <p className="text-sm font-medium text-destructive">{te(fe.offersPickup as never)}</p> : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("deliveryFee", { currency: values.currency })} hint={t("deliveryFeeHint")} error={fe.deliveryFee}>
              {(a) => <Input {...a} name="deliveryFee" defaultValue={values.deliveryFee} inputMode="decimal" className={input} />}
            </Field>
            <Field label={t("dailyLimit")} hint={t("dailyLimitHint")} error={fe.dailyOrderLimit}>
              {(a) => <Input {...a} name="dailyOrderLimit" type="number" min={1} max={1000} defaultValue={values.dailyOrderLimit} className={input} />}
            </Field>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-semibold">{t("leadTime")}</legend>
              <div className="flex gap-2">
                <label className="flex items-center gap-1.5 text-sm"><Input name="leadHours" type="number" min={0} max={336} defaultValue={values.leadHours} className={cn(input, "w-20")} />{t("hours")}</label>
                <label className="flex items-center gap-1.5 text-sm"><Input name="leadMinutes" type="number" min={0} max={59} step={5} defaultValue={values.leadMinutes} className={cn(input, "w-20")} />{t("minutes")}</label>
              </div>
              <p className="text-xs text-muted-foreground">{t("leadTimeHint")}</p>
            </fieldset>
          </div>
          <div className="space-y-2 border-t border-border pt-4">
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="acceptingOrders" defaultChecked={values.acceptingOrders} className="mt-0.5 size-5 accent-primary" /><span><span className="font-semibold">{t("acceptingOrders")}</span><span className="block text-muted-foreground">{t("acceptingOrdersHint")}</span></span></label>
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="temporarilyClosed" defaultChecked={values.temporarilyClosed} className="mt-0.5 size-5 accent-primary" /><span><span className="font-semibold">{t("temporarilyClosed")}</span><span className="block text-muted-foreground">{t("temporarilyClosedHint")}</span></span></label>
          </div>
        </section>
      </fieldset>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="h-11 rounded-full px-6">
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {t("save")}
          </Button>
          <p role="status" className="text-sm font-medium">
            {state.done && !pending ? (
              <span className="inline-flex items-center gap-1.5 text-success"><CheckCircle2 aria-hidden className="size-4" />{t("saved")}</span>
            ) : state.error ? (
              <span className="text-destructive">{te(state.error)}</span>
            ) : null}
          </p>
        </div>
      ) : null}
    </form>
  );
}
