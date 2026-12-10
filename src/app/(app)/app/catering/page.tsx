import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, PartyPopper, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { CateringProfileForm } from "@/features/catering/components/catering-forms";
import { CateringStatusBadge, formatEventDate, intlLocale } from "@/features/catering/components/catering-views";
import { OPEN_STATUSES } from "@/features/catering/constants";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { getCateringProfile, listKitchenInquiries, type InquirySummary } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.kitchen");
  return { title: t("title"), robots: { index: false } };
}

/** /app/catering — the kitchen's catering opt-in, open requests, bookings and history. */
export default async function KitchenCateringPage({ searchParams }: PageProps<"/app/catering">) {
  const sp = await searchParams;
  const session = await requireUser("/app/catering");
  const [t, tc, td, intl] = await Promise.all([getTranslations("catering.kitchen"), getTranslations("catering"), getTranslations("dashboard"), intlLocale()]);
  if (!can(session.roles, "catering.quotes.manage_own")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [profile, inquiries] = await Promise.all([getCateringProfile(kitchen.id), listKitchenInquiries(kitchen.id)]);
  if (profile === undefined || !inquiries) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  const open = inquiries.filter((i) => OPEN_STATUSES.includes(i.status));
  const booked = inquiries.filter((i) => ["accepted", "confirmed", "in_preparation"].includes(i.status));
  const closed = inquiries.filter((i) => ["completed", "declined", "cancelled"].includes(i.status));

  const list = (items: InquirySummary[], empty: string) =>
    items.length ? (
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.id} className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] hover:ring-gold/70 has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring">
            <div className="min-w-0">
              <Link href={`/app/catering/${i.id}`} className="font-display text-lg text-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                {i.customerName} · {tc(`eventTypes.${i.eventType}`)}
              </Link>
              <p className="text-sm text-muted-foreground">
                {formatEventDate(i.eventDate, intl)} · {t("guestsCount", { count: i.guestCount })} · {i.city}
              </p>
            </div>
            <CateringStatusBadge status={i.status} />
          </li>
        ))}
      </ul>
    ) : (
      <p className="rounded-3xl border border-dashed border-border p-6 text-center text-sm text-foreground/75">{empty}</p>
    );

  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/catering" />
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-foreground/75">{t("intro")}</p>
        <Button asChild size="lg" variant="outline" className="rounded-full">
          <Link href={`/app/catering/packages?b=${kitchen.id}`}><UtensilsCrossed aria-hidden className="size-4" />{t("packagesLink")}<ArrowRight aria-hidden className="size-4" /></Link>
        </Button>
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-10">
          <section aria-labelledby="open-h">
            <h2 id="open-h" className="mb-3 flex items-center gap-2 text-sm font-bold tracking-widest text-brand uppercase">
              <PartyPopper aria-hidden className="size-4" />{t("open")} <span className="text-muted-foreground tabular-nums">({open.length})</span>
            </h2>
            {list(open, profile?.acceptsCatering ? t("emptyOpen") : t("emptyOff"))}
          </section>
          <section aria-labelledby="booked-h">
            <h2 id="booked-h" className="mb-3 text-sm font-bold tracking-widest text-brand uppercase">{t("upcoming")} <span className="text-muted-foreground tabular-nums">({booked.length})</span></h2>
            {list(booked, t("emptyBooked"))}
          </section>
          {closed.length ? (
            <section aria-labelledby="closed-h">
              <h2 id="closed-h" className="mb-3 text-sm font-bold tracking-widest text-brand uppercase">{t("closed")}</h2>
              {list(closed, "")}
            </section>
          ) : null}
        </div>
        <div className="space-y-4">
          <CateringProfileForm businessId={kitchen.id} profile={profile} />
          {profile?.acceptsCatering && kitchen.status === "active" ? (
            <Link href={`/catering/request?kitchen=${kitchen.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              {t("viewPublic")}<ArrowRight aria-hidden className="size-4" />
            </Link>
          ) : null}
        </div>
      </div>
    </AccountShell>
  );
}
