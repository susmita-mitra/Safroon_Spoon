import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Building2, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("app"), robots: { index: false } };
}

/**
 * /app — public application entry point (spec §22). Signed-out visitors get a
 * clear path in; signed-in users see their REAL roles and businesses (RLS-scoped).
 */
export default async function AppEntryPage() {
  const t = await getTranslations("appEntry");
  const session = await getSession();

  if (!session) {
    return (
      <Shell title={t("title")}>
        <p className="text-lg text-foreground/75">{t("signedOutBody")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="rounded-full px-6">
            <Link href="/login?next=/app">{t("signIn")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full px-6">
            <Link href="/register">{t("register")}</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (!session.profile?.onboardingCompleted) {
    return (
      <Shell title={t("title")}>
        <p className="text-lg text-foreground/75">{t("needsOnboarding")}</p>
        <Button asChild size="lg" className="mt-8 rounded-full px-6">
          <Link href="/onboarding">{t("continueOnboarding")}</Link>
        </Button>
      </Shell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: memberships } =
    (await supabase
      ?.from("business_members")
      .select("member_role, businesses(id, name, kind, status, slug)")
      .eq("user_id", session.userId)) ?? {};

  type Biz = { id: string; name: string; kind: string; status: string; slug: string };
  const businesses: Biz[] = (memberships ?? [])
    .map((m) => (Array.isArray(m.businesses) ? m.businesses[0] : m.businesses) as Biz | null)
    .filter((b): b is Biz => Boolean(b));

  return (
    <Shell title={t("welcome", { name: session.profile.displayName })}>
      <section aria-labelledby="roles-h" className="mt-2">
        <h2 id="roles-h" className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
          {t("rolesLabel")}
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {session.roles.map((r) => (
            <li key={r}>
              <Badge variant="secondary" className="px-3 py-1 text-sm">
                {t(`roles.${r}` as never)}
              </Badge>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="biz-h" className="mt-10">
        <h2 id="biz-h" className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
          {t("businessesLabel")}
        </h2>
        {businesses.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {businesses.map((b) => (
              <li key={b.id} className="flex items-start gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border">
                <Building2 aria-hidden className="mt-0.5 size-5 text-brand" />
                <div>
                  <p className="font-display text-xl text-primary">{b.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {t(`roles.${b.kind}` as never)} · {t("status", { status: t(`statuses.${b.status}` as never) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-foreground/75">{t("noBusinesses")}</p>
        )}
      </section>

      <p className="mt-12 flex items-start gap-2 rounded-2xl border border-dashed border-primary/25 p-5 text-sm text-foreground/75">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t("phaseNote")}
      </p>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-h-[80svh] bg-background pt-28 pb-20 lg:pt-36">
      <Container className="max-w-3xl">
        <Eyebrow>KhaiKhai AI</Eyebrow>
        <h1 className="mt-3 mb-6 font-display text-display-lg text-primary">{title}</h1>
        {children}
      </Container>
    </section>
  );
}
