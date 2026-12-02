import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/env";
import { FormAlertStatic } from "./form-alert-static";

/** Shared page frame for auth screens + honest "not configured" state. */
export async function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const t = await getTranslations("auth");
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-display-md text-primary">{title}</h1>
        {subtitle ? <p className="text-foreground/75">{subtitle}</p> : null}
      </div>
      {isSupabaseConfigured ? children : <FormAlertStatic>{t("notConfigured")}</FormAlertStatic>}
    </div>
  );
}
