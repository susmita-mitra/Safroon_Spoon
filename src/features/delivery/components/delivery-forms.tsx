"use client";

import dynamic from "next/dynamic";
import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPicker } from "@/features/customers/components/map-picker";
import { advanceDeliveryAction, assignDeliveryAction, saveDeliverySettingsAction, type DeliveryFormState } from "../actions";
import type { DeliveryMode, DeliveryStatus } from "../constants";
import type { MapPin } from "./delivery-map";

const INIT: DeliveryFormState = { error: null };
const control = "h-10 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function keep(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
function ErrorLine({ state }: { state: DeliveryFormState }) {
  const t = useTranslations("delivery.errors");
  return <p role="alert" className={state.error ? "text-sm font-medium text-destructive" : "sr-only"}>{state.error ? t(state.error) : ""}</p>;
}

const Map = dynamic(() => import("./delivery-map"), { ssr: false, loading: () => <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" /> });
export function DeliveryMapLazy({ pins, label }: { pins: MapPin[]; label: string }) {
  return <Map pins={pins} label={label} />;
}

/** Kitchen controls for one delivery order. */
export function DeliveryControls({
  orderId,
  orderNumber,
  moves,
  mode,
  courierName,
}: {
  orderId: string;
  orderNumber: string;
  moves: ("assign" | DeliveryStatus)[];
  mode: DeliveryMode | null;
  courierName: string | null;
}) {
  const t = useTranslations("delivery");
  const [assignState, assign, assigning] = useActionState(assignDeliveryAction, INIT);
  const [state, advance, advancing] = useActionState(advanceDeliveryAction, INIT);
  const [failing, setFailing] = useState(false);
  const [assignOpen, setAssignOpen] = useState(mode === null);
  const [chosen, setChosen] = useState<DeliveryMode>(mode ?? "self");
  const uid = useId();
  if (!moves.length) return null;
  const steps = moves.filter((m): m is Exclude<DeliveryStatus, "assigned" | "failed"> => m !== "assign" && m !== "failed");
  const sim = mode === "simulated_courier";
  return (
    <div className="space-y-4">
      {steps.length || moves.includes("failed") ? (
        <form key={state.at} onSubmit={keep(advance)} className="space-y-2">
          <input type="hidden" name="orderId" value={orderId} />
          {failing ? (
            <div className="space-y-2">
              <label htmlFor={`${uid}-r`} className="block text-sm font-semibold">{t("failReason")}</label>
              <Input id={`${uid}-r`} name="note" required maxLength={300} className="h-10 rounded-xl" />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="status" value="failed" variant="destructive" size="sm" disabled={advancing} className="rounded-full">{t("confirmFailed")}</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setFailing(false)} className="rounded-full">{t("back")}</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" aria-busy={advancing}>
              {steps.map((s) => (
                <Button key={s} type="submit" name="status" value={s} size="sm" variant={s === "returned" ? "outline" : "default"} disabled={advancing} className="rounded-full">
                  {advancing ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
                  {t(sim ? "simulateStep" : "markStep", { step: t(`status.${s}`) })}<span className="sr-only"> {orderNumber}</span>
                </Button>
              ))}
              {moves.includes("failed") ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setFailing(true)} className="rounded-full">
                  {t("markFailed")}<span className="sr-only"> {orderNumber}</span>
                </Button>
              ) : null}
            </div>
          )}
          <ErrorLine state={state} />
        </form>
      ) : null}

      {moves.includes("assign") ? (
        assignOpen ? (
          <form key={assignState.at} onSubmit={keep(assign)} className="space-y-3 rounded-2xl bg-muted/60 p-4">
            <input type="hidden" name="orderId" value={orderId} />
            <fieldset>
              <legend className="text-sm font-semibold">{t("whoDelivers")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["self", "simulated_courier"] as const).map((m) => (
                  <label key={m} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm ring-1 ring-border has-[:checked]:bg-secondary has-[:checked]:font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring">
                    <input type="radio" name="mode" value={m} checked={chosen === m} onChange={() => setChosen(m)} className="size-4 accent-primary" />
                    {t(`mode.${m}`)}
                  </label>
                ))}
              </div>
              {chosen === "simulated_courier" ? <p className="mt-2 text-xs text-muted-foreground">{t("simulatedNote")}</p> : null}
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-c`} className="text-sm font-semibold">{t(chosen === "self" ? "riderName" : "courierLabel")}</label>
              <Input id={`${uid}-c`} name="courierName" maxLength={60} defaultValue={courierName ?? ""} className="h-10 rounded-xl" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={assigning} aria-busy={assigning} className="rounded-full">
                {assigning ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
                {mode ? t("reassign") : t("assign")}<span className="sr-only"> {orderNumber}</span>
              </Button>
              {mode ? <Button type="button" variant="ghost" size="sm" onClick={() => setAssignOpen(false)} className="rounded-full">{t("back")}</Button> : null}
            </div>
            <ErrorLine state={assignState} />
          </form>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={() => setAssignOpen(true)} className="rounded-full">
            {t("changeAssignment")}<span className="sr-only"> {orderNumber}</span>
          </Button>
        )
      ) : null}
    </div>
  );
}

/** Kitchen delivery settings: window length + optional private kitchen pin. */
export function DeliverySettingsForm({ businessId, windowMinutes, pin, countryCode }: { businessId: string; windowMinutes: number; pin: { lat: number; lng: number } | null; countryCode: string }) {
  const t = useTranslations("delivery.settings");
  const [state, action, pending] = useActionState(saveDeliverySettingsAction, INIT);
  const [p, setP] = useState(pin);
  const uid = useId();
  return (
    <form onSubmit={keep(action)} className="space-y-4">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="lat" value={p ? p.lat.toFixed(6) : ""} />
      <input type="hidden" name="lng" value={p ? p.lng.toFixed(6) : ""} />
      <div className="max-w-xs space-y-1.5">
        <label htmlFor={`${uid}-w`} className="text-sm font-semibold">{t("window")}</label>
        <select id={`${uid}-w`} name="windowMinutes" defaultValue={String(windowMinutes)} aria-describedby={`${uid}-w-hint`} className={control}>
          {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{t("minutes", { minutes: m })}</option>)}
        </select>
        <p id={`${uid}-w-hint`} className="text-xs text-muted-foreground">{t("windowHint")}</p>
      </div>
      <div>
        <p className="mb-2 text-sm text-muted-foreground">{t("pinHint")}</p>
        <MapPicker pin={p} countryCode={countryCode} onChange={setP} />
      </div>
      <p role="status" className={state.done && !state.error ? "text-sm font-medium text-success" : "sr-only"}>{state.done && !state.error ? t("saved") : ""}</p>
      <ErrorLine state={state} />
      <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full px-5">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        {t("save")}
      </Button>
    </form>
  );
}
