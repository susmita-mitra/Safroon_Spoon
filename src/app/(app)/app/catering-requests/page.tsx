import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { CateringStatusBadge, formatEventDate, intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listMyInquiries } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.mine");
  return { title: t("title"), robots: { index: false } };
}

/** /app/catering-requests — the customer's catering requests and their status. */
export default async function MyCateringRequestsPage() {
  const session = await requireUser("/app/catering-requests");
  const [t, tc, intl] = await Promise.all([getTranslations("catering.mine"), getTranslations("catering"), intlLocale()]);
  if (!can(session.roles, "catering.request")) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("noPermission")}</p></AccountShell>;
  }
  const items = await listMyInquiries(session.userId);
  if (!items) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  return (
    <AccountShell title={t("title")}>
      {items.length ? (
        <>
          <ul className="space-y-3">
            {items.map((i) => (
              <li key={i.id} className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] hover:ring-gold/70 has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring">
                <div className="min-w-0">
                  <Link href={`/app/catering-requests/${i.id}`} className="font-display text-lg text-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                    {i.kitchenName}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {tc(`eventTypes.${i.eventType}`)} · {formatEventDate(i.eventDate, intl)} · {t("guests", { count: i.guestCount })}
                  </p>
                </div>
                <CateringStatusBadge status={i.status} />
              </li>
            ))}
          </ul>
          <Button asChild size="lg" variant="outline" className="mt-8 rounded-full px-6"><Link href="/catering">{t("another")}</Link></Button>
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <PartyPopper aria-hidden className="mx-auto size-8 text-brand" />
          <p className="mt-4 font-display text-xl text-primary">{t("emptyTitle")}</p>
          <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("emptyBody")}</p>
          <Button asChild size="lg" className="mt-6 rounded-full px-6"><Link href="/catering">{t("browse")}</Link></Button>
        </div>
      )}
    </AccountShell>
  );
}
