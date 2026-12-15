import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ConversationRow } from "@/server/messages/queries";

export async function ConversationList({ rows, intl, emptyLabel }: { rows: ConversationRow[]; intl: string; emptyLabel: string }) {
  const t = await getTranslations("messages");
  if (!rows.length) return <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{emptyLabel}</p>;
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <ul className="divide-y divide-border rounded-3xl bg-card ring-1 ring-border">
      {rows.map((c) => (
        <li key={c.id}>
          <Link href={`/app/messages/${c.id}`} className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <div className="min-w-0">
              <p className="font-semibold text-primary">
                {c.counterpart}
                <span className="ms-2 text-sm font-normal text-muted-foreground">{c.orderNumber ? t("aboutOrder", { order: c.orderNumber }) : t("general")}</span>
              </p>
              {c.preview ? <p className="truncate text-sm text-foreground/80">{c.preview}</p> : <p className="text-sm text-muted-foreground">{t("noMessagesYet")}</p>}
            </div>
            <div className="shrink-0 text-end">
              {c.lastMessageAt ? <p className="text-xs text-muted-foreground">{when(c.lastMessageAt)}</p> : null}
              {c.unread ? <span className="mt-1 inline-block rounded-full bg-brand px-2 text-xs font-bold text-brand-foreground">{t("unread", { count: c.unread })}</span> : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
