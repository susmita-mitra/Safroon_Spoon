import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Building2, ChefHat, Heart, Info, MapPin, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listMyKitchens } from "@/server/kitchens/queries";
import { KitchenOverview } from "@/features/kitchen/components/kitchen-overview";
import { OpenKitchenForm } from "@/features/kitchen/components/open-kitchen-form";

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
      <AccountShell title={t("title")}>
        <p className="text-lg text-foreground/75">{t("signedOutBody")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="rounded-full px-6">
            <Link href="/login?next=/app">{t("signIn")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full px-6">
            <Link href="/register">{t("register")}</Link>
          </Button>
        </div>
      </AccountShell>
    );
  }

  if (!session.profile?.onboardingCompleted) {
    return (
      <AccountShell title={t("title")}>
        <p className="text-lg text-foreground/75">{t("needsOnboarding")}</p>
        <Button asChild size="lg" className="mt-8 rounded-full px-6">
          <Link href="/onboarding">{t("continueOnboarding")}</Link>
        </Button>
      </AccountShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: memberships } =
    (await supabase
      ?.from("business_members")
      .select("member_role, businesses(id, name, kind, status, slug)")
      .eq("user_id", session.userId)) ?? {};

  type Biz = { id: string; name: string; kind: string; status: string; slug: string };
  const allBusinesses: Biz[] = (memberships ?? [])
    .map((m) => (Array.isArray(m.businesses) ? m.businesses[0] : m.businesses) as Biz | null)
    .filter((b): b is Biz => Boolean(b));
  // Home-chef kitchens get the richer overview cards; other businesses (caterers) stay in the simple list.
  const kitchens = (await listMyKitchens(session.userId)) ?? [];
  const businesses = allBusinesses.filter((b) => b.kind !== "home_chef" || !kitchens.some((k) => k.id === b.id));

  return (
    <AccountShell title={t("welcome", { name: session.profile.displayName })}>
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

      {kitchens.length && can(session.roles, "orders.fulfil_own") ? <KitchenOverview kitchens={kitchens} userId={session.userId} /> : <OpenKitchenForm />}

      {businesses.length || !kitchens.length ? (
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
        ) : kitchens.length ? null : (
          <p className="mt-3 text-foreground/75">{t("noBusinesses")}</p>
        )}
      </section>
      ) : null}

      {can(session.roles, "favorites.manage") || can(session.roles, "addresses.manage") || can(session.roles, "orders.view_own") ? (
        <section aria-labelledby="account-h" className="mt-10">
          <h2 id="account-h" className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
            {t("accountLabel")}
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {can(session.roles, "orders.view_own") ? (
              <AccountLink href="/app/orders" icon={<Receipt aria-hidden className="size-5 text-brand" />} title={t("ordersLink")} body={t("ordersLinkBody")} />
            ) : null}
            {can(session.roles, "orders.fulfil_own") ? (
              <AccountLink href="/app/kitchen/orders" icon={<ChefHat aria-hidden className="size-5 text-brand" />} title={t("kitchenOrdersLink")} body={t("kitchenOrdersLinkBody")} />
            ) : null}
            {can(session.roles, "favorites.manage") ? (
              <AccountLink href="/app/saved" icon={<Heart aria-hidden className="size-5 text-brand" />} title={t("savedLink")} body={t("savedLinkBody")} />
            ) : null}
            {can(session.roles, "addresses.manage") ? (
              <AccountLink href="/app/addresses" icon={<MapPin aria-hidden className="size-5 text-brand" />} title={t("addressesLink")} body={t("addressesLinkBody")} />
            ) : null}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="data-h" className="mt-10">
        <h2 id="data-h" className="text-sm font-bold tracking-widest text-muted-foreground uppercase">{t("dataLabel")}</h2>
        <p className="mt-3 max-w-2xl text-sm text-foreground/75">{t("dataBody")}</p>
        <a href="/app/data-export" download className="mt-2 inline-block text-sm font-semibold text-primary underline underline-offset-4">{t("dataExport")}</a>
      </section>

      <p className="mt-12 flex items-start gap-2 rounded-2xl border border-dashed border-primary/25 p-5 text-sm text-foreground/75">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t("phaseNote")}
      </p>
    </AccountShell>
  );
}


function AccountLink({ href, icon, title, body }: { href: string; icon: React.ReactNode; title: string; body: string }) {
  return (
    <li className="relative flex items-start gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring">
      <span className="mt-0.5">{icon}</span>
      <div>
        <Link href={href} className="font-display text-xl text-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
          {title}
        </Link>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}
