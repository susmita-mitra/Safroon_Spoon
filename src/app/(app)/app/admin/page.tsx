import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { OpForm } from "@/features/admin/components/op-form";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getAdminOverview, listAuditLogs } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin — platform overview (admin.reports.view) and housekeeping (admin.settings.manage). */
export default async function AdminPage() {
  const session = await requireUser("/app/admin");
  const [t, intl] = await Promise.all([getTranslations("admin"), intlLocale()]);
  if (!can(session.roles, "admin.reports.view")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("forbidden")}</p></AccountShell>;
  const canRun = can(session.roles, "admin.settings.manage");
  const [o, runs] = await Promise.all([getAdminOverview(), canRun && can(session.roles, "admin.audit.view") ? listAuditLogs("system.automation_run") : Promise.resolve(undefined)]);
  const n = new Intl.NumberFormat(intl);
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const cards: { key: keyof NonNullable<typeof o>; href?: string }[] = [
    { key: "kitchens_pending", href: "/app/admin/kitchens" },
    { key: "disputes_open", href: "/app/admin/disputes" },
    { key: "documents_waiting", href: "/app/admin/compliance" },
    { key: "kitchens_active", href: "/app/admin/kitchens" },
    { key: "kitchens_suspended", href: "/app/admin/kitchens" },
    { key: "users", href: "/app/admin/users" },
    { key: "orders_7d" },
    { key: "orders_total" },
    { key: "catering_open" },
  ];
  return (
    <AccountShell title={t("title")} wide>
      {o ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <li key={c.key} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <p className="text-sm font-semibold text-foreground/75">{t(`overview.${c.key}`)}</p>
              <p className="mt-1 font-display text-3xl text-primary">{n.format(o[c.key])}</p>
              {c.href ? <Link href={c.href} className="mt-2 inline-block text-sm font-semibold text-primary underline underline-offset-4">{t("open")}</Link> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-foreground/75">{t("unavailable")}</p>
      )}
      <nav aria-label={t("sections")} className="mt-8 flex flex-wrap gap-x-5 gap-y-2">
        {(["kitchens", "disputes", "users", "content", "audit", "compliance", "revenue"] as const).map((s) => (
          <Link key={s} href={`/app/admin/${s}`} className="text-sm font-semibold text-primary underline underline-offset-4">{t(`nav.${s}`)}</Link>
        ))}
      </nav>
      {canRun ? (
        <section aria-labelledby="auto-h" className="mt-10 max-w-3xl rounded-3xl bg-card p-5 ring-1 ring-border">
          <h2 id="auto-h" className="text-lg font-bold">{t("automation.title")}</h2>
          <p className="mt-1 mb-3 text-sm text-foreground/75">{t("automation.intro")}</p>
          <ul className="mb-4 list-disc space-y-1 ps-5 text-sm">
            {(["approvals", "chats", "documents", "notifications"] as const).map((j) => <li key={j}>{t(`automation.jobs.${j}`)}</li>)}
          </ul>
          <OpForm op="runAutomation" fields={{}} label={t("automation.run")} doneText={t("automation.done")} />
          <p className="mt-3 text-sm text-foreground/75">{t("automation.schedule")}</p>
          {runs?.length ? (
            <>
              <h3 className="mt-4 text-sm font-bold">{t("automation.lastRuns")}</h3>
              <ul className="mt-1 text-sm">{runs.slice(0, 5).map((r) => <li key={r.id}><time dateTime={r.occurredAt}>{when(r.occurredAt)}</time></li>)}</ul>
            </>
          ) : null}
        </section>
      ) : null}
    </AccountShell>
  );
}
