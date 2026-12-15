import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { AccountShell } from "@/components/layout/account-shell";
import { MarkRead, MessageComposer } from "@/features/messages/components/message-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { getConversation, listConversations } from "@/server/messages/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("thread"), robots: { index: false } };
}

/** One conversation — for its customer or the kitchen's members (conversation_detail re-checks). */
export default async function ConversationPage({ params }: PageProps<"/app/messages/[id]">) {
  const { id } = await params;
  await requireUser(`/app/messages/${encodeURIComponent(id)}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [t, intl] = await Promise.all([getTranslations("messages"), intlLocale()]);
  const c = await getConversation(id);
  if (c === null) notFound();
  if (!c) return <AccountShell title={t("thread")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  const mine = c.side;
  const other = mine === "customer" ? c.kitchenName : c.customerName;
  const list = await listConversations(mine === "customer" ? null : c.businessId);
  const unread = Boolean(list?.find((r) => r.id === c.id)?.unread);
  const stamp = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const back = mine === "customer" ? { href: "/app/messages", label: t("backToMessages") } : { href: `/app/kitchen/messages?b=${c.businessId}`, label: t("backToKitchenMessages") };
  return (
    <AccountShell title={t("with", { name: other })} back={back}>
      <MarkRead conversationId={c.id} unread={unread} />
      <p className="mb-6 text-sm text-foreground/75">
        {c.orderNumber ? (
          <>{t("aboutOrder", { order: c.orderNumber })} · <Link href={`/app/orders/${c.orderNumber}`} className="font-semibold text-primary underline underline-offset-4">{t("viewOrder")}</Link></>
        ) : t("general")}
        {mine === "customer" ? <> · <Link href={`/chefs/${c.kitchenSlug}`} className="font-semibold text-primary underline underline-offset-4">{t("viewKitchen")}</Link></> : null}
      </p>
      <section aria-labelledby="msgs-h" className="mb-6">
        <h2 id="msgs-h" className="sr-only">{t("thread")}</h2>
        {c.messages.length ? (
          <ol className="space-y-3">
            {c.messages.map((m) => {
              const isMine = m.side === mine;
              return (
                <li key={m.id} className={cn("max-w-[85%] rounded-2xl p-3", isMine ? "ms-auto bg-primary text-primary-foreground" : "bg-card ring-1 ring-border")}>
                  <p className="text-xs font-semibold opacity-90">{isMine ? t("you") : other} · {stamp(m.at)}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-foreground/75">{t("noMessagesYet")}</p>
        )}
      </section>
      <MessageComposer conversationId={c.id} />
      <p className="mt-4 text-xs text-muted-foreground">{t("privacyNote")}</p>
    </AccountShell>
  );
}
