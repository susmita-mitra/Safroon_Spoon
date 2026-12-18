"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DivisionOption } from "@/features/customers/components/address-form";
import { setKitchenLocationAction, type KitchenFormState } from "../actions";

const fieldCls =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-70";

/** District + area of the kitchen, used by location-wise /discover. */
export function KitchenLocationForm({
  businessId,
  divisions,
  district,
  area,
  canEdit,
}: {
  businessId: string;
  divisions: DivisionOption[];
  district: string | null;
  area: string | null;
  canEdit: boolean;
}) {
  const t = useTranslations("dashboard.kitchen.location");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(setKitchenLocationAction, { error: null });
  return (
    <form action={action} aria-labelledby="kloc-h" className="mt-8 space-y-4 rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
      <input type="hidden" name="businessId" value={businessId} />
      <div>
        <h2 id="kloc-h" className="flex items-center gap-2 font-display text-xl text-primary">
          <MapPin aria-hidden className="size-5" /> {t("title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("body")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="kloc-district" className="text-sm font-semibold">{t("district")}</label>
          <select id="kloc-district" name="district" defaultValue={district ?? ""} disabled={!canEdit} className={fieldCls}>
            <option value="">{t("choose")}</option>
            {divisions.map((d) => (
              <optgroup key={d.key} label={d.name}>
                {d.districts.map((x) => (
                  <option key={x.key} value={x.key}>{x.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="kloc-area" className="text-sm font-semibold">{t("area")}</label>
          <input id="kloc-area" name="area" defaultValue={area ?? ""} maxLength={60} placeholder={t("areaPlaceholder")} disabled={!canEdit} className={fieldCls} />
        </div>
      </div>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending} aria-busy={pending} className="rounded-full">{t("save")}</Button>
          <p role="status" className="text-sm font-medium">
            {state.error ? <span className="text-destructive">{te(state.error)}</span> : state.done ? t("saved") : null}
          </p>
        </div>
      ) : null}
    </form>
  );
}
