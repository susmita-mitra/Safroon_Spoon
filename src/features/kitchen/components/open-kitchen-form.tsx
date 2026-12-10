"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ChefHat, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openKitchenAction, type KitchenFormState } from "../actions";

/** Turn an existing customer account into a kitchen owner (creates a draft kitchen). */
export function OpenKitchenForm() {
  const t = useTranslations("dashboard.openKitchen");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(openKitchenAction, { error: null });
  const fe = state.fieldErrors ?? {};
  return (
    <section id="open-kitchen" aria-labelledby="open-kitchen-h" className="mt-10 overflow-hidden rounded-3xl bg-night p-6 text-cream ring-1 ring-night sm:p-8">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-saffron text-night"><ChefHat aria-hidden className="size-6" /></span>
        <div>
          <h2 id="open-kitchen-h" className="font-display text-2xl text-cream">{t("title")}</h2>
          <p className="mt-1 max-w-xl text-cream-muted">{t("body")}</p>
        </div>
      </div>
      <form action={action} className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="space-y-1 text-sm font-semibold">
          {t("name")}
          <Input name="name" required minLength={2} maxLength={100} aria-invalid={fe.name ? true : undefined} className="h-11 rounded-xl border-cream/30 bg-night-2 text-cream" />
        </label>
        <label className="space-y-1 text-sm font-semibold">
          {t("city")}
          <Input name="city" maxLength={80} className="h-11 rounded-xl border-cream/30 bg-night-2 text-cream" />
        </label>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="h-11 rounded-full bg-saffron px-6 text-night hover:bg-saffron/90">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {t("submit")}
        </Button>
        <p role="status" className="text-sm font-medium text-saffron sm:col-span-3">
          {fe.name ? te(fe.name as never) : state.error && state.error !== "invalid" ? te(state.error) : ""}
        </p>
      </form>
      <p className="mt-2 text-xs text-cream-muted">{t("note")}</p>
    </section>
  );
}
