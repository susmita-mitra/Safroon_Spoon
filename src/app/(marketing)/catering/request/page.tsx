import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHero } from "@/components/layout/page-hero";
import { SITE_PHOTOS } from "@/content/site-photos";
import { InquiryForm } from "@/features/catering/components/catering-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice, localized } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listCateringKitchens } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.request");
  return { title: t("title"), robots: { index: false } };
}

function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** /catering/request?kitchen=slug[&package=id] — a signed-in customer asks one kitchen for a catering quote. */
export default async function CateringRequestPage({ searchParams }: PageProps<"/catering/request">) {
  const sp = await searchParams;
  const slug = typeof sp.kitchen === "string" ? sp.kitchen : "";
  const pkg = typeof sp.package === "string" ? sp.package : undefined;
  const next = `/catering/request${slug ? `?kitchen=${encodeURIComponent(slug)}${pkg ? `&package=${encodeURIComponent(pkg)}` : ""}` : ""}`;
  const session = await requireUser(next);
  const [t, locale, intl] = await Promise.all([getTranslations("catering.request"), getLocale(), intlLocale()]);
  const kitchens = await listCateringKitchens();
  const kitchen = kitchens?.find((k) => k.slug.toLowerCase() === slug.toLowerCase()) ?? null;
  const photo = SITE_PHOTOS.catering;

  let body: React.ReactNode;
  if (!can(session.roles, "catering.request")) {
    body = <p role="status" className="text-lg text-foreground/75">{t("noPermission")}</p>;
  } else if (kitchens === undefined) {
    body = <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>;
  } else if (!kitchen) {
    body = (
      <section aria-labelledby="pick-h">
        <h2 id="pick-h" className="font-display text-display-sm text-primary">{slug ? t("notTaking") : t("pickKitchen")}</h2>
        {kitchens.length ? (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {kitchens.map((k) => (
              <li key={k.id}>
                <Link href={`/catering/request?kitchen=${k.slug}`} className="flex items-center justify-between gap-3 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] hover:ring-gold/70">
                  <span>
                    <span className="block font-display text-lg text-primary">{k.name}</span>
                    <span className="block text-sm text-muted-foreground">{k.city}</span>
                  </span>
                  <ArrowRight aria-hidden className="size-4 text-brand" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-foreground/75">{t("noneTaking")}</p>
        )}
      </section>
    );
  } else {
    const today = todayIn(kitchen.timeZone); // the SQL checks lead time in the kitchen's own zone
    body = (
      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="form-h" className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border sm:p-8">
          <h2 id="form-h" className="mb-6 font-display text-display-sm text-primary">{t("formTitle")}</h2>
          <InquiryForm
            businessId={kitchen.id}
            currency={kitchen.currency}
            minGuests={kitchen.profile.minGuests}
            maxGuests={kitchen.profile.maxGuests}
            minDate={addDays(today, kitchen.profile.leadDays)}
            maxDate={addDays(today, 365)}
            packages={kitchen.packages.map((p) => ({ id: p.id, label: `${localized(locale, p.name, p.nameBn)} — ${t("perPerson", { price: formatPrice(p.pricePerPersonMinor, p.currency, intl) })}` }))}
            initialPackage={kitchen.packages.some((p) => p.id === pkg) ? pkg : undefined}
            defaultCity={kitchen.city ?? undefined}
          />
        </section>
        <aside className="h-fit space-y-4 rounded-3xl bg-ink p-6 text-cream grain relative overflow-hidden">
          <p className="text-xs font-bold tracking-[0.28em] text-gold uppercase">{t("asideEyebrow")}</p>
          <p className="font-display text-2xl text-cream">{kitchen.name}</p>
          <ul className="space-y-2 text-sm text-cream-muted">
            <li>{t("asideGuests", { min: kitchen.profile.minGuests, max: kitchen.profile.maxGuests })}</li>
            <li>{t("asideLead", { days: kitchen.profile.leadDays })}</li>
            <li>{t("asideFlow")}</li>
          </ul>
          {kitchen.profile.note ? <p className="border-t border-gold/30 pt-4 text-sm whitespace-pre-line text-cream-muted">{kitchen.profile.note}</p> : null}
        </aside>
      </div>
    );
  }

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={kitchen ? t("titleFor", { kitchen: kitchen.name }) : t("title")} subtitle={t("intro")} photo={photo.src} credit={photo} />
      <Container className="py-14">{body}</Container>
    </>
  );
}
