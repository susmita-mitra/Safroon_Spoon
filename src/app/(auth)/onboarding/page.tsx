import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/features/auth/components/auth-card";
import { OnboardingForm } from "@/features/auth/components/onboarding-form";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_REGION, SUPPORTED_REGIONS } from "@/config/regions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.onboarding");
  return { title: t("title"), robots: { index: false } };
}

/** Enabled countries come from platform_settings.regions.catalog (admin-configurable). */
async function enabledCountries(locale: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = (await supabase?.from("platform_settings").select("value").eq("key", "regions.catalog").maybeSingle()) ?? {};
  const allowed = SUPPORTED_REGIONS.map((r) => r.country);
  const fromDb = data?.value && typeof data.value === "object" ? Object.keys(data.value as object).filter((c) => allowed.includes(c)) : [];
  const codes = fromDb.length ? fromDb : allowed;
  const names = new Intl.DisplayNames([locale === "bn" ? "bn" : "en"], { type: "region" });
  const sorted = codes.sort((a, b) => (a === DEFAULT_REGION.country ? -1 : b === DEFAULT_REGION.country ? 1 : 0));
  return sorted.map((code) => ({ code, name: names.of(code) ?? code }));
}

export default async function OnboardingPage() {
  const session = await requireUser("/onboarding");
  if (session.profile?.onboardingCompleted) redirect("/app");
  const t = await getTranslations("auth.onboarding");
  const countries = await enabledCountries(session.profile?.locale ?? "en");
  return (
    <AuthCard title={t("title")} subtitle={t("subtitle")}>
      <OnboardingForm defaultName={session.profile?.displayName ?? ""} countries={countries} />
    </AuthCard>
  );
}
