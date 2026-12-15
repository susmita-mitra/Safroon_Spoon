import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { ConversationList } from "@/features/messages/components/conversation-list";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listConversations } from "@/server/messages/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("title"), robots: { index: false } };
}

/** /app/messages — my conversations with kitchens (per order + general inquiries). */
export default async function MessagesPage() {
  const session = await requireUser("/app/messages");
  const [t, intl] = await Promise.all([getTranslations("messages"), intlLocale()]);
  if (!can(session.roles, "orders.view_own")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("errors.forbidden")}</p></AccountShell>;
  const rows = await listConversations(null);
  return (
    <AccountShell title={t("title")}>
      <p className="mb-6 max-w-2xl text-foreground/75">{t("intro")}</p>
      {rows ? <ConversationList rows={rows} intl={intl} emptyLabel={t("emptyCustomer")} /> : <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>}
    </AccountShell>
  );
}
