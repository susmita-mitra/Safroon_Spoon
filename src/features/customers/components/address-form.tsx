"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useForm, useWatch, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/features/auth/components/form-bits";
import { saveAddressAction } from "../actions";
import { MapPicker } from "./map-picker";
import { ADDRESS_COUNTRIES, addressSchema, type AddressInput, type AddressValues, type CustomerErrorKey } from "../schemas";
import { cn } from "@/lib/utils";

export interface DistrictOption {
  key: string;
  name: string;
}
export interface DivisionOption {
  key: string;
  name: string;
  districts: DistrictOption[];
}

const control =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive";

/** Label + control + hint + localised error, wired for screen readers. */
function Field({
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  optional?: string;
  className?: string;
  children: (a11y: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const te = useTranslations("customers.errors");
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint && !error ? hintId : null, error ? errId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
        {optional ? <span className="font-normal text-muted-foreground"> ({optional})</span> : null}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errId} className="flex items-center gap-1.5 text-sm font-medium text-destructive">
          <AlertCircle aria-hidden className="size-3.5" />
          {te(error as never)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Create / edit an address. Client validation is UX only — the Server Action
 * re-validates and the database enforces the rules again (migration 0010).
 */
export function AddressForm({
  id,
  initial,
  divisions,
  isCurrentDefault,
  returnTo = "/app/addresses",
}: {
  id: string | null;
  initial: AddressInput;
  divisions: DivisionOption[];
  isCurrentDefault: boolean;
  /** Where to go after a successful save (checkout sends people back to finish the order). */
  returnTo?: "/app/addresses" | "/checkout";
}) {
  const t = useTranslations("customers.addresses.form");
  const te = useTranslations("customers.errors");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<CustomerErrorKey | null>(null);
  const form = useForm<AddressInput, unknown, AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: initial,
    mode: "onTouched",
  });
  // useWatch, not form.watch(): the React Compiler memoizes renders that read form.watch().
  const country = useWatch({ control: form.control, name: "countryCode" });
  const isBd = country === "BD";
  const lat = useWatch({ control: form.control, name: "latitude" });
  const lng = useWatch({ control: form.control, name: "longitude" });
  const pin = typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
  const setPin = (p: { lat: number; lng: number } | null) => {
    form.setValue("latitude", p ? p.lat : null, { shouldDirty: true });
    form.setValue("longitude", p ? p.lng : null, { shouldDirty: true });
  };
  const errors = form.formState.errors;
  const err = (k: keyof AddressInput) => errors[k]?.message as string | undefined;
  const regionName = new Intl.DisplayNames([locale === "bn" ? "bn-BD" : "en-GB"], { type: "region" });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = await saveAddressAction(id, values);
        if (res.ok) {
          router.push(returnTo);
          router.refresh();
          return;
        }
        if (res.fieldErrors && Object.keys(res.fieldErrors).length) {
          for (const [k, msg] of Object.entries(res.fieldErrors)) form.setError(k as Path<AddressInput>, { message: msg });
        } else {
          setFormError(res.error);
        }
      } catch {
        setFormError("generic");
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {formError ? <FormAlert>{te(formError)}</FormAlert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("label")} hint={t("labelHint")} error={err("label")}>
          {(a) => <Input {...a} autoComplete="off" maxLength={40} className="h-11 rounded-xl bg-card text-base" {...form.register("label")} />}
        </Field>
        <Field label={t("recipientName")} error={err("recipientName")}>
          {(a) => <Input {...a} autoComplete="name" maxLength={80} className="h-11 rounded-xl bg-card text-base" {...form.register("recipientName")} />}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("country")} error={err("countryCode")}>
          {(a) => (
            <select {...a} autoComplete="country" className={control} {...form.register("countryCode")}>
              {ADDRESS_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {regionName.of(c) ?? c}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("phone")} optional={t("optional")} hint={isBd ? t("phoneHintBd") : t("phoneHint")} error={err("phone")}>
          {(a) => <Input {...a} type="tel" inputMode="tel" autoComplete="tel" maxLength={30} className="h-11 rounded-xl bg-card text-base" {...form.register("phone")} />}
        </Field>
      </div>

      {isBd ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("district")} hint={t("districtHint")} error={err("districtKey")}>
            {(a) => (
              <select {...a} autoComplete="address-level2" className={control} {...form.register("districtKey")}>
                <option value="">{t("chooseDistrict")}</option>
                {divisions.map((d) => (
                  <optgroup key={d.key} label={t("divisionGroup", { division: d.name })}>
                    {d.districts.map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
          <Field label={t("area")} optional={t("optional")} hint={t("areaHint")} error={err("area")}>
            {(a) => <Input {...a} autoComplete="address-level3" maxLength={80} className="h-11 rounded-xl bg-card text-base" {...form.register("area")} />}
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("city")} error={err("city")}>
            {(a) => <Input {...a} autoComplete="address-level2" maxLength={80} className="h-11 rounded-xl bg-card text-base" {...form.register("city")} />}
          </Field>
          <Field label={t("postalCode")} optional={t("optional")} error={err("postalCode")}>
            {(a) => <Input {...a} autoComplete="postal-code" maxLength={20} className="h-11 rounded-xl bg-card text-base" {...form.register("postalCode")} />}
          </Field>
        </div>
      )}

      <Field label={t("addressLine")} hint={isBd ? t("addressLineHintBd") : t("addressLineHint")} error={err("addressLine")}>
        {(a) => <Input {...a} autoComplete="street-address" maxLength={200} className="h-11 rounded-xl bg-card text-base" {...form.register("addressLine")} />}
      </Field>

      <Field label={t("landmark")} optional={t("optional")} hint={t("landmarkHint")} error={err("landmark")}>
        {(a) => <Input {...a} autoComplete="off" maxLength={120} className="h-11 rounded-xl bg-card text-base" {...form.register("landmark")} />}
      </Field>

      <MapPicker pin={pin} countryCode={country ?? "BD"} onChange={setPin} />

      <Field label={t("deliveryNotes")} optional={t("optional")} hint={t("deliveryNotesHint")} error={err("deliveryNotes")}>
        {(a) => <Textarea {...a} rows={3} maxLength={300} className="rounded-xl bg-card text-base" {...form.register("deliveryNotes")} />}
      </Field>

      {isCurrentDefault ? (
        <p className="text-sm text-muted-foreground">{t("isDefaultNote")}</p>
      ) : (
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" className="size-5 rounded accent-primary" {...form.register("isDefault")} />
          {t("makeDefault")}
        </label>
      )}

      <p className="rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">{t("privacy")}</p>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="h-11 rounded-full px-6 text-base">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {id ? t("saveChanges") : t("add")}
        </Button>
        <Button asChild variant="ghost" size="lg" className="h-11 rounded-full px-6 text-base">
          <Link href="/app/addresses">{t("cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
