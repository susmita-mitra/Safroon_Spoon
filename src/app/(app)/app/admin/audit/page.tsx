import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listAuditLogs, verifyAuditChain } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.audit");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin/audit — the last 100 audit entries and a hash-chain integrity check (admin.audit.view). */
export default async function AdminAuditPage() {
  const session = await requireUser("/app/admin/audit");
  const [t, ta, intl] = await Promise.all([getTranslations("admin.audit"), getTranslations("admin"), intlLocale()]);
  if (!can(session.roles, "admin.audit.view")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const [rows, broken] = await Promise.all([listAuditLogs(), verifyAuditChain()]);
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { dateStyle: "short", timeStyle: "medium" }).format(new Date(iso));
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-4 max-w-3xl text-foreground/75">{t("intro")}</p>
      <p role="status" className={broken === null ? "mb-6 font-semibold text-success" : "mb-6 font-semibold text-destructive"}>
        {broken === undefined ? t("chainUnknown") : broken === null ? t("chainOk") : t("chainBroken", { id: broken })}
      </p>
      {rows === undefined ? (
        <p role="status" className="text-foreground/75">{ta("unavailable")}</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-card ring-1 ring-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead><tr className="text-muted-foreground">{(["when", "action", "outcome", "actor", "resource"] as const).map((k) => <th key={k} scope="col" className="px-4 py-3 text-start font-semibold">{t(`col.${k}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-4 py-2 whitespace-nowrap"><time dateTime={r.occurredAt}>{when(r.occurredAt)}</time></td>
                  <th scope="row" className="px-4 py-2 text-start font-mono font-normal">{r.action}</th>
                  <td className={r.outcome === "success" ? "px-4 py-2 text-success" : "px-4 py-2 text-destructive"}>{t(`outcome.${r.outcome}`)}</td>
                  <td className="px-4 py-2">{r.actorType}</td>
                  <td className="px-4 py-2 font-mono text-xs break-all">{r.resourceType ? `${r.resourceType}:${r.resourceId ?? ""}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AccountShell>
  );
}
