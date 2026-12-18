import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { DraftCard, GenerateDraftForm } from "@/features/marketing/components/studio-forms";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { INTL_LOCALE } from "@/i18n/config";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listMarketingDrafts } from "@/server/marketing/queries";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing");
  return { title: t("title"), robots: { index: false } };
}

/** /app/marketing — Marketing Studio: AI drafts the kitchen edits, copies and posts itself. Nothing is published. */
export default async function MarketingStudioPage({ searchParams }: PageProps<"/app/marketing">) {
  const sp = await searchParams;
  const session = await requireUser("/app/marketing");
  const [t, td, locale] = await Promise.all([getTranslations("marketing"), getTranslations("dashboard"), getLocale()]);
  if (!can(session.roles, "marketing.use")) return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  const drafts = await listMarketingDrafts(kitchen.id);
  const date = new Intl.DateTimeFormat(INTL_LOCALE[locale === "bn" ? "bn" : "en"], { dateStyle: "medium", timeStyle: "short" });
  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/marketing" />
      <p className="mb-2 max-w-3xl text-foreground/75">{t("intro")}</p>
      <p className="mb-8 max-w-3xl rounded-2xl bg-secondary/60 p-3 text-sm font-medium">{t("notPublished")}</p>
      <section aria-labelledby="mk-new-h" className="mb-10 max-w-3xl rounded-3xl bg-card p-5 ring-1 ring-border">
        <h2 id="mk-new-h" className="mb-3 text-lg font-bold">{t("newDraft")}</h2>
        <GenerateDraftForm businessId={kitchen.id} />
      </section>
      <section aria-labelledby="mk-list-h" className="max-w-3xl">
        <h2 id="mk-list-h" className="mb-3 font-display text-2xl text-primary">{t("history", { count: drafts?.length ?? 0 })}</h2>
        {drafts === undefined ? (
          <p role="status" className="text-foreground/75">{t("unavailable")}</p>
        ) : drafts.length ? (
          <ul className="space-y-4">
            {drafts.map((d) => (
              <li key={d.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
                <p className="mb-3 text-xs font-semibold text-muted-foreground">
                  {t(`channels.${d.channel}`)} · {t(`languages.${d.language}`)} · <time dateTime={d.createdAt}>{date.format(new Date(d.createdAt))}</time>
                </p>
                <DraftCard id={d.id} body={d.body} fileName={`saffron-spoon-${d.channel}-${d.createdAt.slice(0, 10)}.txt`} />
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
