"use client";

import { startTransition, useActionState, useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  acceptQuoteAction,
  advanceBookingAction,
  cancelInquiryAction,
  confirmBookingAction,
  declineInquiryAction,
  deletePackageAction,
  markReviewingAction,
  postMessageAction,
  recordPaymentAction,
  saveCateringProfileAction,
  savePackageAction,
  sendQuoteAction,
  setPackagePublishedAction,
  submitInquiryAction,
  type CateringFormState,
} from "../actions";
import { DELIVERY_PREFS, EVENT_TYPES, SERVICE_STYLES, type EventType } from "../constants";

const INIT: CateringFormState = { error: null };

/**
 * Submit without React's automatic form reset, so a validation error never wipes what
 * the user typed. (Forms that should clear after success re-key on the server's `at`.)
 */
function keep(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function FormError({ state }: { state: CateringFormState }) {
  const t = useTranslations("catering.errors");
  return (
    <p role="alert" aria-live="assertive" className={state.error ? "rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive" : "sr-only"}>
      {state.error ? t(state.error) : ""}
    </p>
  );
}

/** Labelled field with an accessible error message. */
function Field({ id, label, hint, error, children, className }: { id: string; label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  const t = useTranslations("catering.fieldErrors");
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <p id={`${id}-err`} className="text-xs font-medium text-destructive">{t(error)}</p> : null}
    </div>
  );
}
const describe = (id: string, hint?: string, error?: string) =>
  [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;

function Submit({ pending, children, className, variant }: { pending: boolean; children: ReactNode; className?: string; variant?: "default" | "outline" | "ghost" | "destructive" }) {
  return (
    <Button type="submit" size="lg" variant={variant} disabled={pending} aria-busy={pending} className={cn("rounded-full px-6", className)}>
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
      {children}
    </Button>
  );
}

// ---------------------------------------------------------------- kitchen: settings
export function CateringProfileForm({
  businessId,
  profile,
}: {
  businessId: string;
  profile: { acceptsCatering: boolean; minGuests: number; maxGuests: number; leadDays: number; eventTypes: EventType[]; note: string | null } | null;
}) {
  const t = useTranslations("catering.kitchen");
  const te = useTranslations("catering.eventTypes");
  const [state, action, pending] = useActionState(saveCateringProfileAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={keep(action)} className="space-y-5 rounded-3xl bg-card p-6 ring-1 ring-border" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`} className="font-display text-xl text-primary">{t("profileTitle")}</h2>
      <input type="hidden" name="businessId" value={businessId} />
      <label className="flex items-start gap-3 rounded-2xl bg-muted/60 p-4">
        <input type="checkbox" name="acceptsCatering" defaultChecked={profile?.acceptsCatering ?? false} className="mt-1 size-5 accent-primary" />
        <span>
          <span className="block font-semibold text-foreground">{t("accepts")}</span>
          <span className="block text-sm text-muted-foreground">{t("acceptsHint")}</span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`${uid}-min`} label={t("minGuests")} error={fe.minGuests}>
          <Input id={`${uid}-min`} name="minGuests" type="number" min={1} max={5000} required defaultValue={profile?.minGuests ?? 10} aria-invalid={Boolean(fe.minGuests)} aria-describedby={describe(`${uid}-min`, undefined, fe.minGuests)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-max`} label={t("maxGuests")} error={fe.maxGuests}>
          <Input id={`${uid}-max`} name="maxGuests" type="number" min={1} max={5000} required defaultValue={profile?.maxGuests ?? 200} aria-invalid={Boolean(fe.maxGuests)} aria-describedby={describe(`${uid}-max`, undefined, fe.maxGuests)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-lead`} label={t("leadDays")} error={fe.leadDays}>
          <Input id={`${uid}-lead`} name="leadDays" type="number" min={0} max={180} required defaultValue={profile?.leadDays ?? 3} aria-invalid={Boolean(fe.leadDays)} aria-describedby={describe(`${uid}-lead`, undefined, fe.leadDays)} className="h-11 rounded-xl" />
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-foreground">{t("eventTypes")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {EVENT_TYPES.map((e) => (
            <label key={e} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-muted/60 px-3 py-1.5 text-sm has-[:checked]:bg-secondary has-[:checked]:font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring">
              <input type="checkbox" name="eventTypes" value={e} defaultChecked={profile?.eventTypes.includes(e) ?? false} className="size-4 accent-primary" />
              {te(e)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id={`${uid}-note`} label={t("note")} hint={t("noteHint")} error={fe.note}>
        <Textarea id={`${uid}-note`} name="note" maxLength={1000} rows={3} defaultValue={profile?.note ?? ""} aria-describedby={describe(`${uid}-note`, t("noteHint"), fe.note)} className="rounded-xl" />
      </Field>
      <FormError state={state} />
      <div className="flex items-center gap-3">
        <Submit pending={pending}>{t("save")}</Submit>
        {state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{t("saved")}</p> : null}
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- kitchen: packages
export interface PackageFormValues {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  items: string;
  price: string;
  minGuests: number;
  maxGuests: string;
}

export function PackageForm({ businessId, currency, initial, onDoneLabel }: { businessId: string; currency: string; initial?: PackageFormValues; onDoneLabel?: string }) {
  const t = useTranslations("catering.packages");
  const [state, action, pending] = useActionState(savePackageAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={keep(action)} className="space-y-4" key={state.done && !initial ? state.at : "form"}>
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="currency" value={currency} />
      <input type="hidden" name="packageId" value={initial?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-name`} label={t("name")} error={fe.name}>
          <Input id={`${uid}-name`} name="name" required minLength={2} maxLength={80} defaultValue={initial?.name} aria-invalid={Boolean(fe.name)} aria-describedby={describe(`${uid}-name`, undefined, fe.name)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-nameBn`} label={t("nameBn")} error={fe.nameBn}>
          <Input id={`${uid}-nameBn`} name="nameBn" lang="bn" maxLength={80} defaultValue={initial?.nameBn} className="h-11 rounded-xl" />
        </Field>
      </div>
      <Field id={`${uid}-desc`} label={t("description")} error={fe.description}>
        <Textarea id={`${uid}-desc`} name="description" maxLength={1000} rows={2} defaultValue={initial?.description} className="rounded-xl" />
      </Field>
      <Field id={`${uid}-items`} label={t("items")} hint={t("itemsHint")} error={fe.items}>
        <Textarea id={`${uid}-items`} name="items" rows={4} defaultValue={initial?.items} aria-describedby={describe(`${uid}-items`, t("itemsHint"), fe.items)} className="rounded-xl" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`${uid}-price`} label={t("price", { currency })} error={fe.price}>
          <Input id={`${uid}-price`} name="price" inputMode="decimal" required defaultValue={initial?.price} placeholder="550" aria-invalid={Boolean(fe.price)} aria-describedby={describe(`${uid}-price`, undefined, fe.price)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-min`} label={t("minGuests")} error={fe.minGuests}>
          <Input id={`${uid}-min`} name="minGuests" type="number" min={1} max={5000} required defaultValue={initial?.minGuests ?? 10} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-max`} label={t("maxGuests")} hint={t("maxHint")} error={fe.maxGuests}>
          <Input id={`${uid}-max`} name="maxGuests" type="number" min={1} max={5000} defaultValue={initial?.maxGuests} aria-describedby={describe(`${uid}-max`, t("maxHint"), fe.maxGuests)} className="h-11 rounded-xl" />
        </Field>
      </div>
      <FormError state={state} />
      <div className="flex items-center gap-3">
        <Submit pending={pending}>{initial ? t("save") : t("create")}</Submit>
        {state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{onDoneLabel ?? t("saved")}</p> : null}
      </div>
    </form>
  );
}

function HiddenActionButton({
  action,
  fields,
  label,
  srLabel,
  variant = "outline",
  icon,
}: {
  action: (prev: CateringFormState, fd: FormData) => Promise<CateringFormState>;
  fields: Record<string, string>;
  label: string;
  srLabel?: string;
  variant?: "default" | "outline" | "ghost" | "destructive";
  icon?: ReactNode;
}) {
  const te = useTranslations("catering.errors");
  const [state, formAction, pending] = useActionState(action, INIT);
  return (
    <form onSubmit={keep(formAction)} className="space-y-1">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : icon}
        {label}
        {srLabel ? <span className="sr-only"> {srLabel}</span> : null}
      </Button>
      <p role="status" className={state.error ? "text-xs font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>
    </form>
  );
}

export function PackageControls({ packageId, published, name }: { packageId: string; published: boolean; name: string }) {
  const t = useTranslations("catering.packages");
  return (
    <div className="flex flex-wrap items-start gap-2">
      <HiddenActionButton action={setPackagePublishedAction} fields={{ packageId, publish: published ? "0" : "1" }} label={published ? t("unpublish") : t("publish")} srLabel={name} variant={published ? "outline" : "default"} />
      <HiddenActionButton action={deletePackageAction} fields={{ packageId }} label={t("delete")} srLabel={name} variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} />
    </div>
  );
}

// ---------------------------------------------------------------- customer: request form
export function InquiryForm({
  businessId,
  currency,
  minGuests,
  maxGuests,
  minDate,
  maxDate,
  packages,
  initialPackage,
  defaultCity,
}: {
  businessId: string;
  currency: string;
  minGuests: number;
  maxGuests: number;
  minDate: string;
  maxDate: string;
  packages: { id: string; label: string }[];
  initialPackage?: string;
  defaultCity?: string;
}) {
  const t = useTranslations("catering.request");
  const tc = useTranslations("catering");
  const [state, action, pending] = useActionState(submitInquiryAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => fe[k];
  return (
    <form onSubmit={keep(action)} className="space-y-6">
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="currency" value={currency} />
      {packages.length ? (
        <Field id={`${uid}-pkg`} label={t("package")}>
          <select id={`${uid}-pkg`} name="packageId" defaultValue={initialPackage ?? ""} className={control}>
            <option value="">{t("noPackage")}</option>
            {packages.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-type`} label={t("eventType")} error={err("eventType")}>
          <select id={`${uid}-type`} name="eventType" required defaultValue="" aria-invalid={Boolean(err("eventType"))} aria-describedby={describe(`${uid}-type`, undefined, err("eventType"))} className={control}>
            <option value="" disabled>{t("choose")}</option>
            {EVENT_TYPES.map((e) => <option key={e} value={e}>{tc(`eventTypes.${e}`)}</option>)}
          </select>
        </Field>
        <Field id={`${uid}-guests`} label={t("guestCount")} hint={t("guestHint", { min: minGuests, max: maxGuests })} error={err("guestCount")}>
          <Input id={`${uid}-guests`} name="guestCount" type="number" required min={minGuests} max={maxGuests} aria-invalid={Boolean(err("guestCount"))} aria-describedby={describe(`${uid}-guests`, "h", err("guestCount"))} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-date`} label={t("eventDate")} hint={t("dateHint")} error={err("eventDate")}>
          <Input id={`${uid}-date`} name="eventDate" type="date" required min={minDate} max={maxDate} aria-invalid={Boolean(err("eventDate"))} aria-describedby={describe(`${uid}-date`, "h", err("eventDate"))} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-time`} label={t("eventTime")} error={err("eventTime")}>
          <Input id={`${uid}-time`} name="eventTime" type="time" className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-city`} label={t("city")} error={err("city")}>
          <Input id={`${uid}-city`} name="city" required maxLength={80} defaultValue={defaultCity} autoComplete="address-level2" aria-invalid={Boolean(err("city"))} aria-describedby={describe(`${uid}-city`, undefined, err("city"))} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-venue`} label={t("venue")} hint={t("venueHint")} error={err("venue")}>
          <Input id={`${uid}-venue`} name="venue" maxLength={200} aria-describedby={describe(`${uid}-venue`, "h", err("venue"))} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-style`} label={t("serviceStyle")}>
          <select id={`${uid}-style`} name="serviceStyle" defaultValue="buffet" className={control}>
            {SERVICE_STYLES.map((s) => <option key={s} value={s}>{tc(`serviceStyles.${s}`)}</option>)}
          </select>
        </Field>
        <Field id={`${uid}-deliv`} label={t("deliveryPreference")}>
          <select id={`${uid}-deliv`} name="deliveryPreference" defaultValue="on_site" className={control}>
            {DELIVERY_PREFS.map((s) => <option key={s} value={s}>{tc(`deliveryPrefs.${s}`)}</option>)}
          </select>
        </Field>
        <Field id={`${uid}-budget`} label={t("budget")} hint={t("budgetHint", { currency })} error={err("budget")}>
          <Input id={`${uid}-budget`} name="budget" inputMode="decimal" aria-invalid={Boolean(err("budget"))} aria-describedby={describe(`${uid}-budget`, "h", err("budget"))} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-cuisine`} label={t("cuisine")} error={err("cuisine")}>
          <Input id={`${uid}-cuisine`} name="cuisine" maxLength={80} className="h-11 rounded-xl" />
        </Field>
      </div>
      <Field id={`${uid}-diet`} label={t("dietary")} hint={t("dietaryHint")} error={err("dietary")}>
        <Textarea id={`${uid}-diet`} name="dietary" maxLength={500} rows={2} aria-describedby={describe(`${uid}-diet`, "h", err("dietary"))} className="rounded-xl" />
      </Field>
      <Field id={`${uid}-instr`} label={t("instructions")} error={err("instructions")}>
        <Textarea id={`${uid}-instr`} name="instructions" maxLength={2000} rows={4} className="rounded-xl" />
      </Field>
      <p className="text-sm text-muted-foreground">{t("privacy")}</p>
      <FormError state={state} />
      <Submit pending={pending} className="w-full sm:w-auto"><Send aria-hidden className="size-4" />{pending ? t("submitting") : t("submit")}</Submit>
    </form>
  );
}

// ---------------------------------------------------------------- kitchen: quote builder
interface Line { key: number; kind: "per_person" | "fixed" | "extra"; label: string; quantity: string; unit: string }

/** Integer preview of the quote (minor units, half-up deposit) — the SQL recalculates and is authoritative. */
function previewMinor(value: string, digits: number) {
  const m = /^(\d{1,10})(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(digits, "0");
  if (frac.length > digits) return null;
  return Number(m[1]) * 10 ** digits + Number(frac || "0");
}

export function QuoteBuilder({
  inquiryId,
  currency,
  minorDigits,
  intlLocale,
  guestCount,
  maxValidUntil,
  minValidUntil,
  defaultValidUntil,
  seed,
  revising,
}: {
  inquiryId: string;
  currency: string;
  minorDigits: number;
  intlLocale: string;
  guestCount: number;
  minValidUntil: string;
  maxValidUntil: string;
  defaultValidUntil: string;
  seed: { kind: Line["kind"]; label: string; quantity: number; unit: string }[];
  revising: boolean;
}) {
  const t = useTranslations("catering.builder");
  const tk = useTranslations("catering.quote.kinds");
  const [state, action, pending] = useActionState(sendQuoteAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  const [guests, setGuests] = useState(String(guestCount));
  const [lines, setLines] = useState<Line[]>(() =>
    (seed.length ? seed : [{ kind: "per_person" as const, label: "", quantity: 1, unit: "" }]).map((s, i) => ({ key: i, kind: s.kind, label: s.label, quantity: String(s.quantity), unit: s.unit })),
  );
  const [discount, setDiscount] = useState("");
  const [deposit, setDeposit] = useState("30");
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const g = Math.max(0, Math.trunc(Number(guests) || 0));
  const fmt = (minor: number) => new Intl.NumberFormat(intlLocale, { style: "currency", currency, minimumFractionDigits: minorDigits, maximumFractionDigits: minorDigits }).format(minor / 10 ** minorDigits);
  const lineTotal = (l: Line) => {
    const u = previewMinor(l.unit, minorDigits);
    const q = l.kind === "per_person" ? g : Math.trunc(Number(l.quantity) || 0);
    return u === null ? null : u * q;
  };
  const subtotal = lines.reduce((s, l) => s + (lineTotal(l) ?? 0), 0);
  const disc = discount ? previewMinor(discount, minorDigits) ?? 0 : 0;
  const total = subtotal - disc;
  const pct = Math.min(100, Math.max(0, Math.trunc(Number(deposit) || 0)));
  const dep = total > 0 ? Math.floor((total * pct + 50) / 100) : 0;
  const payload = JSON.stringify(lines.map((l) => ({ kind: l.kind, label: l.label, quantity: l.kind === "per_person" ? g || 1 : Number(l.quantity) || 1, unit: l.unit })));

  return (
    <form onSubmit={keep(action)} className="space-y-5 rounded-3xl bg-card p-6 ring-1 ring-border" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`} className="font-display text-xl text-primary">{revising ? t("titleRevise") : t("title")}</h2>
      <input type="hidden" name="inquiryId" value={inquiryId} />
      <input type="hidden" name="currency" value={currency} />
      <input type="hidden" name="lines" value={payload} />
      <Field id={`${uid}-guests`} label={t("guestCount")} error={fe.guestCount} className="max-w-48">
        <Input id={`${uid}-guests`} name="guestCount" type="number" min={1} max={5000} required value={guests} onChange={(e) => setGuests(e.target.value)} className="h-11 rounded-xl" />
      </Field>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-foreground">{t("lines")}</legend>
        {lines.map((l, i) => {
          const lt = lineTotal(l);
          return (
            <div key={l.key} className="grid gap-2 rounded-2xl bg-muted/50 p-3 sm:grid-cols-[9rem_1fr_6rem_8rem_auto] sm:items-end">
              <div className="space-y-1">
                <label htmlFor={`${uid}-k${l.key}`} className="text-xs font-semibold text-muted-foreground">{t("kind")}</label>
                <select id={`${uid}-k${l.key}`} value={l.kind} onChange={(e) => update(l.key, { kind: e.target.value as Line["kind"] })} className={cn(control, "h-10")}>
                  {(["per_person", "fixed", "extra"] as const).map((k) => <option key={k} value={k}>{tk(k)}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor={`${uid}-l${l.key}`} className="text-xs font-semibold text-muted-foreground">{t("label")}</label>
                <Input id={`${uid}-l${l.key}`} value={l.label} maxLength={120} required onChange={(e) => update(l.key, { label: e.target.value })} className="h-10 rounded-xl" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${uid}-q${l.key}`} className="text-xs font-semibold text-muted-foreground">{t("qty")}</label>
                {l.kind === "per_person" ? (
                  <p id={`${uid}-q${l.key}`} className="flex h-10 items-center text-sm text-foreground/80">{t("perGuest", { count: g })}</p>
                ) : (
                  <Input id={`${uid}-q${l.key}`} type="number" min={1} max={100000} value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} className="h-10 rounded-xl" />
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor={`${uid}-u${l.key}`} className="text-xs font-semibold text-muted-foreground">{t("unit", { currency })}</label>
                <Input id={`${uid}-u${l.key}`} inputMode="decimal" required value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value })} aria-invalid={l.unit !== "" && lt === null} className="h-10 rounded-xl" />
              </div>
              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                <span className="text-sm font-semibold tabular-nums">{lt === null ? "—" : fmt(lt)}</span>
                <Button type="button" variant="ghost" size="icon" disabled={lines.length < 2} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label={t("removeLine", { n: i + 1 })} className="rounded-full">
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" size="sm" disabled={lines.length >= 40} onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, kind: "extra", label: "", quantity: "1", unit: "" }])} className="rounded-full">
          <Plus aria-hidden className="size-4" />{t("addLine")}
        </Button>
        {fe.lines ? <p className="text-xs font-medium text-destructive">{t("linesInvalid")}</p> : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`${uid}-disc`} label={t("discount", { currency })} error={fe.discount}>
          <Input id={`${uid}-disc`} name="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-describedby={describe(`${uid}-disc`, undefined, fe.discount)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-dep`} label={t("depositPercent")} error={fe.depositPercent}>
          <Input id={`${uid}-dep`} name="depositPercent" type="number" min={0} max={100} required value={deposit} onChange={(e) => setDeposit(e.target.value)} className="h-11 rounded-xl" />
        </Field>
        <Field id={`${uid}-valid`} label={t("validUntil")} error={fe.validUntil}>
          <Input id={`${uid}-valid`} name="validUntil" type="date" required min={minValidUntil} max={maxValidUntil} defaultValue={defaultValidUntil} className="h-11 rounded-xl" />
        </Field>
      </div>
      <Field id={`${uid}-note`} label={t("note")} error={fe.note}>
        <Textarea id={`${uid}-note`} name="note" maxLength={1000} rows={3} className="rounded-xl" />
      </Field>
      <div className="grain relative overflow-hidden rounded-2xl bg-ink p-5 text-cream" aria-live="polite">
        <p className="text-xs font-bold tracking-widest text-gold-soft uppercase">{t("preview")}</p>
        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm sm:grid-cols-4">
          <dt className="text-cream-muted">{t("subtotal")}</dt><dd className="tabular-nums">{fmt(subtotal)}</dd>
          <dt className="text-cream-muted">{t("total")}</dt><dd className="font-bold tabular-nums">{fmt(total)}</dd>
          <dt className="text-cream-muted">{t("deposit", { percent: pct })}</dt><dd className="tabular-nums">{fmt(dep)}</dd>
          <dt className="text-cream-muted">{t("perHead")}</dt><dd className="tabular-nums">{g > 0 && total > 0 ? fmt(Math.round(total / g)) : "—"}</dd>
        </dl>
        <p className="mt-3 text-xs text-cream-muted">{t("previewNote")}</p>
      </div>
      <FormError state={state} />
      <div className="flex items-center gap-3">
        <Submit pending={pending}><Send aria-hidden className="size-4" />{pending ? t("sending") : t("send")}</Submit>
        {state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{t("sent")}</p> : null}
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- both: message thread composer
export function MessageForm({ inquiryId }: { inquiryId: string }) {
  const t = useTranslations("catering.thread");
  const [state, action, pending] = useActionState(postMessageAction, INIT);
  const uid = useId();
  return (
    <form onSubmit={keep(action)} className="mt-4 space-y-2" key={state.done ? state.at : "compose"}>
      <input type="hidden" name="inquiryId" value={inquiryId} />
      <label htmlFor={`${uid}-body`} className="text-sm font-semibold text-foreground">{t("label")}</label>
      <Textarea id={`${uid}-body`} name="body" required maxLength={2000} rows={3} className="rounded-xl" />
      <FormError state={state} />
      <Submit pending={pending} variant="outline"><Send aria-hidden className="size-4" />{pending ? t("sending") : t("send")}</Submit>
    </form>
  );
}

// ---------------------------------------------------------------- customer: accept / cancel
export function AcceptQuoteForm({ quoteId, depositLabel }: { quoteId: string; depositLabel: string }) {
  const t = useTranslations("catering.accept");
  const [state, action, pending] = useActionState(acceptQuoteAction, INIT);
  const [method, setMethod] = useState<"simulated_online" | "cash">("simulated_online");
  return (
    <form onSubmit={keep(action)} className="space-y-4 rounded-3xl bg-card p-6 shadow-soft ring-1 ring-gold/60">
      <h2 className="font-display text-xl text-primary">{t("title")}</h2>
      <p className="text-sm text-foreground/80">{t("body")}</p>
      <input type="hidden" name="quoteId" value={quoteId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-foreground">{t("method", { deposit: depositLabel })}</legend>
        {(["simulated_online", "cash"] as const).map((m) => (
          <label key={m} className="flex cursor-pointer items-start gap-3 rounded-2xl bg-muted/60 p-3 has-[:checked]:bg-secondary has-[:checked]:ring-1 has-[:checked]:ring-primary/30 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring">
            <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="mt-1 size-4 accent-primary" />
            <span>
              <span className="block font-semibold text-foreground">{t(m === "cash" ? "cash" : "simulated")}</span>
              <span className="block text-xs text-muted-foreground">{t(m === "cash" ? "cashHint" : "simulatedHint")}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormError state={state} />
      <Submit pending={pending}>{t("submit")}</Submit>
      {state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{t("done")}</p> : null}
    </form>
  );
}

export function CancelInquiryButton({ inquiryId }: { inquiryId: string }) {
  const t = useTranslations("catering.mine");
  return <HiddenActionButton action={cancelInquiryAction} fields={{ inquiryId }} label={t("cancel")} variant="ghost" />;
}

// ---------------------------------------------------------------- kitchen: inquiry actions
export function ReviewButton({ inquiryId }: { inquiryId: string }) {
  const t = useTranslations("catering.kitchen");
  return <HiddenActionButton action={markReviewingAction} fields={{ inquiryId }} label={t("review")} />;
}

export function DeclineForm({ inquiryId }: { inquiryId: string }) {
  const t = useTranslations("catering.kitchen");
  const [state, action, pending] = useActionState(declineInquiryAction, INIT);
  const uid = useId();
  return (
    <details className="rounded-2xl bg-card p-4 ring-1 ring-border">
      <summary className="cursor-pointer text-sm font-semibold text-destructive">{t("decline")}</summary>
      <form onSubmit={keep(action)} className="mt-3 space-y-2">
        <input type="hidden" name="inquiryId" value={inquiryId} />
        <label htmlFor={`${uid}-r`} className="text-sm font-semibold">{t("declineReason")}</label>
        <Textarea id={`${uid}-r`} name="reason" maxLength={500} rows={2} className="rounded-xl" />
        <FormError state={state} />
        <Submit pending={pending} variant="destructive">{t("declineConfirm")}</Submit>
      </form>
    </details>
  );
}

export function ConfirmBookingButton({ inquiryId }: { inquiryId: string }) {
  const t = useTranslations("catering.kitchen");
  return <HiddenActionButton action={confirmBookingAction} fields={{ inquiryId }} label={t("confirm")} variant="default" />;
}

export function AdvanceButton({ inquiryId, to }: { inquiryId: string; to: "in_preparation" | "completed" }) {
  const t = useTranslations("catering.kitchen");
  return <HiddenActionButton action={advanceBookingAction} fields={{ inquiryId, to }} label={t(to === "completed" ? "complete" : "startPrep")} variant="default" />;
}

export function PaymentForm({ inquiryId, currency }: { inquiryId: string; currency: string }) {
  const t = useTranslations("catering.payments");
  const [state, action, pending] = useActionState(recordPaymentAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={keep(action)} className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[10rem_1fr_auto] sm:items-end" key={state.done ? state.at : "p"}>
      <input type="hidden" name="inquiryId" value={inquiryId} />
      <input type="hidden" name="currency" value={currency} />
      <Field id={`${uid}-kind`} label={t("kind")}>
        <select id={`${uid}-kind`} name="kind" defaultValue="balance" className={control}>
          <option value="deposit">{t("deposit")}</option>
          <option value="balance">{t("balanceKind")}</option>
        </select>
      </Field>
      <Field id={`${uid}-amt`} label={t("amount", { currency })} error={fe.amount}>
        <Input id={`${uid}-amt`} name="amount" inputMode="decimal" required aria-describedby={describe(`${uid}-amt`, undefined, fe.amount)} className="h-11 rounded-xl" />
      </Field>
      <Submit pending={pending} variant="outline">{t("record")}</Submit>
      <div className="sm:col-span-3"><FormError state={state} />{state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{t("recorded")}</p> : null}</div>
    </form>
  );
}
