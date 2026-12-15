import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { MarkAllReadButton } from "@/features/admin/components/op-form";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { listNotifications } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title"), robots: { index: false } };
}

/** /app/notifications — in-app notifications (own rows only). Email / SMS are not sent yet. */
export default async function NotificationsPage() {
  await requireUser("/app/notifications");
  const [t, intl, items] = await Promise.all([getTranslations("notifications"), intlLocale(), listNotifications()]);
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const day = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`)) : "");
  const unread = items?.filter((n) => !n.readAt).length ?? 0;
  return (
    <AccountShell title={t("title")}>
      <p className="mb-4 text-foreground/75">{t("intro")}</p>
      {unread ? <div className="mb-6"><MarkAllReadButton label={t("markAll", { count: unread })} /></div> : null}
      {items === undefined ? (
        <p role="status" className="text-foreground/75">{t("unavailable")}</p>
      ) : items.length ? (
        <ul className="space-y-3">
          {items.map((n) => {
            const p = n.params;
            const text = t(`kinds.${n.kind}`, {
              order: p.order_number ?? "",
              status: p.status ? t(`status.${p.status}`) : "",
              kitchen: p.kitchen ?? "",
              title: p.title ?? "",
              date: day(p.expires_on),
            });
            return (
              <li key={n.id} className={n.readAt ? "rounded-2xl bg-card p-4 ring-1 ring-border" : "rounded-2xl bg-secondary/60 p-4 ring-1 ring-primary/40"}>
                {!n.readAt ? <span className="me-2 text-xs font-bold text-primary">{t("new")}</span> : null}
                {n.link ? <Link href={n.link} className="font-semibold underline-offset-4 hover:underline">{text}</Link> : <span className="font-semibold">{text}</span>}
                {n.kind === "kitchen_status" && p.note ? <p className="mt-1 text-sm whitespace-pre-wrap break-words">{t("note", { note: p.note })}</p> : null}
                <p className="mt-1 text-xs text-foreground/75"><time dateTime={n.createdAt}>{when(n.createdAt)}</time></p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
    </AccountShell>
  );
}
