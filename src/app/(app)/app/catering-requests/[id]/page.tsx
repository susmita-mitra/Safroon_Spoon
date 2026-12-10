import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { AcceptQuoteForm, CancelInquiryButton, MessageForm } from "@/features/catering/components/catering-forms";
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
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { getInquiry } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.mine");
  return { title: t("detailTitle"), robots: { index: false } };
}

/** /app/catering-requests/[id] — the customer follows a request: quote, negotiation, acceptance, payments. */
export default async function MyCateringRequestPage({ params, searchParams }: PageProps<"/app/catering-requests/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const session = await requireUser(`/app/catering-requests/${id}`);
  const [t, intl] = await Promise.all([getTranslations("catering.mine"), intlLocale()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const inquiry = await getInquiry(id, session.userId);
  if (inquiry === undefined) {
    return <AccountShell title={t("detailTitle")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  if (!inquiry || inquiry.customerId !== session.userId) notFound();
  const live = inquiry.quotes.find((q) => q.status === "sent" || q.status === "accepted") ?? null;
  const earlier = inquiry.quotes.filter((q) => q !== live);
  const back = { href: "/app/catering-requests", label: t("backToList") };
  const canAccept = live?.status === "sent" && (inquiry.status === "quote_sent" || inquiry.status === "negotiation");

  return (
    <AccountShell title={t("detailHeading", { kitchen: inquiry.kitchenName })} back={back} wide>
      {sp.sent ? <p role="status" className="mb-6 rounded-2xl bg-success/10 p-4 text-sm font-medium text-foreground ring-1 ring-success/40">{t("sent")}</p> : null}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <CateringStatusBadge status={inquiry.status} />
        <Link href={`/chefs/${inquiry.kitchenSlug}`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("viewKitchen")}</Link>
      </div>
      <LifecycleRail status={inquiry.status} />
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-8">
          {live ? <QuoteView quote={live} highlight /> : (
            OPEN_STATUSES.includes(inquiry.status) ? <p className="rounded-3xl border border-dashed border-border p-6 text-foreground/75">{t("waiting")}</p> : null
          )}
          {canAccept && live ? <AcceptQuoteForm quoteId={live.id} depositLabel={formatPrice(live.depositMinor, live.currency, intl)} /> : null}
          {inquiry.status === "accepted" ? <p className="rounded-2xl bg-info/10 p-4 text-sm ring-1 ring-info/40">{t("awaitingConfirm")}</p> : null}
          {inquiry.declineReason || inquiry.status === "declined" ? (
            <p className="rounded-2xl bg-muted p-4 text-sm">{inquiry.declineReason ? t("declinedWith", { reason: inquiry.declineReason }) : t("declined")}</p>
          ) : null}
          <InquiryFacts inquiry={inquiry} showCustomer={false} />
          {earlier.length ? (
            <details className="rounded-3xl bg-card p-4 ring-1 ring-border">
              <summary className="cursor-pointer font-semibold text-primary">{t("history", { count: earlier.length })}</summary>
              <div className="mt-4 space-y-4">{earlier.map((q) => <QuoteView key={q.id} quote={q} />)}</div>
            </details>
          ) : null}
        </div>
        <div className="space-y-6">
          <PaymentSummary inquiry={inquiry} />
          <section aria-labelledby="thread-h" className="rounded-3xl bg-muted/40 p-6 ring-1 ring-border">
            <h2 id="thread-h" className="mb-1 font-display text-xl text-primary">{t("thread")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("threadHint")}</p>
            <MessageList messages={inquiry.messages} viewer="customer" />
            {!["declined", "cancelled", "completed"].includes(inquiry.status) ? <MessageForm inquiryId={inquiry.id} /> : null}
          </section>
          {OPEN_STATUSES.includes(inquiry.status) ? <CancelInquiryButton inquiryId={inquiry.id} /> : null}
        </div>
      </div>
    </AccountShell>
  );
}
