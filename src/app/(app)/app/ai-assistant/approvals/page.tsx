import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { ApprovalDecision } from "@/features/ai/components/settings-forms";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { listApprovalRequests } from "@/server/ai/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai.approvals");
  return { title: t("title"), robots: { index: false } };
}

const TONE = {
  pending: "bg-secondary text-foreground",
  approved: "bg-success/10 text-success",
  rejected: "bg-muted text-foreground",
  failed: "bg-destructive/10 text-destructive",
  expired: "bg-muted text-foreground",
} as const;

/** Price changes the assistant prepared; only a member with pricing + menu rights decides (spec §14.3). */
export default async function AiApprovalsPage() {
  const session = await requireUser("/app/ai-assistant/approvals");
  const [t, intl] = await Promise.all([getTranslations("ai.approvals"), intlLocale()]);
  if (!can(session.roles, "pricing.use")) return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  const requests = await listApprovalRequests();
  const canDecide = can(session.roles, "menu.manage_own");
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const pending = requests?.filter((r) => r.status === "pending") ?? [];
  const past = requests?.filter((r) => r.status !== "pending") ?? [];
  return (
    <AccountShell title={t("title")} back={{ href: "/app/ai-assistant", label: t("backToAssistant") }}>
      <p role="note" className="mb-8 flex max-w-3xl gap-2 rounded-2xl border border-dashed border-primary/40 p-4 text-sm text-foreground/80">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />{t("intro")}
      </p>
      {requests === undefined ? (
        <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>
      ) : (
        <>
          <section aria-labelledby="ap-pending-h" className="mb-10">
            <h2 id="ap-pending-h" className="mb-3 font-display text-2xl text-primary">{t("pending", { count: pending.length })}</h2>
            {pending.length ? (
              <ul className="space-y-4">
                {pending.map((r) => {
                  const from = formatPrice(r.fromPriceMinor, r.currency, intl);
                  const to = formatPrice(r.toPriceMinor, r.currency, intl);
                  return (
                    <li key={r.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
                      <p className="text-xs font-semibold text-muted-foreground">{r.kitchenName} · {t("requested", { when: when(r.createdAt) })} · {t("expires", { when: when(r.expiresAt) })}</p>
                      <p className="mt-1 font-semibold">{r.summary}</p>
                      <p className="mt-1 text-lg tabular-nums">{t("change", { from, to })}</p>
                      <div className="mt-4">
                        {canDecide ? <ApprovalDecision id={r.id} from={from} to={to} summary={r.summary} /> : <p className="text-sm text-foreground/75">{t("cannotDecide")}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("nonePending")}</p>
            )}
          </section>
          {past.length ? (
            <section aria-labelledby="ap-past-h">
              <h2 id="ap-past-h" className="mb-3 font-display text-2xl text-primary">{t("history")}</h2>
              <ul className="space-y-3">
                {past.map((r) => (
                  <li key={r.id} className="rounded-2xl bg-card p-4 ring-1 ring-border">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-3 py-1 text-xs font-bold", TONE[r.status])}>{t(`status.${r.status}`)}</span>
                      <span className="font-semibold">{r.summary}</span>
                    </div>
                    <p className="mt-1 text-sm tabular-nums text-foreground/80">
                      {t("change", { from: formatPrice(r.fromPriceMinor, r.currency, intl), to: formatPrice(r.toPriceMinor, r.currency, intl) })} · {when(r.decidedAt ?? r.createdAt)}
                    </p>
                    {r.failureReason ? <p className="mt-1 text-sm text-destructive">{t(`failure.${r.failureReason === "stale" ? "stale" : "other"}`)}</p> : null}
                    {r.decisionNote ? <p className="mt-1 text-sm text-foreground/75">{t("noteLine", { note: r.decisionNote })}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </AccountShell>
  );
}
