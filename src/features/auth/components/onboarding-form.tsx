"use client";

import Link from "next/link";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import { ChefHat, HandPlatter, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { LottiePlayer } from "@/components/motion/lottie-player";
import successCheck from "@/components/motion/animations/success-check.json";
import { cn } from "@/lib/utils";
import { completeOnboardingAction } from "../actions";
import { ONBOARDING_ROLES, onboardingSchema } from "../schemas";
import { AuthField, FormAlert, SubmitButton } from "./form-bits";
import { useServerForm } from "./use-server-form";

const ICONS = { customer: ShoppingBag, home_chef: ChefHat, caterer: HandPlatter } as const;

export function OnboardingForm({
  defaultName,
  countries,
}: {
  defaultName: string;
  countries: { code: string; name: string }[];
}) {
  const t = useTranslations("auth.onboarding");
  const tAuth = useTranslations("auth");
  const router = useRouter();
  const [done, setDone] = useState(false);
  const { form, onSubmit, pending, formError } = useServerForm(
    onboardingSchema,
    completeOnboardingAction,
    { role: "customer", displayName: defaultName, businessName: "", city: "", countryCode: countries[0]?.code ?? "BD" },
    () => {
      setDone(true);
      router.refresh();
    },
  );
  // useWatch (not form.watch): the React Compiler memoizes renders that read the
  // stable `form` object, so watch() would return a stale role and never re-render.
  const role = useWatch({ control: form.control, name: "role" });
  const errs = form.formState.errors;

  if (done) {
    return (
      <div role="status" className="flex flex-col items-center gap-4 py-6 text-center">
        <LottiePlayer data={successCheck} className="size-28" />
        <p className="font-display text-display-sm text-primary">{t("done")}</p>
        <Button asChild size="lg" className="rounded-full px-6">
          <Link href="/app">{t("goToDashboard")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {formError ? <FormAlert>{tAuth(`errors.${formError}` as never)}</FormAlert> : null}
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">{t("role")}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {ONBOARDING_ROLES.map((r) => {
            const Icon = ICONS[r];
            const selected = role === r;
            return (
              <label
                key={r}
                className={cn(
                  "relative flex cursor-pointer flex-col gap-2 rounded-2xl border bg-card p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/40",
                )}
              >
                <input type="radio" value={r} className="sr-only" {...form.register("role")} />
                <Icon aria-hidden className={cn("size-6", selected ? "text-brand" : "text-muted-foreground")} />
                <span className="font-semibold text-foreground">{t(`roles.${r}.label`)}</span>
                <span className="text-xs text-muted-foreground">{t(`roles.${r}.body`)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <AuthField label={t("displayName")} autoComplete="nickname" error={errs.displayName?.message} {...form.register("displayName")} />

      <AnimatePresence initial={false}>
        {role !== "customer" ? (
          <motion.div
            key="business"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <AuthField label={t("businessName")} autoComplete="organization" error={errs.businessName?.message} {...form.register("businessName")} />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField label={t("city")} autoComplete="address-level2" error={errs.city?.message} {...form.register("city")} />
        <div className="space-y-1.5">
          <Label htmlFor="countryCode" className="text-sm font-semibold">
            {t("country")}
          </Label>
          <select
            id="countryCode"
            className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            {...form.register("countryCode")}
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <SubmitButton pending={pending}>{t("submit")}</SubmitButton>
    </form>
  );
}
