import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { DeleteKnowledgeButton, KnowledgeForm } from "@/features/ai/components/settings-forms";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listBusinessKnowledge } from "@/server/ai/queries";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai.knowledge");
  return { title: t("title"), robots: { index: false } };
}

/** /app/kitchen/knowledge — notes the assistant may quote about this kitchen (tenant memory). */
export default async function KitchenKnowledgePage({ searchParams }: PageProps<"/app/kitchen/knowledge">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen/knowledge");
  const [t, td] = await Promise.all([getTranslations("ai.knowledge"), getTranslations("dashboard")]);
  if (!can(session.roles, "business.manage_own")) return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  const entries = await listBusinessKnowledge(kitchen.id);
  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen/knowledge" />
      <p className="mb-2 max-w-3xl text-foreground/75">{t("intro")}</p>
      <p className="mb-8 max-w-3xl text-sm text-foreground/75">{t("visibilityNote")}</p>
      <section aria-labelledby="kn-new-h" className="mb-10 max-w-3xl rounded-3xl bg-card p-5 ring-1 ring-border">
        <h2 id="kn-new-h" className="mb-3 text-lg font-bold">{t("newEntry")}</h2>
        <KnowledgeForm businessId={kitchen.id} />
      </section>
      <section aria-labelledby="kn-list-h" className="max-w-3xl">
        <h2 id="kn-list-h" className="mb-3 font-display text-2xl text-primary">{t("entries", { count: entries?.length ?? 0 })}</h2>
        {entries === undefined ? (
          <p role="status" className="text-foreground/75">{t("unavailable")}</p>
        ) : entries.length ? (
          <ul className="space-y-4">
            {entries.map((e) => (
              <li key={e.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
                <p className="text-xs font-semibold text-muted-foreground">{t(`kinds.${e.kind}`)} · {e.isPublic ? t("public") : t("private")}</p>
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold">{e.title}</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground/80">{e.body}</p>
                  <div className="mt-4 border-t border-border pt-4">
                    <KnowledgeForm businessId={kitchen.id} entry={e} />
                  </div>
                </details>
                <div className="mt-3"><DeleteKnowledgeButton id={e.id} title={e.title} /></div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
        )}
      </section>
    </AccountShell>
  );
}
