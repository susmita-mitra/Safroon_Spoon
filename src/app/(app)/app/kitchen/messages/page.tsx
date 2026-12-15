import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { ConversationList } from "@/features/messages/components/conversation-list";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { listConversations } from "@/server/messages/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("kitchenTitle"), robots: { index: false } };
}

/** /app/kitchen/messages — the kitchen's conversations with its customers. */
export default async function KitchenMessagesPage({ searchParams }: PageProps<"/app/kitchen/messages">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen/messages");
  const [t, td, intl] = await Promise.all([getTranslations("messages"), getTranslations("dashboard"), intlLocale()]);
  if (!can(session.roles, "customers.view_own")) return <AccountShell title={t("kitchenTitle")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) return <AccountShell title={t("kitchenTitle")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  const rows = await listConversations(kitchen.id);
  return (
    <AccountShell title={t("kitchenTitle")} eyebrow={kitchen.name}>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen/messages" />
      <p className="mb-6 max-w-2xl text-foreground/75">{t("kitchenIntro")}</p>
      {rows ? <ConversationList rows={rows} intl={intl} emptyLabel={t("emptyKitchen")} /> : <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>}
    </AccountShell>
  );
}
