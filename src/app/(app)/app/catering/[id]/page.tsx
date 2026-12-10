import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import {
  AdvanceButton,
  ConfirmBookingButton,
  DeclineForm,
  MessageForm,
  PaymentForm,
  QuoteBuilder,
  ReviewButton,
} from "@/features/catering/components/catering-forms";
import {
  CateringStatusBadge,
  InquiryFacts,
  LifecycleRail,
  MessageList,
  PaymentSummary,
  QuoteView,
  intlLocale,
} from "@/features/catering/components/catering-views";
import { OPEN_STATUSES } from "@/features/catering/constants";
import { toMajorString } from "@/features/menu/form-data";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { minorUnitDigits, toCurrencyCode } from "@/lib/money";
import { getInquiry, listPackages } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.kitchen");
  return { title: t("detailTitle"), robots: { index: false } };
}

/** Today's calendar date in a time zone, as YYYY-MM-DD. */
function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** /app/catering/[id] — a kitchen works one request: review, quote, negotiate, confirm, get paid, deliver. */
export default async function KitchenInquiryPage({ params }: PageProps<"/app/catering/[id]">) {
  const { id } = await params;
  const session = await requireUser(`/app/catering/${id}`);
  const [t, intl] = await Promise.all([getTranslations("catering.kitchen"), intlLocale()]);
  if (!can(session.roles, "catering.quotes.manage_own")) {
    return <AccountShell title={t("detailTitle")}><NotKitchen /></AccountShell>;
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const inquiry = await getInquiry(id, session.userId);
  if (inquiry === undefined) {
    return <AccountShell title={t("detailTitle")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  // Only the kitchen side uses this page; a customer looking at their own request goes to /app/catering-requests.
  if (!inquiry || inquiry.customerId === session.userId) notFound();

  const back = { href: `/app/catering?b=${inquiry.businessId}`, label: t("backToCatering") };
  const live = inquiry.quotes.find((q) => q.status === "sent" || q.status === "accepted") ?? null;
  const earlier = inquiry.quotes.filter((q) => q !== live);
  const canQuote = OPEN_STATUSES.includes(inquiry.status);
  const today = todayIn(inquiry.timeZone);
  const validMax = inquiry.eventDate;
  const validDefault = addDays(today, 7) < validMax ? addDays(today, 7) : validMax;
  let seed: { kind: "per_person" | "fixed" | "extra"; label: string; quantity: number; unit: string }[] = [];
  if (inquiry.quotes[0]) {
    seed = inquiry.quotes[0].items.map((i) => ({ kind: i.kind, label: i.label, quantity: i.quantity, unit: toMajorString(i.unitMinor, inquiry.currency) }));
  } else if (inquiry.packageName) {
    const pk = (await listPackages(inquiry.businessId))?.find((p) => p.name === inquiry.packageName);
    if (pk) seed = [{ kind: "per_person", label: pk.name, quantity: inquiry.guestCount, unit: toMajorString(pk.pricePerPersonMinor, pk.currency) }];
  }

  return (
    <AccountShell title={t("detailHeading", { name: inquiry.customerName })} eyebrow={inquiry.kitchenName} back={back} wide>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <CateringStatusBadge status={inquiry.status} />
        {inquiry.status === "inquiry" ? <ReviewButton inquiryId={inquiry.id} /> : null}
      </div>
      <LifecycleRail status={inquiry.status} />
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-8">
          <InquiryFacts inquiry={inquiry} showCustomer />
          {inquiry.declineReason ? <p className="rounded-2xl bg-muted p-4 text-sm">{t("declinedWith", { reason: inquiry.declineReason })}</p> : null}
          {live ? <QuoteView quote={live} highlight /> : null}
          {inquiry.status === "accepted" && live ? (
            <div className="rounded-3xl bg-success/10 p-6 ring-1 ring-success/40">
              <p className="font-semibold text-foreground">{t("confirmHint", { version: live.version })}</p>
              <div className="mt-3"><ConfirmBookingButton inquiryId={inquiry.id} /></div>
            </div>
          ) : null}
          {inquiry.status === "confirmed" ? <AdvanceButton inquiryId={inquiry.id} to="in_preparation" /> : null}
          {inquiry.status === "in_preparation" ? <AdvanceButton inquiryId={inquiry.id} to="completed" /> : null}
          {canQuote ? (
            <QuoteBuilder
              inquiryId={inquiry.id}
              currency={inquiry.currency}
              minorDigits={minorUnitDigits(toCurrencyCode(inquiry.currency))}
              intlLocale={intl}
              guestCount={live?.guestCount ?? inquiry.guestCount}
              minValidUntil={today}
              maxValidUntil={validMax}
              defaultValidUntil={validDefault}
              seed={seed}
              revising={inquiry.quotes.length > 0}
            />
          ) : null}
          {earlier.length ? (
            <details className="rounded-3xl bg-card p-4 ring-1 ring-border">
              <summary className="cursor-pointer font-semibold text-primary">{t("history", { count: earlier.length })}</summary>
              <div className="mt-4 space-y-4">{earlier.map((q) => <QuoteView key={q.id} quote={q} />)}</div>
            </details>
          ) : null}
        </div>
        <div className="space-y-6">
          <PaymentSummary inquiry={inquiry} />
          {["accepted", "confirmed", "in_preparation", "completed"].includes(inquiry.status) ? (
            <div className="rounded-3xl bg-card p-6 ring-1 ring-border">
              <p className="text-sm text-muted-foreground">{t("cashHint")}</p>
              <PaymentForm inquiryId={inquiry.id} currency={inquiry.currency} />
            </div>
          ) : null}
          <section aria-labelledby="thread-h" className="rounded-3xl bg-muted/40 p-6 ring-1 ring-border">
            <h2 id="thread-h" className="mb-4 font-display text-xl text-primary">{t("thread")}</h2>
            <MessageList messages={inquiry.messages} viewer="kitchen" />
            {!["declined", "cancelled", "completed"].includes(inquiry.status) ? <MessageForm inquiryId={inquiry.id} /> : null}
          </section>
          {canQuote ? <DeclineForm inquiryId={inquiry.id} /> : null}
        </div>
      </div>
    </AccountShell>
  );
}
