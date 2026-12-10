import { getLocale, getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { formatPrice } from "@/features/marketplace/format";
import { LIFECYCLE, type InquiryStatus } from "../constants";
import type { CateringMessage, InquiryDetail, Quote } from "@/server/catering/queries";
import { cn } from "@/lib/utils";

/** Read-only catering views shared by the kitchen and customer pages (server components). */

const TONE: Record<InquiryStatus, string> = {
  inquiry: "bg-warning text-warning-foreground",
  review: "bg-secondary text-secondary-foreground",
  quote_sent: "bg-info text-info-foreground",
  negotiation: "bg-warning text-warning-foreground",
  accepted: "bg-success text-success-foreground",
  confirmed: "bg-primary text-primary-foreground",
  in_preparation: "bg-primary text-primary-foreground",
  completed: "bg-surface-inverse text-surface-inverse-foreground",
  declined: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

export async function CateringStatusBadge({ status, className }: { status: InquiryStatus; className?: string }) {
  const t = await getTranslations("catering.status");
  return <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-bold", TONE[status], className)}>{t(status)}</span>;
}

export async function intlLocale() {
  const locale = await getLocale();
  return INTL_LOCALE[isLocale(locale) ? locale : "en"];
}

/** Dates in the DB are plain calendar dates; format them without a time-zone shift. */
export function formatEventDate(date: string, intl: string, long = false) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(intl, { weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** Progress rail: Inquiry → … → Completed (declined / cancelled shown as a closed state). */
export async function LifecycleRail({ status }: { status: InquiryStatus }) {
  const t = await getTranslations("catering");
  const closed = status === "declined" || status === "cancelled";
  const at = LIFECYCLE.indexOf(status);
  return (
    <nav aria-label={t("lifecycleLabel")} className="mb-8">
      {closed ? (
        <p className="rounded-2xl bg-muted p-4 text-sm font-semibold text-muted-foreground">{t(`status.${status}`)}</p>
      ) : (
        <ol className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {LIFECYCLE.map((s, i) => {
            const done = i < at;
            const current = i === at;
            return (
              <li key={s} aria-current={current ? "step" : undefined} className="space-y-1.5">
                <span className={cn("block h-1.5 rounded-full", done || current ? "bg-gold" : "bg-border")} aria-hidden />
                <span className={cn("flex items-center gap-1 text-[11px] leading-tight font-semibold", current ? "text-primary" : done ? "text-foreground/75" : "text-muted-foreground")}>
                  {done ? <Check aria-hidden className="size-3 shrink-0 text-success" /> : null}
                  {t(`status.${s}`)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </nav>
  );
}

/** The event details a request carries. */
export async function InquiryFacts({ inquiry, showCustomer }: { inquiry: InquiryDetail; showCustomer: boolean }) {
  const [t, intl] = await Promise.all([getTranslations("catering"), intlLocale()]);
  const rows: [string, string | null][] = [
    ...(showCustomer ? [[t("detail.customer"), inquiry.customerName] as [string, string]] : []),
    [t("detail.event"), t(`eventTypes.${inquiry.eventType}`)],
    [t("detail.date"), formatEventDate(inquiry.eventDate, intl, true)],
    [t("detail.time"), inquiry.eventTime],
    [t("detail.guests"), new Intl.NumberFormat(intl).format(inquiry.guestCount)],
    [t("detail.city"), inquiry.city],
    [t("detail.venue"), inquiry.venue],
    [t("detail.package"), inquiry.packageName],
    [t("detail.budget"), inquiry.budgetMinor !== null ? formatPrice(inquiry.budgetMinor, inquiry.currency, intl) : null],
    [t("detail.cuisine"), inquiry.cuisine],
    [t("detail.dietary"), inquiry.dietary],
    [t("detail.service"), t(`serviceStyles.${inquiry.serviceStyle}`)],
    [t("detail.delivery"), t(`deliveryPrefs.${inquiry.deliveryPreference}`)],
    [t("detail.instructions"), inquiry.instructions],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-4 rounded-3xl bg-card p-6 ring-1 ring-border sm:grid-cols-2">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className={cn(k === t("detail.instructions") || k === t("detail.dietary") ? "sm:col-span-2" : "")}>
          <dt className="text-xs font-bold tracking-widest text-brand uppercase">{k}</dt>
          <dd className="mt-1 whitespace-pre-line text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One quote: itemised lines, subtotal, discount, total, deposit. */
export async function QuoteView({ quote, highlight = false }: { quote: Quote; highlight?: boolean }) {
  const [t, intl] = await Promise.all([getTranslations("catering.quote"), intlLocale()]);
  const fmt = (m: number) => formatPrice(m, quote.currency, intl);
  const n = (v: number) => new Intl.NumberFormat(intl).format(v);
  return (
    <section
      aria-label={t("title", { version: quote.version })}
      className={cn("overflow-hidden rounded-3xl bg-card ring-1", highlight ? "shadow-lift ring-gold/70" : "ring-border")}
    >
      <header className={cn("flex flex-wrap items-center justify-between gap-2 px-6 py-4", highlight ? "grain relative bg-ink text-cream" : "bg-muted/60")}>
        <h3 className={cn("font-display text-xl", highlight ? "text-cream" : "text-primary")}>{t("title", { version: quote.version })}</h3>
        <span className={cn("text-sm font-semibold", highlight ? "text-gold-soft" : "text-muted-foreground")}>
          {t(`statuses.${quote.status}`)} · {t("validUntil", { date: formatEventDate(quote.validUntil, intl) })}
        </span>
      </header>
      <div className="overflow-x-auto px-6 py-4">
        <table className="w-full min-w-[28rem] text-sm">
          <caption className="sr-only">{t("title", { version: quote.version })}</caption>
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted-foreground uppercase">
              <th scope="col" className="py-2 font-semibold">{t("item")}</th>
              <th scope="col" className="py-2 text-right font-semibold">{t("qty")}</th>
              <th scope="col" className="py-2 text-right font-semibold">{t("unit")}</th>
              <th scope="col" className="py-2 text-right font-semibold">{t("lineTotal")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {quote.items.map((i) => (
              <tr key={i.id}>
                <td className="py-2.5">
                  <span className="font-medium text-foreground">{i.label}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{t(`kinds.${i.kind}`)}</span>
                </td>
                <td className="py-2.5 text-right tabular-nums">{n(i.quantity)}</td>
                <td className="py-2.5 text-right tabular-nums">{fmt(i.unitMinor)}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums">{fmt(i.lineTotalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">{t("subtotal")}</dt><dd className="tabular-nums">{fmt(quote.subtotalMinor)}</dd></div>
          {quote.discountMinor > 0 ? (
            <div className="flex justify-between"><dt className="text-muted-foreground">{t("discount")}</dt><dd className="tabular-nums">−{fmt(quote.discountMinor)}</dd></div>
          ) : null}
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-primary"><dt>{t("total")}</dt><dd className="tabular-nums">{fmt(quote.totalMinor)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">{t("deposit", { percent: quote.depositPercent })}</dt><dd className="tabular-nums">{fmt(quote.depositMinor)}</dd></div>
          <div className="flex justify-between text-xs text-muted-foreground"><dt>{t("perGuest")}</dt><dd className="tabular-nums">{fmt(Math.round(quote.totalMinor / quote.guestCount))}</dd></div>
        </dl>
        {quote.note ? <p className="mt-4 rounded-2xl bg-muted/60 p-4 text-sm whitespace-pre-line text-foreground/80">{quote.note}</p> : null}
      </div>
    </section>
  );
}

/** Totals, paid and balance once a quote is accepted; each payment is labelled Simulated or Cash. */
export async function PaymentSummary({ inquiry }: { inquiry: InquiryDetail }) {
  const [t, intl] = await Promise.all([getTranslations("catering.payments"), intlLocale()]);
  const accepted = inquiry.quotes.find((q) => q.status === "accepted");
  if (!accepted) return null;
  const fmt = (m: number) => formatPrice(m, accepted.currency, intl);
  const balance = Math.max(0, accepted.totalMinor - inquiry.paidMinor);
  return (
    <section aria-labelledby="pay-h" className="rounded-3xl bg-card p-6 ring-1 ring-border">
      <h2 id="pay-h" className="font-display text-xl text-primary">{t("title")}</h2>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl bg-muted/60 p-3"><dt className="text-xs text-muted-foreground">{t("total")}</dt><dd className="mt-1 font-bold tabular-nums">{fmt(accepted.totalMinor)}</dd></div>
        <div className="rounded-2xl bg-muted/60 p-3"><dt className="text-xs text-muted-foreground">{t("paid")}</dt><dd className="mt-1 font-bold text-success tabular-nums">{fmt(inquiry.paidMinor)}</dd></div>
        <div className="rounded-2xl bg-muted/60 p-3"><dt className="text-xs text-muted-foreground">{t("balance")}</dt><dd className="mt-1 font-bold tabular-nums">{fmt(balance)}</dd></div>
      </dl>
      {inquiry.payments.length ? (
        <ul className="mt-4 divide-y divide-border text-sm">
          {inquiry.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {t(p.kind === "deposit" ? "deposit" : "balanceKind")} ·{" "}
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", p.isSimulated ? "bg-info text-info-foreground" : "bg-secondary text-secondary-foreground")}>
                  {t(p.isSimulated ? "simulated" : "cash")}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{fmt(p.amountMinor)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{t("none")}</p>
      )}
    </section>
  );
}

/** Translate system message codes (quote_sent:2, status:completed …); user text passes through. */
export async function MessageList({ messages, viewer }: { messages: CateringMessage[]; viewer: "customer" | "kitchen" }) {
  const [t, intl] = await Promise.all([getTranslations("catering.thread"), intlLocale()]);
  if (!messages.length) return <p className="text-sm text-muted-foreground">{t("empty")}</p>;
  const system = (body: string) => {
    const [code, arg] = body.split(":");
    switch (code) {
      case "quote_sent": return t("system.quoteSent", { version: Number(arg) || 1 });
      case "quote_accepted": return t("system.quoteAccepted", { version: Number(arg) || 1 });
      case "booking_confirmed": return t("system.bookingConfirmed");
      case "cancelled_by_customer": return t("system.cancelled");
      case "declined_by_kitchen": return t("system.declined");
      case "status": return arg === "completed" ? t("system.completed") : t("system.inPreparation");
      default: return body;
    }
  };
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const when = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(m.createdAt));
        if (m.side === "system") {
          return (
            <li key={m.id} className="text-center text-xs font-semibold text-muted-foreground">
              <span className="rounded-full bg-muted px-3 py-1">{system(m.body)} · {when}</span>
            </li>
          );
        }
        const own = m.side === viewer;
        return (
          <li key={m.id} className={cn("flex", own ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm", own ? "bg-primary text-primary-foreground" : "bg-card ring-1 ring-border")}>
              <p className={cn("mb-1 text-xs font-bold", own ? "text-primary-foreground/90" : "text-muted-foreground")}>
                {own ? t("you") : t(m.side === "kitchen" ? "kitchen" : "customer")} · {when}
              </p>
              <p className="whitespace-pre-line">{m.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
