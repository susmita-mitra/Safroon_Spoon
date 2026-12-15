import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { OpForm } from "@/features/admin/components/op-form";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listDisputes } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.disputes");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin/disputes — refunds a kitchen declined and the customer escalated (admin.disputes.manage). */
export default async function AdminDisputesPage() {
  const session = await requireUser("/app/admin/disputes");
  const [t, ta, intl] = await Promise.all([getTranslations("admin.disputes"), getTranslations("admin"), intlLocale()]);
  if (!can(session.roles, "admin.disputes.manage")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const items = await listDisputes();
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      {items === undefined ? (
        <p role="status" className="text-foreground/75">{ta("unavailable")}</p>
      ) : items.length ? (
        <ul className="max-w-3xl space-y-4">
          {items.map((d) => (
            <li key={d.order_id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <h2 className="text-lg font-bold">{d.order_number} · {d.kitchen}</h2>
              <p className="text-sm text-foreground/75">
                {formatPrice(d.total_minor, d.currency, intl)} · {t(d.payment_method === "cash" ? "cash" : "simulated")} · <time dateTime={d.escalated_at}>{when(d.escalated_at)}</time>
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div><dt className="font-semibold">{t("customerReason")}</dt><dd className="whitespace-pre-wrap break-words">{d.reason}</dd></div>
                <div><dt className="font-semibold">{t("kitchenNote")}</dt><dd className="whitespace-pre-wrap break-words">{d.kitchen_note ?? "—"}</dd></div>
                <div><dt className="font-semibold">{t("escalation")}</dt><dd className="whitespace-pre-wrap break-words">{d.escalation_reason ?? "—"}</dd></div>
              </dl>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <OpForm op="resolveDispute" fields={{ id: d.order_id, decision: "approve" }} label={t("approve")} noteLabel={t("note")} noteRequired confirm={t("approveConfirm")} doneText={t("done")} />
                <OpForm op="resolveDispute" fields={{ id: d.order_id, decision: "decline" }} label={t("decline")} variant="outline" noteLabel={t("note")} noteRequired doneText={t("done")} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
    </AccountShell>
  );
}
